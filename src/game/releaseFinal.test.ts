import test from 'node:test';
import assert from 'node:assert/strict';

import { buildLondonMap } from './mapData';
import {
  FIREARM_LIST,
  MACHETES,
  MELEE_BLADE_LIST,
  PISTOL_AMMO_PRICE,
  SHOTGUN_AMMO_PRICE,
  UNDERGROUND_ARMS_MIN_MISSION,
  UNDERGROUND_ARMS_MIN_REP,
} from './types';
import {
  BLADE_CLASH_OPENING_SEC,
  BLADE_CLASH_RECOIL_PX,
  ENEMY_POISE_MAX_DEFAULT,
  GATSO_SPEED_THRESHOLD,
  SOUTHERN_TRAIN_MAX_INTERVAL_SEC,
  SOUTHERN_TRAIN_MIN_INTERVAL_SEC,
  WEAPON_AUTO_SHEATHE_SEC,
  WEAPON_DRAW_DURATION_SEC,
  computeEnemyIncomingDamage,
  createInitialSouthernTrainState,
  evaluateBladeClash,
  evaluateEnemyHitPoise,
  isInsideArmourerContainer,
  isUndergroundArmsUnlocked,
  rollEnemyComboStrikes,
  stepSouthernTrainSchedule,
  stepWeaponDrawState,
  triggerWeaponDraw,
} from './physics';
import {
  ESTATE_DRILL_LOWPASS_HZ,
  ESTATE_DRILL_RADIUS_PX,
  TRAIN_AUDIO_RADIUS_PX,
  computeEstateDrillProximityGain,
  computeTrainProximityGain,
} from './audioContextManager';
import { RADIO_STATIONS } from './releasePolish';
import { chooseRivalLoadout, isPointOnStreetRoadway } from './streetLife';
import {
  LondonLifeManager,
  SOUTH_LONDON_BANTER_PAIRS,
  snapSleeperToPavement,
} from './londonLife';

test('Concealed knives stay hidden when walking, draw in 0.18s on combat, and auto-sheathe after 5s', () => {
  const actor: {
    weaponDrawn?: boolean;
    weaponDrawTimer?: number;
    weaponDrawProgress?: number;
    combatSheatheTimer?: number;
  } = { weaponDrawn: false, weaponDrawTimer: 0, weaponDrawProgress: 0, combatSheatheTimer: 0 };

  assert.equal(stepWeaponDrawState(actor, 0.5, true, false), 'concealed');
  assert.equal(actor.weaponDrawn, false);

  const justDrew = triggerWeaponDraw(actor, true);
  assert.equal(justDrew, true);
  assert.equal(actor.weaponDrawn, true);
  assert.equal(actor.weaponDrawTimer, WEAPON_DRAW_DURATION_SEC);
  assert.equal(actor.combatSheatheTimer, WEAPON_AUTO_SHEATHE_SEC);

  assert.equal(stepWeaponDrawState(actor, 0.09, true, true), 'drawing');
  assert.ok((actor.weaponDrawProgress ?? 0) > 0.3 && (actor.weaponDrawProgress ?? 0) < 1);

  stepWeaponDrawState(actor, 0.12, true, true);
  assert.equal(stepWeaponDrawState(actor, 0.016, true, true), 'drawn');
  assert.equal(actor.weaponDrawProgress, 1);

  assert.equal(stepWeaponDrawState(actor, 3.0, true, true), 'drawn');
  assert.equal(actor.combatSheatheTimer, WEAPON_AUTO_SHEATHE_SEC);

  assert.equal(stepWeaponDrawState(actor, 4.5, true, false), 'drawn');
  assert.equal(actor.weaponDrawn, true);

  assert.equal(stepWeaponDrawState(actor, 0.6, true, false), 'sheathed');
  assert.equal(actor.weaponDrawn, false);
  assert.equal(actor.weaponDrawProgress, 0);
});

test('Skill-based Blade Clash only triggers on readable guard or simultaneous swing with 25px recoil & 0.35s opening', () => {
  const openHit = evaluateBladeClash({
    attackerHasBlade: true,
    defenderHasBlade: true,
    isKick: false,
    defenderGuarding: false,
    defenderSimultaneousSwing: false,
    defenderClashVulnerable: false,
    defenderClashCooldown: 0,
    defenderKnockedDown: false,
  });
  assert.equal(openHit.clashed, false);
  assert.equal(openHit.recoilPx, 0);

  const guardClash = evaluateBladeClash({
    attackerHasBlade: true,
    defenderHasBlade: true,
    isKick: false,
    defenderGuarding: true,
    defenderSimultaneousSwing: false,
    defenderClashVulnerable: false,
    defenderClashCooldown: 0,
    defenderKnockedDown: false,
  });
  assert.equal(guardClash.clashed, true);
  assert.equal(guardClash.recoilPx, BLADE_CLASH_RECOIL_PX);
  assert.equal(guardClash.openingWindowSec, BLADE_CLASH_OPENING_SEC);

  const simClash = evaluateBladeClash({
    attackerHasBlade: true,
    defenderHasBlade: true,
    isKick: false,
    defenderGuarding: false,
    defenderSimultaneousSwing: true,
    defenderClashVulnerable: false,
    defenderClashCooldown: 0,
    defenderKnockedDown: false,
  });
  assert.equal(simClash.clashed, true);

  const followUp = evaluateBladeClash({
    attackerHasBlade: true,
    defenderHasBlade: true,
    isKick: false,
    defenderGuarding: true,
    defenderSimultaneousSwing: true,
    defenderClashVulnerable: true,
    defenderClashCooldown: 0,
    defenderKnockedDown: false,
  });
  assert.equal(followUp.clashed, false);
});

test('Strict player firearm scarcity (Container 09 Mission 6+ & Rep 60+, £6,500/£11,000/£400) while street rivals have tougher HP, poise, defence, combos & more common shootings', () => {
  const map = buildLondonMap();

  // Player Blade Shop stays strictly melee-only
  assert.ok(MELEE_BLADE_LIST.length >= 3);
  assert.ok(MELEE_BLADE_LIST.every((w) => !w.isFirearm));

  // Player firearms stay strictly locked & expensive in Ironworks Container 09
  assert.equal(FIREARM_LIST.length, 2);
  assert.equal(MACHETES.ww2_pistol.price, 6500);
  assert.equal(MACHETES.shotgun.price, 11000);
  assert.equal(PISTOL_AMMO_PRICE, 400);
  assert.equal(SHOTGUN_AMMO_PRICE, 400);

  assert.equal(UNDERGROUND_ARMS_MIN_MISSION, 5);
  assert.equal(UNDERGROUND_ARMS_MIN_REP, 60);
  assert.equal(isUndergroundArmsUnlocked(0, 100), false);
  assert.equal(isUndergroundArmsUnlocked(4, 100), false);
  assert.equal(isUndergroundArmsUnlocked(5, 59), false);
  assert.equal(isUndergroundArmsUnlocked(5, 60), true);
  assert.equal(isUndergroundArmsUnlocked(9, 85), true);

  assert.ok(map.armourerContainer);
  assert.equal(
    isInsideArmourerContainer(map.armourerContainer.doorX, map.armourerContainer.doorY, map),
    true
  );
  assert.equal(isInsideArmourerContainer(12000, 12000, map), false);

  // Enemies NEVER drop flat onto the floor on the first open hit (poise holds strong!)
  const firstOpenHit = evaluateEnemyHitPoise({
    currentPoise: ENEMY_POISE_MAX_DEFAULT,
    maxPoise: ENEMY_POISE_MAX_DEFAULT,
    hpAfterHit: 160,
    maxHp: 195,
    attackType: 'blade',
    isComboFinisher: false,
    isOpenCounter: true,
  });
  assert.equal(firstOpenHit.shouldKnockDown, false);
  assert.ok(firstOpenHit.nextPoise > 0);

  // Even a first heavy kick does NOT drop a fresh full-poise rival on hit #1
  const firstKick = evaluateEnemyHitPoise({
    currentPoise: ENEMY_POISE_MAX_DEFAULT,
    maxPoise: ENEMY_POISE_MAX_DEFAULT,
    hpAfterHit: 170,
    maxHp: 195,
    attackType: 'kick',
    isComboFinisher: false,
    isOpenCounter: false,
  });
  assert.equal(firstKick.shouldKnockDown, false);

  // Sustained hits breaking poise DO knock the rival down cleanly
  let poise = ENEMY_POISE_MAX_DEFAULT;
  let knocked = false;
  for (let hit = 0; hit < 4; hit++) {
    const res = evaluateEnemyHitPoise({
      currentPoise: poise,
      maxPoise: ENEMY_POISE_MAX_DEFAULT,
      hpAfterHit: 120 - hit * 20,
      maxHp: 195,
      attackType: hit === 3 ? 'kick' : 'blade',
      isComboFinisher: hit === 2,
      isOpenCounter: false,
    });
    poise = res.nextPoise;
    if (res.shouldKnockDown) knocked = true;
  }
  assert.equal(knocked, true);

  // Guarding rivals mitigate incoming damage (stronger defence)
  const guarded = computeEnemyIncomingDamage(40, true, false, false, true);
  assert.equal(guarded.blockedPartial, true);
  assert.ok(guarded.finalDamage <= 20);

  // Rivals chain 2-3 consecutive melee strikes
  assert.ok(rollEnemyComboStrikes(true, true, 0.2) === 3);
  assert.ok(rollEnemyComboStrikes(true, false, 0.8) === 2);

  // Street rivals now feature noticeably more common armed shooters (pistols + shotgunners)
  let shooters = 0;
  for (let seed = 0; seed < 100; seed++) {
    const loadout = chooseRivalLoadout(seed);
    assert.ok(loadout.hp >= 155);
    assert.ok(loadout.poise >= 100);
    if (loadout.isGunman) shooters++;
  }
  assert.ok(shooters >= 24 && shooters <= 34, `Expected 24-34% rival shooters, got ${shooters}%`);
});

test('Web Audio proximity helpers (estate 750px/380Hz drill, 720px train) and Pirate Radio station labels', () => {
  assert.equal(ESTATE_DRILL_RADIUS_PX, 750);
  assert.equal(ESTATE_DRILL_LOWPASS_HZ, 380);
  assert.equal(TRAIN_AUDIO_RADIUS_PX, 720);

  assert.equal(computeEstateDrillProximityGain(50), 1);
  assert.ok(computeEstateDrillProximityGain(400) > 0 && computeEstateDrillProximityGain(400) < 1);
  assert.equal(computeEstateDrillProximityGain(750), 0);
  assert.equal(computeEstateDrillProximityGain(1200), 0);

  assert.equal(computeTrainProximityGain(80), 1);
  assert.ok(computeTrainProximityGain(420) > 0 && computeTrainProximityGain(420) < 1);
  assert.equal(computeTrainProximityGain(720), 0);

  const labels = RADIO_STATIONS.map((s) => s.label);
  assert.deepEqual(labels, ['94.8 DRILL FM', '102.4 UKG FM', '88.2 DUB FM', 'RADIO OFF']);
});

test('Active British Southern 4-car commuter train cycles every 25-35s across the 24,000px viaduct', () => {
  let train = createInitialSouthernTrainState(24900, 1);
  assert.equal(train.active, true);
  assert.equal(train.passCount, 1);

  let exited = false;
  for (let i = 0; i < 40; i++) {
    const step = stepSouthernTrainSchedule(train, 0.25, 24000, () => 0.5);
    train = step.state;
    if (!train.active) {
      exited = true;
      break;
    }
  }
  assert.equal(exited, true);
  assert.equal(train.dir, -1);
  assert.ok(
    train.waitTimer >= SOUTHERN_TRAIN_MIN_INTERVAL_SEC &&
      train.waitTimer <= SOUTHERN_TRAIN_MAX_INTERVAL_SEC
  );
  assert.equal(train.waitTimer, 30);

  let dispatched = false;
  for (let i = 0; i < 130; i++) {
    const step = stepSouthernTrainSchedule(train, 0.25, 24000, () => 0.5);
    train = step.state;
    if (step.justDispatched) {
      dispatched = true;
      break;
    }
  }
  assert.equal(dispatched, true);
  assert.equal(train.active, true);
  assert.equal(train.passCount, 2);
});

test('Gatso speed cameras trigger at 45 mph (237 px/s), Underground station & Sainsbury Local exist, rough sleepers stay off asphalt, roundabout sleeper is on central island, and 24+ corner fiends spawn', () => {
  const map = buildLondonMap();

  assert.equal(GATSO_SPEED_THRESHOLD, 237);
  assert.equal(Math.round(GATSO_SPEED_THRESHOLD * 0.19), 45);
  let gatsoCount = 0;
  for (const row of map.cityGrid) {
    for (const block of row) {
      for (const p of block.props) {
        if (p.kind === 'gatso_camera') gatsoCount++;
      }
    }
  }
  assert.ok(gatsoCount >= 4, `Expected >=4 roadside Gatso speed cameras, got ${gatsoCount}`);

  assert.ok(map.undergroundStation);
  assert.equal(map.undergroundStation.name, 'CROW HEATH UNDERGROUND');
  assert.ok(map.sainsburysLocalDoor);

  const life = new LondonLifeManager();
  life.reset(map);

  assert.ok(life.sleepers.length >= 10, `Expected >=10 rough sleepers, got ${life.sleepers.length}`);

  const tubeSleepers = life.sleepers.filter(
    (s) =>
      Math.hypot(
        s.x - map.undergroundStation.entranceX,
        s.y - map.undergroundStation.entranceY
      ) < 160
  );
  assert.ok(tubeSleepers.length >= 2, `Expected >=2 rough sleepers outside Tube station, got ${tubeSleepers.length}`);

  const rb = map.roundabouts[0];
  assert.ok(rb);
  const roundaboutSleepers = life.sleepers.filter(
    (s) => Math.hypot(s.x - rb.cx, s.y - rb.cy) < rb.outerRadius + 16
  );
  assert.equal(roundaboutSleepers.length, 0, 'Main spawn roundabout must have zero homeless sleepers');

  const roundaboutBlockingProps = map.props.filter(
    (p) => Math.hypot(p.x - rb.cx, p.y - rb.cy) < rb.outerRadius + 16
  );
  assert.equal(roundaboutBlockingProps.length, 0, 'Main spawn roundabout must have zero post boxes or blocking street props');

  for (const s of life.sleepers) {
    assert.equal(
      isPointOnStreetRoadway(s.x, s.y, map),
      false,
      `Rough sleeper #${s.id} at (${Math.round(s.x)}, ${Math.round(s.y)}) must never sit on vehicle asphalt`
    );
  }

  const roadTestPt = snapSleeperToPavement(12000, 12000, map, 22);
  assert.equal(isPointOnStreetRoadway(roadTestPt.x, roadTestPt.y, map), false);

  assert.ok(
    life.fiends.length >= 24,
    `Expected >=24 corner fiends across South London, got ${life.fiends.length}`
  );
});

test('Expanded UK street banter pool (75+ exchanges covering PIP/DWP, rent/food banks, £4,500 car insurance, CCTV, and Central London)', () => {
  assert.ok(
    SOUTH_LONDON_BANTER_PAIRS.length >= 75,
    `Expected >=75 UK street banter pairs, got ${SOUTH_LONDON_BANTER_PAIRS.length}`
  );

  const combined = SOUTH_LONDON_BANTER_PAIRS.map((p) => `${p.lineA} ${p.lineB}`).join(' ');
  assert.match(combined, /PIP/i);
  assert.match(combined, /DWP/i);
  assert.match(combined, /food bank/i);
  assert.match(combined, /4,500|four grand|insurance/i);
  assert.match(combined, /CCTV|camera/i);
  assert.match(combined, /Central London/i);
});

test('5 new lightweight South London street events spawn cleanly (max 1 active) and car_alarm_kick awards £25 when kicked', () => {
  const map = buildLondonMap();
  const life = new LondonLifeManager();
  life.reset(map);

  const newKinds = [
    'car_alarm_kick',
    'bus_stop_argument',
    'card_declined_walk',
    'dropped_wings_spill',
    'chicken_shop_playfight',
  ] as const;

  for (const kind of newKinds) {
    const ev = life.spawnAmbientEventNear(kind, 12000, 12190, map);
    assert.equal(ev.kind, kind);
    assert.equal(life.activeAmbientEvent?.kind, kind);
    assert.ok(ev.entities.length >= 1 && ev.entities.length <= 4);
    assert.ok(Math.hypot(ev.x - 12000, ev.y - 12190) <= 1100);
  }

  const alarmEv = life.spawnAmbientEventNear('car_alarm_kick', 12000, 12190, map);
  let earnedBanked = 0;
  let toastMsg = '';
  const hit = life.handlePlayerAttackAt(alarmEv.x, alarmEv.y, 40, 25, map, {
    onAdjustCash: (_hot: number, banked: number) => {
      earnedBanked += banked;
      return true;
    },
    onReduceWantedStars: () => {},
    onToast: (msg: string) => {
      toastMsg = msg;
    },
    onHealPlayer: () => {},
    onDamagePlayer: () => {},
    onBuskerNote: () => {},
    onPigeonScatter: () => {},
    onBarberTrimSfx: () => {},
    onCrimeNearPedestrians: () => {},
  });
  assert.equal(hit, true);
  assert.equal(alarmEv.alarmSilenced, true);
  assert.equal(earnedBanked, 25);
  assert.match(toastMsg, /£25/);
});
