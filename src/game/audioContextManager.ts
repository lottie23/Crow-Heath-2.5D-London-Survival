/**
 * Shared Web AudioContext manager for CROW HEATH.
 * Ensures a single AudioContext is created and reliably resumed on every
 * touchstart, pointerdown, and keydown event across iOS Safari and Chrome.
 */

let sharedCtx: AudioContext | null = null;
let listenersBound = false;

export const ESTATE_DRILL_RADIUS_PX = 750;
export const ESTATE_DRILL_LOWPASS_HZ = 380;
export const TRAIN_AUDIO_RADIUS_PX = 720;

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function unlockSharedAudioContext(): AudioContext | null {
  bindGlobalAudioUnlockListeners();
  const ctx = getSharedAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function bindGlobalAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || listenersBound) return;
  listenersBound = true;
  const resumeNow = () => {
    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('touchstart', resumeNow, { passive: true });
  window.addEventListener('pointerdown', resumeNow, { passive: true });
  window.addEventListener('keydown', resumeNow, { passive: true });
}

/**
 * Pure spatial proximity falloff (0..1) for muffled UK drill emanating from council estates
 * and parked tuned cars within 750px.
 */
export function computeEstateDrillProximityGain(
  distPx: number,
  maxRadiusPx = ESTATE_DRILL_RADIUS_PX
): number {
  if (!Number.isFinite(distPx) || distPx >= maxRadiusPx) return 0;
  if (distPx <= 90) return 1;
  const t = 1 - (distPx - 90) / (maxRadiusPx - 90);
  return Math.max(0, Math.min(1, t * t));
}

/**
 * Pure spatial proximity falloff (0..1) for passing Southern 4-car commuter trains.
 */
export function computeTrainProximityGain(
  distPx: number,
  maxRadiusPx = TRAIN_AUDIO_RADIUS_PX
): number {
  if (!Number.isFinite(distPx) || distPx >= maxRadiusPx) return 0;
  if (distPx <= 110) return 1;
  const t = 1 - (distPx - 110) / (maxRadiusPx - 110);
  return Math.max(0, Math.min(1, t * t));
}
