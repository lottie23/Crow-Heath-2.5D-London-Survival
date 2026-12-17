/**
 * CROW HEATH — Pure Web Audio Arcade Dialogue & Comms SFX Engine
 *
 * Replaces all robotic `window.speechSynthesis` browser voices with crisp,
 * subtle procedural Web Audio sound effects while keeping every text speech bubble,
 * portrait dialogue box, and radio/burner-phone popup 100% intact:
 *
 * 1. Arcade Dialogue Typewriter Ticks (`playDialogueTypewriterTick`):
 *    Distinct per-character frequency & waveform profiles for MARCIA, DEVON,
 *    KIERAN, RAY, DREZ, and MERCER synced to CutsceneOverlay's typewriter reveal.
 * 2. Met Police Radio Static Squelch Clicks (`playPoliceRadioSquelch`):
 *    Short bandpass-filtered static burst + handheld radio key-up chirp + tail click.
 * 3. Burner-Phone Notification Chirps (`playBurnerPhoneChirp`):
 *    Subtle dual-tone lowpass notification chime for mid-mission calls & briefings.
 * 4. Ambient Street Chatter Blips (`playStreetChatterBlip`):
 *    Soft, cooldown-throttled speech-bubble pops tuned per street persona & NPC ID.
 */

import { getSharedAudioContext, unlockSharedAudioContext } from './audioContextManager';

export type StoryVoicePersona =
  | 'MARCIA'
  | 'DEVON'
  | 'KIERAN'
  | 'RAY'
  | 'DREZ'
  | 'MERCER'
  | 'DOCTOR';

export type StreetVoicePersona =
  | 'police'
  | 'gang'
  | 'clown'
  | 'vendor'
  | 'fiend'
  | 'busker'
  | 'pensioner'
  | 'briefing'
  | 'civilian'
  | 'preacher';

export type SpeechPersona = StreetVoicePersona | StoryVoicePersona;

export type SpeechAudioMode = 'normal' | 'police_radio' | 'phone_call';

export interface SpeakLineOptions {
  /** Overrides ambient cooldown when true (cutscenes, urgent police/story callouts) */
  urgent?: boolean;
  /** Deterministic NPC identifier for consistent subtle street bubble pitch */
  npcId?: number | string;
  /** Partner NPC identifier so two chatting pedestrians use slightly different tick pitches */
  partnerNpcId?: number | string;
  /** Procedural comms SFX mode ('police_radio' squelch, 'phone_call' chirp, or 'normal' tick) */
  mode?: SpeechAudioMode;
  /** Optional timestamp override for deterministic cooldown testing */
  nowMs?: number;
  /** Optional gain scale (0..1) */
  volume?: number;
}

export interface PersonaTickTone {
  baseFreqHz: number;
  wave: OscillatorType;
  cutoffHz: number;
  durationSec: number;
  gain: number;
}

export const SPEECH_COOLDOWN_MS = 5000;
export const COMMS_SFX_LEAD_MS = 120;

// ============================================================================
// 1. DETERMINISTIC PER-CHARACTER & PER-NPC ARCADE TICK PROFILES
// ============================================================================

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Maps each story character or street NPC persona to a distinct, subtle
 * arcade typewriter/bubble tone so speakers feel immediately recognizable
 * without robotic text-to-speech.
 */
export function resolvePersonaTickTone(
  persona: SpeechPersona,
  npcId?: number | string,
  partnerNpcId?: number | string
): PersonaTickTone {
  switch (persona) {
    case 'MARCIA':
      return { baseFreqHz: 540, wave: 'sine', cutoffHz: 1850, durationSec: 0.026, gain: 0.042 };
    case 'DEVON':
      return { baseFreqHz: 420, wave: 'triangle', cutoffHz: 1650, durationSec: 0.024, gain: 0.042 };
    case 'KIERAN':
      return { baseFreqHz: 495, wave: 'triangle', cutoffHz: 1950, durationSec: 0.022, gain: 0.042 };
    case 'RAY':
      return { baseFreqHz: 305, wave: 'triangle', cutoffHz: 1200, durationSec: 0.028, gain: 0.045 };
    case 'DREZ':
      return { baseFreqHz: 235, wave: 'square', cutoffHz: 880, durationSec: 0.026, gain: 0.032 };
    case 'DOCTOR':
      return { baseFreqHz: 390, wave: 'sine', cutoffHz: 1550, durationSec: 0.025, gain: 0.038 };
    case 'MERCER':
    case 'police':
      return { baseFreqHz: 365, wave: 'sawtooth', cutoffHz: 1450, durationSec: 0.022, gain: 0.03 };
    case 'briefing':
      return { baseFreqHz: 460, wave: 'sine', cutoffHz: 1700, durationSec: 0.024, gain: 0.036 };
    case 'gang': {
      const h = hashString(`gang:${npcId ?? '0'}`);
      return {
        baseFreqHz: 270 + (h % 70),
        wave: 'triangle',
        cutoffHz: 1150,
        durationSec: 0.028,
        gain: 0.034,
      };
    }
    case 'clown':
      return { baseFreqHz: 620, wave: 'sine', cutoffHz: 2100, durationSec: 0.032, gain: 0.034 };
    case 'pensioner':
      return { baseFreqHz: 560, wave: 'sine', cutoffHz: 1750, durationSec: 0.028, gain: 0.03 };
    case 'preacher':
      return { baseFreqHz: 290, wave: 'triangle', cutoffHz: 1200, durationSec: 0.03, gain: 0.032 };
    case 'vendor':
    case 'busker':
    case 'fiend':
    case 'civilian':
    default: {
      const idKey = npcId !== undefined ? String(npcId) : `${persona}_0`;
      const h = hashString(`${persona}:${idKey}`);
      let freq = 340 + (h % 190);
      if (partnerNpcId !== undefined) {
        const partnerKey = String(partnerNpcId);
        const ph = hashString(`${persona}:${partnerKey}`);
        const partnerFreq = 340 + (ph % 190);
        if (Math.abs(freq - partnerFreq) < 48) {
          freq = idKey > partnerKey ? Math.min(590, partnerFreq + 72) : Math.max(290, partnerFreq - 72);
        }
      }
      return {
        baseFreqHz: freq,
        wave: 'sine',
        cutoffHz: 1550,
        durationSec: 0.026,
        gain: 0.028,
      };
    }
  }
}

// ============================================================================
// 2. WEB AUDIO CONTEXT & PROCEDURAL SFX SYNTHESIS
// ============================================================================

let audioUnlocked = false;
let speechMuted = false;
let lastSpeechTimestamp = -Infinity;
let touchListenerBound = false;
let speechRunId = 0;
let activeTimerHandles: ReturnType<typeof setTimeout>[] = [];
let lastSfxKind: 'none' | 'typewriter' | 'police_radio' | 'phone_call' | 'street_blip' = 'none';

function getOrCreateCommsAudioCtx(): AudioContext | null {
  return getSharedAudioContext();
}

function clearScheduledTimers(): void {
  for (let i = 0; i < activeTimerHandles.length; i++) {
    clearTimeout(activeTimerHandles[i]);
  }
  activeTimerHandles = [];
}

/**
 * Plays a crisp, subtle arcade dialogue typewriter tick tuned to the active speaker.
 * Called as characters reveal in CutsceneOverlay (safe no-op when muted or in headless tests).
 */
export function playDialogueTypewriterTick(
  persona: SpeechPersona,
  charIndex = 0,
  volumeScale = 1
): boolean {
  if (speechMuted) return false;
  lastSfxKind = 'typewriter';
  const ctx = getOrCreateCommsAudioCtx();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const tone = resolvePersonaTickTone(persona);
    // Subtle organic pitch contour so rapid typing sounds lively rather than flat
    const jitter = ((charIndex * 17) % 5 - 2) * 9;
    const freq = Math.max(160, tone.baseFreqHz + jitter);

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = tone.wave;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + tone.durationSec);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(tone.cutoffHz, now);

    const peak = Math.max(0.004, Math.min(0.08, tone.gain * volumeScale));
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + tone.durationSec);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + tone.durationSec + 0.006);
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a crisp Met Police handheld radio static squelch click + key-up chirp (~105ms).
 */
export function playPoliceRadioSquelch(): boolean {
  if (speechMuted) return false;
  lastSfxKind = 'police_radio';
  const ctx = getOrCreateCommsAudioCtx();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    // 1. Short bandpass-filtered white-noise static burst
    const sampleCount = Math.floor(ctx.sampleRate * 0.095);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.Q.setValueAtTime(2.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.092);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.098);

    // 2. Crisp Met radio key-up chirp (1.78kHz -> 1.32kHz) + subtle tail squelch click
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1780, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.052);
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.06, now + 0.007);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.068);
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a crisp, muted burner-phone dual-tone notification chirp (~125ms)
 * for mid-mission phone calls and story briefings.
 */
export function playBurnerPhoneChirp(): boolean {
  if (speechMuted) return false;
  lastSfxKind = 'phone_call';
  const ctx = getOrCreateCommsAudioCtx();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(988, now + 0.048);
    osc.frequency.setValueAtTime(1175, now + 0.092);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.009);
    gain.gain.setValueAtTime(0.072, now + 0.048);
    gain.gain.setValueAtTime(0.062, now + 0.092);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a subtle, soft two-note arcade speech-bubble pop for ambient street dialogue
 * (pedestrian banter, vendors, gang taunts, buskers, fiends, clowns).
 */
export function playStreetChatterBlip(
  persona: SpeechPersona,
  npcId?: number | string,
  partnerNpcId?: number | string
): boolean {
  if (speechMuted) return false;
  lastSfxKind = 'street_blip';
  const ctx = getOrCreateCommsAudioCtx();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const tone = resolvePersonaTickTone(persona, npcId, partnerNpcId);
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = tone.wave;
    osc.frequency.setValueAtTime(tone.baseFreqHz, now);
    osc.frequency.setValueAtTime(tone.baseFreqHz * 1.12, now + 0.032);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(tone.cutoffHz, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(tone.gain, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.062);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.068);
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays the procedural comms prefix SFX (`police_radio` squelch click or `phone_call` burner chirp).
 * Respects the HUD mute state.
 */
export function playCommsPrefixSfx(mode: SpeechAudioMode): boolean {
  if (mode === 'normal' || speechMuted) return false;
  if (mode === 'police_radio') return playPoliceRadioSquelch();
  if (mode === 'phone_call') return playBurnerPhoneChirp();
  return false;
}

// ============================================================================
// 3. PUBLIC DIALOGUE AUDIO API (ZERO window.speechSynthesis)
// ============================================================================

export function getActiveVoiceRunId(): number {
  return speechRunId;
}

export function getLastTriggeredSfxKind(): typeof lastSfxKind {
  return lastSfxKind;
}

/**
 * Cancels any pending dialogue audio timers and advances the cancellation run token.
 */
export function stopSpeech(): void {
  speechRunId += 1;
  clearScheduledTimers();
}

/**
 * Unlocks the Web Audio context cleanly on first user interaction.
 */
export function unlockSpeechEngine(): void {
  audioUnlocked = true;
  if (typeof window === 'undefined') return;
  unlockSharedAudioContext();

  if (!touchListenerBound && typeof window.addEventListener === 'function') {
    touchListenerBound = true;
    const onFirstTouch = () => {
      audioUnlocked = true;
      unlockSharedAudioContext();
    };
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    window.addEventListener('pointerdown', onFirstTouch, { passive: true, once: true });
    window.addEventListener('keydown', onFirstTouch, { passive: true, once: true });
  }
}

export function setSpeechMuted(muted: boolean): void {
  speechMuted = muted;
  if (muted) {
    stopSpeech();
  }
}

export function isSpeechMuted(): boolean {
  return speechMuted;
}

export function resetSpeechCooldownForTest(): void {
  lastSpeechTimestamp = -Infinity;
  audioUnlocked = true;
  speechMuted = false;
  lastSfxKind = 'none';
  stopSpeech();
}

/**
 * Triggers the appropriate pure Web Audio cue for a dialogue line or speech bubble
 * without ever invoking `window.speechSynthesis`:
 * - `mode === 'police_radio'` (or `persona === 'police'`): Met Police static squelch click
 * - `mode === 'phone_call'` (or `persona === 'briefing'`): Burner-phone notification chirp
 * - Story characters in normal cutscenes: crisp initial dialogue tick (CutsceneOverlay drives per-letter ticks)
 * - Ambient street NPCs: subtle cooldown-gated speech-bubble pop
 */
export function speakLine(
  text: string,
  persona: SpeechPersona,
  urgentOrOptions: boolean | SpeakLineOptions = false,
  legacyNowMs?: number
): boolean {
  const opts: SpeakLineOptions =
    typeof urgentOrOptions === 'boolean'
      ? { urgent: urgentOrOptions, nowMs: legacyNowMs }
      : urgentOrOptions ?? {};

  const urgent = Boolean(opts.urgent);
  const nowMs = opts.nowMs ?? Date.now();
  const mode: SpeechAudioMode = opts.mode ?? 'normal';

  if (!text || !text.trim() || speechMuted) return false;

  const isStoryChar =
    persona === 'MARCIA' ||
    persona === 'DEVON' ||
    persona === 'KIERAN' ||
    persona === 'RAY' ||
    persona === 'DREZ' ||
    persona === 'MERCER';

  if (!isStoryChar) {
    if (!urgent && nowMs - lastSpeechTimestamp < SPEECH_COOLDOWN_MS) {
      return false;
    }
    if (urgent && nowMs - lastSpeechTimestamp < 1400) {
      return false;
    }
    lastSpeechTimestamp = nowMs;
  }

  if (!audioUnlocked && !isStoryChar && typeof window !== 'undefined') {
    return false;
  }

  stopSpeech();

  if (mode === 'police_radio' || persona === 'police') {
    playPoliceRadioSquelch();
    return true;
  }

  if (mode === 'phone_call' || persona === 'briefing') {
    playBurnerPhoneChirp();
    return true;
  }

  if (isStoryChar) {
    playDialogueTypewriterTick(persona, 0, opts.volume ?? 1);
    return true;
  }

  playStreetChatterBlip(persona, opts.npcId, opts.partnerNpcId);
  return true;
}

export function speakBriefingLine(text: string): boolean {
  return speakLine(text, 'briefing', { urgent: true, mode: 'phone_call' });
}
