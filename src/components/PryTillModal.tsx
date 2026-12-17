import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyIntimidateTap,
  FearMeterState,
  getFearRobberyConfig,
  stepFearMeter,
} from '../game/growAndPry';
import { MACHETES, PryTillTarget } from '../game/types';

interface PryTillModalProps {
  target: PryTillTarget;
  hasCrowbar?: boolean;
  onLatchHit: (strong: boolean) => void;
  onBladeSlip: () => void;
  onComplete: (bonusCash: number) => void;
  onBailOut: () => void;
}

export const PryTillModal: React.FC<PryTillModalProps> = ({
  target,
  hasCrowbar = false,
  onLatchHit,
  onBladeSlip,
  onComplete,
  onBailOut,
}) => {
  const config = getFearRobberyConfig(target.macheteId, hasCrowbar);
  const weapon = MACHETES[target.macheteId];
  const expectedBonus = Math.max(0, Math.round(target.payout * (config.payoutMultiplier - 1)));

  const [meter, setMeter] = useState<FearMeterState>({ fear: 8, nerve: 0 });
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    tone: 'neutral' | 'fear' | 'alarm' | 'done';
  }>({
    text: `TAP INTIMIDATE TO BREAK THE CLERK BEFORE THEY HIT THE PANIC BUTTON!`,
    tone: 'neutral',
  });

  const meterRef = useRef<FearMeterState>(meter);
  meterRef.current = meter;
  const completedRef = useRef(false);
  const onBladeSlipRef = useRef(onBladeSlip);
  onBladeSlipRef.current = onBladeSlip;

  // Lightweight 100ms tick loop for clerk composure decay & panic-button nerve (zero 60Hz React churn!)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (completedRef.current) return;
      const res = stepFearMeter(meterRef.current, config, 0.1);
      meterRef.current = res.next;
      setMeter(res.next);
      if (res.alarmTripped) {
        onBladeSlipRef.current();
        setStatusMsg({
          text: 'HESITATED TOO LONG! CLERK TRIPPED PANIC ALARM (+1★ MET ALERTED)!',
          tone: 'alarm',
        });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [config]);

  const handleIntimidate = useCallback(() => {
    if (completedRef.current) return;
    const res = applyIntimidateTap(meterRef.current, config, target.payout);
    meterRef.current = res.next;
    setMeter(res.next);
    onLatchHit(Boolean(weapon.isFirearm) || target.macheteId === 'tactical');

    if (res.completed) {
      completedRef.current = true;
      setStatusMsg({
        text:
          res.bonusCash > 0
            ? `CLERK BROKE! EMPTYING TILL (+£${res.bonusCash} FEAR BONUS)!`
            : 'CLERK BROKE! GRABBING TILL CASH!',
        tone: 'done',
      });
      onComplete(res.bonusCash);
    } else {
      const pct = Math.round(res.next.fear);
      setStatusMsg({
        text:
          pct >= 70
            ? `CLERK SHAKING (${pct}%)! ONE MORE PUSH!`
            : `FEAR RISING (${pct}%) · KEEP PRESSING WITH ${weapon.shortName}!`,
        tone: 'fear',
      });
    }
  }, [config, onComplete, onLatchHit, target.macheteId, target.payout, weapon.isFirearm, weapon.shortName]);

  // Desktop keyboard shortcuts: Space/Enter/J to intimidate, Escape to bail out
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ') {
        e.preventDefault();
        e.stopPropagation();
        handleIntimidate();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onBailOut();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [handleIntimidate, onBailOut]);

  const fearPct = Math.round(meter.fear);
  const nervePct = Math.round(meter.nerve);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopkeeper Fear Meter"
      data-testid="pry-till-modal"
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-3 pb-6 sm:p-4 bg-black/28 pointer-events-auto"
    >
      <div className="w-full max-w-md bg-[#0e1218]/92 border-2 border-red-500/85 shadow-[0_18px_50px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#1a1115]/95 border-b border-red-900/70">
          <div>
            <div className="font-mono-hud text-[10px] font-bold tracking-widest text-amber-400">
              {target.shopName.toUpperCase()} · £{target.payout}
              {expectedBonus > 0 ? ` (+£${expectedBonus} BONUS)` : ''}
            </div>
            <h2 className="font-display text-2xl font-extrabold tracking-wider text-slate-100 leading-none mt-0.5">
              SHOPKEEPER FEAR METER
            </h2>
          </div>

          <div className="text-right">
            <div className="font-mono-hud text-[10px] font-bold text-red-300">
              {weapon.shortName}
            </div>
            <div className="font-mono-hud text-[9px] text-amber-300/90">
              {config.threatLabel}
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Primary FEAR METER (0% -> 100%) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono-hud text-xs font-bold">
              <span className="text-red-300 tracking-wider">CLERK FEAR LEVEL</span>
              <span data-testid="fear-pct" className="text-amber-300">
                {fearPct}% / 100% (+{config.fearPerTap}%/TAP)
              </span>
            </div>

            <div
              data-testid="fear-meter-bar"
              className="relative h-9 bg-[#161922] border-2 border-slate-600/85 overflow-hidden select-none"
            >
              <div
                className={`h-full transition-all duration-100 ${
                  fearPct >= 75
                    ? 'bg-gradient-to-r from-red-600 via-amber-500 to-yellow-300'
                    : 'bg-gradient-to-r from-red-700 to-amber-500'
                }`}
                style={{ width: `${fearPct}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-center font-display text-sm font-extrabold tracking-widest text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {fearPct >= 100 ? 'TILL SURRENDERED!' : fearPct >= 70 ? 'PANICKING!' : 'INTIMIDATE TO 100%'}
              </div>
            </div>
          </div>

          {/* Secondary Clerk Panic-Button Nerve Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono-hud text-[10px] font-bold">
              <span className="text-slate-400">CLERK PANIC BUTTON RISK</span>
              <span className={nervePct >= 65 ? 'text-red-400' : 'text-slate-400'}>
                {nervePct}% {nervePct >= 65 ? '· ALMOST TRIPPED!' : ''}
              </span>
            </div>
            <div className="h-2 bg-slate-950 border border-slate-700/80 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  nervePct >= 65 ? 'bg-red-500' : 'bg-sky-500/80'
                }`}
                style={{ width: `${nervePct}%` }}
              />
            </div>
          </div>

          {/* Feedback Line */}
          <div
            data-testid="pry-status-msg"
            className={`px-2.5 py-1.5 text-center font-mono-hud text-[11px] font-bold border ${
              statusMsg.tone === 'alarm'
                ? 'bg-red-950/75 border-red-500/75 text-red-200'
                : statusMsg.tone === 'done'
                ? 'bg-emerald-950/75 border-emerald-400/80 text-emerald-200'
                : statusMsg.tone === 'fear'
                ? 'bg-amber-950/75 border-amber-400/80 text-amber-200'
                : 'bg-slate-900/75 border-slate-700 text-slate-300'
            }`}
          >
            {statusMsg.text}
          </div>

          {/* Touch-Friendly Primary INTIMIDATE Action + BAIL OUT */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="pry-blade-btn"
              onClick={handleIntimidate}
              className="flex-1 py-3.5 px-4 bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-display text-2xl font-extrabold tracking-wider shadow-[0_6px_20px_rgba(220,38,38,0.4)] transition-transform cursor-pointer select-none"
            >
              {weapon.isFirearm ? 'AIM & INTIMIDATE!' : 'INTIMIDATE (TAP!)'}
            </button>

            <button
              type="button"
              data-testid="pry-bail-btn"
              onClick={onBailOut}
              className="py-3.5 px-4 bg-[#1a1f29] border border-slate-500/80 hover:border-red-400/80 hover:text-red-200 text-slate-200 font-display text-lg font-bold tracking-wider cursor-pointer whitespace-nowrap"
            >
              BAIL OUT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
