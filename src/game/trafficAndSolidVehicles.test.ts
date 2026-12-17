import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLondonMap } from './mapData';
import { getViaductPierRects } from './physics';
import { CommunityLandmarksManager } from './communityLandmarks';
import { LondonLifeManager } from './londonLife';
import { computeMultiRayTrafficAvoidance, MULTI_RAY_OFFSETS_RAD } from './npcCrimeSystem';
import {
  AI_REVERSE_RECOVERY_DURATION_SECONDS,
  AI_REVERSE_RECOVERY_SPEED_PX,
  AI_REVERSE_STUCK_THRESHOLD_SECONDS,
  computePredictiveCornerSpeed,
  computeRoadSplineLookahead,
  CORNER_BRAKE_MAX_SPEED_PX,
  CORNER_BRAKE_MIN_SPEED_PX,
  getRoadLeftLaneOffset,
  LEFT_LANE_OFFSET,
  SIDE_ROAD_LEFT_LANE_OFFSET,
  spawnInitialTraffic,
  stepTrafficSystem,
} from './traffic';
import {
  resolveFootAgainstSolidVehicles,
  resolveUnifiedSolidVehiclePool,
  SolidVehiclePoolEntry,
  testVehicleObbOverlap,
} from './vehiclePhysics';

test('Unified Solid Vehicle Pool: Besa Café & LondonLife event cars are physically solid with handbrake friction, smash damage & alarmed NPCs', () => {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);

  // 1. Test Besa Café sleek parked saloon solidity & alarmed reaction
  const landmarks = new CommunityLandmarksManager();
  landmarks.reset(map);
  const besaLandmark = landmarks.landmarks.find((l) => l.kind === 'albanian_cafe');
  assert.ok(besaLandmark && besaLandmark.parkedCars.length >= 1, 'Besa Café must have parked saloons registered');
  const besaCar = besaLandmark.parkedCars[0];

  const initialX = besaCar.x;
  const initialY = besaCar.y;
  const initialHp = besaCar.hp ?? besaCar.maxHp ?? 110;

  const pool: SolidVehiclePoolEntry[] = [];
  // Spawn a fast player car directly overlapping the rear/side of the Besa Café saloon
  const playerCar = {
    x: besaCar.x - 16,
    y: besaCar.y,
    vx: 260,
    vy: 15,
    angle: 0,
    angularVel: 0,
    length: 58,
    width: 28,
  };
  pool.push({
    id: 'player_test',
    category: 'player',
    x: playerCar.x,
    y: playerCar.y,
    vx: playerCar.vx,
    vy: playerCar.vy,
    angle: playerCar.angle,
    angularVel: 0,
    length: playerCar.length,
    width: playerCar.width,
    mass: 1.35,
    stationary: false,
    writeBack: (x, y, vx, vy, angle, angVel) => {
      playerCar.x = x;
      playerCar.y = y;
      playerCar.vx = vx;
      playerCar.vy = vy;
      playerCar.angle = angle;
      playerCar.angularVel = angVel;
    },
  });
  landmarks.collectSolidVehicles(besaCar.x, besaCar.y, 1200, pool);

  const hits = resolveUnifiedSolidVehiclePool(pool, map, piers);
  assert.ok(hits.length >= 1, 'Ramming Besa Café parked saloon must register a real solid collision');

  // Zero residual OBB overlap after resolution
  const residual = testVehicleObbOverlap(
    { x: playerCar.x, y: playerCar.y, angle: playerCar.angle, length: playerCar.length, width: playerCar.width },
    { x: besaCar.x, y: besaCar.y, angle: besaCar.angle, length: besaCar.length, width: besaCar.width }
  );
  assert.equal(residual.overlap <= 0.5, true, 'OBB solver must push colliding vehicles cleanly apart');

  // Parked saloon physically jolts, takes Car HP & smash damage, and activates hazards
  assert.ok(
    Math.hypot(besaCar.vx ?? 0, besaCar.vy ?? 0) > 25,
    'Rammed parked saloon must physically jolt sideways with velocity'
  );
  assert.ok((besaCar.hp ?? 115) < (besaCar.maxHp ?? 115), 'Rammed parked saloon must lose Car HP');
  assert.ok(besaCar.smashDamage, 'Rammed parked saloon must record directional smash damage');
  assert.ok(
    besaLandmark.npcs.some((n) => (n.speechTimer ?? 0) > 0),
    'Ramming Besa Café parked saloon must trigger alarmed Albanian speech reaction'
  );

  // Step resting handbrake friction -> slides a bit and comes cleanly to rest
  for (let i = 0; i < 45; i++) {
    landmarks.stepParkedCarPhysics(1 / 30, besaCar.x, besaCar.y, map, piers);
  }
  assert.ok(
    Math.hypot(besaCar.x - initialX, besaCar.y - initialY) > 2,
    'Rammed parked saloon must visibly displace on impact'
  );
  assert.ok(
    Math.hypot(besaCar.vx ?? 0, besaCar.vy ?? 0) < 2,
    'Handbrake friction must bring jolted parked saloon smoothly to rest'
  );

  // 2. Test LondonLife random event car (drill_video_shoot Merc) solidity & scatter reaction
  const londonLife = new LondonLifeManager();
  londonLife.reset(map);
  const drillEv = {
    id: 999,
    kind: 'drill_video_shoot' as const,
    x: 12098,
    y: 12098,
    angle: 0,
    age: 0,
    carX: 12098,
    carY: 12098,
    carAngle: 0,
    carVx: 0,
    carVy: 0,
    carAngularVel: 0,
    carHp: 110,
    carMaxHp: 110,
    maxDuration: 30,
    resolved: false,
    scattered: false,
    entities: [],
  };
  londonLife.activeAmbientEvent = drillEv;

  const eventPool: SolidVehiclePoolEntry[] = [
    {
      id: 'player_rammer',
      category: 'player',
      x: 12082,
      y: 12098,
      vx: 240,
      vy: 0,
      angle: 0,
      angularVel: 0,
      length: 58,
      width: 28,
      mass: 1.4,
      stationary: false,
      writeBack: () => {},
    },
  ];
  londonLife.collectSolidVehicles(12098, 12098, 1000, eventPool);
  const evHits = resolveUnifiedSolidVehiclePool(eventPool, map, piers);
  assert.ok(evHits.length >= 1, 'Drill-video parked Merc must be solid in the unified pool');
  assert.ok(Math.hypot(drillEv.carVx ?? 0, drillEv.carVy ?? 0) > 20, 'Drill-video Merc must jolt when rammed');
  assert.equal(drillEv.scattered, true, 'Ramming drill-video Merc must trigger alarmed NPC scatter reaction');

  // 3. Test Devon on foot cannot walk through rotated OBB of a parked car
  const foot = { x: besaCar.x, y: besaCar.y, radius: 13 };
  const footPool: SolidVehiclePoolEntry[] = [];
  landmarks.collectSolidVehicles(besaCar.x, besaCar.y, 800, footPool);
  const pushed = resolveFootAgainstSolidVehicles(foot, footPool);
  assert.equal(pushed, true, 'Devon on foot must be pushed cleanly outside a solid parked car OBB');
  assert.ok(
    Math.hypot(foot.x - besaCar.x, foot.y - besaCar.y) >= besaCar.width * 0.5,
    'Devon on foot must end up outside the parked car hull'
  );
});

test('AI Driving Overhaul: UK left-hand lanes, 140-180px spline lookahead, 12-16 mph predictive braking, 5-ray sensors & 2s reverse recovery', () => {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);

  // 1. Width-aware UK left-hand lane offset
  const arterialA = map.trafficNodes.find((n) => n.isBusRoute && !n.isBorderEdge)!;
  const arterialB = map.trafficNodes[arterialA.neighbors.find((id) => map.trafficNodes[id]?.isBusRoute)!];
  assert.equal(getRoadLeftLaneOffset(arterialA, arterialB), LEFT_LANE_OFFSET);

  const sideA = { id: 9901, x: 5068, y: 5068, neighbors: [9902], isBusRoute: false };
  const sideB = { id: 9902, x: 6068, y: 5068, neighbors: [9901], isBusRoute: false };
  assert.equal(getRoadLeftLaneOffset(sideA, sideB), SIDE_ROAD_LEFT_LANE_OFFSET);

  // 2. 140–180px road-spline lookahead + upcoming 90-degree corner detection
  const cornerC = { id: 9903, x: 6068, y: 6068, neighbors: [9902], isBusRoute: false };
  const spline = computeRoadSplineLookahead({
    x: 5860,
    y: 5068 - SIDE_ROAD_LEFT_LANE_OFFSET,
    speed: 200,
    fromNode: sideA,
    toNode: sideB,
    nextNode: cornerC,
    kind: 'saloon',
    map,
  });
  assert.ok(
    spline.lookaheadDist >= 140 && spline.lookaheadDist <= 180,
    `Lookahead distance must be in [140, 180]px, got ${spline.lookaheadDist}`
  );
  assert.ok(
    Math.abs(spline.upcomingTurnRad - Math.PI / 2) < 0.05,
    'Upcoming 90-degree corner turn angle must be detected accurately'
  );

  // 3. Predictive corner & roundabout braking (12–16 mph = 63–84 px/s on sharp corners, full speed on straights)
  const straightSpeed = computePredictiveCornerSpeed({
    maxSpeed: 210,
    upcomingTurnRad: 0,
    distToNode: 120,
    nearRoundaboutDist: null,
    kind: 'saloon',
  });
  assert.equal(straightSpeed, 210, 'Straightaway must preserve full cruise speed');

  const cornerSpeed = computePredictiveCornerSpeed({
    maxSpeed: 210,
    upcomingTurnRad: Math.PI / 2,
    distToNode: 95,
    nearRoundaboutDist: null,
    kind: 'saloon',
  });
  assert.ok(
    cornerSpeed >= CORNER_BRAKE_MIN_SPEED_PX && cornerSpeed <= CORNER_BRAKE_MAX_SPEED_PX,
    `Predictive 90-degree corner speed must fall in 12–16 mph (${CORNER_BRAKE_MIN_SPEED_PX}-${CORNER_BRAKE_MAX_SPEED_PX} px/s), got ${cornerSpeed}`
  );

  const roundaboutSpeed = computePredictiveCornerSpeed({
    maxSpeed: 210,
    upcomingTurnRad: 0,
    distToNode: 400,
    nearRoundaboutDist: 10,
    kind: 'double_decker_bus',
  });
  assert.ok(
    roundaboutSpeed >= CORNER_BRAKE_MIN_SPEED_PX && roundaboutSpeed <= CORNER_BRAKE_MAX_SPEED_PX,
    `Roundabout approach speed must fall in 12–16 mph, got ${roundaboutSpeed}`
  );

  // 4. Exact 5-ray sensors (-40°, -18°, 0°, +18°, +40°): speed matching + adjacent-lane passing
  assert.equal(MULTI_RAY_OFFSETS_RAD.length, 5, 'Must cast exactly 5 forward sensor rays');
  const degs = MULTI_RAY_OFFSETS_RAD.map((r) => Math.round((r * 180) / Math.PI));
  assert.deepEqual(degs, [-40, -18, 0, 18, 40]);

  const matchRes = computeMultiRayTrafficAvoidance({
    x: 11400,
    y: 12052,
    angle: 0,
    speed: 200,
    radius: 20,
    isMoped: false,
    obstacles: [{ x: 11510, y: 12052, radius: 20, speed: 95, stopped: false }],
    map,
    viaductPiers: piers,
    nearRedLightDist: null,
  });
  assert.ok(
    matchRes.matchedSpeed !== null && matchRes.matchedSpeed <= 95,
    '5-ray sensor must return matchedSpeed to smoothly match slower lead car without rear-ending'
  );

  const passRes = computeMultiRayTrafficAvoidance({
    x: 11400,
    y: 12052,
    angle: 0,
    speed: 140,
    radius: 20,
    isMoped: false,
    obstacles: [{ x: 11490, y: 12052, radius: 22, speed: 0, stopped: true }],
    map,
    viaductPiers: piers,
    nearRedLightDist: null,
  });
  assert.equal(passRes.shouldOvertake, true, '5-ray sensor must trigger adjacent-lane pass around stationary obstacle');
  assert.notEqual(passRes.overtakeDir, 0, '5-ray sensor must pick a clear lateral passing direction');

  // 5. Automatic Reverse-and-Turn Unstuck Recovery (> 2.0s below 1.5 mph -> reverse -8 mph for 1.2s -> pull forward)
  const traffic = spawnInitialTraffic(map, 6);
  const blockedCar = traffic[0];
  blockedCar.x = 12000;
  blockedCar.y = 12052;
  blockedCar.angle = 0;
  blockedCar.speed = 0;
  blockedCar.vx = 0;
  blockedCar.vy = 0;
  blockedCar.waitingAtRedLight = false;
  blockedCar.stuckTimer = AI_REVERSE_STUCK_THRESHOLD_SECONDS - 0.02;
  blockedCar.stuckWatchdog = 0;
  blockedCar.reverseRecoveryTimer = 0;

  // Put a big stationary obstacle directly in front so the car remains below 1.5 mph
  const blocker = [{ x: blockedCar.x + 56, y: blockedCar.y, radius: 28, speed: 0, stopped: true }];
  stepTrafficSystem(traffic, map, blocker, null, blockedCar.x, blockedCar.y, 1280, 720, 0.05, 1.0);
  assert.ok(
    (blockedCar.reverseRecoveryTimer ?? 0) > AI_REVERSE_RECOVERY_DURATION_SECONDS - 0.1,
    'Car stuck below 1.5 mph for > 2.0s must automatically enter 1.2s reverse recovery'
  );

  // Step 0.4s into reverse recovery -> must be reversing (~ -8 mph = -42 px/s) & steering away!
  const startAngle = blockedCar.angle;
  for (let i = 0; i < 8; i++) {
    stepTrafficSystem(traffic, map, blocker, null, blockedCar.x, blockedCar.y, 1280, 720, 0.05, 1.1 + i * 0.05);
  }
  assert.ok(
    blockedCar.speed < -25 && blockedCar.speed >= AI_REVERSE_RECOVERY_SPEED_PX - 2,
    `Car must smoothly reverse toward -8 mph (-42 px/s), got ${blockedCar.speed}`
  );
  assert.ok(
    Math.abs(blockedCar.angle - startAngle) > 0.15,
    'Car must steer wheels away from the front obstacle while reversing'
  );

  // Step remaining recovery time -> must finish reversing and pull forward again!
  for (let i = 0; i < 22; i++) {
    stepTrafficSystem(traffic, map, [], null, blockedCar.x, blockedCar.y, 1280, 720, 0.05, 1.6 + i * 0.05);
  }
  assert.equal(blockedCar.reverseRecoveryTimer, 0, 'Reverse recovery timer must complete cleanly');
  assert.ok(blockedCar.speed > 15, 'Car must pull forward smoothly after reverse unstuck recovery');
});

test('Traffic Crash Prevention: 20s Crow Heath multi-vehicle simulation has 0 near-camera crashes, 0 parked-car hits, and smooth flow without gridlock', () => {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);
  const camX = 12000;
  const camY = 12000;
  const traffic = spawnInitialTraffic(map, 30);
  const landmarks = new CommunityLandmarksManager();
  landmarks.reset(map);

  let nearCrashes = 0;
  let totalCrashes = 0;
  let parkedHits = 0;
  let movingSamples = 0;
  let simTime = 0;
  const dt = 1 / 30;

  for (let f = 0; f < 600; f++) {
    simTime += dt;
    const pool: SolidVehiclePoolEntry[] = [];
    landmarks.collectSolidVehicles(camX, camY, 2600, pool);
    const obs = pool.map((p) => ({
      x: p.x,
      y: p.y,
      radius: Math.max(p.length, p.width) * 0.42,
      speed: 0,
      stopped: true,
    }));

    const crashes = stepTrafficSystem(traffic, map, obs, null, camX, camY, 1280, 720, dt, simTime, []);
    for (const c of crashes) {
      totalCrashes++;
      if (Math.abs(c.x - camX) <= 720 && Math.abs(c.y - camY) <= 460) {
        nearCrashes++;
      }
    }

    for (const t of traffic) {
      pool.push({
        id: `sim_t_${t.id}`,
        category: 'traffic',
        x: t.x,
        y: t.y,
        vx: t.vx,
        vy: t.vy,
        angle: t.angle,
        angularVel: 0,
        length: t.length,
        width: t.width,
        mass: 1.5,
        stationary: false,
        writeBack: (x, y, vx, vy) => {
          t.x = x;
          t.y = y;
          t.vx = vx;
          t.vy = vy;
          t.speed = Math.hypot(vx, vy);
        },
      });
    }
    const hits = resolveUnifiedSolidVehiclePool(pool, map, piers);
    for (const h of hits) {
      if (h.a.category === 'parked' || h.b.category === 'parked') {
        parkedHits++;
      }
    }

    if (f % 30 === 0) {
      movingSamples += traffic.filter((t) => t.speed > 25).length;
    }
  }

  const avgMoving = movingSamples / 20;
  assert.equal(nearCrashes, 0, `Expected 0 near-camera AI traffic crashes over 20s, got ${nearCrashes}`);
  assert.ok(totalCrashes <= 2, `Expected <= 2 total AI traffic crashes over 20s, got ${totalCrashes}`);
  assert.equal(parkedHits, 0, `Expected 0 AI traffic collisions with parked landmark cars, got ${parkedHits}`);
  assert.ok(avgMoving >= 14, `Expected healthy cruising flow (>=14/30 moving on average), got ${avgMoving.toFixed(1)}`);
});

