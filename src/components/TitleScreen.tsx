import React, { useState } from 'react';
import { VehicleId, VEHICLES } from '../game/types';
import { PrivacyPolicyModal } from './GameModals';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  bankedCash: number;
  activeVehicleId: VehicleId;
  canAffordNewCar: boolean;
  storyProgress?: {
    currentMissionIndex: number;
    introSeen: boolean;
    storyCompleted: boolean;
  };
  onStart: () => void;
  onNewGame?: () => void;
  onOpenPhone: () => void;
  onResetSave: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  bankedCash,
  activeVehicleId,
  canAffordNewCar,
  storyProgress,
  onStart,
  onNewGame,
  onOpenPhone,
  onResetSave,
}) => {
  const activeCar = VEHICLES[activeVehicleId];
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const startLabel = storyProgress?.storyCompleted
    ? 'CONTINUE · FREE ROAM'
    : storyProgress?.introSeen
    ? `CONTINUE · M${Math.min(10, storyProgress.currentMissionIndex + 1)}`
    : 'PLAY STORY';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Measured left-to-right dark asphalt vignette scrim over live 2.5D Crow Heath camera tour */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(10, 12, 16, 0.90) 0%, rgba(10, 12, 16, 0.68) 44%, rgba(10, 12, 16, 0.14) 100%)',
        }}
      />

      {/* Top safe spacer + quiet banked stash & inline 2-tap Reset Save */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-6 pt-5 sm:px-10 sm:pt-7 safe-top">
        <div className="font-mono-hud text-xs font-semibold tracking-wider text-slate-300/90">
          CROW HEATH — SOUTH LONDON • 24,000M GRID
        </div>
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <div
            data-testid="title-banked"
            className="font-mono-hud text-sm font-bold text-emerald-400 hud-text-stroke"
          >
            BANKED £{bankedCash.toLocaleString()}
          </div>
          {!confirmReset ? (
            <button
              type="button"
              data-testid="reset-save-btn"
              onClick={() => setConfirmReset(true)}
              className="px-2 py-1 bg-[#141820]/85 border border-slate-600/80 hover:border-red-400/80 hover:text-red-200 font-mono-hud text-[10px] font-bold tracking-wider text-slate-300 transition-colors cursor-pointer"
            >
              RESET SAVE
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="confirm-reset-save-btn"
                onClick={() => {
                  setConfirmReset(false);
                  onResetSave();
                }}
                className="px-2 py-1 bg-red-600 hover:bg-red-500 font-mono-hud text-[10px] font-bold tracking-wider text-white cursor-pointer"
              >
                CONFIRM RESET
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 bg-slate-800 border border-slate-600 font-mono-hud text-[10px] font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                CANCEL
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Title Emblem & Actions anchored in left negative-space third */}
      <div className="relative z-10 flex flex-col items-start gap-6 px-6 sm:px-12 max-w-xl pointer-events-auto">
        {/* Bespoke South London Street-Sign SVG Title Lockup */}
        <svg
          viewBox="0 0 464 162"
          className="w-full max-w-[400px] sm:max-w-[440px] h-auto"
          role="img"
          aria-label="CROW HEATH — SOUTH LONDON • 24,000M GRID"
        >
          <rect x="8" y="12" width="452" height="144" rx="8" fill="rgba(0,0,0,0.65)" />
          <rect
            x="4"
            y="6"
            width="452"
            height="144"
            rx="8"
            fill="#141820"
            stroke="#f59e0b"
            strokeWidth="3"
          />
          <rect
            x="14"
            y="16"
            width="432"
            height="92"
            rx="4"
            fill="#f4f3ee"
            stroke="#b91c1c"
            strokeWidth="4"
          />
          <circle cx="25" cy="27" r="3" fill="#374151" />
          <circle cx="435" cy="27" r="3" fill="#374151" />
          <circle cx="25" cy="97" r="3" fill="#374151" />
          <circle cx="435" cy="97" r="3" fill="#374151" />

          <text
            x="230"
            y="80"
            textAnchor="middle"
            fontFamily="'DIN Condensed', 'Arial Narrow', 'Helvetica Neue', Impact, sans-serif"
            fontWeight="800"
            fontSize="50"
            letterSpacing="2"
          >
            <tspan fill="#111318">CROW</tspan>
            <tspan dx="12" fill="#dc2626">HEATH</tspan>
          </text>

          <rect x="14" y="114" width="432" height="28" rx="3" fill="#1b5e3a" />
          <rect x="24" y="124" width="24" height="8" rx="2" fill="#d97706" />
          <rect x="52" y="124" width="24" height="8" rx="2" fill="#dc2626" />
          <text
            x="88"
            y="133"
            fontFamily="ui-monospace, Menlo, monospace"
            fontWeight="700"
            fontSize="12.5"
            letterSpacing="2"
            fill="#f8fafc"
          >
            SOUTH LONDON • 24,000M GRID
          </text>
        </svg>

        <p className="text-sm sm:text-base leading-relaxed text-slate-200/90 max-w-md">
          Tear through Crow Heath High Street, The Viaduct Arches, Crow Heath Market, and 6 gritty
          council estates. Hop out on foot as Devon to brawl rival crews, dodge Met Police tasers,
          order 15 motors curbside on WHIPZ, and bank hot cash for Mum&apos;s medical fund.
        </p>

        {/* Primary & Secondary Menu Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex items-center justify-center gap-2.5 bg-[#d97706] px-8 py-3.5 font-display text-2xl font-extrabold tracking-wider text-slate-950 shadow-[0_6px_22px_rgba(217,119,6,0.4)] hover:bg-amber-500 active:translate-y-0.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{startLabel}</span>
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onOpenPhone}
            className="estate-panel relative inline-flex items-center justify-center gap-2 border border-[#1b5e3a] px-5 py-3.5 font-display text-xl font-bold tracking-wider text-slate-100 hover:border-amber-500 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>PHONE · {activeCar.name.toUpperCase()}</span>
            {canAffordNewCar && (
              <span className="font-mono-hud text-[10px] font-black text-emerald-400">NEW</span>
            )}
          </button>

          {onNewGame && (
            !confirmNewGame ? (
              <button
                type="button"
                data-testid="title-newgame-btn"
                onClick={() => setConfirmNewGame(true)}
                className="estate-panel inline-flex items-center justify-center border border-slate-600/80 px-4 py-3.5 font-display text-lg font-bold tracking-wider text-slate-200 hover:border-amber-500/80 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                NEW GAME
              </button>
            ) : (
              <div className="estate-panel inline-flex items-center gap-1.5 border border-amber-500/75 px-2.5 py-2">
                <button
                  type="button"
                  data-testid="title-confirm-newgame-btn"
                  onClick={() => {
                    setConfirmNewGame(false);
                    onNewGame();
                  }}
                  className="bg-[#d97706] px-3 py-1.5 font-mono-hud text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  START FRESH
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmNewGame(false)}
                  className="border border-slate-600 bg-slate-800 px-2.5 py-1.5 font-mono-hud text-xs font-bold text-slate-300 cursor-pointer"
                >
                  CANCEL
                </button>
              </div>
            )
          )}

          <PWAInstallButton />
        </div>
      </div>

      {/* Bottom control-hint line + App Store Privacy Policy trigger */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-6 pb-5 sm:px-12 sm:pb-7 safe-bottom pointer-events-auto">
        <div className="font-mono-hud text-xs tracking-wide text-slate-300/85">
          WASD Move · E Enter/Exit · J Attack · Right-Click/Shift Block &amp; Parry · K Kick · R Radio · G Phone · P Pause
        </div>
        <button
          type="button"
          data-testid="title-privacy-btn"
          onClick={() => setPrivacyOpen(true)}
          className="font-mono-hud text-[11px] font-bold tracking-wider text-slate-300 hover:text-amber-300 underline underline-offset-4 cursor-pointer"
        >
          PRIVACY POLICY
        </button>
      </div>

      {privacyOpen && <PrivacyPolicyModal onClose={() => setPrivacyOpen(false)} />}
    </div>
  );
};
