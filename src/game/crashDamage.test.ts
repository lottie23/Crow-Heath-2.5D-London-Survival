import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyDirectionalSmashDamage,
  classifyImpactZone,
  createEmptySmashDamage,
  evaluateBikeCrashFallOff,
  evaluateWindshieldEjection,
  getOverallSmashLevel,
} from './crashDamage';
import { buildLondonMap } from './mapData';
import { MicroMobilityManager } from './micromobility';
import { ejectTrafficMopedRider, spawnInitialTraffic, stepTrafficSystem } from './traffic';

test('classifyImpactZone distinguishes front, rear, left, and right impacts across vehicle headings', () => {
  // Heading East (0 rad)
  assert.equal(classifyImpactZone(0, 28, 2, 58, 28), 'front');
  assert.equal(classifyImpactZone(0, -28, -1, 58, 28), 'rear');
  assert.equal(classifyImpactZone(0, 2, 14, 58, 28), 'right');
  assert.equal(classifyImpactZone(0, -1, -14, 58, 28), 'left');

  // Heading South (PI / 2 rad): +Y is front, -X is right
  assert.equal(classifyImpactZone(Math.PI / 2, 1, 28, 58, 28), 'front');
  assert.equal(classifyImpactZone(Math.PI / 2, 0, -28, 58, 28), 'rear');
  assert.equal(classifyImpactZone(Math.PI / 2, -14, 2, 58, 28), 'right');
  assert.equal(classifyImpactZone(Math.PI / 2, 14, -2, 58, 28), 'left');
});

test('applyDirectionalSmashDamage localizes damage to the struck zone and shatters windshield on heavy frontal smash', () => {
  const dmg = createEmptySmashDamage();

  // Moderate left flank scrape -> dents left side only, leaves front/rear untouched
  const sideRes = applyDirectionalSmashDamage(dmg, 0, 2, -14, 0.45);
  assert.equal(sideRes.zone, 'left');
  assert.ok(dmg.left > 0.25);
  assert.equal(dmg.front, 0);
  assert.equal(dmg.rear, 0);
  assert.equal(dmg.windshieldShattered, false);

  // Heavy frontal smash -> crumples front, breaks headlights, skews bumper, shatters windscreen
  const frontRes = applyDirectionalSmashDamage(dmg, 0, 29, 3, 0.92);
  assert.equal(frontRes.zone, 'front');
  assert.ok(dmg.front >= 0.6);
  assert.equal(dmg.headlightRightBroken, true);
  assert.equal(dmg.windshieldShattered, true);
  assert.equal(frontRes.newlyShatteredWindshield, true);
  assert.ok(Math.abs(dmg.bumperFrontSkew) > 0.3);
  assert.ok(getOverallSmashLevel(dmg) > 0.55);

  // Bike impact tips two-wheeler onto its side
  const bikeRes = applyDirectionalSmashDamage(undefined, 0, 12, 4, 0.42, { isBike: true });
  assert.equal(bikeRes.damage.tippedOnSide, true);
  assert.ok(bikeRes.damage.front > 0.2);
});

test('evaluateWindshieldEjection launches Devon forward on severe high-speed frontal car impacts only', () => {
  // Low-speed fender bender -> does NOT eject
  const slow = evaluateWindshieldEjection({
    vehicleId: 'corsa',
    zone: 'front',
    frontalImpactSpeedPx: 145,
    impactStrength: 0.32,
    carX: 1000,
    carY: 1000,
    carAngle: 0,
    carLength: 56,
    currentHp: 100,
  });
  assert.equal(slow.eject, false);

  // Side swipe at high speed -> does NOT eject through front window
  const side = evaluateWindshieldEjection({
    vehicleId: 'm4',
    zone: 'left',
    frontalImpactSpeedPx: 360,
    impactStrength: 0.85,
    carX: 1000,
    carY: 1000,
    carAngle: 0,
    carLength: 58,
    currentHp: 100,
  });
  assert.equal(side.eject, false);

  // Mopeds do not use windshield ejection
  const moped = evaluateWindshieldEjection({
    vehicleId: 'ai_moped',
    zone: 'front',
    frontalImpactSpeedPx: 350,
    impactStrength: 0.9,
    carX: 1000,
    carY: 1000,
    carAngle: 0,
    carLength: 32,
    currentHp: 100,
  });
  assert.equal(moped.eject, false);

  // Severe high-speed frontal wall/head-on smash -> ejects forward ahead of bonnet with fair HP loss
  const severe = evaluateWindshieldEjection({
    vehicleId: 'm4',
    zone: 'front',
    frontalImpactSpeedPx: 355,
    impactStrength: 0.86,
    carX: 1000,
    carY: 1000,
    carAngle: 0,
    carLength: 58,
    currentHp: 90,
  });
  assert.equal(severe.eject, true);
  assert.ok(severe.spawnX > 1030, 'Devon should launch ahead of the front bonnet');
  assert.ok(severe.launchVx > 220, 'Devon should carry forward crash momentum');
  assert.ok(severe.hpDamage >= 18 && severe.hpDamage <= 42);
  assert.ok(90 - severe.hpDamage >= 14, 'Healthy Devon survives ejection dramatically');
});

test('evaluateBikeCrashFallOff throws rider off on car hits or fast wall crashes, ignores slow taps', () => {
  const gentle = evaluateBikeCrashFallOff({
    bikeSpeedPx: 40,
    closingSpeedPx: 45,
    isStruckByCar: false,
    riderAngle: 0,
    riderVx: 40,
    riderVy: 0,
    pushNormalX: -1,
    pushNormalY: 0,
    currentHp: 100,
  });
  assert.equal(gentle.fallOff, false);

  const carHit = evaluateBikeCrashFallOff({
    bikeSpeedPx: 95,
    closingSpeedPx: 145,
    isStruckByCar: true,
    riderAngle: 0,
    riderVx: 95,
    riderVy: 0,
    pushNormalX: 0,
    pushNormalY: 1,
    currentHp: 100,
  });
  assert.equal(carHit.fallOff, true);
  assert.ok(Math.hypot(carHit.launchVx, carHit.launchVy) >= 150);
  assert.ok(Math.hypot(carHit.bikeSkidVx, carHit.bikeSkidVy) >= 90);

  const wallSmash = evaluateBikeCrashFallOff({
    bikeSpeedPx: 230,
    closingSpeedPx: 210,
    isStruckByCar: false,
    riderAngle: 0,
    riderVx: 230,
    riderVy: 0,
    pushNormalX: -1,
    pushNormalY: 0,
    currentHp: 100,
  });
  assert.equal(wallSmash.fallOff, true);
});

test('Active AI cyclists, delivery mopeds, traffic mopeds & bike crash fall-offs work end-to-end', () => {
  const map = buildLondonMap();
  const traffic = spawnInitialTraffic(map, 28);
  const mopeds = traffic.filter((v) => v.kind === 'moped');
  assert.ok(mopeds.length >= 2, 'Traffic roster should include active AI mopeds');

  // Force a car-vs-moped collision -> AI moped rider gets knocked off & moped tips damaged!
  const targetMoped = mopeds[0];
  const knocked = ejectTrafficMopedRider(
    targetMoped,
    1,
    0,
    190,
    targetMoped.x - 10,
    targetMoped.y
  );
  assert.equal(knocked, true);
  assert.equal(targetMoped.riderEjected, true);
  assert.equal(targetMoped.smashDamage?.tippedOnSide, true);
  assert.ok(typeof targetMoped.riderFallX === 'number');

  // Step traffic to confirm tumbled rider & skidding moped simulate smoothly without NaN
  stepTrafficSystem(traffic, map, [], null, map.spawn.x, map.spawn.y, 1280, 720, 0.1, 1.0);
  assert.ok(Number.isFinite(targetMoped.x) && Number.isFinite(targetMoped.riderFallX!));

  // MicroMobility spawns lively street cyclists + delivery moped riders
  const micro = new MicroMobilityManager(map);
  assert.ok(micro.streetBikeRiders.length >= 8, 'Active street cyclists/e-scooters should ride on roads');
  assert.ok(micro.deliveryRiders.length >= 10, 'Active delivery moped riders should ride on roads');

  // Player car hitting an active street cyclist knocks rider off into fallenRiders & drops tipped bike!
  const cyclist = micro.streetBikeRiders[0];
  const prevParked = micro.parkedVehicles.length;
  const noopCb = {
    onDamageDevonOnFoot: () => {},
    onDamageDevonCar: () => {},
    onPinningTick: () => {},
    onSpawnParticles: () => {},
    onFireEnemyBullet: () => {},
    onToast: () => {},
    onPlayImpact: () => {},
    onPlaySlash: () => {},
    onPlayGunshot: () => {},
    onPlayBikeBell: () => {},
    onTriggerDoorPullout: () => false,
  };
  micro.update(
    0.05,
    1.0,
    map,
    [],
    {
      x: cyclist.x - 4,
      y: cyclist.y,
      vx: 220,
      vy: 0,
      angle: 0,
      speed: 220,
      radius: 26,
      mode: 'driving',
      underArch: false,
    },
    0,
    traffic,
    cyclist.x,
    cyclist.y,
    1280,
    720,
    noopCb
  );
  assert.ok(micro.fallenRiders.length >= 1, 'Knocked-off cyclist should spawn in fallenRiders');
  assert.equal(micro.parkedVehicles.length, prevParked + 1, 'Dropped bike should become a parked/skidding micro vehicle');
  const droppedBike = micro.parkedVehicles[micro.parkedVehicles.length - 1];
  assert.equal(droppedBike.smashDamage?.tippedOnSide, true);

  // Player mounting a bike and crashing ejects it onto its side with smash damage
  const dockBike = micro.parkedVehicles.find((p) => !p.inUse && p.kind === 'tfl_bike')!;
  const mounted = micro.mountTarget({
    source: 'parked',
    id: dockBike.id,
    kind: dockBike.kind,
    x: dockBike.x,
    y: dockBike.y,
    angle: dockBike.angle,
    dist: 5,
    label: 'RIDE TFL BIKE',
  });
  assert.equal(mounted.mounted, true);
  const ejectedKind = micro.crashEjectActiveRide(
    dockBike.x,
    dockBike.y,
    0,
    120,
    80,
    1,
    0.65,
    12,
    2
  );
  assert.equal(ejectedKind, 'tfl_bike');
  assert.equal(micro.isRiding(), false);
  assert.equal(dockBike.smashDamage?.tippedOnSide, true);
  assert.ok((dockBike.smashDamage?.front ?? 0) > 0.25);
});
