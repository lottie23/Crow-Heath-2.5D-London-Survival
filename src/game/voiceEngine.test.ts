import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getActiveVoiceRunId,
  getLastTriggeredSfxKind,
  playBurnerPhoneChirp,
  playCommsPrefixSfx,
  playDialogueTypewriterTick,
  playPoliceRadioSquelch,
  playStreetChatterBlip,
  resetSpeechCooldownForTest,
  resolvePersonaTickTone,
  setSpeechMuted,
  SPEECH_COOLDOWN_MS,
  speakBriefingLine,
  speakLine,
  stopSpeech,
} from './voiceEngine';

test('story characters each get distinct arcade typewriter tick frequencies and waveforms', () => {
  const marcia = resolvePersonaTickTone('MARCIA');
  const devon = resolvePersonaTickTone('DEVON');
  const kieran = resolvePersonaTickTone('KIERAN');
  const ray = resolvePersonaTickTone('RAY');
  const drez = resolvePersonaTickTone('DREZ');
  const mercer = resolvePersonaTickTone('MERCER');

  const freqs = new Set([
    marcia.baseFreqHz,
    devon.baseFreqHz,
    kieran.baseFreqHz,
    ray.baseFreqHz,
    drez.baseFreqHz,
    mercer.baseFreqHz,
  ]);
  assert.equal(freqs.size, 6, 'All 6 story characters should have distinct typewriter tick pitches');
  assert.ok(marcia.baseFreqHz > devon.baseFreqHz, 'Marcia tone should be warmer/higher than Devon');
  assert.ok(drez.baseFreqHz < ray.baseFreqHz, 'Drez boss tone should be deeper than Ray');
  assert.ok(mercer.wave === 'sawtooth', 'Mercer/Met tone should have clipped radio timbre');
});

test('arguing street pedestrians get deterministically separated bubble blip pitches', () => {
  for (let id = 1; id <= 40; id++) {
    const partner = id + 100;
    const pedA = resolvePersonaTickTone('civilian', id, partner);
    const pedB = resolvePersonaTickTone('civilian', partner, id);
    assert.notEqual(
      pedA.baseFreqHz,
      pedB.baseFreqHz,
      `Chatting pedestrians ${id} and ${partner} should use distinct bubble blip pitches`
    );
  }
});

test('speakLine routes police comms to radio squelch, mid-mission calls to burner chirp, cutscenes to typewriter tick, and never touches speechSynthesis', () => {
  resetSpeechCooldownForTest();

  // Simulate a global window with a speechSynthesis spy to guarantee ZERO TTS calls ever fire
  let ttsCalls = 0;
  const prevWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: {
      speak: () => {
        ttsCalls += 1;
      },
      cancel: () => {
        ttsCalls += 1;
      },
      getVoices: () => {
        ttsCalls += 1;
        return [];
      },
    },
  };

  try {
    // Met Police radio comms -> police_radio static squelch
    assert.equal(
      speakLine('All Trident units — suspect fleeing!', 'MERCER', { mode: 'police_radio', urgent: true }),
      true
    );
    assert.equal(getLastTriggeredSfxKind(), 'police_radio');

    // Mid-mission burner-phone call -> phone_call chirp
    assert.equal(
      speakLine('Yo D, pull up to the arches!', 'KIERAN', { mode: 'phone_call', urgent: true }),
      true
    );
    assert.equal(getLastTriggeredSfxKind(), 'phone_call');

    // Mission briefing helper -> phone_call chirp
    assert.equal(speakBriefingLine('Clear all 3 corners on Moorland.'), true);
    assert.equal(getLastTriggeredSfxKind(), 'phone_call');

    // Cutscene dialogue -> arcade typewriter tick
    assert.equal(speakLine("Mum, I've got the money sorted.", 'DEVON', { urgent: true }), true);
    assert.equal(getLastTriggeredSfxKind(), 'typewriter');

    // Street pedestrian chatter -> subtle street bubble blip with 5s cooldown
    resetSpeechCooldownForTest();
    assert.equal(
      speakLine('Watch where you walking bruv!', 'civilian', { urgent: false, npcId: 7, nowMs: 20000 }),
      true
    );
    assert.equal(getLastTriggeredSfxKind(), 'street_blip');
    assert.equal(
      speakLine('Blocked inside cooldown', 'civilian', { urgent: false, npcId: 8, nowMs: 22000 }),
      false
    );
    assert.equal(
      speakLine('Allowed after cooldown', 'civilian', {
        urgent: false,
        npcId: 8,
        nowMs: 20000 + SPEECH_COOLDOWN_MS + 50,
      }),
      true
    );

    // Police persona even in normal mode triggers radio squelch
    assert.equal(
      speakLine('Met Police! Stop right there!', 'police', {
        urgent: true,
        nowMs: 20000 + SPEECH_COOLDOWN_MS * 2,
      }),
      true
    );
    assert.equal(getLastTriggeredSfxKind(), 'police_radio');

    stopSpeech();
    assert.equal(ttsCalls, 0, 'window.speechSynthesis must NEVER be called');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test('stopSpeech advances cancellation run token and mute blocks all dialogue & comms Web Audio SFX', () => {
  resetSpeechCooldownForTest();
  const idBefore = getActiveVoiceRunId();
  stopSpeech();
  assert.ok(getActiveVoiceRunId() > idBefore, 'stopSpeech must advance speechRunId cleanly');

  setSpeechMuted(true);
  assert.equal(speakLine("Can't play while muted", 'DEVON', { urgent: true }), false);
  assert.equal(playDialogueTypewriterTick('DEVON', 4), false);
  assert.equal(playPoliceRadioSquelch(), false);
  assert.equal(playBurnerPhoneChirp(), false);
  assert.equal(playStreetChatterBlip('civilian', 1), false);
  assert.equal(playCommsPrefixSfx('police_radio'), false);
  assert.equal(playCommsPrefixSfx('phone_call'), false);
  setSpeechMuted(false);
});
