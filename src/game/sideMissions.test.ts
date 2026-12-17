import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLondonMap } from './mapData';
import {
  getMillbrookMugaCenter,
  getSideMissionStartPoints,
  SIDE_MISSIONS,
  SideMissionCallbacks,
  SideMissionEngine,
} from './sideMissions';
import { getIronworksChopShopPoint } from './storyEngine';

function createSideHarness() {
  let bankedCash = 0;
  let cashSfxCount = 0;
  let gpsCalls = 0;
  let mountedBoostCarCount = 0;
  const toasts: string[] = [];
  const enemies: Array<{ tag: string; x: number; y: number; alive: boolean }> = [];

  const callbacks: SideMissionCallbacks = {
    onGrantBankedCash: (amount) => {
      bankedCash += amount;
    },
    onToast: (text) => {
      toasts.push(text);
    },
    onSetGpsTo: () => {
      gpsCalls++;
    },
    onClearGps: () => {},
    onSpawnSideEnemy: (spec) => {
      enemies.push({ tag: spec.tag, x: spec.x, y: spec.y, alive: true });
    },
    onCountAliveSideEnemies: (prefix) =>
      enemies.filter((e) => e.alive && e.tag.startsWith(prefix)).length,
    onFindNearestAliveSideEnemy: (prefix) => {
      const f = enemies.find((e) => e.alive && e.tag.startsWith(prefix));
      return f ? { x: f.x, y: f.y } : null;
    },
    onClearSideEnemies: () => {
      enemies.length = 0;
    },
    onMountBoostCar: () => {
      mountedBoostCarCount++;
    },
    onPlayCash: () => {
      cashSfxCount++;
    },
  };

  return {
    callbacks,
    enemies,
    toasts,
    getBankedCash: () => bankedCash,
    getCashSfxCount: () => cashSfxCount,
    getGpsCalls: () => gpsCalls,
    getMountedBoostCarCount: () => mountedBoostCarCount,
    killPrefix: (prefix: string) => {
      for (const e of enemies) {
        if (e.tag.startsWith(prefix)) e.alive = false;
      }
    },
  };
}

test('SIDE_MISSIONS defines all 4 repeatable South London side jobs with valid cyan map start markers', () => {
  const map = buildLondonMap();
  assert.equal(SIDE_MISSIONS.length, 4);
  assert.deepEqual(
    SIDE_MISSIONS.map((s) => s.id),
    ['chop_shop_boost', 'bblock_corner_sweep', 'alley_pack_run', 'muga_pit_fight']
  );
  assert.deepEqual(
    SIDE_MISSIONS.map((s) => s.rewardCash),
    [380, 340, 260, 420]
  );

  const starts = getSideMissionStartPoints(map);
  assert.equal(starts.length, 4);
  for (const pt of starts) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
    assert.ok(pt.x > 200 && pt.x < map.worldSize - 200);
    assert.ok(pt.y > 200 && pt.y < map.worldSize - 200);
  }
});

test('Chop Shop Whip Boost (£650, 75s): steal marked coupe and deliver to Ironworks Chop Shop', () => {
  const map = buildLondonMap();
  const engine = new SideMissionEngine();
  const h = createSideHarness();

  assert.equal(engine.startSideMission('chop_shop_boost', map, h.callbacks), true);
  assert.equal(engine.activeId, 'chop_shop_boost');
  assert.equal(engine.timerSeconds, 75);
  assert.ok(engine.boostCar);

  // Walk up to marked coupe -> mounts boost car & transitions to stage 1
  const carPos = engine.boostCar!;
  engine.update(
    0.1,
    { x: carPos.x, y: carPos.y, mode: 'onfoot', ridingTwoWheeler: false, storyActive: false },
    map,
    h.callbacks
  );
  assert.equal(h.getMountedBoostCarCount(), 1);
  assert.equal(engine.stage, 1);

  // Drive into Ironworks Chop Shop -> pays £650 Banked Cash
  const chop = getIronworksChopShopPoint(map);
  engine.update(
    0.1,
    { x: chop.x, y: chop.y, mode: 'driving', ridingTwoWheeler: false, storyActive: false },
    map,
    h.callbacks
  );
  assert.equal(engine.activeId, null);
  assert.equal(h.getBankedCash(), 380);
  assert.equal(h.getCashSfxCount(), 1);
});

test('B-Block Corner Sweep (£550): spawns 4 armed guards on arrival and pays upon clearing all 4', () => {
  const map = buildLondonMap();
  const engine = new SideMissionEngine();
  const h = createSideHarness();

  assert.equal(engine.startSideMission('bblock_corner_sweep', map, h.callbacks), true);
  assert.equal(h.enemies.length, 0, 'Guards should wait until Devon arrives near the courtyard');

  const zone = engine.activeMarker!;
  engine.update(
    0.1,
    { x: zone.x + 120, y: zone.y, mode: 'onfoot', ridingTwoWheeler: false, storyActive: false },
    map,
    h.callbacks
  );
  assert.equal(h.callbacks.onCountAliveSideEnemies('side_bblock_guard'), 4);

  h.killPrefix('side_bblock_guard');
  engine.update(
    0.1,
    { x: zone.x, y: zone.y, mode: 'onfoot', ridingTwoWheeler: false, storyActive: false },
    map,
    h.callbacks
  );
  assert.equal(engine.activeId, null);
  assert.equal(h.getBankedCash(), 340);
});

test('Alley Pack Run (£500, 60s): rejects full-size cars at alley drops and accepts foot/e-bike/Sur-Ron', () => {
  const map = buildLondonMap();
  const engine = new SideMissionEngine();
  const h = createSideHarness();

  assert.equal(engine.startSideMission('alley_pack_run', map, h.callbacks), true);
  assert.equal(engine.timerSeconds, 60);
  assert.equal(engine.checkpoints.length, 4);

  // Full-size car must NOT clear tight alley checkpoint
  const first = engine.checkpoints[0];
  engine.update(
    0.1,
    { x: first.x, y: first.y, mode: 'driving', ridingTwoWheeler: false, storyActive: false },
    map,
    h.callbacks
  );
  assert.equal(first.done, false, 'Full-size car cannot clear Alley Pack Run drop');

  // Hit all 4 drops on e-bike / foot -> completes and pays £500
  for (const cp of engine.checkpoints) {
    engine.update(
      0.1,
      { x: cp.x, y: cp.y, mode: 'onfoot', ridingTwoWheeler: true, storyActive: false },
      map,
      h.callbacks
    );
  }
  assert.equal(engine.activeId, null);
  assert.equal(h.getBankedCash(), 260);
});

test('MUGA Cage Pit Fight (£800): spawns 3 back-to-back challengers in Millbrook Court MUGA', () => {
  const map = buildLondonMap();
  const engine = new SideMissionEngine();
  const h = createSideHarness();

  assert.equal(engine.startSideMission('muga_pit_fight', map, h.callbacks), true);
  const muga = getMillbrookMugaCenter(map);

  // Enter Millbrook MUGA -> spawns Wave 1 challenger
  engine.update(
    0.1,
    { x: muga.x, y: muga.y, mode: 'onfoot', ridingTwoWheeler: false, storyActive: false },
    map,
    h.callbacks
  );
  assert.equal(engine.stage, 1);
  assert.equal(h.callbacks.onCountAliveSideEnemies('side_muga_challenger'), 1);

  // Defeat Waves 1, 2, 3 in sequence -> £800 reward
  for (let w = 1; w <= 3; w++) {
    h.killPrefix('side_muga_challenger');
    engine.update(
      0.1,
      { x: muga.x, y: muga.y, mode: 'onfoot', ridingTwoWheeler: false, storyActive: false },
      map,
      h.callbacks
    );
  }
  assert.equal(engine.activeId, null);
  assert.equal(h.getBankedCash(), 420);
});

test('Cyan world start markers are suppressed while a Story Mission is active', () => {
  const map = buildLondonMap();
  const engine = new SideMissionEngine();
  const h = createSideHarness();
  const starts = getSideMissionStartPoints(map);

  engine.update(
    0.1,
    { x: starts[0].x, y: starts[0].y, mode: 'onfoot', ridingTwoWheeler: false, storyActive: true },
    map,
    h.callbacks
  );
  assert.equal(engine.activeId, null, 'Side mission must not auto-start during a Story Mission');
});
