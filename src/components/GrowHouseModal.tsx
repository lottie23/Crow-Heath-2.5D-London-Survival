import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Droplets,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Sprout,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import {
  CROP_MAX_TIER,
  GROW_HOUSE_UNLOCK_PRICE,
  GrowBuyerOffer,
  GrowHouseSaveState,
} from '../game/types';
import {
  canHarvestCrop,
  canWaterAndFeedCrop,
  computeCropHarvestHotCash,
  CropTierUpgradeKind,
  generateGrowBuyerOffers,
  getCropGrowDurationSec,
  getCropTierUpgradePrice,
  sanitizeGrowHouseState,
} from '../game/growAndPry';

interface GrowHouseModalProps {
  open: boolean;
  bankedCash: number;
  hotCash: number;
  growHouse: GrowHouseSaveState;
  onClose: () => void;
  onUnlockDoor: () => { ok: boolean; error?: string };
  onStartBatch: () => { ok: boolean; error?: string };
  onTendCrop: () => { ok: boolean; error?: string };
  onHarvestCrop: () => { ok: boolean; hotCash: number; wasWatered: boolean; error?: string };
  onUpgradeTier: (kind: CropTierUpgradeKind) => { ok: boolean; error?: string };
  onTickWhileOpen: (dt: number) => void;
  onSellLegacyPacks?: (offer: GrowBuyerOffer) => {
    ok: boolean;
    packsSold: number;
    earnings: number;
    error?: string;
  };
}

export const GrowHouseModal: React.FC<GrowHouseModalProps> = ({
  open,
  bankedCash,
  hotCash,
  growHouse: rawGrowHouse,
  onClose,
  onUnlockDoor,
  onStartBatch,
  onTendCrop,
  onHarvestCrop,
  onUpgradeTier,
  onTickWhileOpen,
  onSellLegacyPacks,
}) => {
  const growHouse = sanitizeGrowHouseState(rawGrowHouse);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'emerald' | 'amber' | 'red' } | null>(
    null
  );
  const [legacyOffers] = useState<GrowBuyerOffer[]>(() => generateGrowBuyerOffers());

  // Continue advancing persisted Crop House timers smoothly even while inspecting the modal
  useEffect(() => {
    if (!open || !growHouse.unlocked) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, Math.max(0.02, (now - last) / 1000));
      last = now;
      onTickWhileOpen(dt);
    }, 150);
    return () => window.clearInterval(id);
  }, [open, growHouse.unlocked, onTickWhileOpen]);

  useEffect(() => {
    if (open) setFeedback(null);
  }, [open]);

  if (!open) return null;

  const durationSec = getCropGrowDurationSec(growHouse);
  const pct = Math.round(growHouse.growProgress * 100);
  const remainingSec = Math.max(0, Math.ceil((1 - growHouse.growProgress) * durationSec));
  const needsWater = canWaterAndFeedCrop(growHouse);
  const readyToHarvest = canHarvestCrop(growHouse);
  const fullPayout = computeCropHarvestHotCash(growHouse, true);
  const currentPayout = computeCropHarvestHotCash(growHouse);
  const lightPrice = getCropTierUpgradePrice('light', growHouse.lightLevel);
  const ventPrice = getCropTierUpgradePrice('vent', growHouse.ventLevel);
  const secPrice = getCropTierUpgradePrice('security', growHouse.securityLevel);
  const thermalRisk = growHouse.lightLevel > growHouse.ventLevel;

  const flash = (text: string, tone: 'emerald' | 'amber' | 'red') => {
    setFeedback({ text, tone });
  };

  const handleUnlock = () => {
    const res = onUnlockDoor();
    if (res.ok) {
      flash('Southgate Crop House unlocked! Start a batch to grow Hot Cash.', 'emerald');
    } else if (res.error) {
      flash(res.error, 'red');
    }
  };

  const handleStart = () => {
    const res = onStartBatch();
    if (res.ok) {
      flash(`Batch planted! Cycle time ${durationSec}s — remember to WATER & FEED after 40%.`, 'emerald');
    } else if (res.error) {
      flash(res.error, 'amber');
    }
  };

  const handleTend = () => {
    const res = onTendCrop();
    if (res.ok) {
      flash('Watered & fed! Full harvest yield locked in.', 'emerald');
    } else if (res.error) {
      flash(res.error, 'amber');
    }
  };

  const handleHarvest = () => {
    const res = onHarvestCrop();
    if (res.ok) {
      flash(
        `Harvested +£${res.hotCash.toLocaleString()} HOT CASH${
          res.wasWatered ? ' (Full Yield)' : ' (50% penalty — untended!)'
        }. Launder it at a Safe House or Spray Lock-Up!`,
        res.wasWatered ? 'emerald' : 'amber'
      );
    } else if (res.error) {
      flash(res.error, 'red');
    }
  };

  const handleUpgrade = (kind: CropTierUpgradeKind, label: string) => {
    const res = onUpgradeTier(kind);
    if (res.ok) {
      flash(`${label} upgraded! Active growth and harvest controls remain intact.`, 'emerald');
    } else if (res.error) {
      flash(res.error, 'red');
    }
  };

  const heatColor =
    growHouse.raidHeat >= 75
      ? 'bg-red-500'
      : growHouse.raidHeat >= 40
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div className="estate-panel relative w-full max-w-3xl max-h-[92vh] overflow-y-auto border border-[#1b5e3a] rounded-xl text-zinc-100">
        {/* Header */}
        <div className="estate-sign-header sticky top-0 z-10 flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#1b5e3a]/35 border border-emerald-400/50 flex items-center justify-center text-emerald-300">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-wider text-white">
                SOUTHGATE CROP HOUSE
              </h2>
              <p className="text-xs text-zinc-400">
                High-risk indoor grow · Harvest pays{' '}
                <span className="text-amber-400 font-bold">HOT CASH</span> (must launder)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right text-xs">
              <div className="text-zinc-400">
                BANKED:{' '}
                <span className="font-mono font-bold text-emerald-400">
                  £{bankedCash.toLocaleString()}
                </span>
              </div>
              <div className="text-zinc-400">
                HOT CASH:{' '}
                <span className="font-mono font-bold text-amber-400">
                  £{hotCash.toLocaleString()}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Southgate Crop House"
              className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {feedback && (
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs font-bold ${
                feedback.tone === 'emerald'
                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                  : feedback.tone === 'amber'
                  ? 'bg-amber-950/70 border-amber-500/40 text-amber-300'
                  : 'bg-red-950/70 border-red-500/40 text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {!growHouse.unlocked ? (
            <div className="p-6 rounded-2xl bg-zinc-900/90 border border-zinc-800 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-white">LOCKED SHUTTER DOOR</h3>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  Rent the disused lock-up in Southgate Sidings. Grow batches take 110s (70s maxed),
                  need mid-grow tending after 40%, build Met Raid Heat if ventilation lags, and pay
                  Hot Cash.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUnlock}
                disabled={bankedCash < GROW_HOUSE_UNLOCK_PRICE}
                className="px-6 py-3 rounded-xl font-black text-sm bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 transition"
              >
                UNLOCK CROP HOUSE · £{GROW_HOUSE_UNLOCK_PRICE} BANKED
              </button>
            </div>
          ) : (
            <>
              {/* B-Block Break-In Alert */}
              {growHouse.thiefAlert && (
                <div className="p-3.5 rounded-xl bg-red-950/80 border border-red-500/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-red-200">
                    <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
                    <div className="text-xs">
                      <div className="font-black text-red-300">
                        B-BLOCK BREAK-IN ATTEMPT ({Math.ceil(growHouse.thiefTimer)}s)!
                      </div>
                      <div>
                        Harvest NOW or step outside and clear the B-Block thieves before they steal
                        your batch!
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Active Grow Room Status Panel */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                      GROW CYCLE ({durationSec}s)
                    </span>
                    <span className="text-xs font-mono font-bold text-zinc-300">
                      {!growHouse.batchActive
                        ? 'IDLE'
                        : readyToHarvest
                        ? '100% READY'
                        : `${pct}% · ${remainingSec}s LEFT`}
                    </span>
                  </div>

                  {/* Progress bar with 40% Water & Feed notch */}
                  <div className="relative h-4 rounded-full bg-zinc-950 border border-zinc-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        readyToHarvest
                          ? 'bg-emerald-400'
                          : needsWater
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-sky-400/80"
                      style={{ left: '40%' }}
                      title="40% Water & Feed Check"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>
                      Tending:{' '}
                      <strong
                        className={
                          growHouse.watered
                            ? 'text-emerald-400'
                            : needsWater
                            ? 'text-amber-400'
                            : 'text-zinc-300'
                        }
                      >
                        {!growHouse.batchActive
                          ? 'Standby'
                          : growHouse.watered
                          ? 'WATERED & FED (100%)'
                          : growHouse.growProgress >= 0.4
                          ? 'NEEDS WATER & FEED (-50% IF SKIPPED!)'
                          : 'Wait until 40%'}
                      </strong>
                    </span>
                    <span>
                      Yield:{' '}
                      <strong className="text-amber-300 font-mono">
                        £{currentPayout.toLocaleString()} Hot
                      </strong>
                    </span>
                  </div>

                  {/* Primary Action Buttons */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {!growHouse.batchActive && (
                      <button
                        type="button"
                        onClick={handleStart}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs tracking-wide transition"
                      >
                        PLANT NEW BATCH (£{fullPayout.toLocaleString()} MAX HOT)
                      </button>
                    )}

                    {growHouse.batchActive && !readyToHarvest && (
                      <button
                        type="button"
                        onClick={handleTend}
                        disabled={!needsWater}
                        className={`flex-1 py-2.5 px-4 rounded-xl font-black text-xs tracking-wide flex items-center justify-center gap-1.5 transition ${
                          needsWater
                            ? 'bg-sky-400 hover:bg-sky-300 text-zinc-950 animate-pulse'
                            : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        <Droplets className="w-4 h-4" />
                        {growHouse.watered
                          ? 'WATERED & FED'
                          : needsWater
                          ? 'WATER & FEED NOW!'
                          : 'WATER & FEED AT 40%'}
                      </button>
                    )}

                    {readyToHarvest && (
                      <>
                        {!growHouse.watered && (
                          <button
                            type="button"
                            onClick={handleTend}
                            className="py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-xs flex items-center gap-1 transition"
                          >
                            <Droplets className="w-3.5 h-3.5" />
                            WATER & FEED
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleHarvest}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs tracking-wide flex items-center justify-center gap-1.5 transition"
                        >
                          <Sparkles className="w-4 h-4" />
                          HARVEST +£{currentPayout.toLocaleString()} HOT CASH
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Thermal / Smell Raid Heat Meter */}
                <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5" />
                      MET RAID HEAT
                    </span>
                    <span
                      className={`text-xs font-mono font-black ${
                        growHouse.raidHeat >= 75
                          ? 'text-red-400'
                          : growHouse.raidHeat >= 40
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {Math.round(growHouse.raidHeat)}%
                    </span>
                  </div>

                  <div className="h-4 rounded-full bg-zinc-950 border border-zinc-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${heatColor}`}
                      style={{ width: `${Math.min(100, Math.max(0, growHouse.raidHeat))}%` }}
                    />
                  </div>

                  <div className="text-[11px] leading-relaxed text-zinc-400">
                    {thermalRisk ? (
                      <span className="text-amber-300 font-semibold">
                        WARNING: Grow Lights (Lv{growHouse.lightLevel}) exceed Carbon Filter (Lv
                        {growHouse.ventLevel})! Heat rises during growth — at 100%, Met Police raid
                        Southgate (seize crop + 2★ Wanted).
                      </span>
                    ) : (
                      <span>
                        Carbon Filter (Lv{growHouse.ventLevel}) matches Lights (Lv
                        {growHouse.lightLevel}). Thermal signature is scrubbed cleanly.
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[11px] border-t border-zinc-800/80 text-zinc-400">
                    <span>
                      Security Door:{' '}
                      <strong className="text-zinc-200">
                        Lv{growHouse.securityLevel}/{CROP_MAX_TIER}
                      </strong>
                    </span>
                    <span>
                      B-Block Theft Risk:{' '}
                      <strong
                        className={
                          growHouse.securityLevel >= CROP_MAX_TIER
                            ? 'text-emerald-400'
                            : growHouse.securityLevel === 0
                            ? 'text-red-400'
                            : 'text-amber-400'
                        }
                      >
                        {growHouse.securityLevel >= CROP_MAX_TIER
                          ? 'LOCKED DOWN'
                          : growHouse.securityLevel === 2
                          ? 'LOW'
                          : growHouse.securityLevel === 1
                          ? 'MEDIUM'
                          : 'HIGH'}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* 3 Tier Upgrade Tracks */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400">
                  CROP HOUSE UPGRADES (NEVER RESETS ACTIVE GROWTH)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Grow Lights */}
                  <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white flex items-center gap-1.5">
                          <Sun className="w-4 h-4 text-amber-400" />
                          GROW LIGHTS
                        </span>
                        <span className="text-[11px] font-mono font-bold text-emerald-400">
                          Lv{growHouse.lightLevel}/{CROP_MAX_TIER}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Cuts grow time (110s → 96s → 83s → 70s) and boosts yield up to £1,100 Hot
                        Cash. Raises Raid Heat unless Vent matches!
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={lightPrice === null || bankedCash < lightPrice}
                      onClick={() => handleUpgrade('light', 'Grow Lights')}
                      className="w-full py-2 px-3 rounded-lg font-black text-xs bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 transition"
                    >
                      {lightPrice === null ? 'MAX TIER' : `UPGRADE · £${lightPrice.toLocaleString()}`}
                    </button>
                  </div>

                  {/* Carbon Filter / Vent */}
                  <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white flex items-center gap-1.5">
                          <Wind className="w-4 h-4 text-sky-400" />
                          CARBON FILTER
                        </span>
                        <span className="text-[11px] font-mono font-bold text-sky-400">
                          Lv{growHouse.ventLevel}/{CROP_MAX_TIER}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Masks smell & roof thermal signature. Keep Vent Lv ≥ Lights Lv to stop Met
                        Police raids.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ventPrice === null || bankedCash < ventPrice}
                      onClick={() => handleUpgrade('vent', 'Carbon Filter')}
                      className="w-full py-2 px-3 rounded-lg font-black text-xs bg-sky-500 hover:bg-sky-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 transition"
                    >
                      {ventPrice === null ? 'MAX TIER' : `UPGRADE · £${ventPrice.toLocaleString()}`}
                    </button>
                  </div>

                  {/* Security Door */}
                  <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white flex items-center gap-1.5">
                          <Shield className="w-4 h-4 text-emerald-400" />
                          SECURITY DOOR
                        </span>
                        <span className="text-[11px] font-mono font-bold text-emerald-400">
                          Lv{growHouse.securityLevel}/{CROP_MAX_TIER}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Reinforced steel shutters & deadbolts that stop B-Block thieves from kicking
                        the door in when a crop finishes.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={secPrice === null || bankedCash < secPrice}
                      onClick={() => handleUpgrade('security', 'Security Door')}
                      className="w-full py-2 px-3 rounded-lg font-black text-xs bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 transition"
                    >
                      {secPrice === null ? 'MAX TIER' : `UPGRADE · £${secPrice.toLocaleString()}`}
                    </button>
                  </div>
                </div>
              </div>

              {/* Legacy Packs Cash-Out (only shown if existing save still holds older packs) */}
              {growHouse.packs > 0 && onSellLegacyPacks && (
                <div className="p-4 rounded-xl bg-zinc-900/80 border border-amber-500/30 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-300">
                      OLD STASH PACKS ({growHouse.packs} PACKS)
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Clear out remaining packs from previous save
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {legacyOffers.map((offer) => {
                      const eligible = growHouse.packs >= offer.minPacks;
                      return (
                        <button
                          key={offer.id}
                          type="button"
                          disabled={!eligible}
                          onClick={() => {
                            const res = onSellLegacyPacks(offer);
                            if (res.ok) {
                              flash(
                                `Sold ${res.packsSold} legacy packs for £${res.earnings.toLocaleString()}.`,
                                'emerald'
                              );
                            } else if (res.error) {
                              flash(res.error, 'red');
                            }
                          }}
                          className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-700 hover:border-amber-400 disabled:opacity-40 text-left"
                        >
                          <div className="text-xs font-black text-white">{offer.name}</div>
                          <div className="text-[11px] text-amber-300 font-mono">
                            £{offer.pricePerPack}/pack
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
