import {
  CROWBAR_PRICE,
  DEFAULT_CAREER_STATS,
  PlayerCareerStats,
  RadioStationId,
  SaveData,
} from './types';

export const EVASION_CLEAR_MIN_SEC = 50;
export const EVASION_CLEAR_MAX_SEC = 90;
/** Minimum base evasion search window (1★ = 50s, scaling up to 5★ = 90s). */
export const EVASION_CLEAR_SEC = EVASION_CLEAR_MIN_SEC;

/**
 * Returns the full Met Police search duration (50–90 seconds) scaling with Wanted Level:
 * 1★ = 50s, 2★ = 60s, 3★ = 70s, 4★ = 80s, 5★ = 90s.
 */
export function getWantedEvasionDuration(wantedStars: number): number {
  const clamped = Math.max(1, Math.min(5, Math.round(wantedStars)));
  return EVASION_CLEAR_MIN_SEC + (clamped - 1) * 10;
}

export interface RadioStationInfo {
  id: RadioStationId;
  label: string;
  shortLabel: string;
  accent: string;
  bpm: number;
}

export const RADIO_STATIONS: readonly RadioStationInfo[] = [
  { id: 'drill_fm', label: '94.8 DRILL FM', shortLabel: '94.8 DRILL', accent: '#f59e0b', bpm: 142 },
  { id: 'garage', label: '102.4 UKG FM', shortLabel: '102.4 UKG', accent: '#38bdf8', bpm: 132 },
  { id: 'dub', label: '88.2 DUB FM', shortLabel: '88.2 DUB', accent: '#34d399', bpm: 112 },
  { id: 'off', label: 'RADIO OFF', shortLabel: 'RADIO OFF', accent: '#94a3b8', bpm: 0 },
];

export function getRadioStationInfo(id: RadioStationId): RadioStationInfo {
  return RADIO_STATIONS.find((s) => s.id === id) ?? RADIO_STATIONS[0];
}

export function cycleRadioStationId(current: RadioStationId): RadioStationId {
  const idx = RADIO_STATIONS.findIndex((s) => s.id === current);
  if (idx < 0) return 'drill_fm';
  return RADIO_STATIONS[(idx + 1) % RADIO_STATIONS.length].id;
}

export interface WantedEvasionStepResult {
  timer: number;
  progress: number;
  evading: boolean;
  cleared: boolean;
  duration: number;
  remaining: number;
}

/**
 * Pure 50–90 second Line-of-Sight Wanted Star search/evasion timer:
 * - While wantedStars > 0 and Devon is NOT spotted by any Met unit, foot officer, chopper, or 999 caller,
 *   the timer accumulates towards getWantedEvasionDuration(wantedStars) (50s at 1★ up to 90s at 5★).
 * - The instant ANY officer spots Devon again (isSpotted = true), timer resets cleanly to 0.
 * - Completing the full search window clears the Wanted level (cleared = true).
 */
export function stepWantedEvasion(
  wantedStars: number,
  isSpotted: boolean,
  currentTimer: number,
  dt: number
): WantedEvasionStepResult {
  if (wantedStars <= 0) {
    return { timer: 0, progress: 0, evading: false, cleared: false, duration: 0, remaining: 0 };
  }
  const duration = getWantedEvasionDuration(wantedStars);
  if (isSpotted) {
    return { timer: 0, progress: 0, evading: false, cleared: false, duration, remaining: duration };
  }
  const nextTimer = Math.max(0, currentTimer + Math.max(0, dt));
  if (nextTimer >= duration) {
    return { timer: 0, progress: 1, evading: false, cleared: true, duration, remaining: 0 };
  }
  return {
    timer: nextTimer,
    progress: Math.min(1, nextTimer / duration),
    evading: true,
    cleared: false,
    duration,
    remaining: Math.max(0, duration - nextTimer),
  };
}

/**
 * Tactical Crowbar (£150) halves car-jacking & stash-safe / lock-up prying time.
 */
export function computeCrowbarTimeMultiplier(hasCrowbar: boolean): number {
  return hasCrowbar ? 0.5 : 1.0;
}

export function purchaseCrowbar(save: SaveData): {
  ok: boolean;
  nextSave: SaveData;
  error?: string;
} {
  if (save.hasCrowbar) {
    return { ok: false, nextSave: save, error: 'Crowbar already owned' };
  }
  if (save.bankedCash < CROWBAR_PRICE) {
    return {
      ok: false,
      nextSave: save,
      error: `Need £${CROWBAR_PRICE} Banked Cash to buy the Crowbar`,
    };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      bankedCash: save.bankedCash - CROWBAR_PRICE,
      hasCrowbar: true,
    },
  };
}

export function normalizeCareerStats(
  raw: Partial<PlayerCareerStats> | undefined,
  fallbackCashEarned = 0
): PlayerCareerStats {
  return {
    totalCashEarned: Math.max(
      fallbackCashEarned,
      typeof raw?.totalCashEarned === 'number' && Number.isFinite(raw.totalCashEarned)
        ? Math.floor(raw.totalCashEarned)
        : DEFAULT_CAREER_STATS.totalCashEarned
    ),
    chasesEscaped:
      typeof raw?.chasesEscaped === 'number' && Number.isFinite(raw.chasesEscaped)
        ? Math.max(0, Math.floor(raw.chasesEscaped))
        : 0,
    carsBoosted:
      typeof raw?.carsBoosted === 'number' && Number.isFinite(raw.carsBoosted)
        ? Math.max(0, Math.floor(raw.carsBoosted))
        : 0,
    rivalsDefeated:
      typeof raw?.rivalsDefeated === 'number' && Number.isFinite(raw.rivalsDefeated)
        ? Math.max(0, Math.floor(raw.rivalsDefeated))
        : 0,
  };
}

export interface StreetRankInfo {
  rank: string;
  tierIndex: number;
  score: number;
  nextRank: string | null;
  progress: number;
}

const STREET_RANK_TIERS: ReadonlyArray<{ minScore: number; title: string }> = [
  { minScore: 0, title: 'Corner Runner' },
  { minScore: 1500, title: 'Estate Grafter' },
  { minScore: 5000, title: 'High Road Mover' },
  { minScore: 12000, title: 'Viaduct Plug' },
  { minScore: 25000, title: 'South London Boss' },
  { minScore: 45000, title: 'King of Crow Heath' },
];

/**
 * Computes Devon's Street Rank from lifetime career stats ("Corner Runner" up to "King of Crow Heath").
 */
export function getStreetRank(stats: PlayerCareerStats): StreetRankInfo {
  const score =
    Math.max(0, stats.totalCashEarned) +
    Math.max(0, stats.chasesEscaped) * 350 +
    Math.max(0, stats.carsBoosted) * 220 +
    Math.max(0, stats.rivalsDefeated) * 180;

  let tierIndex = 0;
  for (let i = STREET_RANK_TIERS.length - 1; i >= 0; i--) {
    if (score >= STREET_RANK_TIERS[i].minScore) {
      tierIndex = i;
      break;
    }
  }
  const current = STREET_RANK_TIERS[tierIndex];
  const next = STREET_RANK_TIERS[tierIndex + 1] ?? null;
  const progress = next
    ? Math.max(0, Math.min(1, (score - current.minScore) / (next.minScore - current.minScore)))
    : 1;

  return {
    rank: current.title,
    tierIndex,
    score,
    nextRank: next ? next.title : null,
    progress,
  };
}

export const MINICAB_FARE = 25;
export const HUSTLE_GPS_COLOR = '#a855f7';

export type MinicabDestinationId =
  | 'crow_heath_estate'
  | 'high_street'
  | 'crop_house'
  | 'hospital'
  | 'safe_house'
  | 'jd_store';

export interface MinicabDestination {
  id: MinicabDestinationId;
  label: string;
  district: string;
  subtitle: string;
  minicabAvailable: boolean;
}

export const MINICAB_DESTINATIONS: readonly MinicabDestination[] = [
  {
    id: 'crow_heath_estate',
    label: 'Crow Heath Estate',
    district: 'SE15 · Heron House',
    subtitle: 'Home block & estate courtyard',
    minicabAvailable: true,
  },
  {
    id: 'high_street',
    label: 'Crow Heath High Street',
    district: 'SE15 · Town Centre',
    subtitle: 'Supermarket, Mosque, Chicken & JD',
    minicabAvailable: true,
  },
  {
    id: 'crop_house',
    label: 'Southgate Crop House',
    district: 'SE25 · Southgate Arches',
    subtitle: 'Indoor grow operation & stash',
    minicabAvailable: true,
  },
  {
    id: 'hospital',
    label: 'Crow Heath General Hospital',
    district: 'SE15 · East Road',
    subtitle: 'NHS A&E entrance & ambulance bay',
    minicabAvailable: true,
  },
  {
    id: 'safe_house',
    label: "Devon's Safe House",
    district: 'SE15 · Heron House Flat',
    subtitle: 'Rest, armour, stash & laundering',
    minicabAvailable: true,
  },
  {
    id: 'jd_store',
    label: 'JD Streetwear Store',
    district: 'SE15 · High Street',
    subtitle: 'Tracksuits, windbreakers & puffers',
    minicabAvailable: false,
  },
];

export function resolveMinicabDestinationCoords(
  id: MinicabDestinationId,
  map: {
    safeHouse: { doorX: number; doorY: number };
    supermarket: { entryX: number; entryY: number };
    growHouse: { doorX: number; doorY: number };
    hospital?: { doorX: number; doorY: number };
    jdStore?: { doorX: number; doorY: number };
  }
): { x: number; y: number; label: string; district: string } {
  const meta = MINICAB_DESTINATIONS.find((d) => d.id === id) ?? MINICAB_DESTINATIONS[0];
  if (id === 'crow_heath_estate') {
    return {
      x: map.safeHouse.doorX + 26,
      y: map.safeHouse.doorY + 24,
      label: meta.label,
      district: meta.district,
    };
  }
  if (id === 'high_street') {
    return {
      x: map.supermarket.entryX - 22,
      y: map.supermarket.entryY + 18,
      label: meta.label,
      district: meta.district,
    };
  }
  if (id === 'crop_house') {
    return {
      x: map.growHouse.doorX,
      y: map.growHouse.doorY + 20,
      label: meta.label,
      district: meta.district,
    };
  }
  if (id === 'hospital' && map.hospital) {
    return {
      x: map.hospital.doorX,
      y: map.hospital.doorY - 12,
      label: meta.label,
      district: meta.district,
    };
  }
  if (id === 'jd_store' && map.jdStore) {
    return {
      x: map.jdStore.doorX,
      y: map.jdStore.doorY + 12,
      label: meta.label,
      district: meta.district,
    };
  }
  return {
    x: map.safeHouse.doorX,
    y: map.safeHouse.doorY + 18,
    label: meta.label,
    district: meta.district,
  };
}

/**
 * Prevents duplicate status banners (e.g. ARRESTED, PROCESSED & BAILED, HOSPITALIZED)
 * from stacking simultaneously across interiorHud.statusNote, missionWeaponLossBanner, and toastText.
 */
export function shouldSuppressDuplicateHudBanner(
  candidate: string | null | undefined,
  existingBanners: ReadonlyArray<string | null | undefined>
): boolean {
  if (!candidate || !candidate.trim()) return true;
  const norm = candidate.trim().toUpperCase();
  const keyTag = norm.includes('HOSPITALIZED')
    ? 'HOSPITALIZED'
    : norm.includes('PROCESSED & BAILED') || norm.includes('ARRESTED')
    ? 'ARRESTED_BAILED'
    : null;

  for (let i = 0; i < existingBanners.length; i++) {
    const other = existingBanners[i];
    if (!other || !other.trim()) continue;
    const oNorm = other.trim().toUpperCase();
    if (oNorm === norm) return true;
    if (keyTag === 'HOSPITALIZED' && oNorm.includes('HOSPITALIZED')) return true;
    if (
      keyTag === 'ARRESTED_BAILED' &&
      (oNorm.includes('PROCESSED & BAILED') || oNorm.includes('ARRESTED'))
    ) {
      return true;
    }
  }
  return false;
}


