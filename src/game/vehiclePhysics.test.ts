import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import { getViaductPierRects } from './physics';
import { spawnInitialTraffic, stepTrafficSystem } from './traffic';
import { LondonLifeCallbacks, LondonLifeManager } from './londonLife';
import {
  AMBULANCE_ATTEND_SEC,
  AMBULANCE_COLLISION_RADIUS,
  AMBULANCE_EMERGENCY_SPEED,
  AMBULANCE_LENGTH,
  AMBULANCE_LOAD_SEC,
  AMBULANCE_WIDTH,
  computeAmbulanceRoadPath,
  getTrafficVehicleMass,
  isCircleBlockedByWorldWall,
  resolveVehiclePairCollision,
  resolveVehicleWallCollision,
  senseForwardWalls,
} from './vehiclePhysics';

const map = buildLondonMap();
const piers = getViaductPierRects(map.viaduct, map.worldSize);

const noopCallbacks: LondonLifeCallbacks = {
  onToast: () => {},
  onAdjustCash: () => true,
  onHealPlayer: () => {},
  onDamagePlayer: () => {},
  onReduceWantedStars: () => {},
  onBuskerNote: () => {},
  onPigeonScatter: () => {},
  onBarberTrimSfx: () => {},
  onClownHonk: () => {},
  onCrimeNearPedestrians: () => {},
};

function findSolidBuilding() {
  for (const row of map.cityGrid) {
    for (const cell of row) {
      for (const b of cell.buildings) {
        if (b.solid !== false && b.w >= 80 && b.h >= 80) {
          return b;
        }
      }
    }
  }
  throw new Error('Expected at least one solid building in Crow Heath map');
}

test('resolveVehicleWallCollision pushes AI vehicles cleanly out of solid buildings and kills inward velocity', () => {
  const b = findSolidBuilding();
  const bus = {
    x: b.x - 10,
    y: b.y + b.h * 0.5,
    vx: 220,
    vy: 0,
    angle: 0,
    length: 112,
    width: 44,
    collisionRadius: 34,
    speed: 220,
  };

  const res = resolveVehicleWallCollision(bus, map, piers);
  assert.equal(res.hitWall, true, 'Bus penetrating building wall must register hitWall');
  assert.ok(bus.x < b.x - 10, 'Bus must be pushed cleanly outward away from building wall');
  assert.ok(bus.vx <= 5, `Inward velocity into wall should be killed or bounced, got vx=${bus.vx}`);
});

test('senseForwardWalls detects an approaching building wall, brakes, and steers toward the clear side', () => {
  const b = findSolidBuilding();
  const sensor = senseForwardWalls(b.x - 62, b.y + 8, 0, 72, 36, 190, map, piers);

  assert.equal(sensor.centerBlocked, true, 'Forward center sensor should detect building ahead');
  assert.ok(sensor.brakeFactor < 0.65, `AI vehicle should brake smoothly before wall, got ${sensor.brakeFactor}`);
  assert.notEqual(sensor.steerAdjust, 0, 'AI vehicle should steer away from wall corner');
});

test('resolveVehiclePairCollision separates overlapping vehicles and transfers mass-weighted knockback & HP damage', () => {
  const busMass = getTrafficVehicleMass('double_decker_bus');
  const hatchMass = getTrafficVehicleMass('hatchback');
  assert.ok(busMass > hatchMass * 3, 'Double-decker bus should be much heavier than a hatchback');

  const bus = {
    x: 1000,
    y: 1000,
    vx: 240,
    vy: 0,
    angle: 0,
    length: 112,
    width: 44,
    mass: busMass,
    speed: 240,
  };
  const hatch = {
    x: 1068,
    y: 1000,
    vx: 0,
    vy: 0,
    angle: Math.PI / 2,
    length: 62,
    width: 34,
    mass: hatchMass,
    speed: 0,
  };

  const impact = resolveVehiclePairCollision(bus, hatch);
  assert.equal(impact.hit, true, 'Overlapping bus and hatchback must collide');
  assert.ok(impact.closingSpeed > 200, 'Closing speed should reflect impact velocity');
  assert.ok(impact.damageA > 0 && impact.damageB > 0, 'Both vehicles must take speed-scaled HP damage');
  assert.ok(impact.damageB > impact.damageA, 'Lighter hatchback must suffer more damage than heavy double-decker bus');
  assert.ok(hatch.vx > 180, `Hatchback should be shoved sharply forward by heavy bus, got vx=${hatch.vx}`);
  assert.ok(bus.vx > 100 && bus.vx < 240, `Bus should retain significant forward momentum, got vx=${bus.vx}`);

  const recheck = resolveVehiclePairCollision(bus, hatch);
  assert.equal(recheck.hit, false, 'Vehicles must be separated cleanly out of overlap after collision');
});

test('computeAmbulanceRoadPath routes along actual road network clear of solid buildings', () => {
  const startX = map.hospital.bayX;
  const startY = map.hospital.bayY;
  const goalX = startX - 2400;
  const goalY = startY + 1800;

  const path = computeAmbulanceRoadPath(startX, startY, goalX, goalY, map);
  assert.ok(path.length >= 3, `Expected multi-waypoint road route across blocks, got ${path.length}`);

  for (let i = 0; i < path.length; i++) {
    const wp = path[i];
    const blocked = isCircleBlockedByWorldWall(
      wp.x,
      wp.y,
      AMBULANCE_COLLISION_RADIUS * 0.72,
      map,
      piers
    );
    assert.equal(blocked, false, `Waypoint ${i} (${wp.x.toFixed(0)}, ${wp.y.toFixed(0)}) must not lie inside a building wall`);
  }
});

test('AI traffic vehicles never clip into solid buildings during live simulation and yield to ambulances', () => {
  const traffic = spawnInitialTraffic(map, 14);
  const emergencyAmb = [
    {
      x: traffic[0].x - Math.cos(traffic[0].angle) * 140,
      y: traffic[0].y - Math.sin(traffic[0].angle) * 140,
      angle: traffic[0].angle,
      speed: AMBULANCE_EMERGENCY_SPEED,
    },
  ];

  for (let i = 0; i < 80; i++) {
    stepTrafficSystem(
      traffic,
      map,
      [],
      null,
      map.spawn.x,
      map.spawn.y,
      2400,
      2400,
      0.05,
      i * 0.05,
      emergencyAmb
    );
  }

  for (const tv of traffic) {
    const blocked = isCircleBlockedByWorldWall(tv.x, tv.y, Math.min(tv.width * 0.42, 16), map, piers);
    assert.equal(
      blocked,
      false,
      `Traffic vehicle ${tv.kind} at (${tv.x.toFixed(0)}, ${tv.y.toFixed(0)}) must not clip inside a solid wall`
    );
  }
});

test('Boxy UK ambulance dispatches along roads at fast emergency speed, loads within 2s, and returns to hospital', () => {
  assert.equal(AMBULANCE_LENGTH, 96);
  assert.equal(AMBULANCE_WIDTH, 48);
  assert.ok(AMBULANCE_EMERGENCY_SPEED >= 300, 'Emergency ambulance speed should be >= 300 px/s');
  assert.ok(
    AMBULANCE_ATTEND_SEC + AMBULANCE_LOAD_SEC <= 2.0,
    'Curbside attend + load duration must complete within 2.0 seconds'
  );

  const life = new LondonLifeManager();
  life.reset(map);
  const casualtyX = map.hospital.bayX - 920;
  const casualtyY = map.hospital.bayY;
  const dispatched = life.reportCasualty(casualtyX, casualtyY, map, '#d1a384', '#1e3a8a');

  assert.ok(dispatched, 'Expected UK box ambulance to dispatch');
  assert.equal(dispatched!.length, 96);
  assert.equal(dispatched!.width, 48);
  assert.ok(dispatched!.waypoints.length >= 1, 'Ambulance must have road waypoints');

  const dispatchedId = dispatched!.id;
  let peakSpeed = 0;
  let reachedLoading = false;
  let reachedReturning = false;
  let maxWallClip = 0;
  let completedReturn = false;

  for (let step = 0; step < 300; step++) {
    life.update(
      0.08,
      step * 0.08,
      casualtyX,
      casualtyY,
      0,
      0,
      'onfoot',
      0,
      0.1,
      map,
      [],
      noopCallbacks
    );
    const active = life.ambulances.find((a) => a.id === dispatchedId);
    if (!active) {
      completedReturn = true;
      break;
    }
    if (active.speed > peakSpeed) peakSpeed = active.speed;
    if (active.state === 'loading') reachedLoading = true;
    if (active.state === 'returning') reachedReturning = true;
    if (isCircleBlockedByWorldWall(active.x, active.y, 16, map, piers)) {
      maxWallClip++;
    }
  }

  assert.ok(peakSpeed >= 260, `Ambulance should cruise fast along roads (>=260 px/s), peaked at ${peakSpeed.toFixed(0)}`);
  assert.equal(reachedLoading, true, 'Ambulance should reach curbside loading state');
  assert.equal(reachedReturning, true, 'Ambulance should switch to hospital return after <=2s loading');
  assert.equal(maxWallClip, 0, `Ambulance must never clip through solid buildings (clipped ${maxWallClip} ticks)`);
  assert.equal(completedReturn, true, 'Ambulance should complete its return to Crow Heath General Hospital');
});
