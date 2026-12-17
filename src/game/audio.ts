import {
  ESTATE_DRILL_LOWPASS_HZ,
  bindGlobalAudioUnlockListeners,
  getSharedAudioContext,
  unlockSharedAudioContext,
} from './audioContextManager';
import { RadioStationId } from './types';

/**
 * Procedural Web Audio API sound synthesizer — zero external audio URLs.
 * Master volume balanced to 35% so sirens, crashes, melee, and tasers sit cleanly.
 */
const MASTER_VOLUME = 0.35;

/** Strict global 1.0-second cooldown so multi-car bumps/pileups never spam impact SFX. */
export const VEHICLE_IMPACT_SFX_COOLDOWN_MS = 1000;
/** Minimum interval between distant rolling thunder claps during storms. */
export const THUNDER_SFX_COOLDOWN_MS = 8000;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineHarmonicOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenEchoGain: GainNode | null = null;
  private ambSirenOsc: OscillatorNode | null = null;
  private ambSirenGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdVoiceGain: GainNode | null = null;
  private heliGain: GainNode | null = null;
  private heliLfo: OscillatorNode | null = null;
  // Spatial Southern commuter train hum + rhythmic clatter bus
  private trainHumOsc: OscillatorNode | null = null;
  private trainHumGain: GainNode | null = null;
  private trainClatterAccum = 0;
  // Procedural UK Drill (muffled 380Hz estate bus) + Crisp In-Car Pirate Radio bus + Corner Bashment speaker
  private estateDrillFilter: BiquadFilterNode | null = null;
  private estateDrillGain: GainNode | null = null;
  private bashmentFilter: BiquadFilterNode | null = null;
  private bashmentGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private active = false;
  private sirenPhase = 0;
  private ambSirenPhase = 0;

  // Step sequencer state for In-Car Pirate Radio, Muffled Estate UK Drill & Corner Bashment Speaker
  private radioStepAccum = 0;
  private radioStepIndex = 0;
  private drillStepAccum = 0;
  private drillStepIndex = 0;
  private bashmentStepAccum = 0;
  private bashmentStepIndex = 0;
  private radioBeatLevel = 0;
  private lastRadioStation: RadioStationId = 'drill_fm';

  // Cutscene audio isolation & moody procedural score
  private cutsceneMode = false;
  private cutsceneDroneOsc: OscillatorNode | null = null;
  private cutsceneDroneSubOsc: OscillatorNode | null = null;
  private cutsceneDroneGain: GainNode | null = null;
  private cutsceneChordAccum = 0;
  private cutsceneChordStep = 0;
  private lastVehicleImpactAtMs = -VEHICLE_IMPACT_SFX_COOLDOWN_MS;
  private lastThunderAtMs = -THUNDER_SFX_COOLDOWN_MS;

  /**
   * Checks & advances the 8.0-second thunder cooldown so lightning never spams storm rumbles.
   */
  public tryConsumeThunderCooldown(nowMs: number = Date.now()): boolean {
    if (nowMs - this.lastThunderAtMs < THUNDER_SFX_COOLDOWN_MS) {
      return false;
    }
    this.lastThunderAtMs = nowMs;
    return true;
  }

  /**
   * Checks & advances the strict 1.0-second global cooldown for vehicle impact SFX.
   * Exposed for unit testing and collision throttling.
   */
  public tryConsumeVehicleImpactCooldown(nowMs: number = Date.now()): boolean {
    if (nowMs - this.lastVehicleImpactAtMs < VEHICLE_IMPACT_SFX_COOLDOWN_MS) {
      return false;
    }
    this.lastVehicleImpactAtMs = nowMs;
    return true;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getRadioBeatLevel(): number {
    return this.radioBeatLevel;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : MASTER_VOLUME, this.ctx.currentTime, 0.03);
      if (m) {
        this.cutsceneDroneGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      }
    }
    if (m) {
      this.radioBeatLevel = 0;
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Unlocks and initializes shared Web Audio graph on user gesture (touchstart / pointerdown / keydown).
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    bindGlobalAudioUnlockListeners();
    const shared = unlockSharedAudioContext() ?? getSharedAudioContext();
    if (!shared) return;
    if (!this.ctx) {
      this.ctx = shared;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 18;
        limiter.ratio.value = 4;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.16;
        this.masterGain.connect(limiter);
        limiter.connect(this.ctx.destination);
      } else {
        this.masterGain.connect(this.ctx.destination);
      }
      this.setupContinuousLoops();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // 1. Engine rumble (sawtooth + triangle sub + warm exhaust harmonic through throttle-swept lowpass filter)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 1.1;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 28;

    this.engineHarmonicOsc = this.ctx.createOscillator();
    this.engineHarmonicOsc.type = 'sine';
    this.engineHarmonicOsc.frequency.value = 82;
    const harmonicGain = this.ctx.createGain();
    harmonicGain.gain.value = 0.28;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineHarmonicOsc.connect(harmonicGain);
    harmonicGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
    this.engineSubOsc.start();
    this.engineHarmonicOsc.start();

    // 2. Tire drift screech (bandpass filtered white noise buffer)
    const noiseLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = noiseBuf;
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;

    const screechFilter = this.ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1450;
    screechFilter.Q.value = 5.5;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(screechFilter);
    screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    screechSrc.start();

    // 2b. Dynamic South London Rain Ambience loop (softly muffled inside cars or under viaduct arches)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    rainSrc.playbackRate.value = 0.72;
    const rainHp = this.ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 340;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.value = 1850;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainHp);
    rainHp.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    // 3. UK Met Police siren (two-tone / wail hybrid) + Viaduct Arch Reverb/Echo send!
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 900;
    sirenFilter.Q.value = 1.2;

    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);

    // Feedback delay echo bus for echoing sirens under The Viaduct Arches
    const archDelay = this.ctx.createDelay(0.6);
    archDelay.delayTime.value = 0.23;
    const archFeedback = this.ctx.createGain();
    archFeedback.gain.value = 0.42;
    const archTone = this.ctx.createBiquadFilter();
    archTone.type = 'lowpass';
    archTone.frequency.value = 1150;
    this.sirenEchoGain = this.ctx.createGain();
    this.sirenEchoGain.gain.value = 0;
    this.sirenGain.connect(this.sirenEchoGain);
    this.sirenEchoGain.connect(archDelay);
    archDelay.connect(archTone);
    archTone.connect(this.masterGain);
    archTone.connect(archFeedback);
    archFeedback.connect(archDelay);
    this.sirenOsc.start();

    // 3b. London Ambulance Service (LAS) authentic two-tone siren (675Hz / 520Hz)
    this.ambSirenOsc = this.ctx.createOscillator();
    this.ambSirenOsc.type = 'triangle';
    this.ambSirenOsc.frequency.value = 675;
    const ambFilter = this.ctx.createBiquadFilter();
    ambFilter.type = 'bandpass';
    ambFilter.frequency.value = 780;
    ambFilter.Q.value = 1.4;
    this.ambSirenGain = this.ctx.createGain();
    this.ambSirenGain.gain.value = 0;
    this.ambSirenOsc.connect(ambFilter);
    ambFilter.connect(this.ambSirenGain);
    this.ambSirenGain.connect(this.masterGain);
    this.ambSirenGain.connect(this.sirenEchoGain);
    this.ambSirenOsc.start();

    // 3c. Multi-voice London pavement crowd murmur (dual formant noise layers with slow swell LFO)
    const crowdSrcA = this.ctx.createBufferSource();
    crowdSrcA.buffer = noiseBuf;
    crowdSrcA.loop = true;
    const crowdFilterA = this.ctx.createBiquadFilter();
    crowdFilterA.type = 'bandpass';
    crowdFilterA.frequency.value = 440;
    crowdFilterA.Q.value = 1.8;

    const crowdSrcB = this.ctx.createBufferSource();
    crowdSrcB.buffer = noiseBuf;
    crowdSrcB.loop = true;
    crowdSrcB.playbackRate.value = 0.87;
    const crowdFilterB = this.ctx.createBiquadFilter();
    crowdFilterB.type = 'bandpass';
    crowdFilterB.frequency.value = 980;
    crowdFilterB.Q.value = 2.6;

    this.crowdVoiceGain = this.ctx.createGain();
    this.crowdVoiceGain.gain.value = 0.55;
    const crowdLfo = this.ctx.createOscillator();
    crowdLfo.frequency.value = 0.38;
    const crowdLfoDepth = this.ctx.createGain();
    crowdLfoDepth.gain.value = 0.22;
    crowdLfo.connect(crowdLfoDepth);
    crowdLfoDepth.connect(this.crowdVoiceGain.gain);
    crowdLfo.start();

    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    crowdSrcA.connect(crowdFilterA);
    crowdFilterA.connect(this.crowdVoiceGain);
    crowdSrcB.connect(crowdFilterB);
    crowdFilterB.connect(this.crowdVoiceGain);
    this.crowdVoiceGain.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    crowdSrcA.start();
    crowdSrcB.start();

    // 4. 4-Star Helicopter rhythmic rotor thump
    const heliNoise = this.ctx.createBufferSource();
    heliNoise.buffer = noiseBuf;
    heliNoise.loop = true;
    const heliFilter = this.ctx.createBiquadFilter();
    heliFilter.type = 'lowpass';
    heliFilter.frequency.value = 140;

    const rotorAmp = this.ctx.createGain();
    rotorAmp.gain.value = 0.5;
    this.heliLfo = this.ctx.createOscillator();
    this.heliLfo.frequency.value = 9.5;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.45;
    this.heliLfo.connect(lfoDepth);
    lfoDepth.connect(rotorAmp.gain);
    this.heliLfo.start();

    this.heliGain = this.ctx.createGain();
    this.heliGain.gain.value = 0;
    heliNoise.connect(heliFilter);
    heliFilter.connect(rotorAmp);
    rotorAmp.connect(this.heliGain);
    this.heliGain.connect(this.masterGain);
    heliNoise.start();

    // 5. Spatial Southern 4-Car Commuter Train electric hum bus
    this.trainHumOsc = this.ctx.createOscillator();
    this.trainHumOsc.type = 'sawtooth';
    this.trainHumOsc.frequency.value = 112;
    const trainLp = this.ctx.createBiquadFilter();
    trainLp.type = 'lowpass';
    trainLp.frequency.value = 260;
    this.trainHumGain = this.ctx.createGain();
    this.trainHumGain.gain.value = 0;
    this.trainHumOsc.connect(trainLp);
    trainLp.connect(this.trainHumGain);
    this.trainHumGain.connect(this.masterGain);
    this.trainHumOsc.start();

    // 6. Muffled Council Estate UK Drill bus (~380Hz lowpass filter)
    this.estateDrillFilter = this.ctx.createBiquadFilter();
    this.estateDrillFilter.type = 'lowpass';
    this.estateDrillFilter.frequency.value = ESTATE_DRILL_LOWPASS_HZ;
    this.estateDrillFilter.Q.value = 1.6;
    this.estateDrillGain = this.ctx.createGain();
    this.estateDrillGain.gain.value = 0;
    this.estateDrillFilter.connect(this.estateDrillGain);
    this.estateDrillGain.connect(this.masterGain);

    // 7. Crisp Unfiltered In-Car Pirate Radio bus
    this.radioGain = this.ctx.createGain();
    this.radioGain.gain.value = 0;
    this.radioGain.connect(this.masterGain);

    // 8. Spatial Street Corner Bashment / Dancehall Boombox bus (warm 1850Hz outdoor cabinet tone)
    this.bashmentFilter = this.ctx.createBiquadFilter();
    this.bashmentFilter.type = 'lowpass';
    this.bashmentFilter.frequency.value = 1850;
    this.bashmentFilter.Q.value = 1.1;
    this.bashmentGain = this.ctx.createGain();
    this.bashmentGain.gain.value = 0;
    this.bashmentFilter.connect(this.bashmentGain);
    this.bashmentGain.connect(this.masterGain);

    // 9. Moody procedural cutscene score sub-bass drone (deep F1=43.65Hz + warm C2=65.41Hz lowpass pad)
    const cutsceneFilter = this.ctx.createBiquadFilter();
    cutsceneFilter.type = 'lowpass';
    cutsceneFilter.frequency.value = 185;
    cutsceneFilter.Q.value = 0.8;
    this.cutsceneDroneGain = this.ctx.createGain();
    this.cutsceneDroneGain.gain.value = 0;

    this.cutsceneDroneOsc = this.ctx.createOscillator();
    this.cutsceneDroneOsc.type = 'triangle';
    this.cutsceneDroneOsc.frequency.value = 65.41;

    this.cutsceneDroneSubOsc = this.ctx.createOscillator();
    this.cutsceneDroneSubOsc.type = 'sine';
    this.cutsceneDroneSubOsc.frequency.value = 43.65;

    this.cutsceneDroneOsc.connect(cutsceneFilter);
    this.cutsceneDroneSubOsc.connect(cutsceneFilter);
    cutsceneFilter.connect(this.cutsceneDroneGain);
    this.cutsceneDroneGain.connect(this.masterGain);
    this.cutsceneDroneOsc.start();
    this.cutsceneDroneSubOsc.start();
  }

  public isCutsceneMode(): boolean {
    return this.cutsceneMode;
  }

  /**
   * Immediately mutes all outdoor continuous world loops (sirens, engines, screech, crowd,
   * bashment, drill, helicopter, train, radio) when a story cutscene opens, and enables the
   * subtle moody cutscene score. Restores cleanly when setCutsceneMode(false) is called.
   */
  public setCutsceneMode(active: boolean): void {
    if (this.cutsceneMode === active) return;
    this.cutsceneMode = active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.03);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.03);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.04);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.03);
      this.sirenEchoGain?.gain.setTargetAtTime(0, now, 0.03);
      this.ambSirenGain?.gain.setTargetAtTime(0, now, 0.03);
      this.crowdGain?.gain.setTargetAtTime(0, now, 0.04);
      this.heliGain?.gain.setTargetAtTime(0, now, 0.03);
      this.trainHumGain?.gain.setTargetAtTime(0, now, 0.03);
      this.estateDrillGain?.gain.setTargetAtTime(0, now, 0.04);
      this.bashmentGain?.gain.setTargetAtTime(0, now, 0.04);
      this.radioGain?.gain.setTargetAtTime(0, now, 0.03);
      this.radioBeatLevel = 0;
      this.cutsceneChordAccum = 2.15;
      this.cutsceneDroneGain?.gain.setTargetAtTime(this.muted ? 0 : 0.085, now, 0.25);
    } else {
      this.cutsceneDroneGain?.gain.setTargetAtTime(0, now, 0.14);
    }
  }

  /**
   * Advances the subtle moody procedural cutscene score (deep sub-bass drone + sparse dark minor
   * piano/synth chords) underneath story dialogue while respecting the mute toggle.
   */
  public updateCutsceneScore(dt: number): void {
    if (!this.cutsceneMode || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || this.ctx.state !== 'running') {
      this.cutsceneDroneGain?.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    // Keep all outdoor loops strictly silenced while cutscene is active
    this.sirenGain?.gain.setTargetAtTime(0, now, 0.03);
    this.ambSirenGain?.gain.setTargetAtTime(0, now, 0.03);
    this.engineGain?.gain.setTargetAtTime(0, now, 0.03);
    this.rainGain?.gain.setTargetAtTime(0, now, 0.04);
    this.crowdGain?.gain.setTargetAtTime(0, now, 0.04);
    this.bashmentGain?.gain.setTargetAtTime(0, now, 0.04);
    this.cutsceneDroneGain?.gain.setTargetAtTime(0.085, now, 0.22);

    this.cutsceneChordAccum += dt;
    if (this.cutsceneChordAccum >= 2.75) {
      this.cutsceneChordAccum -= 2.75;
      // Sparse dark South London minor progression: Fm9 -> DbMaj7 -> Cm7 -> Eb6/9
      const chords: number[][] = [
        [174.61, 207.65, 261.63, 311.13, 392.0],
        [138.59, 174.61, 207.65, 261.63],
        [130.81, 155.56, 196.0, 233.08],
        [155.56, 196.0, 233.08, 293.66],
      ];
      const roots = [43.65, 34.65, 32.7, 38.89];
      const idx = this.cutsceneChordStep % chords.length;
      this.cutsceneChordStep = (this.cutsceneChordStep + 1) % chords.length;

      this.cutsceneDroneSubOsc?.frequency.setTargetAtTime(roots[idx], now, 0.18);
      this.cutsceneDroneOsc?.frequency.setTargetAtTime(roots[idx] * 1.5, now, 0.18);

      const chord = chords[idx];
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, now);
      lp.frequency.exponentialRampToValueAtTime(340, now + 2.35);

      const padGain = this.ctx.createGain();
      padGain.gain.setValueAtTime(0.001, now);
      padGain.gain.linearRampToValueAtTime(0.042, now + 0.08);
      padGain.gain.exponentialRampToValueAtTime(0.001, now + 2.45);
      lp.connect(padGain);
      padGain.connect(this.masterGain);

      for (let i = 0; i < chord.length; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(chord[i], now + i * 0.045);
        osc.connect(lp);
        osc.start(now + i * 0.045);
        osc.stop(now + 2.5);
      }
    }
  }

  public setLoopsActive(isActive: boolean): void {
    this.active = isActive;
    if (!isActive && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.05);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.06);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
      this.sirenEchoGain?.gain.setTargetAtTime(0, now, 0.05);
      this.ambSirenGain?.gain.setTargetAtTime(0, now, 0.05);
      this.crowdGain?.gain.setTargetAtTime(0, now, 0.08);
      this.heliGain?.gain.setTargetAtTime(0, now, 0.05);
      this.trainHumGain?.gain.setTargetAtTime(0, now, 0.06);
      this.estateDrillGain?.gain.setTargetAtTime(0, now, 0.08);
      this.bashmentGain?.gain.setTargetAtTime(0, now, 0.08);
      this.radioGain?.gain.setTargetAtTime(0, now, 0.06);
      this.cutsceneDroneGain?.gain.setTargetAtTime(0, now, 0.06);
      this.radioBeatLevel = 0;
    }
  }

  /**
   * Called each frame during active gameplay to modulate engine, tire screech,
   * Met Police siren proximity, 4-star helicopter, Southern train hum/clatter,
   * muffled estate UK drill bass (<=750px), and crisp in-car Pirate Radio beats.
   */
  public updateLoops(
    dt: number,
    speedRatio: number,
    drifting: boolean,
    closestCopDist: number,
    wantedStars: number,
    heliActive: boolean,
    onFoot = false,
    crowdDensity = 0,
    underArch = false,
    closestAmbulanceDist = Infinity,
    ridingEbike = false,
    radioStation: RadioStationId = 'off',
    inCarRadioActive = false,
    estateDrillGain = 0,
    trainProximityGain = 0,
    rainIntensity = 0
  ): void {
    // Decay visual equalizer beat pulse smoothly even if audioCtx isn't unlocked yet
    this.radioBeatLevel = Math.max(0, this.radioBeatLevel - dt * 3.4);
    if (this.cutsceneMode) {
      this.radioBeatLevel = 0;
      return;
    }

    if (inCarRadioActive && radioStation !== 'off' && !this.muted) {
      if (radioStation !== this.lastRadioStation) {
        this.lastRadioStation = radioStation;
        this.radioStepAccum = 0;
      }
      const bpm = radioStation === 'drill_fm' ? 142 : radioStation === 'garage' ? 132 : 112;
      const stepDur = 60 / bpm / 4; // 16th-note step
      this.radioStepAccum += dt;
      if (this.radioStepAccum >= stepDur) {
        this.radioStepAccum -= stepDur;
        const step = this.radioStepIndex % 16;
        this.radioStepIndex = (this.radioStepIndex + 1) % 32;
        // Pulse HUD equalizer bars on rhythmic hits even before AudioContext starts
        if (step === 0 || step === 6 || step === 8 || step === 12 || step === 14) {
          this.radioBeatLevel = step === 0 || step === 8 ? 1.0 : 0.72;
        }
        if (this.ctx && this.active && this.radioGain && this.ctx.state === 'running') {
          this.triggerRadioStep(radioStation, step, this.radioStepIndex, this.radioGain);
        }
      }
    } else {
      this.radioBeatLevel = 0;
    }

    if (!this.ctx || !this.active || this.muted) return;
    if (this.ctx.state === 'suspended') {
      return;
    }
    const now = this.ctx.currentTime;

    if (onFoot && !ridingEbike) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.06);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.04);
    } else if (ridingEbike) {
      // Quiet electric hub-motor hum for dockless rental e-bikes (-35% volume)
      this.engineOsc?.frequency.setTargetAtTime(160 + speedRatio * 180, now, 0.05);
      this.engineSubOsc?.frequency.setTargetAtTime(80 + speedRatio * 90, now, 0.05);
      this.engineHarmonicOsc?.frequency.setTargetAtTime(240 + speedRatio * 270, now, 0.05);
      this.engineFilter?.frequency.setTargetAtTime(420 + speedRatio * 340, now, 0.06);
      this.engineGain?.gain.setTargetAtTime(
        speedRatio > 0.05 ? (0.018 + speedRatio * 0.016) * 0.65 : 0,
        now,
        0.06
      );
      this.screechGain?.gain.setTargetAtTime(0, now, 0.04);
    } else {
      const gearMod = (speedRatio * 2.6) % 1;
      const baseFreq = 48 + speedRatio * 96 + gearMod * 24;
      this.engineOsc?.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
      this.engineHarmonicOsc?.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.04);
      this.engineFilter?.frequency.setTargetAtTime(
        220 + speedRatio * 520 + gearMod * 140,
        now,
        0.05
      );
      // Continuous engine hum reduced by 35% so dialogue blips, radio & street SFX sit cleanly
      this.engineGain?.gain.setTargetAtTime((0.065 + speedRatio * 0.09) * 0.65, now, 0.05);

      const screechVol = drifting ? Math.min(0.13, speedRatio * 0.15) : 0;
      this.screechGain?.gain.setTargetAtTime(screechVol, now, 0.04);
    }

    // Dynamic South London Rain Ambience (softly muffled inside a car or under viaduct arches)
    const clampedRain = Math.max(0, Math.min(1, rainIntensity));
    if (clampedRain > 0.04) {
      const sheltered = underArch || (!onFoot && !ridingEbike);
      this.rainFilter?.frequency.setTargetAtTime(sheltered ? 720 : 1950, now, 0.18);
      this.rainGain?.gain.setTargetAtTime(
        clampedRain * (sheltered ? 0.032 : 0.052),
        now,
        0.22
      );
    } else {
      this.rainGain?.gain.setTargetAtTime(0, now, 0.2);
    }

    // Echo send opens wide under The Viaduct Arches so sirens & ambulances reverberate realistically
    this.sirenEchoGain?.gain.setTargetAtTime(underArch ? 0.58 : 0.06, now, 0.12);

    // UK Met Police Siren (balanced level so it sits behind combat & driving cues)
    if (wantedStars > 0 && closestCopDist < 1100) {
      const rate = wantedStars >= 3 ? 2.8 : 1.7;
      this.sirenPhase += dt * rate;
      const hi = Math.floor(this.sirenPhase * 2) % 2 === 0;
      const targetFreq =
        wantedStars >= 3
          ? 680 + Math.sin(this.sirenPhase * Math.PI * 2) * 230
          : hi
          ? 800
          : 610;
      this.sirenOsc?.frequency.setTargetAtTime(targetFreq, now, 0.025);
      const prox = Math.max(0, 1 - closestCopDist / 1100);
      this.sirenGain?.gain.setTargetAtTime(prox * prox * 0.09, now, 0.06);
    } else if (underArch) {
      // Subtle distant echoing London siren under The Viaduct Arches
      this.sirenPhase += dt * 1.1;
      const distantFreq = 640 + Math.sin(this.sirenPhase * Math.PI * 1.6) * 140;
      this.sirenOsc?.frequency.setTargetAtTime(distantFreq, now, 0.04);
      this.sirenGain?.gain.setTargetAtTime(0.012, now, 0.18);
    } else {
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
    }

    // London Ambulance Service (LAS) authentic two-tone siren
    if (closestAmbulanceDist < 1050) {
      this.ambSirenPhase += dt * 1.45;
      const hiTone = Math.floor(this.ambSirenPhase * 2) % 2 === 0;
      this.ambSirenOsc?.frequency.setTargetAtTime(hiTone ? 675 : 520, now, 0.02);
      const prox = Math.max(0, 1 - closestAmbulanceDist / 1050);
      this.ambSirenGain?.gain.setTargetAtTime(prox * prox * 0.085, now, 0.06);
    } else {
      this.ambSirenGain?.gain.setTargetAtTime(0, now, 0.08);
    }

    // Layered London High Street pavement crowd murmur
    const clampedCrowd = Math.max(0, Math.min(1, crowdDensity));
    this.crowdGain?.gain.setTargetAtTime(clampedCrowd * 0.075, now, 0.25);

    // 4-Star Helicopter rotor thump
    this.heliGain?.gain.setTargetAtTime(heliActive ? 0.18 : 0, now, 0.15);

    // Spatial Southern 4-Car Commuter Train electric hum + rhythmic rail track clatter
    const clampedTrain = Math.max(0, Math.min(1, trainProximityGain));
    this.trainHumGain?.gain.setTargetAtTime(clampedTrain * 0.065, now, 0.12);
    if (clampedTrain > 0.04) {
      this.trainClatterAccum += dt;
      if (this.trainClatterAccum >= 0.42) {
        this.trainClatterAccum = 0;
        this.triggerRailClatter(clampedTrain);
      }
    }

    // Crisp In-Car Pirate Radio volume (duck slightly when siren blares right next to Devon)
    const radioTargetGain = inCarRadioActive && radioStation !== 'off' ? 0.24 : 0;
    this.radioGain?.gain.setTargetAtTime(radioTargetGain, now, 0.08);

    // Muffled UK Drill coming from council estate blocks & parked tuned cars (<=750px)
    // Ducks cleanly when Devon's own in-car radio is playing
    const clampedDrill =
      inCarRadioActive && radioStation !== 'off'
        ? 0
        : Math.max(0, Math.min(1, estateDrillGain));
    this.estateDrillGain?.gain.setTargetAtTime(clampedDrill * 0.34, now, 0.18);
    if (clampedDrill > 0.03 && this.estateDrillFilter) {
      const drillStepDur = 60 / 142 / 4; // 142 BPM 16th-note UK Drill grid
      this.drillStepAccum += dt;
      if (this.drillStepAccum >= drillStepDur) {
        this.drillStepAccum -= drillStepDur;
        const dStep = this.drillStepIndex % 16;
        this.drillStepIndex = (this.drillStepIndex + 1) % 32;
        this.triggerRadioStep('drill_fm', dStep, this.drillStepIndex, this.estateDrillFilter);
      }
    }
  }

  /**
   * Spatial procedural Web Audio dancehall / bashment riddim (104 BPM dem-bow + warm dub sub-bass)
   * radiating from the Rastas corner street speaker when Devon walks near (<= 650px).
   */
  public updateBashmentSpeaker(distancePx: number, dt: number): void {
    if (!this.ctx || !this.bashmentGain || !this.bashmentFilter) return;
    const now = this.ctx.currentTime;
    if (
      this.cutsceneMode ||
      !this.active ||
      this.muted ||
      this.ctx.state !== 'running' ||
      !Number.isFinite(distancePx) ||
      distancePx >= 650
    ) {
      this.bashmentGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const prox = Math.max(0, 1 - distancePx / 650);
    const vol = prox * prox * 0.28;
    // Open filter brightness slightly as Devon walks closer to the street speaker
    const cutoff = 620 + prox * 1500;
    this.bashmentFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
    this.bashmentGain.gain.setTargetAtTime(vol, now, 0.07);

    if (vol < 0.004) return;
    const stepDur = 60 / 104 / 4; // 104 BPM 16th-note dancehall riddim grid
    this.bashmentStepAccum += dt;
    if (this.bashmentStepAccum >= stepDur) {
      this.bashmentStepAccum -= stepDur;
      const step = this.bashmentStepIndex % 16;
      this.bashmentStepIndex = (this.bashmentStepIndex + 1) % 32;
      this.triggerBashmentStep(step, this.bashmentStepIndex, this.bashmentFilter);
    }
  }

  private triggerBashmentStep(step: number, barStep: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Classic Dem-Bow Kick (4-on-the-floor punchy bass drum on steps 0, 4, 8, 12)
    if (step === 0 || step === 4 || step === 8 || step === 12) {
      this.playSynthKick(now, dest, 118, 42, 0.13, 0.52);
    }

    // 2. Syncopated Dancehall Dem-Bow Rim/Snare (steps 3, 6, 11, 14)
    if (step === 3 || step === 6 || step === 11 || step === 14) {
      const accent = step === 6 || step === 14 ? 0.28 : 0.22;
      this.playSynthSnare(now, dest, step === 3 || step === 11 ? 1280 : 1720, accent, 0.075);
      // Crisp percussive woodblock / timbale knock layered with snare
      const rim = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      rim.type = 'triangle';
      rim.frequency.setValueAtTime(step === 3 || step === 11 ? 390 : 320, now);
      rim.frequency.exponentialRampToValueAtTime(180, now + 0.032);
      rg.gain.setValueAtTime(0.001, now);
      rg.gain.linearRampToValueAtTime(0.16, now + 0.004);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      rim.connect(rg);
      rg.connect(dest);
      rim.start(now);
      rim.stop(now + 0.05);
    }

    // 3. Light shaker / hat groove on offbeats
    if (step === 2 || step === 6 || step === 10 || step === 14) {
      this.playSynthHat(now, dest, 0.048);
    }

    // 4. Warm Dub / Bashment Sub-Bass (G minor / F roots: G1=49Hz, Bb1=58.27Hz, C2=65.41Hz, F1=43.65Hz)
    if (step === 0 || step === 3 || step === 6 || step === 10 || step === 14) {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      const secondBar = barStep >= 16;
      const freq =
        step === 0
          ? 49.0
          : step === 3
          ? 49.0
          : step === 6
          ? secondBar
            ? 58.27
            : 65.41
          : step === 10
          ? 43.65
          : 55.0;
      sub.frequency.setValueAtTime(freq, now);
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(0.48, now + 0.014);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      sub.connect(sg);
      sg.connect(dest);
      sub.start(now);
      sub.stop(now + 0.27);
    }

    // 5. Offbeat reggae/dancehall skank organ chop on steps 2 & 10
    if (step === 2 || step === 10) {
      const chord = barStep < 16 ? [196.0, 233.08, 293.66] : [174.61, 220.0, 261.63];
      this.playMinorStab(now, dest, chord, 'triangle', 0.075, 0.14);
    }
  }

  private triggerRailClatter(proximity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Double rail-joint clack ("ka-clack")
    [0, 0.095].forEach((offset, idx) => {
      const t = now + offset;
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = this.ctx!.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 480 : 620, t);
      bp.Q.value = 3.2;
      const g = this.ctx!.createGain();
      const vol = proximity * (idx === 0 ? 0.075 : 0.055);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t, Math.random() * 0.8, 0.08);
    });
  }

  private triggerRadioStep(
    station: RadioStationId,
    step: number,
    barStep: number,
    dest: AudioNode
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (station === 'drill_fm') {
      // 142 BPM UK Drill: sliding 808 sub-bass, syncopated snare on step 8 & 14, triplet hats, dark minor piano stabs
      const kickSteps = step === 0 || step === 6 || step === 10;
      if (kickSteps) {
        this.playSynthKick(now, dest, 125, 38, 0.14, 0.52);
      }
      // Sliding 808 glide bass (F1 = 43.65Hz -> Ab1 = 51.9Hz -> C2 = 65.4Hz -> C#2 = 69.3Hz)
      if (step === 0 || step === 6 || step === 11 || step === 14) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const isSecondBar = barStep >= 16;
        const baseF = step === 0 ? 43.65 : step === 6 ? 43.65 : step === 11 ? (isSecondBar ? 58.27 : 51.91) : 65.41;
        osc.frequency.setValueAtTime(baseF, now);
        if (step === 14) {
          // Signature UK Drill 808 octave slide!
          osc.frequency.exponentialRampToValueAtTime(baseF * 1.98, now + 0.14);
          osc.frequency.exponentialRampToValueAtTime(baseF * 1.15, now + 0.24);
        } else if (step === 11) {
          osc.frequency.exponentialRampToValueAtTime(baseF * 0.88, now + 0.16);
        }
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.46, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.28);
      }
      // Syncopated UK Drill snare/rimshot (classic beat 3.5 = step 8 / step 14 bounce)
      if (step === 8 || (barStep >= 16 && step === 13)) {
        this.playSynthSnare(now, dest, 1650, 0.22, 0.09);
      }
      // Crisp counter-rhythm drill hi-hat pattern + fast roll on step 15
      if (step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14 || step === 15) {
        this.playSynthHat(now, dest, step === 15 ? 0.09 : 0.065);
        if (step === 15) {
          this.playSynthHat(now + 0.048, dest, 0.055);
        }
      }
      // Dark minor piano stabs (F minor: F3, Ab3, C4 / Eb3)
      if (step === 0 || step === 10) {
        const chord = step === 0 ? [174.61, 207.65, 261.63] : [155.56, 196.0, 233.08];
        this.playMinorStab(now, dest, chord, 'triangle', 0.075, 0.24);
      }
      return;
    }

    if (station === 'garage') {
      // 132 BPM 2-Step UK Garage: shuffled kick + snappy rim/snare + bouncy sub + warm organ chords
      if (step === 0 || step === 10) {
        this.playSynthKick(now, dest, 138, 46, 0.11, 0.45);
      }
      if (step === 4 || step === 12) {
        this.playSynthSnare(now, dest, 2200, 0.2, 0.075);
      }
      if (step === 2 || step === 6 || step === 7 || step === 10 || step === 14 || step === 15) {
        this.playSynthHat(now, dest, step === 2 || step === 10 ? 0.085 : 0.05);
      }
      // Bouncy UKG sub-bass
      if (step === 0 || step === 3 || step === 10 || step === 13) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const f = step === 0 ? 55 : step === 3 ? 65.4 : step === 10 ? 49 : 61.7;
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.36, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.17);
      }
      // Warm 2-step organ stab on off-beats
      if (step === 3 || step === 11) {
        const chord = barStep < 16 ? [220, 261.63, 329.63] : [196, 246.94, 293.66];
        this.playMinorStab(now, dest, chord, 'sine', 0.08, 0.18);
      }
      return;
    }

    if (station === 'dub') {
      // 112 BPM Heavy Dub / Bassline: half-time kick + crack snare + deep wobbling sub + skank offbeats
      if (step === 0 || step === 10) {
        this.playSynthKick(now, dest, 118, 34, 0.16, 0.5);
      }
      if (step === 8) {
        this.playSynthSnare(now, dest, 1250, 0.25, 0.12);
      }
      if (step % 2 === 0) {
        this.playSynthHat(now, dest, 0.05);
      }
      if (step === 0 || step === 8) {
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const f = step === 0 ? 41.2 : 48.99;
        osc.frequency.setValueAtTime(f, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(140, now);
        lp.frequency.exponentialRampToValueAtTime(420, now + 0.14);
        lp.frequency.exponentialRampToValueAtTime(120, now + 0.34);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.32, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(lp);
        lp.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.38);
      }
      if (step === 4 || step === 12) {
        this.playMinorStab(now, dest, [164.81, 196.0, 246.94], 'triangle', 0.065, 0.12);
      }
    }
  }

  private playSynthKick(
    now: number,
    dest: AudioNode,
    startHz: number,
    endHz: number,
    dur: number,
    gainVal: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private playSynthSnare(
    now: number,
    dest: AudioNode,
    cutoffHz: number,
    gainVal: number,
    dur: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(cutoffHz, now);
    hp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(now, Math.random() * 0.5, dur + 0.01);
  }

  private playSynthHat(now: number, dest: AudioNode, gainVal: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(now, Math.random() * 0.5, 0.04);
  }

  private playMinorStab(
    now: number,
    dest: AudioNode,
    freqs: number[],
    wave: OscillatorType,
    gainVal: number,
    dur: number
  ): void {
    if (!this.ctx) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1350, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    lp.connect(g);
    g.connect(dest);
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }
  }

  public playCashPickup(highValue: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = highValue ? [587.33, 880, 1174.66] : [523.25, 783.99];
    const pitchJitter = 0.96 + Math.random() * 0.08;

    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * pitchJitter, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.2);
    });
  }

  public playImpact(strength: number): void {
    if (!this.ctx || !this.masterGain || this.muted || strength < 0.08) return;
    const now = this.ctx.currentTime;
    const w = Math.min(1, strength);

    // Subtle low-end dull thud (zero harsh sawtooth buzz/beep)
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86 + w * 18, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.1);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    gain.gain.setValueAtTime(0.085 * w, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Subtle, low-volume dull chassis thud on vehicle bumps — strictly throttled by a
   * 1.0-second global cooldown with zero sawtooth beeping, screeching, or metallic smashing.
   */
  public playCarCrashCrunch(strength: number): void {
    if (strength < 0.14) return;
    if (!this.tryConsumeVehicleImpactCooldown()) return;
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const w = Math.min(1, Math.max(0.25, strength));

    const thud = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(72 + w * 12, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.09);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(135, now);
    thudGain.gain.setValueAtTime(0.052 * w, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
    thud.connect(lp);
    lp.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.105);
  }

  /**
   * Dramatic high-speed windshield shatter SFX: sharp impact crack + cascading high-freq safety glass shards.
   */
  public playWindshieldShatter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sharp glass crack snap
    const dur = 0.34;
    const bufLen = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const t = i / bufLen;
      const burst = Math.pow(1 - t, 1.45);
      const sparkle = Math.sin(i * 0.65) > 0.25 ? 1 : 0.45;
      data[i] = (Math.random() * 2 - 1) * burst * sparkle;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);

    // 2. High-pitched cascading glass shard tinkles
    const shardFreqs = [3400, 4250, 2950, 4880, 3720];
    for (let i = 0; i < shardFreqs.length; i++) {
      const delay = i * 0.032;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(shardFreqs[i], now + delay);
      osc.frequency.exponentialRampToValueAtTime(shardFreqs[i] * 0.78, now + delay + 0.075);
      g.gain.setValueAtTime(0.065, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.08);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.085);
    }
  }

  /**
   * Metallic bike/moped crash clatter + tarmac skid scrape when a rider falls off.
   */
  public playBikeCrash(strength = 0.65): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const w = Math.min(1, Math.max(0.25, strength));

    // Metallic frame clatter
    const freqs = [520, 890, 640];
    for (let i = 0; i < freqs.length; i++) {
      const d = i * 0.045;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], now + d);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.48, now + d + 0.11);
      g.gain.setValueAtTime(0.14 * w, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + d);
      osc.stop(now + d + 0.125);
    }

    // Asphalt skid scrape
    const dur = 0.24;
    const bufLen = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2 * w, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playPunch(hit: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // 1. Snappy air/fabric swipe whoosh
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((hit ? 1400 : 1900) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.075);
      bp.Q.value = 1.8;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(hit ? 0.16 : 0.095, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 0.6, 0.085);
    }

    // 2. Weighty sub-body punch thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = hit ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime((hit ? 185 : 275) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(hit ? 46 : 105, now + 0.095);
    g.gain.setValueAtTime(hit ? 0.31 : 0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  public playKick(hit: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((hit ? 950 : 1350) * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.11);
      bp.Q.value = 1.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(hit ? 0.2 : 0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 0.6, 0.13);
    }

    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = hit ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime((hit ? 148 : 215) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.155);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(hit ? 480 : 620, now);
    g.gain.setValueAtTime(hit ? 0.34 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.175);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.185);
  }

  /**
   * Sharp metallic blade slice + heavy impact thud for knife, machete, and crowbar strikes.
   */
  public playBladeSlice(hit: boolean, heavy = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    // 1. Crisp steel air-slice noise burst (reusing shared noiseBuffer when ready for zero GC)
    const sliceDur = heavy ? 0.14 : 0.11;
    const noise = this.ctx.createBufferSource();
    if (this.noiseBuffer) {
      noise.buffer = this.noiseBuffer;
    } else {
      const bufLen = Math.max(1, Math.floor(this.ctx.sampleRate * sliceDur));
      const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        ch[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
      }
      noise.buffer = buf;
    }

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((heavy ? 3200 : 4400) * jitter, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 950 : 1450, now + sliceDur);
    bp.Q.value = 3.2;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(hit ? 0.24 : 0.14, now + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + sliceDur);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now, this.noiseBuffer ? Math.random() * 0.6 : 0, sliceDur + 0.01);

    // 2. Subtle high steel glint ring
    const steel = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    steel.type = 'triangle';
    steel.frequency.setValueAtTime((heavy ? 1180 : 2150) * jitter, now);
    steel.frequency.exponentialRampToValueAtTime(heavy ? 540 : 980, now + 0.085);
    sGain.gain.setValueAtTime(hit ? 0.11 : 0.06, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    steel.connect(sGain);
    sGain.connect(this.masterGain);
    steel.start(now);
    steel.stop(now + 0.095);

    // 3. Heavy body impact thud on contact
    if (hit) {
      const thud = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(heavy ? 128 : 155, now + 0.01);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.15);
      tGain.gain.setValueAtTime(heavy ? 0.36 : 0.29, now + 0.01);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      thud.connect(tGain);
      tGain.connect(this.masterGain);
      thud.start(now + 0.01);
      thud.stop(now + 0.17);
    }
  }

  public playTaserCharge(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.22);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playTaserZap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Rapid electric arc pulses
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(110 + (i % 2) * 55, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  public playCarDoor(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // 1. Crisp metallic door latch click
    const latch = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(720, now);
    latch.frequency.exponentialRampToValueAtTime(260, now + 0.028);
    lg.gain.setValueAtTime(0.08, now);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    latch.connect(lg);
    lg.connect(this.masterGain);
    latch.start(now);
    latch.stop(now + 0.036);

    // 2. Heavy damped car door seal thud
    const t = now + 0.04;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, t);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playSprayLockUp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const dur = 0.45;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2600;
    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.01, now);
    hGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(hGain);
    hGain.connect(this.masterGain);
    src.start(now);

    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.18 + idx * 0.06);
      g.gain.setValueAtTime(0.001, now + 0.18 + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.16, now + 0.2 + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65 + idx * 0.06);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + 0.18 + idx * 0.06);
      osc.stop(now + 0.72 + idx * 0.06);
    });
  }

  public playWantedUp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [330, 440, 622.25].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      g.gain.setValueAtTime(0.09, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.16);
    });
  }

  public playGameOver(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [293.66, 246.94, 196.0, 146.83].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      g.gain.setValueAtTime(0.14, now + idx * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.35);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.38);
    });
  }

  public playGarageUnlock(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      g.gain.setValueAtTime(0.18, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.28);
    });
  }

  /**
   * Crisp two-tone smartphone SMS chime played on WHIPZ curbside delivery or new text.
   */
  public playTextChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1318.51].forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /**
   * Urgent UK shopfront burglar alarm pulses when a shop robbery completes.
   */
  public playShopAlarm(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 1180 : 880, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  /**
   * Sharp double-click flash discharge for UK Gatso yellow speed cameras.
   */
  public playCameraFlash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let f = 0; f < 2; f++) {
      const t = now + f * 0.12;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1950, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.055);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  /**
   * Short clatter / shattering glass SFX when smashing market stalls, bins, trolleys, or bus shelters.
   */
  public playPropSmash(isGlass = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = isGlass ? 0.24 : 0.14;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isGlass ? 'highpass' : 'bandpass';
    filter.frequency.value = isGlass ? 2800 : 720;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isGlass ? 0.22 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Classic mechanical cash register ka-ching for Grow House sales & completed shop robberies.
   */
  public playCashRegister(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [1046.5, 1318.5, 2093];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = idx === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx === 2 ? 0.24 : 0.16, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + (idx === 2 ? 0.35 : 0.14));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /**
   * Punchy intimidation / counter slam SFX when building shopkeeper Fear Meter.
   */
  public playLatchClink(strong = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = strong ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(strong ? 260 : 195, now);
    osc.frequency.exponentialRampToValueAtTime(strong ? 72 : 58, now + 0.11);
    g.gain.setValueAtTime(strong ? 0.24 : 0.19, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Heavy double-barrel Sawn-Off Shotgun blast (booming sub thump + wide buckshot noise burst).
   */
  public playShotgunBlast(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Low chest thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sawtooth';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    thumpGain.gain.setValueAtTime(0.38, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.25);

    // Wide filtered gunpowder crack
    const dur = 0.28;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 1.4);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + dur);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.36, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);

    // Subtle concrete-estate slapback echo tail
    this.playUrbanAlleyEcho(now + 0.085, 0.12, 0.34, 880);
  }

  /**
   * Subtle filtered urban concrete slapback echo for street gunfire realism.
   */
  private playUrbanAlleyEcho(
    startTime: number,
    gainVal: number,
    dur: number,
    cutoffHz: number
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoffHz, startTime);
    lp.frequency.exponentialRampToValueAtTime(220, startTime + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(gainVal, startTime + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(startTime, Math.random() * 0.5, dur + 0.02);
  }

  /**
   * Metallic steel-on-steel blade parry clang when an armed B-Block rival blocks Devon's strike.
   */
  public playBladeClang(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [1680, 2490, 3820];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.88, now + 0.22);
      gain.gain.setValueAtTime(0.16 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  /**
   * Crisp two-stage ka-chk shotgun pump-reload sound signalling the 1.4s reload window.
   */
  public playShotgunPump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const clicks = [0, 0.14];
    for (let c = 0; c < clicks.length; c++) {
      const t = now + clicks[c];
      const dur = 0.065;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 2.0);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(c === 0 ? 1150 : 1650, t);
      bp.Q.setValueAtTime(2.6, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
    }
  }

  /**
   * Sharp crisp WW2 Service Pistol gunshot crack.
   */
  public playPistolShot(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const punch = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    punch.type = 'square';
    punch.frequency.setValueAtTime(320, now);
    punch.frequency.exponentialRampToValueAtTime(64, now + 0.085);
    pGain.gain.setValueAtTime(0.26, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    punch.connect(pGain);
    pGain.connect(this.masterGain);
    punch.start(now);
    punch.stop(now + 0.1);

    const dur = 0.14;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 1.8);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 0.9;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    this.playUrbanAlleyEcho(now + 0.08, 0.085, 0.24, 1050);
  }

  /**
   * Rapid tactical SWAT automatic machine-gun round crack.
   */
  public playMachineGunShot(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240 + Math.random() * 40, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.06);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);

    const dur = 0.085;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 2.0);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 1.1;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Street rival handgun pop (slightly drier/smaller than Devon's heavy WW2 pistol).
   */
  public playEnemyPistolShot(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.07);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);

    const dur = 0.1;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 1.9);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2000;
    filter.Q.value = 1.0;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Subtle low-volume bump thud when traffic brakes/clips during chaos (replaces harsh sawtooth screech).
   */
  public playTireScreechCrash(): void {
    this.playCarCrashCrunch(0.5);
  }

  /**
   * Authentic London red double-decker bus pneumatic air-brake hiss ("pssht!").
   */
  public playBusAirBrake(proximity = 0.7): void {
    if (!this.ctx || !this.masterGain || this.muted || proximity <= 0.08) return;
    const now = this.ctx.currentTime;
    const dur = 0.32;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      const env = i < ch.length * 0.15 ? i / (ch.length * 0.15) : Math.pow(1 - i / ch.length, 1.3);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(4200, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14 * Math.min(1, proximity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Subtle South London tarmac footstep tap synced to Devon's walking/sprinting stride.
   * Layers a crisp wet-tarmac puddle splash when rainIntensity > 0.2.
   */
  public playFootstep(sprinting = false, wetIntensity = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.042;
    const src = this.ctx.createBufferSource();
    if (this.noiseBuffer) {
      src.buffer = this.noiseBuffer;
    } else {
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 2.2);
      }
      src.buffer = buf;
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = sprinting ? 620 + Math.random() * 140 : 460 + Math.random() * 110;
    filter.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.085 : 0.048, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, this.noiseBuffer ? Math.random() * 0.6 : 0, dur + 0.006);

    // Wet tarmac micro-splash during South London rain
    if (wetIntensity > 0.2 && this.noiseBuffer) {
      const wSrc = this.ctx.createBufferSource();
      wSrc.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400 + Math.random() * 600, now);
      const wg = this.ctx.createGain();
      const splashVol = Math.min(1, wetIntensity) * (sprinting ? 0.055 : 0.032);
      wg.gain.setValueAtTime(splashVol, now);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      wSrc.connect(hp);
      hp.connect(wg);
      wg.connect(this.masterGain);
      wSrc.start(now, Math.random() * 0.6, 0.06);
    }
  }

  /**
   * Panicked crowd scream / startled shout burst during street fights or gunfire.
   */
  public playCrowdScream(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 540 + Math.random() * 240;
    for (let v = 0; v < 2; v++) {
      const t = now + v * 0.065;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const pitch = base * (v === 0 ? 1 : 1.18);
      osc.frequency.setValueAtTime(pitch * 0.85, t);
      osc.frequency.linearRampToValueAtTime(pitch * 1.12, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.32);

      filter.type = 'bandpass';
      filter.frequency.value = pitch * 1.5;
      filter.Q.value = 3.2;

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  /**
   * Warm procedural brass trumpet melody note for the High Road street busker.
   */
  public playBuskerTrumpetNote(freq: number, dur = 0.32, proximity = 0.6): void {
    if (!this.ctx || !this.masterGain || this.muted || proximity <= 0.05) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.004, now);

    // Subtle brass vibrato
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    vib.frequency.value = 5.4;
    vibGain.gain.value = 3.5;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);
    vib.start(now);
    vib.stop(now + dur + 0.05);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.linearRampToValueAtTime(2150, now + 0.05);
    filter.frequency.exponentialRampToValueAtTime(1100, now + dur);

    const peak = 0.13 * Math.min(1, proximity);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.035);
    g.gain.setValueAtTime(peak * 0.85, now + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.04);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }

  /**
   * Rapid papery wing-flutter bursts when High Street pigeons scatter into the air.
   */
  public playPigeonScatter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.055;
      const dur = 0.045;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let j = 0; j < ch.length; j++) {
        ch[j] = (Math.random() * 2 - 1) * Math.sin((j / ch.length) * Math.PI);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + i * 180;
      filter.Q.value = 1.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(t);
    }
  }

  /**
   * Electric hair-clipper buzz + snip chime for High Street Barbershop £20 fade trims.
   */
  public playBarberClippers(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(132, now + 0.35);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.44);
    this.playTextChime();
  }

  /**
   * Unsettling squeaky clown horn when the Creepy Street Clown spots Devon.
   */
  public playClownHonk(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [390, 520].forEach((freq, idx) => {
      const t = now + idx * 0.14;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 1.14, t + 0.08);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  /**
   * Dramatic GTA-style car door yank + tarmac scuffle thud when Devon is dragged out of a slow car.
   */
  public playDoorYank(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Metallic latch snap + door swing
    const snap = this.ctx.createOscillator();
    const snapG = this.ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(220, now);
    snap.frequency.exponentialRampToValueAtTime(72, now + 0.09);
    snapG.gain.setValueAtTime(0.24, now);
    snapG.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    snap.connect(snapG);
    snapG.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.12);

    // Tarmac pull-out thud
    const thud = this.ctx.createOscillator();
    const thudG = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(115, now + 0.11);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.32);
    thudG.gain.setValueAtTime(0.28, now + 0.11);
    thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    thud.connect(thudG);
    thudG.connect(this.masterGain);
    thud.start(now + 0.11);
    thud.stop(now + 0.35);
  }

  /**
   * Crisp UK bicycle ring-ring bell for TfL bikes & Met Police cyclists.
   */
  public playBikeBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.11].forEach((delay) => {
      const t = now + delay;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2480, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /**
   * Short dual-tone UK hatchback car horn (400Hz + 500Hz) for honking at street encounters.
   */
  public playCarHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.cutsceneMode) return;
    const now = this.ctx.currentTime;
    [405, 508].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.02);
      g.gain.setValueAtTime(0.085, now + 0.19);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.27);
    });
  }

  /**
   * Snappy metallic *shing* when Devon or an armed rival draws a concealed blade from their jacket/waistband.
   */
  public playBladeDraw(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // High metallic ring slide
    const osc = this.ctx.createOscillator();
    const hp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(4200, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(2850, now + 0.18);
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3200, now);
    hp.Q.value = 4.2;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // Subtle steel scrape noise layer
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const nHp = this.ctx.createBiquadFilter();
      nHp.type = 'highpass';
      nHp.frequency.setValueAtTime(3400, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.08, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(nHp);
      nHp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 0.5, 0.15);
    }
  }

  /**
   * Quiet leather/jacket tuck sound when auto-sheathing blade 5 seconds after combat.
   */
  public playBladeSheathe(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.1);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Blaring street car alarm chirp for the interactive Car Alarm event (proximity-scaled).
   */
  public playCarAlarmBeep(proximity = 1): void {
    if (!this.ctx || !this.masterGain || this.muted || this.cutsceneMode) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.01, Math.min(0.11, proximity * 0.11));
    [820, 1080].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * 0.55, now + 0.01);
      g.gain.setValueAtTime(vol * 0.5, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.2);
    });
  }

  /**
   * Realistic British Gatso roadside speed camera double mechanical shutter click!
   */
  public playGatsoDoubleShutter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((offset) => {
      const t = now + offset;
      if (this.noiseBuffer) {
        const src = this.ctx!.createBufferSource();
        src.buffer = this.noiseBuffer!;
        const bp = this.ctx!.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600, t);
        bp.Q.value = 2.2;
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain!);
        src.start(t, Math.random() * 0.5, 0.06);
      }
      const click = this.ctx!.createOscillator();
      const cg = this.ctx!.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(1400, t);
      click.frequency.exponentialRampToValueAtTime(420, t + 0.03);
      cg.gain.setValueAtTime(0.11, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      click.connect(cg);
      cg.connect(this.masterGain!);
      click.start(t);
      click.stop(t + 0.036);
    });
  }

  /**
   * Heavy wood-splintering door breach kick SFX for bursting into Drez's Blackthorn hideout.
   */
  public playDoorBreach(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Heavy boot sub-thud
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.24);
    tg.gain.setValueAtTime(0.42, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.27);

    // 2. Splintering timber crack noise burst
    const dur = 0.34;
    const bufLen = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const t = i / bufLen;
      const crackle = i % 190 < 42 ? 1.0 : 0.45;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.35) * crackle;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + dur);
    bp.Q.value = 1.25;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.38, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // 3. Latch snap & hinge bang
    const latch = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(620, now + 0.03);
    latch.frequency.exponentialRampToValueAtTime(175, now + 0.16);
    lg.gain.setValueAtTime(0.18, now + 0.03);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    latch.connect(lg);
    lg.connect(this.masterGain);
    latch.start(now + 0.03);
    latch.stop(now + 0.18);
  }

  /**
   * Distant rolling South London thunderstorm rumble synced with storm lightning flashes.
   */
  public playThunderRumble(intensity = 0.7): void {
    if (!this.tryConsumeThunderCooldown()) return;
    if (!this.ctx || !this.masterGain || this.muted || this.cutsceneMode) return;
    const now = this.ctx.currentTime;
    const w = Math.max(0.3, Math.min(1, intensity));

    // 1. Deep sub-bass rolling thunder wave
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(56, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 1.45);
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.2 * w, now + 0.14);
    sg.gain.linearRampToValueAtTime(0.11 * w, now + 0.55);
    sg.gain.linearRampToValueAtTime(0.16 * w, now + 0.82);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.7);

    // 2. Low-pass filtered rolling storm cloud rumble
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260, now);
      lp.frequency.exponentialRampToValueAtTime(95, now + 1.75);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.22 * w, now + 0.1);
      ng.gain.linearRampToValueAtTime(0.12 * w, now + 0.52);
      ng.gain.linearRampToValueAtTime(0.18 * w, now + 0.78);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 0.5, 1.9);
    }
  }

  /**
   * Sharp metallic steel-on-steel parry / mid-fight blade clash ring for the Drez boss duel.
   */
  public playBladeClash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [1840, 2790, 3920, 5240];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = idx === 0 ? 'sawtooth' : idx === 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.86, now + 0.25);
      g.gain.setValueAtTime(idx === 0 ? 0.12 : idx === 3 ? 0.05 : 0.085, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.28);
    });
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3400, now);
      bp.Q.value = 3.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 0.5, 0.13);
    }
  }
}
