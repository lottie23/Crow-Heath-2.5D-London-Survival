import React, { useState } from 'react';
import {
  FIREARM_LIST,
  FirearmId,
  MacheteId,
  MacheteSpec,
  PISTOL_AMMO_PACK,
  PISTOL_AMMO_PRICE,
  SHOTGUN_AMMO_PACK,
  SHOTGUN_AMMO_PRICE,
  UNDERGROUND_ARMS_MIN_MISSION,
  UNDERGROUND_ARMS_MIN_REP,
} from '../game/types';

interface UndergroundArmourerModalProps {
  bankedCash: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
  unlocked: boolean;
  currentMissionIndex: number;
  streetRep: number;
  firearmAmmo?: Partial<Record<FirearmId, number>>;
  onBuyOrEquip: (id: MacheteId) => { ok: boolean; error?: string; purchased?: boolean };
  onBuyAmmo: (id: FirearmId) => { ok: boolean; error?: string; added?: number; total?: number };
  onClose: () => void;
}

const FirearmGraphic: React.FC<{ spec: MacheteSpec }> = ({ spec }) => {
  if (spec.id === 'shotgun') {
    return (
      <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
        <path
          d="M6 25 L16 14 L34 14 L34 21 L22 22 L14 31 Z"
          fill="#78350f"
          stroke="#451a03"
          strokeWidth="1.2"
        />
        <rect x="33" y="13" width="15" height="9" rx="1" fill="#d97706" stroke="#78350f" strokeWidth="1.1" />
        <rect x="48" y="12" width="54" height="4.5" rx="1" fill="#1f2937" stroke="#64748b" strokeWidth="1" />
        <rect x="48" y="16.5" width="54" height="4.5" rx="1" fill="#111827" stroke="#475569" strokeWidth="1" />
        <rect x="52" y="20" width="24" height="4.5" rx="1.5" fill="#92400e" />
        <circle cx="100" cy="11.5" r="1.5" fill="#fbbf24" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 112 36" className="w-24 h-8 shrink-0" aria-hidden="true">
      <path d="M28 17 L41 17 L37 33 L24 33 Z" fill="#5c3416" stroke="#29160a" strokeWidth="1.2" />
      <path d="M40 19 L50 19 L48 25 L39 25" fill="none" stroke="#94a3b8" strokeWidth="1.6" />
      <rect x="26" y="9" width="60" height="9" rx="1.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.2" />
      <rect x="86" y="10.5" width="12" height="5.5" rx="1" fill="#334155" stroke="#cbd5e1" strokeWidth="1" />
      <line x1="32" y1="10" x2="32" y2="17" stroke="#64748b" strokeWidth="1.2" />
      <line x1="36" y1="10" x2="36" y2="17" stroke="#64748b" strokeWidth="1.2" />
      <line x1="40" y1="10" x2="40" y2="17" stroke="#64748b" strokeWidth="1.2" />
      <rect x="82" y="7" width="3" height="2.5" fill="#fde047" />
    </svg>
  );
};

export const UndergroundArmourerModal: React.FC<UndergroundArmourerModalProps> = ({
  bankedCash,
  equippedMachete,
  stashedMachetes,
  unlocked,
  currentMissionIndex,
  streetRep,
  firearmAmmo = {},
  onBuyOrEquip,
  onBuyAmmo,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const handleAction = (spec: MacheteSpec) => {
    const res = onBuyOrEquip(spec.id);
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Cannot purchase right now.', tone: 'err' });
    } else {
      setFeedback({
        text: res.purchased
          ? `Acquired ${spec.name} with starter ammo. Bodies never drop guns — guard every round.`
          : `Equipped ${spec.name} from your Safe House locker.`,
        tone: 'ok',
      });
    }
  };

  const handleBuyAmmo = (id: FirearmId) => {
    const res = onBuyAmmo(id);
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Cannot buy ammo right now.', tone: 'err' });
    } else {
      const unit = id === 'shotgun' ? 'shells' : 'rounds';
      setFeedback({
        text: `Loaded +${res.added ?? 0} ${unit} (now ${res.total ?? 0} ${unit}).`,
        tone: 'ok',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-3 sm:p-5 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Ironworks Underground Armourer"
      data-testid="armourer-modal"
    >
      <div className="estate-panel w-full max-w-3xl max-h-[92vh] flex flex-col border border-[#d97706]/70 overflow-hidden">
        {/* Header */}
        <div className="estate-sign-header flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
          <div>
            <div className="font-mono-hud text-[10px] font-bold tracking-widest text-amber-400">
              IRONWORKS YARD · SHIPPING CONTAINER 09 · BLACK MARKET
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-slate-100 leading-tight mt-0.5">
              UNDERGROUND ARMOURER
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Underground Armourer"
            className="border border-slate-600 bg-[#1a1d1a] px-3 py-1.5 font-display text-sm font-bold tracking-wider text-slate-200 hover:border-amber-400 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            EXIT
          </button>
        </div>

        {/* Sub-bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0c0e0c] px-4 py-2 sm:px-5">
          <div className="flex items-baseline gap-2">
            <span className="font-mono-hud text-[10px] font-bold tracking-wider text-slate-400">
              BANKED CASH
            </span>
            <span className="font-mono-hud text-lg font-bold text-emerald-400">
              £{bankedCash.toLocaleString()}
            </span>
          </div>
          <span
            data-testid="armourer-access-badge"
            className={`font-mono-hud text-[10px] font-bold px-2 py-0.5 border ${
              unlocked
                ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                : 'border-red-500/60 bg-red-950/50 text-red-300'
            }`}
          >
            {unlocked
              ? 'VOUCHED · ACCESS GRANTED'
              : `LOCKED · MISSION ${currentMissionIndex + 1}/${UNDERGROUND_ARMS_MIN_MISSION + 1} · REP ${streetRep}/${UNDERGROUND_ARMS_MIN_REP}`}
          </span>
        </div>

        {feedback && (
          <div
            data-testid="armourer-feedback"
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
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {!unlocked && (
            <div className="md:col-span-2 border border-red-500/45 bg-[#1b1111] p-3 text-xs text-red-200 leading-relaxed">
              <div className="font-mono-hud text-[10px] font-extrabold tracking-widest text-red-400">
                SHUTTER BOLTED — NO UNKNOWN FACES
              </div>
              <p className="mt-1">
                The Ironworks Armourer refuses to deal with newcomers. Complete Chapter 3 (reach{' '}
                <strong>Mission {UNDERGROUND_ARMS_MIN_MISSION + 1}+</strong>) AND prove yourself with{' '}
                <strong>{UNDERGROUND_ARMS_MIN_REP}+ Street Rep</strong> to unlock black-market firearms.
              </p>
            </div>
          )}

          {FIREARM_LIST.map((spec) => {
            const firearmId = spec.id as FirearmId;
            const isEquipped = equippedMachete === spec.id;
            const isStashed = stashedMachetes.includes(spec.id);
            const isOwned = isEquipped || isStashed;
            const isLocked = !unlocked && !isOwned;
            const canAfford = bankedCash >= spec.price;
            const currentAmmo = Math.max(0, Math.floor(firearmAmmo[firearmId] ?? 0));
            const ammoPrice = firearmId === 'shotgun' ? SHOTGUN_AMMO_PRICE : PISTOL_AMMO_PRICE;
            const ammoPack = firearmId === 'shotgun' ? SHOTGUN_AMMO_PACK : PISTOL_AMMO_PACK;
            const ammoUnit = firearmId === 'shotgun' ? 'SHELLS' : 'RDS';

            return (
              <div
                key={spec.id}
                data-testid={`armourer-card-${spec.id}`}
                className={`border p-3.5 flex flex-col justify-between transition-colors ${
                  isEquipped
                    ? 'border-emerald-400/70 bg-[#101c16]'
                    : isLocked
                    ? 'border-slate-700/70 bg-[#131513] opacity-85'
                    : 'border-amber-500/55 bg-[#181611]'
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
                          CARRIED
                        </span>
                      )}
                      {!isEquipped && isStashed && (
                        <span className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 bg-sky-500/20 border border-sky-400/60 text-sky-300">
                          IN LOCKER
                        </span>
                      )}
                    </div>
                    <div className="font-mono-hud text-[11px] font-bold text-amber-300 mt-1">
                      {spec.tagline}
                    </div>
                  </div>
                  <FirearmGraphic spec={spec} />
                </div>

                <p className="text-xs text-slate-300 mt-2 leading-relaxed">{spec.description}</p>

                {isOwned && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 border border-amber-500/35 bg-[#120f0b] px-2.5 py-1.5">
                    <span
                      data-testid={`ammo-count-${firearmId}`}
                      className={`font-mono-hud text-[11px] font-bold ${
                        currentAmmo > 0 ? 'text-amber-300' : 'text-red-400'
                      }`}
                    >
                      AMMO: {currentAmmo} {ammoUnit}
                    </span>
                    <button
                      type="button"
                      data-testid={`buy-ammo-${firearmId}`}
                      onClick={() => handleBuyAmmo(firearmId)}
                      className={`px-2.5 py-1 font-mono-hud text-[10px] font-extrabold tracking-wider transition-colors cursor-pointer ${
                        bankedCash >= ammoPrice
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-amber-500/50'
                      }`}
                    >
                      +{ammoPack} {ammoUnit} · £{ammoPrice}
                    </button>
                  </div>
                )}

                <div className="mt-3 pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
                  <span className="font-mono-hud text-sm font-bold text-slate-200">
                    {isEquipped
                      ? 'ACTIVE · CONCEALED'
                      : isStashed
                      ? 'OWNED · SAFE HOUSE'
                      : `£${spec.price.toLocaleString()}`}
                  </span>
                  <button
                    type="button"
                    data-testid={`armourer-action-${spec.id}`}
                    disabled={isEquipped || isLocked}
                    onClick={() => handleAction(spec)}
                    className={`px-4 py-2 font-display text-base font-extrabold tracking-wider transition-colors ${
                      isEquipped
                        ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 cursor-default'
                        : isLocked
                        ? 'bg-slate-900 border border-red-500/40 text-red-300/80 cursor-not-allowed'
                        : isStashed
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                        : canAfford
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                        : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-amber-500/50 cursor-pointer'
                    }`}
                  >
                    {isEquipped
                      ? 'EQUIPPED'
                      : isLocked
                      ? 'LOCKED'
                      : isStashed
                      ? `EQUIP ${spec.shortName}`
                      : `BUY £${spec.price.toLocaleString()}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
