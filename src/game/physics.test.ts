import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK_SIZE,
  buildLondonMap,
  getVisibleGridBounds,
  GRID_COLS,
  GRID_ROWS,
  WORLD_SIZE,
} from './mapData';
import {
  applyDevonFootDamage,
  applyPoliceArrest,
  applySafeHouseRest,
  applySprayLockUp,
  applyTaserBreakFreeTap,
  applyVehicleModsToSpec,
  AUTO_EJECT_FOOT_HP,
  calculateWantedStars,
  canVehiclePassBollards,
  checkMeleeHit,
  computeTotalTurfIncomePerMin,
  equipStashedMachete,
  findActiveSprayGarage,
  findNearestCurbsideRoadSpot,
  getViaductPierRects,
  hasAffordableUnownedCar,
  isInsideBladeShop,
  isInsideSafeHouseDoor,
  isInsideSafeHouseDriveway,
  isInsideSprayGarage,
  isInsideWhipzShowroom,
  isInViewportFrustum,
  isOnSpeedBump,
  isUnderRailwayArch,
  isVehicleTooBigForLockUp,
  purchaseKevlarVest,
  purchaseMachete,
  purchaseOrSelectVehicle,
  purchaseOrUpgradeTurfFront,
  purchaseVehicleMod,
  rectsOverlap,
  resolveWorldCollisions,
  SHOP_ROB_DURATION,
  SHOP_SHUTTER_COOLDOWN,
  stashEquippedMachete,
  stepCarPhysics,
  stepOnFootMovement,
  stepShopRobbery,
  stepVehicleFireState,
  TASER_STUN_DURATION,
  VEHICLE_FIRE_DURATION_SEC,
  VEHICLE_FIRE_THRESHOLD_HP,
  VIEWPORT_CULL_MARGIN,
} from './physics';
import {
  findHijackableTrafficVehicle,
  getJunctionTurnRadius,
  getRoundaboutOrbitRadius,
  getUkLeftLaneNormal,
  spawnInitialTraffic,
  stepTrafficSystem,
} from './traffic';
import {
  CarState,
  DEFAULT_GROW_HOUSE_STATE,
  DEFAULT_TURF_FRONTS,
  getVehicleSpec,
  PlayerFootState,
  SaveData,
  TURF_FRONTS,
  VEHICLE_LIST,
  VEHICLE_MOD_PRICES,
  VEHICLES,
} from './types';

function makeCar(overrides: Partial<CarState> = {}): CarState {
  const spec = getVehicleSpec(overrides.vehicleId ?? 'corsa');
  return {
    x: 11520,
    y: 12056,
    vx: 0,
    vy: 0,
    angle: 0,
    angularVel: 0,
    steerAngle: 0,
    speed: 0,
    lateralSpeed: 0,
    drifting: false,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    vehicleId: spec.id,
    underArch: false,
    hitFlashTimer: 0,
    invulnTimer: 0,
    wrecked: false,
    hazardTimer: 0,
    deliveryFlashTimer: 0,
    ...overrides,
  };
}

function makeFoot(overrides: Partial<PlayerFootState> = {}): PlayerFootState {
  return {
    x: 11520,
    y: 12056,
    vx: 0,
    vy: 0,
    angle: 0,
    hp: 100,
    maxHp: 100,
    armor: 0,
    maxArmor: 100,
    equippedMachete: null,
    radius: 10,
    underArch: false,
    walkCycle: 0,
    sprinting: false,
    attackType: 'none',
    attackTimer: 0,
    attackDuration: 0,
    attackDidHit: false,
    comboStep: 0,
    attackCooldown: 0,
    stunTimer: 0,
    hitFlashTimer: 0,
    invulnTimer: 0,
    ...overrides,
  };
}

test('WHIPZ dealership defines all 15 UK/South London cars (zero Civic) with exact prices, perks, and 45%-upscaled dimensions', () => {
  assert.equal(VEHICLE_LIST.length, 15);
  assert.equal('civic' in VEHICLES, false, 'Honda Civic must be completely removed');
  const expectedPrices = [
    0, 1200, 2000, 2600, 3200, 4500, 5500, 6500, 8500, 9800, 11000, 14500, 17500, 20000, 24000,
  ];
  assert.deepEqual(
    VEHICLE_LIST.map((v) => v.price),
    expectedPrices
  );
  assert.equal(VEHICLES.blackcab.taxiStealth, true);
  assert.equal(VEHICLES.transit_sport.hotCashBonusFactor, 1.2);
  assert.equal(VEHICLES.c63.hotCashBonusFactor, 1.25);
  assert.equal(VEHICLES.gwagon.instantWreckPolice, true);
  assert.ok(VEHICLES.huracan.maxSpeed > VEHICLES.e63.maxSpeed, 'V10 Huracan must top the dealership speed chart');
  assert.ok(VEHICLES.corsa.length >= 55 && VEHICLES.corsa.width >= 30, 'Corsa must be upscaled ~45%');
  assert.ok(VEHICLES.gwagon.length >= 75 && VEHICLES.gwagon.width >= 36, 'G-Wagon must be upscaled ~45%');
});

test('massive 24,000x24,000 24x24 spatial-grid Crow Heath map has zero real London names, 10 Spray Lock-Ups, physical WHIPZ Showroom, 25 Viaduct Arches, 9 roundabouts, and O(1) culling', () => {
  const map = buildLondonMap();
  assert.equal(BLOCK_SIZE, 1000);
  assert.equal(GRID_COLS, 24);
  assert.equal(GRID_ROWS, 24);
  assert.equal(WORLD_SIZE, 24000);
  assert.equal(map.worldSize, 24000);
  assert.equal(map.cityGrid.length, 24);
  assert.equal(map.cityGrid[0].length, 24);
  assert.equal(map.cashSpawnTemplates.length, 0, 'All random floating road cash bundles must be deleted');

  // Verify every 1000x1000 block in the 24x24 city grid is populated
  let populatedBlocks = 0;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const cell = map.cityGrid[r][c];
      assert.equal(cell.row, r);
      assert.equal(cell.col, c);
      if (cell.buildings.length > 0 || cell.roads.length > 0) populatedBlocks++;
    }
  }
  assert.equal(populatedBlocks, 576, 'Every single one of the 576 cityGrid blocks must be populated');

  // Spatial grid culling bounds return a tight ~3x3 window for a 1280x720 camera
  const bounds = getVisibleGridBounds(12000, 12000, 1280, 720, 320);
  assert.ok(bounds.maxCol - bounds.minCol <= 3, `Expected <=4 columns visible, got ${bounds.maxCol - bounds.minCol + 1}`);
  assert.ok(bounds.maxRow - bounds.minRow <= 3, `Expected <=4 rows visible, got ${bounds.maxRow - bounds.minRow + 1}`);

  const allText = [
    ...map.zones.map((z) => `${z.name} ${z.subtitle}`),
    ...map.roads.map((r) => r.label ?? ''),
    ...map.buildings.map((b) => `${b.sign?.text ?? ''} ${b.sign?.subtext ?? ''}`),
    ...map.shops.map((s) => s.name),
    ...map.sprayGarages.map((g) => g.name),
    map.whipzShowroom.name,
    ...map.viaduct.arches.map((a) => a.label ?? ''),
    ...map.estateSigns.map((e) => `${e.title} ${e.subtitle}`),
    ...map.graffiti.map((g) => g.text),
  ].join(' ');

  const bannedRealNames = /Brixton|Peckham|Coldharbour|Rye Lane|Tulse|Penge|SE20|\bA23\b/i;
  assert.equal(bannedRealNames.test(allText), false, `Found banned real-world London name: ${allText.match(bannedRealNames)?.[0]}`);

  assert.ok(map.zones.length >= 6, 'At least 6 fictional Crow Heath district banners required');
  assert.ok(map.roundabouts.length >= 9, `Expected >=9 arterial roundabouts, found ${map.roundabouts.length}`);
  assert.equal(map.viaduct.arches.length, 25, 'Elevated Railway Viaduct must span 25 open drive-through arches');

  // Zero dead-end highways: every node in the 25x25 interconnected road graph has >= 2 connections
  assert.ok(map.trafficNodes.length >= 600, `Dense 24,000m interconnected road graph required, found ${map.trafficNodes.length}`);
  for (const node of map.trafficNodes) {
    assert.ok(
      node.neighbors.length >= 2,
      `Traffic node ${node.id} at (${node.x},${node.y}) is a dead end with ${node.neighbors.length} neighbors`
    );
  }

  assert.equal(map.elevatedWalkways.length, 0, 'Floating mid-air sky-walkway roofs must be removed');
  assert.ok(map.courts.length >= 1, 'Crow Heath Towers basketball cage must exist');
  assert.ok(map.washingLines.length >= 3, 'Estate courtyard washing lines must exist');
  assert.ok(
    map.buildings.some((b) => b.style === 'brutalist_estate' && b.hasLiftHousing && b.hasCommsAntennas),
    'Crow Heath Towers brutalist point-blocks with lift housing & comms antennas must exist'
  );
  assert.ok(
    map.buildings.some((b) => b.style === 'balcony_estate' && b.hasStairwellTower),
    'Deck-access council blocks with stairwell towers must exist'
  );
  assert.ok(
    map.buildings.some((b) => b.style === 'brick_estate'),
    'Ashfield Brick Estate red-brick blocks must exist'
  );

  // Gritty road surface decals (rain puddles, diesel oil stains, tarmac cracks)
  const decalKinds = new Set(map.gritDecals.map((d) => d.kind));
  assert.ok(decalKinds.has('puddle'), 'Neon-reflecting rain puddles must exist');
  assert.ok(decalKinds.has('oil_stain'), 'Diesel oil stains must exist');
  assert.ok(decalKinds.has('crack'), 'Cracked tarmac lines must exist');

  // 10 Green Spray Lock-Ups across the 24,000m grid
  assert.equal(map.sprayGarages.length, 10, 'Must have exactly 10 working green Spray Lock-Ups');
  for (const g of map.sprayGarages) {
    assert.equal(findActiveSprayGarage(g.entryX, g.entryY, map)?.id, g.id);
    assert.equal(isInsideSprayGarage(g.entryX, g.entryY, map), true);
  }

  // Physical WHIPZ Showroom & Safe House drive-in/walk-in trigger
  assert.equal(isInsideWhipzShowroom(map.whipzShowroom.entryX, map.whipzShowroom.entryY, map), true);
  assert.equal(isInsideWhipzShowroom(map.spawn.x, map.spawn.y, map), false);
});

test('interactive robbable shops (>=30) include named High Street shops, pay £250-£1,000, take 3s to rob, roll down 90s shutter, and reject robbing from inside car', () => {
  const map = buildLondonMap();
  assert.ok(map.shops.length >= 30, `Must define >= 30 interactive robbable shops, found ${map.shops.length}`);

  for (const s of map.shops) {
    assert.ok(
      s.payout >= 250 && s.payout <= 1000,
      `Shop ${s.name} payout £${s.payout} must sit within £250–£1,000`
    );
  }
  const payouts = new Set(map.shops.map((s) => s.payout));
  assert.ok(payouts.has(250), 'Must include £250 Barbers/Grocers');
  assert.ok(payouts.has(300), 'Must include £300 Chicken Shop');
  assert.ok(payouts.has(450), 'Must include £450 Off-Licence / Tools');
  assert.ok(payouts.has(700), 'Must include £700 Betting Shop');
  assert.ok(payouts.has(1000), 'Must include £1,000 Pawn & Gold');

  const pawnShops = map.shops.filter((s) => s.category === 'pawn_gold');
  assert.ok(pawnShops.length >= 2 && pawnShops.every((p) => p.keeperFightsBack));

  const target = { ...map.shops[0] };
  // Cannot rob while in car
  const inCarRes = stepShopRobbery(target, false, target.doorX, target.doorY, false, 1.0, 'rusty');
  assert.equal(inCarRes.completed, false);
  assert.equal(target.robProgress, 0);

  // Strictly blocked on foot without an equipped machete
  const unarmedRes = stepShopRobbery(target, true, target.doorX, target.doorY, false, 1.0, null);
  assert.equal(unarmedRes.missingMachete, true);
  assert.equal(unarmedRes.active, false);
  assert.equal(target.robProgress, 0);

  // Standing on foot in doorway WITH a machete progresses to completion at 3.0s
  const startRes = stepShopRobbery(target, true, target.doorX, target.doorY, false, 0.5, 'rusty');
  assert.equal(startRes.started, true);
  assert.equal(startRes.completed, false);
  assert.equal(startRes.missingMachete, false);

  const finishRes = stepShopRobbery(
    target,
    true,
    target.doorX,
    target.doorY,
    false,
    SHOP_ROB_DURATION,
    'rusty'
  );
  assert.equal(finishRes.completed, true);
  assert.equal(target.shutterTimer, SHOP_SHUTTER_COOLDOWN);
  assert.ok(target.alarmTimer > 0);

  // Serrated Jungle Machete intimidates shop clerks 30% faster (completes in ~2.35s)
  const fastTarget = { ...map.shops[1] };
  const serratedRes = stepShopRobbery(fastTarget, true, fastTarget.doorX, fastTarget.doorY, false, 2.35, 'serrated');
  assert.equal(serratedRes.completed, true);
});

test('strict pavement & building grid across all 576 blocks: zero buildings overlap asphalt roads or zebra crossings', () => {
  const map = buildLondonMap();
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const cell = map.cityGrid[row][col];
      for (const b of cell.buildings) {
        // Check against roads & zebras in this cell and adjacent cells
        for (let dr = -1; dr <= 1; dr++) {
          const nr = row + dr;
          if (nr < 0 || nr >= GRID_ROWS) continue;
          for (let dc = -1; dc <= 1; dc++) {
            const nc = col + dc;
            if (nc < 0 || nc >= GRID_COLS) continue;
            const neighbor = map.cityGrid[nr][nc];
            for (const r of neighbor.roads) {
              assert.equal(
                rectsOverlap(b, r),
                false,
                `Building ${b.id} overlaps road (${r.x},${r.y},${r.w}x${r.h})`
              );
            }
            for (const z of neighbor.zebras) {
              assert.equal(
                rectsOverlap(b, z),
                false,
                `Building ${b.id} overlaps zebra crossing at (${z.x},${z.y})`
              );
            }
          }
        }
      }
    }
  }
});

test('authentic Crow Heath architecture: terraced rows (pitched_h & pitched_v), High Street parades, estate signs, UK road markings, parked cars, and 1500px outer skyline', () => {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);

  const terraceRows = map.buildings.filter((b) => b.style === 'brick_terrace' && (b.terraceUnits ?? 0) >= 6);
  assert.ok(terraceRows.length >= 60, `Expected >=60 conjoined terraced house rows across 24x24 grid, found ${terraceRows.length}`);
  assert.ok(
    terraceRows.every((t) => t.roofType === 'pitched_h' || t.roofType === 'pitched_v'),
    'Every terraced row must use a 2.5D pitched slate roof'
  );
  assert.ok(terraceRows.some((t) => t.roofType === 'pitched_h'), 'East-West pitched_h terrace roofs required');
  assert.ok(terraceRows.some((t) => t.roofType === 'pitched_v'), 'North-South pitched_v terrace roofs required');

  const paradeShops = map.buildings.filter((b) => b.style === 'highstreet_shop' && b.awningColor);
  assert.ok(paradeShops.length >= 30, `Expected >=30 Victorian High Street parade units, found ${paradeShops.length}`);

  assert.ok(map.estateSigns.length >= 6, 'Named blue council estate entrance signs must exist');
  assert.ok(map.yellowBoxes.length >= 16, 'UK yellow criss-cross box junctions must exist');
  assert.ok(map.roads.filter((r) => r.hasBusLane).length >= 6, 'Red-tinted London BUS LANE strips must exist');
  assert.ok(map.speedBumps.length >= 20, 'Estate & residential speed bumps must exist');

  const firstBump = map.speedBumps[0];
  assert.equal(isOnSpeedBump(firstBump.x + firstBump.w * 0.5, firstBump.y + firstBump.h * 0.5, map), true);
  assert.equal(isOnSpeedBump(10, 10, map), false);

  assert.ok(map.parkedCars.length >= 80, `Expected >=80 parked vehicles across 24x24 city, found ${map.parkedCars.length}`);
  assert.ok(map.parkedCars.some((c) => c.isLorry), 'Industrial yards must include parked 2.5D heavy lorries');
  const sampleParked = map.parkedCars[0];
  const parkedHit = resolveWorldCollisions(
    { x: sampleParked.x, y: sampleParked.y, vx: 120, vy: 0 },
    VEHICLES.corsa.collisionRadius,
    map,
    piers
  );
  assert.equal(parkedHit.hitWall, true, 'Curb-parked residential cars must collide solidly');

  // 1500px deep outer skyline buffer surrounding all 4 borders of the 24,000x24,000 world
  assert.ok(map.skylineBuildings.length >= 100, `Expected >=100 outer skyline buildings, found ${map.skylineBuildings.length}`);
  assert.ok(map.skylineBuildings.some((b) => b.x < -200), 'West outer skyline buffer required');
  assert.ok(map.skylineBuildings.some((b) => b.x > 24200), 'East outer skyline buffer required');
  assert.ok(map.skylineBuildings.some((b) => b.y < -200), 'North outer skyline buffer required');
  assert.ok(map.skylineBuildings.some((b) => b.y > 24200), 'South outer skyline buffer required');
});

test('smart AI traffic spawns 32 vehicles on UK left-hand lanes, tracks steerAngle, moves smoothly, and supports carjacking + oversized lock-up rejection', () => {
  const map = buildLondonMap();
  const traffic = spawnInitialTraffic(map, 32);
  assert.equal(traffic.length, 32);

  const kinds = new Set(traffic.map((t) => t.kind));
  assert.ok(kinds.has('double_decker_bus'));
  assert.ok(kinds.has('box_truck'));
  assert.ok(kinds.has('delivery_van'));
  assert.ok(kinds.has('blackcab'));
  assert.ok(kinds.has('hatchback'));

  // Verify UK left-hand normal: moving East (+1, 0) keeps left on North (0, -1)
  const eastLeft = getUkLeftLaneNormal(0, 0, 100, 0);
  assert.equal(eastLeft.nx, 0);
  assert.equal(eastLeft.ny, -1);

  // Step AI traffic smoothly for 30 frames near camera
  const beforeX = traffic[0].x;
  const beforeY = traffic[0].y;
  for (let i = 0; i < 30; i++) {
    stepTrafficSystem(
      traffic,
      map,
      [],
      null,
      traffic[0].x,
      traffic[0].y,
      1280,
      720,
      1 / 60,
      i / 60
    );
  }
  assert.ok(Math.hypot(traffic[0].x - beforeX, traffic[0].y - beforeY) > 10);

  // Carjacking works when standing next to a stopped/slow AI vehicle
  const bus = traffic.find((t) => t.kind === 'double_decker_bus')!;
  bus.speed = 0;
  const found = findHijackableTrafficVehicle(bus.x, bus.y + 35, traffic);
  assert.equal(found?.id, bus.id);

  // Heavy box trucks & double-decker buses cannot enter green Spray Lock-Ups; vans & standard cars can!
  assert.equal(isVehicleTooBigForLockUp('ai_double_decker_bus'), true);
  assert.equal(isVehicleTooBigForLockUp('ai_box_truck'), true);
  assert.equal(isVehicleTooBigForLockUp('ai_delivery_van'), false);
  assert.equal(isVehicleTooBigForLockUp('ai_blackcab'), false);
  assert.equal(isVehicleTooBigForLockUp('corsa'), false);
  assert.equal(isVehicleTooBigForLockUp('gwagon'), false);
});

test('dense South London street props include smashables & Gatso cameras and respect 300px viewport culling', () => {
  const map = buildLondonMap();
  assert.equal(VIEWPORT_CULL_MARGIN, 300);
  assert.ok(map.props.length >= 200, `Expected >=200 street props across 24x24 city, found ${map.props.length}`);
  const propKinds = new Set(map.props.map((p) => p.kind));
  for (const required of [
    'market_stall_prop',
    'wheelie_bin',
    'trolley',
    'traffic_cone',
    'pallet',
    'bus_shelter',
    'skip',
    'phone_box',
    'gatso_camera',
    'railing',
    'bin_bags',
    'curb_weeds',
  ] as const) {
    assert.ok(propKinds.has(required), `Missing prop kind: ${required}`);
  }

  // Viewport frustum culling check (1280x720 centered at 12000,12000 -> halfW=640, margin=300 => x in [11060..12940])
  assert.equal(isInViewportFrustum(12000, 12000, 20, 20, 12000, 12000, 1280, 720), true);
  assert.equal(isInViewportFrustum(12900, 12000, 20, 20, 12000, 12000, 1280, 720), true);
  assert.equal(isInViewportFrustum(13200, 12000, 20, 20, 12000, 12000, 1280, 720), false);
});

test('player spawns on an open lane with zero initial collisions', () => {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);
  const body = { x: map.spawn.x, y: map.spawn.y, vx: 0, vy: 0 };
  const result = resolveWorldCollisions(body, VEHICLES.corsa.collisionRadius, map, piers);
  assert.equal(result.hitWall, false);
  assert.equal(result.hitBollard, false);
});

test('arcade driving physics accelerates, articulates front wheel steerAngle, and initiates drift', () => {
  const car = makeCar();
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(
      car,
      { gas: true, brake: false, left: false, right: false, handbrake: false, sprint: false },
      1 / 60
    );
  }
  assert.ok(car.speed > 300);
  let drifted = false;
  for (let i = 0; i < 25; i++) {
    stepCarPhysics(
      car,
      { gas: true, brake: false, left: false, right: true, handbrake: true, sprint: false },
      1 / 60
    );
    if (car.drifting) drifted = true;
  }
  assert.equal(drifted, true);
  assert.ok((car.steerAngle ?? 0) > 0.15, `Expected positive articulated right steerAngle, got ${car.steerAngle}`);
});

test('on-foot Devon movement walks, sprints, freezes when tasered, and melee reach scales', () => {
  const foot = makeFoot();
  for (let i = 0; i < 20; i++) {
    stepOnFootMovement(foot, 1, 0, false, 1 / 60);
  }
  const walkSpeed = Math.hypot(foot.vx, foot.vy);
  assert.ok(walkSpeed > 120 && walkSpeed < 165);

  for (let i = 0; i < 20; i++) {
    stepOnFootMovement(foot, 1, 0, true, 1 / 60);
  }
  assert.ok(Math.hypot(foot.vx, foot.vy) > 195);

  foot.stunTimer = TASER_STUN_DURATION;
  for (let i = 0; i < 15; i++) {
    stepOnFootMovement(foot, 1, 0, true, 1 / 60);
  }
  assert.ok(Math.hypot(foot.vx, foot.vy) < 40);
  let stun = TASER_STUN_DURATION;
  for (let t = 0; t < 5; t++) stun = applyTaserBreakFreeTap(stun);
  assert.equal(stun, 0);
  assert.equal(AUTO_EJECT_FOOT_HP, 35);

  assert.equal(checkMeleeHit(100, 100, 0, 140, 100, 10, 'punch'), true);
  assert.equal(checkMeleeHit(100, 100, 0, 168, 100, 10, 'punch'), false);
  assert.equal(checkMeleeHit(100, 100, 0, 168, 100, 10, 'kick'), true);
});

test('estate bollards (74px), railway viaduct arches (25), wanted stars, Spray Lock-Up, and WHIPZ curbside delivery all work', () => {
  assert.equal(canVehiclePassBollards(VEHICLES.corsa.collisionRadius, 74, 7), true);
  assert.equal(canVehiclePassBollards(32, 74, 7), false);

  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);
  for (const arch of map.viaduct.arches) {
    assert.equal(isUnderRailwayArch(arch.x + arch.w / 2, map.viaduct.y + 80, map.viaduct), true);
    const body = { x: arch.x + arch.w / 2, y: map.viaduct.y + 85, vx: 0, vy: 200 };
    const res = resolveWorldCollisions(body, VEHICLES.corsa.collisionRadius, map, piers);
    assert.equal(res.hitWall, false, `Arch ${arch.label} must not block vehicles`);
  }

  assert.equal(calculateWantedStars(700, 0, 1.25), 1);
  assert.equal(hasAffordableUnownedCar(1200, ['corsa']), true);
  assert.equal(hasAffordableUnownedCar(1199, ['corsa']), false);

  const banked = applySprayLockUp({
    bankedCash: 500,
    hotCash: 900,
    hp: 35,
    maxHp: 100,
    wantedStars: 2,
  });
  assert.equal(banked.launderFee, 180);
  assert.equal(banked.repairFee, 205);
  assert.equal(banked.bankedCash, 500 + 720 - 205);
  assert.equal(banked.hotCash, 0);
  assert.equal(banked.wantedStars, 0);

  const save: SaveData = {
    bankedCash: 3000,
    totalBankedLifetime: 3000,
    unlockedVehicles: ['corsa'],
    activeVehicleId: 'corsa',
    bestBankedRun: 0,
    equippedMachete: null,
    stashedMachetes: [],
    armor: 0,
    growHouse: { ...DEFAULT_GROW_HOUSE_STATE },
  };
  const bought = purchaseOrSelectVehicle(save, 'blackcab');
  assert.equal(bought.ok, true);
  assert.equal(bought.save.bankedCash, 1000);

  const spot = findNearestCurbsideRoadSpot(
    11520,
    12056,
    map,
    piers,
    VEHICLES.gwagon.collisionRadius
  );
  const col = resolveWorldCollisions(
    { x: spot.x, y: spot.y, vx: 0, vy: 0 },
    VEHICLES.gwagon.collisionRadius,
    map,
    piers
  );
  assert.equal(col.hitWall, false);
});

test('Crow Heath Police Station, Arches Blades & Surplus, Devon Safe House, 60/40 rival weapons, arrest, stash, and kevlar armor work end-to-end', () => {
  const map = buildLondonMap();
  assert.equal(map.policeStation.name, 'CROW HEATH POLICE STATION');
  assert.equal(map.bladeShop.name, 'ARCHES BLADES & SURPLUS');
  assert.equal(map.safeHouse.name, "DEVON'S SAFE HOUSE");
  assert.equal(map.growHouse.name, 'SOUTHGATE CROP HOUSE');
  assert.equal(isInsideBladeShop(map.bladeShop.doorX, map.bladeShop.doorY, map), true);
  assert.equal(isInsideSafeHouseDoor(map.safeHouse.doorX, map.safeHouse.doorY, map), true);
  assert.equal(
    isInsideSafeHouseDriveway(
      map.safeHouse.drivewayX + map.safeHouse.drivewayW * 0.5,
      map.safeHouse.drivewayY + map.safeHouse.drivewayH * 0.5,
      map
    ),
    true
  );
  assert.ok(
    map.parkedCars.filter((c) => c.isPoliceVan).length >= 2,
    'Crow Heath Police Station must have parked Met carrier vans'
  );

  // Rival spawns: expanded roster with knife-armed rivals concentrated heavily around council estates
  const unarmed = map.rivalSpawns.filter((r) => r.weapon === 'fists').length;
  const armed = map.rivalSpawns.filter((r) => r.weapon !== 'fists').length;
  const estateArmed = map.rivalSpawns.filter(
    (r) =>
      r.weapon !== 'fists' &&
      /ESTATE|MOORLAND|CEDAR CLOSE|MILLBROOK|TOWERS|KESTREL/i.test(r.zone)
  ).length;
  assert.ok(map.rivalSpawns.length >= 40, `expected >= 40 rival spawns, got ${map.rivalSpawns.length}`);
  assert.ok(armed >= 28, `expected >= 28 knife/machete rivals, got ${armed}`);
  assert.ok(unarmed >= 8, `expected some unarmed rivals, got ${unarmed}`);
  assert.ok(
    estateArmed / armed >= 0.75,
    `expected >= 75% of knife rivals around council estates, got ${estateArmed}/${armed}`
  );

  // Blade shop purchase & Safe House Stash Locker
  let save: SaveData = {
    bankedCash: 3000,
    totalBankedLifetime: 3000,
    unlockedVehicles: ['corsa'],
    activeVehicleId: 'corsa',
    bestBankedRun: 0,
    equippedMachete: null,
    stashedMachetes: [],
    armor: 0,
    growHouse: { ...DEFAULT_GROW_HOUSE_STATE },
  };
  const buyRusty = purchaseMachete(save, 'rusty');
  assert.equal(buyRusty.ok, true);
  assert.equal(buyRusty.save.bankedCash, 2650);
  assert.equal(buyRusty.save.equippedMachete, 'rusty');

  // Buying a second machete auto-stashes the previous blade safely
  const buyTac = purchaseMachete(buyRusty.save, 'tactical');
  assert.equal(buyTac.ok, true);
  assert.equal(buyTac.save.bankedCash, 1050);
  assert.equal(buyTac.save.equippedMachete, 'tactical');
  assert.deepEqual(buyTac.save.stashedMachetes, ['rusty']);

  // Heavy Tactical Machete hits wide cleave angle & extended reach
  assert.equal(checkMeleeHit(100, 100, 0, 105, 160, 10, 'punch', null), false);
  assert.equal(checkMeleeHit(100, 100, 0, 105, 160, 10, 'punch', 'tactical'), true);

  // Stash & equip from Safe House Locker
  const stashed = stashEquippedMachete(buyTac.save);
  assert.equal(stashed.ok, true);
  assert.equal(stashed.save.equippedMachete, null);
  assert.deepEqual(stashed.save.stashedMachetes, ['rusty', 'tactical']);

  const reEquipped = equipStashedMachete(stashed.save, 'rusty');
  assert.equal(reEquipped.ok, true);
  assert.equal(reEquipped.save.equippedMachete, 'rusty');
  assert.deepEqual(reEquipped.save.stashedMachetes, ['tactical']);

  // Buy Kevlar Puffer Vest (£1,000) & verify armor absorbs damage before HP
  const vested = purchaseKevlarVest(reEquipped.save);
  assert.equal(vested.ok, true);
  assert.equal(vested.save.bankedCash, 50);
  assert.equal(vested.save.armor, 100);
  save = vested.save;

  const dmg1 = applyDevonFootDamage(100, 100, 40);
  assert.equal(dmg1.armor, 60);
  assert.equal(dmg1.hp, 100);
  const dmg2 = applyDevonFootDamage(100, 20, 45);
  assert.equal(dmg2.armor, 0);
  assert.equal(dmg2.hp, 75);

  // Rest & Heal restores 100 HP and clears up to 2 Wanted Stars
  assert.deepEqual(applySafeHouseRest(4), { hp: 100, wantedStars: 2 });
  assert.deepEqual(applySafeHouseRest(1), { hp: 100, wantedStars: 0 });

  // Police Arrest: seizes Hot Cash, confiscates equipped blade, keeps stashed blade safe, charges up to £350 bail, restores 75 HP & 0 Stars
  const arrest = applyPoliceArrest({
    hotCash: 950,
    bankedCash: 400,
    equippedMachete: 'rusty',
    stashedMachetes: ['tactical'],
  });
  assert.equal(arrest.hotCash, 0);
  assert.equal(arrest.bankedCash, 50);
  assert.equal(arrest.equippedMachete, null);
  assert.equal(arrest.hp, 75);
  assert.equal(arrest.wantedStars, 0);
  assert.equal(arrest.summary.hotCashSeized, 950);
  assert.equal(arrest.summary.macheteConfiscated, 'Rusty Machete');
  assert.equal(arrest.summary.bailFeeCharged, 350);
  assert.equal(arrest.summary.stashedMachetesSafe, 1);

  // Arrest when broke charges £0 bail
  const brokeArrest = applyPoliceArrest({
    hotCash: 100,
    bankedCash: 0,
    equippedMachete: null,
    stashedMachetes: [],
  });
  assert.equal(brokeArrest.bankedCash, 0);
  assert.equal(brokeArrest.summary.bailFeeCharged, 0);
});

test('Vehicle Fire (<15 HP burns 3.5s before exploding), Smooth Bus/Box Truck turning, Turf Fronts passive income & WHIPZ Car Mods', () => {
  // 1. Vehicle fire countdown (< 15 HP -> 3.5s bonnet fire -> CAR WRECKED explosion)
  assert.equal(VEHICLE_FIRE_THRESHOLD_HP, 15);
  assert.equal(VEHICLE_FIRE_DURATION_SEC, 3.5);
  const car = makeCar({ hp: 14 });
  const t1 = stepVehicleFireState(car, 0.1);
  assert.equal(t1.onFire, true);
  assert.equal(t1.ignited, true);
  assert.equal(t1.exploded, false);
  assert.equal(car.wrecked, false);

  let exploded = false;
  for (let i = 0; i < 40 && !exploded; i++) {
    const step = stepVehicleFireState(car, 0.1);
    if (step.exploded) exploded = true;
  }
  assert.equal(exploded, true);
  assert.equal(car.wrecked, true);
  assert.equal(car.hp, 0);

  // 2. Smooth Bus & Box Truck turning radii wider than standard cars
  assert.ok(
    getRoundaboutOrbitRadius('double_decker_bus', 120) > getRoundaboutOrbitRadius('hatchback', 120)
  );
  assert.ok(
    getRoundaboutOrbitRadius('box_truck', 120) > getRoundaboutOrbitRadius('hatchback', 120)
  );
  assert.ok(getJunctionTurnRadius('double_decker_bus') > getJunctionTurnRadius('hatchback'));
  assert.ok(getJunctionTurnRadius('box_truck') > getJunctionTurnRadius('hatchback'));

  // 3. Endgame Turf Fronts (+35% rebalanced pricing: £6.75k / £10.8k / £16.2k / £24.3k) + passive income per 120s
  assert.deepEqual(
    TURF_FRONTS.map((f) => f.buyPrice),
    [6750, 10800, 16200, 24300]
  );
  let save: SaveData = {
    bankedCash: 45000,
    totalBankedLifetime: 45000,
    unlockedVehicles: ['corsa'],
    activeVehicleId: 'corsa',
    bestBankedRun: 0,
    equippedMachete: null,
    stashedMachetes: [],
    armor: 0,
    growHouse: { ...DEFAULT_GROW_HOUSE_STATE },
    turfFronts: { ...DEFAULT_TURF_FRONTS },
    vehicleMods: {},
  };
  const buyChicken = purchaseOrUpgradeTurfFront(save, 'crow_heath_chicken');
  assert.equal(buyChicken.ok, true);
  assert.equal(buyChicken.newLevel, 1);
  assert.equal(buyChicken.save.bankedCash, 45000 - 6750);
  const inc1 = computeTotalTurfIncomePerMin(buyChicken.save.turfFronts);
  assert.ok(inc1 > 0);
  const upgChicken = purchaseOrUpgradeTurfFront(buyChicken.save, 'crow_heath_chicken');
  assert.equal(upgChicken.ok, true);
  assert.equal(upgChicken.newLevel, 2);
  assert.ok(computeTotalTurfIncomePerMin(upgChicken.save.turfFronts) > inc1);
  save = upgChicken.save;

  // 4. WHIPZ Car Mods: Respray (£500), Reinforced Chassis (+100 HP, £2,500), Bulletproof Tyres (£2,000), Stage-2 Turbo (+15%, £3,500)
  const r1 = purchaseVehicleMod(save, 'corsa', 'respray', { bodyColor: '#dc2626', roofColor: '#111827' });
  assert.equal(r1.ok, true);
  assert.equal(r1.save.bankedCash, save.bankedCash - VEHICLE_MOD_PRICES.respray);

  const r2 = purchaseVehicleMod(r1.save, 'corsa', 'chassisArmor');
  assert.equal(r2.ok, true);
  const r3 = purchaseVehicleMod(r2.save, 'corsa', 'bulletproofTyres');
  assert.equal(r3.ok, true);
  const r4 = purchaseVehicleMod(r3.save, 'corsa', 'stage2Turbo');
  assert.equal(r4.ok, true);

  const moddedSpec = applyVehicleModsToSpec(VEHICLES.corsa, r4.save.vehicleMods?.corsa);
  assert.equal(moddedSpec.bodyColor, '#dc2626');
  assert.equal(moddedSpec.maxHp, VEHICLES.corsa.maxHp + 100);
  assert.equal(moddedSpec.maxSpeed, Math.round(VEHICLES.corsa.maxSpeed * 1.15));
});

