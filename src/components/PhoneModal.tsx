import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  applyVehicleModsToSpec,
  getTurfFrontIncomePerMin,
  getTurfFrontNextCost,
  VehicleModAction,
} from '../game/physics';
import {
  getStreetRank,
  MINICAB_DESTINATIONS,
  MINICAB_FARE,
  MinicabDestinationId,
  normalizeCareerStats,
} from '../game/releasePolish';
import { SIDE_MISSIONS } from '../game/sideMissions';
import {
  DREZ_COUPE_SPEC,
  STORY_MISSIONS,
  StoryCharacterId,
  StorySmsMessage,
} from '../game/storyEngine';
import {
  ControlMode,
  DEFAULT_GROW_HOUSE_STATE,
  DEFAULT_TURF_FRONTS,
  GrowHouseSaveState,
  PlayerCareerStats,
  RadioStationId,
  SideMissionHudState,
  SideMissionId,
  TURF_FRONTS,
  TurfFrontId,
  VEHICLE_LIST,
  VEHICLE_MOD_PRICES,
  VehicleId,
  VehicleModState,
  VehicleSpec,
  WHIPZ_RESPRAY_SWATCHES,
} from '../game/types';
import { drawSculptedVehicle25D } from '../game/vehicleRenderer';
import { CHARACTER_BIO_ORDER, CHARACTER_PROFILES, CharacterPortrait } from './CharacterPortraits';

interface PhoneModalProps {
  bankedCash: number;
  hotCash?: number;
  totalBankedLifetime: number;
  mumFundGoal: number;
  clockText?: string;
  wantedStars?: number;
  inInterior?: boolean;
  activeVehicleId: VehicleId;
  unlockedVehicles: VehicleId[];
  controlMode: ControlMode;
  carWrecked: boolean;
  canAffordNewCar: boolean;
  storySms?: StorySmsMessage[];
  unreadStorySms?: boolean;
  drezCoupeUnlocked?: boolean;
  currentStoryMissionIndex?: number;
  storyCompleted?: boolean;
  storyMissionActive?: boolean;
  activeSideMission?: SideMissionHudState | null;
  growHouse?: GrowHouseSaveState;
  turfFronts?: Record<TurfFrontId, number>;
  turfIncomePerMin?: number;
  turfNextPayoutSec?: number;
  vehicleMods?: Partial<Record<VehicleId, VehicleModState>>;
  careerStats?: PlayerCareerStats;
  radioStation?: RadioStationId;
  radioBeatLevel?: number;
  hasCrowbar?: boolean;
  onMarkStorySmsRead?: () => void;
  onSelectOrBuy: (id: VehicleId) => { ok: boolean; error?: string; purchased?: boolean };
  onStartSideMission?: (id: SideMissionId) => boolean;
  onAbandonSideMission?: () => void;
  onBuyOrUpgradeTurfFront?: (
    frontId: TurfFrontId
  ) => { ok: boolean; error?: string; newLevel?: number };
  onBuyVehicleMod?: (
    vehicleId: VehicleId,
    modType: VehicleModAction,
    respray?: { bodyColor: string; roofColor: string }
  ) => { ok: boolean; error?: string };
  onReplayStoryMission?: (missionIndex: number) => boolean;
  onCallMinicab?: (destId: MinicabDestinationId) => { ok: boolean; error?: string };
  onSelectRadioStation?: (stationId: RadioStationId) => void;
  onPinQuickSatNav?: (destId: MinicabDestinationId) => void;
  onClose: () => void;
}

type PhoneApp =
  | 'home'
  | 'texts'
  | 'whipz'
  | 'hustles'
  | 'crop_turf'
  | 'bank'
  | 'radio'
  | 'bios'
  | 'career'
  | 'satnav';

type WhipzSubTab = 'showroom' | 'mods' | 'minicab';

interface PhoneThreadMessage {
  id: string;
  time: string;
  body: string;
}

interface PhoneSmsThread {
  contactKey: string;
  name: string;
  subtitle: string;
  portraitId: StoryCharacterId;
  unread: boolean;
  messages: PhoneThreadMessage[];
}

const HUSTLE_CARDS: ReadonlyArray<{
  sideId: SideMissionId;
  title: string;
  tag: string;
  reward: string;
  brief: string;
}> = [
  {
    sideId: 'alley_pack_run',
    title: 'Package Drop',
    tag: '60s RUN · PURPLE GPS',
    reward: '£260',
    brief: 'Run 4 estate alley & bollard drops on foot, e-bike, or Sur-Ron before the timer dies.',
  },
  {
    sideId: 'bblock_corner_sweep',
    title: 'Debt Collection',
    tag: 'BLADE / STREET · PURPLE GPS',
    reward: '£340',
    brief: 'Collect overdue ends money off 4 armed B-Block runners holding Ashfield Courtyard.',
  },
  {
    sideId: 'chop_shop_boost',
    title: 'Hot-Car Boost',
    tag: '75s BOOST · PURPLE GPS',
    reward: '£380',
    brief: 'Nick a marked sports coupe from Blackthorn car park and deliver it to Ironworks Chop Shop.',
  },
  {
    sideId: 'muga_pit_fight',
    title: 'MUGA Cage Bout',
    tag: 'CAGE FIGHT · PURPLE GPS',
    reward: '£420',
    brief: 'Step into Millbrook Court MUGA cage and drop 3 tough parrying challengers for the pot.',
  },
];

const PHONE_RADIO_STATIONS: ReadonlyArray<{
  id: RadioStationId;
  freq: string;
  name: string;
  vibe: string;
  accent: string;
}> = [
  {
    id: 'drill_fm',
    freq: '94.8',
    name: '94.8 DRILL FM',
    vibe: 'SE15 Pirate · 142 BPM Sliding 808s',
    accent: '#f59e0b',
  },
  {
    id: 'garage',
    freq: '102.4',
    name: '102.4 UKG FM',
    vibe: 'South London 2-Step · 132 BPM',
    accent: '#38bdf8',
  },
  {
    id: 'dub',
    freq: '88.2',
    name: '88.2 BASHMENT',
    vibe: 'Yard & Dancehall Riddims · 112 BPM',
    accent: '#34d399',
  },
  {
    id: 'off',
    freq: '---',
    name: 'RADIO OFF',
    vibe: 'Street Ambience & Police Scanner Only',
    accent: '#94a3b8',
  },
];

const CarPreview25DCanvas: React.FC<{ spec: VehicleSpec; width?: number; height?: number }> = ({
  spec,
  width = 104,
  height = 54,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssW = width;
    const cssH = height;
    const dpr = Math.min(window.devicePixelRatio || 2, 2);
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bgGrad = ctx.createLinearGradient(0, 0, cssW, cssH);
    bgGrad.addColorStop(0, '#161b24');
    bgGrad.addColorStop(1, '#0c0f15');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(1, 1, cssW - 2, cssH - 2, 6);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(10, cssH * 0.5);
    ctx.lineTo(cssW - 10, cssH * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    const scale = Math.min(1.12, (cssW - 20) / spec.length, (cssH - 12) / spec.width);
    ctx.save();
    ctx.translate(cssW * 0.5, cssH * 0.5);
    ctx.scale(scale, scale);

    drawSculptedVehicle25D(ctx, {
      x: 0,
      y: 0,
      angle: 0,
      length: spec.length,
      width: spec.width,
      bodyColor: spec.bodyColor,
      roofColor: spec.roofColor,
      accentColor: spec.accentColor,
      modelId: spec.id,
      steerAngle: -0.14,
      ldx: 1.6,
      ldy: -3.6,
      lightsOn: true,
      braking: false,
      time: 1.2,
      hideBeam: true,
    });
    ctx.restore();

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, cssW - 1, cssH - 1, 6);
    ctx.stroke();
  }, [spec, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="shrink-0 rounded-md"
      aria-hidden="true"
    />
  );
};

function mapSenderToContact(sender: string): {
  key: string;
  name: string;
  subtitle: string;
  portraitId: StoryCharacterId;
} {
  const s = sender.toUpperCase();
  if (s.includes('MARCIA') || s.includes('MUM')) {
    return { key: 'mum', name: 'Marcia (Mum)', subtitle: 'Heron House · Flat 14B', portraitId: 'MARCIA' };
  }
  if (s.includes('RAY') || s.includes('OG')) {
    return { key: 'ray', name: 'Ray (OG)', subtitle: 'Southgate Viaduct Garage', portraitId: 'RAY' };
  }
  if (s.includes('KIERAN')) {
    return { key: 'kieran', name: 'Kieran', subtitle: 'Day-One · Crow Heath', portraitId: 'KIERAN' };
  }
  if (s.includes('DREZ')) {
    return { key: 'drez', name: 'Drez (B-Block)', subtitle: 'Blackthorn Estate', portraitId: 'DREZ' };
  }
  if (s.includes('MERCER') || s.includes('DS ')) {
    return { key: 'mercer', name: 'DS Mercer', subtitle: 'Trident · Unknown Burner', portraitId: 'MERCER' };
  }
  return {
    key: 'burner',
    name: 'Unknown Burner',
    subtitle: 'Archway Fixer · Encrypted',
    portraitId: 'RAY',
  };
}

function buildSmsThreads(
  storySms: StorySmsMessage[],
  totalBankedLifetime: number,
  mumFundGoal: number,
  unreadStorySms: boolean
): PhoneSmsThread[] {
  const map = new Map<string, PhoneSmsThread>();
  const ensure = (
    key: string,
    name: string,
    subtitle: string,
    portraitId: StoryCharacterId,
    unread = false
  ): PhoneSmsThread => {
    let existing = map.get(key);
    if (!existing) {
      existing = { contactKey: key, name, subtitle, portraitId, unread, messages: [] };
      map.set(key, existing);
    }
    if (unread) existing.unread = true;
    return existing;
  };

  const mumPct = Math.min(100, Math.round((totalBankedLifetime / Math.max(1, mumFundGoal)) * 100));
  const mumThread = ensure('mum', 'Marcia (Mum)', 'Heron House · Flat 14B', 'MARCIA', false);
  mumThread.messages.push({
    id: 'seed_mum_1',
    time: '09:14',
    body:
      mumPct >= 100
        ? "Devon, the hospital called — my surgery is fully booked! Please come home safe tonight."
        : `Devon please be careful out on the estate tonight. Don't worry about the clinic bills, just stay away from Blackthorn.`,
  });

  const rayThread = ensure('ray', 'Ray (OG)', 'Southgate Viaduct Garage', 'RAY', false);
  rayThread.messages.push({
    id: 'seed_ray_1',
    time: '11:40',
    body: 'Keep your blade tucked till you need it. Met are doing Stop & Search near the High Street.',
  });

  const kieranThread = ensure('kieran', 'Kieran', 'Day-One · Crow Heath', 'KIERAN', false);
  kieranThread.messages.push({
    id: 'seed_kieran_1',
    time: '14:22',
    body: 'Yo bro, check HUSTLES on your burner if you need quick P’s. Purple GPS drops straight onto the map.',
  });

  const drezThread = ensure('drez', 'Drez (B-Block)', 'Blackthorn Estate', 'DREZ', false);
  drezThread.messages.push({
    id: 'seed_drez_1',
    time: '16:05',
    body: 'Stay off Blackthorn ends little man. Next time my mandem catch you by the arches it’s long.',
  });

  const burnerThread = ensure(
    'burner',
    'Unknown Burner',
    'Archway Fixer · Encrypted',
    'MERCER',
    false
  );
  burnerThread.messages.push({
    id: 'seed_burner_1',
    time: '18:30',
    body:
      totalBankedLifetime >= 4500
        ? 'High-tier whips live on WHIPZ. Use Minicab (£25) if your ride gets boxed in.'
        : 'Keep stacking banked P’s. Buy Turf Fronts + tend the Southgate Crop House for steady income.',
  });

  for (let i = 0; i < storySms.length; i++) {
    const sms = storySms[i];
    const info = mapSenderToContact(sms.sender);
    const thread = ensure(
      info.key,
      info.name,
      info.subtitle,
      info.portraitId,
      unreadStorySms && i === 0
    );
    thread.messages.unshift({
      id: sms.id,
      time: sms.time,
      body: sms.body,
    });
  }

  return Array.from(map.values());
}

const APP_GRID_ITEMS: ReadonlyArray<{
  id: Exclude<PhoneApp, 'home'>;
  label: string;
  sub: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  glyph: string;
}> = [
  {
    id: 'texts',
    label: 'TEXTS',
    sub: 'Burner SMS',
    accentBg: 'bg-emerald-950/90',
    accentBorder: 'border-emerald-500/60',
    accentText: 'text-emerald-300',
    glyph: 'SMS',
  },
  {
    id: 'whipz',
    label: 'WHIPZ & CAB',
    sub: 'Rides · £25 Cab',
    accentBg: 'bg-amber-950/90',
    accentBorder: 'border-amber-500/60',
    accentText: 'text-amber-300',
    glyph: 'CAR',
  },
  {
    id: 'hustles',
    label: 'HUSTLES',
    sub: 'Purple GPS',
    accentBg: 'bg-purple-950/90',
    accentBorder: 'border-purple-500/65',
    accentText: 'text-purple-300',
    glyph: 'JOB',
  },
  {
    id: 'crop_turf',
    label: 'CROP & TURF',
    sub: 'Grow · Fronts',
    accentBg: 'bg-teal-950/90',
    accentBorder: 'border-teal-500/60',
    accentText: 'text-teal-300',
    glyph: 'OPS',
  },
  {
    id: 'bank',
    label: 'BANK',
    sub: 'Mum £30k Fund',
    accentBg: 'bg-lime-950/90',
    accentBorder: 'border-lime-500/60',
    accentText: 'text-lime-300',
    glyph: '£££',
  },
  {
    id: 'radio',
    label: 'RADIO',
    sub: 'Pirate FM',
    accentBg: 'bg-sky-950/90',
    accentBorder: 'border-sky-500/60',
    accentText: 'text-sky-300',
    glyph: 'FM',
  },
  {
    id: 'bios',
    label: 'BIOS',
    sub: 'Endz Dossiers',
    accentBg: 'bg-rose-950/90',
    accentBorder: 'border-rose-500/60',
    accentText: 'text-rose-300',
    glyph: 'ID',
  },
  {
    id: 'career',
    label: 'CAREER',
    sub: 'Rank · Replay',
    accentBg: 'bg-indigo-950/90',
    accentBorder: 'border-indigo-500/60',
    accentText: 'text-indigo-300',
    glyph: 'REP',
  },
  {
    id: 'satnav',
    label: 'SAT-NAV',
    sub: 'Quick Pins',
    accentBg: 'bg-cyan-950/90',
    accentBorder: 'border-cyan-500/60',
    accentText: 'text-cyan-300',
    glyph: 'GPS',
  },
];

export const PhoneModal: React.FC<PhoneModalProps> = ({
  bankedCash,
  hotCash = 0,
  totalBankedLifetime,
  mumFundGoal,
  clockText = '21:15',
  wantedStars = 0,
  inInterior = false,
  activeVehicleId,
  unlockedVehicles,
  controlMode,
  carWrecked,
  canAffordNewCar,
  storySms = [],
  unreadStorySms = false,
  drezCoupeUnlocked = false,
  currentStoryMissionIndex = 0,
  storyCompleted = false,
  storyMissionActive = false,
  activeSideMission = null,
  growHouse = DEFAULT_GROW_HOUSE_STATE,
  turfFronts = DEFAULT_TURF_FRONTS,
  turfIncomePerMin = 0,
  turfNextPayoutSec = 120,
  vehicleMods = {},
  careerStats,
  radioStation = 'drill_fm',
  radioBeatLevel = 0,
  onMarkStorySmsRead,
  onSelectOrBuy,
  onStartSideMission,
  onAbandonSideMission,
  onBuyOrUpgradeTurfFront,
  onBuyVehicleMod,
  onReplayStoryMission,
  onCallMinicab,
  onSelectRadioStation,
  onPinQuickSatNav,
  onClose,
}) => {
  const [app, setApp] = useState<PhoneApp>('home');
  const [selectedThreadKey, setSelectedThreadKey] = useState<string | null>(null);
  const [whipzTab, setWhipzTab] = useState<WhipzSubTab>(
    controlMode === 'onfoot' && carWrecked ? 'minicab' : 'showroom'
  );
  const [selectedBioId, setSelectedBioId] = useState<StoryCharacterId>('DEVON');
  const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const normalizedStats = normalizeCareerStats(careerStats);
  const streetRank = getStreetRank(normalizedStats);
  const mumPct = Math.min(100, Math.round((totalBankedLifetime / Math.max(1, mumFundGoal)) * 100));

  const threads = useMemo(
    () => buildSmsThreads(storySms, totalBankedLifetime, mumFundGoal, unreadStorySms),
    [storySms, totalBankedLifetime, mumFundGoal, unreadStorySms]
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.contactKey === selectedThreadKey) ?? null,
    [threads, selectedThreadKey]
  );

  const allVehicles: VehicleSpec[] = useMemo(() => {
    const base = VEHICLE_LIST.map((v) =>
      applyVehicleModsToSpec(v, vehicleMods[v.id as VehicleId])
    );
    if (drezCoupeUnlocked) {
      base.push(
        applyVehicleModsToSpec(
          DREZ_COUPE_SPEC,
          vehicleMods[DREZ_COUPE_SPEC.id as VehicleId]
        )
      );
    }
    return base;
  }, [drezCoupeUnlocked, vehicleMods]);

  const activeSpec =
    allVehicles.find((v) => v.id === activeVehicleId) ?? allVehicles[0] ?? VEHICLE_LIST[0];
  const activeMods: VehicleModState = vehicleMods[activeVehicleId] ?? {};

  const openApp = (next: Exclude<PhoneApp, 'home'>) => {
    setFeedback(null);
    setSelectedThreadKey(null);
    setApp(next);
    if (next === 'texts' && unreadStorySms) {
      onMarkStorySmsRead?.();
    }
  };

  const handleBack = () => {
    setFeedback(null);
    if (app === 'texts' && selectedThreadKey) {
      setSelectedThreadKey(null);
      return;
    }
    if (app !== 'home') {
      setApp('home');
      return;
    }
    onClose();
  };

  const handleCarAction = (id: VehicleId) => {
    const res = onSelectOrBuy(id);
    if (res.ok) {
      setFeedback({
        text: res.purchased
          ? 'NEW WHIP DELIVERED TO KERB!'
          : 'WHIP SUMMONED TO YOUR LOCATION!',
        kind: 'ok',
      });
    } else if (res.error) {
      setFeedback({ text: res.error, kind: 'err' });
    }
  };

  const handleMinicabBook = (destId: MinicabDestinationId) => {
    if (!onCallMinicab) return;
    const res = onCallMinicab(destId);
    if (!res.ok && res.error) {
      setFeedback({ text: res.error, kind: 'err' });
    }
  };

  const handleLaunchHustle = (sideId: SideMissionId) => {
    if (!onStartSideMission) return;
    if (storyMissionActive) {
      setFeedback({ text: 'Finish active Story Mission first.', kind: 'err' });
      return;
    }
    const ok = onStartSideMission(sideId);
    if (ok) {
      onClose();
    } else {
      setFeedback({ text: 'Unable to start hustle right now.', kind: 'err' });
    }
  };

  const growPct = Math.max(0, Math.min(100, Math.round(growHouse.growProgress ?? 0)));
  const raidHeatPct = Math.max(0, Math.min(100, Math.round(growHouse.raidHeat ?? 0)));
  const unreadCount = unreadStorySms ? Math.max(1, storySms.length) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-label="Crow Heath 5G Burner Smartphone"
      data-testid="phone-modal"
    >
      <div className="relative flex w-full max-w-[430px] max-h-[92vh] flex-col overflow-hidden rounded-[28px] border-[3px] border-zinc-700 bg-[#0d1014] shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
        {/* Realistic Top Phone Status Bar */}
        <div className="flex items-center justify-between border-b border-zinc-800/90 bg-[#090b0f] px-4 py-2 text-[11px] font-bold tracking-wider text-zinc-200 select-none">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-extrabold text-white">{clockText}</span>
            <span className="rounded bg-[#1b5e3a]/80 px-1.5 py-0.5 text-[9px] font-black tracking-widest text-emerald-200 border border-emerald-500/40">
              CROW 5G
            </span>
          </div>
          <div className="h-1.5 w-14 rounded-full bg-zinc-800 border border-zinc-700/70" />
          <div className="flex items-center gap-2">
            <div className="flex items-end gap-[2px] h-2.5" aria-label="5G Signal">
              <span className="w-[2.5px] h-1 bg-emerald-400 rounded-[1px]" />
              <span className="w-[2.5px] h-1.5 bg-emerald-400 rounded-[1px]" />
              <span className="w-[2.5px] h-2 bg-emerald-400 rounded-[1px]" />
              <span className="w-[2.5px] h-2.5 bg-emerald-400 rounded-[1px]" />
            </div>
            <span className="text-[10px] font-black text-emerald-300">5G</span>
            <div className="flex items-center gap-0.5" aria-label="Battery 84 percent">
              <div className="flex h-2.5 w-5 items-center rounded-[2px] border border-zinc-400 p-[1px]">
                <div className="h-full w-[82%] bg-emerald-400 rounded-[1px]" />
              </div>
              <div className="h-1.5 w-[2px] rounded-r bg-zinc-400" />
            </div>
          </div>
        </div>

        {/* App Navigation Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-[#12161c] px-3.5 py-2.5">
          {app === 'home' ? (
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
              <div>
                <div className="text-xs font-black uppercase tracking-widest text-white">
                  SE15 BURNER OS
                </div>
                <div className="text-[10px] font-semibold text-zinc-400">
                  BANKED £{bankedCash.toLocaleString()} · HOT £{hotCash.toLocaleString()}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleBack}
              className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-zinc-200 hover:border-amber-500/70 hover:text-amber-300 active:scale-95"
              data-testid="phone-back-btn"
            >
              <span>←</span>
              <span>{app === 'texts' && selectedThreadKey ? 'INBOX' : 'HOME'}</span>
            </button>
          )}

          <div className="text-xs font-black uppercase tracking-widest text-amber-400">
            {app === 'home'
              ? 'APPS'
              : app === 'texts'
              ? activeThread
                ? activeThread.name.toUpperCase()
                : 'TEXTS'
              : app === 'whipz'
              ? 'WHIPZ & CAB'
              : app === 'hustles'
              ? 'HUSTLES'
              : app === 'crop_turf'
              ? 'CROP & TURF'
              : app === 'bank'
              ? 'BANK'
              : app === 'radio'
              ? 'PIRATE RADIO'
              : app === 'bios'
              ? 'ENDZ BIOS'
              : app === 'career'
              ? 'CAREER'
              : 'SAT-NAV'}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-zinc-300 hover:border-red-500/70 hover:text-red-300 active:scale-95"
            data-testid="phone-close-btn"
          >
            CLOSE
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-3 mt-2 rounded border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider ${
              feedback.kind === 'ok'
                ? 'border-emerald-500/60 bg-emerald-950/90 text-emerald-200'
                : 'border-red-500/60 bg-red-950/90 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Main Scrollable Phone Screen Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
          {/* ===================== 3x3 APP HOME SCREEN GRID ===================== */}
          {app === 'home' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-zinc-800 bg-[#141920] p-2.5">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
                  <span className="text-emerald-300">MARCIA SURGERY FUND</span>
                  <span className="font-mono text-amber-300">
                    £{totalBankedLifetime.toLocaleString()} / £{mumFundGoal.toLocaleString()} ({mumPct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-zinc-900 border border-zinc-800">
                  <div
                    className="h-full bg-gradient-to-r from-[#1b5e3a] via-emerald-500 to-amber-400 transition-all"
                    style={{ width: `${mumPct}%` }}
                  />
                </div>
                {activeSideMission && (
                  <div className="mt-2 flex items-center justify-between rounded border border-purple-500/50 bg-purple-950/50 px-2 py-1 text-[10px] font-bold text-purple-200">
                    <span className="truncate">ACTIVE HUSTLE: {activeSideMission.title}</span>
                    <button
                      type="button"
                      onClick={() => openApp('hustles')}
                      className="ml-2 shrink-0 text-purple-300 underline"
                    >
                      VIEW
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5" data-testid="phone-app-grid">
                {APP_GRID_ITEMS.map((item) => {
                  const showBadge =
                    (item.id === 'texts' && unreadCount > 0) ||
                    (item.id === 'whipz' && (canAffordNewCar || carWrecked)) ||
                    (item.id === 'crop_turf' && (growPct >= 100 || growHouse.thiefAlert));
                  const badgeText =
                    item.id === 'texts'
                      ? String(unreadCount)
                      : item.id === 'whipz'
                      ? carWrecked
                        ? 'CAB'
                        : 'NEW'
                      : growHouse.thiefAlert
                      ? '!'
                      : 'RDY';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openApp(item.id)}
                      data-testid={`phone-app-${item.id}`}
                      className={`relative flex flex-col items-center justify-center rounded-xl border ${item.accentBorder} ${item.accentBg} px-2 py-3 text-center shadow-md transition active:scale-95 hover:brightness-115`}
                    >
                      {showBadge && (
                        <span className="absolute -top-1.5 -right-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                          {badgeText}
                        </span>
                      )}
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/45 font-mono text-xs font-black tracking-tighter ${item.accentText}`}
                      >
                        {item.glyph}
                      </div>
                      <div className="mt-1.5 text-[11px] font-black uppercase tracking-wide text-white leading-tight">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[9px] font-semibold text-zinc-400 leading-tight">
                        {item.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              {controlMode === 'onfoot' && (
                <button
                  type="button"
                  onClick={() => {
                    setWhipzTab('minicab');
                    openApp('whipz');
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-amber-500/60 bg-amber-950/60 px-3 py-2 text-left hover:bg-amber-900/60 active:scale-[0.99]"
                >
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                      STRANDED ON FOOT? CALL MINICAB (£{MINICAB_FARE})
                    </div>
                    <div className="text-[10px] text-zinc-300">
                      Fast-travel direct to Estate, High St, Crop House, Hospital or Safe House
                    </div>
                  </div>
                  <span className="font-black text-amber-400">→</span>
                </button>
              )}
            </div>
          )}

          {/* ===================== 1. TEXTS (THREADED SMS) ===================== */}
          {app === 'texts' && !activeThread && (
            <div className="space-y-2" data-testid="phone-texts-inbox">
              {threads.map((th) => {
                const latest = th.messages[0];
                return (
                  <button
                    key={th.contactKey}
                    type="button"
                    onClick={() => setSelectedThreadKey(th.contactKey)}
                    className="flex w-full items-center gap-3 rounded-lg border border-zinc-800 bg-[#141920] p-2.5 text-left hover:border-emerald-500/50 active:scale-[0.99]"
                  >
                    <div className="relative shrink-0">
                      <CharacterPortrait characterId={th.portraitId} size={42} />
                      {th.unread && (
                        <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#141920]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-black uppercase tracking-wide text-white">
                          {th.name}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                          {latest?.time ?? 'NOW'}
                        </span>
                      </div>
                      <div className="text-[10px] font-semibold text-emerald-400/90">
                        {th.subtitle}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-zinc-300">
                        {latest?.body ?? 'No messages yet.'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {app === 'texts' && activeThread && (
            <div className="space-y-2.5" data-testid="phone-texts-thread">
              <div className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#141920] p-2.5">
                <CharacterPortrait characterId={activeThread.portraitId} size={40} />
                <div>
                  <div className="text-xs font-black uppercase text-white">{activeThread.name}</div>
                  <div className="text-[10px] font-semibold text-zinc-400">
                    {activeThread.subtitle}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-lg border border-zinc-800 bg-[#182029] px-3 py-2 text-xs text-zinc-100"
                  >
                    <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                      <span>{activeThread.name}</span>
                      <span className="font-mono">{msg.time}</span>
                    </div>
                    <p className="leading-relaxed text-[11.5px] text-zinc-100">{msg.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================== 2. WHIPZ & CAB ===================== */}
          {app === 'whipz' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#090c10] p-1 border border-zinc-800">
                {(
                  [
                    ['showroom', 'WHIPZ CARS'],
                    ['mods', 'MODS GARAGE'],
                    ['minicab', `MINICAB £${MINICAB_FARE}`],
                  ] as const
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setWhipzTab(tabId);
                    }}
                    className={`rounded-md py-1.5 text-[10px] font-black uppercase tracking-wider transition ${
                      whipzTab === tabId
                        ? 'bg-amber-600 text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {whipzTab === 'showroom' && (
                <div className="space-y-2">
                  {allVehicles.map((spec) => {
                    const specVehicleId = spec.id as VehicleId;
                    const owned = unlockedVehicles.includes(specVehicleId);
                    const isActive = activeVehicleId === specVehicleId;
                    const canBuy = bankedCash >= spec.price;
                    return (
                      <div
                        key={spec.id}
                        className={`flex items-center gap-2.5 rounded-lg border p-2 ${
                          isActive
                            ? 'border-amber-500/70 bg-amber-950/25'
                            : 'border-zinc-800 bg-[#141920]'
                        }`}
                      >
                        <CarPreview25DCanvas spec={spec} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-black uppercase text-white">
                            {spec.name}
                          </div>
                          <div className="text-[10px] font-semibold text-zinc-400">
                            TIER {spec.tier} · TOP {Math.round(spec.maxSpeed * 0.16)} MPH
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-extrabold text-emerald-400">
                              {owned ? 'OWNED' : `£${spec.price.toLocaleString()}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCarAction(specVehicleId)}
                              disabled={!owned && !canBuy}
                              className={`rounded px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                                owned
                                  ? 'bg-[#1b5e3a] text-white hover:bg-emerald-700'
                                  : canBuy
                                  ? 'bg-amber-500 text-black hover:bg-amber-400'
                                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                              }`}
                            >
                              {owned ? (isActive ? 'SUMMON' : 'DRIVE') : 'BUY'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {whipzTab === 'mods' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-[#141920] p-2.5">
                    <CarPreview25DCanvas spec={activeSpec} width={116} height={60} />
                    <div>
                      <div className="text-xs font-black uppercase text-white">
                        {activeSpec.name}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {activeMods.stage2Turbo ? 'STAGE-2 TURBO' : 'STOCK ECU'} ·{' '}
                        {activeMods.chassisArmor ? 'ARMOURED' : 'STD BODY'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = onBuyVehicleMod?.(activeVehicleId, 'stage2Turbo');
                        if (res) {
                          setFeedback({
                            text: res.ok ? 'STAGE-2 TURBO REMAP INSTALLED!' : res.error ?? 'Cannot upgrade.',
                            kind: res.ok ? 'ok' : 'err',
                          });
                        }
                      }}
                      className="flex items-center justify-between rounded-lg border border-zinc-700 bg-[#151a22] px-3 py-2 text-left hover:border-amber-500/60"
                    >
                      <div>
                        <div className="text-xs font-black uppercase text-white">
                          STAGE-2 TURBO REMAP
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Higher top speed &amp; getaway pull
                        </div>
                      </div>
                      <span className="font-mono text-xs font-black text-amber-400">
                        {activeMods.stage2Turbo
                          ? 'INSTALLED'
                          : `£${VEHICLE_MOD_PRICES.stage2Turbo.toLocaleString()}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const res = onBuyVehicleMod?.(activeVehicleId, 'chassisArmor');
                        if (res) {
                          setFeedback({
                            text: res.ok ? 'CHASSIS ARMOUR WELDED!' : res.error ?? 'Cannot upgrade.',
                            kind: res.ok ? 'ok' : 'err',
                          });
                        }
                      }}
                      className="flex items-center justify-between rounded-lg border border-zinc-700 bg-[#151a22] px-3 py-2 text-left hover:border-amber-500/60"
                    >
                      <div>
                        <div className="text-xs font-black uppercase text-white">
                          REINFORCED CHASSIS ARMOUR
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Withstand police PIT rams &amp; crashes
                        </div>
                      </div>
                      <span className="font-mono text-xs font-black text-amber-400">
                        {activeMods.chassisArmor
                          ? 'INSTALLED'
                          : `£${VEHICLE_MOD_PRICES.chassisArmor.toLocaleString()}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const res = onBuyVehicleMod?.(activeVehicleId, 'bulletproofTyres');
                        if (res) {
                          setFeedback({
                            text: res.ok ? 'BULLETPROOF TYRES FITTED!' : res.error ?? 'Cannot upgrade.',
                            kind: res.ok ? 'ok' : 'err',
                          });
                        }
                      }}
                      className="flex items-center justify-between rounded-lg border border-zinc-700 bg-[#151a22] px-3 py-2 text-left hover:border-amber-500/60"
                    >
                      <div>
                        <div className="text-xs font-black uppercase text-white">
                          BULLETPROOF RUN-FLAT TYRES
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Shrug off Met Police spike strips
                        </div>
                      </div>
                      <span className="font-mono text-xs font-black text-amber-400">
                        {activeMods.bulletproofTyres
                          ? 'INSTALLED'
                          : `£${VEHICLE_MOD_PRICES.bulletproofTyres.toLocaleString()}`}
                      </span>
                    </button>
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-[#141920] p-2.5">
                    <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase text-zinc-300">
                      <span>CUSTOM RESPRAY</span>
                      <span className="font-mono text-amber-400">
                        £{VEHICLE_MOD_PRICES.respray.toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {WHIPZ_RESPRAY_SWATCHES.map((sw) => (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => {
                            const res = onBuyVehicleMod?.(activeVehicleId, 'respray', {
                              bodyColor: sw.bodyColor,
                              roofColor: sw.roofColor,
                            });
                            if (res) {
                              setFeedback({
                                text: res.ok ? `RESPRAYED ${sw.label.toUpperCase()}!` : res.error ?? 'Cannot respray.',
                                kind: res.ok ? 'ok' : 'err',
                              });
                            }
                          }}
                          className="flex flex-col items-center gap-1 rounded border border-zinc-700 bg-zinc-900 p-1.5 hover:border-white"
                        >
                          <span
                            className="h-4 w-full rounded-sm border border-white/25"
                            style={{ backgroundColor: sw.bodyColor }}
                          />
                          <span className="text-[9px] font-bold text-zinc-300 truncate w-full text-center">
                            {sw.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {whipzTab === 'minicab' && (
                <div className="space-y-2" data-testid="phone-minicab-panel">
                  <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-[11px] text-amber-100">
                    <div className="font-black uppercase tracking-wider text-amber-300">
                      SOUTH LONDON 24/7 MINICAB · £{MINICAB_FARE} FLAT FARE
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-zinc-300">
                      {wantedStars > 0
                        ? 'Dispatch paused: clear your Met Police Wanted Stars before booking a cab.'
                        : inInterior
                        ? 'Step outside onto the pavement to hail a minicab.'
                        : 'Tap any district below to fast-travel straight to the pavement drop-off.'}
                    </p>
                  </div>

                  {MINICAB_DESTINATIONS.filter((d) => d.minicabAvailable).map((dest) => {
                    const disabled =
                      wantedStars > 0 ||
                      inInterior ||
                      (bankedCash < MINICAB_FARE && hotCash < MINICAB_FARE);
                    return (
                      <div
                        key={dest.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#141920] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black uppercase text-white">
                            {dest.label}
                          </div>
                          <div className="text-[10px] font-semibold text-zinc-400">
                            {dest.district} · {dest.subtitle}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleMinicabBook(dest.id)}
                          data-testid={`minicab-btn-${dest.id}`}
                          className={`shrink-0 rounded px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider ${
                            disabled
                              ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                              : 'bg-amber-500 text-black hover:bg-amber-400 active:scale-95'
                          }`}
                        >
                          CALL £{MINICAB_FARE}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== 3. HUSTLES (PURPLE GPS JOBS) ===================== */}
          {app === 'hustles' && (
            <div className="space-y-2.5" data-testid="phone-hustles-panel">
              {activeSideMission && (
                <div className="rounded-lg border border-purple-500/70 bg-purple-950/60 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">
                      ACTIVE HUSTLE · PURPLE GPS LOCKED
                    </span>
                    <button
                      type="button"
                      onClick={() => onAbandonSideMission?.()}
                      className="rounded border border-red-500/60 bg-red-950/80 px-2 py-0.5 text-[9px] font-black uppercase text-red-200"
                    >
                      DROP JOB
                    </button>
                  </div>
                  <div className="mt-1 text-xs font-black uppercase text-white">
                    {activeSideMission.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-purple-100">
                    {activeSideMission.objectiveText}
                  </div>
                </div>
              )}

              {HUSTLE_CARDS.map((card) => {
                const spec = SIDE_MISSIONS.find((m) => m.id === card.sideId);
                return (
                  <div
                    key={card.sideId}
                    className="rounded-lg border border-purple-500/35 bg-[#141722] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-black uppercase tracking-wide text-white">
                          {card.title}
                        </div>
                        <div className="text-[10px] font-bold text-purple-300">
                          {card.tag} · {spec?.locationName ?? 'SE15'}
                        </div>
                      </div>
                      <span className="rounded bg-purple-900/70 border border-purple-400/50 px-2 py-0.5 font-mono text-xs font-black text-purple-100">
                        {card.reward}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-zinc-300">{card.brief}</p>
                    <button
                      type="button"
                      onClick={() => handleLaunchHustle(card.sideId)}
                      data-testid={`hustle-start-${card.sideId}`}
                      className="mt-2.5 w-full rounded bg-purple-600 py-1.5 text-[11px] font-black uppercase tracking-widest text-white hover:bg-purple-500 active:scale-[0.99]"
                    >
                      ACCEPT & PIN PURPLE GPS →
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* ===================== 4. CROP & TURF ===================== */}
          {app === 'crop_turf' && (
            <div className="space-y-3" data-testid="phone-crop-turf-panel">
              <div className="rounded-lg border border-emerald-500/45 bg-[#101c18] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                      SOUTHGATE CROP HOUSE
                    </div>
                    <div className="text-[10px] font-semibold text-zinc-400">
                      {growHouse.unlocked
                        ? `${growHouse.unlockedPots} Active Pots · ${growHouse.packs} Packs Stashed`
                        : 'Locked — Visit Southgate Arches to unlock'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPinQuickSatNav?.('crop_house')}
                    className="rounded border border-emerald-500/60 bg-emerald-950 px-2 py-1 text-[9px] font-black uppercase text-emerald-200"
                  >
                    PIN GPS
                  </button>
                </div>

                {growHouse.unlocked && (
                  <>
                    <div>
                      <div className="flex justify-between text-[10px] font-extrabold uppercase">
                        <span className="text-zinc-300">
                          GROW PROGRESS {growHouse.batchActive ? '' : '(IDLE)'}
                        </span>
                        <span className="font-mono text-emerald-300">{growPct}%</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-sm bg-zinc-900">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${growPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="rounded border border-zinc-800 bg-black/40 p-2">
                        <div className="text-[9px] font-bold uppercase text-zinc-400">
                          WATERING STATUS
                        </div>
                        <div
                          className={`mt-0.5 text-xs font-black uppercase ${
                            growHouse.watered ? 'text-sky-300' : 'text-amber-300'
                          }`}
                        >
                          {growHouse.watered ? 'WATERED ✓' : 'NEEDS WATER'}
                        </div>
                      </div>
                      <div className="rounded border border-zinc-800 bg-black/40 p-2">
                        <div className="text-[9px] font-bold uppercase text-zinc-400">
                          RAID HEAT
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-xs font-black ${
                            raidHeatPct >= 70
                              ? 'text-red-400'
                              : raidHeatPct >= 40
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {raidHeatPct}% {growHouse.thiefAlert ? '· THIEVES!' : ''}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#141920] p-2.5">
                <div className="flex items-center justify-between text-[11px] font-black uppercase">
                  <span className="text-amber-300">PASSIVE TURF INCOME</span>
                  <span className="font-mono text-emerald-300">
                    £{turfIncomePerMin.toLocaleString()}/MIN
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-zinc-400">
                  Next bank drop in {Math.max(1, Math.ceil(turfNextPayoutSec))}s
                </div>
              </div>

              <div className="space-y-2">
                {TURF_FRONTS.map((front) => {
                  const lv = turfFronts[front.id] ?? 0;
                  const nextCost = getTurfFrontNextCost(front.id, lv);
                  const currentInc = getTurfFrontIncomePerMin(front.id, lv);
                  const maxed = lv >= front.maxLevel;
                  const canAfford = !maxed && bankedCash >= nextCost;
                  return (
                    <div
                      key={front.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#141920] p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black uppercase text-white">
                          {front.name} {lv > 0 ? `(LV.${lv})` : ''}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {front.district} · £{currentInc.toLocaleString()}/min
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={maxed || !canAfford}
                        onClick={() => {
                          const res = onBuyOrUpgradeTurfFront?.(front.id);
                          if (res) {
                            setFeedback({
                              text: res.ok
                                ? `${front.name.toUpperCase()} UPGRADED TO LV.${res.newLevel}!`
                                : res.error ?? 'Not enough banked cash.',
                              kind: res.ok ? 'ok' : 'err',
                            });
                          }
                        }}
                        className={`shrink-0 rounded px-2.5 py-1.5 font-mono text-[10px] font-black uppercase ${
                          maxed
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/40'
                            : canAfford
                            ? 'bg-[#1b5e3a] text-white hover:bg-emerald-700'
                            : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'MAXED' : `${lv === 0 ? 'BUY' : 'UP'} £${nextCost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== 5. BANK ===================== */}
          {app === 'bank' && (
            <div className="space-y-3" data-testid="phone-bank-panel">
              <div className="rounded-xl border border-emerald-500/45 bg-gradient-to-br from-[#0f2419] via-[#11171b] to-[#0d1014] p-4">
                <div className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                  SOUTHWARK SAVINGS · DEVON
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-white">
                  £{bankedCash.toLocaleString()}
                </div>
                <div className="mt-0.5 text-[10px] font-bold uppercase text-zinc-400">
                  CLEAN BANKED BALANCE (SAFE FROM ARREST)
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
                  <div>
                    <div className="text-[9px] font-bold uppercase text-amber-300/90">
                      HOT STREET CASH
                    </div>
                    <div className="font-mono text-base font-black text-amber-400">
                      £{hotCash.toLocaleString()}
                    </div>
                    <div className="text-[9px] text-zinc-400">Bank at Safe House</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-bold uppercase text-emerald-300/90">
                      LIFETIME EARNED
                    </div>
                    <div className="font-mono text-base font-black text-emerald-300">
                      £{totalBankedLifetime.toLocaleString()}
                    </div>
                    <div className="text-[9px] text-zinc-400">Total Stacked</div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-amber-500/40 bg-[#141920] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                    MARCIA&apos;S PRIVATE HEART SURGERY
                  </span>
                  <span className="font-mono text-xs font-black text-white">{mumPct}%</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-sm bg-zinc-900 border border-zinc-700">
                  <div
                    className="h-full bg-gradient-to-r from-[#1b5e3a] via-emerald-400 to-amber-400"
                    style={{ width: `${mumPct}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] font-bold text-zinc-300">
                  <span>£{totalBankedLifetime.toLocaleString()} RAISED</span>
                  <span>
                    £{Math.max(0, mumFundGoal - totalBankedLifetime).toLocaleString()} LEFT
                  </span>
                </div>
                <p className="text-[10.5px] leading-snug text-zinc-400">
                  Target: £{mumFundGoal.toLocaleString()} for specialist private surgery at Crow Heath
                  General. Keep banking Hot Cash at Heron House Safe House.
                </p>
              </div>
            </div>
          )}

          {/* ===================== 6. RADIO TUNER ===================== */}
          {app === 'radio' && (
            <div className="space-y-2.5" data-testid="phone-radio-panel">
              <div className="rounded-lg border border-sky-500/45 bg-[#101822] p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                      SOUTH LONDON PIRATE FM
                    </div>
                    <div className="mt-0.5 text-sm font-black uppercase text-white">
                      {PHONE_RADIO_STATIONS.find((s) => s.id === radioStation)?.name ??
                        '94.8 DRILL FM'}
                    </div>
                  </div>
                  <div className="flex items-end gap-1 h-7">
                    {[0.4, 0.85, 0.65, 1.0, 0.55].map((mult, idx) => {
                      const active = radioStation !== 'off';
                      const h = active
                        ? Math.max(5, Math.round(8 + (0.35 + radioBeatLevel * 0.65) * 18 * mult))
                        : 4;
                      return (
                        <span
                          key={idx}
                          className="w-1.5 rounded-t bg-sky-400 transition-all duration-100"
                          style={{ height: `${h}px`, opacity: active ? 0.95 : 0.3 }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {PHONE_RADIO_STATIONS.map((st) => {
                const selected = radioStation === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectRadioStation?.(st.id)}
                    data-testid={`radio-station-${st.id}`}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                      selected
                        ? 'border-sky-400 bg-sky-950/60 shadow-[0_0_14px_rgba(56,189,248,0.22)]'
                        : 'border-zinc-800 bg-[#141920] hover:border-zinc-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: st.accent }}
                        />
                        <span className="text-xs font-black uppercase tracking-wider text-white">
                          {st.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-zinc-400">{st.vibe}</div>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                        selected ? 'bg-sky-500 text-black' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {selected ? 'LIVE' : 'TUNE'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* ===================== 7. CHARACTER BIOS ===================== */}
          {app === 'bios' && (
            <div className="space-y-3" data-testid="phone-bios-panel">
              <div className="grid grid-cols-3 gap-1.5">
                {CHARACTER_BIO_ORDER.map((cid) => {
                  const prof = CHARACTER_PROFILES[cid];
                  const active = selectedBioId === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => setSelectedBioId(cid)}
                      className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-left ${
                        active
                          ? 'border-amber-500 bg-amber-950/40'
                          : 'border-zinc-800 bg-[#141920] hover:border-zinc-600'
                      }`}
                    >
                      <CharacterPortrait characterId={cid} size={28} />
                      <span className="truncate text-[10px] font-black uppercase text-white">
                        {prof.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {(() => {
                const prof = CHARACTER_PROFILES[selectedBioId];
                return (
                  <div className="rounded-lg border border-zinc-700 bg-[#141920] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <CharacterPortrait characterId={selectedBioId} size={62} />
                      <div>
                        <div className="text-sm font-black uppercase text-white">{prof.name}</div>
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
                          {prof.role}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <span className="rounded bg-[#1b5e3a]/80 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-200">
                            {prof.turf}
                          </span>
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-black uppercase text-zinc-200">
                            {prof.status}
                          </span>
                        </div>
                      </div>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-zinc-200">{prof.bio}</p>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ===================== 8. CAREER & STORY REPLAY ===================== */}
          {app === 'career' && (
            <div className="space-y-3" data-testid="phone-career-panel">
              <div className="rounded-lg border border-indigo-500/45 bg-[#121625] p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-indigo-300">
                      STREET RANK
                    </div>
                    <div className="text-sm font-black uppercase text-white">{streetRank.rank}</div>
                  </div>
                  <div className="text-right font-mono text-xs font-black text-amber-300">
                    {streetRank.score.toLocaleString()} PTS
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded bg-black/40 p-1.5">
                    <div className="font-mono text-xs font-black text-white">
                      {normalizedStats.rivalsDefeated}
                    </div>
                    <div className="text-[9px] text-zinc-400">OPPS DROPPED</div>
                  </div>
                  <div className="rounded bg-black/40 p-1.5">
                    <div className="font-mono text-xs font-black text-white">
                      {normalizedStats.chasesEscaped}
                    </div>
                    <div className="text-[9px] text-zinc-400">FEDS LOST</div>
                  </div>
                  <div className="rounded bg-black/40 p-1.5">
                    <div className="font-mono text-xs font-black text-white">
                      {normalizedStats.carsBoosted}
                    </div>
                    <div className="text-[9px] text-zinc-400">WHIPS NICKED</div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  STORY CHAPTERS (1–10)
                </div>
                {STORY_MISSIONS.map((m, idx) => {
                  const unlocked = storyCompleted || idx <= currentStoryMissionIndex;
                  const completed = storyCompleted || idx < currentStoryMissionIndex;
                  return (
                    <div
                      key={m.index}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#141920] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-black uppercase text-white">
                          CH.{m.chapter} · {m.title}
                        </div>
                        <div className="text-[9.5px] text-zinc-400">
                          {completed ? 'COMPLETED' : unlocked ? 'AVAILABLE' : 'LOCKED'}
                        </div>
                      </div>
                      {unlocked && (
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onReplayStoryMission?.(idx);
                            if (ok) onClose();
                            else
                              setFeedback({
                                text: 'Finish active mission first before replaying.',
                                kind: 'err',
                              });
                          }}
                          className="shrink-0 rounded bg-indigo-600 px-2 py-1 text-[9.5px] font-black uppercase text-white hover:bg-indigo-500"
                        >
                          {completed ? 'REPLAY' : 'START'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== 9. SAT-NAV QUICK PINS ===================== */}
          {app === 'satnav' && (
            <div className="space-y-2" data-testid="phone-satnav-panel">
              <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/30 p-2.5 text-[10.5px] text-cyan-100">
                Tap any South London landmark to drop a live glowing Sat-Nav route onto the roads.
              </div>
              {MINICAB_DESTINATIONS.map((dest) => (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => onPinQuickSatNav?.(dest.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-[#141920] px-3 py-2.5 text-left hover:border-cyan-400/70 active:scale-[0.99]"
                >
                  <div>
                    <div className="text-xs font-black uppercase text-white">{dest.label}</div>
                    <div className="text-[10px] text-zinc-400">
                      {dest.district} · {dest.subtitle}
                    </div>
                  </div>
                  <span className="rounded bg-cyan-600 px-2 py-1 text-[10px] font-black uppercase text-black">
                    PIN GPS
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Home Gesture Bar */}
        <div className="flex items-center justify-center border-t border-zinc-800/80 bg-[#090b0f] py-2">
          <button
            type="button"
            onClick={() => {
              if (app === 'home') onClose();
              else {
                setSelectedThreadKey(null);
                setApp('home');
              }
            }}
            aria-label="Phone Home Bar"
            className="h-1.5 w-28 rounded-full bg-zinc-500/75 hover:bg-amber-400 transition"
          />
        </div>
      </div>
    </div>
  );
};
