import React, { useState } from 'react';
import {
  CROWBAR_PRICE,
  FirearmId,
  MacheteId,
  MacheteSpec,
  MELEE_BLADE_LIST,
  UNDERGROUND_ARMS_MIN_MISSION,
  UNDERGROUND_ARMS_MIN_REP,
} from '../game/types';

interface BladeShopModalProps {
  bankedCash: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
  hasCrowbar?: boolean;
  undergroundGunsUnlocked?: boolean;
  firearmAmmo?: Partial<Record<FirearmId, number>>;
  onBuyOrEquip: (id: MacheteId) => { ok: boolean; error?: string; purchased?: boolean };
  onBuyAmmo?: (id: FirearmId) => { ok: boolean; error?: string; added?: number; total?: number };
  onBuyCrowbar?: () => { ok: boolean; error?: string };
  onClose: () => void;
}

const MacheteGraphic: React.FC<{ spec: MacheteSpec }> = ({ spec }) => {
  if (spec.id === 'rusty') {
    return (
      <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
        {/* Grip */}
        <rect x="4" y="15" width="24" height="7" rx="2" fill="#292524" stroke="#57534e" strokeWidth="1.2" />
        <rect x="26" y="12" width="4" height="13" rx="1" fill="#44403c" />
        {/* Weathered straight blade */}
        <path
          d="M30 14 L96 11 L107 18 L94 23 L30 22 Z"
          fill={spec.bladeColor}
          stroke="#44403c"
          strokeWidth="1.2"
        />
        <path d="M30 20 L95 21 L105 18" stroke={spec.edgeColor} strokeWidth="1.6" fill="none" />
        {/* Rust spots */}
        <circle cx="54" cy="16" r="2.2" fill="#9a3412" opacity="0.6" />
        <circle cx="76" cy="17" r="1.8" fill="#9a3412" opacity="0.5" />
      </svg>
    );
  }
  if (spec.id === 'serrated') {
    return (
      <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
        {/* Taped tactical grip */}
        <rect x="4" y="15" width="24" height="7" rx="2" fill="#18181b" stroke="#71717a" strokeWidth="1.2" />
        <line x1="10" y1="15" x2="12" y2="22" stroke="#52525b" strokeWidth="1.4" />
        <line x1="17" y1="15" x2="19" y2="22" stroke="#52525b" strokeWidth="1.4" />
        <rect x="26" y="11" width="4" height="15" rx="1" fill="#3f3f46" />
        {/* Saw-backed curved jungle blade */}
        <path
          d="M30 14 L38 11 L43 14 L49 11 L54 14 L60 11 L65 14 L71 11 L77 14 L95 10 L108 17 L93 24 L30 22 Z"
          fill={spec.bladeColor}
          stroke="#475569"
          strokeWidth="1.2"
        />
        <path d="M31 20 L93 22 L106 17" stroke={spec.edgeColor} strokeWidth="1.8" fill="none" />
      </svg>
    );
  }
  if (spec.id === 'shotgun') {
    return (
      <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
        {/* Sawed walnut pistol-grip stock */}
        <path
          d="M6 25 L16 14 L34 14 L34 21 L22 22 L14 31 Z"
          fill="#78350f"
          stroke="#451a03"
          strokeWidth="1.2"
        />
        {/* Brass break-action receiver */}
        <rect x="33" y="13" width="15" height="9" rx="1" fill="#d97706" stroke="#78350f" strokeWidth="1.1" />
        {/* Twin side-by-side blued-steel sawn-off barrels */}
        <rect x="48" y="12" width="54" height="4.5" rx="1" fill="#1f2937" stroke="#64748b" strokeWidth="1" />
        <rect x="48" y="16.5" width="54" height="4.5" rx="1" fill="#111827" stroke="#475569" strokeWidth="1" />
        {/* Wood forend grip */}
        <rect x="52" y="20" width="24" height="4.5" rx="1.5" fill="#92400e" />
        {/* Gold front bead sight */}
        <circle cx="100" cy="11.5" r="1.5" fill="#fbbf24" />
      </svg>
    );
  }
  if (spec.id === 'ww2_pistol') {
    return (
      <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
        {/* Vintage 1944 walnut checkered grip */}
        <path
          d="M28 17 L41 17 L37 33 L24 33 Z"
          fill="#5c3416"
          stroke="#29160a"
          strokeWidth="1.2"
        />
        {/* Trigger guard */}
        <path d="M40 19 L50 19 L48 25 L39 25" fill="none" stroke="#94a3b8" strokeWidth="1.6" />
        {/* Blued steel slide & long vintage barrel */}
        <rect x="26" y="9" width="60" height="9" rx="1.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.2" />
        <rect x="86" y="10.5" width="12" height="5.5" rx="1" fill="#334155" stroke="#cbd5e1" strokeWidth="1" />
        {/* Rear serrations + brass sight */}
        <line x1="32" y1="10" x2="32" y2="17" stroke="#64748b" strokeWidth="1.2" />
        <line x1="36" y1="10" x2="36" y2="17" stroke="#64748b" strokeWidth="1.2" />
        <line x1="40" y1="10" x2="40" y2="17" stroke="#64748b" strokeWidth="1.2" />
        <rect x="82" y="7" width="3" height="2.5" fill="#fde047" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
      {/* Heavy reinforced grip */}
      <rect x="3" y="14" width="25" height="8" rx="2" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.1" />
      <rect x="26" y="10" width="5" height="16" rx="1" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
      {/* Wide heavy cleaver blade */}
      <path
        d="M31 12 L94 7 L108 16 L98 27 L31 23 Z"
        fill={spec.bladeColor}
        stroke="#0f172a"
        strokeWidth="1.3"
      />
      {/* Fuller slot */}
      <line x1="40" y1="15" x2="82" y2="13" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
      {/* Bright cyan-steel sharpened bevel */}
      <path d="M32 21 L97 25 L106 16" stroke={spec.edgeColor} strokeWidth="2.1" fill="none" />
    </svg>
  );
};

const StatBar: React.FC<{ label: string; value: number; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div className="flex items-center gap-2">
    <span className="font-mono-hud text-[10px] font-bold text-slate-400 w-14 shrink-0">
      {label}
    </span>
    <div className="flex-1 h-1.5 bg-slate-900 border border-slate-700/80 overflow-hidden">
      <div className="h-full" style={{ width: `${Math.min(100, value)}%`, backgroundColor: color }} />
    </div>
  </div>
);

export const BladeShopModal: React.FC<BladeShopModalProps> = ({
  bankedCash,
  equippedMachete,
  stashedMachetes,
  hasCrowbar = false,
  undergroundGunsUnlocked = false,
  firearmAmmo = {},
  onBuyOrEquip,
  onBuyAmmo,
  onBuyCrowbar,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const handleAction = (spec: MacheteSpec) => {
    const res = onBuyOrEquip(spec.id);
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Insufficient Banked Cash', tone: 'err' });
    } else {
      setFeedback({
        text: res.purchased
          ? `Bought & equipped ${spec.name}. Concealed in your jacket until you strike — shops are now robbable!`
          : `Equipped ${spec.name} from your Safe House locker.`,
        tone: 'ok',
      });
    }
  };

  const handleCrowbarBuy = () => {
    if (!onBuyCrowbar) return;
    const res = onBuyCrowbar();
    if (!res.ok) {
      setFeedback({ text: res.error ?? `Need £${CROWBAR_PRICE} Banked Cash`, tone: 'err' });
    } else {
      setFeedback({
        text: 'Bought Tactical Crowbar! Car-jacking & till/safe prying time cut in half.',
        tone: 'ok',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-3 sm:p-5 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Arches Blades and Surplus"
      data-testid="blade-shop-modal"
    >
      <div className="estate-panel w-full max-w-4xl max-h-[92vh] flex flex-col border border-[#d97706]/65 overflow-hidden">
        {/* Header */}
        <div className="estate-sign-header flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
          <div>
            <div className="font-mono-hud text-[10px] font-bold tracking-widest text-amber-400">
              THE VIADUCT ARCHES · ARCH 13 · BACK-ALLEY
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-slate-100 leading-tight mt-0.5">
              ARCHES BLADES &amp; SURPLUS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Blade Shop"
            className="border border-slate-600 bg-[#1a1e28] px-3 py-1.5 font-display text-sm font-bold tracking-wider text-slate-200 hover:border-red-400 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            EXIT
          </button>
        </div>

        {/* Sub-bar: Banked Cash + Tip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0d1016] px-4 py-2 sm:px-5">
          <div className="flex items-baseline gap-2">
            <span className="font-mono-hud text-[10px] font-bold tracking-wider text-slate-400">
              BANKED CASH
            </span>
            <span
              data-testid="bladeshop-banked"
              className="font-mono-hud text-lg font-bold text-emerald-400"
            >
              £{bankedCash.toLocaleString()}
            </span>
          </div>
          <span className="font-mono-hud text-[10px] text-amber-300/90">
            STRICTLY STEEL &amp; TOOLS · CONCEALED IN JACKET UNTIL COMBAT
          </span>
        </div>

        {feedback && (
          <div
            data-testid="bladeshop-feedback"
            className={`px-4 py-2 font-mono-hud text-xs font-bold border-b ${
              feedback.tone === 'ok'
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                : 'bg-red-950/70 border-red-500/50 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Blades, Crowbar Tool & Black-Market Firearms Inventory */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Heavy Steel Crowbar (£150) — Halves Car-Jacking & Safe/Till Prying Time */}
          <div
            data-testid="blade-card-crowbar"
            className={`border p-3 flex flex-col justify-between transition-colors ${
              hasCrowbar
                ? 'border-emerald-400/70 bg-[#101c19]'
                : 'border-cyan-500/55 bg-[#101922]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-xl font-extrabold tracking-wide text-slate-100 leading-none">
                    Heavy Steel Crowbar
                  </h3>
                  <span className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 bg-cyan-500/20 border border-cyan-400/70 text-cyan-200">
                    STREET TOOL
                  </span>
                  {hasCrowbar && (
                    <span className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 bg-emerald-500/20 border border-emerald-400/60 text-emerald-300">
                      OWNED
                    </span>
                  )}
                </div>
                <div className="font-mono-hud text-[11px] font-bold text-cyan-300 mt-1">
                  2X FASTER CAR-JACKING &amp; SAFE PRYING
                </div>
              </div>
              <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
                <path
                  d="M12 22 L84 22 Q98 22 98 11 Q98 6 91 6 L85 11"
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M8 22 L18 19 L18 25 Z"
                  fill="#cbd5e1"
                />
                <circle cx="88" cy="9" r="2.2" fill="#e2e8f0" />
              </svg>
            </div>

            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Forged red-iron pry bar from Arch 13. Permanently cuts car-jacking &amp; shop till /
              stash-safe prying time in half.
            </p>

            <div className="mt-3 pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
              <span className="font-mono-hud text-sm font-bold text-slate-200">
                {hasCrowbar ? 'PASSIVE · ALWAYS ACTIVE' : `£${CROWBAR_PRICE}`}
              </span>
              <button
                type="button"
                data-testid="buy-crowbar-btn"
                disabled={hasCrowbar}
                onClick={handleCrowbarBuy}
                className={`px-4 py-2 font-display text-base font-extrabold tracking-wider transition-colors ${
                  hasCrowbar
                    ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 cursor-default'
                    : bankedCash >= CROWBAR_PRICE
                    ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 cursor-pointer'
                    : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-cyan-500/50 cursor-pointer'
                }`}
              >
                {hasCrowbar ? 'OWNED' : `BUY £${CROWBAR_PRICE}`}
              </button>
            </div>
          </div>

          {MELEE_BLADE_LIST.map((spec) => {
            const isEquipped = equippedMachete === spec.id;
            const isStashed = stashedMachetes.includes(spec.id);
            const canAfford = bankedCash >= spec.price;

            const dmgStat = Math.round((spec.damage / 92) * 95);
            const speedStat = Math.round(((0.42 - spec.cooldown) / 0.22) * 100);
            const cleaveStat = Math.round((spec.cleaveHalfAngle / 1.62) * 100);

            return (
              <div
                key={spec.id}
                data-testid={`blade-card-${spec.id}`}
                className={`border p-3 flex flex-col justify-between transition-colors ${
                  isEquipped
                    ? 'border-emerald-400/70 bg-[#101c19]'
                    : 'border-slate-700/80 bg-[#151821]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-xl font-extrabold tracking-wide text-slate-100 leading-none">
                        {spec.name}
                      </h3>
                      {isEquipped && (
                        <span className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 bg-emerald-500/20 border border-emerald-400/60 text-emerald-300">
                          CARRIED · CONCEALED
                        </span>
                      )}
                      {!isEquipped && isStashed && (
                        <span className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 bg-sky-500/20 border border-sky-400/60 text-sky-300">
                          IN LOCKER
                        </span>
                      )}
                    </div>
                    <div className="font-mono-hud text-[11px] font-bold text-red-300 mt-1">
                      {spec.tagline}
                    </div>
                  </div>
                  <MacheteGraphic spec={spec} />
                </div>

                <p className="text-xs text-slate-300 mt-2 leading-relaxed">{spec.description}</p>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-x-3 gap-y-1.5">
                  <StatBar label="DAMAGE" value={dmgStat} color="#ef4444" />
                  <StatBar label="SPEED" value={speedStat} color="#f59e0b" />
                  <StatBar label="CLEAVE" value={cleaveStat} color="#38bdf8" />
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
                  <span className="font-mono-hud text-sm font-bold text-slate-200">
                    {isEquipped
                      ? 'CONCEALED IN JACKET'
                      : isStashed
                      ? 'OWNED · SAFE HOUSE'
                      : `£${spec.price.toLocaleString()}`}
                  </span>

                  <button
                    type="button"
                    data-testid={`weapon-action-${spec.id}`}
                    disabled={isEquipped}
                    onClick={() => handleAction(spec)}
                    className={`px-4 py-2 font-display text-base font-extrabold tracking-wider transition-colors ${
                      isEquipped
                        ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 cursor-default'
                        : isStashed
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                        : canAfford
                        ? 'bg-red-500 text-white hover:bg-red-400 cursor-pointer'
                        : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-red-500/50 cursor-pointer'
                    }`}
                  >
                    {isEquipped
                      ? 'EQUIPPED'
                      : isStashed
                      ? `EQUIP ${spec.shortName}`
                      : `BUY £${spec.price.toLocaleString()}`}
                  </button>
                </div>
              </div>
            );
          })}

          {/* Street Rumour Notice — Firearms strictly locked to hidden Ironworks shipping container */}
          <div className="md:col-span-2 border border-amber-500/35 bg-[#16120c] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono-hud text-[10px] font-bold tracking-widest text-amber-400">
                NO STRAPS SOLD AT ARCH 13
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {undergroundGunsUnlocked
                  ? 'Word is the Underground Armourer opened Container 09 deep inside Ironworks Yard (South-West). Bring serious cash.'
                  : `Looking for firearms? Arch 13 only sells steel. Complete Chapter 3 (Mission ${UNDERGROUND_ARMS_MIN_MISSION + 1}+) AND earn ${UNDERGROUND_ARMS_MIN_REP}+ Rep to unlock the hidden Ironworks shipping container.`}
              </p>
            </div>
            <span className="font-mono-hud text-[10px] font-bold px-2 py-1 border border-amber-500/50 text-amber-300 bg-amber-950/40 shrink-0">
              {undergroundGunsUnlocked ? 'IRONWORKS CONTAINER 09 OPEN' : 'LOCKED · IRONWORKS'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
