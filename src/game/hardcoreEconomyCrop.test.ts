import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canHarvestCrop,
  canWaterAndFeedCrop,
  computeCropHarvestHotCash,
  createDefaultSaveData,
  getCropGrowDurationSec,
  harvestCropHouse,
  sanitizeGrowHouseState,
  startCropBatch,
  stepCropHouseGrowth,
  tendCropHouse,
  upgradeCropHouseTier,
} from './growAndPry';
import {
  CLAMPER_OWNER_TIP,
  DODGY_TV_FLIP_PAYOUT,
  DRILL_SHOOT_CASH_MAX,
  DRILL_SHOOT_CASH_MIN,
  GUARD_CASE_CASH,
  MET_CHASE_RUNNER_REWARD,
  SCRAP_BOUNTY_MAX,
  SCRAP_BOUNTY_MIN,
  STINKY_GUY_KO_CASH,
} from './londonLife';
import {
  applySprayLockUp,
  computeGunshotKnockbackImpulse,
  computePedestrianShove,
  computeSprayRepairFee,
  isUndergroundArmsUnlocked,
  launderHotCash,
  purchaseFirearmAmmo,
  purchaseLaunderingUpgrade,
  purchaseMachete,
  rollBladeParry,
  stripAllWeaponsOnMissionDeath,
} from './physics';
import { SIDE_MISSIONS } from './sideMissions';
import {
  CROP_BASE_GROW_SECONDS,
  CROP_MIN_GROW_SECONDS,
  CUSTODY_BAIL_FEE,
  DEFAULT_GROW_HOUSE_STATE,
  HOSPITAL_BILL_FEE,
  LAUNDERING_FEE_BASE,
  LAUNDERING_FEE_UPGRADED,
  LAUNDERING_UPGRADE_PRICE,
  MACHETES,
  PISTOL_AMMO_PACK,
  PISTOL_AMMO_PRICE,
  SaveData,
  SHOTGUN_AMMO_PACK,
  SHOTGUN_AMMO_PRICE,
  TURF_FRONTS,
  TURF_PASSIVE_INTERVAL_SEC,
} from './types';

function makeSave(overrides: Partial<SaveData> = {}): SaveData {
  return {
    ...createDefaultSaveData(),
    ...overrides,
  };
}

test('Crop House safe save migration repairs NaN/0/corrupted fields without wiping unlock progress', () => {
  const corrupted = {
    unlocked: true,
    lightLevel: Number.NaN,
    ventLevel: -4,
    securityLevel: 99,
    growProgress: Number.NaN,
    yieldMultiplier: 0,
    raidHeat: Number.POSITIVE_INFINITY,
    batchActive: true,
    watered: false,
    packs: Number.NaN,
  };
  const clean = sanitizeGrowHouseState(corrupted);
  assert.equal(clean.unlocked, true);
  assert.equal(clean.lightLevel, 0);
  assert.equal(clean.ventLevel, 0);
  assert.equal(clean.securityLevel, 3);
  assert.equal(clean.growProgress, 0);
  assert.ok(Number.isFinite(clean.yieldMultiplier) && clean.yieldMultiplier >= 1);
  assert.equal(clean.raidHeat, 0);
  assert.equal(clean.packs, 0);
});

test('Crop House upgrades never break active growth timers, yield multipliers, or HARVEST readiness', () => {
  const save = makeSave({
    bankedCash: 15_000,
    growHouse: { ...DEFAULT_GROW_HOUSE_STATE, unlocked: true },
  });

  const started = startCropBatch(save.growHouse);
  assert.equal(started.ok, true);
  save.growHouse = started.next;

  // Advance halfway (60s in 1s steps), water it, then purchase every upgrade mid-grow
  for (let i = 0; i < 60; i++) {
    save.growHouse = stepCropHouseGrowth(save.growHouse, 1).next;
  }
  assert.equal(canWaterAndFeedCrop(save.growHouse), true);
  const tended = tendCropHouse(save.growHouse);
  assert.equal(tended.ok, true);
  save.growHouse = tended.next;

  const progressBeforeUpgrade = save.growHouse.growProgress;
  assert.equal(upgradeCropHouseTier(save, 'light').ok, true);
  assert.equal(upgradeCropHouseTier(save, 'vent').ok, true);
  assert.equal(upgradeCropHouseTier(save, 'security').ok, true);

  const g = save.growHouse;
  assert.ok(Number.isFinite(g.growProgress) && g.growProgress >= progressBeforeUpgrade);
  assert.ok(Number.isFinite(g.yieldMultiplier) && g.yieldMultiplier > 1);
  assert.equal(g.batchActive, true);
  assert.equal(g.watered, true);

  // Finish growth and confirm HARVEST succeeds and pays Hot Cash (£450-£1,100)
  for (let i = 0; i < 80; i++) {
    save.growHouse = stepCropHouseGrowth(save.growHouse, 1).next;
  }
  assert.equal(canHarvestCrop(save.growHouse), true);
  const harvested = harvestCropHouse(save.growHouse);
  assert.equal(harvested.ok, true);
  assert.ok(harvested.hotCash >= 450 && harvested.hotCash <= 1100);
  assert.equal(harvested.wasWatered, true);
});

test('Crop House grow duration scales 110s -> 70s, neglecting WATER & FEED halves payout, and Raid Heat triggers Met raid at 100%', () => {
  const base = sanitizeGrowHouseState({ unlocked: true, lightLevel: 0, ventLevel: 0, securityLevel: 0 });
  const maxLights = sanitizeGrowHouseState({ unlocked: true, lightLevel: 3, ventLevel: 0, securityLevel: 0 });
  assert.equal(getCropGrowDurationSec(base), CROP_BASE_GROW_SECONDS);
  assert.equal(getCropGrowDurationSec(maxLights), CROP_MIN_GROW_SECONDS);

  // Skipping water halves yield
  const wateredCash = computeCropHarvestHotCash({ ...maxLights, watered: true });
  const neglectedCash = computeCropHarvestHotCash({ ...maxLights, watered: false });
  assert.equal(neglectedCash, Math.round(wateredCash * 0.5));

  // Unvented Lv3 lights build Raid Heat rapidly until 100% -> Met raid seizes crop
  const started = startCropBatch(maxLights);
  let state = started.next;
  let raided = false;
  for (let i = 0; i < 120; i++) {
    const step = stepCropHouseGrowth(state, 1);
    state = step.next;
    if (step.metRaidTriggered) {
      raided = true;
      break;
    }
  }
  assert.equal(raided, true);
  assert.equal(state.batchActive, false);
  assert.equal(state.growProgress, 0);
  assert.ok(state.raidHeat <= 25);
});

test('Rebalanced economy: street drops, side missions, Turf Fronts 120s, laundering 20%->10%, Spray Lock-Up repair & custody/hospital fees', () => {
  assert.ok(DRILL_SHOOT_CASH_MIN >= 10 && DRILL_SHOOT_CASH_MAX <= 35);
  assert.ok(MET_CHASE_RUNNER_REWARD <= 35);
  assert.ok(CLAMPER_OWNER_TIP <= 35);
  assert.equal(GUARD_CASE_CASH, 180);
  assert.ok(STINKY_GUY_KO_CASH <= 20);
  assert.ok(SCRAP_BOUNTY_MIN >= 10 && SCRAP_BOUNTY_MAX <= 35);
  assert.ok(DODGY_TV_FLIP_PAYOUT <= 120);

  for (const sm of SIDE_MISSIONS) {
    assert.ok(sm.rewardCash >= 250 && sm.rewardCash <= 450, `${sm.id} payout ${sm.rewardCash}`);
  }
  assert.equal(TURF_PASSIVE_INTERVAL_SEC, 120);
  assert.ok(TURF_FRONTS.every((f) => f.buyPrice >= 6750));
  assert.equal(CUSTODY_BAIL_FEE, 350);
  assert.equal(HOSPITAL_BILL_FEE, 300);

  // Hot cash laundering: 20% base fee, 10% after £3,500 upgrade
  const baseLaunder = launderHotCash(0, 1000, false);
  assert.equal(baseLaunder.launderFee, Math.round(1000 * LAUNDERING_FEE_BASE));
  assert.equal(baseLaunder.deposited, 800);

  const upLaunder = launderHotCash(0, 1000, true);
  assert.equal(upLaunder.launderFee, Math.round(1000 * LAUNDERING_FEE_UPGRADED));
  assert.equal(upLaunder.deposited, 900);

  const save = makeSave({ bankedCash: 5000 });
  const upRes = purchaseLaunderingUpgrade(save);
  assert.equal(upRes.ok, true);
  assert.equal(upRes.save.launderingUpgraded, true);
  assert.equal(upRes.save.bankedCash, 5000 - LAUNDERING_UPGRADE_PRICE);

  // Spray Lock-Up charges damage-scaled repair fee + laundering fee
  const repairFee = computeSprayRepairFee(50, 100);
  assert.ok(repairFee >= 60 && repairFee <= 450);
  const spray = applySprayLockUp({
    bankedCash: 1000,
    hotCash: 1000,
    hp: 50,
    maxHp: 100,
    wantedStars: 2,
    launderingUpgraded: false,
  });
  assert.equal(spray.launderFee, 200);
  assert.equal(spray.repairFee, repairFee);
  assert.equal(spray.bankedCash, 1000 + 800 - repairFee);
});

test('Underground Arms firearm gating, scarce paid ammo, and complete weapon stripping on mission death', () => {
  assert.equal(MACHETES.ww2_pistol.price, 6500);
  assert.equal(MACHETES.shotgun.price, 11000);
  assert.equal(isUndergroundArmsUnlocked(0, 10), false);
  assert.equal(isUndergroundArmsUnlocked(4, 100), false);
  assert.equal(isUndergroundArmsUnlocked(5, 59), false);
  assert.equal(isUndergroundArmsUnlocked(5, 60), true);

  // Locked before Mission 6+ & 60+ Rep
  const lockedSave = makeSave({ bankedCash: 25_000 });
  const blockedBuy = purchaseMachete(lockedSave, 'ww2_pistol', { missionIndex: 2, streetRep: 40 });
  assert.equal(blockedBuy.ok, false);

  // Unlocked once BOTH Mission 6+ (index 5) AND 60+ Rep reached
  const unlockedPistol = purchaseMachete(lockedSave, 'ww2_pistol', { missionIndex: 5, streetRep: 60 });
  assert.equal(unlockedPistol.ok, true);
  assert.equal(unlockedPistol.save.equippedMachete, 'ww2_pistol');
  assert.equal(unlockedPistol.save.firearmAmmo?.ww2_pistol, PISTOL_AMMO_PACK);

  // Buying paid ammo packs (£400)
  const ammoRes = purchaseFirearmAmmo(unlockedPistol.save, 'ww2_pistol');
  assert.equal(ammoRes.ok, true);
  assert.equal(ammoRes.added, PISTOL_AMMO_PACK);
  assert.equal(ammoRes.save.firearmAmmo?.ww2_pistol, PISTOL_AMMO_PACK * 2);
  assert.equal(ammoRes.save.bankedCash, unlockedPistol.save.bankedCash - PISTOL_AMMO_PRICE);

  // Buying shotgun + shells
  const unlockedShotty = purchaseMachete(ammoRes.save, 'shotgun', { missionIndex: 5, streetRep: 65 });
  assert.equal(unlockedShotty.ok, true);
  const shellRes = purchaseFirearmAmmo(unlockedShotty.save, 'shotgun');
  assert.equal(shellRes.ok, true);
  assert.equal(shellRes.added, SHOTGUN_AMMO_PACK);
  assert.equal(shellRes.save.bankedCash, unlockedShotty.save.bankedCash - SHOTGUN_AMMO_PRICE);

  // Mission death strips ALL equipped + stashed weapons, crowbar, and ammo
  const armedSave: SaveData = { ...shellRes.save, hasCrowbar: true };
  const stripped = stripAllWeaponsOnMissionDeath(armedSave);
  assert.ok(stripped.lostWeapons >= 3);
  assert.equal(stripped.save.equippedMachete, null);
  assert.deepEqual(stripped.save.stashedMachetes, []);
  assert.equal(stripped.save.hasCrowbar, false);
  assert.equal(stripped.save.firearmAmmo?.ww2_pistol, 0);
  assert.equal(stripped.save.firearmAmmo?.shotgun, 0);
});

test('Hardcore melee parries, massive gunshot floor-knockback launches, and smooth lateral pedestrian shoving', () => {
  // 45% rival parry, 70% boss parry, 80% dmg reduction (0.2x), 0.25s rebound stagger
  const rivalBlocked = rollBladeParry(false, 0.2);
  assert.equal(rivalBlocked.parried, true);
  assert.equal(rivalBlocked.damageMultiplier, 0.2);
  assert.equal(rivalBlocked.devonReboundStaggerSec, 0.25);

  const rivalMissedParry = rollBladeParry(false, 0.7);
  assert.equal(rivalMissedParry.parried, false);
  assert.equal(rivalMissedParry.damageMultiplier, 1.0);

  const bossBlocked = rollBladeParry(true, 0.65);
  assert.equal(bossBlocked.parried, true);
  assert.equal(bossBlocked.damageMultiplier, 0.2);

  // Gunshot knockback launches target 185-300px back flat onto tarmac
  const pistolLaunch = computeGunshotKnockbackImpulse(1, 0, false, 100);
  const shotgunLaunch = computeGunshotKnockbackImpulse(1, 0, true, 60);
  assert.ok(pistolLaunch.expectedSlidePx >= 185 && pistolLaunch.knockdownDurationSec >= 2.2);
  assert.ok(shotgunLaunch.expectedSlidePx >= 240 && shotgunLaunch.expectedSlidePx <= 300);
  assert.ok(shotgunLaunch.vx > pistolLaunch.vx && Math.abs(shotgunLaunch.vy) < 0.001);

  // Pedestrian lateral crowd shove smoothly pushes peds aside without snagging
  const shove = computePedestrianShove(100, 100, 180, 0, 118, 103, 10, 10, 2);
  assert.equal(shove.shoved, true);
  assert.ok(Math.hypot(shove.pushVx, shove.pushVy) > 100);
  assert.ok(shove.reactionLine.length > 0);

  // Faraway ped is not shoved
  const noShove = computePedestrianShove(100, 100, 180, 0, 300, 300, 10, 10, 2);
  assert.equal(noShove.shoved, false);
});
