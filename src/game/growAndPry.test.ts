import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addHarvestedPacks,
  applyIntimidateTap,
  createDefaultSaveData,
  generateGrowBuyerOffers,
  getFearRobberyConfig,
  getGrowDurationSeconds,
  getHarvestYieldPerPot,
  purchaseGrowUpgrade,
  sellAllGrowPacks,
  stepFearMeter,
  unlockGrowHouse,
  unlockNextGrowPot,
} from './growAndPry';
import { purchaseMachete, stashEquippedMachete, equipStashedMachete } from './physics';
import {
  GROW_AUTO_TRIMMER_PRICE,
  GROW_BASE_DURATION,
  GROW_HOUSE_UNLOCK_PRICE,
  GROW_HYDRO_DURATION,
  GROW_HYDRO_FEED_PRICE,
  GROW_LED_LIGHTS_PRICE,
  GROW_POT_UNLOCK_PRICES,
  GROW_VIP_MIN_PACKS,
  MACHETES,
  STARTING_BANKED_CASH,
} from './types';

test('new save starts with £300 Banked Cash and locked Grow House with 2 starter pots', () => {
  const save = createDefaultSaveData();
  assert.equal(save.bankedCash, STARTING_BANKED_CASH);
  assert.equal(save.bankedCash, 300);
  assert.equal(save.growHouse.unlocked, false);
  assert.equal(save.growHouse.unlockedPots, 2);
  assert.equal(save.growHouse.packs, 0);
});

test('Southgate Crop House unlocks for £200 and uses harder 110s->70s cycle & tier upgrades', () => {
  const save = createDefaultSaveData();
  const unlock = unlockGrowHouse(save);
  assert.equal(unlock.ok, true);
  assert.equal(save.bankedCash, STARTING_BANKED_CASH - GROW_HOUSE_UNLOCK_PRICE);
  assert.equal(save.growHouse.unlocked, true);

  // Harder base cycle: 110s -> 70s at max Lights
  assert.equal(getGrowDurationSeconds(save.growHouse), GROW_BASE_DURATION);
  assert.equal(GROW_BASE_DURATION, 110);
  assert.equal(getHarvestYieldPerPot(save.growHouse), 1);

  // Cannot buy Pot #3 (£600) with only £100 left
  const tooPoor = unlockNextGrowPot(save);
  assert.equal(tooPoor.ok, false);

  save.bankedCash = 12000;
  const pot3 = unlockNextGrowPot(save);
  assert.equal(pot3.ok, true);
  assert.equal(pot3.newPotCount, 3);
  assert.equal(pot3.price, GROW_POT_UNLOCK_PRICES[2]);
  assert.equal(pot3.price, 600);

  assert.equal(purchaseGrowUpgrade(save, 'ledLights').ok, true);
  assert.equal(purchaseGrowUpgrade(save, 'hydroFeed').ok, true);
  assert.ok(getGrowDurationSeconds(save.growHouse) <= GROW_BASE_DURATION);
  assert.equal(GROW_HYDRO_DURATION, 70);
  assert.equal(purchaseGrowUpgrade(save, 'autoTrimmer').ok, true);

  assert.equal(GROW_LED_LIGHTS_PRICE, 1400);
  assert.equal(GROW_HYDRO_FEED_PRICE, 2600);
  assert.equal(GROW_AUTO_TRIMMER_PRICE, 4500);
});

test('Grow House legacy buyer offers enforce rebalanced price bands & VIP 6+ pack gate', () => {
  const save = createDefaultSaveData();
  unlockGrowHouse(save);
  const offers = generateGrowBuyerOffers(() => 0.5);
  assert.equal(offers.length, 3);

  const local = offers.find((o) => o.id === 'local')!;
  const estate = offers.find((o) => o.id === 'estate')!;
  const vip = offers.find((o) => o.id === 'vip')!;

  assert.ok(local.pricePerPack >= 40 && local.pricePerPack <= 120);
  assert.ok(estate.pricePerPack >= 65 && estate.pricePerPack <= 175);
  assert.ok(vip.pricePerPack >= 100 && vip.pricePerPack <= 260);
  assert.equal(vip.minPacks, GROW_VIP_MIN_PACKS);
  assert.equal(vip.minPacks, 6);

  // 5 packs cannot sell to VIP Connect
  addHarvestedPacks(save, 5);
  assert.equal(sellAllGrowPacks(save, vip).ok, false);

  // 6 packs unlocks VIP Connect and adds Banked Cash
  addHarvestedPacks(save, 1);
  const cashBefore = save.bankedCash;
  const sale = sellAllGrowPacks(save, vip);
  assert.equal(sale.ok, true);
  assert.equal(sale.packsSold, 6);
  assert.equal(sale.earnings, 6 * vip.pricePerPack);
  assert.equal(save.bankedCash, cashBefore + sale.earnings);
  assert.equal(save.growHouse.packs, 0);
});

test('Shopkeeper Fear Meter scales strictly with weapon tier from Rusty Machete up to WW2 Pistol', () => {
  const rusty = getFearRobberyConfig('rusty');
  const serrated = getFearRobberyConfig('serrated');
  const tactical = getFearRobberyConfig('tactical');
  const shotgun = getFearRobberyConfig('shotgun');
  const pistol = getFearRobberyConfig('ww2_pistol');

  assert.ok(rusty.fearPerTap < serrated.fearPerTap);
  assert.ok(serrated.fearPerTap < tactical.fearPerTap);
  assert.ok(tactical.fearPerTap < shotgun.fearPerTap);
  assert.ok(shotgun.fearPerTap < pistol.fearPerTap);

  // Heavy Tactical (highest machete) completes much faster than Rusty Machete
  let state = { fear: 0, nerve: 0 };
  let taps = 0;
  let bonus = 0;
  while (taps < 10) {
    taps++;
    const res = applyIntimidateTap(state, tactical, 600);
    state = res.next;
    if (res.completed) {
      bonus = res.bonusCash;
      break;
    }
  }
  assert.equal(taps, 4); // 26 * 4 = 104 >= 100
  assert.equal(bonus, Math.round(600 * 0.15));

  // WW2 Pistol breaks clerk in 2 taps with +60% bonus
  let pState = { fear: 0, nerve: 0 };
  const p1 = applyIntimidateTap(pState, pistol, 500);
  assert.equal(p1.completed, false);
  const p2 = applyIntimidateTap(p1.next, pistol, 500);
  assert.equal(p2.completed, true);
  assert.equal(p2.bonusCash, 300);

  // Stalling lets clerk nerve reach 100% and trips panic alarm
  const alarmCheck = stepFearMeter({ fear: 40, nerve: 96 }, rusty, 0.25);
  assert.equal(alarmCheck.alarmTripped, true);
  assert.ok(alarmCheck.next.fear < 40);
});

test('Sawn-Off Shotgun (£11,000) and WW2 Service Pistol (£6,500) buy, equip, and stash cleanly once unlocked at Mission 6+ & Rep 60+', () => {
  assert.equal(MACHETES.shotgun.price, 11000);
  assert.equal(MACHETES.shotgun.isFirearm, true);
  assert.equal(MACHETES.shotgun.pellets, 5);

  assert.equal(MACHETES.ww2_pistol.price, 6500);
  assert.equal(MACHETES.ww2_pistol.isFirearm, true);
  assert.equal(MACHETES.ww2_pistol.pellets, 1);

  let save = createDefaultSaveData();
  save.bankedCash = 4000;
  assert.equal(purchaseMachete(save, 'shotgun', { missionIndex: 5, streetRep: 60 }).ok, false);

  save.bankedCash = 20000;
  const buyShotgun = purchaseMachete(save, 'shotgun', { missionIndex: 5, streetRep: 60 });
  assert.equal(buyShotgun.ok, true);
  save = buyShotgun.save;
  assert.equal(save.equippedMachete, 'shotgun');
  assert.equal(save.bankedCash, 9000);

  // Stash shotgun in Safe House locker & buy WW2 pistol
  const stashRes = stashEquippedMachete(save);
  assert.equal(stashRes.ok, true);
  save = stashRes.save;
  assert.equal(save.equippedMachete, null);
  assert.deepEqual(save.stashedMachetes, ['shotgun']);

  const buyPistol = purchaseMachete(save, 'ww2_pistol', { missionIndex: 5, streetRep: 60 });
  assert.equal(buyPistol.ok, true);
  save = buyPistol.save;
  assert.equal(save.equippedMachete, 'ww2_pistol');
  assert.equal(save.bankedCash, 2500);

  // Swap back to stashed shotgun
  const equipRes = equipStashedMachete(save, 'shotgun');
  assert.equal(equipRes.ok, true);
  save = equipRes.save;
  assert.equal(save.equippedMachete, 'shotgun');
  assert.deepEqual(save.stashedMachetes, ['ww2_pistol']);
});
