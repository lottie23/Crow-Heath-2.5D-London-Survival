import React, { useState } from 'react';
import {
  DevonHeadwear,
  KEVLAR_VEST_PRICE,
  LAUNDERING_FEE_BASE,
  LAUNDERING_FEE_UPGRADED,
  LAUNDERING_UPGRADE_PRICE,
  MACHETES,
  MacheteId,
} from '../game/types';

interface SafeHouseModalProps {
  bankedCash: number;
  hotCash?: number;
  launderingUpgraded?: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  wantedStars: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
  devonHeadwear: DevonHeadwear;
  onSetHeadwear: (hw: DevonHeadwear) => void;
  onStashCurrent: () => { ok: boolean };
  onEquipStashed: (id: MacheteId) => { ok: boolean };
  onRestAndHeal: () => { ok: boolean; starsCleared: number };
  onBuyKevlarVest: () => { ok: boolean; error?: string };
  onLaunderHotCash?: () => { ok: boolean; deposited: number; fee: number; error?: string };
  onUpgradeLaundering?: () => { ok: boolean; error?: string };
  onClose: () => void;
}

const HEADWEAR_OPTIONS: ReadonlyArray<{ id: DevonHeadwear; label: string; desc: string }> = [
  { id: 'none', label: 'SHARP FADE', desc: 'Clean skin-fade (default)' },
  { id: 'beanie', label: 'BLACK BEANIE', desc: 'Ribbed knit street beanie' },
  { id: 'cap', label: 'DARK CAP', desc: 'Low-profile peaked cap' },
];

export const SafeHouseModal: React.FC<SafeHouseModalProps> = ({
  bankedCash,
  hotCash = 0,
  launderingUpgraded = false,
  hp,
  maxHp,
  armor,
  maxArmor,
  wantedStars,
  equippedMachete,
  stashedMachetes,
  devonHeadwear,
  onSetHeadwear,
  onStashCurrent,
  onEquipStashed,
  onRestAndHeal,
  onBuyKevlarVest,
  onLaunderHotCash,
  onUpgradeLaundering,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const handleStash = () => {
    const res = onStashCurrent();
    if (res.ok) {
      setFeedback({
        text: 'Weapon locked in Flat 4B stash — protected if Met Police arrest you.',
        tone: 'ok',
      });
    }
  };

  const handleEquip = (id: MacheteId) => {
    const res = onEquipStashed(id);
    if (res.ok) {
      setFeedback({
        text: `Equipped ${MACHETES[id].name} from Safe House locker.`,
        tone: 'ok',
      });
    }
  };

  const handleRest = () => {
    const res = onRestAndHeal();
    if (res.ok) {
      setFeedback({
        text:
          res.starsCleared > 0
            ? `Rested up: 100% HP restored and cleared ${res.starsCleared} Wanted Star${res.starsCleared > 1 ? 's' : ''}.`
            : 'Rested up: Devon is back at 100% HP.',
        tone: 'ok',
      });
    }
  };

  const handleBuyVest = () => {
    const res = onBuyKevlarVest();
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Cannot buy Kevlar Puffer Vest', tone: 'err' });
    } else {
      setFeedback({
        text: 'Kevlar Puffer Vest equipped! 100-point blue Armor bar active.',
        tone: 'ok',
      });
    }
  };

  const handleLaunder = () => {
    if (!onLaunderHotCash) return;
    const res = onLaunderHotCash();
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'No Hot Cash to launder right now.', tone: 'err' });
    } else {
      setFeedback({
        text: `Laundered £${res.deposited.toLocaleString()} clean into Banked Cash (£${res.fee.toLocaleString()} cut).`,
        tone: 'ok',
      });
    }
  };

  const handleUpgradeLaundering = () => {
    if (!onUpgradeLaundering) return;
    const res = onUpgradeLaundering();
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Cannot upgrade Laundering Connections.', tone: 'err' });
    } else {
      setFeedback({
        text: 'Laundering Connections upgraded! Cut permanently reduced from 20% to 10%.',
        tone: 'ok',
      });
    }
  };

  const armorPct = Math.max(0, Math.min(100, (armor / Math.max(1, maxArmor)) * 100));
  const armorFull = armor >= maxArmor;
  const canAffordVest = bankedCash >= KEVLAR_VEST_PRICE;
  const launderFeePct = Math.round((launderingUpgraded ? LAUNDERING_FEE_UPGRADED : LAUNDERING_FEE_BASE) * 100);
  const canAffordLaunderUpgrade = !launderingUpgraded && bankedCash >= LAUNDERING_UPGRADE_PRICE;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-3 sm:p-5 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Devon's Safe House"
      data-testid="safehouse-modal"
    >
      <div className="estate-panel w-full max-w-lg max-h-[90vh] flex flex-col border border-[#1b5e3a] overflow-hidden">
        {/* Header */}
        <div className="estate-sign-header flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div>
            <div className="font-mono-hud text-[10px] font-bold tracking-widest text-emerald-300">
              CROW HEATH TOWERS · FLAT 4B · SAFE DRIVEWAY
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-slate-100 leading-tight mt-0.5">
              DEVON&apos;S SAFE HOUSE
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Safe House"
            className="border border-slate-600 bg-[#1a2230] px-3 py-1.5 font-display text-sm font-bold tracking-wider text-slate-200 hover:border-sky-400 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            STEP OUT
          </button>
        </div>

        {/* Status Bar */}
        <div className="grid grid-cols-3 gap-2 border-b border-slate-800 bg-[#0b0f16] px-4 py-2.5 sm:px-5 font-mono-hud">
          <div>
            <div className="text-[9px] text-slate-400 font-bold">BANKED CASH</div>
            <div className="text-sm sm:text-base font-bold text-emerald-400">
              £{bankedCash.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[9px] text-slate-400 font-bold">DEVON HP</div>
            <div className="text-sm sm:text-base font-bold text-slate-100">
              {hp} / {maxHp}
            </div>
          </div>
          <div>
            <div className="text-[9px] text-sky-400 font-bold">KEVLAR ARMOR</div>
            <div className="text-sm sm:text-base font-bold text-sky-300" data-testid="safehouse-armor">
              {armor} / {maxArmor}
            </div>
          </div>
        </div>

        {feedback && (
          <div
            data-testid="safehouse-feedback"
            className={`px-4 py-2 font-mono-hud text-xs font-bold border-b ${
              feedback.tone === 'ok'
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                : 'bg-red-950/70 border-red-500/50 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
          {/* 1. MACHETE STASH LOCKER */}
          <section className="border border-slate-700/80 bg-[#141924] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold tracking-wider text-slate-100">
                WEAPON STASH LOCKER
              </h3>
              <span className="font-mono-hud text-[10px] font-bold text-sky-300">
                ARREST-PROOF STORAGE
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Blades &amp; firearms kept in your locker cannot be confiscated if Met Police arrest you.
            </p>

            {/* Currently Carried Blade */}
            <div className="mt-3 flex items-center justify-between gap-2 border border-slate-700/80 bg-[#0d1118] px-3 py-2.5">
              <div className="min-w-0">
                <div className="font-mono-hud text-[10px] font-bold text-slate-400">
                  CURRENTLY CARRIED
                </div>
                <div
                  data-testid="safehouse-carried"
                  className={`font-display text-base font-extrabold tracking-wide truncate ${
                    equippedMachete ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  {equippedMachete ? MACHETES[equippedMachete].name : 'None — Unarmed'}
                </div>
              </div>
              <button
                type="button"
                disabled={!equippedMachete}
                onClick={handleStash}
                className={`px-3 py-1.5 font-display text-sm font-extrabold tracking-wider shrink-0 transition-colors ${
                  equippedMachete
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                    : 'bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed'
                }`}
              >
                STASH WEAPON
              </button>
            </div>

            {/* Stashed Blades List */}
            <div className="mt-2.5">
              <div className="font-mono-hud text-[10px] font-bold text-slate-400 mb-1.5">
                STORED IN LOCKER ({stashedMachetes.length})
              </div>
              {stashedMachetes.length === 0 ? (
                <div className="border border-dashed border-slate-700/80 px-3 py-2.5 text-xs text-slate-500 font-mono-hud">
                  Locker empty. Buy blades at Arches Blades &amp; Surplus or loot rival enforcers.
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {stashedMachetes.map((id, idx) => {
                    const spec = MACHETES[id];
                    return (
                      <div
                        key={`${id}-${idx}`}
                        className="flex items-center justify-between gap-2 border border-slate-700/70 bg-[#0f141d] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="font-display text-base font-bold text-slate-100 leading-tight">
                            {spec.name}
                          </div>
                          <div className="font-mono-hud text-[10px] text-slate-400">
                            {spec.tagline}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEquip(id)}
                          className="px-3 py-1.5 bg-amber-500 text-slate-950 font-display text-sm font-extrabold tracking-wider hover:bg-amber-400 transition-colors cursor-pointer shrink-0"
                        >
                          EQUIP {spec.shortName}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 2. REST & HEAL (FREE) */}
          <section className="border border-emerald-500/45 bg-[#101c19] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-lg font-extrabold tracking-wider text-emerald-300">
                REST &amp; LAY LOW
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Restores Devon to 100% HP and clears up to 2 Wanted Stars ({wantedStars}★ active).
              </p>
            </div>
            <button
              type="button"
              onClick={handleRest}
              className="px-4 py-2.5 bg-emerald-500 text-slate-950 font-display text-base font-extrabold tracking-wider hover:bg-emerald-400 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              REST &amp; HEAL (FREE)
            </button>
          </section>

          {/* 2.2 HOT CASH LAUNDERING & CONNECTIONS UPGRADE */}
          <section
            data-testid="safehouse-laundering"
            className="border border-amber-500/45 bg-[#19150d] p-3.5 flex flex-col gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-extrabold tracking-wider text-amber-300">
                  HOT CASH LAUNDERING
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Clean dirty crop &amp; street cash into Banked Cash. Current fixer cut:{' '}
                  <span className="font-mono-hud font-bold text-amber-200">{launderFeePct}%</span>.
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-hud text-[9px] font-bold text-amber-400/80">HOT CASH</div>
                <div
                  data-testid="safehouse-hot-cash"
                  className="font-mono-hud text-sm font-bold text-amber-300"
                >
                  £{hotCash.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-500/20">
              <button
                type="button"
                data-testid="safehouse-launder-btn"
                disabled={hotCash <= 0 || !onLaunderHotCash}
                onClick={handleLaunder}
                className={`px-3.5 py-2 font-display text-sm font-extrabold tracking-wider transition-colors ${
                  hotCash > 0 && onLaunderHotCash
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                    : 'bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed'
                }`}
              >
                LAUNDER £{hotCash.toLocaleString()} ({100 - launderFeePct}% NET)
              </button>

              <button
                type="button"
                data-testid="safehouse-launder-upgrade-btn"
                disabled={launderingUpgraded || !onUpgradeLaundering}
                onClick={handleUpgradeLaundering}
                className={`px-3 py-2 font-mono-hud text-[10px] font-extrabold tracking-wider transition-colors ${
                  launderingUpgraded
                    ? 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 cursor-default'
                    : canAffordLaunderUpgrade
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 cursor-pointer'
                    : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-amber-400/50 cursor-pointer'
                }`}
              >
                {launderingUpgraded
                  ? 'CONNECTIONS UPGRADED (10% CUT)'
                  : `CUT 20%→10% · £${LAUNDERING_UPGRADE_PRICE.toLocaleString()}`}
              </button>
            </div>
          </section>

          {/* 2.5 WARDROBE · DEVON HEADWEAR */}
          <section className="border border-amber-500/40 bg-[#17151c] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold tracking-wider text-amber-300">
                WARDROBE · HEADWEAR
              </h3>
              <span className="font-mono-hud text-[10px] font-bold text-slate-400">
                FREE STYLE TOGGLE
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {HEADWEAR_OPTIONS.map((opt) => {
                const active = devonHeadwear === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`safehouse-headwear-${opt.id}`}
                    onClick={() => {
                      onSetHeadwear(opt.id);
                      setFeedback({ text: `Headwear updated: ${opt.label}.`, tone: 'ok' });
                    }}
                    className={`px-2.5 py-2 text-left border transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-[#0d1118] text-slate-300 hover:border-amber-400/60'
                    }`}
                  >
                    <div className="font-display text-sm font-extrabold tracking-wider leading-tight">
                      {opt.label}
                    </div>
                    <div className="font-mono-hud text-[9px] text-slate-400 mt-0.5 leading-tight">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. KEVLAR PUFFER VEST (£1,000) */}
          <section className="border border-sky-500/45 bg-[#101824] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-extrabold tracking-wider text-sky-300">
                  KEVLAR PUFFER VEST
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Reinforced South London puffer vest. Adds a 100-point blue Armor bar above HP that absorbs on-foot melee &amp; taser hits first.
                </p>
              </div>
              <span className="font-mono-hud text-sm font-bold text-sky-300 shrink-0">
                £{KEVLAR_VEST_PRICE.toLocaleString()}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div className="flex-1 h-2.5 bg-slate-900 border border-sky-900/90 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${armorPct}%` }}
                />
              </div>
              <button
                type="button"
                disabled={armorFull}
                onClick={handleBuyVest}
                className={`px-4 py-2 font-display text-base font-extrabold tracking-wider transition-colors shrink-0 whitespace-nowrap ${
                  armorFull
                    ? 'bg-sky-950/60 border border-sky-500/40 text-sky-300 cursor-default'
                    : canAffordVest
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                    : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-sky-500/50 cursor-pointer'
                }`}
              >
                {armorFull
                  ? 'VEST AT 100%'
                  : `BUY VEST £${KEVLAR_VEST_PRICE.toLocaleString()}`}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
