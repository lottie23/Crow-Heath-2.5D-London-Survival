import React, { useState } from 'react';
import { FOOD_MENU, FOOD_MENU_ORDER, FoodItemId, FoodShop } from '../game/types';

interface TakeawayModalProps {
  shop: FoodShop;
  bankedCash: number;
  hotCash: number;
  footHp: number;
  footMaxHp: number;
  onBuyFood: (id: FoodItemId) => { ok: boolean; error?: string; hpRestored?: number; cost?: number };
  onClose: () => void;
}

const FoodIcon: React.FC<{ id: FoodItemId }> = ({ id }) => {
  if (id === 'wings') {
    return (
      <svg viewBox="0 0 64 44" className="w-16 h-11 shrink-0" aria-hidden="true">
        {/* Takeaway cardboard wings box */}
        <path d="M8 20 L56 20 L51 39 L13 39 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.5" />
        <rect x="8" y="16" width="48" height="5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
        {/* Crispy golden chicken wings peeking out */}
        <ellipse cx="22" cy="14" rx="7.5" ry="5" transform="rotate(-18 22 14)" fill="#d97706" stroke="#92400e" strokeWidth="1.2" />
        <ellipse cx="33" cy="12" rx="8" ry="5" fill="#f59e0b" stroke="#92400e" strokeWidth="1.2" />
        <ellipse cx="44" cy="14" rx="7.5" ry="5" transform="rotate(16 44 14)" fill="#b45309" stroke="#78350f" strokeWidth="1.2" />
        <text x="32" y="33" textAnchor="middle" fill="#fef3c7" fontSize="8" fontWeight="900" fontFamily="monospace">
          6PC
        </text>
      </svg>
    );
  }
  if (id === 'chicken_chips') {
    return (
      <svg viewBox="0 0 64 44" className="w-16 h-11 shrink-0" aria-hidden="true">
        {/* Classic white polystyrene/card takeaway box */}
        <rect x="7" y="18" width="50" height="21" rx="2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.4" />
        {/* Golden chips on left side */}
        <rect x="12" y="9" width="4" height="14" rx="1" transform="rotate(-8 14 16)" fill="#fde047" stroke="#ca8a04" strokeWidth="0.9" />
        <rect x="18" y="7" width="4" height="16" rx="1" transform="rotate(5 20 15)" fill="#facc15" stroke="#ca8a04" strokeWidth="0.9" />
        <rect x="24" y="10" width="4" height="13" rx="1" transform="rotate(-4 26 16)" fill="#fde047" stroke="#ca8a04" strokeWidth="0.9" />
        {/* Crispy southern-fried chicken piece on right */}
        <ellipse cx="42" cy="16" rx="11" ry="7" fill="#d97706" stroke="#78350f" strokeWidth="1.3" />
        <circle cx="38" cy="14" r="1.5" fill="#fef3c7" opacity="0.55" />
        <rect x="11" y="25" width="42" height="7" fill="#ea580c" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 44" className="w-16 h-11 shrink-0" aria-hidden="true">
      {/* Toasted sesame brioche bun top */}
      <path d="M12 20 C12 9 52 9 52 20 Z" fill="#d97706" stroke="#78350f" strokeWidth="1.4" />
      <circle cx="24" cy="14" r="1.1" fill="#fef3c7" />
      <circle cx="32" cy="12.5" r="1.1" fill="#fef3c7" />
      <circle cx="40" cy="14" r="1.1" fill="#fef3c7" />
      {/* Lettuce & melted cheese */}
      <rect x="11" y="20" width="42" height="3.5" rx="1" fill="#22c55e" />
      <polygon points="12,23 52,23 48,27 32,25 16,27" fill="#facc15" />
      {/* Crispy chicken/beef fillet patty */}
      <rect x="12" y="25" width="40" height="6.5" rx="2" fill="#92400e" stroke="#451a03" strokeWidth="1.2" />
      {/* Bottom bun */}
      <rect x="13" y="31.5" width="38" height="6" rx="2.5" fill="#b45309" stroke="#78350f" strokeWidth="1.3" />
    </svg>
  );
};

export const TakeawayModal: React.FC<TakeawayModalProps> = ({
  shop,
  bankedCash,
  hotCash,
  footHp,
  footMaxHp,
  onBuyFood,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const totalFunds = bankedCash + hotCash;
  const hpPct = Math.max(0, Math.min(100, Math.round((footHp / Math.max(1, footMaxHp)) * 100)));

  const handleOrder = (id: FoodItemId) => {
    const res = onBuyFood(id);
    if (res.ok) {
      const item = FOOD_MENU[id];
      setFeedback({
        text: `Safe bossman! Ate ${item.name} (+${res.hpRestored ?? item.healAmount} HP)`,
        tone: 'ok',
      });
    } else {
      setFeedback({
        text: res.error ?? 'Could not place order.',
        tone: 'err',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${shop.name} Takeaway Counter`}
    >
      <div className="estate-panel w-full max-w-lg border-2 border-[#d97706]/80 text-zinc-100 overflow-hidden">
        {/* Header Bar */}
        <div className="estate-sign-header px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.2em] text-amber-300/90">
              SOUTH LONDON HOT TAKEAWAY COUNTER
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white uppercase leading-tight">
              {shop.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-600 text-xs font-mono font-bold tracking-wider text-zinc-200 uppercase cursor-pointer"
          >
            EXIT COUNTER
          </button>
        </div>

        {/* Status Strip: Banked Cash, Hot Cash & Devon Health */}
        <div className="grid grid-cols-3 border-b border-zinc-800 bg-zinc-900/90 divide-x divide-zinc-800">
          <div className="px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-zinc-400">Banked Cash</div>
            <div className="text-sm sm:text-base font-black font-mono text-emerald-400">
              £{bankedCash.toLocaleString()}
            </div>
          </div>
          <div className="px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-zinc-400">Hot Cash</div>
            <div className="text-sm sm:text-base font-black font-mono text-amber-300">
              £{hotCash.toLocaleString()}
            </div>
          </div>
          <div className="px-3 py-2">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
              <span>Health</span>
              <span className="text-zinc-200 font-bold">
                {Math.round(footHp)}/{footMaxHp}
              </span>
            </div>
            <div className="mt-1 h-2 w-full bg-zinc-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  hpPct >= 70 ? 'bg-emerald-500' : hpPct >= 35 ? 'bg-amber-400' : 'bg-red-500'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-2 text-xs font-mono font-bold tracking-wide border-b ${
              feedback.tone === 'ok'
                ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/80 border-red-500/40 text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Takeaway Menu Items */}
        <div className="p-4 space-y-2.5">
          {FOOD_MENU_ORDER.map((id) => {
            const item = FOOD_MENU[id];
            const canAfford = totalFunds >= item.price;
            const atFullHp = footHp >= footMaxHp;
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-3 p-3 bg-zinc-900/90 border border-zinc-800 hover:border-orange-500/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FoodIcon id={id} />
                  <div className="min-w-0">
                    <div className="font-black text-sm sm:text-base text-white tracking-tight uppercase truncate">
                      {item.name}
                    </div>
                    <div className="text-xs text-zinc-400 leading-snug">{item.tagline}</div>
                    <div className="mt-1 text-[11px] font-mono font-bold text-emerald-400">
                      +{item.healAmount} HEALTH · INSTANT EAT
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOrder(id)}
                  disabled={!canAfford}
                  className={`shrink-0 px-3.5 py-2.5 font-mono text-xs font-black uppercase tracking-wider border transition-colors ${
                    !canAfford
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-600 cursor-not-allowed'
                      : atFullHp
                      ? 'bg-zinc-800 hover:bg-orange-600 border-orange-500/60 text-orange-200 hover:text-white cursor-pointer'
                      : 'bg-orange-600 hover:bg-orange-500 border-orange-400 text-white cursor-pointer'
                  }`}
                >
                  BUY £{item.price}
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer note */}
        <div className="px-4 py-2.5 bg-zinc-900/70 border-t border-zinc-800 flex items-center justify-between text-[11px] font-mono text-zinc-400">
          <span>HOT &amp; FRESH · ZERO POLICE HEAT INSIDE</span>
          <button
            type="button"
            onClick={onClose}
            className="text-orange-300 hover:text-orange-200 font-bold uppercase cursor-pointer"
          >
            BACK TO STREET
          </button>
        </div>
      </div>
    </div>
  );
};
