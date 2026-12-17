import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLondonMap } from './mapData';
import {
  COMMUNITY_ACTIVE_RADIUS,
  CommunityLandmarksManager,
  computeBashmentBeatPulse,
  isWithinActivationRadius,
} from './communityLandmarks';

test('CommunityLandmarksManager spawns all 6 South London community landmark categories with expected crowd counts', () => {
  const map = buildLondonMap();
  const mgr = new CommunityLandmarksManager();
  mgr.reset(map);

  const byKind = new Map<string, typeof mgr.landmarks>();
  for (const lm of mgr.landmarks) {
    const arr = byKind.get(lm.kind) ?? [];
    arr.push(lm);
    byKind.set(lm.kind, arr);
  }

  // 1. Rastas on the corner (4-5 NPCs + boombox)
  const rastas = byKind.get('rastas_corner') ?? [];
  assert.equal(rastas.length, 1);
  assert.ok(rastas[0].npcs.length >= 4 && rastas[0].npcs.length <= 5);
  assert.ok(typeof rastas[0].speakerX === 'number' && typeof rastas[0].speakerY === 'number');

  // 2. Besa Café Albanians (4-5 NPCs + 2 parked saloons)
  const cafe = byKind.get('albanian_cafe') ?? [];
  assert.equal(cafe.length, 1);
  assert.ok(cafe[0].npcs.length >= 4 && cafe[0].npcs.length <= 5);
  assert.equal(cafe[0].parkedCars.length, 2);

  // 3. Neighbourhood Mosque (8-12 Muslim men)
  const mosque = byKind.get('neighbourhood_mosque') ?? [];
  assert.equal(mosque.length, 1);
  assert.ok(mosque[0].npcs.length >= 8 && mosque[0].npcs.length <= 12);

  // 4. Posh Terrace Church (8-10 white locals in suits)
  const posh = byKind.get('posh_church') ?? [];
  assert.equal(posh.length, 1);
  assert.ok(posh[0].npcs.length >= 8 && posh[0].npcs.length <= 10);

  // 5. Black Church near High Street/Estate (8-12 Black congregants)
  const blackChurch = byKind.get('black_church') ?? [];
  assert.equal(blackChurch.length, 1);
  assert.ok(blackChurch[0].npcs.length >= 8 && blackChurch[0].npcs.length <= 12);

  // 6. Gang Turf Hangouts (3 South London estate spots, 5-6 mandem + parked whip each)
  const gangs = byKind.get('gang_hangout') ?? [];
  assert.ok(gangs.length >= 3);
  for (const g of gangs) {
    assert.ok(g.npcs.length >= 5 && g.npcs.length <= 6);
    assert.ok(g.parkedCars.length >= 1);
    assert.ok(g.turfTag && g.turfTag.length > 0);
  }
});

test('All community landmarks and NPCs sit cleanly clear of roundabouts, buildings, and critical shop doors', () => {
  const map = buildLondonMap();
  const mgr = new CommunityLandmarksManager();
  mgr.reset(map);

  for (const lm of mgr.landmarks) {
    assert.ok(lm.x > 200 && lm.x < map.worldSize - 200, `${lm.id} x in bounds`);
    assert.ok(lm.y > 200 && lm.y < map.worldSize - 200, `${lm.id} y in bounds`);

    // Must not overlap any roundabout outer ring
    for (const rb of map.roundabouts) {
      const distRb = Math.hypot(lm.x - rb.cx, lm.y - rb.cy);
      assert.ok(
        distRb > rb.outerRadius + 40,
        `${lm.id} too close to roundabout (${distRb.toFixed(1)}px <= ${rb.outerRadius + 40}px)`
      );
    }

    // Must not overlap Hospital, Underground, or Supermarket entrances
    assert.ok(
      Math.hypot(lm.x - map.hospital.doorX, lm.y - map.hospital.doorY) > 120,
      `${lm.id} overlaps hospital door`
    );
    assert.ok(
      Math.hypot(lm.x - map.undergroundStation.entranceX, lm.y - map.undergroundStation.entranceY) > 120,
      `${lm.id} overlaps underground entrance`
    );
    assert.ok(
      Math.hypot(lm.x - map.supermarket.entryX, lm.y - map.supermarket.entryY) > 120,
      `${lm.id} overlaps supermarket entrance`
    );

    // Every individual NPC must stand strictly outside solid building interiors
    for (const npc of lm.npcs) {
      for (const b of map.buildings) {
        const inside =
          npc.baseX > b.x + 2 &&
          npc.baseX < b.x + b.w - 2 &&
          npc.baseY > b.y + 2 &&
          npc.baseY < b.y + b.h - 2;
        assert.equal(inside, false, `NPC ${npc.id} inside building ${b.id}`);
      }
    }
  }
});

test('Strict 1,300px distance activation gates animation, dialogue, and spatial bashment audio', () => {
  const map = buildLondonMap();
  const mgr = new CommunityLandmarksManager();
  mgr.reset(map);

  assert.equal(isWithinActivationRadius(0, 0, COMMUNITY_ACTIVE_RADIUS, 0), true);
  assert.equal(isWithinActivationRadius(0, 0, COMMUNITY_ACTIVE_RADIUS + 1, 0), false);

  // Far away in corner of map: ZERO landmarks should activate or advance timers
  const farRes = mgr.update(0.5, 1.0, 200, 200, false);
  assert.equal(farRes.nearestBashmentDist, Infinity);
  for (const lm of mgr.landmarks) {
    assert.equal(lm.active, false, `${lm.id} should stay inactive beyond 1300px`);
    assert.equal(lm.activeTime, 0, `${lm.id} activeTime should stay 0 when inactive`);
  }

  // Stand right next to Rastas Corner: should activate, animate skanking, and report speaker distance
  const rastaLm = mgr.landmarks.find((l) => l.kind === 'rastas_corner')!;
  const nearRes = mgr.update(0.5, 2.0, rastaLm.x + 120, rastaLm.y, false);
  assert.equal(rastaLm.active, true);
  assert.ok(rastaLm.activeTime > 0);
  assert.ok(nearRes.nearestBashmentDist < 200);

  // Farther estate hangouts (Ashfield/B-Block) must remain strictly inactive while Devon is on High Street
  const ashfield = mgr.landmarks.find((l) => l.id === 'gang_turf_ashfield')!;
  assert.equal(ashfield.active, false);
  assert.equal(ashfield.activeTime, 0);

  // Stepping past dialogue cooldown triggers authentic speech bubble
  mgr.update(2.0, 4.0, rastaLm.x + 80, rastaLm.y, false);
  const speakingCount = rastaLm.npcs.filter((n) => n.speechText !== null).length;
  assert.equal(speakingCount, 1);
});

test('computeBashmentBeatPulse produces valid rhythmic 104 BPM dem-bow kick/snare/skank cadence', () => {
  const stepDur = 60 / 104 / 4;
  const kickPulse = computeBashmentBeatPulse(0.01);
  assert.equal(kickPulse.isKick, true);
  assert.ok(kickPulse.bassPulse > 0.5);

  const snarePulse = computeBashmentBeatPulse(stepDur * 3 + 0.01);
  assert.equal(snarePulse.isSnare, true);

  const safeNaN = computeBashmentBeatPulse(Number.NaN);
  assert.ok(Number.isFinite(safeNaN.skankBob));
  assert.ok(safeNaN.bassPulse >= 0 && safeNaN.bassPulse <= 1);
});
