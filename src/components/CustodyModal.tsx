import React from 'react';
import { ArrestSummary, CUSTODY_DURATION } from '../game/types';

interface CustodyModalProps {
  arrest: ArrestSummary;
}

export const CustodyModal: React.FC<CustodyModalProps> = ({ arrest }) => {
  const progressPct = Math.max(
    0,
    Math.min(100, ((CUSTODY_DURATION - arrest.remainingSeconds) / CUSTODY_DURATION) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090e]/88 p-4 pointer-events-auto"
      role="alertdialog"
      aria-modal="true"
      aria-label="Busted - Crow Heath Custody Cell"
      data-testid="custody-modal"
    >
      {/* Subtle gritty custody cell vertical bars */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, transparent, transparent 62px, #334155 62px, #334155 70px)',
        }}
      />

      <div className="relative w-full max-w-md border-2 border-red-500/75 bg-[#0f131b] shadow-[0_0_50px_rgba(220,38,38,0.28)] overflow-hidden">
        {/* Top Met Police Red/Blue Stripe */}
        <div className="h-1.5 w-full flex">
          <div className="flex-1 bg-red-600" />
          <div className="flex-1 bg-blue-500" />
          <div className="flex-1 bg-red-600" />
          <div className="flex-1 bg-blue-500" />
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-center">
            <div className="font-mono-hud text-[10px] font-bold tracking-[0.22em] text-blue-300">
              METROPOLITAN CUSTODY SUITE · BOOKING SHEET
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wider text-red-500 mt-1 leading-tight">
              BUSTED — CROW HEATH CUSTODY CELL
            </h2>
          </div>

          {/* Confiscated Items Manifest */}
          <div className="mt-5 border-y border-slate-800 py-3.5 flex flex-col gap-2.5 font-mono-hud text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">HOT CASH CONFISCATED</span>
              <span className="font-bold text-red-400 text-sm">
                £{arrest.hotCashSeized.toLocaleString()}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">CARRIED WEAPON SEIZED</span>
              <span
                className={`font-bold text-sm ${
                  arrest.macheteConfiscated ? 'text-red-300' : 'text-slate-500'
                }`}
              >
                {arrest.macheteConfiscated ?? 'None Carried'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">CUSTODY BAIL FEE</span>
              <span className="font-bold text-amber-300 text-sm">
                {arrest.bailFeeCharged > 0
                  ? `£${arrest.bailFeeCharged.toLocaleString()} (from Banked)`
                  : '£0 (No Banked Funds)'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
              <span className="text-sky-300">SAFE HOUSE STASH LOCKER</span>
              <span className="font-bold text-emerald-300 text-xs">
                {arrest.stashedMachetesSafe} blade{arrest.stashedMachetesSafe === 1 ? '' : 's'} safe
              </span>
            </div>
          </div>

          {/* Release Countdown */}
          <div className="mt-4">
            <div className="flex items-center justify-between font-mono-hud text-[11px] text-slate-300 mb-1.5">
              <span>RELEASE OUTSIDE CROW HEATH POLICE STATION</span>
              <span className="font-bold text-sky-300">
                {arrest.remainingSeconds.toFixed(1)}s
              </span>
            </div>
            <div className="h-2 w-full bg-slate-900 border border-slate-700 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2 text-center font-mono-hud text-[10px] text-slate-400">
              WANTED STARS CLEARED TO 0★ · RESTORING DEVON TO 75 HP
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
