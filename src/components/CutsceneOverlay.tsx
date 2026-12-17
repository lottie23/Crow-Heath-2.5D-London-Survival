import React, { useEffect, useState } from 'react';
import {
  ActiveCutsceneState,
  LiveCommsBanner,
  MissionFailedState,
  StoryMissionHudState,
  StoryVictoryState,
} from '../game/storyEngine';
import {
  playDialogueTypewriterTick,
  stopSpeech,
  unlockSpeechEngine,
} from '../game/voiceEngine';
import { CHARACTER_PROFILES, CharacterPortrait } from './CharacterPortraits';

interface CutsceneOverlayProps {
  cutscene: ActiveCutsceneState;
  onNext: () => void;
  onSkip: () => void;
}

/**
 * Full-screen interactive cinematic letterbox cutscene overlay.
 * Slides in top/bottom black bars over the live panning 2.5D Crow Heath camera,
 * framing the speaker's locked CharacterPortrait on the left with animated typewriter text.
 */
export const CutsceneOverlay: React.FC<CutsceneOverlayProps> = ({
  cutscene,
  onNext,
  onSkip,
}) => {
  const [entered, setEntered] = useState(false);
  const currentLine = cutscene.lines[cutscene.lineIndex] ?? cutscene.lines[0];
  const profile = CHARACTER_PROFILES[currentLine.speaker];
  const isLastLine = cutscene.lineIndex >= cutscene.lines.length - 1;

  const [typedLen, setTypedLen] = useState(0);
  const fullText = currentLine.text;
  const isTyping = typedLen < fullText.length;

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    setTypedLen(0);
  }, [cutscene.id, cutscene.lineIndex]);

  useEffect(() => {
    if (typedLen >= fullText.length) return;
    const timer = window.setTimeout(() => {
      const nextLen = Math.min(fullText.length, typedLen + 2);
      const revealedChar = fullText[Math.max(0, nextLen - 1)] ?? '';
      // Subtle arcade typewriter tick every 2nd step on non-whitespace characters
      if (nextLen % 4 === 2 && /\S/.test(revealedChar)) {
        playDialogueTypewriterTick(currentLine.speaker, nextLen);
      }
      setTypedLen(nextLen);
    }, 18);
    return () => window.clearTimeout(timer);
  }, [typedLen, fullText, currentLine.speaker]);

  const handleAdvance = () => {
    unlockSpeechEngine();
    if (isTyping) {
      setTypedLen(fullText.length);
      return;
    }
    stopSpeech();
    onNext();
  };

  const handleSkip = () => {
    unlockSpeechEngine();
    stopSpeech();
    onSkip();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        unlockSpeechEngine();
        if (typedLen < fullText.length) {
          setTypedLen(fullText.length);
        } else {
          stopSpeech();
          onNext();
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        stopSpeech();
        onSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [typedLen, fullText.length, onNext, onSkip]);

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-auto flex flex-col justify-between select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Story Cutscene: ${cutscene.title}`}
      data-testid="cutscene-overlay"
    >
      {/* Top Cinematic Letterbox Bar */}
      <div
        className="w-full bg-black border-b border-amber-500/30 px-4 sm:px-8 py-3 sm:py-4 flex items-center justify-between gap-3 transition-transform duration-300 ease-out safe-top"
        style={{ transform: entered ? 'translateY(0)' : 'translateY(-100%)' }}
      >
        <div className="min-w-0">
          <div className="font-mono-hud text-[10px] sm:text-xs font-bold tracking-widest text-amber-400/90 truncate">
            {cutscene.chapterLabel} · {cutscene.locationLabel}
          </div>
          <h2 className="font-display text-lg sm:text-2xl font-extrabold tracking-wider text-white leading-tight truncate">
            {cutscene.title}
          </h2>
        </div>

        <button
          type="button"
          data-testid="cutscene-skip-btn"
          onClick={handleSkip}
          className="min-h-[40px] px-3.5 py-2 border border-slate-600/80 bg-[#121620] hover:border-amber-400 hover:text-amber-300 font-mono-hud text-[11px] sm:text-xs font-bold tracking-wider text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          SKIP SCENE
        </button>
      </div>

      {/* Live Unobstructed 2.5D Street Camera Viewport in the Center */}
      <div
        className="flex-1 cursor-pointer"
        onClick={handleAdvance}
        aria-hidden="true"
      />

      {/* Bottom Cinematic Letterbox Bar + Portrait Dialogue Frame */}
      <div
        className="w-full bg-black/95 border-t border-amber-500/35 px-3 sm:px-6 pt-3 pb-4 sm:py-5 transition-transform duration-300 ease-out safe-bottom"
        style={{ transform: entered ? 'translateY(0)' : 'translateY(100%)' }}
      >
        <div className="max-w-3xl mx-auto flex items-start gap-3 sm:gap-4 bg-[#0d1119] border border-slate-700/85 p-3 sm:p-4 shadow-2xl">
          {/* Locked Consistent Portrait Framed on the LEFT */}
          <CharacterPortrait
            characterId={currentLine.speaker}
            size={76}
            speaking={true}
            className="mt-0.5"
          />

          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                <span
                  data-testid="cutscene-speaker"
                  className="font-display text-lg sm:text-xl font-extrabold tracking-wider leading-none"
                  style={{ color: profile.accentHex }}
                >
                  {profile.name}
                </span>
                <span className="font-mono-hud text-[10px] sm:text-[11px] font-bold tracking-wider text-slate-400">
                  — {profile.role}
                </span>
              </div>

              <span className="font-mono-hud text-[10px] font-bold text-slate-500 tabular-nums shrink-0">
                {cutscene.lineIndex + 1} / {cutscene.lines.length}
              </span>
            </div>

            <p
              data-testid="cutscene-dialogue-text"
              className="text-sm sm:text-base leading-relaxed text-slate-100 min-h-[3.2rem]"
            >
              {fullText.slice(0, typedLen)}
              {isTyping && (
                <span className="inline-block w-1.5 h-4 ml-0.5 align-middle bg-amber-400" />
              )}
            </p>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="font-mono-hud text-[10px] text-slate-500 hidden sm:inline">
                SPACE / ENTER OR TAP TO CONTINUE
              </span>
              <button
                type="button"
                data-testid="cutscene-next-btn"
                onClick={handleAdvance}
                className="ml-auto min-h-[42px] px-5 py-2 bg-amber-500 hover:bg-amber-400 active:translate-y-0.5 text-slate-950 font-display text-base sm:text-lg font-extrabold tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isTyping ? 'REVEAL ▶' : isLastLine ? 'CONTINUE ▶' : 'NEXT ▶'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Non-blocking compact live mid-mission radio / burner-phone dialogue banner at the top of the screen.
 */
export const LiveCommsPopup: React.FC<{ comms: LiveCommsBanner }> = ({ comms }) => {
  const profile = CHARACTER_PROFILES[comms.speaker];

  return (
    <div
      data-testid="live-comms-banner"
      className="estate-glass-popup pointer-events-none flex items-center gap-2 px-2.5 py-1.5 w-full max-w-[380px]"
    >
      <CharacterPortrait characterId={comms.speaker} size={40} speaking={true} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-display text-xs sm:text-sm font-extrabold tracking-wider leading-none truncate"
            style={{ color: profile.accentHex }}
          >
            {profile.name}
          </span>
          <span className="font-mono-hud text-[8.5px] font-bold tracking-wider text-slate-200/90 shrink-0">
            {comms.channel === 'RADIO' ? 'LIVE RADIO' : 'BURNER CALL'}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-50 line-clamp-2">
          &ldquo;{comms.text}&rdquo;
        </p>
      </div>
    </div>
  );
};

/**
 * Compact translucent Story Objective Banner anchored strictly near the top edge.
 */
export const StoryObjectiveBar: React.FC<{ mission: StoryMissionHudState }> = ({ mission }) => {
  return (
    <div
      data-testid="story-objective-bar"
      className="estate-glass-popup pointer-events-none w-full max-w-[400px] px-2.5 py-1.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider text-amber-300 truncate">
          CH.{mission.chapter} — {mission.title.toUpperCase()}
        </span>
        {mission.timerSeconds !== null && (
          <span
            data-testid="story-mission-timer"
            className={`font-mono-hud text-xs font-extrabold tabular-nums shrink-0 ${
              mission.timerSeconds <= 15 ? 'text-red-400' : 'text-amber-200'
            }`}
          >
            {Math.floor(mission.timerSeconds / 60)}:
            {String(mission.timerSeconds % 60).padStart(2, '0')}
          </span>
        )}
      </div>

      <div className="font-mono-hud text-[10.5px] sm:text-xs font-bold text-white leading-snug mt-0.5">
        {mission.objectiveText}
      </div>

      {/* Live 3-second Machete Pry Bar (Mission 5 Safe / Mission 9 Armoured Van Doors) */}
      {mission.pryProgress !== null && (
        <div className="mt-1.5" data-testid="story-pry-bar">
          <div className="flex items-center justify-between font-mono-hud text-[9.5px] font-bold text-amber-300 mb-0.5">
            <span>{mission.pryLabel ?? 'PRYING LOCK'}</span>
            <span className="tabular-nums">{Math.round(mission.pryProgress * 100)}%</span>
          </div>
          <div className="h-2 w-full bg-slate-900 border border-amber-500/60 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-75"
              style={{ width: `${Math.round(mission.pryProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Boss / Target Vehicle Integrity Bar */}
      {mission.bossName && mission.bossHpPct !== null && (
        <div className="mt-1.5" data-testid="story-boss-bar">
          <div className="flex items-center justify-between font-mono-hud text-[9.5px] font-bold text-red-300 mb-0.5">
            <span className="truncate">{mission.bossName}</span>
            <span className="tabular-nums">{Math.round(mission.bossHpPct * 100)}%</span>
          </div>
          <div className="h-2 w-full bg-slate-900 border border-red-500/65 overflow-hidden">
            <div
              className="h-full bg-red-500 transition-all duration-100"
              style={{ width: `${Math.round(mission.bossHpPct * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Clean Mission Failed screen allowing instant Retry Job or return to Free Roam without wiping cash/cars.
 */
export const MissionFailedModal: React.FC<{
  failed: MissionFailedState;
  onRetry: () => void;
  onFreeRoam: () => void;
}> = ({ failed, onRetry, onFreeRoam }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4 pointer-events-auto"
    role="dialog"
    aria-modal="true"
    aria-label="Mission Failed"
    data-testid="mission-failed-modal"
  >
    <div className="estate-panel w-full max-w-md border-2 border-red-500/80 p-6 space-y-5">
      <div className="space-y-1">
        <div className="font-mono-hud text-xs font-bold tracking-widest text-red-400">
          MISSION {failed.missionIndex + 1} · {failed.missionTitle.toUpperCase()}
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wider text-white">
          MISSION FAILED
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed pt-1">{failed.reason}</p>
        <p className="font-mono-hud text-[11px] text-emerald-300/90 pt-1">
          Your free-roam banked cash, cars, and Crop House progress are safe.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          data-testid="mission-retry-btn"
          onClick={onRetry}
          className="flex-1 min-h-[46px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold tracking-wider cursor-pointer transition-colors"
        >
          RETRY JOB
        </button>
        <button
          type="button"
          data-testid="mission-freeroam-btn"
          onClick={onFreeRoam}
          className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#161c27] hover:bg-[#1e2636] border border-slate-600 text-slate-100 font-display text-xl font-bold tracking-wider cursor-pointer transition-colors"
        >
          FREE ROAM
        </button>
      </div>
    </div>
  </div>
);

/**
 * Grand Finale Victory Screen after beating Mission 10 & watching the Hospital Ending.
 */
export const StoryVictoryModal: React.FC<{
  victory: StoryVictoryState;
  onContinueFreeRoam: () => void;
}> = ({ victory, onContinueFreeRoam }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-4 pointer-events-auto"
    role="dialog"
    aria-modal="true"
    aria-label="Story Mode Completed"
    data-testid="story-victory-modal"
  >
    <div className="estate-panel w-full max-w-lg border-2 border-[#d97706] p-6 space-y-5">
      <div className="flex items-center justify-center gap-3">
        <CharacterPortrait characterId="MARCIA" size={68} speaking={false} />
        <CharacterPortrait characterId="DEVON" size={78} speaking={true} />
        <CharacterPortrait characterId="DOCTOR" size={68} speaking={false} />
      </div>

      <div className="text-center space-y-1.5">
        <div className="font-mono-hud text-xs font-bold tracking-widest text-emerald-400">
          4 CHAPTERS · 10 MISSIONS COMPLETED
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wider text-amber-300 leading-tight">
          MUM&apos;S SURGERY PAID — KING OF CROW HEATH
        </h2>
        <p className="text-sm text-slate-200 leading-relaxed">
          Devon handed over the £{victory.totalCashBanked.toLocaleString()} in full and watched
          Marcia head out safely with the doctors for her heart surgery. B-Block is finished and
          Endless Free Roam is now unlocked:
        </p>
      </div>

      <div className="bg-[#121824] border border-slate-700/85 p-3.5 space-y-2 font-mono-hud text-xs">
        <div className="flex items-center justify-between gap-2 text-emerald-300 font-bold">
          <span>BOROUGH TURF CONTROL</span>
          <span>+{victory.turfBonusPct}% SHOP &amp; CROP HOUSE PAYOUTS</span>
        </div>
        <div className="h-px bg-slate-800" />
        <div className="flex items-center justify-between gap-2 text-amber-300 font-bold">
          <span>WHIPZ GARAGE REWARD</span>
          <span>{victory.unlockedCarName.toUpperCase()} (FREE)</span>
        </div>
      </div>

      <button
        type="button"
        data-testid="victory-freeroam-btn"
        onClick={onContinueFreeRoam}
        className="w-full min-h-[48px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-2xl font-extrabold tracking-wider cursor-pointer transition-colors"
      >
        ENTER ENDLESS FREE ROAM
      </button>
    </div>
  </div>
);
