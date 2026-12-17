import assert from 'node:assert/strict';
import { createDefaultSaveData, getFearRobberyConfig } from './growAndPry';
import {
  computeCrowbarTimeMultiplier,
  cycleRadioStationId,
  EVASION_CLEAR_SEC,
  getRadioStationInfo,
  getStreetRank,
  normalizeCareerStats,
  purchaseCrowbar,
  stepWantedEvasion,
} from './releasePolish';
import { CROWBAR_PRICE } from './types';

// 1. Line-of-Sight 50–90s Wanted Star Evasion (scales with wanted level)
{
  // Accumulates cleanly while out of sight
  let timer = 0;
  for (let i = 0; i < 4; i++) {
    const res = stepWantedEvasion(3, false, timer, 1.0);
    assert.equal(res.evading, true);
    assert.equal(res.cleared, false);
    assert.equal(res.duration, 70);
    timer = res.timer;
  }
  assert.equal(timer, 4.0);

  // Being re-spotted immediately resets progress to 0
  const spotted = stepWantedEvasion(3, true, timer, 0.5);
  assert.equal(spotted.timer, 0);
  assert.equal(spotted.progress, 0);
  assert.equal(spotted.evading, false);
  assert.equal(spotted.cleared, false);

  // Staying hidden for full 60s at 2★ clears the Wanted level
  const almostDone = stepWantedEvasion(2, false, 59.4, 0.4);
  assert.equal(almostDone.evading, true);
  assert.equal(almostDone.cleared, false);

  const cleared = stepWantedEvasion(2, false, almostDone.timer, 0.3);
  assert.equal(cleared.cleared, true);
  assert.equal(cleared.timer, 0);
  assert.equal(EVASION_CLEAR_SEC, 50);
}

// 2. Heavy Steel Crowbar (£150) purchase & 0.5x car-jacking / till-prying speed
{
  const poorSave = { ...createDefaultSaveData(), bankedCash: CROWBAR_PRICE - 10 };
  const failRes = purchaseCrowbar(poorSave);
  assert.equal(failRes.ok, false);
  assert.equal(failRes.nextSave.hasCrowbar, false);

  const richSave = { ...createDefaultSaveData(), bankedCash: 500 };
  const buyRes = purchaseCrowbar(richSave);
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.nextSave.hasCrowbar, true);
  assert.equal(buyRes.nextSave.bankedCash, 500 - CROWBAR_PRICE);

  // Duplicate purchase blocked
  const dupRes = purchaseCrowbar(buyRes.nextSave);
  assert.equal(dupRes.ok, false);

  // Multiplier halves hijack time and doubles till-prying progress per tap
  assert.equal(computeCrowbarTimeMultiplier(false), 1.0);
  assert.equal(computeCrowbarTimeMultiplier(true), 0.5);

  const baseTill = getFearRobberyConfig('rusty', false);
  const crowbarTill = getFearRobberyConfig('rusty', true);
  assert.equal(
    crowbarTill.fearPerTap,
    baseTill.fearPerTap * 2,
    'Crowbar must double till-prying progress per tap (0.5x prying time)'
  );
}

// 3. In-Car Pirate Radio station cycling
{
  assert.equal(getRadioStationInfo('drill_fm').label, '94.8 DRILL FM');
  assert.equal(cycleRadioStationId('drill_fm'), 'garage');
  assert.equal(cycleRadioStationId('garage'), 'dub');
  assert.equal(cycleRadioStationId('dub'), 'off');
  assert.equal(cycleRadioStationId('off'), 'drill_fm');
}

// 4. Phone STATS career normalization & Street Rank progression
{
  const rookie = normalizeCareerStats(undefined, 0);
  assert.equal(getStreetRank(rookie).rank, 'Corner Runner');

  const mid = normalizeCareerStats({
    totalCashEarned: 6000,
    chasesEscaped: 4,
    carsBoosted: 5,
    rivalsDefeated: 10,
  });
  assert.equal(getStreetRank(mid).rank, 'High Road Mover');

  const king = normalizeCareerStats({
    totalCashEarned: 42000,
    chasesEscaped: 15,
    carsBoosted: 12,
    rivalsDefeated: 20,
  });
  const kingRank = getStreetRank(king);
  assert.equal(kingRank.rank, 'King of Crow Heath');
  assert.equal(kingRank.nextRank, null);
  assert.equal(kingRank.progress, 1);
}

console.log('ALL RELEASE POLISH TESTS PASSED!');
