import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildLondonMap } from './mapData';
import { LondonLifeManager } from './londonLife';
import {
  computeAlleySearchWaypoint,
  computeMultiRayTrafficAvoidance,
  NpcCrimeAndCrashManager,
  rollCrashIncidentOutcome,
  rollNpcArrestBehavior,
  rollPedestrianHitReaction,
  rollRoadRageWeapon,
  rollUcArgumentEscalation,
} from './npcCrimeSystem';
import { getViaductPierRects } from './physics';
import { getWantedEvasionDuration, stepWantedEvasion } from './releasePolish';
import { isPointOnStreetRoadway } from './streetLife';
import { spawnInitialTraffic } from './traffic';
import { FootEnemy, Pedestrian } from './types';

describe('AI Driving, Mopeds, Overtaking & Pedestrian Knockdown Reactions', () => {
  const map = buildLondonMap();
  const piers = getViaductPierRects(map.viaduct, map.worldSize);

  it('spawns AI mopeds alongside cars/buses and triggers overtaking around stopped vehicles via 5 forward rays', () => {
    const traffic = spawnInitialTraffic(map, 36);
    const mopeds = traffic.filter((v) => v.kind === 'moped');
    assert.ok(mopeds.length >= 4, `Expected >=4 AI mopeds in street traffic, got ${mopeds.length}`);
    assert.ok(
      mopeds.some((m) => m.isRecklessMoped),
      'Expected at least one reckless speeding AI moped'
    );

    // Stopped car blocking straight ahead on High Street -> 5-ray avoidance initiates smooth overtake
    const res = computeMultiRayTrafficAvoidance({
      x: 11400,
      y: 12098,
      angle: 0,
      speed: 190,
      radius: 17,
      isMoped: false,
      obstacles: [{ x: 11495, y: 12098, radius: 20, speed: 0, stopped: true }],
      map,
      viaductPiers: piers,
      nearRedLightDist: null,
    });
    assert.equal(res.rayClearance.length, 5);
    assert.equal(res.shouldOvertake, true, 'Car should overtake stopped vehicle instead of gridlocking');
    assert.ok(res.overtakeDir === 1 || res.overtakeDir === -1);

    // Approaching a red traffic light reduces speed smoothly
    const redRes = computeMultiRayTrafficAvoidance({
      x: 11400,
      y: 12098,
      angle: 0,
      speed: 180,
      radius: 17,
      isMoped: false,
      obstacles: [],
      map,
      viaductPiers: piers,
      nearRedLightDist: 52,
    });
    assert.ok(redRes.speedFactor < 0.25, `Expected smooth braking at red light, got ${redRes.speedFactor}`);
  });

  it('handles pedestrian hit 50/50 split: hit-and-run triggers police alert; stop-and-check exits driver shocked', () => {
    assert.equal(rollPedestrianHitReaction(0.25), 'hit_and_run');
    assert.equal(rollPedestrianHitReaction(0.75), 'stop_and_check');

    const mgr = new NpcCrimeAndCrashManager();
    const traffic = spawnInitialTraffic(map, 6);
    const ped: Pedestrian = {
      id: 1,
      x: traffic[0].x + 25,
      y: traffic[0].y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 10,
      walkCycle: 0,
      walkSpeed: 60,
      jacketColor: '#334155',
      pantsColor: '#111827',
      skinTone: '#8d5524',
      hasHat: false,
      hasBag: false,
      behavior: 'walking',
      behaviorTimer: 0,
      phonePersonality: 0.5,
      focusX: 0,
      focusY: 0,
      wanderAngle: 0,
      wanderTimer: 2,
      koTimer: 0,
      hitFlashTimer: 0,
    };

    const hitRun = mgr.handleAiVehicleHitPedestrian(traffic[0], ped, 10, map, undefined, 0.2);
    assert.equal(hitRun, 'hit_and_run');
    assert.ok((traffic[0].hitAndRunTimer ?? 0) > 0, 'Hit-and-run driver should flee');
    assert.equal(mgr.hitAndRunChases.length, 1, 'Met Police patrol car should launch active hit-and-run chase');

    const stopCheck = mgr.handleAiVehicleHitPedestrian(traffic[1], ped, 10, map, undefined, 0.8);
    assert.equal(stopCheck, 'stop_and_check');
    assert.ok((traffic[1].checkingPedTimer ?? 0) > 0, 'Stop-and-check driver should stop vehicle');
    assert.equal(mgr.pedHitIncidents.length, 1, 'Driver should step out shocked to check on fallen ped');
  });
});

describe('AI Vehicle Crash Reactions (60% Exchange Details / 40% Road-Rage Fight + 25% Melee Weapons)', () => {
  const map = buildLondonMap();

  it('rolls 60/40 crash outcomes with 6-8s exchange duration and 25% melee weapons', () => {
    const ex = rollCrashIncidentOutcome(0.45, 0.5);
    assert.equal(ex.kind, 'exchange_details');
    assert.ok(ex.exchangeDuration >= 6 && ex.exchangeDuration <= 8);

    const rage = rollCrashIncidentOutcome(0.75, 0.5);
    assert.equal(rage.kind, 'road_rage_fight');

    assert.equal(rollRoadRageWeapon(0.5), null);
    assert.equal(rollRoadRageWeapon(0.1, 0.0), 'bat');
    assert.equal(rollRoadRageWeapon(0.1, 0.3), 'wrench');
    assert.equal(rollRoadRageWeapon(0.1, 0.6), 'crowbar');
    assert.equal(rollRoadRageWeapon(0.1, 0.9), 'knife');
  });

  it('completes full Exchange Details sequence (argue -> 6-8s photo/notes -> re-enter & unlock vehicles)', () => {
    const mgr = new NpcCrimeAndCrashManager();
    const traffic = spawnInitialTraffic(map, 6);
    const va = traffic[0];
    const vb = traffic[1];
    vb.x = va.x + 32;
    vb.y = va.y;

    const inc = mgr.triggerVehicleCrash(va, vb, 110, 5, 0.2)!;
    assert.ok(inc);
    assert.equal(inc.outcome, 'exchange_details');
    assert.ok((va.incidentLockTimer ?? 0) > 0 && (vb.incidentLockTimer ?? 0) > 0);

    let sawExchanging = false;
    for (let t = 0; t < 350; t++) {
      mgr.update(0.05, 5 + t * 0.05, traffic, [], map);
      if (inc.stage === 'exchanging') sawExchanging = true;
    }
    assert.equal(sawExchanging, true, 'Drivers must enter phone-photo/note-taking exchange stage');
    assert.equal(mgr.crashIncidents.length, 0, 'Drivers should return to vehicles and resolve incident');
    assert.equal(va.incidentLockTimer, 0, 'Vehicle A unlocked to drive away');
    assert.equal(vb.incidentLockTimer, 0, 'Vehicle B unlocked to drive away');
  });

  it('dispatches Met Police to break up Road-Rage Fights and arrest brawlers', () => {
    const mgr = new NpcCrimeAndCrashManager();
    const traffic = spawnInitialTraffic(map, 6);
    const va = traffic[0];
    const vb = traffic[1];
    vb.x = va.x + 30;
    vb.y = va.y;

    const inc = mgr.triggerVehicleCrash(va, vb, 120, 8, 0.85, 0.1)!;
    assert.equal(inc.outcome, 'road_rage_fight');
    assert.ok(inc.drivers[0].weapon !== null, 'Forced weapon roll should arm road-rage driver');

    for (let t = 0; t < 120; t++) {
      mgr.update(0.05, 8 + t * 0.05, traffic, [], map);
    }
    assert.ok(inc.policeReported, 'Road-rage crash brawl should dispatch Met Police');
    assert.ok(mgr.arrestResponses.length >= 1, 'Police cruiser should respond to road-rage fight');
  });
});

describe('Police Arrests for ALL NPCs/Enemies & 50-90s Search Phases', () => {
  const map = buildLondonMap();

  it('scales police search duration cleanly across 50-90s by wanted level and resets on re-sighting', () => {
    assert.equal(getWantedEvasionDuration(1), 50);
    assert.equal(getWantedEvasionDuration(2), 60);
    assert.equal(getWantedEvasionDuration(3), 70);
    assert.equal(getWantedEvasionDuration(4), 80);
    assert.equal(getWantedEvasionDuration(5), 90);

    const mid = stepWantedEvasion(4, false, 0, 45);
    assert.equal(mid.evading, true);
    assert.equal(mid.cleared, false);
    assert.equal(mid.remaining, 35);

    const reset = stepWantedEvasion(4, true, mid.timer, 0.1);
    assert.equal(reset.timer, 0);
    assert.equal(reset.evading, false);

    const done = stepWantedEvasion(5, false, 89.5, 0.6);
    assert.equal(done.cleared, true);

    const wp = computeAlleySearchWaypoint(12098, 12098, 3, 2, map);
    assert.ok(Math.hypot(wp.x - 12098, wp.y - 12098) >= 100, 'Search waypoint sweeps surrounding roads/alleys');
  });

  it('arrests compliant NPCs (hands up -> cuffed -> escorted -> cruiser) and takes down resisting gang rivals', () => {
    assert.equal(rollNpcArrestBehavior(false, false, 0.8), 'comply');
    assert.equal(rollNpcArrestBehavior(true, true, 0.2), 'resist');

    const mgr = new NpcCrimeAndCrashManager();
    const rival: FootEnemy = {
      id: 77,
      kind: 'rival',
      weapon: 'tactical',
      x: 12100,
      y: 12100,
      vx: 0,
      vy: 0,
      angle: 0,
      hp: 160,
      maxHp: 160,
      radius: 12,
      homeX: 12100,
      homeY: 12100,
      aggro: true,
      walkCycle: 0,
      outfitColor: '#111827',
      accentColor: '#ef4444',
      attackType: 'none',
      attackTimer: 0,
      attackWindup: 0,
      attackCooldown: 0,
      knockdownTimer: 0,
      hitFlashTimer: 0,
      taserAimTimer: 0,
      taserCooldown: 0,
      taserTargetX: 0,
      taserTargetY: 0,
      koTimer: 0,
      droppedCash: false,
    };

    const resp = mgr.reportCrime(
      {
        kind: 'rival_shooting',
        x: rival.x,
        y: rival.y,
        hasWeapon: true,
        isGangRival: true,
        linkedEnemyId: rival.id,
      },
      map,
      [rival],
      undefined,
      0.1 // force resist -> police takedown + cuff + cruiser!
    )!;
    assert.ok(resp);
    assert.equal(resp.suspects[0].behavior, 'resist');

    let sawPursuit = false;
    let sawCuffed = false;
    let sawEscorting = false;
    for (let t = 0; t < 400; t++) {
      mgr.update(0.05, t * 0.05, [], [rival], map);
      if (resp.stage === 'pursuing_resister') sawPursuit = true;
      if (resp.stage === 'cuffing') sawCuffed = true;
      if (resp.stage === 'escorting') sawEscorting = true;
    }
    assert.equal(sawPursuit, true, 'Officers should chase & take down resisting gang rival');
    assert.equal(sawCuffed, true, 'Subdued rival should be handcuffed');
    assert.equal(sawEscorting, true, 'Handcuffed rival should be escorted into cruiser');
    assert.ok(mgr.totalArrestsCompleted >= 1, 'Arrest should complete and load suspect into cruiser');
  });
});

describe('New Ambient Street Events (Locked Out & Universal Credit Fight) + Expanded Homeless & Nitties', () => {
  const map = buildLondonMap();

  it('spawns locked_out_flat (bag toss) and uc_money_argument (50% escalation -> police alert)', () => {
    assert.equal(rollUcArgumentEscalation(0.2), true);
    assert.equal(rollUcArgumentEscalation(0.8), false);

    const life = new LondonLifeManager();
    life.reset(map);

    const lockedEv = life.spawnAmbientEventNear('locked_out_flat', 12000, 14400, map);
    assert.equal(lockedEv.kind, 'locked_out_flat');
    assert.equal(lockedEv.bagTossed, false);

    let crimeAlerted = false;
    const noopCallbacks = {
      onToast: () => {},
      onAdjustCash: () => true,
      onHealPlayer: () => {},
      onDamagePlayer: () => {},
      onReduceWantedStars: () => {},
      onBuskerNote: () => {},
      onPigeonScatter: () => {},
      onBarberTrimSfx: () => {},
      onCrimeNearPedestrians: () => {},
      onNpcCrimeAlert: () => {
        crimeAlerted = true;
      },
    };

    for (let i = 0; i < 65; i++) {
      life.update(0.05, i * 0.05, 12000, 14400, 0, 0, 'onfoot', 0, 0, map, [], noopCallbacks, false);
    }
    assert.equal(lockedEv.bagTossed, true, 'Locked-out partner should throw bag onto the pavement');

    const ucEv = life.spawnAmbientEventNear('uc_money_argument', 12000, 12100, map);
    ucEv.escalatedToFight = true;
    for (let i = 0; i < 80; i++) {
      life.update(0.05, i * 0.05, 12000, 12100, 0, 0, 'onfoot', 0, 0, map, [], noopCallbacks, false);
    }
    assert.equal(crimeAlerted, true, 'Escalated Universal Credit fight should dispatch Met Police');
  });

  it('spawns 26+ strict-pavement homeless sleepers and 34+ nitties that scatter when sirens approach', () => {
    const life = new LondonLifeManager();
    life.reset(map);

    assert.ok(life.sleepers.length >= 26, `Expected >=26 rough sleepers, got ${life.sleepers.length}`);
    assert.ok(life.fiends.length >= 34, `Expected >=34 nitties/fiends, got ${life.fiends.length}`);

    // Every single rough sleeper must remain strictly off active road asphalt!
    for (const s of life.sleepers) {
      assert.equal(
        isPointOnStreetRoadway(s.x, s.y, map, 12),
        false,
        `Rough sleeper #${s.id} at (${s.x}, ${s.y}) must NOT spawn on active road asphalt`
      );
    }

    // Nitties scatter immediately when a police siren position gets close!
    const testFiend = life.fiends[0];
    const startX = testFiend.x;
    const noopCallbacks = {
      onToast: () => {},
      onAdjustCash: () => true,
      onHealPlayer: () => {},
      onDamagePlayer: () => {},
      onReduceWantedStars: () => {},
      onBuskerNote: () => {},
      onPigeonScatter: () => {},
      onBarberTrimSfx: () => {},
      onCrimeNearPedestrians: () => {},
    };
    life.update(
      0.2,
      1.0,
      testFiend.x + 700,
      testFiend.y + 700,
      0,
      0,
      'onfoot',
      0,
      0,
      map,
      [],
      noopCallbacks,
      false,
      undefined,
      [{ x: testFiend.x + 80, y: testFiend.y }]
    );
    assert.equal(testFiend.state, 'fleeing_sirens', 'Nitty should scatter immediately when police siren is close');
    assert.notEqual(testFiend.x, startX, 'Scattering nitty should bolt toward side alley');
  });
});
