import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLondonMap } from './mapData';
import { getMissionStartPoint, STORY_MISSIONS } from './storyEngine';
import { getSideMissionStartPoints } from './sideMissions';
import {
  computeInteriorCameraZoom,
  findNearbyInteriorDoor,
  getAllShopDoorwayPoints,
  getMinDistanceToShopDoorways,
  INTERIOR_EXIT_MAT,
  InteriorCallbacks,
  InteriorManager,
  InteriorPlayerContext,
  MIN_BLADE_SHOP_CLEARANCE,
  MIN_MISSION_DOORWAY_CLEARANCE,
  SUPERMARKET_POLICE_CALL_SEC,
  SUPERMARKET_SAFE_BONUS,
} from './interiors';
import { CarState, DEVON_OUTFITS, DevonHeadwear, DevonOutfitId, InputState } from './types';
import { stepCarPhysics } from './physics';

function makeMockInteriorHarness(initial?: Partial<InteriorPlayerContext>) {
  const player: InteriorPlayerContext = {
    hp: 40,
    maxHp: 100,
    bankedCash: 100,
    hotCash: 250,
    sprintStamina: 35,
    equippedMachete: 'rusty',
    stashedMachetes: [],
    headwear: 'none',
    outfitId: 'default',
    ownedOutfits: ['default'],
    weaponDrawn: false,
    storyCompleted: false,
    ...initial,
  };

  let police999Calls = 0;
  let robbedExitInfo: { shopId: string; lootTotal: number; policeCalled: boolean } | null = null;
  let restedCount = 0;
  let stashOps = 0;
  let launderOps = 0;
  let drezDefeatedCallbacks = 0;
  const toasts: string[] = [];

  const callbacks: InteriorCallbacks = {
    onSpendCash: (amount) => {
      if (player.hotCash >= amount) {
        player.hotCash -= amount;
        return true;
      }
      if (player.bankedCash >= amount) {
        player.bankedCash -= amount;
        return true;
      }
      return false;
    },
    onHealPlayer: (amount, full) => {
      player.hp = full ? player.maxHp : Math.min(player.maxHp, player.hp + amount);
    },
    onRestoreSprintStamina: () => {
      player.sprintStamina = 100;
    },
    onGrantHotCash: (amount) => {
      player.hotCash += amount;
    },
    onTriggerPoliceCall999: () => {
      police999Calls++;
    },
    onShopRobbedExit: (shopId, lootTotal, policeCalled) => {
      robbedExitInfo = { shopId, lootTotal, policeCalled };
    },
    onRestAndHeal: () => {
      restedCount++;
      player.hp = player.maxHp;
    },
    onCycleHeadwear: () => {
      const next: DevonHeadwear =
        player.headwear === 'none' ? 'beanie' : player.headwear === 'beanie' ? 'cap' : 'none';
      player.headwear = next;
      return next;
    },
    onStashOrEquipLocker: () => {
      stashOps++;
      if (player.equippedMachete) {
        player.stashedMachetes.push(player.equippedMachete);
        player.equippedMachete = null;
      } else if (player.stashedMachetes.length > 0) {
        player.equippedMachete = player.stashedMachetes.shift() ?? null;
      }
    },
    onLaunderHotCash: () => {
      launderOps++;
      player.bankedCash += player.hotCash;
      player.hotCash = 0;
    },
    onDrawWeaponInside: () => {
      player.weaponDrawn = true;
    },
    onToast: (t) => toasts.push(t),
    onPlayCashSfx: () => {},
    onPlayAlarmSfx: () => {},
    onPlayImpactSfx: () => {},
    onBuyOrEquipOutfit: (id: DevonOutfitId) => {
      const spec = DEVON_OUTFITS[id];
      const owned = (player.ownedOutfits ?? ['default']).includes(id);
      if (owned) {
        player.outfitId = id;
        return { ok: true, bought: false };
      }
      if (!callbacks.onSpendCash(spec.price)) {
        return { ok: false, bought: false, reason: 'Insufficient funds' };
      }
      player.ownedOutfits = [...(player.ownedOutfits ?? ['default']), id];
      player.outfitId = id;
      return { ok: true, bought: true };
    },
    onDamagePlayerInside: (amt: number) => {
      player.hp = Math.max(0, player.hp - amt);
      return player.hp;
    },
    onPlayBladeClashSfx: () => {},
    onDrezDefeated: () => {
      drezDefeatedCallbacks++;
    },
  };

  return {
    player,
    callbacks,
    getPolice999Calls: () => police999Calls,
    getRobbedExitInfo: () => robbedExitInfo,
    getRestedCount: () => restedCount,
    getStashOps: () => stashOps,
    getLaunderOps: () => launderOps,
    getDrezDefeatedCallbacks: () => drezDefeatedCallbacks,
    toasts,
  };
}

test('ALL 10 Story Missions and ALL 4 Side Missions maintain >=350px clearance from Viaduct Blades and >=250px from every shop doorway', () => {
  const map = buildLondonMap();
  const allDoorways = getAllShopDoorwayPoints(map);
  assert.ok(allDoorways.length >= 10, 'Map must expose all shop/interior doorway points');

  // Verify all 10 Story Missions
  for (let i = 0; i < STORY_MISSIONS.length; i++) {
    const pt = getMissionStartPoint(i, map);
    const { minAnyDist, minBladeDist, nearestDoorway } = getMinDistanceToShopDoorways(pt.x, pt.y, map);
    assert.ok(
      minBladeDist >= MIN_BLADE_SHOP_CLEARANCE,
      `Story Mission ${i + 1} (${STORY_MISSIONS[i].title}) is only ${minBladeDist.toFixed(1)}px from Viaduct Blades (need >=${MIN_BLADE_SHOP_CLEARANCE}px)`
    );
    assert.ok(
      minAnyDist >= MIN_MISSION_DOORWAY_CLEARANCE,
      `Story Mission ${i + 1} (${STORY_MISSIONS[i].title}) is only ${minAnyDist.toFixed(1)}px from ${nearestDoorway?.label} (need >=${MIN_MISSION_DOORWAY_CLEARANCE}px)`
    );
  }

  // Verify all 4 Side Missions
  const sideStarts = getSideMissionStartPoints(map);
  assert.equal(sideStarts.length, 4);
  for (const sp of sideStarts) {
    const { minAnyDist, minBladeDist, nearestDoorway } = getMinDistanceToShopDoorways(sp.x, sp.y, map);
    assert.ok(
      minBladeDist >= MIN_BLADE_SHOP_CLEARANCE,
      `Side Mission ${sp.title} is only ${minBladeDist.toFixed(1)}px from Viaduct Blades (need >=${MIN_BLADE_SHOP_CLEARANCE}px)`
    );
    assert.ok(
      minAnyDist >= MIN_MISSION_DOORWAY_CLEARANCE,
      `Side Mission ${sp.title} is only ${minAnyDist.toFixed(1)}px from ${nearestDoorway?.label} (need >=${MIN_MISSION_DOORWAY_CLEARANCE}px)`
    );
  }
});

test('Cyan doorway detector recognizes Chicken Shops, Supermarkets (Sainsbury Local & Corner Shops), and Safe House', () => {
  const map = buildLondonMap();

  const fs = map.foodShops[0];
  const chickenDoor = findNearbyInteriorDoor(fs.doorX, fs.doorY, map);
  assert.equal(chickenDoor?.kind, 'chicken_shop');
  assert.equal(chickenDoor?.label, 'CHICKEN & WINGS — ENTER');

  if (map.sainsburysLocalDoor) {
    const smDoor = findNearbyInteriorDoor(map.sainsburysLocalDoor.x, map.sainsburysLocalDoor.y, map);
    assert.equal(smDoor?.kind, 'supermarket');
    assert.equal(smDoor?.label, 'SUPERMARKET — ENTER / ROB');
  }

  const rs = map.shops[0];
  const cornerDoor = findNearbyInteriorDoor(rs.doorX, rs.doorY, map);
  assert.equal(cornerDoor?.kind, 'supermarket');
  assert.equal(cornerDoor?.label, 'SUPERMARKET — ENTER / ROB');

  const shDoor = findNearbyInteriorDoor(map.safeHouse.doorX, map.safeHouse.doorY, map);
  assert.equal(shDoor?.kind, 'safe_house');
  assert.equal(shDoor?.label, 'SAFE HOUSE — ENTER');
});

test('Chicken & Wings Shop 2.5D interior sells Wings (£8/+45 HP), Boss Box (£14/Full HP), Energy Drink (£4/Full Stamina) and exits cleanly via bottom mat', () => {
  const mgr = new InteriorManager();
  const h = makeMockInteriorHarness({ hp: 30, maxHp: 100, hotCash: 50, sprintStamina: 20 });
  const ret = { x: 11800, y: 12240, angle: Math.PI / 2 };

  mgr.enter('chicken_shop', ret, { shopId: 'food_1', shopName: 'CROW HEATH CHICKEN' });
  assert.equal(mgr.activeInterior, 'chicken_shop');
  assert.deepEqual(mgr.outdoorReturnPos, ret);

  // Move up to the Bossman counter zone
  mgr.px = 430;
  mgr.py = 228;
  const hud = mgr.getHudSnapshot(h.player);
  assert.equal(hud?.actions.length, 3);
  assert.equal(hud?.actions[0].id, 'buy_wings');
  assert.equal(hud?.actions[1].id, 'buy_boss_box');
  assert.equal(hud?.actions[2].id, 'buy_energy');

  // Buy Wings & Chips (£8 -> +45 HP)
  assert.equal(mgr.triggerAction('buy_wings', h.player, h.callbacks).ok, true);
  assert.equal(h.player.hp, 75);
  assert.equal(h.player.hotCash, 42);

  // Buy Boss Box Meal (£14 -> Full HP)
  assert.equal(mgr.triggerAction('buy_boss_box', h.player, h.callbacks).ok, true);
  assert.equal(h.player.hp, 100);
  assert.equal(h.player.hotCash, 28);

  // Buy Energy Drink (£4 -> Full Sprint Stamina)
  assert.equal(mgr.triggerAction('buy_energy', h.player, h.callbacks).ok, true);
  assert.equal(h.player.sprintStamina, 100);
  assert.equal(h.player.hotCash, 24);

  // Walk onto bottom EXIT mat after grace timer -> returns cleanly to outdoorReturnPos
  mgr.entryGraceTimer = 0;
  mgr.px = INTERIOR_EXIT_MAT.x + INTERIOR_EXIT_MAT.w * 0.5;
  mgr.py = INTERIOR_EXIT_MAT.y + 16;
  const exitSummary = mgr.update(
    0.05,
    { moveX: 0, moveY: 1, sprint: false, attackPressed: false },
    h.player,
    h.callbacks
  );
  assert.ok(exitSummary !== null);
  assert.deepEqual(exitSummary?.returnPos, ret);
  assert.equal(mgr.activeInterior, null);
});

test('Supermarket 2.5D interior triggers cashier hands-up, 5s 999 timer, £220-£480 till grab, +£350 back safe, and shuttered exit summary', () => {
  const mgr = new InteriorManager();
  const h = makeMockInteriorHarness({ hotCash: 0, weaponDrawn: false });
  const ret = { x: 11640, y: 12238, angle: Math.PI / 2 };

  mgr.enter('supermarket', ret, { shopId: 'sainsburys_local', shopName: "SAINSBURY'S LOCAL" });
  assert.equal(mgr.alarmActive, false);

  // Drawing a weapon inside (via attackPressed) immediately starts robbery & 5s 999 timer
  mgr.update(
    0.05,
    { moveX: 0, moveY: 0, sprint: false, attackPressed: true },
    h.player,
    h.callbacks
  );
  assert.equal(mgr.alarmActive, true);
  assert.equal(mgr.cashierHandsUp, true);
  assert.equal(mgr.npcSpeechText, "Take the till, don't hurt me!");
  assert.ok(
    mgr.policeCallTimer !== null && mgr.policeCallTimer <= SUPERMARKET_POLICE_CALL_SEC && mgr.policeCallTimer > 4.5
  );

  // Grab front till (£220–£480 Hot Cash)
  mgr.px = 580;
  mgr.py = 192;
  const grabRes = mgr.triggerAction('grab_till', h.player, h.callbacks, () => 0.5);
  assert.equal(grabRes.ok, true);
  assert.ok(h.player.hotCash >= 220 && h.player.hotCash <= 480);
  const tillLoot = h.player.hotCash;

  // Walk to back-room safe & pry it open (+£350 Hot Cash)
  mgr.px = 98;
  mgr.py = 126;
  assert.equal(mgr.triggerAction('pry_safe', h.player, h.callbacks).ok, true);
  assert.equal(mgr.pryingSafe, true);
  for (let i = 0; i < 15; i++) {
    mgr.update(
      0.1,
      { moveX: 0, moveY: 0, sprint: false, attackPressed: false },
      h.player,
      h.callbacks
    );
  }
  assert.equal(mgr.safeRobbed, true);
  assert.equal(h.player.hotCash, tillLoot + SUPERMARKET_SAFE_BONUS);

  // Let remaining 5s 999 timer finish -> dispatches police!
  for (let i = 0; i < 40; i++) {
    mgr.update(
      0.1,
      { moveX: 0, moveY: 0, sprint: false, attackPressed: false },
      h.player,
      h.callbacks
    );
  }
  assert.equal(mgr.policeCalled, true);
  assert.equal(h.getPolice999Calls(), 1);

  // Sprint out bottom EXIT mat -> reports robbed shop & loot
  mgr.entryGraceTimer = 0;
  mgr.px = INTERIOR_EXIT_MAT.x + 60;
  mgr.py = INTERIOR_EXIT_MAT.y + 18;
  const exited = mgr.update(
    0.05,
    { moveX: 0, moveY: 1, sprint: true, attackPressed: false },
    h.player,
    h.callbacks
  );
  assert.ok(exited !== null);
  assert.equal(h.getRobbedExitInfo()?.shopId, 'sainsburys_local');
  assert.equal(h.getRobbedExitInfo()?.lootTotal, tillLoot + SUPERMARKET_SAFE_BONUS);
  assert.equal(h.getRobbedExitInfo()?.policeCalled, true);
});

test("Devon's Safe House interior shows Mum Marcia on sofa before story completion, removes her when storyCompleted=true (hospital), and runs Bed/Wardrobe/Stash/Launder", () => {
  const mgr = new InteriorManager();
  const ret = { x: 12000, y: 13000, angle: Math.PI / 2 };

  // 1. Before Story Mode ends -> Mum Marcia sits in front room
  const hBefore = makeMockInteriorHarness({
    storyCompleted: false,
    hp: 45,
    hotCash: 600,
    bankedCash: 100,
    headwear: 'none',
    equippedMachete: 'rusty',
  });
  mgr.enter('safe_house', ret, {
    shopId: 'safe_house',
    shopName: "DEVON'S SAFE HOUSE",
    storyCompleted: false,
  });
  const hudBefore = mgr.getHudSnapshot(hBefore.player);
  assert.equal(hudBefore?.mumPresent, true);

  // Bed -> Rest & Heal
  assert.equal(mgr.triggerAction('rest_heal', hBefore.player, hBefore.callbacks).ok, true);
  assert.equal(hBefore.player.hp, 100);
  assert.equal(hBefore.getRestedCount(), 1);

  // Wardrobe -> Cycles Fade -> Beanie -> Cap -> Fade
  mgr.triggerAction('toggle_wardrobe', hBefore.player, hBefore.callbacks);
  assert.equal(hBefore.player.headwear, 'beanie');
  mgr.triggerAction('toggle_wardrobe', hBefore.player, hBefore.callbacks);
  assert.equal(hBefore.player.headwear, 'cap');
  mgr.triggerAction('toggle_wardrobe', hBefore.player, hBefore.callbacks);
  assert.equal(hBefore.player.headwear, 'none');

  // Stash Locker -> Stashes equipped weapon safely
  mgr.triggerAction('stash_locker', hBefore.player, hBefore.callbacks);
  assert.equal(hBefore.player.equippedMachete, null);
  assert.deepEqual(hBefore.player.stashedMachetes, ['rusty']);

  // Laundering Table -> Converts Hot Cash to Banked Cash
  mgr.triggerAction('launder_cash', hBefore.player, hBefore.callbacks);
  assert.equal(hBefore.player.hotCash, 0);
  assert.equal(hBefore.player.bankedCash, 700);
  mgr.exit();

  // 2. After Story Mode ends -> Mum Marcia is NOT sitting in front room (gone to hospital!)
  const hAfter = makeMockInteriorHarness({ storyCompleted: true });
  mgr.enter('safe_house', ret, {
    shopId: 'safe_house',
    shopName: "DEVON'S SAFE HOUSE",
    storyCompleted: true,
  });
  const hudAfter = mgr.getHudSnapshot(hAfter.player);
  assert.equal(hudAfter?.mumPresent, false);
  assert.equal(mgr.triggerAction('talk_mum', hAfter.player, hAfter.callbacks).ok, false);
});

test('Interior close-up camera zooms in tightly on desktop & mobile and smoothly tracks Devon across the room', () => {
  const desktopZoom = computeInteriorCameraZoom(1440, 900);
  const mobileZoom = computeInteriorCameraZoom(390, 844);
  assert.ok(desktopZoom >= 1.75 && desktopZoom <= 1.95, `Expected desktop close-up zoom, got ${desktopZoom}`);
  assert.ok(mobileZoom >= 1.42 && mobileZoom <= 1.95, `Expected mobile close-up zoom, got ${mobileZoom}`);

  const mgr = new InteriorManager();
  const h = makeMockInteriorHarness();
  mgr.enter('chicken_shop', { x: 11800, y: 12240, angle: Math.PI / 2 }, { shopId: 'food_1', shopName: 'CROW HEATH CHICKEN' });
  const startCamX = mgr.camX;
  const startCamY = mgr.camY;

  for (let i = 0; i < 20; i++) {
    mgr.update(
      0.05,
      { moveX: 0.7, moveY: -0.7, sprint: true, attackPressed: false },
      h.player,
      h.callbacks
    );
  }
  assert.ok(mgr.camX > startCamX + 40, 'Follow camera should pan right as Devon walks right');
  assert.ok(mgr.camY < startCamY - 40, 'Follow camera should pan up toward counter as Devon walks north');
});

test('JD High Street streetwear shop doorway is detected, sells 4 Tracksuits & 4 Puffers, and persists equipped outfit', () => {
  const map = buildLondonMap();
  assert.ok(map.jdStore, 'Map must expose High Street JD Store');

  const jdDoor = findNearbyInteriorDoor(map.jdStore.doorX, map.jdStore.doorY, map);
  assert.equal(jdDoor?.kind, 'jd_store');
  assert.equal(jdDoor?.label, 'JD STREETWEAR — ENTER');

  const mgr = new InteriorManager();
  const h = makeMockInteriorHarness({ bankedCash: 900, hotCash: 0, outfitId: 'default', ownedOutfits: ['default'] });
  mgr.enter('jd_store', { x: map.jdStore.doorX, y: map.jdStore.doorY, angle: Math.PI / 2 }, {
    shopId: 'jd_store',
    shopName: 'JD — CROW HEATH HIGH ST',
  });

  // Walk to Tracksuits rack (left side) -> lists 4 tracksuits
  mgr.px = 185;
  mgr.py = 250;
  const trackHud = mgr.getHudSnapshot(h.player);
  assert.equal(trackHud?.actions.length, 4);
  assert.ok(trackHud?.actions.some((a) => a.id === 'outfit_grey_tech_fleece'));

  // Buy & equip Grey Tech Fleece Tracksuit
  const buyTrack = mgr.triggerAction('outfit_grey_tech_fleece', h.player, h.callbacks);
  assert.equal(buyTrack.ok, true);
  assert.equal(h.player.outfitId, 'grey_tech_fleece');
  assert.ok(h.player.ownedOutfits?.includes('grey_tech_fleece'));

  // Walk to Puffer Jackets rack (right side) -> lists 4 puffers
  mgr.px = 595;
  mgr.py = 250;
  const pufferHud = mgr.getHudSnapshot(h.player);
  assert.equal(pufferHud?.actions.length, 4);
  assert.ok(pufferHud?.actions.some((a) => a.id === 'outfit_olive_green_puffer'));

  // Buy & equip Olive Green Puffer
  const buyPuffer = mgr.triggerAction('outfit_olive_green_puffer', h.player, h.callbacks);
  assert.equal(buyPuffer.ok, true);
  assert.equal(h.player.outfitId, 'olive_green_puffer');
});

test('Drez Hideout 2-phase indoor sword fight locks exit until Drez drops, triggers Phase 2 clash under 50% HP, and unlocks exit on defeat', () => {
  const mgr = new InteriorManager();
  const h = makeMockInteriorHarness({ hp: 100, maxHp: 100, equippedMachete: 'tactical' });
  mgr.enter('drez_hideout', { x: 12000, y: 12000, angle: Math.PI / 2 }, {
    shopId: 'drez_hideout',
    shopName: "DREZ'S STASH HOUSE",
  });
  assert.ok(mgr.drezBoss);
  assert.equal(mgr.drezBoss?.phase, 1);

  // Exit mat must stay locked while Drez is alive
  mgr.entryGraceTimer = 0;
  mgr.px = INTERIOR_EXIT_MAT.x + 60;
  mgr.py = INTERIOR_EXIT_MAT.y + 18;
  const blockedExit = mgr.update(
    0.05,
    { moveX: 0, moveY: 1, sprint: false, attackPressed: false },
    h.player,
    h.callbacks
  );
  assert.equal(blockedExit, null, 'Devon cannot walk out while Drez is still standing');

  // Stand next to Drez and land slashes until Phase 2 triggers (<50% HP) and eventually defeats him
  let sawPhase2 = false;
  for (let i = 0; i < 80 && mgr.drezBoss && mgr.drezBoss.state !== 'defeated'; i++) {
    mgr.px = mgr.drezBoss.x - 42;
    mgr.py = mgr.drezBoss.y;
    mgr.angle = 0;
    mgr.drezBoss.parryWindow = 0; // simulate hitting openings
    mgr.update(
      0.36,
      { moveX: 0, moveY: 0, sprint: false, attackPressed: true },
      h.player,
      h.callbacks
    );
    if (mgr.getHudSnapshot(h.player)?.drezBoss?.phase === 2) sawPhase2 = true;
  }
  assert.equal(sawPhase2, true, 'Drez must enter Phase 2 Desperate Rage below 50% HP');
  assert.equal(mgr.drezBoss?.state, 'defeated');
  assert.equal(h.getDrezDefeatedCallbacks(), 1);

  // Now walking onto exit mat exits cleanly
  mgr.px = INTERIOR_EXIT_MAT.x + 60;
  mgr.py = INTERIOR_EXIT_MAT.y + 18;
  const cleanExit = mgr.update(
    0.05,
    { moveX: 0, moveY: 1, sprint: false, attackPressed: false },
    h.player,
    h.callbacks
  );
  assert.ok(cleanExit !== null);
});

test('Wrecked (0 HP) cars cut engine thrust and stop cleanly via handbrake friction; stolen BMW/sports cars steer smoothly without straight-line sliding', () => {
  const inputGasRight: InputState = {
    gas: true,
    brake: false,
    left: false,
    right: true,
    handbrake: false,
    sprint: false,
    analogSteer: 0,
  };

  // 1. Wrecked car must ignore gas and come to a full stop (never gliding endlessly)
  const wreckedCar: CarState = {
    x: 1000,
    y: 1000,
    vx: 260,
    vy: 0,
    angle: 0,
    angularVel: 0,
    speed: 260,
    lateralSpeed: 0,
    drifting: false,
    hp: 0,
    maxHp: 120,
    wrecked: true,
    vehicleId: 'bmw1',
    underArch: false,
    hitFlashTimer: 0,
    invulnTimer: 0,
    hazardTimer: 0,
    deliveryFlashTimer: 0,
  };
  for (let i = 0; i < 45; i++) {
    stepCarPhysics(wreckedCar, inputGasRight, 1 / 60);
  }
  assert.ok(wreckedCar.speed < 5, `Wrecked car should stop smoothly via handbrake friction, got speed=${wreckedCar.speed}`);

  // 2. Healthy BMW/stolen cruiser steering right at cruising speed should carve a clean curve (velocity aligns with heading)
  const healthyCar: CarState = {
    x: 1000,
    y: 1000,
    vx: 280,
    vy: 0,
    angle: 0,
    angularVel: 0,
    speed: 280,
    lateralSpeed: 0,
    drifting: false,
    hp: 120,
    maxHp: 120,
    wrecked: false,
    vehicleId: 'bmw1',
    underArch: false,
    hitFlashTimer: 0,
    invulnTimer: 0,
    hazardTimer: 0,
    deliveryFlashTimer: 0,
  };
  for (let i = 0; i < 30; i++) {
    stepCarPhysics(healthyCar, inputGasRight, 1 / 60);
  }
  assert.ok(healthyCar.angle > 0.65, `BMW should turn responsively when steering right, got angle=${healthyCar.angle}`);
  const velAngle = Math.atan2(healthyCar.vy, healthyCar.vx);
  const slipRad = Math.abs(Math.atan2(Math.sin(velAngle - healthyCar.angle), Math.cos(velAngle - healthyCar.angle)));
  assert.ok(slipRad < 0.35, `Velocity should track heading cleanly without straight-line sliding (slipRad=${slipRad})`);
});


