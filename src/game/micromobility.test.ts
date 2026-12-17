import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import { getViaductPierRects } from './physics';
import {
  AI_BORDER_DESPAWN_MARGIN,
  AI_STUCK_WATCHDOG_SECONDS,
  isSafeInteriorTrafficNode,
  isWithinBorderDespawnZone,
  PERIMETER_RING_MIN_INSET,
  spawnInitialTraffic,
  stepTrafficSystem,
} from './traffic';
import {
  BUS_STOP_WAIT_LINES,
  DOOR_PULLOUT_MAX_SPEED_PX,
  DOOR_PULLOUT_STUMBLE_SECONDS,
  ESTATE_HANGOUT_INTERVAL_MIN,
  ESTATE_HANGOUT_MAX_ACTIVE,
  ESTATE_HANGOUT_SPAWN_CHANCE,
  HANGOUT_ALERT_LINES,
  HANGOUT_CHILL_LINES,
  MICRO_VEHICLE_SPECS,
  MicroMobilityManager,
  MicroMobilityStepCallbacks,
  pickEnemySpotLine,
  POLICE_SPOT_LINES,
  PULLOUT_LINES,
  RIVAL_SPOT_LINES,
  SURRON_MAX_ACTIVE,
  SURRON_SPAWN_CHANCE,
  SURRON_SPAWN_INTERVAL_MIN,
  SURRON_SPOT_LINES,
} from './micromobility';

function makeNoopCallbacks(overrides: Partial<MicroMobilityStepCallbacks> = {}): MicroMobilityStepCallbacks {
  return {
    onDamageDevonOnFoot: () => {},
    onDamageDevonCar: () => {},
    onFireEnemyBullet: () => {},
    onSpawnParticles: () => {},
    onToast: () => {},
    onPlayImpact: () => {},
    onPlaySlash: () => {},
    onPlayGunshot: () => {},
    onPlayBikeBell: () => {},
    onPinningTick: () => {},
    onTriggerDoorPullout: () => false,
    ...overrides,
  };
}

function runMicroMobilityAndBorderTests(): void {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);

  // 1. Perimeter Ring-Road Loops: interior active traffic graph stays >= 500px inside world borders
  const ringNodes = map.trafficNodes.filter((n) => n.isPerimeterRing);
  assert.ok(ringNodes.length >= 80, `Expected continuous perimeter ring road nodes, got ${ringNodes.length}`);
  for (const node of ringNodes) {
    assert.ok(
      node.x >= PERIMETER_RING_MIN_INSET &&
        node.x <= map.worldSize - PERIMETER_RING_MIN_INSET &&
        node.y >= PERIMETER_RING_MIN_INSET &&
        node.y <= map.worldSize - PERIMETER_RING_MIN_INSET,
      `Perimeter ring node ${node.id} (${node.x}, ${node.y}) must be >= ${PERIMETER_RING_MIN_INSET}px inside map border`
    );
    assert.ok(node.neighbors.length >= 2, `Ring node ${node.id} must not dead-end`);
    for (const nbId of node.neighbors) {
      const nb = map.trafficNodes[nbId];
      assert.ok(
        nb && isSafeInteriorTrafficNode(nb, map.worldSize),
        `Perimeter ring node ${node.id} must not route AI cars into outer border node ${nbId}`
      );
    }
  }

  // 2. Border Despawn (<= 350px) & 2.5s Anti-Freeze Watchdog on AI traffic
  assert.equal(isWithinBorderDespawnZone(200, 12000, map.worldSize), true);
  assert.equal(isWithinBorderDespawnZone(map.worldSize - 150, 12000, map.worldSize), true);
  assert.equal(isWithinBorderDespawnZone(12000, 12000, map.worldSize), false);
  assert.equal(AI_BORDER_DESPAWN_MARGIN, 350);
  assert.equal(AI_STUCK_WATCHDOG_SECONDS, 2.5);

  const traffic = spawnInitialTraffic(map, 20);
  assert.equal(traffic.length, 20);
  for (const tv of traffic) {
    assert.equal(
      isWithinBorderDespawnZone(tv.x, tv.y, map.worldSize),
      false,
      `Initial AI traffic car ${tv.id} spawned inside border despawn margin`
    );
  }

  // Place an off-screen traffic car inside the 350px map edge and verify immediate recycle inward
  const edgeCar = traffic[0];
  edgeCar.x = 180;
  edgeCar.y = 12000;
  edgeCar.speed = 0;
  edgeCar.vx = 0;
  edgeCar.vy = 0;
  stepTrafficSystem(traffic, map, [], null, 12000, 12000, 1280, 720, 0.05, 1.0);
  assert.equal(
    isWithinBorderDespawnZone(edgeCar.x, edgeCar.y, map.worldSize),
    false,
    'Off-screen AI car within 350px of map border must immediately recycle inward'
  );

  // Verify 2.5s stuck watchdog fires for a stalled car NOT waiting at a red light
  const stuckCar = traffic[1];
  stuckCar.x = 12000;
  stuckCar.y = 12000;
  stuckCar.vx = 0;
  stuckCar.vy = 0;
  stuckCar.speed = 0;
  stuckCar.waitingAtRedLight = false;
  stuckCar.stuckWatchdog = AI_STUCK_WATCHDOG_SECONDS - 0.02;
  const oldToNode = stuckCar.toNodeId;
  stepTrafficSystem(traffic, map, [], null, 12000, 12000, 1280, 720, 0.05, 1.0);
  assert.ok(
    stuckCar.stuckWatchdog === 0 || stuckCar.toNodeId !== oldToNode || stuckCar.speed > 20,
    '2.5s anti-freeze watchdog must unstick a stalled AI car not waiting at a red light'
  );

  // 3. TfL Bus Stops, Santander Bike Racks, Lime E-Scooters & Delivery Mopeds
  const mm = new MicroMobilityManager();
  mm.reset(map);
  assert.ok(mm.busStops.length >= 15, `Expected 15+ South London TfL bus stops, got ${mm.busStops.length}`);
  assert.ok(mm.busStops.every((s) => s.commuters.length >= 1 && s.routes.length > 0));
  assert.ok(BUS_STOP_WAIT_LINES.length >= 5);

  // Verify AI double-decker bus pauses cleanly at a bus stop without triggering stuck watchdog
  const busStop = mm.busStops[0];
  const bus = traffic.find((t) => t.kind === 'double_decker_bus')!;
  assert.ok(bus, 'Expected double-decker bus in traffic');
  bus.x = busStop.roadX;
  bus.y = busStop.roadY;
  bus.panicTimer = 0;
  bus.crashedTimer = 0;
  mm.update(
    0.05,
    5.0,
    map,
    piers,
    { x: busStop.x, y: busStop.y, vx: 0, vy: 0, angle: 0, speed: 0, radius: 12, mode: 'onfoot', underArch: false },
    0,
    traffic,
    busStop.x,
    busStop.y,
    1280,
    720,
    makeNoopCallbacks()
  );
  assert.equal(busStop.pausedBusId, bus.id, 'Double-decker bus must pause at London bus stop');
  assert.equal(bus.waitingAtRedLight, true, 'Paused bus must flag waitingAtRedLight so watchdog ignores pickup');

  assert.ok(mm.tflRacks.length >= 8, `Expected TfL Santander docking racks, got ${mm.tflRacks.length}`);
  const parkedBikes = mm.parkedVehicles.filter((p) => p.kind === 'tfl_bike');
  const parkedScooters = mm.parkedVehicles.filter((p) => p.kind === 'lime_scooter');
  assert.ok(parkedBikes.length >= 20, `Expected docked red TfL bikes, got ${parkedBikes.length}`);
  assert.ok(parkedScooters.length >= 10, `Expected parked Lime e-scooters, got ${parkedScooters.length}`);
  assert.ok(mm.deliveryRiders.length >= 6, `Expected live 125cc delivery moped riders, got ${mm.deliveryRiders.length}`);

  // Mount & dismount a TfL bike
  const sampleBike = parkedBikes[0];
  const bikeTarget = mm.findNearestRideTarget(sampleBike.x + 8, sampleBike.y + 8);
  assert.ok(bikeTarget && bikeTarget.kind === 'tfl_bike', 'Should detect nearby TfL bike to ride');
  const mountBike = mm.mountTarget(bikeTarget!);
  assert.equal(mountBike.mounted, true);
  assert.equal(mm.isRiding(), true);
  assert.equal(mm.getActiveRideLabel(), 'TFL BIKE');
  assert.equal(MICRO_VEHICLE_SPECS.tfl_bike.fitsBollards, true);
  assert.equal(MICRO_VEHICLE_SPECS.tfl_bike.silent, true);
  const dismountedKind = mm.dismountActiveRide(sampleBike.x + 30, sampleBike.y + 10, 0.5);
  assert.equal(dismountedKind, 'tfl_bike');
  assert.equal(mm.isRiding(), false);

  // Jack a live 125cc delivery moped rider
  const sampleMoped = mm.deliveryRiders[0];
  sampleMoped.speed = 90;
  const mopedTarget = mm.findNearestRideTarget(sampleMoped.x + 6, sampleMoped.y + 6);
  assert.ok(mopedTarget && mopedTarget.source === 'moped_rider', 'Should allow jacking live delivery moped');
  const jackRes = mm.mountTarget(mopedTarget!);
  assert.equal(jackRes.mounted, true);
  assert.equal(jackRes.jackedRider, true);
  assert.equal(mm.getActiveRideLabel(), 'DELIVERY MOPED');
  assert.equal(MICRO_VEHICLE_SPECS.delivery_moped.silent, false);
  mm.dismountActiveRide(sampleMoped.x, sampleMoped.y, 0);

  // 4. RARE B-Block Sur-Ron Riders (0 at boot, capped at 1, knock-off drops stealable Sur-Ron) & ZERO Police Cyclists
  assert.equal(mm.surronRivals.length, 0, 'Sur-Ron riders must be RARE and not swarm at startup');
  assert.equal(SURRON_MAX_ACTIVE, 1);
  assert.ok(SURRON_SPAWN_INTERVAL_MIN >= 45 && SURRON_SPAWN_CHANCE <= 0.3);
  assert.equal(mm.policeCyclists.length, 0, 'Met Police cyclists must be disabled and not spawn');

  const spawnedRare = mm.spawnSurronRivalNear(map, 12480, 11520);
  assert.equal(spawnedRare, true, 'Rare Sur-Ron spawner should spawn 1 rider when triggered');
  assert.equal(mm.spawnSurronRivalNear(map, 12480, 11520), false, 'Sur-Ron count must stay capped at 1');

  const sr = mm.surronRivals[0];
  const srX = sr.x;
  const srY = sr.y;
  const hitRes = mm.handlePlayerAttack(srX, srY, 32, 999, 120, 0, makeNoopCallbacks());
  assert.equal(hitRes.hitSurron, true);
  assert.equal(hitRes.droppedSurron, true, 'Knocking off B-Block rider must drop a stealable Sur-Ron');
  const droppedSurron = mm.parkedVehicles.find((p) => p.kind === 'surron' && !p.inUse);
  assert.ok(droppedSurron, 'Dropped matte-black Sur-Ron must exist in parkedVehicles');
  const surronTarget = mm.findNearestRideTarget(droppedSurron!.x + 4, droppedSurron!.y + 4);
  assert.ok(surronTarget && surronTarget.kind === 'surron');
  const stealRes = mm.mountTarget(surronTarget!);
  assert.equal(stealRes.mounted, true);
  assert.equal(mm.getActiveRideLabel(), 'SUR-RON');
  assert.equal(MICRO_VEHICLE_SPECS.surron.silent, true);
  assert.equal(MICRO_VEHICLE_SPECS.surron.fitsBollards, true);
  mm.dismountActiveRide(droppedSurron!.x, droppedSurron!.y, 0);

  // 5. Enemy Spot Callouts & Rare Estate Hangout Groups (3-4 rivals chilling with parked cars & optional Sur-Ron)
  assert.ok(RIVAL_SPOT_LINES.length >= 10);
  assert.ok(SURRON_SPOT_LINES.length >= 5);
  assert.ok(HANGOUT_CHILL_LINES.length >= 8);
  assert.ok(HANGOUT_ALERT_LINES.length >= 5);
  assert.ok(POLICE_SPOT_LINES.length >= 4);
  assert.notEqual(pickEnemySpotLine('rival', 0), pickEnemySpotLine('rival', 1));

  assert.equal(mm.activeHangout, null, 'Estate hangout groups must be RARE and not pre-spawned at startup');
  assert.equal(ESTATE_HANGOUT_MAX_ACTIVE, 1);
  assert.ok(ESTATE_HANGOUT_INTERVAL_MIN >= 50 && ESTATE_HANGOUT_SPAWN_CHANCE <= 0.35);

  let spawnedCrewCount = 0;
  const hangout = mm.spawnRareEstateHangoutAt(
    map,
    0,
    {
      onSpawnEstateHangoutCrew: (_gid, _name, _cx, _cy, spots) => {
        spawnedCrewCount = spots.length;
      },
    },
    true
  );
  assert.ok(hangout !== null, 'Rare estate hangout should spawn cleanly on estate parking court');
  assert.ok(spawnedCrewCount >= 3 && spawnedCrewCount <= 4, `Expected 3-4 chilling rivals, got ${spawnedCrewCount}`);
  assert.ok(hangout!.cars.length >= 1, 'Estate hangout must include parked gang car(s)');
  assert.ok(hangout!.parkedSurronId !== null, 'Estate hangout with Sur-Ron flag must park a stealable Sur-Ron');
  const nearCar = mm.findNearestHangoutCar(hangout!.cars[0].x + 12, hangout!.cars[0].y + 8);
  assert.ok(nearCar !== null && nearCar.id === hangout!.cars[0].id);
  const stolenCar = mm.stealHangoutCar(nearCar!.id);
  assert.ok(stolenCar !== null && stolenCar.stolen === true);

  // 6. GTA-Style Car Door Pull-Out constants & zero Police Cyclists even during Wanted chases
  assert.equal(DOOR_PULLOUT_MAX_SPEED_PX, 62.5);
  assert.equal(DOOR_PULLOUT_STUMBLE_SECONDS, 0.6);
  assert.ok(PULLOUT_LINES.road_rage.length >= 2);
  assert.ok(PULLOUT_LINES.rival.length >= 2);
  assert.ok(PULLOUT_LINES.police.length >= 2);

  mm.update(
    3.0,
    10.0,
    map,
    piers,
    {
      x: 12000,
      y: 12000,
      vx: 15,
      vy: 0,
      angle: 0,
      speed: 15,
      radius: 19,
      mode: 'driving',
      underArch: false,
    },
    3,
    traffic,
    12000,
    12000,
    1280,
    720,
    makeNoopCallbacks()
  );
  assert.equal(
    mm.policeCyclists.length,
    0,
    'Police cyclists must stay removed even during a 3-star wanted chase'
  );

  mm.startDoorPulloutAnim(12000, 12000, 0, 'rival', -1);
  assert.ok(mm.doorPulloutAnim !== null && mm.doorPulloutAnim.timer === DOOR_PULLOUT_STUMBLE_SECONDS);

  console.log('✓ All micromobility, rare Sur-Ron, TfL bus stop, enemy callout & rare estate hangout tests passed');
}

runMicroMobilityAndBorderTests();
