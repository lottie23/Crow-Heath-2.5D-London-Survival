import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import { calculateWantedStars } from './physics';
import {
  applyGunfireTrafficPanic,
  chooseEstateKnifeLoadout,
  chooseRivalLoadout,
  clampCivilianOutOfRoadway,
  computePitManeuverSpin,
  computeTpacDirective,
  decidePedestrianReaction,
  findCrosswalkNearCorner,
  findPavementSpawnPoint,
  getTargetPoliceMixForStars,
  getTrafficLightState,
  isCouncilEstateZone,
  isPedestrianCrosswalkGreen,
  isPointClearOfBuildings,
  isPointOnStreetRoadway,
  pickConversationPair,
  SOUTH_LONDON_CONVERSATIONS,
  stepSwatLaserBurst,
  SWAT_BURST_ROUNDS,
  SWAT_LASER_LOCK_TIME,
  triggerTrafficCrash,
} from './streetLife';
import { spawnInitialTraffic } from './traffic';
import { StreetEvent } from './types';

test('5-star wanted level triggers at 3800+ heat and dispatches armored SWAT SUVs', () => {
  assert.equal(calculateWantedStars(0, 0), 0);
  assert.equal(calculateWantedStars(150, 0), 1);
  assert.equal(calculateWantedStars(700, 0), 2);
  assert.equal(calculateWantedStars(1500, 0), 3);
  assert.equal(calculateWantedStars(2500, 0), 4);
  assert.equal(calculateWantedStars(3850, 0), 5);
  assert.equal(calculateWantedStars(1200, 2700), 5);

  const mix4 = getTargetPoliceMixForStars(4);
  assert.equal(mix4.includes('swat_suv'), false);

  const mix5 = getTargetPoliceMixForStars(5);
  assert.ok(mix5.filter((a) => a === 'swat_suv').length >= 3, '5★ must deploy multiple armored SWAT SUVs');
});

test('rival loadouts are tougher with high HP/poise, majority blades, and more common armed shooters (pistols + shotgunners)', () => {
  let knives = 0;
  let guns = 0;
  let shotguns = 0;
  let fists = 0;

  for (let s = 0; s < 100; s++) {
    const loadout = chooseRivalLoadout(s);
    assert.ok(loadout.hp >= 155, `all rivals should have boosted combat HP (>=155), got ${loadout.hp}`);
    assert.ok(loadout.poise >= 100, `all rivals should have poise >=100, got ${loadout.poise}`);
    assert.ok(loadout.chaseSpeed >= 155, 'rivals should move aggressively in fights');
    if (loadout.isShotgunner) {
      shotguns++;
      guns++;
    } else if (loadout.isGunman) {
      guns++;
    } else if (loadout.weapon !== 'fists') {
      knives++;
    } else {
      fists++;
    }
  }

  assert.ok(knives >= 55, `expected majority blades, got ${knives}%`);
  assert.ok(guns >= 24 && guns <= 34, `expected more common enemy shooters (24-34%), got ${guns}%`);
  assert.ok(shotguns >= 4 && shotguns <= 10, `expected shotgun enforcers subset, got ${shotguns}%`);
  assert.ok(fists <= 15, `expected small unarmed brawler fraction, got ${fists}%`);
});

test('pedestrians run for their lives on shooting, and split record/run on knife fights and police sirens', () => {
  const gunEvent: StreetEvent[] = [
    { x: 100, y: 100, kind: 'gunfire', radius: 460, ttl: 2 },
  ];
  const onGun = decidePedestrianReaction({ x: 220, y: 100, phonePersonality: 0.05 }, gunEvent);
  assert.equal(onGun.behavior, 'fleeing');

  const knifeEvent: StreetEvent[] = [
    { x: 100, y: 100, kind: 'knife_fight', radius: 260, ttl: 2 },
  ];
  assert.equal(
    decidePedestrianReaction({ x: 190, y: 100, phonePersonality: 0.2 }, knifeEvent).behavior,
    'recording'
  );
  assert.equal(
    decidePedestrianReaction({ x: 190, y: 100, phonePersonality: 0.85 }, knifeEvent).behavior,
    'fleeing'
  );

  const policeEvent: StreetEvent[] = [
    { x: 100, y: 100, kind: 'police_sirens', radius: 330, ttl: 2 },
  ];
  assert.equal(
    decidePedestrianReaction({ x: 240, y: 100, phonePersonality: 0.15 }, policeEvent).behavior,
    'recording'
  );
  assert.equal(
    decidePedestrianReaction({ x: 240, y: 100, phonePersonality: 0.75 }, policeEvent).behavior,
    'fleeing'
  );

  const mixedEvents: StreetEvent[] = [
    { x: 100, y: 100, kind: 'police_sirens', radius: 330, ttl: 2 },
    { x: 110, y: 100, kind: 'gunfire', radius: 460, ttl: 2 },
  ];
  assert.equal(
    decidePedestrianReaction({ x: 200, y: 100, phonePersonality: 0.1 }, mixedEvents).behavior,
    'fleeing'
  );
});

test('gunfire panics nearby civilian traffic and bullet impacts trigger spinout crashes', () => {
  const map = buildLondonMap();
  const traffic = spawnInitialTraffic(map, 12);
  const target = traffic[0];

  const startled = applyGunfireTrafficPanic(traffic, target.x + 25, target.y, 400);
  assert.ok(startled >= 1);
  assert.ok((target.panicTimer ?? 0) > 2.0);
  assert.ok(Math.abs(target.panicSteer ?? 0) > 0.3);

  const prevHp = target.hp;
  triggerTrafficCrash(target, 1, 0, 55, 1);
  assert.equal(target.hp, prevHp - 55);
  assert.ok((target.crashedTimer ?? 0) >= 10);
  assert.ok(Math.abs(target.spinVel ?? 0) > 2.5);
});

test('pavement spawner strictly places pedestrians on sidewalks, never on active road asphalt', () => {
  const map = buildLondonMap();
  let found = 0;
  for (let i = 0; i < 20; i++) {
    const pt = findPavementSpawnPoint(map.spawn.x, map.spawn.y, map, i + 1, 120, 900);
    if (pt) {
      found++;
      assert.equal(
        isPointOnStreetRoadway(pt.x, pt.y, map, 4),
        false,
        `spawned pavement point (${pt.x}, ${pt.y}) must not sit on roadway asphalt`
      );
    }
  }
  assert.ok(found >= 12, `expected plentiful pavement spawn points, got ${found}/20`);
});

test('UK traffic lights alternate pedestrian green men cleanly and civilians clamp off asphalt mid-block', () => {
  const phaseA = getTrafficLightState(2.0);
  assert.equal(phaseA.ewVehicle, 'green');
  assert.equal(phaseA.nsVehicle, 'red');
  assert.equal(isPedestrianCrosswalkGreen('h', 2.0), true);
  assert.equal(isPedestrianCrosswalkGreen('v', 2.0), false);

  const amberA = getTrafficLightState(6.2);
  assert.equal(amberA.ewVehicle, 'amber');
  assert.equal(isPedestrianCrosswalkGreen('h', 6.2), false);
  assert.equal(isPedestrianCrosswalkGreen('v', 6.2), false);

  const phaseB = getTrafficLightState(9.5);
  assert.equal(phaseB.nsVehicle, 'green');
  assert.equal(phaseB.ewVehicle, 'red');
  assert.equal(isPedestrianCrosswalkGreen('v', 9.5), true);
  assert.equal(isPedestrianCrosswalkGreen('h', 9.5), false);

  const map = buildLondonMap();
  // Point safely on pavement vs attempting to step into north road asphalt of block (12, 11)
  const safeX = 11500;
  const safeY = 12215; // south of arterial road (12000..12196)
  assert.equal(isPointOnStreetRoadway(safeX, safeY, map, 4), false);
  assert.equal(isPointOnStreetRoadway(safeX, 12100, map, 4), true);

  const clamped = clampCivilianOutOfRoadway(safeX, 12180, safeX, safeY, map);
  assert.equal(clamped.hitCurb, true);
  assert.equal(isPointOnStreetRoadway(clamped.x, clamped.y, map, 4), false);

  // Official Sainsburies traffic-light crossing at col=11, y=13550 is discoverable
  const cw = findCrosswalkNearCorner(10982, 13550, map, 120);
  assert.ok(cw !== null, 'Sainsburies traffic-light crosswalk should be found');
  assert.equal(cw.axis, 'h');
});

test('South London conversations and Met Police TPAC / PIT maneuver helpers behave deterministically', () => {
  assert.ok(SOUTH_LONDON_CONVERSATIONS.length >= 8);
  const [lineA, lineB] = pickConversationPair(3);
  assert.ok(lineA.length > 5 && lineB.length > 5);

  const target = { x: 12000, y: 12050, vx: 220, vy: 0, angle: 0, speed: 220 };
  const pitUnit = { id: 1, x: 11880, y: 12070, angle: 0, archetype: 'interceptor' as const, ramCooldown: 0, ramWindup: 0 };
  const leadUnit = { id: 2, x: 11920, y: 12050, angle: 0, archetype: 'panda' as const, ramCooldown: 0, ramWindup: 0 };
  const flankUnit = { id: 3, x: 11970, y: 12110, angle: 0, archetype: 'tactical' as const, ramCooldown: 0, ramWindup: 0 };

  const d0 = computeTpacDirective(pitUnit, target, 0, true);
  assert.equal(d0.role, 'pit_ram');
  assert.equal(d0.shouldRam, true);

  const d1 = computeTpacDirective(leadUnit, target, 1, true);
  assert.equal(d1.role, 'lead_block');
  assert.ok(d1.targetX > target.x + 100, 'lead blocker should overtake ahead of Devon');

  const d2 = computeTpacDirective(flankUnit, target, 2, true);
  assert.equal(d2.role, 'flank_right');

  const spinRight = computePitManeuverSpin(11960, 12080, 12000, 12050, 0, 240);
  const spinLeft = computePitManeuverSpin(11960, 12020, 12000, 12050, 0, 240);
  assert.ok(spinRight !== 0 && spinLeft !== 0);
  assert.equal(Math.sign(spinRight), -Math.sign(spinLeft), 'PIT from opposite flanks must spin opposite directions');
});

test('map contains massive SAINSBURIES superstore + big carpark, meat shops with fruit stands, and non-linear distributed robberies', () => {
  const map = buildLondonMap();

  // 1. Massive SAINSBURIES Superstore + Big Carpark
  assert.ok(map.supermarket, 'map.supermarket landmark must be defined');
  assert.ok(map.supermarket.name.includes('SAINSBURIES'));
  assert.ok(map.supermarket.w >= 400 && map.supermarket.h >= 400);
  const carparkLot = map.roads.find((r) => r.label?.includes('SAINSBURIES'));
  assert.ok(carparkLot, 'SAINSBURIES CARPARK must exist in roads');
  assert.ok(carparkLot.w >= 700 && carparkLot.h >= 700, 'SAINSBURIES carpark must be massive');
  const carparkCars = map.parkedCars.filter(
    (c) =>
      c.x >= carparkLot.x &&
      c.x <= carparkLot.x + carparkLot.w &&
      c.y >= carparkLot.y &&
      c.y <= carparkLot.y + carparkLot.h
  );
  assert.ok(carparkCars.length >= 20, `expected >= 20 cars in SAINSBURIES carpark, got ${carparkCars.length}`);

  const sainsburiesCashOffice = map.shops.find((s) => s.name.includes('Sainsburies'));
  assert.ok(sainsburiesCashOffice, 'Sainsburies Cash Office should be robbable');
  assert.ok(sainsburiesCashOffice.payout >= 1000);

  // 2. Non-linear distributed robberies across many rows & columns (NOT a straight line!)
  const distinctRows = new Set(map.shops.map((s) => Math.floor(s.doorY / map.blockSize)));
  const distinctCols = new Set(map.shops.map((s) => Math.floor(s.doorX / map.blockSize)));
  assert.ok(
    distinctRows.size >= 8,
    `robbery shops must span many rows (not a straight line), got ${distinctRows.size}`
  );
  assert.ok(
    distinctCols.size >= 7,
    `robbery shops must span many columns, got ${distinctCols.size}`
  );

  // 3. Meat shops & fruit stands with fruit outside meat shops + extra props
  const fruitStands = map.props.filter((p) => p.kind === 'fruit_stand');
  assert.ok(fruitStands.length >= 16, `expected plentiful fruit stands, got ${fruitStands.length}`);
  const meatBuildings = map.buildings.filter((b) => b.sign?.category === 'meat_shop');
  assert.ok(meatBuildings.length >= 4, `expected meat shops across Crow Heath, got ${meatBuildings.length}`);

  // Verify meat shops have fruit stands right outside them
  let meatShopsWithFruit = 0;
  for (const b of meatBuildings) {
    const cx = b.x + b.w * 0.5;
    const cy = b.y + b.h * 0.5;
    if (fruitStands.some((f) => Math.hypot(f.x - cx, f.y - cy) < Math.max(b.w, b.h) + 95)) {
      meatShopsWithFruit++;
    }
  }
  assert.ok(meatShopsWithFruit >= 3, `expected fruit stands outside meat shops, got ${meatShopsWithFruit}`);
});

test('5-star Black SWAT officer locks tactical laser sight then fires rapid machine-gun burst', () => {
  const swat = {
    laserAimTimer: 0,
    burstRemaining: 0,
    burstInterval: 0,
    fireCooldown: 0,
  };

  const lockStep = stepSwatLaserBurst(swat, 260, 0.05);
  assert.equal(lockStep.laserLocked, true);
  assert.equal(lockStep.fireRound, false);

  stepSwatLaserBurst(swat, 260, SWAT_LASER_LOCK_TIME + 0.02);
  assert.equal(swat.burstRemaining, SWAT_BURST_ROUNDS);

  let roundsFired = 0;
  for (let t = 0; t < 12; t++) {
    const res = stepSwatLaserBurst(swat, 260, 0.06);
    if (res.fireRound) roundsFired++;
  }
  assert.equal(roundsFired, SWAT_BURST_ROUNDS);
  assert.ok((swat.fireCooldown ?? 0) > 0.5);
});

test('council estates deploy heavy blade & armed shooter rival loadouts and all rival spawns sit clear of solid buildings', () => {
  assert.equal(isCouncilEstateZone('BLACKTHORN ESTATE'), true);
  assert.equal(isCouncilEstateZone('ASHFIELD BRICK ESTATE'), true);
  assert.equal(isCouncilEstateZone('MOORLAND WALK-UPS'), true);
  assert.equal(isCouncilEstateZone('CROW HEATH ESTATE'), true);
  assert.equal(isCouncilEstateZone('CEDAR CLOSE'), true);
  assert.equal(isCouncilEstateZone('MILLBROOK COURT'), true);
  assert.equal(isCouncilEstateZone('CROW HEATH HIGH STREET'), false);

  let estateBlades = 0;
  let estateShooters = 0;
  for (let s = 0; s < 100; s++) {
    const loadout = chooseEstateKnifeLoadout(s);
    assert.ok(loadout.hp >= 175, `estate rival HP should be >=175, got ${loadout.hp}`);
    assert.ok(loadout.poise >= 100, `estate rival poise should be >=100, got ${loadout.poise}`);
    if (loadout.isGunman) estateShooters++;
    else {
      assert.ok(
        loadout.weapon === 'rusty' || loadout.weapon === 'serrated' || loadout.weapon === 'tactical',
        `expected knife/machete for non-shooter estate rival, got ${loadout.weapon}`
      );
      estateBlades++;
    }
  }
  assert.ok(estateBlades >= 75, `expected majority estate blade rivals, got ${estateBlades}%`);
  assert.ok(estateShooters >= 15 && estateShooters <= 25, `expected ~20% estate shooters, got ${estateShooters}%`);

  const map = buildLondonMap();
  for (const rs of map.rivalSpawns) {
    assert.equal(
      isPointClearOfBuildings(rs.x, rs.y, 10, map),
      true,
      `rival spawn in ${rs.zone} at (${rs.x}, ${rs.y}) must sit clear of solid buildings`
    );
  }
});
