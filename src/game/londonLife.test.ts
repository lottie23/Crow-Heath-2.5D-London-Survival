import assert from 'node:assert/strict';
import {
  AMBIENT_EVENT_COOLDOWN_MAX,
  AMBIENT_EVENT_COOLDOWN_MIN,
  AMBIENT_EVENT_DESPAWN_DIST,
  AMBIENT_EVENT_SPAWN_MAX_DIST,
  AmbientEventKind,
  BANTER_REPLY_DELAY_SEC,
  BARBER_STAR_DROP,
  BARBER_TRIM_COST,
  CLAMPER_OWNER_TIP,
  DODGY_TV_COST,
  DODGY_TV_FLIP_PAYOUT,
  DRILL_SHOOT_CASH_MAX,
  DRILL_SHOOT_CASH_MIN,
  EBIKE_HUSTLE_COST,
  evaluatePedestrianCrimeWitness,
  FAKE_BOX_COST,
  FAKE_BOX_SPRINT_BUFF_SEC,
  GUARD_CASE_CASH,
  GUARD_CASE_DURATION_SEC,
  isValidPavementCampSpot,
  LondonLifeCallbacks,
  LondonLifeManager,
  MET_CHASE_RUNNER_REWARD,
  resetSpeechCooldownForTest,
  SCRAP_BOUNTY_MAX,
  SCRAP_BOUNTY_MIN,
  setSpeechMuted,
  snapSleeperToPavement,
  SOUTH_LONDON_BANTER_PAIRS,
  speakLine,
  SPEECH_COOLDOWN_MS,
  startTwoWayBanter,
  stepTwoWayBanter,
  stepWitness999Call,
  STINKY_GUY_COOLDOWN_SEC,
  STINKY_GUY_DESPAWN_DIST,
  STINKY_GUY_KO_CASH,
  STINKY_GUY_TIP_COST,
  WITNESS_CALL_DURATION,
} from './londonLife';
import { buildLondonMap } from './mapData';
import { RADAR_ICON_SCALE } from './entityRenderer';
import {
  getShopfrontCondition,
  shouldBuildingHaveWallGraffiti,
} from './environmentRenderer';
import { buildWorldMapPois } from './gps';
import { isPointOnStreetRoadway } from './streetLife';
import { Pedestrian } from './types';

function makePed(id: number, x: number, y: number): Pedestrian {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 10,
    walkSpeed: 42,
    walkCycle: 0,
    jacketColor: '#334155',
    pantsColor: '#1e293b',
    skinTone: '#c68642',
    hasHat: false,
    hasBag: false,
    behavior: 'walking',
    behaviorTimer: 0,
    focusX: x,
    focusY: y,
    wanderAngle: 0,
    wanderTimer: 2,
    hitFlashTimer: 0,
    koTimer: 0,
    phonePersonality: 0.4,
  };
}

function makeCallbacks(state: {
  hot: number;
  banked: number;
  hp: number;
  stars: number;
  toasts: string[];
  notes: number;
  clippers: number;
  honks: number;
  pigeons: number;
}): LondonLifeCallbacks {
  return {
    onToast: (t) => state.toasts.push(t),
    onAdjustCash: (dHot, dBanked) => {
      if (dBanked < 0 && state.banked < Math.abs(dBanked)) return false;
      if (dHot < 0 && state.hot < Math.abs(dHot)) return false;
      state.hot += dHot;
      state.banked += dBanked;
      return true;
    },
    onHealPlayer: (amt) => {
      state.hp = Math.min(100, state.hp + amt);
    },
    onDamagePlayer: (amt) => {
      state.hp = Math.max(0, state.hp - amt);
    },
    onReduceWantedStars: (drop) => {
      state.stars = Math.max(0, state.stars - drop);
    },
    onBuskerNote: () => {
      state.notes++;
    },
    onPigeonScatter: () => {
      state.pigeons++;
    },
    onBarberTrimSfx: () => {
      state.clippers++;
    },
    onClownHonk: () => {
      state.honks++;
    },
    onCrimeNearPedestrians: () => {},
  };
}

const map = buildLondonMap();

// 1. Crow Heath General Hospital, 2 High Street Barbershops, and 30%-smaller radar scale
assert.equal(map.hospital.name, 'CROW HEATH GENERAL HOSPITAL');
assert.equal(map.barbershops.length, 2);
assert.equal(RADAR_ICON_SCALE, 0.7);
const pois = buildWorldMapPois(map);
assert.ok(pois.some((p) => p.category === 'hospital'), 'Hospital POI should appear on Full City Map');
assert.equal(
  pois.filter((p) => p.category === 'barber').length,
  2,
  'Both High Street barbershops should appear on Full City Map'
);

// 2. Realistic Witness Wanted Rules (NO automatic star on pedestrian hit)
{
  const victim = makePed(1, 11500, 12050);
  const bystander = makePed(2, 11640, 12050);

  // 2a. No police and no witness -> no wanted star!
  const alone = evaluatePedestrianCrimeWitness(11500, 12050, [], [victim], victim.id);
  assert.equal(alone.mode, 'no_witness');

  // 2b. Civilian nearby -> 5-second CALLING 999! countdown (not instant star)
  const civ = evaluatePedestrianCrimeWitness(11500, 12050, [], [victim, bystander], victim.id);
  assert.equal(civ.mode, 'civilian_calling');
  assert.equal(bystander.behavior, 'calling_999');
  assert.equal(bystander.call999Timer, WITNESS_CALL_DURATION);
  assert.equal(WITNESS_CALL_DURATION, 5.0);

  // Stepping 4.2s keeps them calling; stepping past 5.0s dispatches Met Police
  assert.equal(stepWitness999Call(bystander, 4.2, 11520, 12050, false), 'calling');
  assert.equal(stepWitness999Call(bystander, 1.0, 11520, 12050, false), 'dispatched');

  // 2c. Breaking line of sight under a Viaduct arch or behind a building wall cancels the 999 call cleanly
  const bystander2 = makePed(3, 11620, 12050);
  evaluatePedestrianCrimeWitness(11500, 12050, [], [bystander2]);
  assert.equal(stepWitness999Call(bystander2, 0.5, 11520, 12050, true), 'lost_los');

  const bystanderWall = makePed(5, 11620, 12050);
  const blockedWitness = evaluatePedestrianCrimeWitness(
    11500,
    12050,
    [],
    [bystanderWall],
    undefined,
    () => false
  );
  assert.equal(blockedWitness.mode, 'no_witness', 'Walls must block civilians from witnessing crimes');
  evaluatePedestrianCrimeWitness(11500, 12050, [], [bystanderWall]);
  assert.equal(
    stepWitness999Call(bystanderWall, 0.5, 11520, 12050, false, false, () => false),
    'lost_los',
    'Ducking behind a building wall must cancel an active 999 call'
  );

  // 2d. Intimidating witness cancels the 999 call cleanly
  const bystander3 = makePed(4, 11550, 12050);
  evaluatePedestrianCrimeWitness(11500, 12050, [], [bystander3]);
  assert.equal(stepWitness999Call(bystander3, 0.2, 11520, 12050, false, true), 'intimidated');

  // 2e. Met Police unit directly witnessing triggers immediate police_witnessed (blocked if wall is in between)
  const blockedCop = evaluatePedestrianCrimeWitness(
    11500,
    12050,
    [{ x: 11620, y: 12050, disabledTimer: 0 }],
    [bystander],
    undefined,
    () => false
  );
  assert.equal(blockedCop.mode, 'no_witness', 'Patrolling Met unit behind a wall cannot witness crime');

  const direct = evaluatePedestrianCrimeWitness(
    11500,
    12050,
    [{ x: 11620, y: 12050, disabledTimer: 0 }],
    [bystander]
  );
  assert.equal(direct.mode, 'police_witnessed');
}

// 3. London Ambulance Service (LAS) full recovery loop (respond -> attend -> stretcher load -> return to Hospital)
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);
  const state = { hot: 0, banked: 200, hp: 70, stars: 3, toasts: [], notes: 0, clippers: 0, honks: 0, pigeons: 0 };
  const cbs = makeCallbacks(state);

  const amb = mgr.reportCasualty(map.hospital.bayX - 180, map.hospital.bayY, map);
  assert.ok(amb, 'Ambulance should dispatch for casualty');
  assert.equal(amb!.state, 'responding');

  // Advance simulation until ambulance reaches casualty, attends, loads stretcher, and returns to hospital
  let sawAttending = false;
  let sawLoading = false;
  let sawReturning = false;
  for (let step = 0; step < 300 && mgr.ambulances.length > 0; step++) {
    mgr.update(0.1, step * 0.1, 11520, 12056, 0, 0, 'onfoot', 0, 0.1, map, [], cbs);
    const cur = mgr.ambulances[0];
    if (cur?.state === 'attending') sawAttending = true;
    if (cur?.state === 'loading') sawLoading = true;
    if (cur?.state === 'returning') sawReturning = true;
  }
  assert.ok(sawAttending && sawLoading && sawReturning, 'LAS must attend, stretcher-load, and return');
  assert.equal(mgr.ambulances.length, 0, 'LAS unit should complete drop-off at Crow Heath General Hospital');
}

// 4. High Road Busker Tip (+15 HP, +15 Rep), Barbershop £20 Trim (-2★), Rental E-Bike & Creepy Clown £150 Bounty
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);
  const state = { hot: 0, banked: 200, hp: 70, stars: 3, toasts: [], notes: 0, clippers: 0, honks: 0, pigeons: 0 };
  const cbs = makeCallbacks(state);

  // Stand beside High Road Trumpet Busker and tip £5
  mgr.update(0.5, 0.5, mgr.busker.x, mgr.busker.y + 20, 0, 0, 'onfoot', 3, 0, map, [], cbs);
  assert.equal(mgr.activeContextAction?.kind, 'busker_tip');
  assert.ok(mgr.triggerContextAction(mgr.busker.x, mgr.busker.y + 20, 0, 'onfoot', 3, map, [], cbs));
  assert.equal(state.banked, 195);
  assert.equal(state.hp, 85);
  assert.equal(mgr.streetRep, 15);
  assert.ok(state.notes >= 1, 'Busker should play trumpet notes when player is nearby');

  // Stand at Barbershop doorway on foot with 3 stars -> £20 trim drops 2 stars
  const barber = map.barbershops[0];
  mgr.update(0.1, 1.0, barber.doorX, barber.doorY, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
  assert.equal(mgr.activeContextAction?.kind, 'barber_trim');
  assert.ok(mgr.triggerContextAction(barber.doorX, barber.doorY, 0, 'onfoot', state.stars, map, [], cbs));
  assert.equal(state.banked, 195 - BARBER_TRIM_COST);
  assert.equal(state.stars, 3 - BARBER_STAR_DROP);
  assert.equal(state.clippers, 1);

  // Mount and dismount dockless Rental E-Bike
  const bike = mgr.ebikes[0];
  mgr.update(0.1, 1.2, bike.x, bike.y, 0, 0, 'onfoot', 1, 0, map, [], cbs);
  assert.equal(mgr.activeContextAction?.kind, 'ebike_mount');
  assert.ok(mgr.triggerContextAction(bike.x, bike.y, 0, 'onfoot', 1, map, [], cbs));
  assert.equal(mgr.isRidingEbike(), true);
  assert.ok(mgr.triggerContextAction(bike.x + 50, bike.y, 0, 'onfoot', 1, map, [], cbs));
  assert.equal(mgr.isRidingEbike(), false);

  // Stinky Homeless Guy (replaces Creepy Clown): 8-min cooldown, >950px despawn, £5 tip & melee KO
  assert.equal(STINKY_GUY_COOLDOWN_SEC, 480, 'Stinky Homeless Guy max once every 8 minutes (480s)');
  assert.equal(STINKY_GUY_DESPAWN_DIST, 950, 'Stinky Homeless Guy must give up & despawn beyond 950px');
  mgr.spawnStinkyHomelessGuyNear(11520, 12056, map);
  assert.equal(mgr.stinkyGuy.active, true);
  assert.equal(mgr.stinkyGuy.state, 'chasing');

  // Tipping £5 makes him back off peacefully and resets 8-minute cooldown
  const bankedBeforeTip = state.banked;
  mgr.update(0.1, 1.3, mgr.stinkyGuy.x + 24, mgr.stinkyGuy.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(mgr.activeContextAction?.kind, 'stinky_guy_tip');
  assert.ok(mgr.triggerContextAction(mgr.stinkyGuy.x + 24, mgr.stinkyGuy.y, 0, 'onfoot', 0, map, [], cbs));
  assert.equal(state.banked, bankedBeforeTip - STINKY_GUY_TIP_COST);
  assert.equal(mgr.stinkyGuy.state, 'tipped');
  assert.equal(mgr.stinkyGuyCooldown, STINKY_GUY_COOLDOWN_SEC);

  // Running > 950px away makes him give up and despawn cleanly
  mgr.spawnStinkyHomelessGuyNear(11520, 12056, map);
  mgr.update(0.1, 1.5, mgr.stinkyGuy.x + 1020, mgr.stinkyGuy.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(mgr.stinkyGuy.active, false, 'Stinky Homeless Guy must despawn if Devon runs > 950px away');

  // Knocking him down grants £25 & dispatches LAS
  mgr.spawnStinkyHomelessGuyNear(11520, 12056, map);
  const hotBeforeKo = state.hot;
  const hit = mgr.handlePlayerAttackAt(mgr.stinkyGuy.x, mgr.stinkyGuy.y, 35, 120, map, cbs);
  assert.equal(hit, true);
  assert.equal(mgr.stinkyGuy.state, 'ko');
  assert.ok(state.hot >= hotBeforeKo + STINKY_GUY_KO_CASH, 'KOing Stinky Homeless Guy must award £25 change');
  assert.ok(mgr.ambulances.length >= 1, 'KOing Stinky Homeless Guy should dispatch an LAS ambulance');
}

// 5. Zero-cost Web Speech API 6-second global cooldown & mute toggle compliance
{
  resetSpeechCooldownForTest();
  assert.equal(speakLine('Fresh trainers thirty pound!', 'vendor', false, 10000), true);
  // Blocked within 6-second cooldown
  assert.equal(speakLine('Spare fifty pence mate?', 'fiend', false, 13000), false);
  // Allowed after 6-second cooldown
  assert.equal(
    speakLine('Wrong estate bruv!', 'gang', false, 10000 + SPEECH_COOLDOWN_MS + 100),
    true
  );
  // Blocked when HUD audio is muted
  setSpeechMuted(true);
  assert.equal(
    speakLine('Met Police! Pull over!', 'police', true, 10000 + SPEECH_COOLDOWN_MS * 3),
    false
  );
  assert.equal(SPEECH_COOLDOWN_MS, 5000, 'UK speech cooldown should be 5 seconds');
  setSpeechMuted(false);
}

// 6. Two-way NPC-to-NPC South London banter & arguments (20+ exchanges, 1.8s staggered reply)
{
  assert.ok(
    SOUTH_LONDON_BANTER_PAIRS.length >= 24,
    `Expected 24+ South London two-way banter pairs, got ${SOUTH_LONDON_BANTER_PAIRS.length}`
  );
  const categories = new Set(SOUTH_LONDON_BANTER_PAIRS.map((p) => p.category));
  assert.ok(
    categories.has('shoulder_bump') &&
      categories.has('estate_roast') &&
      categories.has('chicken_cost') &&
      categories.has('nosy_traffic'),
    'Must include all 4 South London banter categories'
  );

  const pedA = makePed(101, 11600, 12210);
  const pedB = makePed(102, 11626, 12210);
  const ex = startTwoWayBanter(pedA, pedB, 0, { preferredCategory: 'shoulder_bump', nearPlayer: false });
  assert.equal(pedA.chatText, ex.lineA);
  assert.equal(pedA.chatDelay, 0, 'NPC A should speak immediately');
  assert.equal(pedB.chatText, ex.lineB);
  assert.equal(pedB.chatDelay, BANTER_REPLY_DELAY_SEC, 'NPC B should wait 1.8s before clapping back');

  // After 1.0s, NPC B still waiting
  stepTwoWayBanter(pedB, 1.0, false);
  assert.ok((pedB.chatDelay ?? 0) > 0.5, 'NPC B should still be delayed at 1.0s');
  // After another 1.0s (total 2.0s), NPC B clap-back is live!
  stepTwoWayBanter(pedB, 1.0, false);
  assert.equal(pedB.chatDelay, 0, 'NPC B clap-back bubble should be active after 1.8s');
}

// 7. Active Day & Night Urban Foxes: headlight freeze + reflective eyes + Fox Bin Raid debris
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);
  const state = { hot: 0, banked: 200, hp: 100, stars: 0, toasts: [], notes: 0, clippers: 0, honks: 0, pigeons: 0 };
  const cbs = makeCallbacks(state);

  assert.ok(mgr.foxes.length >= 16, `Expected abundant urban foxes near bins/garages/chicken shops, got ${mgr.foxes.length}`);
  assert.ok(mgr.foxes.some((f) => f.boldDaytime), 'Must include occasional bold daytime scavenger foxes');
  assert.ok(mgr.foxes.some((f) => f.hasChickenBox), 'Must include foxes carrying stolen takeaway chicken boxes');

  // Shine car headlights directly at a fox -> freezes briefly with reflective glowing eyes
  const targetFox = mgr.foxes[0];
  targetFox.state = 'scavenging';
  targetFox.boldDaytime = true;
  mgr.update(0.1, 1.0, targetFox.x - 150, targetFox.y, 0, 120, 'driving', 0, 0.8, map, [], cbs);
  assert.equal(targetFox.state, 'headlight_freeze', 'Fox should freeze briefly when car headlights shine on it');
  assert.ok(targetFox.eyeGlowTimer > 0, 'Frozen fox must flash reflective glowing eyes');

  // Trigger Fox Bin Raid mini-event -> tips bin and scatters rubbish across tarmac
  assert.ok(mgr.triggerFoxBinRaidNear(11900, 12200, cbs));
  assert.equal(mgr.foxBinRaid.active, true);
  mgr.update(2.2, 4.0, 11800, 12200, 0, 0, 'onfoot', 0, 0.6, map, [], cbs);
  assert.equal(mgr.foxBinRaid.tipped, true, 'Fox Bin Raid should tip over the bin');
  assert.ok(mgr.scatteredDebris.length >= 6, 'Fox Bin Raid should scatter rubbish across the tarmac');
}

// 8. Expanded South London Random Events (1v1 Scrap £60-£120 bounty, Traffic Warden, MUGA Cypher, Dodgy White Van, Runaway Trolleys, Preacher)
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);
  const state = { hot: 0, banked: 200, hp: 100, stars: 0, toasts: [], notes: 0, clippers: 0, honks: 0, pigeons: 0 };
  const cbs = makeCallbacks(state);

  // Pavement 1v1 Scrap with 3 filming bystanders -> KO drops £60-£120 cash & dispatches LAS
  mgr.spawnPavementScrapNear(11520, 12056, map);
  assert.equal(mgr.pavementScrap.active, true);
  assert.equal(mgr.pavementScrap.spectators.length, 3, 'Pavement 1v1 Scrap must have 3 cheering/filming bystanders');
  const f0 = mgr.pavementScrap.fighters[0];
  mgr.handlePlayerAttackAt(f0.x, f0.y, 35, 100, map, cbs);
  assert.equal(f0.ko, true);
  assert.ok(
    state.hot >= SCRAP_BOUNTY_MIN && state.hot <= SCRAP_BOUNTY_MAX,
    `Expected £${SCRAP_BOUNTY_MIN}-£${SCRAP_BOUNTY_MAX} cash drop from Pavement Scrap KO, got £${state.hot}`
  );

  // Angry Traffic Warden vs Driver
  mgr.spawnTrafficWardenEventNear(11520, 12056, map);
  assert.equal(mgr.trafficWardenEvent.active, true);

  // Estate MUGA Freestyle Cyphers & Runaway Supermarket Trolleys & Megaphone Preacher
  assert.ok(mgr.mugaCyphers.length >= 2, 'Expected MUGA Freestyle Cypher groups at estate cages');
  assert.ok(mgr.runawayTrolleys.length >= 3, 'Expected runaway supermarket trolleys');
  assert.ok(mgr.streetPreacher.x > 0, 'Expected High Street megaphone preacher');

  // Dodgy White Van "Back-of-a-Lorry" £80 -> £145 4K TV hustle
  mgr.spawnDodgyVanNear(11520, 12056, map);
  mgr.update(0.1, 2.0, mgr.dodgyVan.traderX, mgr.dodgyVan.traderY, 0, 0, 'onfoot', 0, 0.2, map, [], cbs);
  assert.equal(mgr.activeContextAction?.kind, 'dodgy_tv_deal');
  const hotBefore = state.hot;
  assert.ok(mgr.triggerContextAction(mgr.dodgyVan.traderX, mgr.dodgyVan.traderY, 0, 'onfoot', 0, map, [], cbs));
  assert.equal(state.banked, 200 - DODGY_TV_COST);
  assert.equal(state.hot, hotBefore + DODGY_TV_FLIP_PAYOUT);
}

// 9. Peckham/Deptford Destructible Junk Markets, Ghetto Estate Clutter, Burnt Wrecks, Boarded Units, Burn Barrels & Tarmac Litter
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);
  const state = { hot: 0, banked: 200, hp: 100, stars: 0, toasts: [], notes: 0, clippers: 0, honks: 0, pigeons: 0 };
  const cbs = makeCallbacks(state);

  assert.ok(mgr.junkStalls.length >= 25, `Expected dense High Road & Viaduct junk market strips, got ${mgr.junkStalls.length}`);
  assert.ok(mgr.flyTipPiles.length >= 10, `Expected fly-tipped estate junk piles, got ${mgr.flyTipPiles.length}`);
  assert.ok(mgr.burntWrecks.length >= 8, `Expected burnt-out mopeds & stripped car shells, got ${mgr.burntWrecks.length}`);
  assert.ok(mgr.boardedUnits.length >= 5, `Expected boarded-up High Street units, got ${mgr.boardedUnits.length}`);
  assert.ok(mgr.burnBarrels.length >= 6, `Expected underpass & estate burn barrels, got ${mgr.burnBarrels.length}`);
  assert.ok(mgr.tarmacLitter.length >= 150, `Expected scattered tarmac litter & rainbow oil puddles, got ${mgr.tarmacLitter.length}`);

  // Ploughing a vehicle through a junk market stall smashes it & sends debris flying!
  const stall = mgr.junkStalls[0];
  assert.equal(stall.smashed, false);
  const smashed = mgr.handleVehicleImpact(stall.x, stall.y, 220, 0, 22, map, cbs);
  assert.equal(smashed, true, 'Vehicle impact should smash destructible market stall');
  assert.equal(stall.smashed, true);
  assert.ok(mgr.scatteredDebris.length >= 7, 'Smashing market stall must send crates/fruit/junk debris flying');
}

// 10. Expanded Rough Sleepers (Viaduct Camps), Erratic Corner Fiends (flee sirens + grab loose cash), and 4 New Random Street Events
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);
  let hustleSpawns = 0;
  const state = { hot: 0, banked: 400, hp: 100, stars: 0, toasts: [], notes: 0, clippers: 0, honks: 0, pigeons: 0 };
  const cbs: LondonLifeCallbacks = {
    ...makeCallbacks(state),
    onSpawnHustleSurron: () => {
      hustleSpawns++;
    },
  };

  // More Rough Sleepers & Viaduct Camps with sleeping bags & cardboard shelters
  assert.ok(mgr.sleepers.length >= 10, `Expected >= 10 rough sleepers & viaduct camps, got ${mgr.sleepers.length}`);
  assert.ok(
    mgr.sleepers.some((s) => s.hasCardboardShelter),
    'Rough sleeper camps must include cardboard shelters'
  );
  // Tipping a sleeper with hidden stash cash rewards Devon
  const stashSleeper = mgr.sleepers.find((s) => (s.hiddenStashCash ?? 0) > 0)!;
  assert.ok(stashSleeper, 'Expected at least one rough sleeper with a hidden stash cash tip-off');
  const expectedStash = stashSleeper.hiddenStashCash ?? 0;
  mgr.update(0.1, 2.0, stashSleeper.x + 15, stashSleeper.y, 0, 0, 'onfoot', 0, 0, map, [], cbs);
  assert.equal(mgr.activeContextAction?.kind, 'sleeper_tip');
  assert.ok(mgr.triggerContextAction(stashSleeper.x + 15, stashSleeper.y, 0, 'onfoot', 0, map, [], cbs));
  assert.equal(state.hot, expectedStash, 'Tipping sleeper with hidden stash should grant stash cash');

  // More Erratic Corner Fiends running about: bolt on sirens & sprint for dropped cash
  assert.ok(mgr.fiends.length >= 16, `Expected >= 16 active erratic corner fiends, got ${mgr.fiends.length}`);
  const testFiend = mgr.fiends[0];
  mgr.update(0.1, 2.5, testFiend.x + 80, testFiend.y, 0, 0, 'onfoot', 2, 0, map, [], cbs, true, []);
  assert.equal(testFiend.state, 'fleeing_sirens', 'Corner fiend must bolt down side alley when sirens sound');

  const cashFiend = mgr.fiends[1];
  const drop = { id: 999, x: cashFiend.x + 90, y: cashFiend.y, value: 45, collected: false };
  mgr.update(0.1, 3.0, cashFiend.x + 50, cashFiend.y, 0, 0, 'onfoot', 0, 0, map, [], cbs, false, [drop]);
  assert.equal(cashFiend.state, 'sprinting_cash', 'Corner fiend should sprint toward loose cash dropped on tarmac');

  // 4 New Random Street Events
  // (a) Off-Licence Broom Chase
  mgr.spawnOffLicenceBroomChaseNear(11520, 12056, map);
  assert.equal(mgr.broomChaseEvent.active, true);
  assert.ok(mgr.broomChaseEvent.timer > 0);

  // (b) Dodgy Alley E-Bike Hustle (£120 cash -> spawns stolen Sur-Ron or tuned e-bike)
  mgr.spawnAlleyEBikeHustleNear(11520, 12056, map);
  assert.equal(mgr.alleyEBikeHustle.active, true);
  const bankedBeforeBike = state.banked;
  mgr.update(
    0.1,
    3.5,
    mgr.alleyEBikeHustle.sellerX + 18,
    mgr.alleyEBikeHustle.sellerY,
    0,
    0,
    'onfoot',
    0,
    0,
    map,
    [],
    cbs
  );
  assert.equal(mgr.activeContextAction?.kind, 'ebike_hustle_buy');
  assert.ok(
    mgr.triggerContextAction(
      mgr.alleyEBikeHustle.sellerX + 18,
      mgr.alleyEBikeHustle.sellerY,
      0,
      'onfoot',
      0,
      map,
      [],
      cbs
    )
  );
  assert.equal(state.banked, bankedBeforeBike - EBIKE_HUSTLE_COST);
  assert.equal(hustleSpawns, 1);

  // (c) Met Stop-and-Search Corner
  mgr.spawnMetStopAndSearchNear(11520, 12056, map);
  assert.equal(mgr.stopAndSearchEvent.active, true);

  // (d) Nighttime Yard Car Meet activates after dark (nightFactor >= 0.48)
  mgr.update(0.1, 4.0, 11520, 12056, 0, 0, 'driving', 0, 0.1, map, [], cbs);
  assert.equal(mgr.nightYardCarMeet.active, false, 'Nighttime Yard Car Meet should stay inactive in bright daylight');
  mgr.update(0.1, 4.5, 11520, 12056, 0, 0, 'driving', 0, 0.72, map, [], cbs);
  assert.equal(mgr.nightYardCarMeet.active, true, 'Nighttime Yard Car Meet must activate in Ironworks Yard after dark');
  assert.ok(mgr.nightYardCarMeet.cars.length >= 4, 'Car Meet must feature modified hatchbacks with underglow');
}

// ---------------------------------------------------------------------------
// 11. 10 Lightweight South London Random Street Encounters (<=1 active, 2-4 entities, <=1100px spawn, >1400px despawn)
// ---------------------------------------------------------------------------
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);

  const state = {
    hot: 0,
    banked: 800,
    hp: 100,
    stars: 2,
    toasts: [] as string[],
    notes: 0,
    clippers: 0,
    honks: 0,
    pigeons: 0,
  };
  let mopedSpawns = 0;
  let coupeMounts = 0;
  let stashPacks = 0;
  const cbs: LondonLifeCallbacks = {
    ...makeCallbacks(state),
    onAddWantedStars: (d) => {
      state.stars = Math.min(5, state.stars + d);
    },
    onSpawnDeliveryMoped: () => {
      mopedSpawns += 1;
    },
    onMountFreedCoupe: () => {
      coupeMounts += 1;
    },
    onGrantStashPack: (packs) => {
      stashPacks += packs;
    },
  };

  assert.equal(AMBIENT_EVENT_SPAWN_MAX_DIST, 950);
  assert.equal(AMBIENT_EVENT_DESPAWN_DIST, 1400);
  assert.equal(AMBIENT_EVENT_COOLDOWN_MIN, 25);
  assert.equal(AMBIENT_EVENT_COOLDOWN_MAX, 40);

  // Verify fly-tipping street throwable pickups (bricks & glass bottles) spawn and can be picked up
  assert.ok(mgr.throwablePickups.length > 0, 'Fly-tip piles must spawn brick & bottle throwables');
  const firstPickup = mgr.throwablePickups[0];
  const collected = mgr.collectNearbyThrowable(firstPickup.x + 8, firstPickup.y + 4);
  assert.equal(collected, firstPickup.kind, 'Walking near a fly-tip throwable picks it up');
  assert.equal(firstPickup.collected, true, 'Picked-up throwable enters respawn cooldown');

  const ALL_KINDS: AmbientEventKind[] = [
    'drill_video_shoot',
    'fake_sealed_box',
    'dog_chase',
    'delivery_intercom',
    'met_foot_chase',
    'wheel_clamper',
    'bus_vs_bin_lorry',
    'tripped_guard_case',
    'dropped_kebab_scrap',
    'dodgy_ticket_tout',
  ];

  // Verify strict lightweight budget across ALL 10 encounter kinds:
  // at most 1 active, spawn distance <= 1,100px, 2-4 entities max, immediate despawn when > 1,400px away
  for (const kind of ALL_KINDS) {
    const px = 11520;
    const py = 12056;
    const ev = mgr.spawnAmbientEventNear(kind, px, py, map);
    assert.equal(mgr.activeAmbientEvent, ev, `Single active slot must hold ${kind}`);
    const spawnDist = Math.hypot(ev.x - px, ev.y - py);
    assert.ok(
      spawnDist <= AMBIENT_EVENT_SPAWN_MAX_DIST,
      `${kind} spawned at ${spawnDist.toFixed(1)}px (> ${AMBIENT_EVENT_SPAWN_MAX_DIST}px)`
    );
    assert.ok(
      ev.entities.length >= 2 && ev.entities.length <= 4,
      `${kind} must use 2-4 lightweight entities (got ${ev.entities.length})`
    );
    // Moving > 1,400px away immediately despawns it
    mgr.update(0.05, 10, ev.x + AMBIENT_EVENT_DESPAWN_DIST + 60, ev.y, 0, 0, 'driving', state.stars, 0, map, [], cbs);
    assert.equal(
      mgr.activeAmbientEvent,
      null,
      `${kind} must immediately despawn once Devon moves > 1,400px away`
    );
  }

  // (1) Drill Music Video Shoot: Honking scatters them & drops £50-£80 Hot Cash; driving through also works
  {
    const ev = mgr.spawnAmbientEventNear('drill_video_shoot', 11520, 12056, map);
    assert.equal(ev.entities.length, 4, 'Drill shoot must have 3 dancers + 1 cameraman');
    const beforeHot = state.hot;
    const honked = mgr.handlePlayerHorn(ev.x + 120, ev.y, cbs);
    assert.equal(honked, true, 'Honking near Drill Music Video Shoot must scatter them');
    const gained = state.hot - beforeHot;
    assert.ok(
      gained >= DRILL_SHOOT_CASH_MIN && gained <= DRILL_SHOOT_CASH_MAX,
      `Drill shoot cash drop must be £${DRILL_SHOOT_CASH_MIN}-£${DRILL_SHOOT_CASH_MAX} (got £${gained})`
    );
    assert.equal(ev.resolved, true);

    // Drive-through scatter check
    const ev2 = mgr.spawnAmbientEventNear('drill_video_shoot', 11520, 12056, map);
    const beforeHot2 = state.hot;
    const hit = mgr.handleVehicleImpact(ev2.x, ev2.y, 180, 0, 18, map, cbs);
    assert.equal(hit, true, 'Driving through Drill Music Video Shoot must scatter them');
    const gained2 = state.hot - beforeHot2;
    assert.ok(gained2 >= DRILL_SHOOT_CASH_MIN && gained2 <= DRILL_SHOOT_CASH_MAX);
  }

  // (2) Fake Sealed Box Hustle: 50% 25s sprint buff OR 50% brick-box scammer runs away with Devon's £40
  {
    // (a) Legit buff branch
    mgr.setForcedFakeBoxOutcomeForTest('buff');
    const ev = mgr.spawnAmbientEventNear('fake_sealed_box', 11520, 12056, map);
    const hustler = ev.entities[0];
    mgr.update(0.05, 11, hustler.x + 16, hustler.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(mgr.activeContextAction?.kind, 'fake_box_buy');
    const bankedBefore = state.banked;
    assert.equal(
      mgr.triggerContextAction(hustler.x + 16, hustler.y, 0, 'onfoot', state.stars, map, [], cbs),
      true
    );
    assert.equal(state.banked, bankedBefore - FAKE_BOX_COST);
    assert.ok(mgr.sprintBuffTimer >= FAKE_BOX_SPRINT_BUFF_SEC - 0.1);
    assert.ok(mgr.getSprintSpeedMultiplier() > 1.25, 'Sprint buff must increase Devon sprint speed');

    // (b) Brick-box scam branch -> chase down & KO recovers £40 + change
    mgr.setForcedFakeBoxOutcomeForTest('scam_flee');
    const evScam = mgr.spawnAmbientEventNear('fake_sealed_box', 11520, 12056, map);
    const scammer = evScam.entities[0];
    mgr.update(0.05, 12, scammer.x + 16, scammer.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(mgr.activeContextAction?.kind, 'fake_box_buy');
    assert.equal(
      mgr.triggerContextAction(scammer.x + 16, scammer.y, 0, 'onfoot', state.stars, map, [], cbs),
      true
    );
    assert.equal(evScam.dealOutcome, 'scam_flee');
    const hotBeforeKo = state.hot;
    const koHit = mgr.handlePlayerAttackAt(scammer.x, scammer.y, 44, 120, map, cbs);
    assert.equal(koHit, true);
    assert.ok(
      state.hot >= hotBeforeKo + FAKE_BOX_COST,
      'Knocking down fleeing scammer must recover Devon £40'
    );
    mgr.setForcedFakeBoxOutcomeForTest(null);
  }

  // (3) "He Don't Bite!" Dog Chase
  {
    const ev = mgr.spawnAmbientEventNear('dog_chase', 11520, 12056, map);
    assert.equal(ev.entities.length, 3, 'Dog chase must have fiend, bulldog, and jogging owner');
    const startX = ev.entities[0].x;
    mgr.update(0.5, 13, ev.x + 120, ev.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.notEqual(ev.entities[0].x, startX, 'Dog chase trio must actively run across the pavement');
  }

  // (4) Delivery Rider Intercom Argument -> steal idling 125cc moped
  {
    const ev = mgr.spawnAmbientEventNear('delivery_intercom', 11520, 12056, map);
    const mopedsBefore = mopedSpawns;
    mgr.update(0.05, 14, ev.x + 12, ev.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(mgr.activeContextAction?.kind, 'steal_intercom_moped');
    assert.equal(
      mgr.triggerContextAction(ev.x + 12, ev.y, 0, 'onfoot', state.stars, map, [], cbs),
      true
    );
    assert.equal(mopedSpawns, mopedsBefore + 1, 'Stealing intercom moped must spawn & mount delivery moped');
  }

  // (5) Met Foot-Chase Cut-Off: KO runner (-1★ & £100) vs KO officer (free stash pack & +1★)
  {
    state.stars = 2;
    const ev1 = mgr.spawnAmbientEventNear('met_foot_chase', 11520, 12056, map);
    const runner = ev1.entities.find((e) => e.role === 'runner')!;
    const bankedBefore = state.banked;
    const resRunner = mgr.handlePlayerAttackAt(runner.x, runner.y, 44, 120, map, cbs);
    assert.equal(resRunner, true);
    assert.equal(state.stars, 1, 'Knocking down Met runner must drop 1 Wanted Star');
    assert.equal(state.banked, bankedBefore + MET_CHASE_RUNNER_REWARD, 'Knocking down runner awards £100');

    const ev2 = mgr.spawnAmbientEventNear('met_foot_chase', 11520, 12056, map);
    const cop = ev2.entities.find((e) => e.role === 'officer')!;
    const packsBefore = stashPacks;
    const starsBefore = state.stars;
    const resCop = mgr.handlePlayerAttackAt(cop.x, cop.y, 44, 120, map, cbs);
    assert.equal(resCop, true);
    assert.equal(stashPacks, packsBefore + 1, 'Hitting chasing officer makes runner drop free stash pack');
    assert.equal(state.stars, starsBefore + 1, 'Hitting chasing officer adds 1 Wanted Star');
  }

  // (6) Wheel-Clamper Stand-Off: Smash clamp -> either leave for +£75 tip OR steal coupe (+1★)
  {
    // Branch A: Smash clamp and leave for owner tip
    const evA = mgr.spawnAmbientEventNear('wheel_clamper', 11520, 12056, map);
    const smashA = mgr.handlePlayerAttackAt(evA.x, evA.y, 60, 100, map, cbs);
    assert.equal(smashA, true, 'Melee hit must smash wheel clamp');
    assert.equal(evA.clampSmashed, true);
    const bankedBeforeTip = state.banked;
    mgr.update(4.6, 20, evA.x + 150, evA.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(state.banked, bankedBeforeTip + CLAMPER_OWNER_TIP, 'Leaving freed coupe rewards £75 owner tip');

    // Branch B: Smash clamp and steal sporty coupe (+1★)
    const evB = mgr.spawnAmbientEventNear('wheel_clamper', 11520, 12056, map);
    mgr.handlePlayerAttackAt(evB.x, evB.y, 60, 100, map, cbs);
    const coupesBefore = coupeMounts;
    const starsBeforeSteal = state.stars;
    mgr.update(0.05, 25, evB.x + 15, evB.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(mgr.activeContextAction?.kind, 'steal_freed_coupe');
    assert.equal(
      mgr.triggerContextAction(evB.x + 15, evB.y, 0, 'onfoot', state.stars, map, [], cbs),
      true
    );
    assert.equal(coupeMounts, coupesBefore + 1, 'Stealing freed coupe mounts sporty coupe');
    assert.equal(state.stars, Math.min(5, starsBeforeSteal + 1), 'Stealing freed coupe adds 1 Wanted Star');
  }

  // (7) Bus vs. Bin Lorry Stand-Off
  {
    const ev = mgr.spawnAmbientEventNear('bus_vs_bin_lorry', 11520, 12056, map);
    assert.equal(ev.entities.length, 2);
    assert.ok(ev.entities.some((e) => e.role === 'bus_196'));
    assert.ok(ev.entities.some((e) => e.role === 'bin_lorry'));
  }

  // (8) Tripped Guard Cash Box (£350 Hot Cash for 8 seconds before guard picks it back up)
  {
    const ev = mgr.spawnAmbientEventNear('tripped_guard_case', 11520, 12056, map);
    assert.equal(ev.caseTimeRemaining, GUARD_CASE_DURATION_SEC);
    const hotBefore = state.hot;
    // Walk straight onto the dropped case within the 8s window
    mgr.update(0.1, 30, ev.x, ev.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(state.hot, hotBefore + GUARD_CASE_CASH, 'Snatching dropped guard case awards £350 Hot Cash');
    assert.equal(ev.caseGrabbed, true);

    // Verify 8s expiry if Devon doesn't snatch it in time
    const evExpire = mgr.spawnAmbientEventNear('tripped_guard_case', 11520, 12056, map);
    mgr.update(GUARD_CASE_DURATION_SEC + 0.5, 40, evExpire.x + 300, evExpire.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(evExpire.caseTimeRemaining, 0);
    assert.equal(evExpire.resolved, true, 'Guard must pick case back up after 8 seconds');
  }

  // (9 & 10) Bonus encounters: Dropped Kebab Fox Scrap + Dodgy Ticket Tout
  {
    const evKebab = mgr.spawnAmbientEventNear('dropped_kebab_scrap', 11520, 12056, map);
    const hotBefore = state.hot;
    mgr.update(0.1, 45, evKebab.x + 12, evKebab.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(state.hot, hotBefore + 35, 'Shooing kebab foxes awards £35 loose note');

    const evTout = mgr.spawnAmbientEventNear('dodgy_ticket_tout', 11520, 12056, map);
    const tout = evTout.entities[0];
    const bankedBefore = state.banked;
    const hotBeforeTout = state.hot;
    mgr.update(0.05, 46, tout.x + 14, tout.y, 0, 0, 'onfoot', state.stars, 0, map, [], cbs);
    assert.equal(mgr.activeContextAction?.kind, 'tout_ticket_flip');
    assert.equal(
      mgr.triggerContextAction(tout.x + 14, tout.y, 0, 'onfoot', state.stars, map, [], cbs),
      true
    );
    assert.ok(
      state.banked + state.hot > bankedBefore + hotBeforeTout,
      'Ticket tout flip must yield positive cash profit'
    );
  }
}

// ---------------------------------------------------------------------------
// 12. Rough Sleepers Strictly on Pavement (Never on Roads) + Pervasive Non-House Graffiti & Gritty Shopfronts
// ---------------------------------------------------------------------------
{
  const mgr = new LondonLifeManager();
  mgr.reset(map);

  // Every single rough sleeper must be strictly OFF all road asphalt, intersections, roundabouts & open viaduct road arches
  assert.ok(mgr.sleepers.length >= 10, 'Expected >= 10 rough sleepers on map');
  for (const s of mgr.sleepers) {
    assert.equal(
      isPointOnStreetRoadway(s.x, s.y, map, 20),
      false,
      `Rough sleeper #${s.id} at (${s.x}, ${s.y}) must NOT be on road asphalt`
    );
    assert.equal(
      isValidPavementCampSpot(s.x, s.y, map, 20),
      true,
      `Rough sleeper #${s.id} at (${s.x}, ${s.y}) must sit strictly on valid pavement`
    );
  }

  // Every burn barrel must also sit strictly on pavement, never on active roads
  for (const bb of mgr.burnBarrels) {
    assert.equal(
      isPointOnStreetRoadway(bb.x, bb.y, map, 16),
      false,
      `Burn barrel #${bb.id} at (${bb.x}, ${bb.y}) must NOT be on road asphalt`
    );
  }

  // Snapping a deliberate middle-of-road coordinate moves it cleanly off the road onto pavement
  const snappedFromRoad = snapSleeperToPavement(12090, 12090, map);
  assert.equal(isPointOnStreetRoadway(snappedFromRoad.x, snappedFromRoad.y, map, 20), false);
  assert.equal(isValidPavementCampSpot(snappedFromRoad.x, snappedFromRoad.y, map, 20), true);

  // Graffiti must appear on EVERY estate, shop, bin shed, garage, industrial & container wall, and NEVER on houses (`brick_terrace`)
  const houses = map.buildings.filter((b) => b.style === 'brick_terrace');
  const estates = map.buildings.filter(
    (b) => b.style === 'balcony_estate' || b.style === 'brutalist_estate' || b.style === 'brick_estate'
  );
  const shops = map.buildings.filter((b) => b.style === 'highstreet_shop');
  assert.ok(houses.length > 0 && estates.length > 0 && shops.length > 0);

  for (const h of houses) {
    assert.equal(shouldBuildingHaveWallGraffiti(h), false, 'Residential terraced houses must NOT have graffiti');
  }
  for (const e of estates) {
    assert.equal(shouldBuildingHaveWallGraffiti(e), true, 'Every council estate wall must have graffiti');
  }
  for (const sh of shops) {
    assert.equal(shouldBuildingHaveWallGraffiti(sh), true, 'Every shop wall must have graffiti');
  }

  // Shopfront condition mix: ~half closed shutters + smashed windows + boarded-up plywood windows
  let shutteredCount = 0;
  let smashedCount = 0;
  let boardedCount = 0;
  for (const sh of shops) {
    const cond = getShopfrontCondition(sh);
    if (cond === 'closed_shutter') shutteredCount++;
    else if (cond === 'smashed_windows') smashedCount++;
    else if (cond === 'boarded_wood') boardedCount++;
  }
  const shutterRatio = shutteredCount / shops.length;
  assert.ok(
    shutterRatio >= 0.4 && shutterRatio <= 0.6,
    `Roughly half of shops must have closed shutters (got ${(shutterRatio * 100).toFixed(1)}%)`
  );
  assert.ok(smashedCount >= 4, `Expected multiple shops with smashed windows (got ${smashedCount})`);
  assert.ok(boardedCount >= 4, `Expected multiple shops with wood boards replacing windows (got ${boardedCount})`);
}

console.log('ALL LONDON LIFE, STINKY HOMELESS GUY, FIENDS, RANDOM EVENTS & JUNK MARKET TESTS PASSED!');
