import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAILOUT_SLOW_MPH,
  BAILOUT_TRIGGER_DIST_PX,
  DEVON_GET_UP_INVULN_SEC,
  GET_UP_DURATION_SEC,
  KNOCKDOWN_MAX_SEC,
  KNOCKDOWN_MIN_SEC,
  NON_FATAL_CAR_BUMP_MAX_MPH,
  pickNpcHeadwear,
  pickRivalChaseCallout,
  RIVAL_CHASE_CALLOUTS,
  RIVAL_PURSUIT_DURATION_SEC,
  RIVAL_PURSUIT_LEASH_PX,
  shouldChaseVehicleBailOut,
  speedPxToMph,
  stepKnockdownRecovery,
  stepOnFootMovement,
  stepRivalFootPursuit,
  triggerKnockdown,
} from './physics';
import { createDefaultSaveData } from './growAndPry';
import type { FootEnemy, PlayerFootState } from './types';

function makeDevonFoot(): PlayerFootState {
  return {
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    angle: 0,
    hp: 100,
    maxHp: 100,
    armor: 0,
    maxArmor: 100,
    equippedMachete: null,
    radius: 12,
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
    headwear: 'none',
    knockdownState: 'standing',
    knockdownTimer: 0,
    knockdownMax: 0,
    getUpTimer: 0,
    getUpMax: 0,
  };
}

function makeRival(overrides: Partial<FootEnemy> = {}): FootEnemy {
  return {
    id: 1,
    kind: 'rival',
    weapon: 'rusty',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    hp: 80,
    maxHp: 80,
    radius: 12,
    homeX: 0,
    homeY: 0,
    aggro: true,
    walkCycle: 0,
    outfitColor: '#111827',
    accentColor: '#dc2626',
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
    pursuitTimer: RIVAL_PURSUIT_DURATION_SEC,
    ...overrides,
  };
}

test('headwear assignment produces authentic directional hats per role & defaults Devon to fade', () => {
  const save = createDefaultSaveData();
  assert.equal(save.devonHeadwear, 'none');

  // Met Police officer -> Sillitoe tartan peaked cap; cyclist -> high-vis cycle helmet
  assert.equal(pickNpcHeadwear('officer', 1), 'police_cap');
  assert.equal(pickNpcHeadwear('cyclist', 1), 'cycle_helmet');
  assert.equal(pickNpcHeadwear('swat', 1), 'none');

  // Street civilians get variety across beanies, forward/backward caps, bucket hats, hoods, or bare head
  const civSet = new Set(Array.from({ length: 24 }, (_, i) => pickNpcHeadwear('civilian', i)));
  assert.ok(civSet.has('beanie'));
  assert.ok(civSet.has('cap_forward'));
  assert.ok(civSet.has('cap_backward'));
  assert.ok(civSet.has('bucket'));
  assert.ok(civSet.has('hood'));

  // B-Block gang members wear ski-masks, black beanies, or dark caps
  const rivalAllowed = new Set(['skimask', 'beanie', 'cap_forward', 'cap_backward']);
  const rivalSeen = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const hw = pickNpcHeadwear('rival', i);
    assert.ok(rivalAllowed.has(hw), `Unexpected rival headwear: ${hw}`);
    rivalSeen.add(hw);
  }
  assert.ok(rivalSeen.has('skimask'));
  assert.ok(rivalSeen.has('beanie'));
});

test('floor knockdown -> push-up recovery state machine prevents Devon stunlock with 0.7s get-up i-frames', () => {
  const devon = makeDevonFoot();

  // Verify speed-to-MPH mapping aligns with < 22 mph non-fatal car bump threshold
  assert.ok(speedPxToMph(100) < NON_FATAL_CAR_BUMP_MAX_MPH);
  assert.ok(speedPxToMph(140) >= NON_FATAL_CAR_BUMP_MAX_MPH);

  // Trigger knockdown and verify duration is clamped to [2.2s, 3.0s]
  const floored = triggerKnockdown(devon, 180, 0, 2.5, true);
  assert.equal(floored, true);
  assert.equal(devon.knockdownState, 'knocked_down');
  assert.ok((devon.knockdownTimer ?? 0) >= KNOCKDOWN_MIN_SEC);
  assert.ok((devon.knockdownTimer ?? 0) <= KNOCKDOWN_MAX_SEC);

  // While floored, movement input cannot override slide/lock
  stepOnFootMovement(devon, 1, 0, true, 0.05);
  assert.equal(devon.sprinting, false);

  // Step through floored phase (dt=0.05s) into push-up recovery
  let enteredGetUp = false;
  for (let i = 0; i < 65; i++) {
    const res = stepKnockdownRecovery(devon, 0.05, true);
    if (res.phase === 'getting_up') {
      enteredGetUp = true;
      assert.equal(devon.knockdownState, 'getting_up');
      assert.equal(devon.getUpTimer, GET_UP_DURATION_SEC);
      assert.ok(devon.invulnTimer >= DEVON_GET_UP_INVULN_SEC);
      break;
    }
  }
  assert.equal(enteredGetUp, true);

  // Attempting to re-knockdown Devon during get-up recovery / i-frames MUST fail (no infinite stunlock!)
  assert.equal(triggerKnockdown(devon, -200, 0, 2.4, true), false);

  // Complete push-up animation back to standing
  let stoodUp = false;
  for (let i = 0; i < 20; i++) {
    const res = stepKnockdownRecovery(devon, 0.05, true);
    if (res.justStoodUp) {
      stoodUp = true;
      assert.equal(devon.knockdownState, 'standing');
      assert.ok(devon.invulnTimer >= DEVON_GET_UP_INVULN_SEC);
      break;
    }
  }
  assert.equal(stoodUp, true);
});

test('chase vehicle bail-out triggers within 260px, when wedged, or below 5 mph and stops when empty', () => {
  // Too far & moving fast -> stays driving
  assert.equal(
    shouldChaseVehicleBailOut({
      activeChase: true,
      distToPlayer: 450,
      speedPx: 220,
      stuckTimer: 0,
      occupantsRemaining: 2,
      bailoutCooldown: 0,
      hasVisual: true,
    }),
    false
  );

  // Pulls within 260px -> doors swing open & occupants hop out!
  assert.equal(
    shouldChaseVehicleBailOut({
      activeChase: true,
      distToPlayer: BAILOUT_TRIGGER_DIST_PX - 15,
      speedPx: 140,
      stuckTimer: 0,
      occupantsRemaining: 2,
      bailoutCooldown: 0,
      hasVisual: true,
    }),
    true
  );

  // Slowed below 5 mph during active chase -> hops out
  assert.equal(
    shouldChaseVehicleBailOut({
      activeChase: true,
      distToPlayer: 320,
      speedPx: (BAILOUT_SLOW_MPH - 1) / 0.19,
      stuckTimer: 0,
      occupantsRemaining: 2,
      bailoutCooldown: 0,
      hasVisual: true,
    }),
    true
  );

  // Blocked / wedged -> hops out
  assert.equal(
    shouldChaseVehicleBailOut({
      activeChase: true,
      distToPlayer: 380,
      speedPx: 120,
      stuckTimer: 0.7,
      occupantsRemaining: 2,
      bailoutCooldown: 0,
      hasVisual: true,
    }),
    true
  );

  // Empty car (0 occupants) -> never bails out again
  assert.equal(
    shouldChaseVehicleBailOut({
      activeChase: true,
      distToPlayer: 120,
      speedPx: 0,
      stuckTimer: 2,
      occupantsRemaining: 0,
      bailoutCooldown: 0,
      hasVisual: true,
    }),
    false
  );
});

test('extended B-Block foot pursuit sustains 1,650px leash & 20s chase with burst sprint and callouts', () => {
  const rival = makeRival();

  // Still aggressively chasing at 1,400px (well past old 280px cutoff!)
  const midChase = stepRivalFootPursuit(rival, 1400, 0.1);
  assert.equal(midChase.stillChasing, true);
  assert.equal(rival.aggro, true);
  assert.ok(midChase.chaseSpeed >= 180, `Expected high sprint speed, got ${midChase.chaseSpeed}`);

  // Burst sprint kicks in to nearly match Devon's 225 px/s sprint
  let sawBurst = false;
  for (let i = 0; i < 40; i++) {
    const step = stepRivalFootPursuit(rival, 280, 0.1);
    if (step.isBurstSprinting && step.chaseSpeed >= 210) sawBurst = true;
  }
  assert.equal(sawBurst, true);
  assert.ok(RIVAL_CHASE_CALLOUTS.includes(pickRivalChaseCallout(3)));

  // Past 1,650px leash -> drops aggro cleanly
  const tooFar = stepRivalFootPursuit(rival, RIVAL_PURSUIT_LEASH_PX + 20, 0.1);
  assert.equal(tooFar.stillChasing, false);
  assert.equal(rival.aggro, false);

  // After 20s sustained chase timer runs out -> drops aggro cleanly
  const timedRival = makeRival({ pursuitTimer: 0.08 });
  const expired = stepRivalFootPursuit(timedRival, 500, 0.1);
  assert.equal(expired.stillChasing, false);
  assert.equal(timedRival.aggro, false);
});
