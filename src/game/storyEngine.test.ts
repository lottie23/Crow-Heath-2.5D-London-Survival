import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLondonMap } from './mapData';
import {
  DREZ_COUPE_SPEC,
  DREZ_COUPE_VEHICLE_ID,
  STORY_MISSIONS,
  StoryCharacterId,
  StoryEngine,
  StoryEngineCallbacks,
  StorySaveState,
  findRoadGraphPath,
  getBlackthornMugaCenter,
  getIronworksChopShopPoint,
  getMissionStartPoint,
} from './storyEngine';
import { isPointClearOfBuildings } from './streetLife';
import { MacheteId, VEHICLE_LIST, VEHICLES } from './types';

function createMockStoryHarness() {
  let bankedCash = 500;
  let wantedStars = 0;
  let equippedMachete: MacheteId | null = null;
  let drezUnlocked = false;
  let lastSaved: StorySaveState | null = null;
  const spokenLines: Array<{ character: StoryCharacterId; text: string }> = [];
  const gpsCalls: Array<{ x: number; y: number; label: string }> = [];
  const toasts: string[] = [];
  let nextEnemyId = 1;
  const spawnedEnemies: Array<{
    id: number;
    tag: string;
    x: number;
    y: number;
    alive: boolean;
    hp: number;
    maxHp: number;
    isBoss?: boolean;
  }> = [];
  let surronSpawns = 0;
  let doorBreaches = 0;
  let enteredDrezHideout = 0;

  const callbacks: StoryEngineCallbacks = {
    onGrantBankedCash: (amount) => {
      bankedCash += amount;
    },
    onEquipFreeMacheteIfUnarmed: (id) => {
      if (!equippedMachete) equippedMachete = id;
    },
    onSetWantedStars: (stars) => {
      wantedStars = Math.max(wantedStars, stars);
    },
    onClearHeatAndPolice: () => {
      wantedStars = 0;
    },
    onSpawnMissionEnemy: (spec) => {
      const id = nextEnemyId++;
      spawnedEnemies.push({
        id,
        tag: spec.tag,
        x: spec.x,
        y: spec.y,
        alive: true,
        hp: spec.hp,
        maxHp: spec.hp,
        isBoss: spec.isBoss,
      });
      return id;
    },
    onClearMissionEnemies: () => {
      spawnedEnemies.length = 0;
    },
    onCountAliveMissionEnemies: (tagPrefix) =>
      spawnedEnemies.filter((e) => e.alive && (!tagPrefix || e.tag.startsWith(tagPrefix))).length,
    onFindNearestAliveMissionEnemy: (tagPrefix) => {
      const found = spawnedEnemies.find((e) => e.alive && (!tagPrefix || e.tag.startsWith(tagPrefix)));
      return found ? { x: found.x, y: found.y } : null;
    },
    onGetBossHpPct: () => {
      const boss = spawnedEnemies.find((e) => e.alive && e.isBoss);
      return boss ? Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp))) : null;
    },
    onSpawnMissionRivalCar: () => {},
    onSpawnMissionSurron: () => {
      surronSpawns++;
    },
    onPutDevonInCar: () => {},
    onSetGpsTo: (x, y, label) => {
      gpsCalls.push({ x, y, label });
    },
    onToast: (text) => {
      toasts.push(text);
    },
    onPlayImpact: () => {},
    onPlayCash: () => {},
    onSpawnParticles: () => {},
    onPersistStoryState: (state) => {
      lastSaved = { ...state };
    },
    onUnlockDrezCoupe: () => {
      drezUnlocked = true;
    },
    onSpeakCharacterLine: (character, text) => {
      spokenLines.push({ character, text });
    },
    onPlayDoorBreach: () => {
      doorBreaches++;
    },
    onEnterDrezHideout: () => {
      enteredDrezHideout++;
    },
  };

  return {
    callbacks,
    getBankedCash: () => bankedCash,
    getWantedStars: () => wantedStars,
    setWantedStars: (s: number) => {
      wantedStars = s;
    },
    getEquippedMachete: () => equippedMachete,
    isDrezUnlocked: () => drezUnlocked,
    getLastSaved: () => lastSaved,
    spokenLines,
    gpsCalls,
    toasts,
    spawnedEnemies,
    getSurronSpawns: () => surronSpawns,
    getDoorBreaches: () => doorBreaches,
    getEnteredDrezHideout: () => enteredDrezHideout,
    killByTag: (prefix: string) => {
      for (const e of spawnedEnemies) {
        if (e.tag.startsWith(prefix)) {
          e.alive = false;
          e.hp = 0;
        }
      }
    },
  };
}

test('STORY_MISSIONS defines all 10 missions across 4 chapters with valid start points and preserves 15-car WHIPZ list', () => {
  const map = buildLondonMap();
  assert.equal(STORY_MISSIONS.length, 10);
  assert.equal(VEHICLE_LIST.length, 15, 'Base WHIPZ dealership list must contain all 15 cars');
  assert.ok(DREZ_COUPE_VEHICLE_ID in VEHICLES, 'Drez reward coupe must be registered in VEHICLES');
  assert.equal(VEHICLES[DREZ_COUPE_VEHICLE_ID].price, 0);
  assert.equal(DREZ_COUPE_SPEC.name, "Drez's Matte-Black Tuned Coupe");

  const expectedChapters = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4];
  const expectedRewards = [600, 900, 1500, 1800, 2200, 2500, 3000, 3500, 4500, 5000];
  let totalReward = 0;

  for (let i = 0; i < STORY_MISSIONS.length; i++) {
    const m = STORY_MISSIONS[i];
    assert.equal(m.index, i);
    assert.equal(m.chapter, expectedChapters[i]);
    assert.equal(m.rewardCash, expectedRewards[i]);
    totalReward += m.rewardCash;

    const pt = getMissionStartPoint(i, map);
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
    assert.ok(pt.x > 300 && pt.x < map.worldSize - 300);
    assert.ok(pt.y > 300 && pt.y < map.worldSize - 300);
  }
  assert.ok(totalReward >= 25000, 'Story campaign rewards should cover Mum’s £25,000 surgery');
});

test('Opening cutscene plays all 4 dialogue lines with UK voice callbacks and unlocks Mission 1 SMS & gold marker', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  const h = createMockStoryHarness();

  story.triggerOpeningCutscene(map, h.callbacks);
  assert.ok(story.isCutsceneActive());
  assert.equal(story.activeCutscene?.title, 'THE £25,000 DEADLINE');
  assert.equal(story.activeCutscene?.lines.length, 4);
  assert.equal(h.spokenLines.length, 1);
  assert.equal(h.spokenLines[0].character, 'MARCIA');

  // Advance through lines 2, 3, 4, then complete
  story.advanceCutscene(map, h.callbacks);
  assert.equal(h.spokenLines[1].character, 'MARCIA');
  story.advanceCutscene(map, h.callbacks);
  assert.equal(h.spokenLines[2].character, 'DEVON');
  story.advanceCutscene(map, h.callbacks);
  assert.equal(h.spokenLines[3].character, 'KIERAN');
  story.advanceCutscene(map, h.callbacks);

  assert.equal(story.isCutsceneActive(), false);
  assert.equal(story.save.introSeen, true);
  assert.equal(story.unreadStorySms, true);
  assert.equal(h.getLastSaved()?.introSeen, true);
  assert.ok(h.gpsCalls.length >= 1, 'GPS should be pinned to Mission 1 start');

  const sms = story.getUnlockedSmsMessages();
  assert.equal(sms.length, 1);
  assert.equal(sms[0].sender, 'KIERAN');
  assert.equal(sms[0].isCurrent, true);
});

test('Mission 1 end-to-end: gold ring -> briefing -> free machete -> defeat runners -> shake 1★ -> Crop House -> £600', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 0, introSeen: true });
  const h = createMockStoryHarness();

  const startPt = getMissionStartPoint(0, map);
  story.update(
    0.05,
    map,
    {
      x: startPt.x,
      y: startPt.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: null,
    },
    0,
    false,
    false,
    h.callbacks
  );

  // Briefing cutscene triggered upon entering gold ring
  assert.ok(story.isCutsceneActive());
  assert.equal(story.activeCutscene?.missionIndex, 0);

  // Skip briefing -> live Mission 1 begins
  story.skipCutscene(map, h.callbacks);
  assert.equal(story.activeMissionIndex, 0);
  assert.equal(h.getEquippedMachete(), 'rusty', 'Mission 1 should give Devon a free Rusty Machete if unarmed');
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m1_runner'), 2);

  // Defeat both B-Block runners -> triggers 1★ chase
  h.killByTag('m1_runner');
  story.update(
    0.1,
    map,
    {
      x: startPt.x,
      y: startPt.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    h.getWantedStars(),
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 1);
  assert.equal(h.getWantedStars(), 1);

  // Shake the 1★ chase -> advance to Southgate Crop House delivery
  h.setWantedStars(0);
  story.update(
    0.1,
    map,
    {
      x: startPt.x,
      y: startPt.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 2);

  // Arrive at Southgate Crop House -> Mission 1 complete!
  story.update(
    0.1,
    map,
    {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY + 45,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );

  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.save.currentMissionIndex, 1);
  assert.equal(h.getBankedCash(), 500 + 600);
  assert.equal(story.unreadStorySms, true);
  assert.equal(story.getUnlockedSmsMessages().length, 2);
});

test('Mission failure preserves free-roam cash and cleanly supports Retry Job & Free Roam', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 2, introSeen: true });
  const h = createMockStoryHarness();

  const initialCash = h.getBankedCash();
  story.beginMissionGameplay(2, map, h.callbacks);
  assert.equal(story.activeMissionIndex, 2);

  story.failActiveMission('DEVON WAS NICKED BY MET POLICE', h.callbacks);
  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.missionFailed?.missionIndex, 2);
  assert.equal(h.getBankedCash(), initialCash, 'Failing a story job must never wipe banked cash');

  // Retry cleanly restarts Mission 3 (index 2)
  story.retryFailedMission(map, h.callbacks);
  assert.equal(story.missionFailed, null);
  assert.equal(story.activeMissionIndex, 2);

  // Fail again and exit to Free Roam
  story.failActiveMission('TIME RAN OUT', h.callbacks);
  story.dismissFailedToFreeRoam(map, h.callbacks);
  assert.equal(story.missionFailed, null);
  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.save.currentMissionIndex, 2);
});

test('Mission 10 Blackthorn Burial 4-stage finale (6 enforcers -> Drez flees & begs -> breach -> indoor duel -> drive home to Mum & doctors)', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 9, introSeen: true });
  const h = createMockStoryHarness();

  story.beginMissionGameplay(9, map, h.callbacks);
  assert.equal(story.activeMissionIndex, 9);
  assert.equal(story.stage, 0);

  // Stage 1: Arrive at Blackthorn MUGA Cage -> spawns Drez Boss + 6 elite enforcers (4 blade + 2 shotgun)
  const muga = getBlackthornMugaCenter(map);
  story.update(
    0.1,
    map,
    {
      x: muga.x,
      y: muga.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'tactical',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 1);
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m10_drez_boss'), 1);
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m10_enforcer'), 6);

  const hudDuringMinions = story.getHudSnapshot(map, h.callbacks.onGetBossHpPct());
  assert.equal(hudDuringMinions.activeMission?.bossName, 'DREZ — B-BLOCK KINGPIN');
  assert.equal(hudDuringMinions.activeMission?.bossHpPct, 1);

  // Stage 2: Eliminate all 6 minions -> Drez panics & bolts inside his Blackthorn stash house
  h.killByTag('m10_enforcer');
  story.update(
    0.1,
    map,
    {
      x: muga.x,
      y: muga.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'tactical',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 2);

  // Walk up to Drez's stash house door -> muffled begging dialogue + KICK DOOR OPEN prompt appears
  const door = map.drezHideoutDoor ?? { doorX: muga.x - 52, doorY: muga.y + 42 };
  story.update(
    0.1,
    map,
    {
      x: door.doorX,
      y: door.doorY + 30,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'tactical',
    },
    0,
    false,
    false,
    h.callbacks
  );
  const hudAtDoor = story.getHudSnapshot(map, null);
  assert.equal(hudAtDoor.drezDoorPrompt?.active, true);
  assert.ok(hudAtDoor.drezDoorPrompt?.dialogue.includes('Devon'));

  // Kick Door Open -> plays breach SFX & enters Stage 3 indoor boss fight
  assert.equal(story.kickOpenDrezDoor(map, h.callbacks), true);
  assert.equal(story.stage, 3);
  assert.equal(h.getDoorBreaches(), 1);
  assert.equal(h.getEnteredDrezHideout(), 1);

  // Stage 3 complete: Drop Drez indoors -> advances to Stage 4 (Drive Home to Safe House)
  story.onDrezHideoutDefeated(map, h.callbacks);
  assert.equal(story.stage, 4);

  // Stage 4: Arrive at Devon's Safe House with heat cleared -> triggers Going Home Ending Cutscene with Mum & Doctors
  story.update(
    0.1,
    map,
    {
      x: map.safeHouse.doorX,
      y: map.safeHouse.doorY,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'tactical',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.ok(story.isCutsceneActive());
  assert.equal(story.activeCutscene?.id, 'finale_hospital_ending');
  assert.ok(story.activeCutscene?.lines.some((l) => l.speaker === 'DOCTOR'));
  assert.ok(story.activeCutscene?.lines.some((l) => l.speaker === 'MARCIA'));
  assert.equal(h.getBankedCash(), 500 + 5000);

  // Finish Going Home Cutscene -> unlocks permanent rewards & Victory Modal
  story.skipCutscene(map, h.callbacks);
  assert.equal(story.save.storyCompleted, true);
  assert.equal(story.save.turfBonusActive, true);
  assert.equal(story.save.drezCoupeUnlocked, true);
  assert.equal(story.getPayoutMultiplier(), 1.25);
  assert.equal(h.isDrezUnlocked(), true);
  assert.equal(story.storyVictory?.visible, true);
  assert.equal(story.storyVictory?.turfBonusPct, 25);
  assert.equal(story.storyVictory?.unlockedCarName, DREZ_COUPE_SPEC.name);

  story.dismissVictoryScreen();
  assert.equal(story.storyVictory, null);
});

test('Mission 2 spawns each corner collectors upon arrival (<=850px), live-tracks targets, and clears cleanly', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 1, introSeen: true });
  const h = createMockStoryHarness();

  story.beginMissionGameplay(1, map, h.callbacks);
  assert.equal(story.activeMissionIndex, 1);
  // Collectors must NOT spawn prematurely thousands of pixels away at Southgate Crop House
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m2_c0'), 0);

  for (let c = 0; c < 3; c++) {
    const corner = story.subTargets[c];
    assert.equal(corner.spawned, false, `Corner ${c + 1} should wait for Devon to arrive`);

    // Arrive within 850px of corner -> spawns 2 collectors
    story.update(
      0.1,
      map,
      {
        x: corner.x + 120,
        y: corner.y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 0,
        radius: 14,
        mode: 'onfoot',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
    assert.equal(corner.spawned, true);
    assert.equal(h.callbacks.onCountAliveMissionEnemies(`m2_c${c}`), 2);

    // Tick once more to verify live target count & gold marker tracking
    story.update(
      0.1,
      map,
      {
        x: corner.x,
        y: corner.y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 0,
        radius: 14,
        mode: 'onfoot',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
    assert.match(story.objectiveText, new RegExp(`CORNER ${c + 1}/3`));
    assert.match(story.objectiveText, /\(0\/2\)/);

    // Defeat both collectors -> corner clears cleanly
    h.killByTag(`m2_c${c}`);
    story.update(
      0.1,
      map,
      {
        x: corner.x,
        y: corner.y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 0,
        radius: 14,
        mode: 'onfoot',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
  }

  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.save.currentMissionIndex, 2);
  assert.equal(h.getBankedCash(), 500 + 900);
});

test('Missions 3 & 4 have fair timers, drop time bonuses, and walk-up getaway coupe steal', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 2, introSeen: true });
  const h = createMockStoryHarness();

  // Mission 3: 160s start + 10s per drop
  story.beginMissionGameplay(2, map, h.callbacks);
  assert.equal(story.timerSeconds, 160);
  for (let i = 0; i < 5; i++) {
    const d = story.subTargets[i];
    story.update(
      0.1,
      map,
      {
        x: d.x + 80,
        y: d.y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 200,
        radius: 18,
        mode: 'driving',
        underArch: false,
        equippedMachete: null,
      },
      0,
      false,
      false,
      h.callbacks
    );
  }
  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.save.currentMissionIndex, 3);

  // Mission 4: 115s fair race timer + 4 raiders + walk-up getaway coupe steal + Chop Shop drop
  story.beginMissionGameplay(3, map, h.callbacks);
  assert.equal(story.timerSeconds, 115);

  // Reach Crop House
  story.update(
    0.1,
    map,
    {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY + 50,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 18,
      mode: 'driving',
      underArch: false,
      equippedMachete: null,
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 1);
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m4_raider'), 4);

  // Defeat 4 raiders
  h.killByTag('m4_raider');
  story.update(
    0.1,
    map,
    {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY + 50,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 2);

  // Walk up to getaway coupe on foot -> auto-enters cleanly!
  const coupe = story.targetVehicle!;
  story.update(
    0.1,
    map,
    {
      x: coupe.x + 20,
      y: coupe.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 3);

  // Drive to Ironworks Chop Shop -> complete!
  const chop = getIronworksChopShopPoint(map);
  story.update(
    0.1,
    map,
    {
      x: chop.x,
      y: chop.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 120,
      radius: 20,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.save.currentMissionIndex, 4);
});

test('Missions 5 & 6: Blackthorn arrival lookout + safe pry + Sur-Ron escape, and Trident arch cover + Spray', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 4, introSeen: true });
  const h = createMockStoryHarness();

  // Mission 5: lookout does not spawn until Devon approaches safe
  story.beginMissionGameplay(4, map, h.callbacks);
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m5_lookout'), 0);
  const safe = story.safePos!;
  story.update(
    0.1,
    map,
    {
      x: safe.x + 150,
      y: safe.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m5_lookout'), 1);
  h.killByTag('m5_lookout');
  story.update(
    0.1,
    map,
    {
      x: safe.x,
      y: safe.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 1);

  // Pry safe for 3.2s on foot -> spawns Sur-Ron & enters escape stage
  for (let i = 0; i < 32; i++) {
    story.update(
      0.1,
      map,
      {
        x: safe.x + 30,
        y: safe.y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 0,
        radius: 14,
        mode: 'onfoot',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
  }
  assert.equal(story.stage, 2);
  assert.equal(h.getSurronSpawns(), 1);

  // Escape outside Blackthorn -> Mission 5 complete
  story.update(
    0.1,
    map,
    {
      x: map.bladeShop.doorX,
      y: map.bladeShop.doorY,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 250,
      radius: 20,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.save.currentMissionIndex, 5);

  // Mission 6: 35s survive -> hold arch marker -> spray lock-up
  story.beginMissionGameplay(5, map, h.callbacks);
  assert.equal(story.surviveTimer, 35);
  story.update(
    36,
    map,
    {
      x: 6040,
      y: 17050,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 220,
      radius: 20,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    3,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 1);
  const archMarker = story.activeMarkers[0];
  story.update(
    2.2,
    map,
    {
      x: archMarker.x,
      y: archMarker.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 20,
      mode: 'driving',
      underArch: false, // Even without underArch flag, being inside arch gold ring counts!
      equippedMachete: 'rusty',
    },
    3,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 2);

  // Reach nearest spray garage -> Mission 6 complete!
  const sg = map.sprayGarages[0];
  story.update(
    0.1,
    map,
    {
      x: sg.entryX,
      y: sg.entryY,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 80,
      radius: 20,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    3,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.save.currentMissionIndex, 6);
});

test('Missions 7, 8 & 9 spawn target vehicles nearby (<1800px), support punchy ramming, and complete cleanly', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  const h = createMockStoryHarness();

  // Mission 7: Met Carrier Van spawns near Devon's Safe House
  story.hydrate({ currentMissionIndex: 6, introSeen: true });
  story.beginMissionGameplay(6, map, h.callbacks);
  const m7Start = getMissionStartPoint(6, map);
  const van7 = story.targetVehicle!;
  assert.ok(
    Math.hypot(van7.x - m7Start.x, van7.y - m7Start.y) < 1800,
    'Met carrier van must spawn close enough for Devon to intercept'
  );
  // Ram van until stopped
  for (let i = 0; i < 6 && !van7.stopped; i++) {
    van7.hitFlashTimer = 0;
    story.update(
      0.1,
      map,
      {
        x: van7.x,
        y: van7.y,
        vx: 300,
        vy: 0,
        angle: 0,
        speed: 300,
        radius: 20,
        mode: 'driving',
        underArch: false,
        equippedMachete: 'rusty',
      },
      2,
      false,
      false,
      h.callbacks
    );
  }
  assert.equal(van7.stopped, true);
  assert.equal(story.stage, 1);
  assert.equal(h.callbacks.onCountAliveMissionEnemies('m7_escort'), 3);
  h.killByTag('m7_escort');
  story.update(
    0.1,
    map,
    {
      x: van7.x,
      y: van7.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    2,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 2);
  story.update(
    0.1,
    map,
    {
      x: map.safeHouse.doorX,
      y: map.safeHouse.doorY + 55,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 50,
      radius: 20,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    2,
    false,
    true,
    h.callbacks
  );
  assert.equal(story.save.currentMissionIndex, 7);

  // Mission 8: Taz white hatch spawns near Viaduct Arches -> ram -> KO Taz -> grab phone
  story.beginMissionGameplay(7, map, h.callbacks);
  const m8Start = getMissionStartPoint(7, map);
  const hatch = story.targetVehicle!;
  assert.ok(
    Math.hypot(hatch.x - m8Start.x, hatch.y - m8Start.y) < 1800,
    "Taz's white hatch must spawn close enough to chase"
  );
  for (let i = 0; i < 6 && !hatch.stopped; i++) {
    hatch.hitFlashTimer = 0;
    story.update(
      0.1,
      map,
      {
        x: hatch.x,
        y: hatch.y,
        vx: 320,
        vy: 0,
        angle: 0,
        speed: 320,
        radius: 20,
        mode: 'driving',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
  }
  assert.equal(story.stage, 1);
  h.killByTag('m8_taz');
  story.update(
    0.1,
    map,
    {
      x: hatch.x,
      y: hatch.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.stage, 2);
  const phone = story.missionPickup!;
  story.update(
    0.1,
    map,
    {
      x: phone.x,
      y: phone.y,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.save.currentMissionIndex, 8);

  // Mission 9: Drez armoured van spawns near Ironworks -> ram -> 3s pry -> bank at Safe House
  story.beginMissionGameplay(8, map, h.callbacks);
  const m9Start = getMissionStartPoint(8, map);
  const van9 = story.targetVehicle!;
  assert.ok(
    Math.hypot(van9.x - m9Start.x, van9.y - m9Start.y) < 1600,
    "Drez's armoured van must spawn near Ironworks"
  );
  for (let i = 0; i < 8 && !van9.stopped; i++) {
    van9.hitFlashTimer = 0;
    story.update(
      0.1,
      map,
      {
        x: van9.x,
        y: van9.y,
        vx: 340,
        vy: 0,
        angle: 0,
        speed: 340,
        radius: 20,
        mode: 'driving',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
  }
  assert.equal(story.stage, 1);
  for (let i = 0; i < 32; i++) {
    story.update(
      0.1,
      map,
      {
        x: van9.x + 25,
        y: van9.y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 0,
        radius: 14,
        mode: 'onfoot',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
  }
  assert.equal(story.stage, 2);
  story.update(
    0.1,
    map,
    {
      x: map.safeHouse.doorX,
      y: map.safeHouse.doorY + 55,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 40,
      radius: 20,
      mode: 'driving',
      underArch: false,
      equippedMachete: 'rusty',
    },
    4,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.save.currentMissionIndex, 9);
});

test('Story Replay lets Devon replay any completed mission without regressing currentMissionIndex', () => {
  const map = buildLondonMap();
  const story = new StoryEngine();
  story.hydrate({ currentMissionIndex: 3, introSeen: true });
  const h = createMockStoryHarness();

  // Cannot replay an uncompleted mission
  assert.equal(story.replayMission(4, map, h.callbacks), false);

  // Can replay Mission 1 (index 0)
  assert.equal(story.replayMission(0, map, h.callbacks), true);
  assert.ok(story.isCutsceneActive());
  story.skipCutscene(map, h.callbacks);
  assert.equal(story.activeMissionIndex, 0);

  // Completing the replayed Mission 1 keeps currentMissionIndex at 3 (never regresses)
  h.killByTag('m1_runner');
  story.update(
    0.1,
    map,
    {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  h.setWantedStars(0);
  story.update(
    0.1,
    map,
    {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  story.update(
    0.1,
    map,
    {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY + 40,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      radius: 14,
      mode: 'onfoot',
      underArch: false,
      equippedMachete: 'rusty',
    },
    0,
    false,
    false,
    h.callbacks
  );
  assert.equal(story.activeMissionIndex, null);
  assert.equal(story.save.currentMissionIndex, 3, 'Replaying Mission 1 must preserve progress at Mission 4 (index 3)');
});

test('Missions 7, 8 & 9 target vehicles spawn on UK left-hand road lanes, drive real street routes smoothly, and react physically to rams', () => {
  const map = buildLondonMap();

  for (const missionIdx of [6, 7, 8] as const) {
    const story = new StoryEngine();
    const h = createMockStoryHarness();
    story.hydrate({ currentMissionIndex: missionIdx, introSeen: true });
    story.beginMissionGameplay(missionIdx, map, h.callbacks);

    const tv = story.targetVehicle!;
    assert.ok(tv, `Mission ${missionIdx + 1} must spawn a target vehicle`);
    assert.ok(
      tv.routeNodeIds && tv.routeNodeIds.length >= 2,
      `Mission ${missionIdx + 1} target vehicle must have a multi-node street route`
    );
    assert.ok(
      isPointClearOfBuildings(tv.x, tv.y, tv.collisionRadius * 0.7, map),
      `Mission ${missionIdx + 1} target vehicle must spawn clear of buildings`
    );

    // Heading at spawn must align cleanly with its initial road segment (not an off-road diagonal!)
    const fromNode = map.trafficNodes[tv.fromNodeId!];
    const toNode = map.trafficNodes[tv.toNodeId!];
    const segAngle = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);
    let angErr = Math.abs(tv.angle - segAngle);
    while (angErr > Math.PI) angErr = Math.abs(angErr - Math.PI * 2);
    assert.ok(
      angErr < 0.05,
      `Mission ${missionIdx + 1} target vehicle should spawn aligned with its road lane (err=${angErr.toFixed(3)})`
    );

    // Simulate 5 seconds of street driving (100 ticks @ 0.05s) keeping player ~220px behind so it drives at normal road speed
    const startX = tv.x;
    const startY = tv.y;
    for (let step = 0; step < 100; step++) {
      story.update(
        0.05,
        map,
        {
          x: tv.x - Math.cos(tv.angle) * 220,
          y: tv.y - Math.sin(tv.angle) * 220,
          vx: Math.cos(tv.angle) * 160,
          vy: Math.sin(tv.angle) * 160,
          angle: tv.angle,
          speed: 160,
          radius: 20,
          mode: 'driving',
          underArch: false,
          equippedMachete: 'rusty',
        },
        0,
        false,
        false,
        h.callbacks
      );
      assert.ok(
        isPointClearOfBuildings(tv.x, tv.y, tv.collisionRadius * 0.5, map),
        `Mission ${missionIdx + 1} vehicle must stay clear of buildings while driving streets (step ${step})`
      );
    }

    const traveled = Math.hypot(tv.x - startX, tv.y - startY);
    assert.ok(
      traveled > 380,
      `Mission ${missionIdx + 1} vehicle must make smooth forward road progress (traveled=${traveled.toFixed(1)}px)`
    );

    // Verify physical ramming applies knockback impulse and ram stun
    tv.hitFlashTimer = 0;
    const preHp = tv.hp;
    story.update(
      0.05,
      map,
      {
        x: tv.x,
        y: tv.y,
        vx: tv.vx + 220,
        vy: tv.vy - 140,
        angle: 0,
        speed: 280,
        radius: 20,
        mode: 'driving',
        underArch: false,
        equippedMachete: 'rusty',
      },
      0,
      false,
      false,
      h.callbacks
    );
    assert.ok(tv.hp < preHp, `Mission ${missionIdx + 1} vehicle must take damage on hard ram`);
    assert.ok(
      Math.hypot(tv.knockVx ?? 0, tv.knockVy ?? 0) > 40,
      `Mission ${missionIdx + 1} vehicle must receive physical knockback shunt on ram`
    );
    assert.ok((tv.ramStunTimer ?? 0) > 0, `Mission ${missionIdx + 1} vehicle must briefly shudder on ram`);
  }

  // Verify road-graph pathfinder returns a valid connected interior street path
  const startId = map.trafficNodes.find((n) => !n.isBorderEdge && n.neighbors.length >= 2)!.id;
  const endId = [...map.trafficNodes].reverse().find((n) => !n.isBorderEdge && n.neighbors.length >= 2)!.id;
  const path = findRoadGraphPath(map, startId, endId);
  assert.ok(path.length >= 3, 'Road-graph pathfinder must return a multi-intersection street path');
  for (let i = 0; i < path.length - 1; i++) {
    assert.ok(
      map.trafficNodes[path[i]].neighbors.includes(path[i + 1]),
      'Every step in the mission vehicle road route must follow a valid connected road edge'
    );
  }
});


