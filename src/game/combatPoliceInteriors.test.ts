import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK_DAMAGE_MULTIPLIER,
  evaluatePlayerBlockOrParry,
  PERFECT_PARRY_HITSTOP_SEC,
  PERFECT_PARRY_STUN_SEC,
  PERFECT_PARRY_WINDOW_SEC,
  POLICE_DUAL_BAILOUT_DIST_PX,
  POLICE_DUAL_BAILOUT_SLOW_MPH,
  POUNCE_LUNGE_BURST_PX,
  shouldPoliceDualBailOut,
  shouldTriggerPounceLunge,
  STOP_SEARCH_COOLDOWN_SEC,
  STOP_SEARCH_DURATION_SEC,
  STOP_SEARCH_TRIGGER_DIST_PX,
} from './physics';
import {
  findNearbyInteriorDoor,
  INTERIOR_EXIT_MAT,
  InteriorCallbacks,
  InteriorManager,
  InteriorPlayerContext,
} from './interiors';
import { buildLondonMap } from './mapData';
import { CHARACTER_BIO_ORDER, CHARACTER_PROFILES } from '../components/CharacterPortraits';

function createDummyContext(): InteriorPlayerContext {
  return {
    hp: 100,
    maxHp: 100,
    bankedCash: 1000,
    hotCash: 0,
    sprintStamina: 100,
    equippedMachete: null,
    stashedMachetes: [],
    headwear: 'none',
    weaponDrawn: false,
    storyCompleted: false,
  };
}

function createDummyCallbacks(events: string[]): InteriorCallbacks {
  return {
    onSpendCash: () => true,
    onHealPlayer: () => {},
    onRestoreSprintStamina: () => {},
    onGrantHotCash: () => {},
    onTriggerPoliceCall999: () => {},
    onShopRobbedExit: () => {},
    onRestAndHeal: () => {},
    onCycleHeadwear: () => 'none',
    onStashOrEquipLocker: () => {},
    onLaunderHotCash: () => {},
    onDrawWeaponInside: () => {},
    onToast: (text) => events.push(`toast:${text}`),
    onPlayCashSfx: () => events.push('sfx:cash'),
    onPlayAlarmSfx: () => events.push('sfx:alarm'),
    onPlayImpactSfx: () => events.push('sfx:impact'),
  };
}

test('evaluatePlayerBlockOrParry handles unblocked hits, 75% guard block, and 0.18s Perfect Parry', () => {
  assert.equal(PERFECT_PARRY_WINDOW_SEC, 0.18);
  assert.equal(PERFECT_PARRY_HITSTOP_SEC, 0.035);
  assert.equal(PERFECT_PARRY_STUN_SEC, 0.6);
  assert.equal(BLOCK_DAMAGE_MULTIPLIER, 0.25);

  const unblocked = evaluatePlayerBlockOrParry(false, 0, 20);
  assert.equal(unblocked.blocked, false);
  assert.equal(unblocked.parried, false);
  assert.equal(unblocked.finalDamage, 20);
  assert.equal(unblocked.preventStagger, false);

  const parried = evaluatePlayerBlockOrParry(true, 0.12, 24);
  assert.equal(parried.parried, true);
  assert.equal(parried.blocked, true);
  assert.equal(parried.finalDamage, 0);
  assert.equal(parried.hitstopSec, 0.035);
  assert.equal(parried.attackerStunSec, 0.6);
  assert.equal(parried.preventStagger, true);

  const guarded = evaluatePlayerBlockOrParry(true, 0.45, 20);
  assert.equal(guarded.parried, false);
  assert.equal(guarded.blocked, true);
  assert.equal(guarded.finalDamage, 5);
  assert.equal(guarded.hitstopSec, 0);
  assert.equal(guarded.attackerStunSec, 0);
  assert.equal(guarded.preventStagger, true);
});

test('shouldTriggerPounceLunge activates 75px burst only when sprinting or closing within lunge range', () => {
  assert.equal(POUNCE_LUNGE_BURST_PX, 75);
  assert.equal(shouldTriggerPounceLunge(true, false, 110), true);
  assert.equal(shouldTriggerPounceLunge(false, true, 90), true);
  assert.equal(shouldTriggerPounceLunge(false, false, 90), false);
  assert.equal(shouldTriggerPounceLunge(true, true, 30), false);
  assert.equal(shouldTriggerPounceLunge(true, true, 210), false);
});

test('shouldPoliceDualBailOut triggers at <=170px catchup OR <10mph beside Devon on foot', () => {
  assert.equal(POLICE_DUAL_BAILOUT_DIST_PX, 170);
  assert.equal(POLICE_DUAL_BAILOUT_SLOW_MPH, 10);
  assert.equal(STOP_SEARCH_COOLDOWN_SEC, 240);
  assert.equal(STOP_SEARCH_DURATION_SEC, 3.5);
  assert.equal(STOP_SEARCH_TRIGGER_DIST_PX, 130);

  // Close catchup at high speed -> bail out immediately
  assert.equal(
    shouldPoliceDualBailOut({
      activeChase: true,
      playerOnFoot: true,
      distToPlayer: 160,
      speedPx: 220,
      occupantsRemaining: 2,
    }),
    true
  );

  // Slowed below 10 mph (< ~52.6 px/s) beside Devon -> bail out immediately
  assert.equal(
    shouldPoliceDualBailOut({
      activeChase: true,
      playerOnFoot: true,
      distToPlayer: 230,
      speedPx: 30,
      occupantsRemaining: 2,
    }),
    true
  );

  // Driving in car -> do not bail out
  assert.equal(
    shouldPoliceDualBailOut({
      activeChase: true,
      playerOnFoot: false,
      distToPlayer: 110,
      speedPx: 20,
      occupantsRemaining: 2,
    }),
    false
  );

  // Empty cruiser -> do not bail out
  assert.equal(
    shouldPoliceDualBailOut({
      activeChase: true,
      playerOnFoot: true,
      distToPlayer: 100,
      speedPx: 10,
      occupantsRemaining: 0,
    }),
    false
  );
});

test('findNearbyInteriorDoor detects both Crow Heath Police Station and NHS Hospital A&E entrances', () => {
  const map = buildLondonMap();
  const policeDoor = findNearbyInteriorDoor(
    map.policeStation.custodyDoorX,
    map.policeStation.custodyDoorY,
    map
  );
  assert.ok(policeDoor);
  assert.equal(policeDoor.kind, 'police_station');

  const hospitalDoor = findNearbyInteriorDoor(map.hospital.doorX, map.hospital.doorY, map);
  assert.ok(hospitalDoor);
  assert.equal(hospitalDoor.kind, 'hospital');
});

test('Walkable UK Police Station Custody Cell locks for 1.5s, buzzes open, then lets Devon exit to releaseX/Y', () => {
  const mgr = new InteriorManager();
  const events: string[] = [];
  const cb = createDummyCallbacks(events);
  const ctx = createDummyContext();

  mgr.enter(
    'police_station',
    { x: 1000, y: 2000, angle: Math.PI / 2 },
    {
      shopId: 'police_station',
      shopName: 'CROW HEATH POLICE STATION',
      arrestMode: true,
      arrestBanner: 'PROCESSED & BAILED — ILLEGAL WEAPONS CONFISCATED',
    }
  );

  assert.equal(mgr.activeInterior, 'police_station');
  assert.equal(mgr.custodyCellLocked, true);
  assert.equal(mgr.custodyUnlockTimer, 1.5);
  assert.equal(mgr.px, 430);
  assert.equal(mgr.py, 186);

  // Trying to exit while locked should be blocked
  const earlyExit = mgr.exit();
  assert.equal(earlyExit, null);
  assert.equal(mgr.activeInterior, 'police_station');

  // Advance 1.6s in small frames -> cell buzzes & unlocks
  for (let i = 0; i < 32; i++) {
    mgr.update(0.05, { moveX: 0, moveY: 0, sprint: false, attackPressed: false }, ctx, cb);
  }
  assert.equal(mgr.custodyCellLocked, false);
  assert.ok(events.includes('sfx:alarm'));

  // Now Devon can walk out to the exit mat and return outside
  mgr.px = INTERIOR_EXIT_MAT.x + INTERIOR_EXIT_MAT.w * 0.5;
  mgr.py = INTERIOR_EXIT_MAT.y + 10;
  const released = mgr.exit();
  assert.ok(released);
  assert.equal(released.returnPos.x, 1000);
  assert.equal(released.returnPos.y, 2000);
  assert.equal(mgr.activeInterior, null);
});

test('Walkable NHS Hospital A&E spawns Devon beside treatment bed and returns outside cleanly on exit', () => {
  const mgr = new InteriorManager();
  const events: string[] = [];
  const cb = createDummyCallbacks(events);

  mgr.enter(
    'hospital',
    { x: 3400, y: 4200, angle: -Math.PI / 2 },
    {
      shopId: 'hospital',
      shopName: 'CROW HEATH GENERAL A&E',
      hospitalRespawnMode: true,
      hospitalBanner: 'HOSPITALIZED — MISSION FAILED & WEAPONS LOST',
    }
  );

  assert.equal(mgr.activeInterior, 'hospital');
  assert.equal(mgr.px, 236);
  assert.equal(mgr.py, 205);
  assert.equal(mgr.statusNote, 'HOSPITALIZED — MISSION FAILED & WEAPONS LOST');

  const exited = mgr.exit();
  assert.ok(exited);
  assert.equal(exited.returnPos.x, 3400);
  assert.equal(exited.returnPos.y, 4200);
  assert.equal(mgr.activeInterior, null);
});

test('CONTACTS & BIOS roster contains all 6 core South London characters with turf, status, and bio', () => {
  assert.deepEqual([...CHARACTER_BIO_ORDER], ['DEVON', 'MARCIA', 'RAY', 'KIERAN', 'DREZ', 'MERCER']);
  for (const id of CHARACTER_BIO_ORDER) {
    const profile = CHARACTER_PROFILES[id];
    assert.ok(profile, `Missing profile for ${id}`);
    assert.ok(profile.turf.trim().length > 0, `Missing turf for ${id}`);
    assert.ok(profile.status.trim().length > 0, `Missing status for ${id}`);
    assert.ok(profile.bio.trim().length > 15, `Missing detailed bio for ${id}`);
  }
});
