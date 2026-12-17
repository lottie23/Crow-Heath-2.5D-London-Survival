/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { BladeShopModal } from './components/BladeShopModal';
import { CustodyModal } from './components/CustodyModal';
import {
  CutsceneOverlay,
  MissionFailedModal,
  StoryVictoryModal,
} from './components/CutsceneOverlay';
import { GameHUD } from './components/GameHUD';
import { GameOverModal, PauseModal } from './components/GameModals';
import { GrowHouseModal } from './components/GrowHouseModal';
import { PhoneModal } from './components/PhoneModal';
import { PryTillModal } from './components/PryTillModal';
import { SafeHouseModal } from './components/SafeHouseModal';
import { TakeawayModal } from './components/TakeawayModal';
import { TitleScreen } from './components/TitleScreen';
import { UndergroundArmourerModal } from './components/UndergroundArmourerModal';
import { WorldMapModal, WorldMapSnapshotData } from './components/WorldMapModal';
import { bindGlobalAudioUnlockListeners } from './game/audioContextManager';
import { GameEngine } from './game/engine';
import { CropTierUpgradeKind } from './game/growAndPry';
import { unlockSpeechEngine } from './game/londonLife';
import { VehicleModAction } from './game/physics';
import { MinicabDestinationId } from './game/releasePolish';
import {
  DEFAULT_GROW_HOUSE_STATE,
  DEFAULT_TURF_FRONTS,
  DEFAULT_VEHICLE_ID,
  DevonHeadwear,
  FirearmId,
  FoodItemId,
  FoodShop,
  GpsWaypoint,
  GrowBuyerOffer,
  HudSnapshot,
  InputState,
  MacheteId,
  MUM_FUND_GOAL,
  RadioStationId,
  SideMissionId,
  STARTING_BANKED_CASH,
  TurfFrontId,
  VehicleId,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'driving',
  bankedCash: STARTING_BANKED_CASH,
  totalBankedLifetime: STARTING_BANKED_CASH,
  mumFundGoal: MUM_FUND_GOAL,
  hotCash: 0,
  hp: 100,
  maxHp: 100,
  armor: 0,
  maxArmor: 100,
  equippedMachete: null,
  stashedMachetes: [],
  growHouse: { ...DEFAULT_GROW_HOUSE_STATE },
  pryTillTarget: null,
  arrestOverlay: null,
  carHp: 100,
  carMaxHp: 100,
  carWrecked: false,
  canEnterCar: false,
  hijackTargetName: null,
  robbingShopName: null,
  robbingProgress: 0,
  currentVehicleName: 'Street Corsa Hatch',
  deliveredCarBeacon: false,
  canAffordNewCar: false,
  stunned: false,
  stunRemaining: 0,
  wantedStars: 0,
  heatProgress: 0,
  bustedProgress: 0,
  speedMph: 0,
  zoneName: 'CROW HEATH HIGH STREET',
  underArch: false,
  inSprayBay: false,
  activeVehicleId: DEFAULT_VEHICLE_ID,
  unlockedVehicles: [DEFAULT_VEHICLE_ID],
  muted: false,
  policeCount: 0,
  officerCount: 0,
  helicopterActive: false,
  clockText: '15:30',
  weatherLabel: 'OVERCAST',
  timePhase: 'DAY',
  carProtectedAtHome: false,
  gpsWaypoint: null,
  gpsDistanceMeters: 0,
  toastText: null,
  toastTone: 'info',
  runStats: {
    bankedThisRun: 0,
    hotCashLost: 0,
    peakWanted: 0,
    cashCollected: 0,
    enemiesKo: 0,
    timeSurvived: 0,
    reason: null,
  },
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [bladeShopOpen, setBladeShopOpen] = useState(false);
  const [armourerOpen, setArmourerOpen] = useState(false);
  const [safeHouseOpen, setSafeHouseOpen] = useState(false);
  const [growHouseOpen, setGrowHouseOpen] = useState(false);
  const [activeFoodShop, setActiveFoodShop] = useState<FoodShop | null>(null);
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [worldMapData, setWorldMapData] = useState<WorldMapSnapshotData | null>(null);

  const hudRef = useRef(hud);
  hudRef.current = hud;
  const phoneOpenRef = useRef(phoneOpen);
  phoneOpenRef.current = phoneOpen;
  const bladeShopOpenRef = useRef(bladeShopOpen);
  bladeShopOpenRef.current = bladeShopOpen;
  const armourerOpenRef = useRef(armourerOpen);
  armourerOpenRef.current = armourerOpen;
  const safeHouseOpenRef = useRef(safeHouseOpen);
  safeHouseOpenRef.current = safeHouseOpen;
  const growHouseOpenRef = useRef(growHouseOpen);
  growHouseOpenRef.current = growHouseOpen;
  const activeFoodShopRef = useRef(activeFoodShop);
  activeFoodShopRef.current = activeFoodShop;
  const worldMapOpenRef = useRef(worldMapOpen);
  worldMapOpenRef.current = worldMapOpen;

  const anyModalOpen =
    phoneOpen ||
    bladeShopOpen ||
    armourerOpen ||
    safeHouseOpen ||
    growHouseOpen ||
    activeFoodShop !== null ||
    worldMapOpen;

  useEffect(() => {
    bindGlobalAudioUnlockListeners();
    const onFirstTap = () => {
      unlockSpeechEngine();
    };
    window.addEventListener('pointerdown', onFirstTap, { once: true, passive: true });
    window.addEventListener('touchstart', onFirstTap, { once: true, passive: true });
    window.addEventListener('keydown', onFirstTap, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstTap);
      window.removeEventListener('touchstart', onFirstTap);
      window.removeEventListener('keydown', onFirstTap);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(
      canvas,
      (snapshot) => {
        setHud(snapshot);
      },
      () => {
        if (hudRef.current.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        }
        setBladeShopOpen(false);
        setSafeHouseOpen(false);
        setGrowHouseOpen(false);
        setActiveFoodShop(null);
        setWorldMapOpen(false);
        setPhoneOpen(true);
      },
      () => {
        if (hudRef.current.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        }
        setPhoneOpen(false);
        setSafeHouseOpen(false);
        setGrowHouseOpen(false);
        setActiveFoodShop(null);
        setWorldMapOpen(false);
        setBladeShopOpen(true);
      },
      () => {
        if (hudRef.current.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        }
        setPhoneOpen(false);
        setBladeShopOpen(false);
        setGrowHouseOpen(false);
        setActiveFoodShop(null);
        setWorldMapOpen(false);
        setSafeHouseOpen(true);
      },
      () => {
        if (hudRef.current.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        }
        setPhoneOpen(false);
        setBladeShopOpen(false);
        setSafeHouseOpen(false);
        setActiveFoodShop(null);
        setWorldMapOpen(false);
        setGrowHouseOpen(true);
      },
      (shop) => {
        if (hudRef.current.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        }
        setPhoneOpen(false);
        setBladeShopOpen(false);
        setArmourerOpen(false);
        setSafeHouseOpen(false);
        setGrowHouseOpen(false);
        setWorldMapOpen(false);
        setActiveFoodShop(shop);
      },
      () => {
        if (hudRef.current.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        }
        setPhoneOpen(false);
        setBladeShopOpen(false);
        setSafeHouseOpen(false);
        setGrowHouseOpen(false);
        setActiveFoodShop(null);
        setWorldMapOpen(false);
        setArmourerOpen(true);
      }
    );
    engineRef.current = engine;
    engine.startLoop();

    const params = new URLSearchParams(window.location.search);
    const timeParam = params.get('time');
    const weatherParam = params.get('weather');
    if (timeParam || weatherParam) {
      engine.setAtmosphereOverride(timeParam, weatherParam);
    }
    if (params.get('autostart') === '1') {
      engine.startGame(false);
      const zoneParam = params.get('zone');
      if (zoneParam) {
        engine.movePlayerToZonePreset(zoneParam);
      }
      if (timeParam || weatherParam) {
        engine.setAtmosphereOverride(timeParam, weatherParam);
      }
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.phase === 'playing' && !anyModalOpen && !hud.arrestOverlay && !hud.activeInterior) {
      engineRef.current?.setMinimapCanvas(minimapRef.current);
    } else {
      engineRef.current?.setMinimapCanvas(null);
    }
  }, [hud.phase, anyModalOpen, hud.arrestOverlay, hud.activeInterior]);

  useEffect(() => {
    document.body.dataset.state = hud.phase;
    document.body.dataset.mode = hud.mode;
  }, [hud.phase, hud.mode]);

  const handleStart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setPhoneOpen(false);
    setBladeShopOpen(false);
    setSafeHouseOpen(false);
    setGrowHouseOpen(false);
    setActiveFoodShop(null);
    setWorldMapOpen(false);
    document.body.dataset.state = 'playing';
    engineRef.current?.startStoryGame(true);
    canvasRef.current?.focus();
  }, []);

  const handleNewGame = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setPhoneOpen(false);
    setBladeShopOpen(false);
    setSafeHouseOpen(false);
    setGrowHouseOpen(false);
    setActiveFoodShop(null);
    setWorldMapOpen(false);
    document.body.dataset.state = 'playing';
    engineRef.current?.startNewGame();
    canvasRef.current?.focus();
  }, []);

  const closeAllOverlaysAndResume = useCallback(() => {
    setPhoneOpen(false);
    setBladeShopOpen(false);
    setArmourerOpen(false);
    setSafeHouseOpen(false);
    setGrowHouseOpen(false);
    setActiveFoodShop(null);
    setWorldMapOpen(false);
    if (hudRef.current.phase === 'paused') {
      engineRef.current?.setPhase('playing');
      canvasRef.current?.focus();
    }
  }, []);

  const handlePauseToggle = useCallback(() => {
    const cur = hudRef.current.phase;
    if (
      phoneOpenRef.current ||
      bladeShopOpenRef.current ||
      armourerOpenRef.current ||
      safeHouseOpenRef.current ||
      growHouseOpenRef.current ||
      activeFoodShopRef.current !== null ||
      worldMapOpenRef.current
    ) {
      closeAllOverlaysAndResume();
      return;
    }
    if (cur === 'playing') {
      engineRef.current?.setPhase('paused');
    } else if (cur === 'paused') {
      engineRef.current?.setPhase('playing');
      canvasRef.current?.focus();
    }
  }, [closeAllOverlaysAndResume]);

  const handleOpenPhone = useCallback(() => {
    if (hudRef.current.arrestOverlay || hudRef.current.pryTillTarget) return;
    if (hudRef.current.phase === 'playing') {
      engineRef.current?.setPhase('paused');
    }
    setBladeShopOpen(false);
    setSafeHouseOpen(false);
    setGrowHouseOpen(false);
    setActiveFoodShop(null);
    setWorldMapOpen(false);
    setPhoneOpen(true);
  }, []);

  const handleOpenWorldMap = useCallback(() => {
    if (hudRef.current.arrestOverlay || hudRef.current.pryTillTarget) return;
    if (!engineRef.current) return;
    if (hudRef.current.phase === 'playing') {
      engineRef.current.setPhase('paused');
    }
    setPhoneOpen(false);
    setBladeShopOpen(false);
    setSafeHouseOpen(false);
    setGrowHouseOpen(false);
    setActiveFoodShop(null);
    setWorldMapData(engineRef.current.getWorldMapSnapshot());
    setWorldMapOpen(true);
  }, []);

  const handleSetGps = useCallback((waypoint: GpsWaypoint) => {
    engineRef.current?.setGpsWaypoint(waypoint);
  }, []);

  const handleClearGps = useCallback(() => {
    engineRef.current?.clearGpsWaypoint();
  }, []);

  const handleTouchControl = useCallback(
    (control: keyof InputState, pressed: boolean) => {
      engineRef.current?.setTouchControl(control, pressed);
    },
    []
  );

  const handleJoystickMove = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystickVector(x, y);
  }, []);

  const handleToggleExitEnterCar = useCallback(() => {
    engineRef.current?.toggleExitEnterCar();
    canvasRef.current?.focus();
  }, []);

  const handleContextAction = useCallback(() => {
    engineRef.current?.triggerContextAction();
    canvasRef.current?.focus();
  }, []);

  const handlePunch = useCallback(() => {
    engineRef.current?.triggerMelee('punch');
  }, []);

  const handleKick = useCallback(() => {
    engineRef.current?.triggerMelee('kick');
  }, []);

  const handleCycleRadio = useCallback(() => {
    engineRef.current?.cycleRadioStation();
    canvasRef.current?.focus();
  }, []);

  const handleThrowProjectile = useCallback(() => {
    engineRef.current?.throwStreetProjectile();
    canvasRef.current?.focus();
  }, []);

  const handleSelectOrBuy = useCallback((id: VehicleId) => {
    return engineRef.current?.selectOrBuyVehicle(id) ?? { ok: false };
  }, []);

  const handleStartSideMission = useCallback((id: SideMissionId) => {
    return engineRef.current?.startSideMission(id) ?? false;
  }, []);

  const handleAbandonSideMission = useCallback(() => {
    engineRef.current?.abandonSideMission();
  }, []);

  const handleBuyOrUpgradeTurfFront = useCallback((frontId: TurfFrontId) => {
    return engineRef.current?.buyOrUpgradeTurfFront(frontId) ?? { ok: false };
  }, []);

  const handleBuyVehicleMod = useCallback(
    (
      vehicleId: VehicleId,
      modType: VehicleModAction,
      respray?: { bodyColor: string; roofColor: string }
    ) => {
      return engineRef.current?.buyVehicleMod(vehicleId, modType, respray) ?? { ok: false };
    },
    []
  );

  const handleReplayStoryMission = useCallback((missionIndex: number) => {
    return engineRef.current?.replayStoryMission(missionIndex) ?? false;
  }, []);

  const handleBuyOrEquipMachete = useCallback((id: MacheteId) => {
    return engineRef.current?.buyMachete(id) ?? { ok: false };
  }, []);

  const handleBuyFirearmAmmo = useCallback((id: FirearmId) => {
    return engineRef.current?.buyFirearmAmmo(id) ?? { ok: false };
  }, []);

  const handleBuyCrowbar = useCallback(() => {
    return engineRef.current?.buyCrowbar() ?? { ok: false };
  }, []);

  const handleStashMachete = useCallback(() => {
    return engineRef.current?.stashCurrentMachete() ?? { ok: false };
  }, []);

  const handleEquipStashedMachete = useCallback((id: MacheteId) => {
    return engineRef.current?.equipStoredMachete(id) ?? { ok: false };
  }, []);

  const handleSafeHouseRest = useCallback(() => {
    return engineRef.current?.safeHouseRestAndHeal() ?? { ok: false, starsCleared: 0 };
  }, []);

  const handleBuyKevlarVest = useCallback(() => {
    return engineRef.current?.buyKevlarVest() ?? { ok: false };
  }, []);

  const handleLaunderHotCash = useCallback(() => {
    return (
      engineRef.current?.launderHotCashAtSafeHouse() ?? {
        ok: false,
        deposited: 0,
        fee: 0,
      }
    );
  }, []);

  const handleUpgradeLaundering = useCallback(() => {
    return engineRef.current?.buyLaunderingUpgrade() ?? { ok: false };
  }, []);

  const handleSetDevonHeadwear = useCallback((hw: DevonHeadwear) => {
    engineRef.current?.setDevonHeadwear(hw);
  }, []);

  const handleResetSave = useCallback(() => {
    engineRef.current?.resetSaveData();
  }, []);

  const handleUnlockGrowHouse = useCallback(() => {
    return engineRef.current?.unlockGrowHouseDoor() ?? { ok: false };
  }, []);

  const handleStartCropBatch = useCallback(() => {
    return engineRef.current?.startCropHouseBatch() ?? { ok: false };
  }, []);

  const handleTendCropBatch = useCallback(() => {
    return engineRef.current?.tendCropHouseBatch() ?? { ok: false };
  }, []);

  const handleHarvestCropBatch = useCallback(() => {
    return (
      engineRef.current?.harvestCropHouseBatch() ?? {
        ok: false,
        hotCash: 0,
        wasWatered: false,
      }
    );
  }, []);

  const handleUpgradeCropTier = useCallback((kind: CropTierUpgradeKind) => {
    return engineRef.current?.upgradeCropHouseTier(kind) ?? { ok: false };
  }, []);

  const handleTickCropWhileOpen = useCallback((dt: number) => {
    engineRef.current?.tickCropHouseWhileOpen(dt);
  }, []);

  const handleSellGrowPacks = useCallback((offer: GrowBuyerOffer) => {
    return (
      engineRef.current?.sellGrowHousePacks(offer) ?? {
        ok: false,
        packsSold: 0,
        earnings: 0,
      }
    );
  }, []);

  const handlePryLatchHit = useCallback((gold: boolean) => {
    engineRef.current?.handlePryTillHit(gold);
  }, []);

  const handlePryBladeSlip = useCallback(() => {
    engineRef.current?.handlePryTillSlip();
  }, []);

  const handlePryComplete = useCallback((bonusCash: number) => {
    engineRef.current?.completePryTillRobbery(bonusCash);
    canvasRef.current?.focus();
  }, []);

  const handlePryBailOut = useCallback(() => {
    engineRef.current?.bailOutPryTill();
    canvasRef.current?.focus();
  }, []);

  const handleBuyTakeawayFood = useCallback((id: FoodItemId) => {
    return engineRef.current?.buyTakeawayFood(id) ?? { ok: false };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const curPhase = hudRef.current.phase;
      const modalUp =
        phoneOpenRef.current ||
        bladeShopOpenRef.current ||
        safeHouseOpenRef.current ||
        growHouseOpenRef.current ||
        activeFoodShopRef.current !== null ||
        worldMapOpenRef.current;

      if (
        hudRef.current.pryTillTarget !== null ||
        hudRef.current.story?.activeCutscene ||
        hudRef.current.story?.missionFailed ||
        hudRef.current.story?.storyVictory
      ) {
        return;
      }

      if (curPhase === 'title' && !modalUp) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
          return;
        }
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (modalUp) {
          e.preventDefault();
          closeAllOverlaysAndResume();
          return;
        }
        if (curPhase === 'playing' || curPhase === 'paused') {
          e.preventDefault();
          handlePauseToggle();
          return;
        }
      }

      if (e.code === 'KeyM') {
        if (worldMapOpenRef.current) {
          e.preventDefault();
          closeAllOverlaysAndResume();
          return;
        }
        if (!modalUp && curPhase === 'playing') {
          e.preventDefault();
          handleOpenWorldMap();
        }
        return;
      }

      if (e.code === 'KeyN') {
        engineRef.current?.toggleMute();
        return;
      }

      if (e.code === 'KeyG' || e.code === 'Tab') {
        if (phoneOpenRef.current) {
          e.preventDefault();
          closeAllOverlaysAndResume();
          return;
        }
        if (!modalUp && (curPhase === 'title' || curPhase === 'playing')) {
          e.preventDefault();
          handleOpenPhone();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStart, handlePauseToggle, handleOpenPhone, handleOpenWorldMap, closeAllOverlaysAndResume]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0c0e12]">
      {/* Isolated Full-Viewport 2.5D HTML5 Canvas */}
      <div className="fixed inset-0 z-0">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          className="block w-full h-full outline-none touch-none"
        />
      </div>

      {/* Title Screen */}
      {hud.phase === 'title' && !anyModalOpen && (
        <TitleScreen
          bankedCash={hud.bankedCash}
          activeVehicleId={hud.activeVehicleId}
          canAffordNewCar={hud.canAffordNewCar}
          storyProgress={
            hud.story
              ? {
                  currentMissionIndex: hud.story.currentMissionIndex,
                  introSeen: hud.story.introSeen,
                  storyCompleted: hud.story.storyCompleted,
                }
              : undefined
          }
          onStart={handleStart}
          onNewGame={handleNewGame}
          onOpenPhone={handleOpenPhone}
          onResetSave={handleResetSave}
        />
      )}

      {/* Active Gameplay HUD & Dynamic Multi-Touch Controls (hidden during letterbox cutscenes) */}
      {hud.phase === 'playing' &&
        !anyModalOpen &&
        !hud.story?.activeCutscene &&
        !hud.story?.missionFailed &&
        !hud.story?.storyVictory && (
          <GameHUD
            hud={hud}
            minimapRef={minimapRef}
            onTouchControl={handleTouchControl}
            onJoystickMove={handleJoystickMove}
            onToggleExitEnterCar={handleToggleExitEnterCar}
            onPunch={handlePunch}
            onKick={handleKick}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onPause={() => engineRef.current?.setPhase('paused')}
            onOpenPhone={handleOpenPhone}
            onOpenMap={handleOpenWorldMap}
            onClearGps={handleClearGps}
            onContextAction={handleContextAction}
            onCycleRadio={handleCycleRadio}
            onThrowProjectile={handleThrowProjectile}
            onExitInterior={() => engineRef.current?.exitActiveInterior()}
            onInteriorRob={() => engineRef.current?.triggerInteriorAction('rob_till')}
            onKickDrezDoor={() => engineRef.current?.kickOpenDrezDoor()}
            onStopSearchRespond={(choice) => engineRef.current?.respondToStopSearch(choice)}
          />
        )}

      {/* Outdoor Cyan Doorway ENTER Prompt (Clear of Mobile Joystick & Combat Controls) */}
      {hud.phase === 'playing' &&
        !anyModalOpen &&
        !hud.activeInterior &&
        !hud.story?.activeCutscene &&
        !hud.story?.drezDoorPrompt?.active &&
        !hud.arrestOverlay &&
        hud.nearbyInteriorDoor && (
          <div className="fixed bottom-[174px] sm:bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-[calc(100vw-24px)]">
            <button
              type="button"
              data-testid="enter-interior-btn"
              onClick={() => engineRef.current?.enterNearbyInterior()}
              className="flex items-center gap-3 px-4 sm:px-5 py-2.5 rounded-xl bg-[#070d17]/94 backdrop-blur-md border-2 border-cyan-400 text-cyan-50 shadow-[0_8px_28px_rgba(34,211,238,0.35)] hover:bg-cyan-950/90 active:scale-95 transition cursor-pointer"
            >
              <span className="px-2 py-0.5 rounded bg-cyan-400 text-slate-950 font-mono-hud text-xs font-black shrink-0">
                E
              </span>
              <div className="text-left min-w-0">
                <div className="font-display text-sm font-extrabold tracking-wider text-cyan-200 uppercase truncate">
                  {hud.nearbyInteriorDoor.label}
                </div>
                <div className="font-mono-hud text-[10px] text-slate-300 truncate">
                  {hud.nearbyInteriorDoor.shutteredSec && hud.nearbyInteriorDoor.shutteredSec > 0
                    ? `Recently robbed (${hud.nearbyInteriorDoor.shutteredSec}s cooldown) · Enter anyway`
                    : hud.nearbyInteriorDoor.sublabel}
                </div>
              </div>
            </button>
          </div>
        )}

      {/* Active 2.5D Playable Interior Styled HUD (Cleanly separated from Joystick & Sprint Controls) */}
      {hud.phase === 'playing' &&
        !anyModalOpen &&
        hud.activeInterior &&
        hud.interiorHud && (
          <div data-testid="interior-hud" className="contents">
            {/* Top Room Header + Supermarket 999 Alarm Countdown (Compact translucent estate glass near top edge) */}
            <div className="fixed top-[128px] md:top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1.5 w-[calc(100vw-24px)] max-w-[440px]">
              <div
                className={`estate-glass-popup flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg border ${
                  hud.activeInterior === 'drez_hideout'
                    ? 'border-red-500/80'
                    : hud.activeInterior === 'police_station'
                    ? 'border-[#1b7a43]'
                    : hud.activeInterior === 'hospital'
                    ? 'border-[#005eb8]'
                    : hud.activeInterior === 'jd_store'
                    ? 'border-sky-400/75'
                    : hud.activeInterior === 'chicken_shop'
                    ? 'border-red-400/65'
                    : hud.activeInterior === 'supermarket'
                    ? 'border-[#d97706]'
                    : 'border-[#1b5e3a]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    hud.activeInterior === 'drez_hideout'
                      ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.95)]'
                      : hud.activeInterior === 'police_station'
                      ? 'bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.9)]'
                      : hud.activeInterior === 'hospital'
                      ? 'bg-[#38bdf8] shadow-[0_0_8px_rgba(56,189,248,0.9)]'
                      : hud.activeInterior === 'jd_store'
                      ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]'
                      : hud.activeInterior === 'chicken_shop'
                      ? 'bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.9)]'
                      : hud.activeInterior === 'supermarket'
                      ? 'bg-[#d97706] shadow-[0_0_8px_rgba(217,119,6,0.9)]'
                      : 'bg-[#1b5e3a] shadow-[0_0_8px_rgba(27,94,58,0.9)]'
                  }`}
                />
                <span className="font-display text-sm sm:text-base font-extrabold tracking-wider text-white uppercase whitespace-nowrap">
                  {hud.interiorHud.title}
                </span>
                <span className="text-slate-500 hidden sm:inline">·</span>
                <span className="font-mono-hud text-[10px] text-slate-200 truncate hidden sm:inline">
                  {hud.interiorHud.subtitle}
                </span>
              </div>

              {/* Dedicated Top-of-Screen Boss Health Bar for Mission 10 Indoor Sword Fight */}
              {hud.activeInterior === 'drez_hideout' && hud.interiorHud.drezBoss && (
                <div
                  data-testid="drez-boss-hud"
                  className={`w-full rounded-xl px-3.5 py-2 backdrop-blur-md border-2 shadow-[0_8px_28px_rgba(0,0,0,0.78)] ${
                    hud.interiorHud.drezBoss.defeated
                      ? 'bg-[#091c14]/92 border-emerald-400/80'
                      : hud.interiorHud.drezBoss.phase === 2
                      ? 'bg-[#25070b]/94 border-red-400 shadow-[0_0_24px_rgba(239,68,68,0.5)]'
                      : 'bg-[#140a0e]/92 border-amber-400/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider text-amber-300 uppercase truncate">
                      {hud.interiorHud.drezBoss.name}
                    </span>
                    <span
                      className={`font-mono-hud text-[10px] font-black tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                        hud.interiorHud.drezBoss.defeated
                          ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/50'
                          : hud.interiorHud.drezBoss.phase === 2
                          ? 'bg-red-500/30 text-red-200 border border-red-400/70 animate-pulse'
                          : 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
                      }`}
                    >
                      {hud.interiorHud.drezBoss.defeated
                        ? 'DEFEATED'
                        : hud.interiorHud.drezBoss.phase === 2
                        ? 'PHASE 2 · RAGE'
                        : 'PHASE 1 · GUARD'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-950 border border-red-500/60 overflow-hidden rounded-sm">
                    <div
                      className={`h-full transition-all duration-100 ${
                        hud.interiorHud.drezBoss.defeated
                          ? 'bg-emerald-400'
                          : hud.interiorHud.drezBoss.phase === 2
                          ? 'bg-gradient-to-r from-red-600 via-orange-500 to-amber-400'
                          : 'bg-gradient-to-r from-red-700 to-red-400'
                      }`}
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, Math.round(hud.interiorHud.drezBoss.hpPct * 100))
                        )}%`,
                      }}
                    />
                  </div>
                  {hud.interiorHud.drezBoss.bannerText && (
                    <div className="mt-1.5 font-mono-hud text-[10.5px] sm:text-xs font-bold text-amber-100 text-center">
                      {hud.interiorHud.drezBoss.bannerText}
                    </div>
                  )}
                </div>
              )}

              {hud.interiorHud.alarmActive && (
                <div
                  data-testid="interior-alarm-banner"
                  className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-[#2a090d]/95 backdrop-blur-md border-2 border-red-400 text-red-100 shadow-[0_0_24px_rgba(239,68,68,0.65)] animate-pulse"
                >
                  <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider uppercase">
                    {hud.interiorHud.policeCalled
                      ? '999 DISPATCHED — MET POLICE EN ROUTE!'
                      : `SHOP ALARM · 999 IN ${hud.interiorHud.policeCallTimer?.toFixed(1) ?? '0.0'}s`}
                  </span>
                  {hud.interiorHud.lootCollected > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-mono-hud text-[11px] font-black shrink-0">
                      £{hud.interiorHud.lootCollected}
                    </span>
                  )}
                </div>
              )}

              {hud.interiorHud.statusNote && !hud.interiorHud.alarmActive && (
                <div className="estate-glass-popup px-3 py-1 rounded-md font-mono-hud text-[10px] sm:text-[11px] text-slate-100 text-center">
                  {hud.interiorHud.statusNote}
                </div>
              )}
            </div>

            {/* Contextual Action Panel: Centered between controls on desktop, lifted cleanly ABOVE Joystick on mobile */}
            {hud.interiorHud.actions.length > 0 && (
              <div
                data-testid="interior-action-tray"
                className="fixed bottom-[172px] sm:bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[calc(100vw-24px)] max-w-[430px] sm:w-auto sm:max-w-[calc(100vw-370px)]"
              >
                <div className="bg-[#070b12]/92 backdrop-blur-md border border-slate-700/85 rounded-2xl p-2 sm:p-2.5 shadow-[0_14px_42px_rgba(0,0,0,0.82)] flex flex-col gap-2">
                  {hud.interiorHud.zoneTitle && (
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="font-mono-hud text-[10px] font-extrabold tracking-widest text-cyan-300 uppercase">
                        {hud.interiorHud.zoneTitle}
                      </span>
                      <span className="font-mono-hud text-[9px] text-slate-400 hidden sm:inline">
                        TAP OR PRESS KEY
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:flex sm:flex-wrap justify-center gap-1.5 sm:gap-2">
                    {hud.interiorHud.actions.map((act) => {
                      const toneClass =
                        act.accent === 'red'
                          ? 'border-red-500/80 bg-[#220b10]/90 hover:bg-[#321017] text-red-50'
                          : act.accent === 'emerald'
                          ? 'border-emerald-500/80 bg-[#092018]/90 hover:bg-[#0f3024] text-emerald-50'
                          : act.accent === 'amber'
                          ? 'border-amber-400/80 bg-[#231909]/90 hover:bg-[#33240d] text-amber-50'
                          : act.accent === 'violet'
                          ? 'border-purple-400/80 bg-[#1c1028]/90 hover:bg-[#2a173b] text-purple-50'
                          : 'border-cyan-400/80 bg-[#081a24]/90 hover:bg-[#0e2a39] text-cyan-50';
                      const keyBadgeClass =
                        act.accent === 'red'
                          ? 'bg-red-500/25 text-red-200 border-red-400/40'
                          : act.accent === 'emerald'
                          ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                          : act.accent === 'amber'
                          ? 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                          : act.accent === 'violet'
                          ? 'bg-purple-500/25 text-purple-200 border-purple-400/40'
                          : 'bg-cyan-500/25 text-cyan-200 border-cyan-400/40';
                      return (
                        <button
                          key={act.id}
                          type="button"
                          data-testid={`interior-action-${act.id}`}
                          disabled={act.disabled}
                          onClick={() => engineRef.current?.triggerInteriorAction(act.id)}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer ${
                            act.disabled
                              ? 'opacity-45 cursor-not-allowed border-slate-700 bg-slate-900/80 text-slate-400'
                              : toneClass
                          }`}
                        >
                          <span
                            className={`w-6 h-6 shrink-0 rounded-md border flex items-center justify-center font-mono-hud text-[11px] font-black ${
                              act.disabled ? 'bg-slate-800 text-slate-500 border-slate-700' : keyBadgeClass
                            }`}
                          >
                            {act.hotkey}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="font-display text-sm font-extrabold tracking-wide uppercase leading-tight truncate">
                              {act.label}
                            </div>
                            <div className="font-mono-hud text-[10px] opacity-80 leading-tight truncate">
                              {act.disabled && act.disabledReason ? act.disabledReason : act.sublabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

      {/* Interactive Letterbox Story Cutscene Overlay */}
      {hud.phase === 'playing' && hud.story?.activeCutscene && (
        <CutsceneOverlay
          cutscene={hud.story.activeCutscene}
          onNext={() => engineRef.current?.advanceStoryCutscene()}
          onSkip={() => engineRef.current?.skipStoryCutscene()}
        />
      )}

      {/* Clean Story Mission Failed Modal (Preserves all Free-Roam Cash & Cars!) */}
      {hud.phase === 'playing' && hud.story?.missionFailed && (
        <MissionFailedModal
          failed={hud.story.missionFailed}
          onRetry={() => engineRef.current?.retryStoryMission()}
          onFreeRoam={() => engineRef.current?.dismissStoryMissionFail()}
        />
      )}

      {/* Grand Finale Story Victory Modal */}
      {hud.phase === 'playing' && hud.story?.storyVictory && (
        <StoryVictoryModal
          victory={hud.story.storyVictory}
          onContinueFreeRoam={() => engineRef.current?.dismissStoryVictory()}
        />
      )}

      {/* Gritty 3.5s BUSTED — CROW HEATH CUSTODY CELL Overlay */}
      {hud.arrestOverlay && <CustodyModal arrest={hud.arrestOverlay} />}

      {/* Pause Modal */}
      {hud.phase === 'paused' && !anyModalOpen && !hud.arrestOverlay && (
        <PauseModal
          onResume={() => engineRef.current?.setPhase('playing')}
          onOpenPhone={() => setPhoneOpen(true)}
          onRestart={handleStart}
          onNewGame={handleNewGame}
          onResetSave={handleResetSave}
          onTitle={() => engineRef.current?.setPhase('title')}
        />
      )}

      {/* Game Over (Busted / Knocked Out / Wrecked) Modal */}
      {hud.phase === 'gameover' && !anyModalOpen && (
        <GameOverModal
          hud={hud}
          onRetry={handleStart}
          onOpenPhone={() => setPhoneOpen(true)}
          onTitle={() => engineRef.current?.setPhase('title')}
        />
      )}

      {/* In-Game CROW 5G Smartphone UI (3x3 South London OS: TEXTS, WHIPZ & CAB, HUSTLES, CROP & TURF, BANK, RADIO, BIOS, CAREER, SAT-NAV) */}
      {phoneOpen && (
        <PhoneModal
          bankedCash={hud.bankedCash}
          hotCash={hud.hotCash}
          totalBankedLifetime={hud.totalBankedLifetime}
          mumFundGoal={hud.mumFundGoal}
          clockText={hud.clockText}
          wantedStars={hud.wantedStars}
          inInterior={Boolean(hud.activeInterior)}
          activeVehicleId={hud.activeVehicleId}
          unlockedVehicles={hud.unlockedVehicles}
          controlMode={hud.mode}
          carWrecked={hud.carWrecked}
          canAffordNewCar={hud.canAffordNewCar}
          storySms={hud.story?.smsMessages ?? []}
          unreadStorySms={Boolean(hud.story?.unreadStorySms)}
          drezCoupeUnlocked={Boolean(hud.story?.drezCoupeUnlocked)}
          currentStoryMissionIndex={hud.story?.currentMissionIndex ?? 0}
          storyCompleted={Boolean(hud.story?.storyCompleted)}
          storyMissionActive={Boolean(hud.story?.activeMission)}
          activeSideMission={hud.sideMission ?? null}
          growHouse={hud.growHouse ?? DEFAULT_GROW_HOUSE_STATE}
          turfFronts={hud.turfFronts ?? DEFAULT_TURF_FRONTS}
          turfIncomePerMin={hud.turfIncomePerMin ?? 0}
          turfNextPayoutSec={hud.turfNextPayoutSec ?? 120}
          vehicleMods={hud.vehicleMods ?? {}}
          careerStats={hud.careerStats}
          radioStation={hud.radioStation ?? 'drill_fm'}
          radioBeatLevel={hud.radioBeatLevel ?? 0}
          hasCrowbar={Boolean(hud.hasCrowbar)}
          onMarkStorySmsRead={() => engineRef.current?.markStorySmsRead()}
          onSelectOrBuy={handleSelectOrBuy}
          onStartSideMission={handleStartSideMission}
          onAbandonSideMission={handleAbandonSideMission}
          onBuyOrUpgradeTurfFront={handleBuyOrUpgradeTurfFront}
          onBuyVehicleMod={handleBuyVehicleMod}
          onReplayStoryMission={handleReplayStoryMission}
          onCallMinicab={(destId: MinicabDestinationId) => {
            const res = engineRef.current?.callMinicab(destId) ?? {
              ok: false,
              error: 'Minicab dispatch unavailable.',
            };
            if (res.ok) {
              closeAllOverlaysAndResume();
            }
            return res;
          }}
          onSelectRadioStation={(stationId: RadioStationId) => {
            engineRef.current?.setRadioStation(stationId);
          }}
          onPinQuickSatNav={(destId: MinicabDestinationId) => {
            engineRef.current?.pinQuickSatNav(destId);
            closeAllOverlaysAndResume();
          }}
          onClose={closeAllOverlaysAndResume}
        />
      )}

      {/* Back-Alley Machete Shop (ARCHES BLADES & SURPLUS — Strictly Melee Only) */}
      {bladeShopOpen && (
        <BladeShopModal
          bankedCash={hud.bankedCash}
          equippedMachete={hud.equippedMachete}
          stashedMachetes={hud.stashedMachetes}
          hasCrowbar={Boolean(hud.hasCrowbar)}
          undergroundGunsUnlocked={Boolean(hud.undergroundGunsUnlocked)}
          firearmAmmo={hud.firearmAmmo}
          onBuyOrEquip={handleBuyOrEquipMachete}
          onBuyAmmo={handleBuyFirearmAmmo}
          onBuyCrowbar={handleBuyCrowbar}
          onClose={closeAllOverlaysAndResume}
        />
      )}

      {/* Hidden Ironworks Underground Armourer (Container 09 — Late-Game Firearms Only) */}
      {armourerOpen && (
        <UndergroundArmourerModal
          bankedCash={hud.bankedCash}
          equippedMachete={hud.equippedMachete}
          stashedMachetes={hud.stashedMachetes}
          unlocked={Boolean(hud.undergroundGunsUnlocked)}
          currentMissionIndex={hud.story?.currentMissionIndex ?? 0}
          streetRep={hud.streetRep ?? 0}
          firearmAmmo={hud.firearmAmmo}
          onBuyOrEquip={handleBuyOrEquipMachete}
          onBuyAmmo={handleBuyFirearmAmmo}
          onClose={closeAllOverlaysAndResume}
        />
      )}

      {/* Devon's Safe House (Machete Stash Locker, Rest & Heal, Hot Cash Laundering, Kevlar Puffer Vest) */}
      {safeHouseOpen && (
        <SafeHouseModal
          bankedCash={hud.bankedCash}
          hotCash={hud.hotCash}
          launderingUpgraded={Boolean(hud.launderingUpgraded)}
          hp={hud.hp}
          maxHp={hud.maxHp}
          armor={hud.armor}
          maxArmor={hud.maxArmor}
          wantedStars={hud.wantedStars}
          equippedMachete={hud.equippedMachete}
          stashedMachetes={hud.stashedMachetes}
          devonHeadwear={hud.devonHeadwear ?? 'none'}
          onSetHeadwear={handleSetDevonHeadwear}
          onStashCurrent={handleStashMachete}
          onEquipStashed={handleEquipStashedMachete}
          onRestAndHeal={handleSafeHouseRest}
          onBuyKevlarVest={handleBuyKevlarVest}
          onLaunderHotCash={handleLaunderHotCash}
          onUpgradeLaundering={handleUpgradeLaundering}
          onClose={closeAllOverlaysAndResume}
        />
      )}

      {/* Southgate Crop House (Interactive High-Risk Indoor Grow & Upgrades) */}
      {growHouseOpen && (
        <GrowHouseModal
          open={growHouseOpen}
          bankedCash={hud.bankedCash}
          hotCash={hud.hotCash}
          growHouse={hud.growHouse}
          onClose={closeAllOverlaysAndResume}
          onUnlockDoor={handleUnlockGrowHouse}
          onStartBatch={handleStartCropBatch}
          onTendCrop={handleTendCropBatch}
          onHarvestCrop={handleHarvestCropBatch}
          onUpgradeTier={handleUpgradeCropTier}
          onTickWhileOpen={handleTickCropWhileOpen}
          onSellLegacyPacks={handleSellGrowPacks}
        />
      )}

      {/* Walk-In South London Chicken & Burger Takeaway Counter */}
      {activeFoodShop && (
        <TakeawayModal
          shop={activeFoodShop}
          bankedCash={hud.bankedCash}
          hotCash={hud.hotCash}
          footHp={hud.hp}
          footMaxHp={hud.maxHp}
          onBuyFood={handleBuyTakeawayFood}
          onClose={closeAllOverlaysAndResume}
        />
      )}

      {/* Huge Full-City 24,000m Crow Heath Map & Sat-Nav GPS */}
      {worldMapOpen && worldMapData && (
        <WorldMapModal
          worldData={worldMapData}
          gpsWaypoint={hud.gpsWaypoint}
          onSetGps={handleSetGps}
          onClearGps={handleClearGps}
          onClose={closeAllOverlaysAndResume}
        />
      )}

      {/* "Jimmy the Till" Machete-Prying Shop Robbery Mini-Game (Live Street Visible Behind) */}
      {hud.pryTillTarget && hud.phase === 'playing' && !anyModalOpen && !hud.arrestOverlay && (
        <PryTillModal
          target={hud.pryTillTarget}
          hasCrowbar={Boolean(hud.hasCrowbar)}
          onLatchHit={handlePryLatchHit}
          onBladeSlip={handlePryBladeSlip}
          onComplete={handlePryComplete}
          onBailOut={handlePryBailOut}
        />
      )}

      {/* Vercel Speed Insights */}
      <SpeedInsights />
    </main>
  );
}
