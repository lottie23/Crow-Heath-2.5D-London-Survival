import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import { isPointOnStreetRoadway } from './streetLife';
import { LondonLifeCallbacks, LondonLifeManager } from './londonLife';
import {
  ALL_POLICE_DIALOGUE_LINES,
  ALL_RIVAL_DIALOGUE_LINES,
  pickEnemySpotLine,
  POLICE_ARREST_LINES,
  POLICE_PATROL_STOP_LINES,
  POLICE_PURSUIT_LINES,
  RIVAL_CHASE_LINES,
  RIVAL_COMBAT_LINES,
  RIVAL_LOW_HP_LINES,
  RIVAL_TURF_WARN_LINES,
} from './micromobility';

function makeCallbacks(state: { hot: number; banked: number; toasts: string[] }): LondonLifeCallbacks {
  return {
    onToast: (t) => state.toasts.push(t),
    onAdjustCash: (dHot, dBanked) => {
      state.hot += dHot;
      state.banked += dBanked;
      return true;
    },
    onHealPlayer: () => {},
    onDamagePlayer: () => {},
    onReduceWantedStars: () => {},
    onBuskerNote: () => {},
    onPigeonScatter: () => {},
    onBarberTrimSfx: () => {},
    onClownHonk: () => {},
    onCrimeNearPedestrians: () => {},
  };
}

test('Pillar 1: Zero giant striped market stall buildings on map and zero Viaduct bridge stalls; High Street tables are human scale & off-road', () => {
  const map = buildLondonMap();
  const giantStallBuildings = map.buildings.filter((b) => b.style === 'market_stall');
  assert.equal(giantStallBuildings.length, 0, 'No giant container-sized market_stall buildings should exist');

  const life = new LondonLifeManager();
  life.reset(map);
  assert.ok(life.junkStalls.length >= 25, `Expected >=25 small High Street tables, got ${life.junkStalls.length}`);
  for (const s of life.junkStalls) {
    assert.ok(s.w <= 75, `Market table ${s.id} too wide (${s.w}px > 75px)`);
    assert.ok(s.y >= 9000, `Market table ${s.id} must not sit by the Viaduct/bridge (y=${s.y})`);
    assert.equal(
      isPointOnStreetRoadway(s.x, s.y, map, 12),
      false,
      `Market table ${s.id} at (${s.x},${s.y}) must sit strictly off-road`
    );
  }
});

test('Pillar 4: Homeless tents & expanded corner fiends stay strictly off-road and away from spawn roundabout', () => {
  const map = buildLondonMap();
  const life = new LondonLifeManager();
  life.reset(map);

  assert.ok(life.homelessTents.length >= 18, `Expected >=18 homeless tent camps, got ${life.homelessTents.length}`);
  for (const t of life.homelessTents) {
    assert.equal(
      isPointOnStreetRoadway(t.x, t.y, map, 22),
      false,
      `Homeless tent ${t.id} at (${t.x},${t.y}) must never touch road asphalt`
    );
    const distRoundabout = Math.hypot(t.x - 12000, t.y - 12000);
    assert.ok(distRoundabout >= 320, `Homeless tent ${t.id} must not sit on spawn roundabout`);
  }

  assert.ok(life.fiends.length >= 50, `Expected >=50 corner fiends (Nittys), got ${life.fiends.length}`);
  for (const f of life.fiends) {
    assert.equal(
      isPointOnStreetRoadway(f.x, f.y, map, 14),
      false,
      `Corner fiend ${f.id} at (${f.x},${f.y}) must stay off-road on pavement`
    );
  }
});

test('Pillar 5: Expanded Rival/B-Block Opp (40+) and Met Police (40+) dialogue pools cover every combat/patrol category', () => {
  const uniqueRival = new Set(ALL_RIVAL_DIALOGUE_LINES);
  const uniquePolice = new Set(ALL_POLICE_DIALOGUE_LINES);

  assert.ok(uniqueRival.size >= 40, `Expected >=40 unique rival opp lines, got ${uniqueRival.size}`);
  assert.ok(uniquePolice.size >= 40, `Expected >=40 unique Met Police lines, got ${uniquePolice.size}`);

  assert.ok(RIVAL_TURF_WARN_LINES.length >= 10);
  assert.ok(RIVAL_COMBAT_LINES.length >= 12);
  assert.ok(RIVAL_CHASE_LINES.length >= 10);
  assert.ok(RIVAL_LOW_HP_LINES.length >= 8);

  assert.ok(POLICE_PATROL_STOP_LINES.length >= 12);
  assert.ok(POLICE_PURSUIT_LINES.length >= 14);
  assert.ok(POLICE_ARREST_LINES.length >= 10);

  assert.ok(RIVAL_TURF_WARN_LINES.includes(pickEnemySpotLine('rival_turf', 0)));
  assert.ok(RIVAL_COMBAT_LINES.includes(pickEnemySpotLine('rival_combat', 3)));
  assert.ok(RIVAL_CHASE_LINES.includes(pickEnemySpotLine('rival_chase', 5)));
  assert.ok(RIVAL_LOW_HP_LINES.includes(pickEnemySpotLine('rival_low_hp', 2)));

  assert.ok(POLICE_PATROL_STOP_LINES.includes(pickEnemySpotLine('police_stop', 1)));
  assert.ok(POLICE_PURSUIT_LINES.includes(pickEnemySpotLine('police_pursuit', 4)));
  assert.ok(POLICE_ARREST_LINES.includes(pickEnemySpotLine('police_arrest', 6)));
});

test('Pillar 6: All 5 new active random street events spawn off-road, register solid Met cars, and support Phone Snatch tackle + reward', () => {
  const map = buildLondonMap();
  const life = new LondonLifeManager();
  life.reset(map);
  const state = { hot: 0, banked: 500, toasts: [] as string[] };
  const cbs = makeCallbacks(state);

  // 1. High Street Phone Snatch -> tackle thief -> return phone to victim
  const evSnatch = life.spawnAmbientEventNear('phone_snatch', 11520, 12056, map);
  assert.equal(evSnatch.kind, 'phone_snatch');
  assert.equal(evSnatch.entities.length, 2);
  const thief = evSnatch.entities[0];
  const victim = evSnatch.entities[1];
  // Sprint/bump into thief to tackle him
  life.update(0.1, 10, thief.x + 8, thief.y, 160, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(thief.ko, true, 'Tackling phone snatcher should knock him down');
  assert.equal(evSnatch.phoneDropped, true, 'Tackling snatcher drops phone');
  assert.equal(evSnatch.phonePickedUp, true, 'Devon recovers the dropped phone automatically on tackle');
  // Walk up to victim -> activeContextAction should allow returning phone
  life.update(0.1, 11, victim.x + 14, victim.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(life.activeContextAction?.kind, 'return_snatched_phone');
  assert.equal(life.triggerContextAction(victim.x + 14, victim.y, 0, 'onfoot', 0, map, [], cbs), true);
  assert.ok(state.banked > 500, 'Returning snatched phone should reward cash/rep');

  // 2. Sur-Ron Wheelie Showoff & Police Scatter -> registers solid Met cruiser
  const evSurron = life.spawnAmbientEventNear('surron_wheelie_scatter', 11680, 12056, map);
  assert.equal(evSurron.kind, 'surron_wheelie_scatter');
  life.update(4.5, 15, evSurron.x + 90, evSurron.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(evSurron.policeSirenActive, true, 'Met patrol car should flick on sirens');
  const solidSurron: Array<{ id: string }> = [];
  life.collectSolidVehicles(evSurron.x, evSurron.y, 600, solidSurron as never);
  assert.ok(
    solidSurron.some((v) => v.id === 'ev_patrol_surron_wheelie_scatter'),
    'Sur-Ron scatter Met patrol car must be physically solid'
  );

  // 3. Pavement Tent Enforcement Argument -> stays off-road
  const evTentArg = life.spawnAmbientEventNear('tent_enforcement_arg', 12450, 12056, map);
  assert.equal(evTentArg.kind, 'tent_enforcement_arg');
  assert.equal(isPointOnStreetRoadway(evTentArg.x, evTentArg.y, map, 14), false);

  // 4. Estate Balcony / Courtyard Row -> updates cleanly
  const evRow = life.spawnAmbientEventNear('estate_balcony_row', 12180, 14450, map);
  assert.equal(evRow.kind, 'estate_balcony_row');
  life.update(0.5, 20, evRow.x + 40, evRow.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);

  // 5. Back-Alley Trainer Box Deal -> registers solid Met cruiser
  const evTrainers = life.spawnAmbientEventNear('back_alley_trainer_deal', 11400, 12230, map);
  assert.equal(evTrainers.kind, 'back_alley_trainer_deal');
  life.update(5.3, 25, evTrainers.x + 60, evTrainers.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(evTrainers.policeSirenActive, true, 'Back-alley trainer deal Met patrol car should pull up');
  const solidTrainers: Array<{ id: string }> = [];
  life.collectSolidVehicles(evTrainers.x, evTrainers.y, 600, solidTrainers as never);
  assert.ok(
    solidTrainers.some((v) => v.id === 'ev_patrol_back_alley_trainer_deal'),
    'Back-alley trainer deal Met patrol car must be physically solid'
  );
});
