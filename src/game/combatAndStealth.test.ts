import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MELEE_HITSTOP_SEC,
  MELEE_RECOVERY_SEC,
  MELEE_STRIKE_SEC,
  MELEE_WINDUP_SEC,
  canSeePlayer,
  hasClearLineOfSight,
  segmentIntersectsAABB,
  startCommittedMeleeSwing,
  stepCommittedMeleeSwing,
} from './physics';
import { buildLondonMap } from './mapData';
import {
  CIVILIAN_WITNESS_DIST,
  POLICE_DIRECT_WITNESS_DIST,
  WITNESS_CALL_DURATION,
  evaluatePedestrianCrimeWitness,
  stepWitness999Call,
} from './londonLife';
import { EVASION_CLEAR_SEC, stepWantedEvasion } from './releasePolish';
import { Pedestrian, PlayerFootState } from './types';

function makeFootPlayer(x = 12000, y = 12000): PlayerFootState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 10,
    hp: 100,
    maxHp: 100,
    armor: 0,
    maxArmor: 100,
    equippedMachete: 'rusty',
    underArch: false,
    walkCycle: 0,
    comboStep: 0,
    stunTimer: 0,
    attackTimer: 0,
    attackDuration: 0.12,
    attackCooldown: 0,
    attackType: 'none',
    attackPhase: 'idle',
    attackWindupTimer: 0,
    attackWindupMax: 0,
    attackRecoveryTimer: 0,
    pendingAttackType: 'none',
    attackDidHit: false,
    hasCrowbarEquipped: false,
    hitFlashTimer: 0,
    invulnTimer: 0,
    sprinting: false,
  };
}

function makeWitnessPed(id: number, x: number, y: number): Pedestrian {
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

describe('Weighty Committed Knife & Melee Combat', () => {
  it('enforces 0.11s wind-up, strike execution, and 0.22s recovery (no button-mashing)', () => {
    assert.equal(MELEE_WINDUP_SEC, 0.11);
    assert.equal(MELEE_RECOVERY_SEC, 0.22);
    assert.equal(MELEE_HITSTOP_SEC, 0.03);

    const player = makeFootPlayer();

    // Start committed knife/machete swing (hasWeaponOrCrowbar = true)
    assert.equal(startCommittedMeleeSwing(player, 'punch', true), true);
    assert.equal(player.attackPhase, 'windup');
    assert.equal(player.attackWindupTimer, MELEE_WINDUP_SEC);

    // Button-mashing during wind-up must be rejected
    assert.equal(startCommittedMeleeSwing(player, 'punch', true), false);

    // Mid wind-up: does NOT execute strike yet
    const midWindup = stepCommittedMeleeSwing(player, 0.06);
    assert.equal(midWindup.executeStrike, false);
    assert.equal(player.attackPhase, 'windup');

    // Completing the 0.11s wind-up triggers the strike exactly once
    const strikeTrigger = stepCommittedMeleeSwing(player, 0.06);
    assert.equal(strikeTrigger.executeStrike, true);
    assert.equal(strikeTrigger.strikeType, 'punch');
    assert.equal(player.attackPhase, 'strike');

    // Still cannot spam a second swing during active strike
    assert.equal(startCommittedMeleeSwing(player, 'punch', true), false);

    // Finishing strike enters 0.22s recovery window
    const intoRecovery = stepCommittedMeleeSwing(player, MELEE_STRIKE_SEC + 0.01);
    assert.equal(intoRecovery.executeStrike, false);
    assert.equal(player.attackPhase, 'recovery');
    assert.equal(startCommittedMeleeSwing(player, 'punch', true), false);

    // Finishing recovery returns cleanly to idle and permits the next swing
    stepCommittedMeleeSwing(player, MELEE_RECOVERY_SEC + 0.02);
    assert.equal(player.attackPhase, 'idle');
    assert.equal(startCommittedMeleeSwing(player, 'punch', true), true);
  });
});

describe('Building-Wall Raycast Line-of-Sight & LKP Stealth', () => {
  const map = buildLondonMap();

  it('detects exact 2D segment-vs-AABB intersections', () => {
    assert.equal(segmentIntersectsAABB(50, 130, 220, 130, 100, 100, 80, 60), true);
    assert.equal(segmentIntersectsAABB(50, 50, 220, 50, 100, 100, 80, 60), false);
    assert.equal(segmentIntersectsAABB(140, 20, 140, 200, 100, 100, 80, 60), true);
    assert.equal(segmentIntersectsAABB(10, 10, 90, 90, 100, 100, 80, 60), false);
  });

  it('blocks police vision cleanly through solid estate buildings and allows clear street sightlines', () => {
    const estateBlock = map.buildings.find(
      (b) =>
        (b.style === 'balcony_estate' || b.style === 'brutalist_estate' || b.style === 'brick_estate') &&
        b.w >= 90 &&
        b.h >= 60
    );
    assert.ok(estateBlock, 'Expected solid council estate building on map');

    const westX = estateBlock!.x - 24;
    const eastX = estateBlock!.x + estateBlock!.w + 24;
    const midY = estateBlock!.y + estateBlock!.h * 0.5;

    // Directly across the estate block MUST be occluded
    assert.equal(
      hasClearLineOfSight(westX, midY, eastX, midY, map),
      false,
      'Solid estate building must block raycast LOS'
    );
    assert.equal(
      canSeePlayer(
        { x: westX, y: midY, maxRange: 640 },
        { x: eastX, y: midY },
        map
      ),
      false,
      'Met officer on opposite side of an estate block must NOT see Devon'
    );

    // Clear sightline along open spawn street must return true
    const streetX = map.spawn.x;
    const streetY = map.spawn.y;
    assert.equal(
      canSeePlayer(
        { x: streetX - 100, y: streetY, maxRange: 640 },
        { x: streetX + 100, y: streetY },
        map
      ),
      true,
      'Met officer with unobstructed road sightline within range must see Devon'
    );
  });

  it('blocks helicopter aerial vision when Devon hides under the Viaduct Arches', () => {
    const archX = map.viaduct.arches[0]?.x ?? 12000;
    const archY = map.viaduct.y + map.viaduct.h * 0.5;
    assert.equal(
      canSeePlayer(
        { x: archX + 90, y: archY + 40, maxRange: 520, isHelicopter: true },
        { x: archX, y: archY, underArch: true },
        map
      ),
      false,
      'Police helicopter must lose sight of Devon under Viaduct Arches'
    );
  });

  it('clears Wanted Stars reliably after 50-90s out of sight (scaling by stars) and resets immediately if re-spotted', () => {
    assert.equal(EVASION_CLEAR_SEC, 50);
    const step1 = stepWantedEvasion(3, false, 0, 12.0);
    assert.equal(step1.evading, true);
    assert.equal(step1.cleared, false);
    assert.equal(step1.duration, 70);

    // Re-entering police LOS resets evasion timer
    const spotted = stepWantedEvasion(3, true, step1.timer, 0.1);
    assert.equal(spotted.timer, 0);
    assert.equal(spotted.evading, false);

    // Staying hidden for full 70s at 3★ clears stars
    const hidden = stepWantedEvasion(3, false, 69.8, 0.35);
    assert.equal(hidden.cleared, true);
    assert.equal(hidden.timer, 0);
  });
});

describe('Gang-Fight Rules & 480px Unobstructed 5s Witness Call', () => {
  const map = buildLondonMap();

  it('uses 480px range and 5.0s 999 call timer, and blocks calls through solid estate buildings', () => {
    assert.equal(CIVILIAN_WITNESS_DIST, 480);
    assert.equal(POLICE_DIRECT_WITNESS_DIST, 480);
    assert.equal(WITNESS_CALL_DURATION, 5.0);

    const estateBlock = map.buildings.find(
      (b) =>
        (b.style === 'balcony_estate' || b.style === 'brutalist_estate') &&
        b.w >= 90 &&
        b.h >= 60
    )!;
    const fightX = estateBlock.x - 20;
    const fightY = estateBlock.y + estateBlock.h * 0.5;
    const behindWallPed = makeWitnessPed(77, estateBlock.x + estateBlock.w + 20, fightY);

    // Even though bystander is within 480px, the estate building blocks LOS -> ZERO police heat!
    const occluded = evaluatePedestrianCrimeWitness(
      fightX,
      fightY,
      [],
      [behindWallPed],
      undefined,
      (x1, y1, x2, y2) => hasClearLineOfSight(x1, y1, x2, y2, map)
    );
    assert.equal(occluded.mode, 'no_witness');
    assert.equal(behindWallPed.behavior, 'walking');

    // Bystander on open spawn street within 480px starts 5.0s 999 call
    const openY = map.spawn.y;
    const openPed = makeWitnessPed(78, map.spawn.x + 120, openY);
    const seen = evaluatePedestrianCrimeWitness(
      map.spawn.x - 80,
      openY,
      [],
      [openPed],
      undefined,
      (x1, y1, x2, y2) => hasClearLineOfSight(x1, y1, x2, y2, map)
    );
    assert.equal(seen.mode, 'civilian_calling');
    assert.equal(openPed.call999Timer, 5.0);

    // At 4.5s still calling (interruptible); at 5.1s dispatches Met Police
    assert.equal(stepWitness999Call(openPed, 4.5, map.spawn.x - 80, openY, false), 'calling');
    assert.equal(stepWitness999Call(openPed, 0.6, map.spawn.x - 80, openY, false), 'dispatched');
  });
});
