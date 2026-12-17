import React, { useState } from 'react';
import { HudSnapshot } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

export const PrivacyPolicyModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 pointer-events-auto"
    role="dialog"
    aria-modal="true"
    aria-label="Privacy Policy"
    data-testid="privacy-policy-modal"
  >
    <div className="estate-panel w-full max-w-md border border-[#1b5e3a] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <div className="font-mono-hud text-[10px] font-bold tracking-widest text-amber-400">
            CROW HEATH · LOCAL DATA NOTICE
          </div>
          <h2 className="font-display text-2xl font-extrabold tracking-wider text-slate-100 leading-tight mt-0.5">
            PRIVACY POLICY
          </h2>
        </div>
        <button
          type="button"
          data-testid="close-privacy-btn"
          onClick={onClose}
          className="border border-slate-600 bg-[#181d27] px-2.5 py-1 font-mono-hud text-xs font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
        >
          CLOSE
        </button>
      </div>

      <div className="mt-4 space-y-2.5 text-xs sm:text-sm leading-relaxed text-slate-300">
        <p>
          <strong className="text-slate-100">100% On-Device Storage:</strong> All CROW HEATH game
          progress — including banked cash, unlocked motors, story chapters, turf fronts, career
          stats, and audio preferences — stays strictly on your own device in local browser storage.
        </p>
        <p>
          <strong className="text-slate-100">Zero Tracking or Collection:</strong> This game does
          not require an account, does not collect personal information, and does not transmit
          telemetry, analytics, or save data to any external server.
        </p>
        <p>
          <strong className="text-slate-100">Delete Anytime:</strong> You can wipe all saved game
          data immediately at any time using <span className="text-amber-300">RESET SAVE DATA</span>{' '}
          from the Title or Pause menu.
        </p>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full bg-amber-500 py-2.5 font-display text-lg font-extrabold tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
      >
        GOT IT
      </button>
    </div>
  </div>
);

interface PauseModalProps {
  onResume: () => void;
  onOpenPhone: () => void;
  onRestart: () => void;
  onNewGame?: () => void;
  onResetSave?: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onOpenPhone,
  onRestart,
  onNewGame,
  onResetSave,
  onTitle,
}) => {
  const [confirmAction, setConfirmAction] = useState<'none' | 'new_game' | 'reset'>('none');
  const [privacyOpen, setPrivacyOpen] = useState(false);

  return (
    <>
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4 pointer-events-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        data-testid="pause-modal"
      >
        <div className="estate-panel w-full max-w-sm border border-[#d97706]/70 p-6">
          <div className="font-mono-hud text-[10px] font-bold tracking-widest text-emerald-400 text-center">
            CROW HEATH · SE15
          </div>
          <h2 className="font-display text-4xl font-extrabold tracking-widest text-[#d97706] text-center">
            PAUSED
          </h2>
          <p className="text-xs text-center text-slate-400 mt-1">
            South London patrol frozen.
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={onResume}
              className="w-full bg-[#d97706] py-2.5 font-display text-xl font-extrabold tracking-wider text-slate-950 hover:bg-amber-500 transition-colors cursor-pointer"
            >
              CONTINUE
            </button>

            <button
              type="button"
              onClick={onOpenPhone}
              className="w-full border border-[#1b5e3a] bg-[#13221a] py-2 font-display text-lg font-bold tracking-wider text-emerald-300 hover:bg-[#1b3226] transition-colors cursor-pointer"
            >
              OPEN PHONE · WHIPZ &amp; BIOS
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="w-full border border-slate-700 bg-[#181d27] py-2 font-display text-base font-bold tracking-wider text-slate-200 hover:border-slate-500 transition-colors cursor-pointer"
            >
              RESTART CURRENT RUN
            </button>

            {onNewGame && (
              confirmAction === 'new_game' ? (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    data-testid="pause-confirm-newgame"
                    onClick={() => {
                      setConfirmAction('none');
                      onNewGame();
                    }}
                    className="flex-1 bg-amber-500 py-2 font-mono-hud text-xs font-extrabold text-slate-950 cursor-pointer"
                  >
                    CONFIRM NEW GAME
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('none')}
                    className="px-3 border border-slate-600 bg-slate-800 font-mono-hud text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    CANCEL
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="pause-newgame-btn"
                  onClick={() => setConfirmAction('new_game')}
                  className="w-full border border-slate-700 bg-[#141922] py-2 font-display text-base font-bold tracking-wider text-amber-200 hover:border-amber-400/70 transition-colors cursor-pointer"
                >
                  NEW GAME
                </button>
              )
            )}

            {onResetSave && (
              confirmAction === 'reset' ? (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    data-testid="pause-confirm-reset"
                    onClick={() => {
                      setConfirmAction('none');
                      onResetSave();
                    }}
                    className="flex-1 bg-red-600 py-2 font-mono-hud text-xs font-extrabold text-white cursor-pointer"
                  >
                    WIPE LOCAL SAVE
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('none')}
                    className="px-3 border border-slate-600 bg-slate-800 font-mono-hud text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    CANCEL
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="pause-reset-btn"
                  onClick={() => setConfirmAction('reset')}
                  className="w-full border border-red-900/80 bg-[#1b1114] py-2 font-display text-base font-bold tracking-wider text-red-300 hover:border-red-500/80 transition-colors cursor-pointer"
                >
                  RESET SAVE DATA
                </button>
              )
            )}

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                data-testid="pause-privacy-btn"
                onClick={() => setPrivacyOpen(true)}
                className="border border-slate-700 bg-transparent py-2 font-mono-hud text-[11px] font-bold tracking-wider text-slate-300 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
              >
                PRIVACY POLICY
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="border border-slate-800 bg-transparent py-2 font-mono-hud text-[11px] font-bold tracking-wider text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                TITLE SCREEN
              </button>
            </div>

            <div className="pt-1 flex justify-center">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </div>

      {privacyOpen && <PrivacyPolicyModal onClose={() => setPrivacyOpen(false)} />}
    </>
  );
};

interface GameOverModalProps {
  hud: HudSnapshot;
  onRetry: () => void;
  onOpenPhone: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  onRetry,
  onOpenPhone,
  onTitle,
}) => {
  const isBusted = hud.runStats.reason === 'busted';
  const isKO = hud.runStats.reason === 'knocked_out';
  const mins = Math.floor(hud.runStats.timeSurvived / 60);
  const secs = hud.runStats.timeSurvived % 60;
  const timeFormatted = `${mins}:${secs.toString().padStart(2, '0')}`;

  const title = isBusted ? 'BUSTED' : isKO ? 'KNOCKED OUT' : 'WRECKED';
  const subtitle = isBusted
    ? 'Met Police collared Devon. Unbanked Hot Cash confiscated.'
    : isKO
    ? 'Devon went down in Crow Heath. Unbanked Hot Cash lost on the pavement.'
    : 'Your ride is a write-off. Unbanked Hot Cash lost in the wreckage.';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="estate-panel w-full max-w-md border border-red-500/65 p-6 sm:p-7">
        <div className="text-center">
          <div className="font-mono-hud text-[10px] font-bold tracking-widest text-amber-400">
            CROW HEATH · INCIDENT REPORT
          </div>
          <h2 className="font-display text-5xl font-extrabold tracking-widest text-red-500">
            {title}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">{subtitle}</p>
        </div>

        {/* Frozen End-of-Run Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-y border-slate-800 py-4">
          <div className="bg-[#0d1016] border border-slate-800 px-3 py-2.5">
            <div className="font-mono-hud text-[10px] font-bold text-slate-400">
              BANKED THIS RUN
            </div>
            <div className="font-mono-hud text-xl font-bold text-emerald-400 mt-0.5">
              £{hud.runStats.bankedThisRun.toLocaleString()}
            </div>
          </div>

          <div className="bg-[#0d1016] border border-slate-800 px-3 py-2.5">
            <div className="font-mono-hud text-[10px] font-bold text-slate-400">
              HOT CASH LOST
            </div>
            <div className="font-mono-hud text-xl font-bold text-red-400 mt-0.5">
              £{hud.runStats.hotCashLost.toLocaleString()}
            </div>
          </div>

          <div className="bg-[#0d1016] border border-slate-800 px-3 py-2.5">
            <div className="font-mono-hud text-[10px] font-bold text-slate-400">
              PEAK WANTED
            </div>
            <div className="font-mono-hud text-xl font-bold text-amber-400 mt-0.5">
              {hud.runStats.peakWanted} / 4 ★
            </div>
          </div>

          <div className="bg-[#0d1016] border border-slate-800 px-3 py-2.5">
            <div className="font-mono-hud text-[10px] font-bold text-slate-400">
              ENEMIES KO · TIME
            </div>
            <div className="font-mono-hud text-xl font-bold text-slate-100 mt-0.5">
              {hud.runStats.enemiesKo} · {timeFormatted}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs font-mono-hud text-slate-400">
          <span>TOTAL SAFE BANK</span>
          <span className="text-emerald-400 font-bold text-sm">
            £{hud.bankedCash.toLocaleString()}
          </span>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="w-full bg-amber-500 py-3 font-display text-2xl font-extrabold tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
          >
            TRY AGAIN
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenPhone}
              className="border border-emerald-500/60 bg-[#14201b] py-2.5 font-display text-lg font-bold tracking-wider text-emerald-300 hover:bg-[#192b24] transition-colors cursor-pointer"
            >
              PHONE · WHIPZ
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="border border-slate-700 bg-[#181d27] py-2.5 font-display text-lg font-bold tracking-wider text-slate-200 hover:border-slate-500 transition-colors cursor-pointer"
            >
              TITLE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
