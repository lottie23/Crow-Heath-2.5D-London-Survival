import React, { useEffect, useRef, useState } from 'react';
import { getRadioStationInfo, shouldSuppressDuplicateHudBanner } from '../game/releasePolish';
import { HudSnapshot, InputState, MACHETES } from '../game/types';
import { LiveCommsPopup, StoryObjectiveBar } from './CutsceneOverlay';

interface GameHUDProps {
  hud: HudSnapshot;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onTouchControl: (control: keyof InputState, pressed: boolean) => void;
  onJoystickMove: (x: number, y: number) => void;
  onToggleExitEnterCar: () => void;
  onPunch: () => void;
  onKick: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenPhone: () => void;
  onOpenMap: () => void;
  onClearGps: () => void;
  onContextAction?: () => void;
  onCycleRadio?: () => void;
  onThrowProjectile?: () => void;
  onExitInterior?: () => void;
  onInteriorRob?: () => void;
  onKickDrezDoor?: () => void;
  onStopSearchRespond?: (choice: 'comply' | 'run') => void;
}

interface VirtualJoystickProps {
  mode: '360' | 'steer';
  resetKey: string;
  onMove: (x: number, y: number) => void;
}

const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ mode, resetKey, onMove }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const maxRadius = mode === 'steer' ? 46 : 44;

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onMove(0, 0);
  };

  useEffect(() => {
    resetStick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, mode]);

  useEffect(() => {
    const onBlur = () => resetStick();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      pointerIdRef.current = null;
      onMove(0, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = mode === 'steer' ? 0 : clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    const nx = dx / maxRadius;
    const ny = mode === 'steer' ? 0 : dy / maxRadius;
    setKnob({ x: dx, y: dy, active: true });
    onMove(nx, ny);
  };

  const mag = Math.hypot(knob.x, knob.y) / maxRadius;
  const sprintingRing = mode === '360' && knob.active && mag >= 0.82;

  if (mode === 'steer') {
    return (
      <div
        ref={baseRef}
        data-testid="joystick-driving"
        aria-label="Steering Joystick"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pointerIdRef.current !== null) return;
          pointerIdRef.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore if pointer capture unavailable
          }
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          resetStick();
        }}
        onLostPointerCapture={() => {
          if (pointerIdRef.current !== null) resetStick();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative w-[156px] h-[94px] sm:w-[172px] sm:h-[100px] rounded-full border-2 select-none touch-none flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-colors ${
          knob.active
            ? 'bg-[#121722]/82 border-amber-400/90'
            : 'bg-[#0c1018]/72 border-slate-500/70'
        }`}
      >
        {/* Horizontal track rail */}
        <div className="absolute inset-x-5 h-2 rounded-full bg-slate-800/90 border border-slate-600/50 pointer-events-none" />
        {/* Left & right directional arrows */}
        <svg
          className={`absolute left-3.5 w-5 h-5 pointer-events-none transition-colors ${
            knob.x < -8 ? 'text-amber-300' : 'text-slate-400/75'
          }`}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M15.4 5.4L8.8 12l6.6 6.6-1.4 1.4L6 12l8-8 1.4 1.4z" />
        </svg>
        <svg
          className={`absolute right-3.5 w-5 h-5 pointer-events-none transition-colors ${
            knob.x > 8 ? 'text-amber-300' : 'text-slate-400/75'
          }`}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M8.6 18.6L15.2 12 8.6 5.4 10 4l8 8-8 8-1.4-1.4z" />
        </svg>
        <span className="absolute bottom-1.5 font-mono-hud text-[9px] font-bold tracking-widest text-slate-400/85 pointer-events-none">
          STEER
        </span>
        {/* Smooth analog steering thumb puck */}
        <div
          className={`w-14 h-14 rounded-full border-2 flex items-center justify-center pointer-events-none shadow-xl ${
            knob.active
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-white text-slate-950 scale-105'
              : 'bg-gradient-to-b from-slate-700 to-slate-900 border-amber-400/70 text-amber-200'
          }`}
          style={{
            transform: `translate3d(${knob.x.toFixed(1)}px, 0px, 0)`,
          }}
        >
          <div className="w-4 h-4 rounded-full border-2 border-current opacity-75" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={baseRef}
      data-testid="joystick-onfoot"
      aria-label="360 Movement Joystick"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if pointer capture unavailable
        }
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        resetStick();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        resetStick();
      }}
      onLostPointerCapture={() => {
        if (pointerIdRef.current !== null) resetStick();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative w-[144px] h-[144px] sm:w-[158px] sm:h-[158px] rounded-full border-2 select-none touch-none flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.68)] transition-colors ${
        sprintingRing
          ? 'bg-[#0b1b2b]/86 border-cyan-300 shadow-[0_0_20px_rgba(56,189,248,0.5)]'
          : knob.active
          ? 'bg-[#0b1929]/82 border-sky-400'
          : 'bg-[#09121e]/76 border-sky-500/75'
      }`}
    >
      {/* Inner deadzone / guide ring */}
      <div className="absolute w-[84px] h-[84px] rounded-full border border-sky-400/40 pointer-events-none" />
      {/* Subtle compass chevrons */}
      <svg className="absolute top-2 w-4 h-4 text-sky-300/70 pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
        <path d="M7.4 15.4L12 10.8l4.6 4.6L18 14l-6-6-6 6 1.4 1.4z" />
      </svg>
      <svg className="absolute bottom-2 w-4 h-4 text-sky-300/70 pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
        <path d="M7.4 8.6L12 13.2l4.6-4.6L18 10l-6 6-6-6 1.4-1.4z" />
      </svg>
      <svg className="absolute left-2 w-4 h-4 text-sky-300/70 pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
        <path d="M15.4 5.4L8.8 12l6.6 6.6-1.4 1.4L6 12l8-8 1.4 1.4z" />
      </svg>
      <svg className="absolute right-2 w-4 h-4 text-sky-300/70 pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
        <path d="M8.6 18.6L15.2 12 8.6 5.4 10 4l8 8-8 8-1.4-1.4z" />
      </svg>
      {sprintingRing && (
        <span className="absolute -top-5 font-mono-hud text-[9px] font-bold tracking-widest text-sky-300 bg-[#09131f]/90 border border-sky-400/60 px-1.5 py-0.5 pointer-events-none">
          SPRINT
        </span>
      )}
      {/* Responsive floating blue thumb puck */}
      <div
        className={`w-[58px] h-[58px] rounded-full border-2 flex items-center justify-center pointer-events-none shadow-2xl ${
          sprintingRing
            ? 'bg-gradient-to-b from-cyan-300 to-sky-500 border-white text-slate-950'
            : knob.active
            ? 'bg-gradient-to-b from-sky-300 to-sky-500 border-white text-slate-950'
            : 'bg-gradient-to-b from-slate-700 to-slate-900 border-sky-400/80 text-sky-200'
        }`}
        style={{
          transform: `translate3d(${knob.x.toFixed(1)}px, ${knob.y.toFixed(1)}px, 0)`,
        }}
      >
        <div className="w-5 h-5 rounded-full border-2 border-current opacity-75" />
      </div>
    </div>
  );
};

const StarIcon: React.FC<{
  active: boolean;
  pulse: boolean;
  swat?: boolean;
  evading?: boolean;
}> = ({ active, pulse, swat = false, evading = false }) => (
  <svg
    viewBox="0 0 24 24"
    className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-150 ${
      active ? (evading ? 'scale-105 animate-pulse' : 'scale-105') : 'scale-95 opacity-45'
    }`}
    aria-hidden="true"
  >
    <path
      d="M12 2.4l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.2l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.4z"
      fill={
        active
          ? evading
            ? '#94a3b8'
            : swat
            ? '#ef4444'
            : pulse
            ? '#facc15'
            : '#f59e0b'
          : '#181c24'
      }
      stroke="#090b0f"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {active && (
      <path
        d="M12 5.4l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5L12 5.4z"
        fill={evading ? '#e2e8f0' : swat ? '#fecaca' : '#fef08a'}
        opacity="0.6"
      />
    )}
  </svg>
);

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  minimapRef,
  onTouchControl,
  onJoystickMove,
  onToggleExitEnterCar,
  onPunch,
  onKick,
  onToggleMute,
  onPause,
  onOpenPhone,
  onOpenMap,
  onClearGps,
  onContextAction,
  onCycleRadio,
  onThrowProjectile,
  onExitInterior,
  onInteriorRob,
  onKickDrezDoor,
  onStopSearchRespond,
}) => {
  const [ghostHp, setGhostHp] = useState(hud.hp);
  const activeTouches = useRef<Partial<Record<keyof InputState, boolean>>>({
    gas: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    sprint: false,
    block: false,
  });
  const activePointerIds = useRef<Partial<Record<keyof InputState, number>>>({});
  const attackHoldIntervalRef = useRef<number | null>(null);
  const onPunchRef = useRef(onPunch);
  onPunchRef.current = onPunch;
  const [pressedVisual, setPressedVisual] = useState<Record<string, boolean>>({});

  const inCustody = hud.arrestOverlay !== null || hud.pryTillTarget !== null;

  const stopAttackHold = () => {
    if (attackHoldIntervalRef.current !== null) {
      window.clearInterval(attackHoldIntervalRef.current);
      attackHoldIntervalRef.current = null;
    }
    setPressedVisual((prev) => (prev.punch ? { ...prev, punch: false } : prev));
  };

  // Hard-reset ghost HP, joystick, attack hold & all touch button visual/input states whenever switching driving <-> onfoot,
  // hijacking into a new vehicle, pausing, prying a till, or entering custody so no button ever sticks or duplicates!
  useEffect(() => {
    setGhostHp(hud.hp);
    stopAttackHold();
    setPressedVisual({});
    activePointerIds.current = {};
    onJoystickMove(0, 0);
    const keys: Array<keyof InputState> = ['gas', 'brake', 'left', 'right', 'handbrake', 'sprint', 'block'];
    for (const k of keys) {
      if (activeTouches.current[k]) {
        activeTouches.current[k] = false;
        onTouchControl(k, false);
      }
    }
  }, [hud.mode, hud.carWrecked, hud.currentVehicleName, hud.phase, inCustody, onTouchControl, onJoystickMove]);

  // Safety release if window loses focus mid-touch hold on mobile Safari / Chrome
  useEffect(() => {
    const clearAll = () => {
      stopAttackHold();
      activePointerIds.current = {};
      setPressedVisual({});
      onJoystickMove(0, 0);
      const keys: Array<keyof InputState> = ['gas', 'brake', 'left', 'right', 'handbrake', 'sprint', 'block'];
      for (const k of keys) {
        if (activeTouches.current[k]) {
          activeTouches.current[k] = false;
          onTouchControl(k, false);
        }
      }
    };
    window.addEventListener('blur', clearAll);
    return () => {
      stopAttackHold();
      window.removeEventListener('blur', clearAll);
    };
  }, [onTouchControl, onJoystickMove]);

  useEffect(() => {
    if (hud.hp >= ghostHp) {
      setGhostHp(hud.hp);
      return;
    }
    const timer = window.setTimeout(() => {
      setGhostHp(hud.hp);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [hud.hp, ghostHp]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / Math.max(1, hud.maxHp)) * 100));
  const hpBarColor = hpPct > 55 ? '#10b981' : hpPct > 28 ? '#f59e0b' : '#ef4444';
  const armorPct = Math.max(0, Math.min(100, (hud.armor / Math.max(1, hud.maxArmor)) * 100));

  const releaseTouchControl = (control: keyof InputState, pointerId?: number) => {
    const trackedId = activePointerIds.current[control];
    if (pointerId !== undefined && trackedId !== undefined && trackedId !== pointerId) {
      return;
    }
    delete activePointerIds.current[control];
    if (!activeTouches.current[control]) return;
    activeTouches.current[control] = false;
    setPressedVisual((prev) => (prev[control] ? { ...prev, [control]: false } : prev));
    onTouchControl(control, false);
  };

  const bindTouchPad = (control: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (activePointerIds.current[control] !== undefined) return;
      activePointerIds.current[control] = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture unavailable
      }
      activeTouches.current[control] = true;
      setPressedVisual((prev) => (prev[control] ? prev : { ...prev, [control]: true }));
      onTouchControl(control, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      releaseTouchControl(control, e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      releaseTouchControl(control, e.pointerId);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      releaseTouchControl(control, e.pointerId);
    },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
    },
  });

  const toastColor =
    hud.toastTone === 'spray'
      ? 'estate-glass-popup-green text-emerald-200'
      : hud.toastTone === 'heat'
      ? 'estate-glass-popup-red text-red-200'
      : hud.toastTone === 'cash'
      ? 'estate-glass-popup text-amber-200'
      : 'estate-glass-popup text-slate-100';

  const isOnFoot = hud.mode === 'onfoot';
  const inInterior = Boolean(hud.activeInterior);
  const equippedBlade = hud.equippedMachete ? MACHETES[hud.equippedMachete] : null;
  const equippedAmmo =
    equippedBlade?.isFirearm && (equippedBlade.id === 'ww2_pistol' || equippedBlade.id === 'shotgun')
      ? Math.max(0, Math.floor(hud.firearmAmmo?.[equippedBlade.id] ?? 0))
      : null;
  const equippedAmmoUnit = equippedBlade?.id === 'shotgun' ? 'SHELLS' : 'RDS';
  const showArmorBar = (isOnFoot && hud.armor > 0) || hud.armor > 0;

  return (
    <>
      {/* === TOP PERIMETER CLUSTER (Pinned strictly to top edge) === */}
      <div className="fixed top-0 inset-x-0 z-10 pointer-events-none flex items-start justify-between gap-2 px-3 pt-3 sm:px-5 sm:pt-4 safe-top safe-left safe-right">
        {/* TOP-LEFT: Cash, Wanted Stars, Armor/Health Bars, Exit/Enter Car & District */}
        <div className="flex flex-col gap-1.5 min-w-0 max-w-[52vw] sm:max-w-[320px]">
          {/* Cash Row */}
          <div className="estate-panel flex items-baseline gap-2 sm:gap-4 border border-[#1b5e3a]/85 px-2.5 sm:px-3 py-1.5">
            <div className="flex flex-col min-w-0">
              <span className="font-mono-hud text-[9px] sm:text-[10px] font-bold tracking-wider text-emerald-300/85">
                BANKED
              </span>
              <span
                data-testid="hud-banked"
                className="font-mono-hud text-sm sm:text-xl font-bold text-emerald-400 leading-tight whitespace-nowrap"
              >
                £{hud.bankedCash.toLocaleString()}
              </span>
            </div>

            <div className="h-6 sm:h-7 w-px bg-slate-700/80 self-center shrink-0" />

            <div className="flex flex-col min-w-0">
              <span className="font-mono-hud text-[9px] sm:text-[10px] font-bold tracking-wider text-[#d97706] whitespace-nowrap">
                HOT CASH
              </span>
              <span
                data-testid="hud-hot"
                className={`font-mono-hud text-sm sm:text-xl font-bold leading-tight whitespace-nowrap ${
                  hud.hotCash > 0 ? 'text-amber-300' : 'text-slate-500'
                }`}
              >
                £{hud.hotCash.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Wanted Stars (1-5) + Optional 100-pt Kevlar Armor Bar + Health Bar */}
          <div className="estate-panel flex flex-col gap-1.5 border border-slate-700/75 px-2.5 sm:px-3 py-1.5">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <div
                className="flex items-center gap-0.5"
                aria-label={`Wanted level ${hud.wantedStars} of 5 stars`}
                data-testid="hud-stars"
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <StarIcon
                    key={star}
                    active={hud.wantedStars >= star}
                    pulse={hud.wantedStars >= 3}
                    swat={hud.wantedStars >= 5 && star === 5}
                    evading={Boolean(hud.evadingSearch && hud.wantedStars > 0)}
                  />
                ))}
              </div>
              <span
                className={`font-mono-hud text-[11px] sm:text-xs font-bold whitespace-nowrap ${
                  hud.evadingSearch && hud.wantedStars > 0
                    ? 'text-slate-300 animate-pulse'
                    : hud.wantedStars >= 5
                    ? 'text-red-400'
                    : 'text-slate-300'
                }`}
              >
                {hud.evadingSearch && hud.wantedStars > 0
                  ? 'EVADING'
                  : hud.wantedStars >= 5
                  ? '5★ SWAT'
                  : hud.activeRideLabel
                  ? hud.activeRideLabel
                  : hud.ridingEbike
                  ? 'E-BIKE'
                  : isOnFoot
                  ? 'ON FOOT'
                  : `${hud.speedMph} MPH`}
              </span>
            </div>

            {/* Line-of-Sight OUT OF SIGHT — EVADING progress bar (clears Wanted stars after 6.5s hidden) */}
            {hud.wantedStars > 0 && hud.evadingSearch && (
              <div className="flex items-center gap-2" data-testid="hud-evasion-bar">
                <span className="font-mono-hud text-[9px] font-extrabold tracking-wider text-slate-300 whitespace-nowrap">
                  OUT OF SIGHT — EVADING
                </span>
                <div className="relative flex-1 h-1.5 bg-slate-900 border border-slate-600/80 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-slate-200 transition-all duration-100"
                    style={{ width: `${Math.round((hud.evasionProgress ?? 0) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* 100-Point Blue Kevlar Puffer Vest Armor Bar (directly above HP bar) */}
            {showArmorBar && (
              <div className="flex items-center gap-2" data-testid="hud-armor-row">
                <span className="font-mono-hud text-[10px] font-bold text-sky-400 w-10 shrink-0">
                  ARMOR
                </span>
                <div className="relative flex-1 h-2 bg-slate-900 border border-sky-800/90 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-sky-400 transition-all duration-100"
                    style={{ width: `${armorPct}%` }}
                  />
                </div>
                <span
                  data-testid="hud-armor"
                  className="font-mono-hud text-[11px] font-bold text-sky-300 w-7 sm:w-8 text-right shrink-0"
                >
                  {hud.armor}
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className="font-mono-hud text-[10px] font-bold text-slate-400 w-10 shrink-0">
                {isOnFoot ? 'DEVON' : 'CAR HP'}
              </span>
              <div className="relative flex-1 h-2.5 bg-slate-900 border border-slate-700/90 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-slate-100/80 transition-all duration-300"
                  style={{ width: `${ghostPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 transition-all duration-100"
                  style={{ width: `${hpPct}%`, backgroundColor: hpBarColor }}
                />
              </div>
              <span
                data-testid="hud-hp"
                className="font-mono-hud text-[11px] font-bold text-slate-200 w-7 sm:w-8 text-right shrink-0"
              >
                {hud.hp}
              </span>
            </div>

            {/* Equipped Machete / Unarmed Status Row when on foot */}
            {isOnFoot && (
              <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-slate-800/80">
                <span className="font-mono-hud text-[9px] font-bold tracking-wider text-slate-400">
                  WEAPON
                </span>
                <span
                  data-testid="hud-weapon"
                  className={`font-mono-hud text-[10px] font-bold tracking-wider truncate ${
                    equippedBlade
                      ? equippedAmmo === 0
                        ? 'text-amber-400'
                        : hud.weaponDrawn
                        ? 'text-red-300'
                        : 'text-slate-300'
                      : 'text-slate-400'
                  }`}
                >
                  {equippedBlade
                    ? equippedAmmo !== null
                      ? `${equippedBlade.shortName} · ${equippedAmmo} ${equippedAmmoUnit} · ${hud.weaponDrawn ? 'DRAWN' : 'CONCEALED'}`
                      : `${equippedBlade.shortName} · ${hud.weaponDrawn ? 'DRAWN' : 'CONCEALED'}`
                    : 'FISTS (NEED BLADE TO ROB)'}
                </span>
              </div>
            )}
          </div>

          {/* Clear EXIT CAR / ENTER CAR + Contextual Street Action Button + District Readout (hidden indoors) */}
          {!inInterior && (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-testid="toggle-car-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleExitEnterCar();
                }}
                className={`pointer-events-auto self-start inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-sm font-extrabold tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[235px] ${
                  !isOnFoot || hud.activeRideLabel
                    ? 'bg-[#141822]/92 border-amber-400/75 text-amber-300 hover:bg-amber-500/20'
                    : hud.rideTargetLabel
                    ? 'bg-[#0b231b]/95 border-emerald-400 text-emerald-200 hover:bg-emerald-500/25'
                    : hud.hijackTargetName
                    ? 'bg-[#261a0a]/95 border-amber-400 text-amber-200 hover:bg-amber-500/25'
                    : hud.carWrecked
                    ? 'bg-[#221215]/92 border-red-500/65 text-red-300'
                    : hud.canEnterCar
                    ? 'bg-[#0f241c]/95 border-emerald-400 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-[#141822]/85 border-slate-600/80 text-slate-300'
                }`}
              >
                <span className="truncate">
                  {!isOnFoot
                    ? 'EXIT CAR [E]'
                    : hud.activeRideLabel
                    ? `DISMOUNT ${hud.activeRideLabel} [E]`
                    : hud.rideTargetLabel
                    ? `${hud.rideTargetLabel} [E]`
                    : hud.hijackTargetName
                    ? `HIJACK ${hud.hijackTargetName.toUpperCase()} [E]`
                    : hud.carWrecked
                    ? 'CAR WRECKED'
                    : hud.canEnterCar
                    ? 'ENTER / RIDE [E]'
                    : 'ENTER / RIDE'}
                </span>
              </button>

              {isOnFoot && hud.contextAction && onContextAction && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="context-action-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onContextAction();
                  }}
                  className={`pointer-events-auto self-start inline-flex items-center px-2.5 py-1.5 font-display text-sm font-extrabold tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.contextAction.accent === 'emerald'
                      ? 'bg-[#0b231b]/95 border-emerald-400 text-emerald-200 hover:bg-emerald-500/25'
                      : hud.contextAction.accent === 'sky'
                      ? 'bg-[#0c1d2e]/95 border-sky-400 text-sky-200 hover:bg-sky-500/25'
                      : hud.contextAction.accent === 'red'
                      ? 'bg-[#270f14]/95 border-red-400 text-red-200 hover:bg-red-500/25'
                      : 'bg-[#251b0b]/95 border-amber-400 text-amber-200 hover:bg-amber-500/25'
                  }`}
                >
                  {hud.contextAction.label}
                </button>
              )}

              {/* Compact Clickable In-Car Pirate Radio Station Control with Live Animated Equalizer Bars */}
              {!isOnFoot && !hud.carWrecked && onCycleRadio && (() => {
                const station = getRadioStationInfo(hud.radioStation ?? 'drill_fm');
                const radioOff = station.id === 'off' || hud.muted;
                const beat = radioOff ? 0 : Math.max(0.18, hud.radioBeatLevel ?? 0.35);
                const eqBars = [
                  Math.min(100, Math.round(32 + beat * 68)),
                  Math.min(100, Math.round(52 + beat * 48)),
                  Math.min(100, Math.round(24 + beat * 76)),
                  Math.min(100, Math.round(44 + beat * 56)),
                ];
                return (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-radio-btn"
                    aria-label={`Pirate Radio: ${station.label}`}
                    title="Cycle Pirate Radio Station (R)"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onCycleRadio();
                    }}
                    className={`pointer-events-auto self-start inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono-hud text-[10px] sm:text-[11px] font-extrabold tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      radioOff
                        ? 'estate-glass-popup text-slate-400 hover:text-slate-200'
                        : 'estate-glass-popup text-amber-200 hover:bg-amber-500/20'
                    }`}
                  >
                    <span
                      data-testid="hud-radio-eq"
                      aria-hidden="true"
                      className="inline-flex items-end gap-[1.5px] h-3 w-3.5 shrink-0"
                    >
                      {eqBars.map((pct, idx) => (
                        <span
                          key={idx}
                          className={`w-[2.5px] transition-all duration-75 ${
                            radioOff ? 'bg-slate-600' : 'bg-emerald-400'
                          }`}
                          style={{ height: radioOff ? '22%' : `${pct}%` }}
                        />
                      ))}
                    </span>
                    <span>{hud.muted ? 'RADIO MUTED' : station.label}</span>
                  </button>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-0.5 font-mono-hud text-[10px] sm:text-[11px] font-bold tracking-wider text-slate-200 hud-text-stroke leading-tight">
              <span data-testid="hud-zone" className="truncate max-w-[180px] sm:max-w-none">
                {hud.zoneName}
              </span>
              <span className="text-slate-400">·</span>
              <span
                data-testid="hud-atmosphere"
                className="tabular-nums text-amber-200/95 whitespace-nowrap"
              >
                {hud.clockText} {hud.weatherLabel}
              </span>
              {(hud.streetRep ?? 0) > 0 && (
                <>
                  <span className="text-slate-400">·</span>
                  <span data-testid="hud-rep" className="text-amber-300 whitespace-nowrap">
                    REP {hud.streetRep}
                  </span>
                </>
              )}
              {hud.story?.turfBonusActive && (
                <>
                  <span className="text-slate-400">·</span>
                  <span data-testid="hud-turf-bonus" className="text-emerald-300 whitespace-nowrap">
                    TURF +25%
                  </span>
                </>
              )}
              {hud.carProtectedAtHome && (
                <>
                  <span className="text-slate-400">·</span>
                  <span data-testid="hud-home-bay" className="text-emerald-300 whitespace-nowrap">
                    HOME BAY
                  </span>
                </>
              )}
              {hud.deliveredCarBeacon && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="text-sky-300 whitespace-nowrap">BLUE GPS</span>
                </>
              )}
              {hud.underArch && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="text-sky-300 whitespace-nowrap">ARCH COVER</span>
                </>
              )}
              {hud.helicopterActive && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="text-red-400 whitespace-nowrap">HELI LOCK</span>
                </>
              )}
            </div>
          </div>
          )}
        </div>

        {/* TOP-RIGHT: Sleek MAP & PHONE Buttons + Utility Icons + Clickable Circular Mini-Map (Clean EXIT + Audio/Pause indoors) */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {inInterior && onExitInterior && (() => {
              const exitLocked =
                hud.activeInterior === 'drez_hideout' &&
                Boolean(hud.interiorHud?.drezBoss && !hud.interiorHud.drezBoss.defeated);
              return (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="interior-exit-btn"
                  disabled={exitLocked}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (!exitLocked) onExitInterior();
                  }}
                  aria-label={exitLocked ? 'Door Locked Until Drez Falls' : 'Exit to Street'}
                  title={exitLocked ? 'Drop Drez first' : 'Exit to Street'}
                  className={`h-9 px-3 inline-flex items-center gap-1.5 font-display text-sm font-extrabold tracking-wider transition-colors whitespace-nowrap shrink-0 shadow-lg ${
                    exitLocked
                      ? 'bg-[#1f0b10]/90 border border-red-500/60 text-red-300/80 cursor-not-allowed'
                      : 'bg-[#091520]/94 border border-cyan-400/80 text-cyan-200 hover:bg-cyan-500/20 cursor-pointer'
                  }`}
                >
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" strokeLinecap="round" strokeLinejoin="round" />
                    <polyline points="16 17 21 12 16 7" strokeLinecap="round" strokeLinejoin="round" />
                    <line x1="21" y1="12" x2="9" y2="12" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>{exitLocked ? 'LOCKED' : 'EXIT'}</span>
                </button>
              );
            })()}
            {!inInterior && (
            <>
            <button
              type="button"
              tabIndex={-1}
              data-testid="open-map-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMap();
              }}
              aria-label="Open Full City Map & GPS"
              title="Full City Map & GPS (M)"
              className="h-9 px-2.5 inline-flex items-center gap-1.5 bg-[#0d1016]/92 border border-cyan-400/75 text-cyan-200 font-display text-sm font-extrabold tracking-wider hover:bg-[#132230] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" strokeLinejoin="round" />
                <line x1="9" y1="3" x2="9" y2="18" />
                <line x1="15" y1="6" x2="15" y2="21" />
              </svg>
              <span>MAP</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="open-phone-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenPhone();
              }}
              aria-label="Open CROW 5G Phone"
              title="Phone / WHIPZ (G)"
              className="relative h-9 px-2.5 inline-flex items-center gap-1.5 bg-[#0d1016]/92 border border-amber-400/75 text-amber-200 font-display text-sm font-extrabold tracking-wider hover:bg-[#1a1f2b] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="6" y="2" width="12" height="20" rx="2.5" />
                <line x1="10" y1="18.5" x2="14" y2="18.5" strokeLinecap="round" />
              </svg>
              <span>PHONE</span>
              {(hud.story?.unreadStorySms || hud.canAffordNewCar) && (
                <span
                  data-testid="phone-afford-dot"
                  aria-label={
                    hud.story?.unreadStorySms
                      ? 'New Story SMS in TEXTS'
                      : 'Affordable car available in WHIPZ'
                  }
                  className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border border-[#0d1016] ${
                    hud.story?.unreadStorySms
                      ? 'bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.95)]'
                      : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]'
                  }`}
                />
              )}
            </button>
            </>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
              title="Mute (N)"
              className="w-9 h-9 flex items-center justify-center bg-[#0d1016]/90 border border-slate-700/80 text-slate-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors cursor-pointer"
            >
              {hud.muted ? (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 010 7M19 5a9.5 9.5 0 010 14" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause Game"
              title="Pause (P)"
              className="w-9 h-9 flex items-center justify-center bg-[#0d1016]/90 border border-slate-700/80 text-slate-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>
          </div>

          {/* Clickable Circular Zoomed Mini-Map Radar & Sat-Nav GPS (hidden indoors) */}
          {!inInterior && (
          <>
          <button
            type="button"
            tabIndex={-1}
            data-testid="minimap-open-btn"
            aria-label="Open Crow Heath Full City Map"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMap();
            }}
            className="pointer-events-auto relative rounded-full shadow-[0_6px_22px_rgba(0,0,0,0.75)] cursor-pointer group focus:outline-none"
          >
            <canvas
              ref={minimapRef}
              width={132}
              height={132}
              data-testid="minimap-radar"
              className="w-[104px] h-[104px] sm:w-[132px] sm:h-[132px] rounded-full block"
            />
            <span
              data-testid="minimap-badge"
              className={`absolute -bottom-2 left-1/2 -translate-x-1/2 bg-[#0d1016] border px-2 py-0.5 font-mono-hud text-[8.5px] font-bold tracking-wider whitespace-nowrap ${
                hud.gpsWaypoint
                  ? 'border-cyan-400/80 text-cyan-300'
                  : 'border-amber-500/65 text-amber-300 group-hover:border-cyan-400 group-hover:text-cyan-200'
              }`}
            >
              MAP [M]
            </span>
          </button>

          {/* Compact Live Sat-Nav GPS Target Banner */}
          {hud.gpsWaypoint && (
            <div
              data-testid="hud-gps-banner"
              className="pointer-events-auto mt-1.5 flex items-center gap-1.5 bg-[#081922]/94 border border-cyan-400/75 px-2 py-1 shadow-lg max-w-[205px] sm:max-w-[240px]"
            >
              <div className="min-w-0 flex-1 text-right">
                <div className="font-mono-hud text-[9px] font-bold tracking-wider text-cyan-300 truncate">
                  GPS · {hud.gpsDistanceMeters}m
                </div>
                <div className="font-display text-xs font-extrabold tracking-wide text-white truncate leading-tight">
                  {hud.gpsWaypoint.label}
                </div>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-clear-gps-btn"
                aria-label="Clear GPS Route"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClearGps();
                }}
                className="w-6 h-6 shrink-0 flex items-center justify-center bg-slate-900/90 border border-slate-600/80 text-slate-300 hover:border-red-400 hover:text-red-300 font-mono-hud text-[10px] font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
          </>
          )}
        </div>
      </div>

      {/* === TOP-EDGE TRANSLUCENT NON-BLOCKING POP-UPS (NEVER CENTERED OVER DEVON) === */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 px-2 w-full max-w-[88vw] sm:max-w-[400px] pointer-events-none ${
          inInterior ? 'top-[184px] md:top-[64px]' : 'top-[132px] sm:top-3'
        }`}
      >
        {!inInterior && hud.story?.activeMission && (
          <StoryObjectiveBar mission={hud.story.activeMission} />
        )}
        {!inInterior && !hud.story?.activeMission && hud.sideMission && (
          <div
            data-testid="side-mission-hud"
            className="estate-glass-popup-green pointer-events-none w-full max-w-[390px] px-3 py-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider text-emerald-300 truncate">
                SIDE JOB · {hud.sideMission.title.toUpperCase()}
              </span>
              <span className="font-mono-hud text-[11px] font-extrabold text-amber-300 shrink-0">
                £{hud.sideMission.rewardCash}
                {hud.sideMission.timerSeconds !== null
                  ? ` · ${Math.ceil(hud.sideMission.timerSeconds)}s`
                  : ''}
              </span>
            </div>
            <div className="font-mono-hud text-[10.5px] font-bold text-slate-100 mt-0.5 leading-snug">
              {hud.sideMission.objectiveText}
              {hud.sideMission.progressLabel ? ` (${hud.sideMission.progressLabel})` : ''}
            </div>
          </div>
        )}
        {hud.story?.commsBanner && (
          <LiveCommsPopup comms={hud.story.commsBanner} />
        )}
        {hud.carOnFire && !isOnFoot && (
          <div
            data-testid="car-fire-warning"
            className="estate-glass-popup-red pointer-events-none px-3 py-1 font-display text-xs sm:text-sm font-extrabold tracking-wider text-orange-200 text-center"
          >
            ENGINE ON FIRE ({(hud.carFireRemaining ?? 0).toFixed(1)}s) · EXIT CAR [E]!
          </div>
        )}
        {hud.stunned && (
          <div
            data-testid="taser-stun-banner"
            className="estate-glass-popup pointer-events-none px-3 py-1 font-display text-xs sm:text-sm font-extrabold tracking-wider text-sky-200 text-center"
          >
            TASERED ({hud.stunRemaining.toFixed(1)}s) · TAP ATTACK / KICK!
          </div>
        )}
        {hud.missionWeaponLossBanner &&
          !shouldSuppressDuplicateHudBanner(hud.missionWeaponLossBanner, [
            hud.interiorHud?.statusNote,
          ]) && (
            <div
              data-testid="mission-weapon-loss-banner"
              className="estate-glass-popup-red pointer-events-none px-3.5 py-1.5 font-display text-xs sm:text-sm font-extrabold tracking-wider text-red-100 text-center"
            >
              {hud.missionWeaponLossBanner}
            </div>
          )}
        {hud.toastText &&
          !shouldSuppressDuplicateHudBanner(hud.toastText, [
            hud.interiorHud?.statusNote,
            hud.missionWeaponLossBanner,
          ]) && (
            <div
              data-testid="toast-banner"
              className={`pointer-events-none px-3 py-1 font-display text-xs sm:text-sm font-bold tracking-wider text-center ${toastColor}`}
            >
              {hud.toastText}
            </div>
          )}
      </div>

      {/* === RARE MET POLICE SECTION 1 STOP & SEARCH BOTTOM PROMPT (3.5s) === */}
      {!inInterior &&
        !inCustody &&
        hud.stopSearchPrompt &&
        onStopSearchRespond && (
          <div
            data-testid="stop-search-prompt"
            className="fixed bottom-[174px] sm:bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[calc(100vw-24px)] max-w-[390px]"
          >
            <div className="estate-glass-popup px-3.5 py-2.5 border border-sky-400/75">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm sm:text-base font-extrabold tracking-wider text-sky-200 uppercase">
                  MET POLICE: QUICK SECTION 1 STOP &amp; SEARCH
                </span>
                <span className="font-mono-hud text-xs font-extrabold text-amber-300 tabular-nums shrink-0">
                  {hud.stopSearchPrompt.remainingSec.toFixed(1)}s
                </span>
              </div>
              <div className="mt-1 h-1 w-full bg-slate-900/80 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-75"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(
                        100,
                        (hud.stopSearchPrompt.remainingSec /
                          Math.max(0.1, hud.stopSearchPrompt.maxSec)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="stop-search-comply-btn"
                  onClick={() => onStopSearchRespond('comply')}
                  className="min-h-[42px] px-3 py-1.5 bg-[#1b5e3a]/90 hover:bg-emerald-700 border border-emerald-400/80 font-display text-base font-extrabold tracking-wider text-white cursor-pointer"
                >
                  COMPLY
                </button>
                <button
                  type="button"
                  data-testid="stop-search-run-btn"
                  onClick={() => onStopSearchRespond('run')}
                  className="min-h-[42px] px-3 py-1.5 bg-red-700/90 hover:bg-red-600 border border-red-400/80 font-display text-base font-extrabold tracking-wider text-white cursor-pointer"
                >
                  RUN FOR IT
                </button>
              </div>
            </div>
          </div>
        )}

      {/* === MISSION 10 STAGE 2: MUFFLED DREZ BEGGING + KICK DOOR OPEN BREACH PROMPT === */}
      {!inInterior &&
        !inCustody &&
        hud.story?.drezDoorPrompt?.active &&
        onKickDrezDoor && (
          <div className="fixed bottom-[174px] sm:bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex flex-col items-center gap-2 w-[calc(100vw-24px)] max-w-[440px]">
            <div
              data-testid="drez-muffled-speech"
              className="w-full rounded-xl bg-[#160a0e]/94 backdrop-blur-md border border-red-400/75 px-3.5 py-2 shadow-2xl"
            >
              <div className="font-mono-hud text-[9.5px] font-extrabold tracking-widest text-red-300 uppercase">
                MUFFLED VOICE BEHIND STASH DOOR · DREZ
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-amber-100 leading-snug italic">
                &ldquo;{hud.story.drezDoorPrompt.dialogue}&rdquo;
              </p>
            </div>
            <button
              type="button"
              data-testid="kick-drez-door-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onKickDrezDoor();
              }}
              className="flex items-center gap-3 px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-700 to-amber-600 hover:from-red-600 hover:to-amber-500 border-2 border-amber-300 text-white shadow-[0_8px_28px_rgba(239,68,68,0.55)] active:scale-95 transition cursor-pointer"
            >
              <span className="px-2 py-0.5 rounded bg-amber-300 text-slate-950 font-mono-hud text-xs font-black shrink-0">
                E
              </span>
              <span className="font-display text-base sm:text-lg font-extrabold tracking-wider uppercase">
                KICK DOOR OPEN
              </span>
            </button>
          </div>
        )}

      {/* === BOTTOM DYNAMIC MULTI-TOUCH CONTROLS (Responsive Virtual Joystick + Tactile Pedals / Combat) === */}
      {!inCustody && (!isOnFoot && !hud.carWrecked ? (
        <div
          key="touch-driving"
          data-testid="controls-driving"
          className="fixed bottom-0 inset-x-0 z-10 pointer-events-none flex items-end justify-between px-3 pb-3 sm:px-6 sm:pb-5 safe-bottom safe-left safe-right"
        >
          {/* DRIVING BOTTOM-LEFT: Smooth Analog Steering Thumbstick (immediately unmounts on exit or wreck) */}
          <div className="pointer-events-auto">
            <VirtualJoystick
              key="steering-joystick-driving"
              mode="steer"
              resetKey={`steer-${hud.mode}-${hud.carWrecked}-${hud.currentVehicleName}-${hud.phase}`}
              onMove={onJoystickMove}
            />
          </div>

          {/* DRIVING BOTTOM-CENTER-LEFT: Compact Translucent MPH Speedometer (helps pace past 45 MPH Speed Cameras) */}
          <div
            data-testid="driving-speedometer"
            className={`pointer-events-none mb-1 flex flex-col items-center justify-center rounded-lg border px-2.5 py-1 backdrop-blur-[2px] ${
              hud.speedMph > 45
                ? 'border-amber-400/75 bg-[#231407]/72 text-amber-300'
                : 'border-zinc-500/50 bg-[#0d1117]/62 text-zinc-100'
            }`}
          >
            <div className="flex items-baseline gap-1 leading-none">
              <span className="font-mono-hud text-xl sm:text-2xl font-black tabular-nums tracking-tight">
                {Math.max(0, Math.round(hud.speedMph))}
              </span>
              <span className="font-display text-[10px] font-extrabold uppercase tracking-widest opacity-80">
                MPH
              </span>
            </div>
            <span
              className={`mt-0.5 font-mono-hud text-[8px] font-bold uppercase tracking-wider leading-none ${
                hud.speedMph > 45 ? 'text-red-300' : 'text-emerald-300/80'
              }`}
            >
              {hud.speedMph > 45 ? 'CAM >45' : 'LIMIT 45'}
            </span>
          </div>

          {/* DRIVING BOTTOM-RIGHT: Single-Instance Drift, Brake/Rev & Gas Pedals (no transform ghosting) */}
          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            <button
              key="btn-drift"
              type="button"
              tabIndex={-1}
              data-testid="btn-drift"
              aria-label="Handbrake Drift"
              {...bindTouchPad('handbrake')}
              className={`h-10 px-4 flex items-center justify-center rounded-xl border-2 font-display text-xs sm:text-sm font-extrabold tracking-wider select-none touch-none transition-colors ${
                pressedVisual.handbrake
                  ? 'bg-amber-500/70 border-amber-200 text-slate-950'
                  : 'bg-[#1a160c]/82 border-amber-400/65 text-amber-200'
              }`}
            >
              DRIFT
            </button>

            <div className="flex items-end gap-2.5 sm:gap-3">
              <button
                key="btn-brake"
                type="button"
                tabIndex={-1}
                data-testid="btn-brake"
                aria-label="Brake or Reverse"
                {...bindTouchPad('brake')}
                className={`w-16 h-16 sm:w-[70px] sm:h-[70px] flex flex-col items-center justify-center rounded-xl border-2 select-none touch-none transition-colors ${
                  pressedVisual.brake
                    ? 'bg-red-600/70 border-red-200 text-white'
                    : 'bg-[#1c1012]/78 border-red-500/60 text-red-200'
                }`}
              >
                <span className="font-display text-base font-extrabold tracking-wider leading-none">
                  BRAKE
                </span>
                <span className="font-mono-hud text-[9px] text-red-300/80 mt-0.5">REV</span>
              </button>

              <button
                key="btn-gas"
                type="button"
                tabIndex={-1}
                data-testid="btn-gas"
                aria-label="Gas Accelerate"
                {...bindTouchPad('gas')}
                className={`w-[74px] h-[82px] sm:w-[82px] sm:h-[88px] flex flex-col items-center justify-center rounded-xl border-2 select-none touch-none transition-colors ${
                  pressedVisual.gas
                    ? 'bg-emerald-500/75 border-emerald-200 text-white'
                    : 'bg-[#0d1c16]/82 border-emerald-500/70 text-emerald-200'
                }`}
              >
                <svg className="w-6 h-6 mb-0.5 pointer-events-none" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 4l7 9h-4.5v7h-5v-7H5l7-9z" />
                </svg>
                <span className="font-display text-base font-extrabold tracking-wider leading-none pointer-events-none">
                  GAS
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          key="touch-onfoot"
          data-testid="controls-onfoot"
          className="fixed bottom-0 inset-x-0 z-10 pointer-events-none flex items-end justify-between px-3 pb-3 sm:px-6 sm:pb-5 safe-bottom safe-left safe-right"
        >
          {/* ON-FOOT BOTTOM-LEFT: Silky Blue 360-Degree Virtual Analog D-Pad (Push outer rim to auto-sprint!) */}
          <div className="pointer-events-auto">
            <VirtualJoystick
              key="dpad-joystick-onfoot"
              mode="360"
              resetKey={`foot-${hud.mode}-${hud.carWrecked}-${hud.phase}`}
              onMove={onJoystickMove}
            />
          </div>

          {/* ON-FOOT BOTTOM-RIGHT: Clean Sprint (+ Supermarket Rob / Drez Hideout SLASH) indoors; full Combat pad outdoors */}
          {inInterior ? (
            <div className="flex flex-col items-end gap-2 pointer-events-auto">
              {hud.activeInterior === 'supermarket' &&
                !hud.interiorHud?.alarmActive &&
                !hud.interiorHud?.tillRobbed &&
                onInteriorRob && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="btn-interior-rob"
                    aria-label="Draw Weapon and Rob Shop"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onInteriorRob();
                    }}
                    className="h-11 px-4 flex items-center justify-center gap-1.5 rounded-xl border-2 border-red-400 bg-[#2a0c10]/92 font-display text-xs sm:text-sm font-extrabold tracking-wider text-red-100 shadow-[0_0_18px_rgba(239,68,68,0.45)] active:scale-95 transition-transform select-none touch-none cursor-pointer"
                  >
                    <span>DRAW / ROB</span>
                  </button>
                )}
              <div className="flex items-end gap-2.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Sprint"
                  {...bindTouchPad('sprint')}
                  className={`h-12 px-5 flex items-center justify-center rounded-xl border-2 font-display text-xs sm:text-sm font-extrabold tracking-wider select-none touch-none transition-transform duration-75 ${
                    pressedVisual.sprint
                      ? 'bg-sky-500/60 border-sky-200 scale-95 text-white'
                      : 'bg-[#0e1724]/82 border-sky-400/70 text-sky-200'
                  }`}
                >
                  SPRINT
                </button>
                {hud.activeInterior === 'drez_hideout' && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="btn-interior-block"
                      aria-label="Block or Perfect Parry"
                      {...bindTouchPad('block')}
                      className={`w-[76px] h-[76px] sm:w-[82px] sm:h-[82px] flex flex-col items-center justify-center rounded-2xl border-2 select-none touch-none transition-transform duration-75 shadow-xl cursor-pointer ${
                        pressedVisual.block || hud.playerBlocking
                          ? 'bg-emerald-500/85 border-emerald-100 scale-95 text-slate-950 shadow-[0_0_22px_rgba(16,185,129,0.7)]'
                          : hud.interiorHud?.drezBoss?.windupAlert
                          ? 'bg-amber-500/90 border-yellow-200 text-slate-950 animate-pulse shadow-[0_0_26px_rgba(250,204,21,0.85)]'
                          : 'bg-[#102019]/90 border-emerald-500/80 text-emerald-100'
                      }`}
                    >
                      <span className="font-display text-base sm:text-lg font-extrabold tracking-wider leading-none">
                        {hud.interiorHud?.drezBoss?.windupAlert ? 'PARRY!' : 'BLOCK'}
                      </span>
                      <span
                        className={`font-mono-hud text-[8.5px] font-bold mt-0.5 ${
                          pressedVisual.block ||
                          hud.playerBlocking ||
                          hud.interiorHud?.drezBoss?.windupAlert
                            ? 'text-slate-950'
                            : 'text-emerald-300/90'
                        }`}
                      >
                        {hud.interiorHud?.drezBoss?.heavyTelegraph
                          ? 'HEAVY!'
                          : hud.interiorHud?.drezBoss?.windupAlert
                          ? 'BLOCK NOW'
                          : 'PARRY'}
                      </span>
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="btn-interior-slash"
                      aria-label="Machete Slash"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        setPressedVisual((prev) => ({ ...prev, punch: true }));
                        onPunchRef.current();
                        if (attackHoldIntervalRef.current !== null) {
                          window.clearInterval(attackHoldIntervalRef.current);
                        }
                        attackHoldIntervalRef.current = window.setInterval(() => {
                          onPunchRef.current();
                        }, 220);
                      }}
                      onPointerUp={() => stopAttackHold()}
                      onPointerCancel={() => stopAttackHold()}
                      onLostPointerCapture={() => stopAttackHold()}
                      onContextMenu={(e) => e.preventDefault()}
                      className={`w-[84px] h-[84px] sm:w-[90px] sm:h-[90px] flex flex-col items-center justify-center rounded-2xl border-2 select-none touch-none transition-transform duration-75 shadow-xl cursor-pointer ${
                        pressedVisual.punch
                          ? 'bg-red-500/80 border-amber-200 scale-95 text-white'
                          : hud.interiorHud?.drezBoss?.riposteReady
                          ? 'bg-amber-500/90 border-yellow-100 text-slate-950 shadow-[0_0_26px_rgba(250,204,21,0.85)]'
                          : 'bg-[#2a0c12]/90 border-red-400 text-red-100 shadow-[0_0_20px_rgba(239,68,68,0.45)]'
                      }`}
                    >
                      <span className="font-display text-lg sm:text-xl font-extrabold tracking-wider leading-none">
                        {hud.interiorHud?.drezBoss?.riposteReady ? 'RIPOSTE' : 'SLASH'}
                      </span>
                      <span
                        className={`font-mono-hud text-[9px] font-bold mt-0.5 ${
                          hud.interiorHud?.drezBoss?.riposteReady ? 'text-slate-950' : 'text-amber-300'
                        }`}
                      >
                        {hud.interiorHud?.drezBoss?.riposteReady ? 'CRITICAL!' : 'DUEL · COMBO'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
          <div className="flex flex-col items-end gap-2 pointer-events-auto">
            <div className="flex items-center gap-2">
              {(hud.throwableCount ?? 0) > 0 && onThrowProjectile && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-throw-projectile"
                  aria-label="Throw Brick or Bottle"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onThrowProjectile();
                  }}
                  className="h-10 px-3 flex items-center justify-center rounded-xl border-2 border-amber-400 bg-[#23180b]/88 font-display text-xs sm:text-sm font-extrabold tracking-wider text-amber-200 active:scale-95 transition-transform select-none touch-none cursor-pointer"
                >
                  THROW {(hud.throwableKind ?? 'brick').toUpperCase()} ({hud.throwableCount})
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Sprint"
                {...bindTouchPad('sprint')}
                className={`h-10 px-4 flex items-center justify-center rounded-xl border-2 font-display text-xs sm:text-sm font-extrabold tracking-wider select-none touch-none transition-transform duration-75 ${
                  pressedVisual.sprint
                    ? 'bg-sky-500/55 border-sky-200 scale-95 text-white'
                    : 'bg-[#0e1724]/75 border-sky-400/65 text-sky-200'
                }`}
              >
                SPRINT
              </button>
            </div>

            <div className="flex items-end gap-2 sm:gap-2.5">
              <button
                type="button"
                tabIndex={-1}
                data-testid="btn-kick"
                aria-label="Kick Strike"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setPressedVisual((prev) => ({ ...prev, kick: true }));
                  onKick();
                }}
                onPointerUp={() => setPressedVisual((prev) => ({ ...prev, kick: false }))}
                onPointerCancel={() => setPressedVisual((prev) => ({ ...prev, kick: false }))}
                onContextMenu={(e) => e.preventDefault()}
                className={`w-[60px] h-[60px] sm:w-[66px] sm:h-[66px] flex flex-col items-center justify-center rounded-2xl border-2 select-none touch-none transition-transform duration-75 ${
                  pressedVisual.kick
                    ? 'bg-red-500/65 border-red-200 scale-95 text-white'
                    : 'bg-[#211013]/82 border-red-500/75 text-red-200'
                }`}
              >
                <span className="font-display text-base font-extrabold tracking-wider leading-none">
                  KICK
                </span>
                <span className="font-mono-hud text-[8px] text-red-300/85 mt-0.5">STAGGER</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="btn-block"
                aria-label="Block or Perfect Parry"
                {...bindTouchPad('block')}
                className={`w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] flex flex-col items-center justify-center rounded-2xl border-2 select-none touch-none transition-transform duration-75 ${
                  pressedVisual.block || hud.playerBlocking
                    ? 'bg-emerald-500/80 border-emerald-200 scale-95 text-slate-950 shadow-[0_0_16px_rgba(52,211,153,0.6)]'
                    : 'bg-[#102019]/84 border-[#1b5e3a] text-emerald-200'
                }`}
              >
                <span className="font-display text-base sm:text-lg font-extrabold tracking-wider leading-none">
                  BLOCK
                </span>
                <span className="font-mono-hud text-[8px] text-emerald-300/90 mt-0.5">PARRY</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="btn-punch"
                aria-label={
                  equippedBlade?.isFirearm
                    ? `Fire ${equippedBlade.name}`
                    : equippedBlade
                    ? 'Machete Slash'
                    : 'Punch Jab'
                }
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  setPressedVisual((prev) => ({ ...prev, punch: true }));
                  onPunchRef.current();
                  if (attackHoldIntervalRef.current !== null) {
                    window.clearInterval(attackHoldIntervalRef.current);
                  }
                  attackHoldIntervalRef.current = window.setInterval(() => {
                    onPunchRef.current();
                  }, 210);
                }}
                onPointerUp={() => stopAttackHold()}
                onPointerCancel={() => stopAttackHold()}
                onLostPointerCapture={() => stopAttackHold()}
                onContextMenu={(e) => e.preventDefault()}
                className={`w-[80px] h-[84px] sm:w-[88px] sm:h-[90px] flex flex-col items-center justify-center rounded-2xl border-2 select-none touch-none transition-transform duration-75 shadow-xl ${
                  equippedBlade?.isFirearm
                    ? pressedVisual.punch
                      ? 'bg-amber-500/80 border-yellow-100 scale-95 text-slate-950'
                      : 'bg-[#2a1808]/90 border-amber-400 text-amber-200'
                    : equippedBlade
                    ? pressedVisual.punch
                      ? 'bg-red-500/70 border-slate-100 scale-95 text-white'
                      : 'bg-[#251115]/86 border-red-400/90 text-slate-100'
                    : pressedVisual.punch
                    ? 'bg-amber-500/70 border-amber-200 scale-95 text-white'
                    : 'bg-[#21190d]/82 border-amber-400/80 text-amber-200'
                }`}
              >
                <span className="font-display text-lg sm:text-xl font-extrabold tracking-wider leading-none">
                  {equippedBlade?.isFirearm ? 'FIRE' : equippedBlade ? 'SLASH' : 'PUNCH'}
                </span>
                <span
                  className={`font-mono-hud text-[9px] mt-0.5 ${
                    equippedBlade?.isFirearm
                      ? 'text-amber-300/95'
                      : equippedBlade
                      ? 'text-red-300/90'
                      : 'text-amber-300/85'
                  }`}
                >
                  {equippedBlade?.isFirearm
                    ? equippedAmmo !== null
                      ? `${equippedAmmo} ${equippedAmmoUnit}`
                      : 'HOLD·FIRE'
                    : equippedBlade
                    ? 'HOLD·COMBO'
                    : 'HOLD·COMBO'}
                </span>
              </button>
            </div>
          </div>
          )}
        </div>
      ))}
    </>
  );
};
