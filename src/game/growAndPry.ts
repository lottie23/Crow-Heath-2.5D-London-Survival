import {
  CROP_BASE_GROW_SECONDS,
  CROP_LIGHT_UPGRADE_PRICES,
  CROP_MAX_TIER,
  CROP_MIN_GROW_SECONDS,
  CROP_SECURITY_UPGRADE_PRICES,
  CROP_VENT_UPGRADE_PRICES,
  CROP_WATER_THRESHOLD,
  DEFAULT_CAREER_STATS,
  DEFAULT_GROW_HOUSE_STATE,
  DEFAULT_VEHICLE_ID,
  FearRobberyConfig,
  GROW_AUTO_TRIMMER_PRICE,
  GROW_HOUSE_UNLOCK_PRICE,
  GROW_HYDRO_FEED_PRICE,
  GROW_LED_LIGHTS_PRICE,
  GROW_POT_UNLOCK_PRICES,
  GROW_VIP_MIN_PACKS,
  GrowBuyerOffer,
  GrowHouseSaveState,
  GrowHouseZone,
  MacheteId,
  SaveData,
  STARTING_BANKED_CASH,
} from './types';
import { DEFAULT_STORY_SAVE_STATE } from './storyEngine';

export type GrowUpgradeId = 'ledLights' | 'hydroFeed' | 'autoTrimmer';
export type CropTierUpgradeKind = 'light' | 'vent' | 'security';

export const CROP_BASE_HOT_CASH = 450;
export const CROP_MAX_HOT_CASH = 1100;

function safeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampTier(value: unknown, fallback = 0): number {
  const n = Math.floor(safeFinite(value, fallback));
  return Math.max(0, Math.min(CROP_MAX_TIER, n));
}

/**
 * Pure yield multiplier derived deterministically from Light tier & unlocked pots.
 * Always finite and >= 1.0 so purchasing upgrades can NEVER produce NaN or 0.
 */
export function computeCropYieldMultiplier(
  lightLevel: number,
  unlockedPots = 2
): number {
  const safeLight = clampTier(lightLevel, 0);
  const safePots = Math.max(2, Math.min(6, Math.floor(safeFinite(unlockedPots, 2))));
  const potBonus = (safePots - 2) * 0.08;
  const lightBonus = safeLight * 0.42;
  const raw = 1.0 + lightBonus + potBonus;
  const maxMult = CROP_MAX_HOT_CASH / CROP_BASE_HOT_CASH;
  return Number(Math.max(1.0, Math.min(maxMult, raw)).toFixed(3));
}

/**
 * Safe save migration & sanitizer executed on boot and before any Crop House action.
 * Repairs NaN, undefined, 0 multipliers, negative progress, or legacy boolean-only saves
 * cleanly without resetting the player's progress.
 */
export function sanitizeGrowHouseState(
  raw: Partial<GrowHouseSaveState> | null | undefined
): GrowHouseSaveState {
  const src = raw && typeof raw === 'object' ? raw : {};
  const unlocked = Boolean(src.unlocked);
  const unlockedPots = Math.max(
    2,
    Math.min(GROW_POT_UNLOCK_PRICES.length, Math.floor(safeFinite(src.unlockedPots, 2)))
  );
  const legacyLed = Boolean(src.ledLights);
  const legacyHydro = Boolean(src.hydroFeed);
  const legacyTrimmer = Boolean(src.autoTrimmer);

  const inferredLight = legacyLed || legacyHydro ? (legacyLed && legacyHydro ? 2 : 1) : 0;
  const inferredSecurity = legacyTrimmer ? 1 : 0;

  const lightLevel = clampTier(
    typeof src.lightLevel === 'number' && Number.isFinite(src.lightLevel)
      ? src.lightLevel
      : inferredLight,
    inferredLight
  );
  const ventLevel = clampTier(src.ventLevel, 0);
  const securityLevel = clampTier(
    typeof src.securityLevel === 'number' && Number.isFinite(src.securityLevel)
      ? src.securityLevel
      : inferredSecurity,
    inferredSecurity
  );

  const growProgress = Math.max(0, Math.min(1, safeFinite(src.growProgress, 0)));
  const computedYield = computeCropYieldMultiplier(lightLevel, unlockedPots);
  const storedYield = safeFinite(src.yieldMultiplier, computedYield);
  const yieldMultiplier =
    storedYield >= 1.0 && storedYield <= CROP_MAX_HOT_CASH / CROP_BASE_HOT_CASH
      ? Math.max(computedYield, storedYield)
      : computedYield;

  const batchActive = Boolean(src.batchActive) || growProgress > 0;
  const watered = Boolean(src.watered);
  const raidHeat = Math.max(0, Math.min(100, safeFinite(src.raidHeat, 0)));
  const packs = Math.max(0, Math.floor(safeFinite(src.packs, 0)));
  const thiefAlert = Boolean(src.thiefAlert) && batchActive && growProgress >= 1;
  const thiefTimer = thiefAlert
    ? Math.max(1, Math.min(90, safeFinite(src.thiefTimer, 28)))
    : 0;

  return {
    unlocked,
    unlockedPots,
    ledLights: legacyLed || lightLevel >= 1,
    hydroFeed: legacyHydro || lightLevel >= 2,
    autoTrimmer: legacyTrimmer || securityLevel >= 1,
    packs,
    lightLevel,
    ventLevel,
    securityLevel,
    growProgress,
    yieldMultiplier,
    watered,
    batchActive,
    raidHeat,
    thiefAlert,
    thiefTimer,
  };
}

/**
 * Base grow duration is 110s at Light Lv0, scaling cleanly down to 70s at max Light Lv3:
 * Lv0 = 110s, Lv1 = 96s, Lv2 = 83s, Lv3 = 70s.
 */
export function getCropGrowDurationSec(growHouse: GrowHouseSaveState): number {
  const safe = sanitizeGrowHouseState(growHouse);
  const table = [CROP_BASE_GROW_SECONDS, 96, 83, CROP_MIN_GROW_SECONDS];
  return table[safe.lightLevel] ?? CROP_BASE_GROW_SECONDS;
}

/**
 * Computes Hot Cash payout (£450–£1,100) for a completed Southgate Crop House batch.
 * If Devon neglected to tap "WATER & FEED" after 40% growth, yield is halved (50%).
 */
export function computeCropHarvestHotCash(
  growHouse: GrowHouseSaveState,
  overrideWatered?: boolean
): number {
  const safe = sanitizeGrowHouseState(growHouse);
  const fullPayout = Math.max(
    CROP_BASE_HOT_CASH,
    Math.min(CROP_MAX_HOT_CASH, Math.round(CROP_BASE_HOT_CASH * safe.yieldMultiplier))
  );
  const tended = overrideWatered !== undefined ? overrideWatered : safe.watered;
  return tended ? fullPayout : Math.round(fullPayout * 0.5);
}

export function getCropTierUpgradePrice(
  kind: CropTierUpgradeKind,
  currentLevel: number
): number | null {
  const next = clampTier(currentLevel, 0) + 1;
  if (next > CROP_MAX_TIER) return null;
  if (kind === 'light') return CROP_LIGHT_UPGRADE_PRICES[next] ?? null;
  if (kind === 'vent') return CROP_VENT_UPGRADE_PRICES[next] ?? null;
  return CROP_SECURITY_UPGRADE_PRICES[next] ?? null;
}

/**
 * Purchases a Southgate Crop House tier upgrade (Grow Lights, Carbon Filter/Ventilation, or Security Door).
 * Preserves active batch progress, watered state, and HARVEST readiness — never breaks timers or NaN multipliers.
 */
export function upgradeCropHouseTier(
  save: SaveData,
  kind: CropTierUpgradeKind
): { ok: boolean; newLevel?: number; price?: number; error?: string } {
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  if (!save.growHouse.unlocked) {
    return { ok: false, error: 'Unlock the Southgate Crop House door first.' };
  }
  const current =
    kind === 'light'
      ? save.growHouse.lightLevel
      : kind === 'vent'
      ? save.growHouse.ventLevel
      : save.growHouse.securityLevel;
  const price = getCropTierUpgradePrice(kind, current);
  if (price === null) {
    return { ok: false, error: 'Already at max tier (Lv3).' };
  }
  if (save.bankedCash < price) {
    return { ok: false, error: `Need £${price.toLocaleString()} Banked Cash.` };
  }

  save.bankedCash -= price;
  const nextLevel = current + 1;
  if (kind === 'light') {
    save.growHouse.lightLevel = nextLevel;
    save.growHouse.ledLights = nextLevel >= 1;
    save.growHouse.hydroFeed = nextLevel >= 2;
  } else if (kind === 'vent') {
    save.growHouse.ventLevel = nextLevel;
    // Upgrading ventilation immediately scrubs some lingering heat/smell
    save.growHouse.raidHeat = Math.max(0, save.growHouse.raidHeat - 20);
  } else {
    save.growHouse.securityLevel = nextLevel;
    save.growHouse.autoTrimmer = nextLevel >= 1;
  }

  save.growHouse.yieldMultiplier = computeCropYieldMultiplier(
    save.growHouse.lightLevel,
    save.growHouse.unlockedPots
  );
  // Keep growProgress, batchActive, watered untouched so HARVEST stays clickable!
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  return { ok: true, newLevel: nextLevel, price };
}

export function startCropBatch(
  growHouse: GrowHouseSaveState
): { ok: boolean; next: GrowHouseSaveState; error?: string } {
  const safe = sanitizeGrowHouseState(growHouse);
  if (!safe.unlocked) {
    return { ok: false, next: safe, error: 'Unlock the Southgate Crop House door first.' };
  }
  if (safe.batchActive) {
    return { ok: false, next: safe, error: 'A grow cycle is already active.' };
  }
  return {
    ok: true,
    next: {
      ...safe,
      batchActive: true,
      growProgress: 0,
      watered: false,
      thiefAlert: false,
      thiefTimer: 0,
    },
  };
}

export function canWaterAndFeedCrop(growHouse: GrowHouseSaveState): boolean {
  const safe = sanitizeGrowHouseState(growHouse);
  return (
    safe.unlocked &&
    safe.batchActive &&
    safe.growProgress >= CROP_WATER_THRESHOLD &&
    !safe.watered
  );
}

export function tendCropHouse(
  growHouse: GrowHouseSaveState
): { ok: boolean; next: GrowHouseSaveState; error?: string } {
  const safe = sanitizeGrowHouseState(growHouse);
  if (!safe.unlocked || !safe.batchActive) {
    return { ok: false, next: safe, error: 'No active crop batch to tend.' };
  }
  if (safe.watered) {
    return { ok: false, next: safe, error: 'Batch already watered & fed.' };
  }
  if (safe.growProgress < CROP_WATER_THRESHOLD) {
    return { ok: false, next: safe, error: 'Wait until 40% growth before watering & feeding.' };
  }
  return {
    ok: true,
    next: {
      ...safe,
      watered: true,
    },
  };
}

export function canHarvestCrop(growHouse: GrowHouseSaveState): boolean {
  const safe = sanitizeGrowHouseState(growHouse);
  return safe.unlocked && safe.batchActive && safe.growProgress >= 1.0;
}

/**
 * Harvests a finished crop batch into Hot Cash (£450–£1,100, halved if neglected).
 * Guaranteed to work cleanly regardless of upgrade tiers purchased mid-grow.
 */
export function harvestCropHouse(
  growHouse: GrowHouseSaveState
): {
  ok: boolean;
  next: GrowHouseSaveState;
  hotCash: number;
  wasWatered: boolean;
  error?: string;
} {
  const safe = sanitizeGrowHouseState(growHouse);
  if (!safe.unlocked) {
    return { ok: false, next: safe, hotCash: 0, wasWatered: false, error: 'Crop House is locked.' };
  }
  if (!safe.batchActive || safe.growProgress < 1.0) {
    return { ok: false, next: safe, hotCash: 0, wasWatered: safe.watered, error: 'Crop is still growing.' };
  }
  const hotCash = computeCropHarvestHotCash(safe);
  const wasWatered = safe.watered;
  return {
    ok: true,
    hotCash,
    wasWatered,
    next: {
      ...safe,
      batchActive: false,
      growProgress: 0,
      watered: false,
      thiefAlert: false,
      thiefTimer: 0,
      raidHeat: Math.max(0, safe.raidHeat - 12),
    },
  };
}

export interface CropStepResult {
  next: GrowHouseSaveState;
  justReady: boolean;
  needsWaterPrompt: boolean;
  metRaidTriggered: boolean;
  thiefAlertTriggered: boolean;
  cropStolenByThieves: boolean;
}

/**
 * Advances Southgate Crop House simulation cleanly in real time:
 * - Grows from 0..1 over 110s..70s depending on Light tier
 * - Builds Thermal/Smell Raid Heat when Light tier exceeds Carbon Filter/Vent tier
 * - Triggers a Met Police 2★ raid & crop seizure if Raid Heat hits 100%
 * - Triggers B-Block crop theft attempts when a finished crop sits unharvested with low Security Door tier
 */
export function stepCropHouseGrowth(
  growHouse: GrowHouseSaveState,
  dt: number,
  rng: () => number = Math.random
): CropStepResult {
  const safe = sanitizeGrowHouseState(growHouse);
  const clampedDt = Math.max(0, Math.min(1.0, safeFinite(dt, 0)));
  if (!safe.unlocked || clampedDt <= 0) {
    return {
      next: safe,
      justReady: false,
      needsWaterPrompt: false,
      metRaidTriggered: false,
      thiefAlertTriggered: false,
      cropStolenByThieves: false,
    };
  }

  let growProgress = safe.growProgress;
  let batchActive = safe.batchActive;
  let watered = safe.watered;
  let raidHeat = safe.raidHeat;
  let thiefAlert = safe.thiefAlert;
  let thiefTimer = safe.thiefTimer;

  let justReady = false;
  let needsWaterPrompt = false;
  let metRaidTriggered = false;
  let thiefAlertTriggered = false;
  let cropStolenByThieves = false;

  if (batchActive) {
    const duration = getCropGrowDurationSec(safe);
    const prevProgress = growProgress;
    if (growProgress < 1.0) {
      growProgress = Math.min(1.0, growProgress + clampedDt / Math.max(10, duration));
      if (prevProgress < CROP_WATER_THRESHOLD && growProgress >= CROP_WATER_THRESHOLD && !watered) {
        needsWaterPrompt = true;
      }
      if (prevProgress < 1.0 && growProgress >= 1.0) {
        justReady = true;
      }
    }

    // Thermal / smell Raid Heat rises when Light tier > Carbon Filter / Vent tier
    const excessLights = safe.lightLevel - safe.ventLevel;
    if (excessLights > 0) {
      const heatRatePerSec = excessLights * 1.15;
      raidHeat = Math.min(100, raidHeat + heatRatePerSec * clampedDt);
    } else {
      // Matched ventilation gently cools heat down
      raidHeat = Math.max(0, raidHeat - 0.85 * clampedDt);
    }

    // At 100% Raid Heat, Met Police raid Southgate Crop House!
    if (raidHeat >= 100) {
      metRaidTriggered = true;
      batchActive = false;
      growProgress = 0;
      watered = false;
      thiefAlert = false;
      thiefTimer = 0;
      raidHeat = 20;
    } else if (growProgress >= 1.0) {
      // B-Block Crop Theft risk while batch sits unharvested without maxed Security Door
      if (!thiefAlert && safe.securityLevel < CROP_MAX_TIER) {
        const riskPerSec =
          safe.securityLevel === 0 ? 0.04 : safe.securityLevel === 1 ? 0.018 : 0.006;
        if (rng() < riskPerSec * clampedDt) {
          thiefAlert = true;
          thiefTimer = 30 + safe.securityLevel * 10;
          thiefAlertTriggered = true;
        }
      } else if (thiefAlert) {
        thiefTimer = Math.max(0, thiefTimer - clampedDt);
        if (thiefTimer <= 0) {
          cropStolenByThieves = true;
          batchActive = false;
          growProgress = 0;
          watered = false;
          thiefAlert = false;
          thiefTimer = 0;
        }
      }
    }
  } else {
    // Idle grow room slowly vents residual thermal/smell heat
    raidHeat = Math.max(0, raidHeat - 1.5 * clampedDt);
    thiefAlert = false;
    thiefTimer = 0;
  }

  return {
    next: sanitizeGrowHouseState({
      ...safe,
      batchActive,
      growProgress,
      watered,
      raidHeat,
      thiefAlert,
      thiefTimer,
    }),
    justReady,
    needsWaterPrompt,
    metRaidTriggered,
    thiefAlertTriggered,
    cropStolenByThieves,
  };
}

/**
 * Clears an active B-Block break-in alert when Devon defends the Crop House door.
 */
export function repelCropHouseThieves(growHouse: GrowHouseSaveState): GrowHouseSaveState {
  const safe = sanitizeGrowHouseState(growHouse);
  return {
    ...safe,
    thiefAlert: false,
    thiefTimer: 0,
  };
}

/**
 * Fresh player save starting with £300 Banked Cash (enough to unlock Southgate Crop House for £200)
 * and zero Wanted heat.
 */
export function createDefaultSaveData(): SaveData {
  return {
    bankedCash: STARTING_BANKED_CASH,
    totalBankedLifetime: STARTING_BANKED_CASH,
    unlockedVehicles: [DEFAULT_VEHICLE_ID],
    activeVehicleId: DEFAULT_VEHICLE_ID,
    bestBankedRun: 0,
    equippedMachete: null,
    stashedMachetes: [],
    armor: 0,
    growHouse: sanitizeGrowHouseState(DEFAULT_GROW_HOUSE_STATE),
    story: { ...DEFAULT_STORY_SAVE_STATE },
    hasCrowbar: false,
    devonHeadwear: 'none',
    ownedOutfits: ['default'],
    equippedOutfit: 'default',
    launderingUpgraded: false,
    firearmAmmo: { ww2_pistol: 0, shotgun: 0 },
    stats: { ...DEFAULT_CAREER_STATS, totalCashEarned: STARTING_BANKED_CASH },
  };
}

export function isInsideGrowHouse(x: number, y: number, growHouse: GrowHouseZone): boolean {
  const dx = x - growHouse.doorX;
  const dy = y - growHouse.doorY;
  return dx * dx + dy * dy <= growHouse.radius * growHouse.radius;
}

export function unlockGrowHouse(save: SaveData): { ok: boolean; error?: string } {
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  if (save.growHouse.unlocked) {
    return { ok: true };
  }
  if (save.bankedCash < GROW_HOUSE_UNLOCK_PRICE) {
    return { ok: false, error: `Need £${GROW_HOUSE_UNLOCK_PRICE} Banked Cash to unlock the door.` };
  }
  save.bankedCash -= GROW_HOUSE_UNLOCK_PRICE;
  save.growHouse.unlocked = true;
  return { ok: true };
}

export function unlockNextGrowPot(save: SaveData): {
  ok: boolean;
  newPotCount?: number;
  price?: number;
  error?: string;
} {
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  if (!save.growHouse.unlocked) {
    return { ok: false, error: 'Unlock the Southgate Crop House door first.' };
  }
  const nextIndex = save.growHouse.unlockedPots;
  if (nextIndex >= GROW_POT_UNLOCK_PRICES.length) {
    return { ok: false, error: 'All 6 grow pots are already unlocked.' };
  }
  const price = GROW_POT_UNLOCK_PRICES[nextIndex];
  if (save.bankedCash < price) {
    return { ok: false, error: `Need £${price.toLocaleString()} Banked Cash for Pot #${nextIndex + 1}.` };
  }
  save.bankedCash -= price;
  save.growHouse.unlockedPots += 1;
  save.growHouse.yieldMultiplier = computeCropYieldMultiplier(
    save.growHouse.lightLevel,
    save.growHouse.unlockedPots
  );
  return { ok: true, newPotCount: save.growHouse.unlockedPots, price };
}

export function getGrowUpgradePrice(upgrade: GrowUpgradeId): number {
  switch (upgrade) {
    case 'ledLights':
      return GROW_LED_LIGHTS_PRICE;
    case 'hydroFeed':
      return GROW_HYDRO_FEED_PRICE;
    case 'autoTrimmer':
      return GROW_AUTO_TRIMMER_PRICE;
  }
}

export function purchaseGrowUpgrade(
  save: SaveData,
  upgrade: GrowUpgradeId
): { ok: boolean; error?: string } {
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  if (!save.growHouse.unlocked) {
    return { ok: false, error: 'Unlock the Southgate Crop House door first.' };
  }
  if (save.growHouse[upgrade]) {
    return { ok: false, error: 'Upgrade already installed.' };
  }
  const price = getGrowUpgradePrice(upgrade);
  if (save.bankedCash < price) {
    return { ok: false, error: `Need £${price.toLocaleString()} Banked Cash.` };
  }
  save.bankedCash -= price;
  save.growHouse[upgrade] = true;
  if (upgrade === 'ledLights') {
    save.growHouse.lightLevel = Math.max(1, save.growHouse.lightLevel);
  } else if (upgrade === 'hydroFeed') {
    save.growHouse.lightLevel = Math.max(2, save.growHouse.lightLevel);
  } else if (upgrade === 'autoTrimmer') {
    save.growHouse.securityLevel = Math.max(1, save.growHouse.securityLevel);
  }
  save.growHouse.yieldMultiplier = computeCropYieldMultiplier(
    save.growHouse.lightLevel,
    save.growHouse.unlockedPots
  );
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  return { ok: true };
}

export function getGrowDurationSeconds(growHouse: GrowHouseSaveState): number {
  return getCropGrowDurationSec(growHouse);
}

export function getHarvestYieldPerPot(growHouse: GrowHouseSaveState): number {
  const safe = sanitizeGrowHouseState(growHouse);
  return safe.ledLights || safe.lightLevel >= 1 ? 2 : 1;
}

export function addHarvestedPacks(save: SaveData, packsAdded: number): number {
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  const safeAdd = Math.max(0, Math.floor(safeFinite(packsAdded, 0)));
  save.growHouse.packs += safeAdd;
  return save.growHouse.packs;
}

function randInt(min: number, max: number, rng: () => number): number {
  return Math.floor(min + rng() * (max - min + 1));
}

export function generateGrowBuyerOffers(rng: () => number = Math.random): GrowBuyerOffer[] {
  return [
    {
      id: 'local',
      name: 'Local Drop',
      subtitle: 'Quick estate handoff · Pays Hot Cash',
      pricePerPack: randInt(55, 80, rng),
      minPacks: 1,
    },
    {
      id: 'estate',
      name: 'Estate Bulk Buyer',
      subtitle: 'Blackthorn & Moorland runner · Pays Hot Cash',
      pricePerPack: randInt(85, 115, rng),
      minPacks: 1,
    },
    {
      id: 'vip',
      name: 'VIP Connect',
      subtitle: `High-end West End plug · Requires ${GROW_VIP_MIN_PACKS}+ Packs`,
      pricePerPack: randInt(120, 165, rng),
      minPacks: GROW_VIP_MIN_PACKS,
    },
  ];
}

/**
 * Sells any legacy harvested packs into cash (used to let existing saves cash out old packs cleanly).
 */
export function sellAllGrowPacks(
  save: SaveData,
  offer: GrowBuyerOffer
): { ok: boolean; packsSold: number; earnings: number; error?: string } {
  save.growHouse = sanitizeGrowHouseState(save.growHouse);
  if (!save.growHouse.unlocked) {
    return { ok: false, packsSold: 0, earnings: 0, error: 'Grow House is locked.' };
  }
  const stock = save.growHouse.packs;
  if (stock <= 0) {
    return { ok: false, packsSold: 0, earnings: 0, error: 'No packs harvested yet.' };
  }
  if (stock < offer.minPacks) {
    return {
      ok: false,
      packsSold: 0,
      earnings: 0,
      error: `${offer.name} requires at least ${offer.minPacks} Packs.`,
    };
  }
  const earnings = stock * offer.pricePerPack;
  save.growHouse.packs = 0;
  save.bankedCash += earnings;
  save.totalBankedLifetime += earnings;
  return { ok: true, packsSold: stock, earnings };
}

/**
 * Shopkeeper FEAR METER robbery configuration scaled strictly by equipped weapon tier.
 */
export function getFearRobberyConfig(
  weaponId: MacheteId,
  hasCrowbar = false
): FearRobberyConfig {
  const crowbarBoost = hasCrowbar ? 2.0 : 1.0;
  const suffix = hasCrowbar ? ' · CROWBAR 2X' : '';
  switch (weaponId) {
    case 'ww2_pistol':
      return {
        fearPerTap: Math.min(100, Math.round(58 * crowbarBoost)),
        fearDecayPerSec: 1.5,
        nerveBuildPerSec: 8,
        nerveDropOnTap: 45,
        payoutMultiplier: 1.6,
        threatLabel: `UNDERGROUND HANDGUN · +60% PAYOUT${suffix}`,
      };
    case 'shotgun':
      return {
        fearPerTap: Math.min(100, Math.round(42 * crowbarBoost)),
        fearDecayPerSec: 3.0,
        nerveBuildPerSec: 11,
        nerveDropOnTap: 36,
        payoutMultiplier: 1.35,
        threatLabel: `SAWN-OFF THREAT · +35% PAYOUT${suffix}`,
      };
    case 'tactical':
      return {
        fearPerTap: Math.min(100, Math.round(26 * crowbarBoost)),
        fearDecayPerSec: 6.0,
        nerveBuildPerSec: 16,
        nerveDropOnTap: 24,
        payoutMultiplier: 1.15,
        threatLabel: `TOP MACHETE · +15% PAYOUT${suffix}`,
      };
    case 'serrated':
      return {
        fearPerTap: Math.min(100, Math.round(17 * crowbarBoost)),
        fearDecayPerSec: 9.0,
        nerveBuildPerSec: 21,
        nerveDropOnTap: 18,
        payoutMultiplier: 1.05,
        threatLabel: `FAST BLADE · +5% PAYOUT${suffix}`,
      };
    case 'rusty':
    default:
      return {
        fearPerTap: Math.min(100, Math.round(11 * crowbarBoost)),
        fearDecayPerSec: 11.5,
        nerveBuildPerSec: 25,
        nerveDropOnTap: 14,
        payoutMultiplier: 1.0,
        threatLabel: `BASIC BLADE · STANDARD${suffix}`,
      };
  }
}

export interface FearMeterState {
  fear: number;
  nerve: number;
}

export function stepFearMeter(
  state: FearMeterState,
  config: FearRobberyConfig,
  dt: number
): { next: FearMeterState; alarmTripped: boolean } {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  const fear = Math.max(0, state.fear - config.fearDecayPerSec * safeDt);
  let nerve = state.nerve + config.nerveBuildPerSec * safeDt;
  let alarmTripped = false;
  if (nerve >= 100) {
    alarmTripped = true;
    nerve = 15;
  }
  return {
    next: { fear, nerve },
    alarmTripped,
  };
}

export function applyIntimidateTap(
  state: FearMeterState,
  config: FearRobberyConfig,
  basePayout: number
): {
  next: FearMeterState;
  completed: boolean;
  bonusCash: number;
} {
  const fear = Math.min(100, state.fear + config.fearPerTap);
  const nerve = Math.max(0, state.nerve - config.nerveDropOnTap);
  const completed = fear >= 100;
  const bonusCash = completed ? Math.max(0, Math.round(basePayout * (config.payoutMultiplier - 1))) : 0;
  return {
    next: { fear, nerve },
    completed,
    bonusCash,
  };
}
