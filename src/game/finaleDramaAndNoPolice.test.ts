import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { isFinalePoliceSuppressed } from './storyEngine';
import { InteriorManager, InteriorCallbacks, InteriorPlayerContext } from './interiors';

function makePlayerCtx(hp = 100): InteriorPlayerContext {
  return {
    hp,
    maxHp: 100,
    bankedCash: 1000,
    hotCash: 0,
    sprintStamina: 100,
    equippedMachete: 'tactical',
    stashedMachetes: [],
    headwear: 'none',
    outfitId: 'default',
    ownedOutfits: ['default'],
    weaponDrawn: true,
    storyCompleted: false,
  };
}

function makeCallbacks(onDamage?: (dmg: number) => void): InteriorCallbacks {
  return {
    onSpendCash: () => true,
    onHealPlayer: () => {},
    onRestoreSprintStamina: () => {},
    onGrantHotCash: () => {},
    onTriggerPoliceCall999: () => {},
    onShopRobbedExit: () => {},
    onRestAndHeal: () => {},
    onCycleHeadwear: () => 'none',
    onStashOrEquipLocker: () => {},
    onLaunderHotCash: () => {},
    onDrawWeaponInside: () => {},
    onToast: () => {},
    onPlayCashSfx: () => {},
    onPlayAlarmSfx: () => {},
    onPlayImpactSfx: () => {},
    onPlayBladeSlashSfx: () => {},
    onPlayBladeClashSfx: () => {},
    onDamagePlayerInside: onDamage,
    onDrezDefeated: () => {},
  };
}

describe('Mission 10 Finale — No Police & Dramatic Blocking Sword Duel', () => {
  it('completely suppresses police during Mission 10 Finale and inside drez_hideout only', () => {
    assert.equal(isFinalePoliceSuppressed(9, null), true);
    assert.equal(isFinalePoliceSuppressed(null, 'drez_hideout'), true);
    assert.equal(isFinalePoliceSuppressed(9, 'drez_hideout'), true);
    assert.equal(isFinalePoliceSuppressed(0, null), false);
    assert.equal(isFinalePoliceSuppressed(8, null), false);
    assert.equal(isFinalePoliceSuppressed(null, null), false);
    assert.equal(isFinalePoliceSuppressed(null, 'supermarket'), false);
  });

  it('runs dramatic steel-on-steel blade clashes, Perfect Parry stagger + Golden Riposte, and solid blocking', () => {
    const mgr = new InteriorManager();
    mgr.enter(
      'drez_hideout',
      { x: 15200, y: 12214, angle: 0 },
      { shopId: 'drez_hideout', shopName: "DREZ'S STASH HOUSE" }
    );
    assert.ok(mgr.drezBoss, 'Drez boss must be initialized inside hideout');

    // Move Devon directly in front of Drez while Drez holds his active guard
    mgr.px = mgr.drezBoss.x;
    mgr.py = mgr.drezBoss.y + 52;
    mgr.drezBoss.angle = Math.PI / 2; // facing Devon directly
    mgr.drezBoss.state = 'guard';
    mgr.drezBoss.parryWindow = 0.9;
    mgr.drezBoss.guardBlocksLeft = 2;

    const player = makePlayerCtx(100);
    let damageTaken = 0;
    const cb = makeCallbacks((d) => {
      damageTaken += d;
    });

    // 1. Slashing into Drez's active guard triggers a dramatic BLADE CLASH & telegraphed counter windup
    mgr.update(
      0.016,
      { moveX: 0, moveY: 0, sprint: false, attackPressed: true, block: false },
      player,
      cb
    );
    assert.ok(mgr.hitstopTimer > 0, 'Blade clash should trigger cinematic hitstop freeze');
    assert.ok(mgr.duelShake > 0, 'Blade clash should trigger camera shake');
    assert.equal(mgr.drezBoss.state, 'windup', 'Drez should counter-windup after deflecting strike');
    const snapWindup = mgr.getHudSnapshot(player);
    assert.equal(snapWindup?.drezBoss?.windupAlert, true, 'HUD should pulse PARRY/BLOCK cue during windup');

    // Clear hitstop, then put Drez into active slash mid-swing as Devon taps BLOCK for a Perfect Parry
    mgr.hitstopTimer = 0;
    mgr.px = mgr.drezBoss.x;
    mgr.py = mgr.drezBoss.y + 46;
    mgr.drezBoss.state = 'slash';
    mgr.drezBoss.stateTimer = 0.15;
    mgr.drezBoss.didHitThisSwing = false;
    mgr.devonSlashTimer = 0;
    mgr.devonBlocking = false;
    mgr.devonBlockHoldSec = 0;

    mgr.update(
      0.016,
      { moveX: 0, moveY: 0, sprint: false, attackPressed: false, block: true },
      player,
      cb
    );
    assert.equal(damageTaken, 0, 'Perfect Parry must negate 100% of incoming damage');
    assert.equal(mgr.drezBoss.state, 'recover', 'Perfect Parry must stagger Drez into recover');
    assert.equal(mgr.drezBoss.parryStaggered, true);
    assert.equal(mgr.devonRiposteReady, true, 'Perfect Parry must arm Golden Riposte');
    assert.ok(mgr.devonCounterWindow > 0.8);

    // 3. Steady holding block (> 0.45s) absorbs ~88% damage (only 2-3 chip) and arms Guard Counter
    mgr.hitstopTimer = 0;
    mgr.devonCounterWindow = 0;
    mgr.devonRiposteReady = false;
    mgr.devonBlocking = true;
    mgr.devonBlockHoldSec = 0.65;
    mgr.drezBoss.state = 'slash';
    mgr.drezBoss.heavyAttack = false;
    mgr.drezBoss.stateTimer = 0.15;
    mgr.drezBoss.didHitThisSwing = false;
    mgr.px = mgr.drezBoss.x;
    mgr.py = mgr.drezBoss.y + 44;

    mgr.update(
      0.016,
      { moveX: 0, moveY: 0, sprint: false, attackPressed: false, block: true },
      player,
      cb
    );
    assert.equal(damageTaken, 2, 'Steady block must absorb ~88% damage (2 chip dmg)');
    assert.ok(mgr.devonCounterWindow > 0.5, 'Steady block must arm Guard Counter window');
  });
});
