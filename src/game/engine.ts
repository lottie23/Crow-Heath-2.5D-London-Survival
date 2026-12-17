import { SoundEngine } from './audio';
import {
  AtmosphereState,
  computeAtmosphereState,
  WeatherKind,
} from './atmosphere';
import {
  drawBulletTracers,
  drawCashPickups,
  drawDeliveryGpsMarker,
  drawDevonOnFoot,
  drawDroppedMachetes,
  drawFootEnemies,
  drawMiniMapRadar,
  drawParticles,
  drawPedestrians,
  drawPlayerCar,
  drawPoliceHelicopter,
  drawPoliceUnit,
  drawRivalCars,
  drawRoadblocks,
  drawSkidMarks,
  drawTaserDarts,
  drawWorldGpsRoute,
  Particle,
  SkidMark,
} from './entityRenderer';
import { computeRoadGpsRoute, hasArrivedAtGps } from './gps';
import { computeAlleySearchWaypoint, NpcCrimeAndCrashManager } from './npcCrimeSystem';
import {
  findNearbyInteriorDoor,
  InteriorCallbacks,
  InteriorKind,
  InteriorManager,
  InteriorPlayerContext,
  NearbyInteriorDoor,
  OutdoorReturnPos,
} from './interiors';
import {
  drawAtmosphericDuskAndRain,
  drawBollardsAndTrees,
  drawBrickBuilding25D,
  drawGroundAndRoads,
  drawOverheadLocationSigns,
  drawParkedBus25D,
  drawRailwayViaduct,
  drawSodiumStreetLights,
  drawSprayGarageBay,
  drawWeatheredRoadMarkings,
} from './environmentRenderer';
import {
  drawElevatedEstateFeatures,
  drawEstateEntranceSigns,
  drawFoodShopMarkers,
  drawGraffitiMurals,
  drawParkedCivilianCars,
  drawRobbableShopMarkers,
  drawRobbableShops,
  drawStreetProps,
  drawTrafficVehicles,
} from './worldDetailsRenderer';
import { buildLondonMap, getVisibleGridBounds } from './mapData';
import {
  applyDevonFootDamage,
  applyPoliceArrest,
  applySafeHouseRest,
  applySpeedCameraFine,
  applySprayLockUp,
  applyTaserBreakFreeTap,
  applyVehicleModsToSpec,
  AUTO_EJECT_FOOT_HP,
  BLADE_CLASH_COOLDOWN_SEC,
  BLADE_CLASH_GUARD_SEC,
  calculateWantedStars,
  checkMeleeHit,
  computeEnemyIncomingDamage,
  computeGunshotKnockbackImpulse,
  computePedestrianShove,
  computeTotalTurfIncomePerMin,
  createInitialSouthernTrainState,
  ENEMY_POISE_MAX_DEFAULT,
  ENEMY_POISE_REGEN_DELAY_SEC,
  ENEMY_POISE_REGEN_PER_SEC,
  ENEMY_SHOTGUN_PELLETS,
  ENEMY_SHOTGUN_RELOAD_SEC,
  equipStashedMachete,
  evaluateBladeClash,
  evaluateEnemyHitPoise,
  evaluatePlayerBlockOrParry,
  findActiveFoodShop,
  findActiveSprayGarage,
  findNearestCurbsideRoadSpot,
  GATSO_SPEED_THRESHOLD,
  getViaductPierRects,
  getZoneName,
  hasAffordableUnownedCar,
  isInViewportFrustum,
  isInsideArmourerContainer,
  isInsideBladeShop,
  isInsideSafeHouseDoor,
  isInsideSafeHouseDriveway,
  isInsideWhipzShowroom,
  isOnSpeedBump,
  isUndergroundArmsUnlocked,
  isUnderRailwayArch,
  isVehicleTooBigForLockUp,
  launderHotCash,
  MELEE_STATS,
  purchaseFirearmAmmo,
  purchaseKevlarVest,
  purchaseLaunderingUpgrade,
  purchaseMachete,
  purchaseOrSelectVehicle,
  canSeePlayer,
  hasClearLineOfSight,
  MELEE_HITSTOP_SEC,
  MELEE_RECOVERY_SEC,
  purchaseOrUpgradeTurfFront,
  purchaseTakeawayFood,
  purchaseVehicleMod,
  resolveCircleCircle,
  resolveCircleRect,
  resolveWorldCollisions,
  NON_FATAL_CAR_BUMP_MAX_MPH,
  pickNpcHeadwear,
  pickRivalChaseCallout,
  POUNCE_LUNGE_BURST_PX,
  RIVAL_PURSUIT_DURATION_SEC,
  rollEnemyComboStrikes,
  SHOP_ROB_DURATION,
  shouldChaseVehicleBailOut,
  shouldPoliceDualBailOut,
  shouldTriggerPounceLunge,
  SouthernTrainState,
  speedPxToMph,
  startCommittedMeleeSwing,
  stashEquippedMachete,
  stepCarPhysics,
  stepCommittedMeleeSwing,
  stepKnockdownRecovery,
  stepOnFootMovement,
  stepRivalFootPursuit,
  stepShopRobbery,
  stepSouthernTrainSchedule,
  stepVehicleFireState,
  stepWeaponDrawState,
  STOP_SEARCH_COOLDOWN_SEC,
  STOP_SEARCH_DURATION_SEC,
  STOP_SEARCH_TRIGGER_DIST_PX,
  stripAllWeaponsOnMissionDeath,
  TASER_STUN_DURATION,
  triggerKnockdown,
  triggerWeaponDraw,
  VEHICLE_FIRE_THRESHOLD_HP,
  VehicleModAction,
  VIEWPORT_CULL_MARGIN,
} from './physics';
import {
  computeEstateDrillProximityGain,
  computeTrainProximityGain,
} from './audioContextManager';
import {
  AMBULANCE_MASS,
  getPlayerVehicleMass,
  getPoliceVehicleMass,
  getTrafficVehicleMass,
  pickRoadRageLine,
  resolveFootAgainstSolidVehicles,
  resolveUnifiedSolidVehiclePool,
  resolveVehiclePairCollision,
  resolveVehicleWallCollision,
  RIVAL_CAR_MASS,
  senseForwardWalls,
  SolidVehiclePoolEntry,
  stepRestingVehicleFriction,
} from './vehiclePhysics';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { prewarmVehicleSprites, stepDoorOpenValue } from './vehicleRenderer';
import {
  AI_STUCK_WATCHDOG_SECONDS,
  ejectTrafficMopedRider,
  findHijackableTrafficVehicle,
  isSafeInteriorTrafficNode,
  isWithinBorderDespawnZone,
  spawnInitialTraffic,
  stepTrafficSystem,
  TrafficObstacle,
} from './traffic';
import {
  applyDirectionalSmashDamage,
  createEmptySmashDamage,
  evaluateBikeCrashFallOff,
  evaluateWindshieldEjection,
} from './crashDamage';
import {
  addHarvestedPacks,
  createDefaultSaveData,
  CropTierUpgradeKind,
  GrowUpgradeId,
  harvestCropHouse,
  isInsideGrowHouse,
  purchaseGrowUpgrade,
  repelCropHouseThieves,
  sanitizeGrowHouseState,
  sellAllGrowPacks,
  startCropBatch,
  stepCropHouseGrowth,
  tendCropHouse,
  unlockGrowHouse,
  unlockNextGrowPot,
  upgradeCropHouseTier,
} from './growAndPry';
import {
  applyGunfireTrafficPanic,
  buildBladeLoadout,
  chooseEstateKnifeLoadout,
  chooseRivalLoadout,
  clampCivilianOutOfRoadway,
  computePitManeuverSpin,
  computeTpacDirective,
  decidePedestrianReaction,
  findCrosswalkNearCorner,
  findPavementSpawnPoint,
  getTargetPoliceMixForStars,
  isCouncilEstateZone,
  isPedestrianCrosswalkGreen,
  isPointClearOfBuildings,
  isPointOnStreetRoadway,
  PEDESTRIAN_JACKETS,
  PEDESTRIAN_PANTS,
  PEDESTRIAN_SKINS,
  pickConversationPair,
  RANDOM_ENCOUNTER_LINES,
  stepSwatLaserBurst,
  triggerTrafficCrash,
} from './streetLife';
import {
  BanterCategory,
  evaluatePedestrianCrimeWitness,
  LondonLifeCallbacks,
  LondonLifeManager,
  RECORDING_CAPTIONS,
  setSpeechMuted,
  speakLine,
  startTwoWayBanter,
  stepTwoWayBanter,
  stepWitness999Call,
  stopSpeech,
  unlockSpeechEngine,
} from './londonLife';
import {
  DOOR_PULLOUT_MAX_SPEED_PX,
  DOOR_PULLOUT_STUMBLE_SECONDS,
  MicroMobilityManager,
  MicroMobilityStepCallbacks,
  pickEnemySpotLine,
  PULLOUT_LINES,
} from './micromobility';
import { CommunityLandmarksManager } from './communityLandmarks';
import {
  ArrestSummary,
  BulletTracer,
  CarState,
  CashPickup,
  ControlMode,
  CUSTODY_DURATION,
  DEFAULT_CAREER_STATS,
  DEFAULT_GROW_HOUSE_STATE,
  DEFAULT_TURF_FRONTS,
  DEFAULT_VEHICLE_ID,
  DEVON_OUTFITS,
  DevonHeadwear,
  DevonOutfitId,
  DroppedMachete,
  FirearmId,
  FOOD_MENU,
  FoodItemId,
  FoodShop,
  FootEnemy,
  GameOverReason,
  GamePhase,
  getVehicleSpec,
  GrowBuyerOffer,
  GrowHouseSaveState,
  HelicopterState,
  HOSPITAL_BILL_FEE,
  HudSnapshot,
  InputState,
  MacheteId,
  MACHETES,
  MapData,
  MeleeAttackType,
  MUM_FUND_GOAL,
  Pedestrian,
  PlayableVehicleId,
  PlayerCareerStats,
  PlayerFootState,
  PoliceArchetype,
  PoliceUnit,
  PryTillTarget,
  RadioStationId,
  RivalCar,
  RobbableShop,
  Roadblock,
  SaveData,
  SideMissionId,
  STARTING_BANKED_CASH,
  StreetEvent,
  GpsRoutePoint,
  GpsWaypoint,
  StreetEventKind,
  TaserDart,
  ThrowableKind,
  TRAFFIC_VEHICLE_SPECS,
  TrafficVehicle,
  TURF_PASSIVE_INTERVAL_SEC,
  TurfFrontId,
  VEHICLES,
  VehicleId,
  VehicleModState,
} from './types';
import {
  cycleRadioStationId,
  getRadioStationInfo,
  HUSTLE_GPS_COLOR,
  MINICAB_FARE,
  MinicabDestinationId,
  normalizeCareerStats,
  purchaseCrowbar,
  resolveMinicabDestinationCoords,
  stepWantedEvasion,
} from './releasePolish';
import {
  DEFAULT_STORY_SAVE_STATE,
  DREZ_COUPE_VEHICLE_ID,
  isFinalePoliceSuppressed,
  isStoryMissionEnemy,
  STORY_MISSIONS,
  StoryCharacterId,
  StoryEngine,
  StoryEngineCallbacks,
  StorySaveState,
} from './storyEngine';
import {
  SideMissionCallbacks,
  SideMissionEngine,
} from './sideMissions';

const SAVE_KEY = 'crow_heath_save_v1';
const CAR_ENTER_RADIUS = 92;
const TASER_AIM_TIME = 0.8;
export const DEFAULT_CAMERA_ZOOM = 0.8;

const LEGACY_VEHICLE_MAP: Record<string, VehicleId> = {
  hatchback: 'corsa',
  coupe: 'fiesta_st',
  civic: 'fiesta_st',
  saloon: 'e63',
};

function migrateVehicleId(raw: string): VehicleId | null {
  if (raw in VEHICLES) return raw as VehicleId;
  if (raw in LEGACY_VEHICLE_MAP) return LEGACY_VEHICLE_MAP[raw];
  return null;
}

function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const unlockedSet = new Set<VehicleId>([DEFAULT_VEHICLE_ID]);
      if (Array.isArray(parsed.unlockedVehicles)) {
        for (const v of parsed.unlockedVehicles) {
          const migrated = migrateVehicleId(String(v));
          if (migrated) unlockedSet.add(migrated);
        }
      }
      const rawActive = parsed.activeVehicleId ? migrateVehicleId(String(parsed.activeVehicleId)) : null;
      const active: VehicleId = rawActive && unlockedSet.has(rawActive) ? rawActive : DEFAULT_VEHICLE_ID;
      const bankedCash =
        typeof parsed.bankedCash === 'number' && parsed.bankedCash >= 0
          ? Math.floor(parsed.bankedCash)
          : STARTING_BANKED_CASH;
      const totalBankedLifetime =
        typeof parsed.totalBankedLifetime === 'number' && parsed.totalBankedLifetime >= bankedCash
          ? Math.floor(parsed.totalBankedLifetime)
          : bankedCash;
      const equippedMachete: MacheteId | null =
        typeof parsed.equippedMachete === 'string' && parsed.equippedMachete in MACHETES
          ? (parsed.equippedMachete as MacheteId)
          : null;
      const stashedMachetes: MacheteId[] = Array.isArray(parsed.stashedMachetes)
        ? Array.from(
            new Set(
              parsed.stashedMachetes.filter(
                (m): m is MacheteId => typeof m === 'string' && m in MACHETES && m !== equippedMachete
              )
            )
          )
        : [];
      const armor =
        typeof parsed.armor === 'number' && parsed.armor >= 0
          ? Math.min(100, Math.floor(parsed.armor))
          : 0;
      const rawGh = parsed.growHouse as Partial<GrowHouseSaveState> | undefined;
      const growHouse: GrowHouseSaveState = sanitizeGrowHouseState(rawGh);
      const rawStory = parsed.story as Partial<StorySaveState> | undefined;
      const story: StorySaveState = {
        currentMissionIndex:
          typeof rawStory?.currentMissionIndex === 'number'
            ? Math.max(0, Math.min(STORY_MISSIONS.length, Math.floor(rawStory.currentMissionIndex)))
            : DEFAULT_STORY_SAVE_STATE.currentMissionIndex,
        introSeen: Boolean(rawStory?.introSeen),
        storyCompleted: Boolean(rawStory?.storyCompleted),
        turfBonusActive: Boolean(rawStory?.turfBonusActive || rawStory?.storyCompleted),
        drezCoupeUnlocked: Boolean(rawStory?.drezCoupeUnlocked || rawStory?.storyCompleted),
      };
      if (story.drezCoupeUnlocked) {
        unlockedSet.add(DREZ_COUPE_VEHICLE_ID);
      }
      const turfFronts: Record<TurfFrontId, number> = {
        ...DEFAULT_TURF_FRONTS,
        ...(parsed.turfFronts ?? {}),
      };
      const vehicleMods: Partial<Record<VehicleId, VehicleModState>> =
        parsed.vehicleMods && typeof parsed.vehicleMods === 'object'
          ? { ...parsed.vehicleMods }
          : {};
      const rawAmmo = parsed.firearmAmmo as Partial<Record<FirearmId, number>> | undefined;
      const firearmAmmo: Partial<Record<FirearmId, number>> = {
        ww2_pistol:
          typeof rawAmmo?.ww2_pistol === 'number' && Number.isFinite(rawAmmo.ww2_pistol)
            ? Math.max(0, Math.min(60, Math.floor(rawAmmo.ww2_pistol)))
            : equippedMachete === 'ww2_pistol' || stashedMachetes.includes('ww2_pistol')
            ? 12
            : 0,
        shotgun:
          typeof rawAmmo?.shotgun === 'number' && Number.isFinite(rawAmmo.shotgun)
            ? Math.max(0, Math.min(30, Math.floor(rawAmmo.shotgun)))
            : equippedMachete === 'shotgun' || stashedMachetes.includes('shotgun')
            ? 6
            : 0,
      };
      return {
        bankedCash,
        totalBankedLifetime,
        unlockedVehicles: Array.from(unlockedSet),
        activeVehicleId: active,
        bestBankedRun: typeof parsed.bestBankedRun === 'number' ? parsed.bestBankedRun : 0,
        equippedMachete,
        stashedMachetes,
        armor,
        growHouse,
        story,
        turfFronts,
        vehicleMods,
        hasCrowbar: Boolean(parsed.hasCrowbar),
        devonHeadwear:
          parsed.devonHeadwear === 'beanie' || parsed.devonHeadwear === 'cap'
            ? parsed.devonHeadwear
            : 'none',
        ownedOutfits: Array.isArray(parsed.ownedOutfits)
          ? Array.from(
              new Set<DevonOutfitId>([
                'default',
                ...parsed.ownedOutfits.filter(
                  (id): id is DevonOutfitId => typeof id === 'string' && id in DEVON_OUTFITS
                ),
              ])
            )
          : ['default'],
        equippedOutfit:
          typeof parsed.equippedOutfit === 'string' && parsed.equippedOutfit in DEVON_OUTFITS
            ? (parsed.equippedOutfit as DevonOutfitId)
            : 'default',
        launderingUpgraded: Boolean(parsed.launderingUpgraded),
        firearmAmmo,
        stats: normalizeCareerStats(parsed.stats, totalBankedLifetime),
      };
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultSaveData();
}

function persistSaveData(save: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage errors
  }
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;

  private map: MapData;
  private viaductPiers: Array<{ x: number; y: number; w: number; h: number }>;
  private textures: ProceduralTextures;
  private sound: SoundEngine;

  private phase: GamePhase = 'title';
  private mode: ControlMode = 'driving';
  private save: SaveData;

  private player: CarState;
  private foot: PlayerFootState;
  private traffic: TrafficVehicle[] = [];
  private police: PoliceUnit[] = [];
  private footEnemies: FootEnemy[] = [];
  private pedestrians: Pedestrian[] = [];
  private rivalCars: RivalCar[] = [];
  private streetEvents: StreetEvent[] = [];
  private taserDarts: TaserDart[] = [];
  private roadblocks: Roadblock[] = [];
  private pickups: CashPickup[] = [];
  private droppedMachetes: DroppedMachete[] = [];
  private helicopter: HelicopterState = {
    active: false,
    x: 12098,
    y: 12098,
    spotX: 12098,
    spotY: 12098,
    rotorAngle: 0,
    searchRadius: 120,
    lockedOn: false,
  };

  // Pooled zero-GC particles, bullet tracers & skidmarks
  private particles: Particle[] = [];
  private particleCursor = 0;
  private bulletTracers: BulletTracer[] = [];
  private skids: SkidMark[] = [];
  private skidCursor = 0;
  private prevRearLeft = { x: 0, y: 0, valid: false };
  private prevRearRight = { x: 0, y: 0, valid: false };

  // Gameplay state
  private hotCash = 0;
  private extraHeat = 0;
  private wantedStars = 0;
  private archHideTimer = 0;
  private evadingSearch = false;
  private evasionTimer = 0;
  private evasionProgress = 0;
  /** Real building-raycast Police Line-of-Sight & frozen Last Known Position (LKP) state */
  private policeHasVisual = false;
  private hasLastKnownPos = false;
  private lastKnownPlayerX = 0;
  private lastKnownPlayerY = 0;
  private radioStation: RadioStationId = 'drill_fm';
  private throwableCount = 0;
  private throwableKind: ThrowableKind | null = null;
  private bustedTimer = 0;
  private policePinTimer = 0;
  private sprayCooldown = 0;
  private showroomCooldown = 0;
  private bladeShopCooldown = 0;
  private safeHouseCooldown = 0;
  private growHouseCooldown = 0;
  private foodShopCooldown = 0;
  private pryTillCooldown = 0;
  private macheteWarnCooldown = 0;
  private safeHouseBlockedCooldown = 0;
  private tooBigToastCooldown = 0;
  private tpacCalloutCooldown = 0;
  private policeRamStarCooldown = 0;
  private trafficRespawnTimer = 0;
  private activeRobbingShop: RobbableShop | null = null;
  private pryTillTarget: PryTillTarget | null = null;
  private arrestOverlay: ArrestSummary | null = null;
  private arrestTimer = 0;
  private nextPoliceId = 1;
  private nextRoadblockId = 1;
  private nextEnemyId = 1;
  private nextPedId = 1;
  private nextRivalCarId = 1;
  private nextDartId = 1;
  private nextPickupId = 1000;
  private nextDropId = 1;
  private ambientSpawnAccum = 0;
  private policeSpawnTimer = 1.5;
  private taxiProvoked = false;
  private londonLife = new LondonLifeManager();
  private npcCrimeSystem = new NpcCrimeAndCrashManager();
  private microMobility = new MicroMobilityManager();
  private communityLandmarks = new CommunityLandmarksManager();
  private story = new StoryEngine();
  private sideMissions = new SideMissionEngine();
  public activeInterior: InteriorKind | null = null;
  public outdoorReturnPos: OutdoorReturnPos | null = null;
  private interiorManager = new InteriorManager();
  private nearbyInteriorDoor: NearbyInteriorDoor | null = null;
  private interiorAttackQueued = false;
  private sainsburysShutterTimer = 0;
  private sprintStamina = 100;
  private turfPayoutTimer = TURF_PASSIVE_INTERVAL_SEC;
  private cameraZoom = DEFAULT_CAMERA_ZOOM;
  private doorPulloutCooldown = 0;
  private footstepAccum = 0;
  private busBrakeAudioCooldown = 0;
  private crowdScreamCooldown = 0;

  // Run statistics (frozen on game over)
  private bankedThisRun = 0;
  private hotCashLost = 0;
  private peakWanted = 0;
  private cashCollected = 0;
  private enemiesKo = 0;
  private timeSurvived = 0;
  private gameOverReason: GameOverReason = null;
  private defeatDelayTimer = 0;

  // Toast callout & Active Sat-Nav GPS Waypoint
  private toastText: string | null = null;
  private toastTone: 'cash' | 'heat' | 'spray' | 'info' = 'info';
  private toastTimer = 0;
  private missionWeaponLossBanner: string | null = null;
  private missionWeaponLossTimer = 0;
  private cropSavePersistAccum = 0;
  private gpsWaypoint: GpsWaypoint | null = null;
  private gpsRoute: GpsRoutePoint[] = [];
  private gpsDistanceMeters = 0;
  private gpsRecalcAccum = 0;

  // Camera, feel & time
  private atmosphere: AtmosphereState = computeAtmosphereState(0);
  private overrideHour: number | null = null;
  private overrideWeather: WeatherKind | null = null;
  private camX = 11850;
  private camY = 12050;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  private simTime = 0;
  private southernTrain: SouthernTrainState = createInitialSouthernTrainState(7200, 1);
  private armourerCooldown = 0;

  // Input hub (keyboard + multi-touch + right-click block/parry)
  private keys = new Set<string>();
  private mouseRightDown = false;
  private prevBlockInput = false;
  private lockedEnemyId: number | null = null;
  private stopSearchCooldown = 14;
  private stopSearchState: { officerId: number; remainingSec: number; maxSec: number } | null = null;
  private patrolOfficerSpawnAccum = 0;
  private touchInput: InputState = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    sprint: false,
    block: false,
  };
  private joystickX = 0;
  private joystickY = 0;

  // Loop & throttled HUD sync
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private hudSyncAccum = 0;
  private minimapAccum = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onOpenShowroom?: () => void;
  private onOpenBladeShop?: () => void;
  private onOpenSafeHouse?: () => void;
  private onOpenGrowHouse?: () => void;
  private onOpenFoodShop?: (shop: FoodShop) => void;
  private onOpenArmourer?: () => void;
  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private isSoftwareRenderer = false;
  private loopTimerId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private needsPausedRender = true;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onOpenShowroom?: () => void,
    onOpenBladeShop?: () => void,
    onOpenSafeHouse?: () => void,
    onOpenGrowHouse?: () => void,
    onOpenFoodShop?: (shop: FoodShop) => void,
    onOpenArmourer?: () => void
  ) {
    this.canvas = canvas;
    this.isSoftwareRenderer = GameEngine.detectSoftwareRenderer();
    this.ctx = this.isSoftwareRenderer
      ? canvas.getContext('2d', { willReadFrequently: true })!
      : canvas.getContext('2d', { alpha: false })!;
    this.onHudUpdate = onHudUpdate;
    this.onOpenShowroom = onOpenShowroom;
    this.onOpenBladeShop = onOpenBladeShop;
    this.onOpenSafeHouse = onOpenSafeHouse;
    this.onOpenGrowHouse = onOpenGrowHouse;
    this.onOpenFoodShop = onOpenFoodShop;
    this.onOpenArmourer = onOpenArmourer;

    this.map = buildLondonMap();
    this.viaductPiers = getViaductPierRects(this.map.viaduct, this.map.worldSize);
    this.textures = createProceduralTextures(this.ctx);
    prewarmVehicleSprites();
    this.sound = new SoundEngine();
    this.save = loadSaveData();
    this.story.hydrate(this.save.story);

    for (let i = 0; i < 220; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 4,
        color: '#ffffff',
        fade: true,
      });
    }
    for (let i = 0; i < 180; i++) {
      this.skids.push({ x1: 0, y1: 0, x2: 0, y2: 0, alpha: 0 });
    }

    this.player = this.createFreshPlayer(this.save.activeVehicleId);
    this.foot = this.createFreshFoot(this.player.x, this.player.y, this.player.angle);
    this.traffic = spawnInitialTraffic(this.map, 42);
    this.londonLife.reset(this.map);
    this.npcCrimeSystem.reset();
    this.microMobility.reset(this.map);
    this.communityLandmarks.reset(this.map);
    this.resetPickups();
    this.resetRivalCrew();
    this.handleResize();
    this.bindEvents();
    this.emitHudSnapshot();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas
      ? canvas.getContext(
          '2d',
          this.isSoftwareRenderer ? { willReadFrequently: true } : undefined
        )
      : null;
  }

  private getActiveVehicleMods(vehicleId: PlayableVehicleId = this.player?.vehicleId): VehicleModState | undefined {
    if (!vehicleId || vehicleId.startsWith('ai_')) return undefined;
    return this.save.vehicleMods?.[vehicleId as VehicleId];
  }

  private createFreshPlayer(vehicleId: PlayableVehicleId): CarState {
    const mods = this.getActiveVehicleMods(vehicleId);
    const spec = applyVehicleModsToSpec(getVehicleSpec(vehicleId), mods);
    return {
      x: this.map.spawn.x,
      y: this.map.spawn.y,
      vx: 0,
      vy: 0,
      angle: this.map.spawn.angle,
      angularVel: 0,
      speed: 0,
      lateralSpeed: 0,
      drifting: false,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      vehicleId,
      customBodyColor: mods?.customBodyColor,
      customRoofColor: mods?.customRoofColor,
      busRoute: undefined,
      underArch: false,
      hitFlashTimer: 0,
      invulnTimer: 0,
      wrecked: false,
      hazardTimer: 0,
      deliveryFlashTimer: 0,
      fireTimer: 0,
    };
  }

  private createFreshFoot(x: number, y: number, angle: number): PlayerFootState {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      hp: 100,
      maxHp: 100,
      armor: this.save.armor,
      maxArmor: 100,
      equippedMachete: this.save.equippedMachete,
      radius: 12,
      underArch: false,
      walkCycle: 0,
      sprinting: false,
      attackType: 'none',
      attackTimer: 0,
      attackDuration: 0,
      attackDidHit: false,
      comboStep: 0,
      attackCooldown: 0,
      stunTimer: 0,
      hitFlashTimer: 0,
      invulnTimer: 0,
      headwear: this.save.devonHeadwear ?? 'none',
      outfitId: this.save.equippedOutfit ?? 'default',
      knockdownState: 'standing',
      knockdownTimer: 0,
      knockdownMax: 0,
      getUpTimer: 0,
      getUpMax: 0,
    };
  }

  private resetPickups(): void {
    // Zero random floating road cash bundles — pickups array only holds Rival Crew KO drops!
    this.pickups = [];
    this.droppedMachetes = [];
  }

  private resetShopsAndProps(): void {
    this.activeRobbingShop = null;
    for (const shop of this.map.shops) {
      shop.robProgress = 0;
      shop.shutterTimer = 0;
      shop.alarmTimer = 0;
      shop.keeperSpawned = false;
    }
    for (const prop of this.map.props) {
      prop.smashed = false;
      prop.x = prop.origX;
      prop.y = prop.origY;
      prop.angle = prop.origAngle;
      prop.vx = 0;
      prop.vy = 0;
      prop.rotVel = 0;
      prop.respawnTimer = 0;
      prop.gatsoCooldown = 0;
      prop.gatsoFlashTimer = 0;
    }
  }

  private resetRivalCrew(): void {
    this.streetEvents = [];
    this.footEnemies = this.map.rivalSpawns.map((rs, idx) => {
      const loadout =
        rs.weapon === 'rusty' || rs.weapon === 'serrated' || rs.weapon === 'tactical'
          ? buildBladeLoadout(rs.weapon, idx * 19 + 7, rs.outfitColor, rs.accentColor)
          : chooseRivalLoadout(idx * 19 + 7);
      return {
        id: this.nextEnemyId++,
        kind: 'rival',
        weapon: loadout.weapon,
        isGunman: loadout.isGunman,
        isShotgunner: Boolean(loadout.isShotgunner),
        x: rs.x,
        y: rs.y,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        hp: loadout.hp,
        maxHp: loadout.hp,
        poise: loadout.poise,
        maxPoise: loadout.poise,
        poiseRegenDelay: 0,
        comboStrikesLeft: 0,
        radius: 12,
        homeX: rs.x,
        homeY: rs.y,
        aggro: false,
        walkCycle: Math.random() * 6,
        outfitColor: loadout.outfitColor,
        accentColor: loadout.accentColor,
        attackType: 'none',
        attackTimer: 0,
        attackWindup: 0,
        attackCooldown: 0.4,
        knockdownTimer: 0,
        hitFlashTimer: 0,
        taserAimTimer: 0,
        taserCooldown: 0,
        taserTargetX: rs.x,
        taserTargetY: rs.y,
        fireCooldown: 0.7 + Math.random() * 0.8,
        wanderAngle: Math.random() * Math.PI * 2,
        wanderTimer: 1.5 + Math.random() * 3.0,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        koTimer: 0,
        droppedCash: false,
        headwear: pickNpcHeadwear('rival', idx * 19 + 7),
        knockdownState: 'standing',
      };
    });

    // Seed plentiful wandering pedestrians & roaming armed rivals + gang cars around spawn!
    this.pedestrians = [];
    this.rivalCars = [];
    this.populateStreetLifeNear(this.map.spawn.x, this.map.spawn.y);
  }

  private createAmbientRivalAt(
    x: number,
    y: number,
    walkAngle: number,
    seed: number,
    forceKnife = false
  ): FootEnemy {
    const loadout = forceKnife ? chooseEstateKnifeLoadout(seed) : chooseRivalLoadout(seed);
    return {
      id: this.nextEnemyId++,
      kind: 'rival',
      weapon: loadout.weapon,
      isGunman: loadout.isGunman,
      isShotgunner: Boolean(loadout.isShotgunner),
      isAmbientRival: true,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: walkAngle,
      hp: loadout.hp,
      maxHp: loadout.hp,
      poise: loadout.poise,
      maxPoise: loadout.poise,
      poiseRegenDelay: 0,
      comboStrikesLeft: 0,
      radius: 12,
      homeX: x,
      homeY: y,
      aggro: false,
      walkCycle: Math.random() * 6,
      outfitColor: loadout.outfitColor,
      accentColor: loadout.accentColor,
      attackType: 'none',
      attackTimer: 0,
      attackWindup: 0,
      attackCooldown: 0.35,
      knockdownTimer: 0,
      hitFlashTimer: 0,
      taserAimTimer: 0,
      taserCooldown: 0,
      taserTargetX: x,
      taserTargetY: y,
      fireCooldown: 0.65 + Math.random() * 0.65,
      wanderAngle: walkAngle,
      wanderTimer: 2.0 + Math.random() * 3.0,
      strafeDir: seed % 2 === 0 ? 1 : -1,
      koTimer: 0,
      droppedCash: false,
      headwear: pickNpcHeadwear('rival', seed),
      knockdownState: 'standing',
    };
  }

  private createPedestrianAt(x: number, y: number, walkAngle: number, seed: number): Pedestrian {
    const id = this.nextPedId++;
    const headwear = pickNpcHeadwear('civilian', seed);
    return {
      id,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: walkAngle,
      radius: 10.5,
      walkCycle: Math.random() * 6,
      walkSpeed: 44 + (seed % 18),
      jacketColor: PEDESTRIAN_JACKETS[seed % PEDESTRIAN_JACKETS.length],
      pantsColor: PEDESTRIAN_PANTS[seed % PEDESTRIAN_PANTS.length],
      skinTone: PEDESTRIAN_SKINS[seed % PEDESTRIAN_SKINS.length],
      hasHat: headwear !== 'none',
      headwear,
      hasBag: seed % 4 === 1,
      behavior: 'walking',
      behaviorTimer: 0,
      phonePersonality: ((seed * 37) % 100) / 100,
      focusX: x,
      focusY: y,
      wanderAngle: walkAngle,
      wanderTimer: 2.2 + (seed % 4),
      koTimer: 0,
      hitFlashTimer: 0,
      chatCooldown: 2 + (seed % 6),
      knockdownState: 'standing',
    };
  }

  private spawnRivalCarNear(centerX: number, centerY: number, seed: number): RivalCar | null {
    const nodes = this.map.trafficNodes;
    if (nodes.length < 2) return null;
    const candidates = nodes.filter((n) => {
      if (!isSafeInteriorTrafficNode(n, this.map.worldSize)) return false;
      const d = Math.hypot(n.x - centerX, n.y - centerY);
      return d >= 340 && d <= 1300 && n.neighbors.length > 0;
    });
    if (candidates.length === 0) return null;
    const from = candidates[Math.abs(seed) % candidates.length];
    const safeNeighbors = from.neighbors.filter((id) => {
      const nb = nodes[id];
      return nb && isSafeInteriorTrafficNode(nb, this.map.worldSize);
    });
    const pickPool = safeNeighbors.length > 0 ? safeNeighbors : from.neighbors;
    const toId = pickPool[Math.abs(seed * 7) % pickPool.length];
    const to = nodes[toId] ?? from;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    return {
      id: this.nextRivalCarId++,
      x: from.x + (Math.random() - 0.5) * 28,
      y: from.y + (Math.random() - 0.5) * 28,
      vx: Math.cos(ang) * 140,
      vy: Math.sin(ang) * 140,
      angle: ang,
      steerAngle: 0,
      speed: 140,
      hp: 155,
      maxHp: 155,
      width: 35,
      length: 66,
      collisionRadius: 19.5,
      bodyColor: seed % 2 === 0 ? '#111318' : '#1c1419',
      roofColor: '#1f232c',
      accentColor: seed % 2 === 0 ? '#dc2626' : '#f97316',
      fromNodeId: from.id,
      toNodeId: toId,
      aggro: false,
      fireCooldown: 1.8 + Math.random() * 1.0,
      crewRemaining: 2 + (Math.abs(seed) % 2),
      doorsOpen: false,
      doorOpenProgress: 0,
      abandoned: false,
      bailoutCooldown: 0,
      muzzleFlashTimer: 0,
      hitFlashTimer: 0,
      disabledTimer: 0,
      stuckWatchdog: 0,
    };
  }

  private spawnChattingPairAt(
    x: number,
    y: number,
    seed: number,
    isArgument = false
  ): void {
    const dx = 14;
    const p1 = this.createPedestrianAt(x - dx, y, 0, seed);
    const p2 = this.createPedestrianAt(x + dx, y, Math.PI, seed + 19);
    const lines = isArgument
      ? [RANDOM_ENCOUNTER_LINES.argument[0], RANDOM_ENCOUNTER_LINES.argument[1]]
      : pickConversationPair(seed);
    p1.behavior = 'chatting';
    p2.behavior = 'chatting';
    p1.chatPartnerId = p2.id;
    p2.chatPartnerId = p1.id;
    p1.chatText = lines[0];
    p2.chatText = lines[1];
    p1.chatTimer = 7.5 + (seed % 4);
    p2.chatTimer = 7.5 + (seed % 4);
    p1.encounterKind = isArgument ? 'argument' : 'street_chat';
    p2.encounterKind = isArgument ? 'argument' : 'street_chat';
    this.pedestrians.push(p1, p2);
  }

  private spawnRandomEncounterNear(centerX: number, centerY: number, seed: number): void {
    const pt = findPavementSpawnPoint(centerX, centerY, this.map, seed, 120, 740);
    if (!pt) return;
    const roll = Math.abs(seed) % 5;
    if (roll === 0) {
      // Street argument between two locals
      this.spawnChattingPairAt(pt.x, pt.y, seed, true);
      return;
    }
    if (roll === 1) {
      // Friendly South London pavement conversation
      this.spawnChattingPairAt(pt.x, pt.y, seed, false);
      return;
    }
    const p = this.createPedestrianAt(pt.x, pt.y, pt.walkAngle, seed);
    p.behavior = 'chatting';
    p.chatTimer = 11 + (seed % 5);
    if (roll === 2) {
      p.encounterKind = 'busker';
      p.chatText = RANDOM_ENCOUNTER_LINES.busker[seed % RANDOM_ENCOUNTER_LINES.busker.length];
    } else if (roll === 3) {
      p.encounterKind = 'cab_hail';
      p.chatText = RANDOM_ENCOUNTER_LINES.cab_hail[seed % RANDOM_ENCOUNTER_LINES.cab_hail.length];
    } else {
      p.encounterKind = 'tip_off';
      p.chatText = RANDOM_ENCOUNTER_LINES.tip_off[seed % RANDOM_ENCOUNTER_LINES.tip_off.length];
      p.chatCooldown = 0; // signals tip-off note not dropped yet
    }
    this.pedestrians.push(p);
  }

  private populateStreetLifeNear(centerX: number, centerY: number): void {
    // Seed 3 chatting pairs & 3 dynamic random encounters on nearby pavements
    for (let k = 0; k < 3; k++) {
      const pt = findPavementSpawnPoint(centerX, centerY, this.map, this.nextPedId * 29 + k * 41, 110, 620);
      if (pt) {
        this.spawnChattingPairAt(pt.x, pt.y, this.nextPedId * 13 + k, k === 2);
      }
    }
    for (let k = 0; k < 3; k++) {
      this.spawnRandomEncounterNear(centerX, centerY, this.nextPedId * 37 + k * 53);
    }

    // Seed fruit vendors standing beside nearby fruit stands (spaced >= 180px apart so bubbles never crowd)
    const placedVendors: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < this.map.props.length; i++) {
      const prop = this.map.props[i];
      if (prop.kind !== 'fruit_stand' || prop.smashed) continue;
      if (Math.hypot(prop.x - centerX, prop.y - centerY) > 760) continue;
      if (placedVendors.some((v) => Math.hypot(v.x - prop.x, v.y - prop.y) < 180)) continue;
      const vx = prop.x;
      const vy = prop.y + 18;
      if (!isPointOnStreetRoadway(vx, vy, this.map, 2) && isPointClearOfBuildings(vx, vy, 9, this.map)) {
        const vendor = this.createPedestrianAt(vx, vy, Math.PI / 2, prop.id * 17);
        vendor.behavior = 'chatting';
        vendor.encounterKind = 'fruit_vendor';
        vendor.chatText =
          RANDOM_ENCOUNTER_LINES.fruit_vendor[prop.id % RANDOM_ENCOUNTER_LINES.fruit_vendor.length];
        vendor.chatTimer = 18;
        this.pedestrians.push(vendor);
        placedVendors.push({ x: vx, y: vy });
        if (placedVendors.length >= 3) break;
      }
    }

    // Fill up to 40 wandering pedestrians strictly on nearby pavements
    for (let i = 0; i < 40 && this.pedestrians.length < 40; i++) {
      const pt = findPavementSpawnPoint(centerX, centerY, this.map, this.nextPedId * 13 + i, 85, 820);
      if (pt) {
        this.pedestrians.push(this.createPedestrianAt(pt.x, pt.y, pt.walkAngle, this.nextPedId * 17 + i));
      }
    }
    // Ambient rivals: heavier knife-armed patrols around council estates, calmer on High Street
    const inEstate = isCouncilEstateZone(getZoneName(centerX, centerY, this.map));
    const targetSeedRivals = inEstate ? 3 : 1;
    let ambientCount = this.footEnemies.filter((e) => e.isAmbientRival).length;
    for (let k = 0; k < targetSeedRivals && ambientCount < targetSeedRivals; k++) {
      const pt = findPavementSpawnPoint(
        centerX,
        centerY,
        this.map,
        this.nextEnemyId * 23 + k * 41 + 7,
        inEstate ? 320 : 540,
        inEstate ? 840 : 960
      );
      if (pt) {
        this.footEnemies.push(
          this.createAmbientRivalAt(
            pt.x,
            pt.y,
            pt.walkAngle,
            this.nextEnemyId * 19 + k * 13 + 3,
            inEstate
          )
        );
        ambientCount++;
      }
    }
  }

  private emitStreetEvent(
    x: number,
    y: number,
    kind: StreetEventKind,
    radius: number,
    ttl = 3.2
  ): void {
    this.streetEvents.push({ x, y, kind, radius, ttl });
    if (this.streetEvents.length > 24) {
      this.streetEvents.shift();
    }
    if (kind === 'gunfire') {
      // Shooting startles nearby civilian drivers -> panic swerves & crashes!
      applyGunfireTrafficPanic(this.traffic, x, y, Math.max(400, radius));
    }
  }

  private static detectSoftwareRenderer(): boolean {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      return /SwiftShader|llvmpipe|Software|Mesa/i.test(renderer);
    } catch {
      return false;
    }
  }

  public startLoop(): void {
    if (this.rafId !== null || this.loopTimerId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameMs) / 1000;
      this.lastFrameMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      const isStaticModal = this.phase === 'paused' || this.phase === 'gameover';
      if (!isStaticModal || this.needsPausedRender) {
        this.render();
        this.needsPausedRender = false;
      }
      if (this.isSoftwareRenderer) {
        this.loopTimerId = window.setTimeout(() => {
          this.loopTimerId = null;
          this.rafId = requestAnimationFrame(tick);
        }, isStaticModal ? 120 : 55);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.loopTimerId !== null) {
      window.clearTimeout(this.loopTimerId);
      this.loopTimerId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.sound.setLoopsActive(false);
    this.unbindEvents();
  }

  public startStoryGame(fromUserGesture = true): void {
    this.startGame(fromUserGesture, true);
  }

  public startNewGame(fromUserGesture = true): void {
    this.save = createDefaultSaveData();
    persistSaveData(this.save);
    this.story.hydrate(this.save.story);
    this.startGame(fromUserGesture, true);
  }

  public startGame(fromUserGesture = true, triggerStoryIntro = false): void {
    if (fromUserGesture) {
      this.sound.unlock();
      unlockSpeechEngine();
    }
    this.clearInputs();
    this.mode = 'driving';
    this.player = this.createFreshPlayer(this.save.activeVehicleId);
    this.foot = this.createFreshFoot(this.player.x, this.player.y, this.player.angle);
    this.police = [];
    this.roadblocks = [];
    this.taserDarts = [];
    this.helicopter.active = false;
    this.traffic = spawnInitialTraffic(this.map, 42);
    this.londonLife.reset(this.map);
    this.npcCrimeSystem.reset();
    this.microMobility.reset(this.map);
    this.communityLandmarks.reset(this.map);
    this.story.hydrate(this.save.story);
    this.cameraZoom = DEFAULT_CAMERA_ZOOM;
    this.doorPulloutCooldown = 0;
    this.resetPickups();
    this.resetRivalCrew();
    this.resetShopsAndProps();
    this.skids.forEach((s) => (s.alpha = 0));
    this.particles.forEach((p) => (p.active = false));
    this.bulletTracers = [];
    this.streetEvents = [];
    this.prevRearLeft.valid = false;
    this.prevRearRight.valid = false;

    this.hotCash = 0;
    this.extraHeat = 0;
    this.wantedStars = 0;
    this.archHideTimer = 0;
    this.evadingSearch = false;
    this.evasionTimer = 0;
    this.evasionProgress = 0;
    this.throwableCount = 0;
    this.throwableKind = null;
    this.bustedTimer = 0;
    this.policePinTimer = 0;
    this.sprayCooldown = 0;
    this.showroomCooldown = 0;
    this.bladeShopCooldown = 0;
    this.safeHouseCooldown = 0;
    this.growHouseCooldown = 0;
    this.foodShopCooldown = 0;
    this.pryTillCooldown = 0;
    this.macheteWarnCooldown = 0;
    this.safeHouseBlockedCooldown = 0;
    this.tooBigToastCooldown = 0;
    this.trafficRespawnTimer = 0;
    this.pryTillTarget = null;
    this.activeInterior = null;
    this.outdoorReturnPos = null;
    this.nearbyInteriorDoor = null;
    this.interiorAttackQueued = false;
    this.sainsburysShutterTimer = 0;
    this.sprintStamina = 100;
    if (this.interiorManager.isActive()) {
      this.interiorManager.exit();
    }
    this.arrestOverlay = null;
    this.arrestTimer = 0;
    this.policeSpawnTimer = 2.6;
    this.taxiProvoked = false;
    this.bankedThisRun = 0;
    this.hotCashLost = 0;
    this.peakWanted = 0;
    this.cashCollected = 0;
    this.enemiesKo = 0;
    this.timeSurvived = 0;
    this.gameOverReason = null;
    this.defeatDelayTimer = 0;
    this.shakeTrauma = 0;
    this.hitstopTimer = 0;

    this.camX = this.player.x;
    this.camY = this.player.y;
    this.phase = 'playing';
    this.sound.setLoopsActive(true);

    if (triggerStoryIntro && !this.story.save.introSeen) {
      this.story.triggerOpeningCutscene(this.map, this.getStoryCallbacks());
      const cs = this.story.activeCutscene;
      if (cs) {
        this.camX = cs.camX;
        this.camY = cs.camY;
        this.cameraZoom = cs.camZoom;
      }
    } else {
      const nextPt = this.story.getNextStartPoint(this.map);
      if (nextPt) {
        const def = STORY_MISSIONS[nextPt.missionIndex];
        this.setGpsWaypoint({
          id: `story_m${def.index + 1}`,
          label: `CH.${def.chapter} · ${def.title.toUpperCase()}`,
          subtitle: def.startLocationName,
          category: 'mission',
          x: nextPt.x,
          y: nextPt.y,
          color: '#facc15',
        });
      }
      this.showToast(
        this.story.save.storyCompleted
          ? 'KING OF CROW HEATH · ENDLESS FREE ROAM (+25% TURF BONUS)'
          : nextPt
          ? `FOLLOW GOLD STAR TO ${STORY_MISSIONS[nextPt.missionIndex].startLocationName.toUpperCase()}`
          : this.foot.equippedMachete
          ? 'ROB SHOPS ON FOOT · BANK AT 10 GREEN SPRAY SHOPS'
          : 'VISIT VIADUCT BLADE SHOP OR KO RIVAL ENFORCERS FOR A MACHETE',
        'info',
        3.6
      );
    }
    this.emitHudSnapshot();
  }

  public advanceStoryCutscene(): void {
    this.sound.unlock();
    this.story.advanceCutscene(this.map, this.getStoryCallbacks());
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public skipStoryCutscene(): void {
    this.sound.unlock();
    stopSpeech();
    this.story.skipCutscene(this.map, this.getStoryCallbacks());
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public retryStoryMission(): void {
    this.sound.unlock();
    this.foot.hp = Math.max(85, this.foot.hp);
    this.foot.stunTimer = 0;
    this.player.wrecked = false;
    this.player.hp = this.player.maxHp;
    this.player.smashDamage = createEmptySmashDamage();
    this.wantedStars = 0;
    this.extraHeat = 0;
    this.police = [];
    this.roadblocks = [];
    this.taserDarts = [];
    this.helicopter.active = false;
    this.story.retryFailedMission(this.map, this.getStoryCallbacks());
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public dismissStoryMissionFail(): void {
    this.story.dismissFailedToFreeRoam(this.map, this.getStoryCallbacks());
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public dismissStoryVictory(): void {
    this.story.dismissVictoryScreen();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public markStorySmsRead(): void {
    this.story.markSmsRead();
    this.emitHudSnapshot();
  }

  private speakStoryCharacterLine(
    character: StoryCharacterId,
    text: string,
    channel?: 'BURNER' | 'RADIO'
  ): void {
    if (this.sound.isMuted()) return;
    const mode =
      channel === 'RADIO'
        ? 'police_radio'
        : channel === 'BURNER'
        ? 'phone_call'
        : 'normal';
    speakLine(text, character, { urgent: true, mode });
  }

  private getStoryBossHpPct(): number | null {
    if (this.activeInterior === 'drez_hideout' && this.interiorManager.drezBoss) {
      const b = this.interiorManager.drezBoss;
      return Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    }
    const boss = this.footEnemies.find((e) => e.isStoryBoss && e.koTimer <= 0 && e.hp > 0);
    if (!boss) return null;
    return Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
  }

  private getStoryCallbacks(): StoryEngineCallbacks {
    return {
      onGrantBankedCash: (amount: number) => {
        const clean = Math.max(0, Math.floor(amount));
        this.save.bankedCash += clean;
        this.save.totalBankedLifetime += clean;
        this.bankedThisRun += clean;
        if (this.bankedThisRun > this.save.bestBankedRun) {
          this.save.bestBankedRun = this.bankedThisRun;
        }
        persistSaveData(this.save);
      },
      onEquipFreeMacheteIfUnarmed: (id: MacheteId) => {
        if (!this.foot.equippedMachete) {
          this.foot.equippedMachete = id;
          this.save.equippedMachete = id;
          persistSaveData(this.save);
          this.showToast("RAY HANDED YOU A FREE RUSTY MACHETE!", 'spray', 3.0);
        }
      },
      onSetWantedStars: (stars: number, spawnRoadblocks = false) => {
        if (this.isFinalePoliceDisabled()) return;
        const clamped = Math.max(0, Math.min(5, Math.floor(stars)));
        this.wantedStars = Math.max(this.wantedStars, clamped);
        if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
        if (spawnRoadblocks && this.wantedStars >= 3) {
          this.spawnRoadblocks();
        }
      },
      onClearHeatAndPolice: () => {
        this.wantedStars = 0;
        this.extraHeat = 0;
        this.bustedTimer = 0;
        this.policePinTimer = 0;
        this.police = [];
        this.roadblocks = [];
        this.taserDarts = [];
        this.helicopter.active = false;
        this.stopSearchState = null;
        this.footEnemies = this.footEnemies.filter((e) => e.kind !== 'officer' && e.kind !== 'swat');
      },
      onSpawnMissionEnemy: (spec) => {
        const id = this.nextEnemyId++;
        this.footEnemies.push({
          id,
          kind: spec.kind,
          weapon: spec.weapon,
          isGunman: spec.isGunman,
          isShotgunner: Boolean(spec.isShotgunner || spec.weapon === 'shotgun'),
          shotgunReloadTimer: 0,
          headwear: pickNpcHeadwear(spec.kind, id),
          x: spec.x,
          y: spec.y,
          vx: 0,
          vy: 0,
          angle: Math.atan2(this.foot.y - spec.y, this.foot.x - spec.x),
          hp: spec.hp,
          maxHp: spec.hp,
          radius: spec.isBoss ? 14.5 : 12,
          homeX: spec.x,
          homeY: spec.y,
          aggro: false,
          walkCycle: 0,
          outfitColor: spec.outfitColor,
          accentColor: spec.accentColor,
          attackType: 'none',
          attackTimer: 0,
          attackWindup: 0,
          attackCooldown: 0.5,
          knockdownTimer: 0,
          hitFlashTimer: 0,
          taserAimTimer: 0,
          taserCooldown: 4.5,
          taserTargetX: spec.x,
          taserTargetY: spec.y,
          koTimer: 0,
          droppedCash: false,
          chatText: spec.shoutText,
          chatTimer: spec.shoutText ? 4.2 : 0,
          storyTag: spec.tag,
          isStoryBoss: spec.isBoss,
        });
        return id;
      },
      onClearMissionEnemies: () => {
        this.footEnemies = this.footEnemies.filter((e) => !isStoryMissionEnemy(e));
      },
      onCountAliveMissionEnemies: (tagPrefix?: string) => {
        let count = 0;
        for (let i = 0; i < this.footEnemies.length; i++) {
          const e = this.footEnemies[i];
          if (e.koTimer <= 0 && e.hp > 0 && isStoryMissionEnemy(e, tagPrefix)) {
            count++;
          }
        }
        return count;
      },
      onFindNearestAliveMissionEnemy: (tagPrefix?: string) => {
        const activePos = this.getActivePosition();
        let best: { x: number; y: number } | null = null;
        let bestDist = Infinity;
        for (let i = 0; i < this.footEnemies.length; i++) {
          const e = this.footEnemies[i];
          if (e.koTimer <= 0 && e.hp > 0 && isStoryMissionEnemy(e, tagPrefix)) {
            const d = Math.hypot(e.x - activePos.x, e.y - activePos.y);
            if (d < bestDist) {
              bestDist = d;
              best = { x: e.x, y: e.y };
            }
          }
        }
        return best;
      },
      onGetBossHpPct: () => this.getStoryBossHpPct(),
      onSpawnMissionRivalCar: (x: number, y: number) => {
        const rc = this.spawnRivalCarNear(x, y, this.nextRivalCarId * 37 + 11);
        if (rc) {
          rc.aggro = true;
          rc.chatText = 'B-Block on your bumper!';
          rc.chatTimer = 3.5;
          this.rivalCars.push(rc);
        }
      },
      onSpawnMissionSurron: (x: number, y: number) => {
        this.microMobility.surronRivals.push({
          id: 9000 + Math.floor(Math.random() * 900),
          x,
          y,
          vx: 0,
          vy: 0,
          angle: Math.atan2(this.foot.y - y, this.foot.x - x),
          speed: 180,
          hp: 70,
          maxHp: 70,
          weapon: 'machete',
          aggro: true,
          attackCooldown: 0.6,
          slashAnimTimer: 0,
          muzzleFlashTimer: 0,
          hitFlashTimer: 0,
          patrolTargetX: this.foot.x,
          patrolTargetY: this.foot.y,
          orbitSign: Math.random() < 0.5 ? 1 : -1,
          stuckWatchdog: 0,
          shoutCooldown: 3,
          chatText: "B-BLOCK SUR-RON! DROP DREZ'S STASH!",
          chatTimer: 3.8,
        });
      },
      onPutDevonInCar: (x: number, y: number, angle: number, bodyColor: string, accentColor: string) => {
        this.microMobility.dismountActiveRide(x, y, angle);
        this.mode = 'driving';
        const spec = VEHICLES.bmw1;
        this.player.vehicleId = 'bmw1';
        this.player.x = x;
        this.player.y = y;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.speed = 0;
        this.player.angle = angle;
        this.player.hp = spec.maxHp;
        this.player.maxHp = spec.maxHp;
        this.player.wrecked = false;
        this.player.smashDamage = createEmptySmashDamage();
        this.player.customBodyColor = bodyColor;
        this.player.customRoofColor = accentColor;
        this.sound.playCarDoor();
        this.showToast('STOLE B-BLOCK GETAWAY COUPE · DRIVE TO IRONWORKS CHOP SHOP!', 'spray', 3.4);
      },
      onSetGpsTo: (x: number, y: number, label: string, subtitle?: string) => {
        this.gpsWaypoint = {
          id: 'story_objective_gps',
          label,
          subtitle,
          category: 'mission',
          x,
          y,
          color: '#facc15',
        };
        const pos = this.getActivePosition();
        const routeRes = computeRoadGpsRoute(
          pos.x,
          pos.y,
          x,
          y,
          this.map.blockSize,
          this.map.gridCols,
          this.map.gridRows
        );
        this.gpsRoute = routeRes.points;
        this.gpsDistanceMeters = routeRes.distanceMeters;
        this.gpsRecalcAccum = 0;
      },
      onToast: (text, tone, duration = 3.2) => {
        this.showToast(text, tone, duration);
      },
      onPlayImpact: (intensity: number) => {
        this.sound.playImpact(intensity);
      },
      onPlayCash: () => {
        this.sound.playCashRegister();
      },
      onSpawnParticles: (x, y, count, color, minSpd, maxSpd, minR, maxR, minLife, maxLife) => {
        this.spawnParticles(x, y, count, color, minSpd, maxSpd, minR, maxR, minLife, maxLife);
      },
      onPersistStoryState: (state: StorySaveState) => {
        this.save.story = { ...state };
        persistSaveData(this.save);
      },
      onUnlockDrezCoupe: () => {
        if (!this.save.unlockedVehicles.includes(DREZ_COUPE_VEHICLE_ID)) {
          this.save.unlockedVehicles = [...this.save.unlockedVehicles, DREZ_COUPE_VEHICLE_ID];
        }
        persistSaveData(this.save);
      },
      onSpeakCharacterLine: (character, text, channel) => {
        this.speakStoryCharacterLine(character, text, channel);
      },
      onPlayDoorBreach: () => {
        this.sound.playDoorBreach();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
      },
      onEnterDrezHideout: () => {
        const door = this.map.drezHideoutDoor ?? {
          doorX: this.foot.x,
          doorY: this.foot.y,
        };
        const returnPos: OutdoorReturnPos = {
          x: door.doorX,
          y: door.doorY + 26,
          angle: Math.PI / 2,
        };
        if (this.mode !== 'onfoot') {
          this.exitCarToFoot(false);
        }
        if (!this.foot.equippedMachete) {
          this.foot.equippedMachete = 'tactical';
        }
        this.foot.weaponDrawn = true;
        this.foot.weaponDrawProgress = 1;
        this.activeInterior = 'drez_hideout';
        this.outdoorReturnPos = returnPos;
        this.nearbyInteriorDoor = null;
        this.foot.vx = 0;
        this.foot.vy = 0;
        this.interiorAttackQueued = false;
        this.clearInputs();
        this.interiorManager.enter('drez_hideout', returnPos, {
          shopId: 'drez_hideout',
          shopName: "DREZ'S STASH HOUSE",
          withDoorBreach: true,
        });
        this.needsPausedRender = true;
        this.emitHudSnapshot();
      },
    };
  }

  public kickOpenDrezDoor(): boolean {
    if (this.phase !== 'playing' || this.activeInterior !== null) return false;
    this.sound.unlock();
    const ok = this.story.kickOpenDrezDoor(this.map, this.getStoryCallbacks());
    if (ok) {
      this.emitHudSnapshot();
    }
    return ok;
  }

  public setAtmosphereOverride(timeKey?: string | null, weatherKey?: string | null): void {
    if (timeKey !== undefined) {
      if (!timeKey) {
        this.overrideHour = null;
      } else {
        const lower = timeKey.toLowerCase();
        if (lower === 'dawn') this.overrideHour = 6.4;
        else if (lower === 'day' || lower === 'noon') this.overrideHour = 13.0;
        else if (lower === 'dusk' || lower === 'sunset') this.overrideHour = 18.6;
        else if (lower === 'night') this.overrideHour = 23.0;
        else {
          const parsed = Number(timeKey);
          this.overrideHour = Number.isFinite(parsed) ? ((parsed % 24) + 24) % 24 : null;
        }
      }
    }
    if (weatherKey !== undefined) {
      if (!weatherKey) {
        this.overrideWeather = null;
      } else {
        const lower = weatherKey.toLowerCase();
        if (lower === 'clear') this.overrideWeather = 'CLEAR';
        else if (lower === 'overcast') this.overrideWeather = 'OVERCAST';
        else if (lower === 'drizzle') this.overrideWeather = 'DRIZZLE';
        else if (lower === 'rain' || lower === 'heavy_rain') this.overrideWeather = 'HEAVY_RAIN';
        else if (lower === 'fog') this.overrideWeather = 'FOG';
        else this.overrideWeather = null;
      }
    }
    this.atmosphere = computeAtmosphereState(
      this.simTime,
      this.overrideHour ?? undefined,
      this.overrideWeather ?? undefined
    );
    this.emitHudSnapshot();
  }

  public movePlayerToZonePreset(zoneKey: string): void {
    const sr = this.map.whipzShowroom;
    const g0 = this.map.sprayGarages[0];
    const ps = this.map.policeStation;
    const bs = this.map.bladeShop;
    const sh = this.map.safeHouse;
    const gh = this.map.growHouse;
    const s0 = this.map.shops[0];
    const f0 =
      this.map.foodShops.find((s) => s.name === 'CROW HEATH CHICKEN') ?? this.map.foodShops[0];
    const presets: Record<
      string,
      {
        x: number;
        y: number;
        angle: number;
        onFoot?: boolean;
        carX?: number;
        carY?: number;
        equipWeapon?: MacheteId;
        grantCash?: number;
      }
    > = {
      highstreet: { x: 11520, y: 12056, angle: 0 },
      showroom: { x: sr ? sr.entryX : 12580, y: 12056, angle: -Math.PI / 2 },
      spray: { x: g0 ? g0.entryX : 11540, y: 12056, angle: Math.PI / 2 },
      police: {
        x: ps.releaseX,
        y: ps.releaseY,
        angle: Math.PI / 2,
        onFoot: true,
        carX: ps.releaseX + 120,
        carY: ps.releaseY + 95,
      },
      hospital: {
        x: this.map.hospital.bayX,
        y: this.map.hospital.bayY - 24,
        angle: Math.PI / 2,
        onFoot: true,
        carX: this.map.hospital.bayX + 110,
        carY: this.map.hospital.bayY - 60,
      },
      barber: {
        x: this.map.barbershops[0]?.doorX ?? 11260,
        y: (this.map.barbershops[0]?.doorY ?? 12214) - 24,
        angle: Math.PI / 2,
        onFoot: true,
        carX: (this.map.barbershops[0]?.doorX ?? 11260) + 100,
        carY: 12056,
      },
      bladeshop: {
        x: bs.doorX,
        y: bs.doorY + 58,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: bs.doorX + 95,
        carY: bs.doorY + 92,
      },
      safehouse: {
        x: sh.doorX,
        y: sh.doorY + 58,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: sh.drivewayX + sh.drivewayW * 0.5,
        carY: sh.drivewayY + sh.drivewayH * 0.5,
      },
      crowheath: {
        x: sh.doorX,
        y: sh.doorY + 52,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: sh.drivewayX + sh.drivewayW * 0.5,
        carY: sh.drivewayY + sh.drivewayH * 0.5,
      },
      growhouse: {
        x: gh.doorX,
        y: gh.doorY + 62,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: gh.doorX + 115,
        carY: gh.doorY + 110,
      },
      takeaway: {
        x: f0 ? f0.doorX : 11520,
        y: f0 ? f0.doorY + 74 : 12056,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: f0 ? f0.doorX + 110 : 11630,
        carY: f0 ? f0.doorY + 115 : 12056,
      },
      robshop: {
        x: s0 ? s0.doorX : 11520,
        y: s0 ? s0.doorY + 52 : 12056,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: s0 ? s0.doorX + 90 : 11610,
        carY: s0 ? s0.doorY + 110 : 12056,
      },
      robshop_armed: {
        x: s0 ? s0.doorX : 11520,
        y: s0 ? s0.doorY + 52 : 12056,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: s0 ? s0.doorX + 90 : 11610,
        carY: s0 ? s0.doorY + 110 : 12056,
        equipWeapon: 'tactical',
      },
      robshop_shotgun: {
        x: s0 ? s0.doorX : 11520,
        y: s0 ? s0.doorY + 52 : 12056,
        angle: -Math.PI / 2,
        onFoot: true,
        carX: s0 ? s0.doorX + 90 : 11610,
        carY: s0 ? s0.doorY + 110 : 12056,
        equipWeapon: 'shotgun',
        grantCash: 55000,
      },
      streetlife: {
        x: 11640,
        y: 11984,
        angle: 0,
        onFoot: true,
        carX: 11510,
        carY: 12056,
        equipWeapon: 'shotgun',
        grantCash: 55000,
      },
      knifefight: {
        x: 11640,
        y: 11984,
        angle: 0,
        onFoot: true,
        carX: 11480,
        carY: 12056,
        equipWeapon: 'tactical',
      },
      swat5: {
        x: 11820,
        y: 12056,
        angle: 0,
        onFoot: true,
        carX: 11680,
        carY: 12056,
        equipWeapon: 'ww2_pistol',
        grantCash: 55000,
      },
      sainsburies: {
        x: 11068,
        y: 13510,
        angle: -Math.PI / 2,
      },
      tpac: {
        x: 11680,
        y: 12056,
        angle: 0,
      },
      towers: { x: 16520, y: 4056, angle: 0 },
      blackthorn: { x: 15520, y: 4056, angle: 0 },
      ashfield: { x: 6520, y: 4056, angle: 0 },
      moorland: { x: 3520, y: 10056, angle: 0 },
      cedar: { x: 13600, y: 11750, angle: -Math.PI / 2 },
      millbrook: { x: 13540, y: 8056, angle: 0 },
      terraces: { x: 16520, y: 16056, angle: 0 },
      viaduct: { x: 12098, y: 7660, angle: -Math.PI / 2 },
      ironworks: { x: 4520, y: 18056, angle: 0 },
      kestrel: { x: 6520, y: 18056, angle: 0 },
      edge: { x: 23860, y: 12098, angle: Math.PI / 2 },
      rastas: { x: 12490, y: 12026, angle: -Math.PI / 2, onFoot: true, carX: 12610, carY: 12056 },
      besa: { x: 11520, y: 12046, angle: -Math.PI / 2, onFoot: true, carX: 11660, carY: 12056 },
      mosque: { x: 13520, y: 12174, angle: Math.PI / 2, onFoot: true, carX: 13680, carY: 12140 },
      posh_church: { x: 13656, y: 14114, angle: Math.PI / 2, onFoot: true, carX: 13796, carY: 14080 },
      black_church: { x: 13500, y: 12034, angle: -Math.PI / 2, onFoot: true, carX: 13660, carY: 12056 },
      cside: { x: 10760, y: 12046, angle: -Math.PI / 2, onFoot: true, carX: 10910, carY: 12056 },
    };
    const p = presets[zoneKey];
    if (!p) return;
    if (p.equipWeapon) {
      this.foot.equippedMachete = p.equipWeapon;
      this.save.equippedMachete = p.equipWeapon;
      this.showToast(
        'ARMED · STEP INTO ANY OPEN SHOPFRONT TO INTIMIDATE THE CLERK',
        'info',
        3.2
      );
    }
    if (p.grantCash && this.save.bankedCash < p.grantCash) {
      this.save.bankedCash = p.grantCash;
    }
    this.mode = p.onFoot ? 'onfoot' : 'driving';
    this.player.x = p.carX ?? p.x;
    this.player.y = p.carY ?? p.y;
    this.player.angle = p.angle;
    this.player.vx = 0;
    this.player.vy = 0;
    this.foot.x = p.x;
    this.foot.y = p.y;
    this.foot.angle = p.angle;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.camX = p.x;
    this.camY = p.y;

    // Refresh street life around preset spawn for lively streets
    this.pedestrians = [];
    this.populateStreetLifeNear(p.x, p.y);

    if (zoneKey === 'sainsburies') {
      // Showcase SAINSBURIES Superstore + Big Carpark + shoppers chatting + traffic light crossing
      this.spawnChattingPairAt(10938, 13435, 101, false);
      this.spawnChattingPairAt(10940, 13615, 205, false);
      const cw = findCrosswalkNearCorner(10982, 13550, this.map, 120);
      if (cw) {
        const waiter = this.createPedestrianAt(cw.waitX, cw.waitY, 0, 333);
        waiter.behavior = 'waiting_crossing';
        waiter.crossingAxis = cw.axis;
        waiter.crossingTargetX = cw.targetX;
        waiter.crossingTargetY = cw.targetY;
        waiter.chatText = 'Waiting for green man...';
        this.pedestrians.push(waiter);
      }
      this.showToast('SAINSBURIES SUPERSTORE & CARPARK · CROW HEATH RETAIL PARK', 'info', 3.4);
    } else if (zoneKey === 'tpac') {
      // Instant 3-Star Met Police TPAC Pursuit & Ramming showcase!
      this.extraHeat = 1200;
      this.wantedStars = 3;
      this.peakWanted = 3;
      this.player.vx = 230;
      this.player.speed = 230;
      this.police = [];
      this.spawnPoliceUnit('interceptor', p.x - 95, p.y + 24);
      this.spawnPoliceUnit('carrier', p.x + 125, p.y - 26);
      this.spawnPoliceUnit('panda', p.x - 16, p.y - 54);
      for (const cop of this.police) {
        cop.angle = 0;
        cop.vx = 240;
        cop.speed = 240;
      }
      if (this.police[0]) {
        this.police[0].tpacRole = 'pit_ram';
        this.police[0].ramWindup = 0.25;
      }
      this.emitStreetEvent(p.x, p.y, 'police_sirens', 380, 6.0);
      this.showToast('MET TPAC ENGAGED · INTERCEPTORS BOXING & PIT RAMMING!', 'heat', 3.6);
    } else if (zoneKey === 'streetlife' || zoneKey === 'knifefight') {
      // Place chatting pairs & pedestrians cleanly on the High Street pavement
      this.spawnChattingPairAt(p.x - 58, p.y - 20, 77, false);
      this.spawnChattingPairAt(p.x + 108, p.y - 22, 91, true);
      for (let k = 0; k < 5; k++) {
        const px = p.x + (k - 2) * 52;
        const py = p.y - 16 + (k % 2) * 8;
        if (!isPointOnStreetRoadway(px, py, this.map, 2)) {
          const ped = this.createPedestrianAt(px, py, k % 2 === 0 ? 0 : Math.PI, 400 + k);
          ped.phonePersonality = k % 2 === 0 ? 0.15 : 0.85;
          this.pedestrians.push(ped);
        }
      }
      if (zoneKey === 'knifefight') {
        const r1 = this.createAmbientRivalAt(p.x + 85, p.y - 6, Math.PI, 35);
        const r2 = this.createAmbientRivalAt(p.x + 120, p.y + 18, Math.PI, 60);
        r1.aggro = true;
        r2.aggro = true;
        this.footEnemies.push(r1, r2);
        this.emitStreetEvent(p.x + 40, p.y, 'knife_fight', 290, 6.0);
        this.showToast('KNIFE FIGHT ON HIGH STREET · CROWD FILMING & FLEEING!', 'heat', 3.5);
      } else {
        this.showToast('CROW HEATH HIGH STREET · SHOPS, FRUIT STANDS & CONVERSATIONS', 'info', 3.0);
      }
    } else if (zoneKey === 'swat5') {
      // Instant 5-Star Armed SWAT showcase!
      this.extraHeat = 4200;
      this.wantedStars = 5;
      this.peakWanted = 5;
      this.police = [];
      this.footEnemies = this.footEnemies.filter((e) => e.kind === 'rival');
      this.spawnPoliceUnit('swat_suv', p.x + 175, p.y - 38);
      this.spawnPoliceUnit('swat_suv', p.x - 185, p.y + 42);
      for (const cop of this.police) {
        this.deployOfficerFromPoliceCar(cop);
        this.deployOfficerFromPoliceCar(cop);
      }
      this.emitStreetEvent(p.x, p.y, 'police_sirens', 380, 6.0);
      this.showToast('5★ ARMED SWAT RESPONSE · ARMORED SUVs & LASER MACHINE GUNS!', 'heat', 4.0);
    }

    this.emitHudSnapshot();
  }

  public setPhase(next: GamePhase): void {
    if (next === 'paused' && this.phase === 'playing') {
      this.phase = 'paused';
      this.clearInputs();
      this.sound.setLoopsActive(false);
      this.emitHudSnapshot();
    } else if (next === 'playing' && this.phase === 'paused') {
      this.sound.unlock();
      this.clearInputs();
      this.phase = 'playing';
      this.sound.setLoopsActive(true);
      this.emitHudSnapshot();
    } else if (next === 'title') {
      this.phase = 'title';
      this.clearInputs();
      this.sound.setLoopsActive(false);
      this.emitHudSnapshot();
    }
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    unlockSpeechEngine();
    const muted = this.sound.toggleMute();
    setSpeechMuted(muted);
    this.emitHudSnapshot();
    return muted;
  }

  private getLondonLifeCallbacks(): LondonLifeCallbacks {
    return {
      onToast: (text, tone) => {
        const mapped = tone === 'neutral' ? 'info' : tone ?? 'info';
        this.showToast(text, mapped, 2.8);
      },
      onAdjustCash: (deltaHot, deltaBanked) => {
        if (deltaBanked < 0 && this.save.bankedCash < Math.abs(deltaBanked)) return false;
        if (deltaHot < 0 && this.hotCash < Math.abs(deltaHot)) return false;
        if (deltaBanked !== 0) {
          this.save.bankedCash = Math.max(0, this.save.bankedCash + deltaBanked);
          persistSaveData(this.save);
        }
        if (deltaHot !== 0) {
          this.hotCash = Math.max(0, this.hotCash + deltaHot);
        }
        this.emitHudSnapshot();
        return true;
      },
      onHealPlayer: (amount) => {
        this.foot.hp = Math.min(this.foot.maxHp, this.foot.hp + amount);
        this.emitHudSnapshot();
      },
      onDamagePlayer: (amount, _sourceLabel) => {
        this.damageDevonOnFoot(amount, 'rival');
      },
      onReduceWantedStars: (dropBy) => {
        this.wantedStars = Math.max(0, this.wantedStars - dropBy);
        this.extraHeat = Math.max(0, this.extraHeat - dropBy * 160);
        if (this.wantedStars === 0) {
          this.police = [];
          this.roadblocks = [];
          this.helicopter.active = false;
        }
        this.emitHudSnapshot();
      },
      onBuskerNote: (freq, dur, proximity) => {
        this.sound.playBuskerTrumpetNote(freq, dur, proximity);
      },
      onPigeonScatter: () => {
        this.sound.playPigeonScatter();
      },
      onBarberTrimSfx: () => {
        this.sound.playBarberClippers();
      },
      onCrimeNearPedestrians: (cx, cy) => {
        this.handlePedestrianCrimeWitness(cx, cy);
      },
      onSpawnHustleSurron: (hx, hy, hang, isSurron) => {
        const rideKind = isSurron ? 'surron' : 'lime_scooter';
        const newId = 9500 + Math.floor(Math.random() * 400);
        this.microMobility.parkedVehicles.push({
          id: newId,
          kind: rideKind,
          x: hx,
          y: hy,
          angle: hang,
          inUse: false,
        });
        this.microMobility.mountTarget({
          source: 'parked',
          id: newId,
          kind: rideKind,
          label: isSurron ? 'STOLEN SUR-RON' : 'TUNED E-BIKE',
          x: hx,
          y: hy,
          angle: hang,
          dist: 0,
        });
        this.emitHudSnapshot();
      },
      onAddWantedStars: (addBy) => {
        if (this.isFinalePoliceDisabled()) return;
        const delta = Math.max(1, Math.floor(addBy));
        this.extraHeat += delta * 240;
        this.wantedStars = Math.min(5, Math.max(this.wantedStars + delta, delta));
        if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
        this.sound.playWantedUp();
        if (this.wantedStars >= 3) this.spawnRoadblocks();
        this.emitHudSnapshot();
      },
      onSpawnDeliveryMoped: (mx, my, mang) => {
        const newId = 9800 + Math.floor(Math.random() * 190);
        this.microMobility.parkedVehicles.push({
          id: newId,
          kind: 'delivery_moped',
          x: mx,
          y: my,
          angle: mang,
          inUse: false,
        });
        this.microMobility.mountTarget({
          source: 'parked',
          id: newId,
          kind: 'delivery_moped',
          label: '125cc DELIVERY MOPED',
          x: mx,
          y: my,
          angle: mang,
          dist: 0,
        });
        this.sound.playCarDoor();
        this.emitHudSnapshot();
      },
      onMountFreedCoupe: (cx, cy, cang, bodyColor) => {
        const coupeSpec = VEHICLES.m4;
        this.clearInputs();
        this.mode = 'driving';
        this.foot.vx = 0;
        this.foot.vy = 0;
        this.foot.attackType = 'none';
        this.foot.attackTimer = 0;
        this.player = {
          x: cx,
          y: cy,
          vx: 0,
          vy: 0,
          angle: cang,
          angularVel: 0,
          speed: 0,
          lateralSpeed: 0,
          drifting: false,
          hp: coupeSpec.maxHp,
          maxHp: coupeSpec.maxHp,
          vehicleId: 'm4',
          customBodyColor: bodyColor,
          customRoofColor: '#0f172a',
          underArch: isUnderRailwayArch(cx, cy, this.map.viaduct),
          hitFlashTimer: 0.08,
          invulnTimer: 0.4,
          wrecked: false,
          hazardTimer: 0,
          deliveryFlashTimer: 0.45,
        };
        this.sound.playCarDoor();
        this.emitHudSnapshot();
      },
      onGrantStashPack: (packs, hotCashFallback) => {
        if (this.save.growHouse.unlocked) {
          this.save.growHouse.packs += Math.max(1, Math.floor(packs));
          persistSaveData(this.save);
        } else {
          this.hotCash += Math.max(0, Math.floor(hotCashFallback));
          this.sound.playCashPickup(false);
        }
        this.emitHudSnapshot();
      },
      onCarAlarmBeep: (proximity) => {
        this.sound.playCarAlarmBeep(proximity);
      },
      onNpcCrimeAlert: (kind, cx, cy, hasWeapon) => {
        this.npcCrimeSystem.reportCrime(
          {
            kind,
            x: cx,
            y: cy,
            hasWeapon,
            isGangRival: false,
          },
          this.map,
          this.footEnemies,
          {
            onPlayImpactSound: (ix, iy, heavy) => {
              if (Math.hypot(ix - this.camX, iy - this.camY) < 620) {
                this.sound.playImpact(heavy ? 0.34 : 0.2);
              }
            },
          }
        );
      },
    };
  }

  private getSideMissionCallbacks(): SideMissionCallbacks {
    return {
      onGrantBankedCash: (amount: number) => {
        const clean = Math.max(0, Math.floor(amount));
        this.save.bankedCash += clean;
        this.save.totalBankedLifetime += clean;
        this.bankedThisRun += clean;
        if (this.bankedThisRun > this.save.bestBankedRun) {
          this.save.bestBankedRun = this.bankedThisRun;
        }
        persistSaveData(this.save);
        this.emitHudSnapshot();
      },
      onToast: (text, tone) => {
        this.showToast(text, tone, 3.2);
      },
      onSetGpsTo: (x, y, label, subtitle) => {
        this.setGpsWaypoint({
          id: `side_${label}`,
          label,
          subtitle,
          category: 'mission',
          x,
          y,
          color: '#22d3ee',
        });
      },
      onClearGps: () => {
        this.clearGpsWaypoint();
      },
      onSpawnSideEnemy: (spec) => {
        const id = this.nextEnemyId++;
        this.footEnemies.push({
          id,
          kind: 'rival',
          weapon: spec.weapon,
          isShotgunner: Boolean(spec.isShotgunner || spec.weapon === 'shotgun'),
          shotgunReloadTimer: 0,
          headwear: pickNpcHeadwear('rival', id),
          x: spec.x,
          y: spec.y,
          vx: 0,
          vy: 0,
          angle: Math.atan2(this.foot.y - spec.y, this.foot.x - spec.x),
          hp: spec.hp,
          maxHp: spec.hp,
          radius: 12.5,
          homeX: spec.x,
          homeY: spec.y,
          aggro: true,
          walkCycle: 0,
          outfitColor: spec.outfitColor,
          accentColor: spec.accentColor,
          attackType: 'none',
          attackTimer: 0,
          attackWindup: 0,
          attackCooldown: 0.45,
          knockdownTimer: 0,
          hitFlashTimer: 0,
          taserAimTimer: 0,
          taserCooldown: 4.5,
          taserTargetX: spec.x,
          taserTargetY: spec.y,
          koTimer: 0,
          droppedCash: false,
          chatText: spec.shoutText,
          chatTimer: spec.shoutText ? 4.0 : 0,
          storyTag: spec.tag,
        });
      },
      onCountAliveSideEnemies: (tagPrefix: string) => {
        let count = 0;
        for (let i = 0; i < this.footEnemies.length; i++) {
          const e = this.footEnemies[i];
          if (e.koTimer <= 0 && e.hp > 0 && e.storyTag?.startsWith(tagPrefix)) {
            count++;
          }
        }
        return count;
      },
      onFindNearestAliveSideEnemy: (tagPrefix: string) => {
        const activePos = this.getActivePosition();
        let best: { x: number; y: number } | null = null;
        let bestDist = Infinity;
        for (let i = 0; i < this.footEnemies.length; i++) {
          const e = this.footEnemies[i];
          if (e.koTimer <= 0 && e.hp > 0 && e.storyTag?.startsWith(tagPrefix)) {
            const d = Math.hypot(e.x - activePos.x, e.y - activePos.y);
            if (d < bestDist) {
              bestDist = d;
              best = { x: e.x, y: e.y };
            }
          }
        }
        return best;
      },
      onClearSideEnemies: () => {
        this.footEnemies = this.footEnemies.filter((e) => !e.storyTag?.startsWith('side_'));
      },
      onMountBoostCar: (bc) => {
        const spec = VEHICLES[bc.vehicleId];
        this.londonLife.dismountEbike(this.foot.x, this.foot.y, this.foot.angle);
        this.microMobility.dismountActiveRide(this.foot.x, this.foot.y, this.foot.angle);
        this.player.vehicleId = bc.vehicleId;
        this.player.x = bc.x;
        this.player.y = bc.y;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.angle = bc.angle;
        this.player.speed = 0;
        this.player.maxHp = spec.maxHp;
        this.player.hp = spec.maxHp;
        this.player.wrecked = false;
        this.player.smashDamage = createEmptySmashDamage();
        this.player.fireTimer = 0;
        this.player.customBodyColor = bc.bodyColor;
        this.player.customRoofColor = bc.roofColor;
        this.mode = 'driving';
        this.sound.playCarDoor();
        this.emitHudSnapshot();
      },
      onPlayCash: () => {
        this.sound.playCashPickup(true);
      },
    };
  }

  public startSideMission(id: SideMissionId): boolean {
    this.sound.unlock();
    const ok = this.sideMissions.startSideMission(
      id,
      this.map,
      this.getSideMissionCallbacks(),
      this.story.isMissionActive() || this.story.isCutsceneActive()
    );
    if (ok) {
      const snap = this.sideMissions.getHudSnapshot();
      const marker = this.sideMissions.activeMarker;
      const boost = this.sideMissions.boostCar;
      const tx = marker ? marker.x : boost ? boost.x : null;
      const ty = marker ? marker.y : boost ? boost.y : null;
      if (snap && tx !== null && ty !== null) {
        this.setGpsWaypoint({
          id: `hustle_${id}`,
          label: `HUSTLE · ${snap.title.toUpperCase()}`,
          subtitle: snap.objectiveText,
          category: 'custom',
          x: tx,
          y: ty,
          color: HUSTLE_GPS_COLOR,
        });
      }
      this.emitHudSnapshot();
    }
    return ok;
  }

  public abandonSideMission(): void {
    this.sideMissions.abandon(this.getSideMissionCallbacks());
    this.emitHudSnapshot();
  }

  public buyOrUpgradeTurfFront(
    frontId: TurfFrontId
  ): { ok: boolean; error?: string; newLevel?: number } {
    this.sound.unlock();
    const res = purchaseOrUpgradeTurfFront(this.save, frontId);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.save;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    const inc = computeTotalTurfIncomePerMin(this.save.turfFronts);
    this.showToast(`TURF UPGRADED (LV ${res.newLevel}) · £${inc.toLocaleString()}/MIN PASSIVE!`, 'cash', 3.2);
    this.emitHudSnapshot();
    return { ok: true, newLevel: res.newLevel };
  }

  public buyVehicleMod(
    vehicleId: VehicleId,
    modType: VehicleModAction,
    respray?: { bodyColor: string; roofColor: string }
  ): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = purchaseVehicleMod(this.save, vehicleId, modType, respray);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.save;
    persistSaveData(this.save);
    this.sound.playSprayLockUp();

    // Immediately apply to Devon's active whip if it matches
    if (this.player.vehicleId === vehicleId && !this.player.wrecked) {
      const mods = this.getActiveVehicleMods(vehicleId);
      const moddedSpec = applyVehicleModsToSpec(VEHICLES[vehicleId], mods);
      this.player.maxHp = moddedSpec.maxHp;
      this.player.hp = Math.min(moddedSpec.maxHp, this.player.hp + (modType === 'chassisArmor' ? 100 : 0));
      this.player.customBodyColor = mods?.customBodyColor;
      this.player.customRoofColor = mods?.customRoofColor;
      this.player.fireTimer = 0;
    }

    const labelMap: Record<VehicleModAction, string> = {
      respray: 'CUSTOM RESPRAY APPLIED!',
      chassisArmor: 'REINFORCED CHASSIS ARMOR (+100 HP)!',
      bulletproofTyres: 'BULLETPROOF TYRES FITTED!',
      stage2Turbo: 'STAGE-2 TURBO INSTALLED (+15% SPEED)!',
    };
    this.showToast(labelMap[modType], 'spray', 2.8);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public replayStoryMission(missionIndex: number): boolean {
    this.sound.unlock();
    if (this.sideMissions.isActive()) {
      this.sideMissions.abandon(this.getSideMissionCallbacks(), true);
    }
    const ok = this.story.replayMission(missionIndex, this.map, this.getStoryCallbacks());
    if (ok) {
      this.emitHudSnapshot();
    }
    return ok;
  }

  public triggerContextAction(): boolean {
    if (this.phase !== 'playing' || this.defeatDelayTimer > 0) return false;
    this.sound.unlock();
    unlockSpeechEngine();
    const handled = this.londonLife.triggerContextAction(
      this.foot.x,
      this.foot.y,
      this.foot.angle,
      this.mode,
      this.wantedStars,
      this.map,
      this.police,
      this.getLondonLifeCallbacks()
    );
    if (handled) {
      this.emitHudSnapshot();
    }
    return handled;
  }

  private checkWorldLineOfSight = (x1: number, y1: number, x2: number, y2: number): boolean => {
    return hasClearLineOfSight(x1, y1, x2, y2, this.map, this.viaductPiers);
  };

  private getPatrollingPoliceObservers(): Array<Pick<PoliceUnit, 'x' | 'y' | 'disabledTimer'>> {
    const observers: Array<Pick<PoliceUnit, 'x' | 'y' | 'disabledTimer'>> = [];
    for (let i = 0; i < this.police.length; i++) {
      observers.push(this.police[i]);
    }
    for (let i = 0; i < this.footEnemies.length; i++) {
      const fe = this.footEnemies[i];
      if ((fe.kind === 'officer' || fe.kind === 'swat') && fe.koTimer <= 0) {
        observers.push({ x: fe.x, y: fe.y, disabledTimer: 0 });
      }
    }
    for (let i = 0; i < this.microMobility.policeCyclists.length; i++) {
      const pc = this.microMobility.policeCyclists[i];
      observers.push({ x: pc.x, y: pc.y, disabledTimer: 0 });
    }
    return observers;
  }

  private handlePedestrianCrimeWitness(crimeX: number, crimeY: number, victimPedId?: number): void {
    if (this.isFinalePoliceDisabled()) return;
    const res = evaluatePedestrianCrimeWitness(
      crimeX,
      crimeY,
      this.getPatrollingPoliceObservers(),
      this.pedestrians,
      victimPedId,
      this.checkWorldLineOfSight
    );
    if (res.mode === 'police_witnessed') {
      this.extraHeat += 120;
      this.lastKnownPlayerX = crimeX;
      this.lastKnownPlayerY = crimeY;
      this.hasLastKnownPos = true;
      this.policeHasVisual = true;
      this.raiseWantedIfNeeded();
      if (this.wantedStars < 1) {
        this.wantedStars = 1;
        this.sound.playWantedUp();
      }
      this.showToast('MET OFFICER WITNESSED INCIDENT! +1★', 'heat', 2.6);
      speakLine('Met Police! Stop right there!', 'police', { urgent: true, mode: 'police_radio' });
    } else if (res.mode === 'civilian_calling') {
      this.showToast('WITNESS CALLING 999! INTIMIDATE OR BREAK LINE OF SIGHT (5s)', 'heat', 2.8);
      if (this.crowdScreamCooldown <= 0) {
        this.sound.playCrowdScream();
        this.crowdScreamCooldown = 3.2;
      }
    }
  }

  /**
   * Gang Rules — Rivals Don't Snitch:
   * Fighting or eliminating rival gang members NEVER directly adds Wanted Stars.
   * Police are ONLY alerted if an uninvolved civilian bystander or patrolling Met officer
   * has direct, unobstructed building-raycast line-of-sight within 480px.
   */
  private handleGangFightWitness(fightX: number, fightY: number): void {
    if (this.isFinalePoliceDisabled()) return;
    const res = evaluatePedestrianCrimeWitness(
      fightX,
      fightY,
      this.getPatrollingPoliceObservers(),
      this.pedestrians,
      undefined,
      this.checkWorldLineOfSight
    );
    if (res.mode === 'police_witnessed') {
      this.lastKnownPlayerX = fightX;
      this.lastKnownPlayerY = fightY;
      this.hasLastKnownPos = true;
      this.policeHasVisual = true;
      if (this.wantedStars < 1) {
        this.extraHeat = Math.max(this.extraHeat, 120);
        this.wantedStars = 1;
        if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
        this.sound.playWantedUp();
        this.showToast('PATROLLING MET OFFICER SPOTTED THE BRAWL! +1★', 'heat', 2.6);
        speakLine('Met Police! Drop the weapon right now!', 'police', { urgent: true, mode: 'police_radio' });
        this.emitHudSnapshot();
      }
    } else if (res.mode === 'civilian_calling') {
      this.showToast('BYSTANDER CALLING 999! INTIMIDATE OR BREAK LOS (5s)', 'heat', 2.6);
    }
  }

  /**
   * Lets Devon hop out of his car on foot at any time, climb back into his parked car,
   * or HIJACK any slow/stopped smart AI traffic vehicle (cabs, vans, box trucks, double-decker buses!).
   */
  public toggleExitEnterCar(): void {
    if (this.phase !== 'playing' || this.defeatDelayTimer > 0) return;
    this.sound.unlock();

    if (this.mode === 'driving') {
      this.exitCarToFoot(false);
    } else {
      if (this.foot.stunTimer > 0) {
        this.showToast('TASERED! TAP PUNCH / KICK TO BREAK FREE', 'heat', 1.6);
        return;
      }

      // Dismount currently ridden TfL bike, Lime scooter, delivery moped, or stolen Sur-Ron
      if (this.microMobility.isRiding()) {
        const prevKind = this.microMobility.dismountActiveRide(
          this.foot.x,
          this.foot.y,
          this.foot.angle
        );
        this.foot.vx *= 0.25;
        this.foot.vy *= 0.25;
        if (prevKind === 'tfl_bike' || prevKind === 'lime_scooter') {
          this.sound.playBikeBell();
        } else {
          this.sound.playCarDoor();
        }
        this.showToast('DISMOUNTED · ON FOOT', 'info', 1.5);
        this.emitHudSnapshot();
        return;
      }

      // Story Mission 4: allow stealing the parked B-Block getaway coupe with [E]
      if (this.story.tryEnterMissionVehicle(this.foot.x, this.foot.y, this.getStoryCallbacks())) {
        this.emitHudSnapshot();
        return;
      }

      const ownDist = this.player.wrecked
        ? Infinity
        : Math.hypot(this.foot.x - this.player.x, this.foot.y - this.player.y);
      const hijackTarget = findHijackableTrafficVehicle(this.foot.x, this.foot.y, this.traffic);
      const hijackDist = hijackTarget
        ? Math.hypot(this.foot.x - hijackTarget.x, this.foot.y - hijackTarget.y)
        : Infinity;
      const rideTarget = this.microMobility.findNearestRideTarget(this.foot.x, this.foot.y);
      const rideDist = rideTarget ? rideTarget.dist : Infinity;

      // Mount TfL bike, Lime scooter, stolen Sur-Ron, or jack a 125cc delivery moped if closest!
      if (
        rideTarget &&
        rideDist < hijackDist &&
        (ownDist > CAR_ENTER_RADIUS || rideDist < ownDist)
      ) {
        const res = this.microMobility.mountTarget(rideTarget);
        if (res.mounted) {
          this.foot.x = res.x;
          this.foot.y = res.y;
          this.foot.angle = res.angle;
          this.foot.vx = 0;
          this.foot.vy = 0;
          this.foot.attackType = 'none';
          this.foot.attackTimer = 0;
          if (res.jackedRider) {
            const ejectAng = res.angle + Math.PI / 2;
            const rx = res.x + Math.cos(ejectAng) * 24;
            const ry = res.y + Math.sin(ejectAng) * 24;
            this.footEnemies.push({
              id: this.nextEnemyId++,
              kind: 'fleeing_driver',
              weapon: 'fists',
              x: rx,
              y: ry,
              vx: Math.cos(ejectAng) * 150,
              vy: Math.sin(ejectAng) * 150,
              angle: ejectAng,
              hp: 40,
              maxHp: 40,
              radius: 11,
              homeX: rx,
              homeY: ry,
              aggro: false,
              walkCycle: 0,
              outfitColor: '#1f2937',
              accentColor: '#10b981',
              attackType: 'none',
              attackTimer: 0,
              attackWindup: 0,
              attackCooldown: 1,
              knockdownTimer: 0,
              hitFlashTimer: 0,
              taserAimTimer: 0,
              taserCooldown: 99,
              taserTargetX: rx,
              taserTargetY: ry,
              koTimer: 0,
              droppedCash: false,
              fleeTimer: 8.5,
            });
            this.sound.playDoorYank();
            this.showToast('JACKED 125CC DELIVERY MOPED · FILTER THROUGH TRAFFIC!', 'info', 2.4);
          } else if (res.kind === 'surron') {
            this.sound.playCarDoor();
            this.showToast('STOLE B-BLOCK SUR-RON · SILENT ELECTRIC TORQUE!', 'spray', 2.4);
          } else if (res.kind === 'tfl_bike') {
            this.sound.playBikeBell();
            this.showToast('RIDING TFL SANTANDER BIKE · WEAVE ESTATE BOLLARDS!', 'info', 2.2);
          } else {
            this.sound.playBikeBell();
            this.showToast('RIDING LIME E-SCOOTER · SILENT PAVEMENT CRUISE!', 'info', 2.2);
          }
          this.emitHudSnapshot();
          return;
        }
      }

      // Prioritize carjacking when standing beside a slow/stopped AI vehicle closer than own car (or own car wrecked)
      if (hijackTarget && (ownDist > CAR_ENTER_RADIUS || hijackDist < ownDist)) {
        this.doorPulloutCooldown = 2.2;
        this.hijackTrafficVehicle(hijackTarget);
        return;
      }

      // Allow hijacking a parked B-Block Estate Hangout car if Devon walks right up to it!
      const hangoutCar = this.microMobility.findNearestHangoutCar(this.foot.x, this.foot.y, 88);
      if (hangoutCar && (ownDist > CAR_ENTER_RADIUS || Math.hypot(hangoutCar.x - this.foot.x, hangoutCar.y - this.foot.y) < ownDist)) {
        const stolen = this.microMobility.stealHangoutCar(hangoutCar.id);
        if (stolen) {
          this.clearInputs();
          this.mode = 'driving';
          this.doorPulloutCooldown = 2.2;
          this.foot.vx = 0;
          this.foot.vy = 0;
          this.player = {
            x: stolen.x,
            y: stolen.y,
            vx: 0,
            vy: 0,
            angle: stolen.angle,
            angularVel: 0,
            speed: 0,
            lateralSpeed: 0,
            drifting: false,
            hp: 135,
            maxHp: 135,
            vehicleId: 'bmw1',
            customBodyColor: stolen.bodyColor,
            customRoofColor: stolen.roofColor,
            busRoute: undefined,
            underArch: isUnderRailwayArch(stolen.x, stolen.y, this.map.viaduct),
            hitFlashTimer: 0.08,
            invulnTimer: 0.4,
            wrecked: false,
            hazardTimer: 0,
            deliveryFlashTimer: 0.4,
          };
          // Alert the chilling hangout group immediately when Devon steals their whip!
          if (this.microMobility.activeHangout) {
            this.alertEstateHangoutGroup(this.microMobility.activeHangout.id);
          }
          this.sound.playCarDoor();
          this.showToast('STOLE B-BLOCK ESTATE WHIP! FLOOR IT!', 'heat', 2.6);
          this.emitHudSnapshot();
          return;
        }
      }

      // Allow hijacking an abandoned Met Police Cruiser or empty B-Block Chase Car left idling with doors open!
      const abandonedChase = this.findNearestAbandonedChaseCar(this.foot.x, this.foot.y, CAR_ENTER_RADIUS);
      if (
        abandonedChase &&
        (ownDist > CAR_ENTER_RADIUS || abandonedChase.dist < ownDist)
      ) {
        this.hijackAbandonedChaseCar(abandonedChase);
        return;
      }

      if (this.player.wrecked) {
        this.showToast('CAR WRECKED · HIJACK TRAFFIC, RIDE A BIKE OR CALL WHIPZ', 'heat', 2.4);
        return;
      }
      if (ownDist <= CAR_ENTER_RADIUS) {
        this.clearInputs();
        this.mode = 'driving';
        this.doorPulloutCooldown = 2.2;
        this.foot.vx = 0;
        this.foot.vy = 0;
        this.foot.attackType = 'none';
        this.foot.attackTimer = 0;
        this.player.hazardTimer = 0;
        this.player.leftDoorOpen = 1;
        this.player.leftDoorTarget = 0;
        this.player.doorAutoCloseTimer = 0;
        this.bustedTimer = Math.max(0, this.bustedTimer * 0.5);
        this.sound.playCarDoor();
        this.showToast(`BACK IN ${getVehicleSpec(this.player.vehicleId).name.toUpperCase()}`, 'info', 1.6);
        this.emitHudSnapshot();
      } else {
        this.showToast('WALK CLOSER TO A VEHICLE, BIKE OR SCOOTER TO RIDE', 'info', 1.6);
      }
    }
  }

  private findNearestAbandonedChaseCar(
    x: number,
    y: number,
    maxDist = CAR_ENTER_RADIUS
  ):
    | { kind: 'police'; unit: PoliceUnit; dist: number; label: string }
    | { kind: 'rival'; car: RivalCar; dist: number; label: string }
    | null {
    let best:
      | { kind: 'police'; unit: PoliceUnit; dist: number; label: string }
      | { kind: 'rival'; car: RivalCar; dist: number; label: string }
      | null = null;
    for (let i = 0; i < this.police.length; i++) {
      const cop = this.police[i];
      if (!cop.abandoned || cop.disabledTimer > 0) continue;
      const d = Math.hypot(cop.x - x, cop.y - y);
      if (d <= maxDist && (!best || d < best.dist)) {
        const label =
          cop.archetype === 'swat_suv'
            ? 'SWAT Armed SUV'
            : cop.archetype === 'carrier'
            ? 'Met Carrier Van'
            : 'Met Police Cruiser';
        best = { kind: 'police', unit: cop, dist: d, label };
      }
    }
    for (let i = 0; i < this.rivalCars.length; i++) {
      const rc = this.rivalCars[i];
      if (!rc.abandoned || rc.disabledTimer > 0) continue;
      const d = Math.hypot(rc.x - x, rc.y - y);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = { kind: 'rival', car: rc, dist: d, label: 'B-Block Chase Whip' };
      }
    }
    return best;
  }

  private hijackAbandonedChaseCar(
    target:
      | { kind: 'police'; unit: PoliceUnit; dist: number; label: string }
      | { kind: 'rival'; car: RivalCar; dist: number; label: string }
  ): void {
    this.clearInputs();
    this.mode = 'driving';
    this.doorPulloutCooldown = 2.2;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.foot.attackType = 'none';
    this.foot.attackTimer = 0;

    if (target.kind === 'police') {
      const cop = target.unit;
      const idx = this.police.findIndex((c) => c.id === cop.id);
      if (idx >= 0) this.police.splice(idx, 1);
      const vehicleId: PlayableVehicleId =
        cop.archetype === 'carrier'
          ? 'ai_delivery_van'
          : cop.archetype === 'swat_suv' || cop.archetype === 'tactical'
          ? 'gwagon'
          : 'bmw1';
      this.player = {
        x: cop.x,
        y: cop.y,
        vx: 0,
        vy: 0,
        angle: cop.angle,
        angularVel: 0,
        speed: 0,
        lateralSpeed: 0,
        drifting: false,
        hp: Math.max(85, Math.round(cop.hp)),
        maxHp: Math.max(120, Math.round(cop.maxHp)),
        vehicleId,
        customBodyColor: cop.archetype === 'swat_suv' ? '#0f172a' : '#f8fafc',
        customRoofColor: cop.archetype === 'swat_suv' ? '#1e293b' : '#1d4ed8',
        busRoute: undefined,
        underArch: isUnderRailwayArch(cop.x, cop.y, this.map.viaduct),
        hitFlashTimer: 0.08,
        invulnTimer: 0.4,
        wrecked: false,
        hazardTimer: 0,
        deliveryFlashTimer: 0.4,
      };
      this.sound.playCarDoor();
      this.showToast(`JACKED ${target.label.toUpperCase()} MID-CHASE!`, 'heat', 2.5);
    } else {
      const rc = target.car;
      const idx = this.rivalCars.findIndex((c) => c.id === rc.id);
      if (idx >= 0) this.rivalCars.splice(idx, 1);
      this.player = {
        x: rc.x,
        y: rc.y,
        vx: 0,
        vy: 0,
        angle: rc.angle,
        angularVel: 0,
        speed: 0,
        lateralSpeed: 0,
        drifting: false,
        hp: Math.max(85, Math.round(rc.hp)),
        maxHp: Math.max(135, Math.round(rc.maxHp)),
        vehicleId: 'bmw1',
        customBodyColor: rc.bodyColor,
        customRoofColor: rc.roofColor,
        busRoute: undefined,
        underArch: isUnderRailwayArch(rc.x, rc.y, this.map.viaduct),
        hitFlashTimer: 0.08,
        invulnTimer: 0.4,
        wrecked: false,
        hazardTimer: 0,
        deliveryFlashTimer: 0.4,
      };
      this.sound.playCarDoor();
      this.showToast('JACKED EMPTY B-BLOCK CHASE WHIP · FLOOR IT!', 'heat', 2.5);
    }
    this.emitHudSnapshot();
  }

  private hijackTrafficVehicle(tv: TrafficVehicle): void {
    const idx = this.traffic.findIndex((t) => t.id === tv.id);
    if (idx >= 0) {
      this.traffic.splice(idx, 1);
    }

    const playableId = `ai_${tv.kind}` as PlayableVehicleId;
    const spec = getVehicleSpec(playableId);

    // Pull civilian driver out onto the road so they flee in panic!
    const ejectAngle = tv.angle + Math.PI / 2;
    const driverX = tv.x + Math.cos(ejectAngle) * (tv.width * 0.5 + 16);
    const driverY = tv.y + Math.sin(ejectAngle) * (tv.width * 0.5 + 16);
    this.footEnemies.push({
      id: this.nextEnemyId++,
      kind: 'fleeing_driver',
      weapon: 'fists',
      x: driverX,
      y: driverY,
      vx: Math.cos(ejectAngle) * 140,
      vy: Math.sin(ejectAngle) * 140,
      angle: ejectAngle,
      hp: 40,
      maxHp: 40,
      radius: 11,
      homeX: driverX,
      homeY: driverY,
      aggro: false,
      walkCycle: 0,
      outfitColor: '#475569',
      accentColor: '#cbd5e1',
      attackType: 'none',
      attackTimer: 0,
      attackWindup: 0,
      attackCooldown: 1,
      knockdownTimer: 0,
      hitFlashTimer: 0,
      taserAimTimer: 0,
      taserCooldown: 99,
      taserTargetX: driverX,
      taserTargetY: driverY,
      koTimer: 0,
      droppedCash: false,
      fleeTimer: 8.5,
    });

    this.clearInputs();
    this.mode = 'driving';
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.foot.attackType = 'none';
    this.foot.attackTimer = 0;

    this.player = {
      x: tv.x,
      y: tv.y,
      vx: tv.vx * 0.35,
      vy: tv.vy * 0.35,
      angle: tv.angle,
      angularVel: 0,
      speed: Math.hypot(tv.vx, tv.vy) * 0.35,
      lateralSpeed: 0,
      drifting: false,
      hp: tv.hp,
      maxHp: tv.maxHp,
      vehicleId: playableId,
      customBodyColor: tv.bodyColor,
      customRoofColor: tv.roofColor,
      busRoute: tv.busRoute,
      underArch: isUnderRailwayArch(tv.x, tv.y, this.map.viaduct),
      hitFlashTimer: 0.08,
      invulnTimer: 0.4,
      wrecked: false,
      hazardTimer: 0,
      deliveryFlashTimer: 0.45,
      smashDamage: tv.smashDamage
        ? { ...tv.smashDamage, tippedOnSide: false }
        : createEmptySmashDamage(),
    };

    // Check if any Met Police unit or officer witnessed the carjacking -> +1★!
    const copWitnessed =
      this.police.some(
        (c) => c.disabledTimer <= 0 && Math.hypot(c.x - tv.x, c.y - tv.y) < 480
      ) ||
      this.footEnemies.some(
        (e) => e.kind === 'officer' && e.koTimer <= 0 && Math.hypot(e.x - tv.x, e.y - tv.y) < 420
      );

    this.sound.playCarDoor();
    if (copWitnessed && !this.isFinalePoliceDisabled()) {
      this.extraHeat += 280;
      this.wantedStars = Math.min(4, Math.max(this.wantedStars + 1, 1));
      if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
      this.sound.playWantedUp();
      if (this.wantedStars >= 3) this.spawnRoadblocks();
      this.showToast(`HIJACKED ${spec.name.toUpperCase()} · MET WITNESSED (+1★)!`, 'heat', 2.8);
    } else {
      this.showToast(
        spec.tooBigForSpray
          ? `HIJACKED ${spec.name.toUpperCase()} · HEAVY RAMMER (TOO BIG FOR LOCK-UP)`
          : `HIJACKED ${spec.name.toUpperCase()}!`,
        'info',
        2.5
      );
    }
    this.emitHudSnapshot();
  }

  private exitCarToFoot(fromWreck: boolean): void {
    this.clearInputs();
    const spec = getVehicleSpec(this.player.vehicleId);
    const sideAngle = this.player.angle - Math.PI / 2;
    const offset = spec.width * 0.5 + 18;
    const spawnX = this.player.x + Math.cos(sideAngle) * offset;
    const spawnY = this.player.y + Math.sin(sideAngle) * offset;

    this.mode = 'onfoot';
    this.foot.x = spawnX;
    this.foot.y = spawnY;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.foot.angle = this.player.angle;
    this.foot.attackType = 'none';
    this.foot.attackTimer = 0;
    this.foot.attackCooldown = 0;
    this.foot.stunTimer = 0;

    if (fromWreck) {
      this.foot.hp = AUTO_EJECT_FOOT_HP;
      this.foot.invulnTimer = 1.25;
      this.player.wrecked = true;
      this.player.hazardTimer = 0;
      this.player.leftDoorTarget = 1;
      this.player.doorAutoCloseTimer = 999;
      this.player.vx *= 0.2;
      this.player.vy *= 0.2;
      this.player.speed = 0;
      this.shakeTrauma = 0.95;
      this.spawnParticles(this.player.x, this.player.y, 34, '#f97316', 60, 240, 5, 13, 0.35, 0.85);
      this.spawnParticles(this.player.x, this.player.y, 18, '#fef08a', 40, 170, 3, 7, 0.2, 0.5);
      this.showToast('CAR WRECKED! ORDER A WHIP ON PHONE OR RUN TO SPRAY BAY', 'heat', 3.4);
    } else {
      this.player.vx *= 0.35;
      this.player.vy *= 0.35;
      this.player.leftDoorTarget = 1;
      this.player.doorAutoCloseTimer = 1.35;
      this.sound.playCarDoor();
      this.showToast('ON FOOT · PUNCH (J) · KICK (K) · SPRINT (SHIFT)', 'info', 2.4);
    }

    // Push Devon clear of any adjacent wall or kerb building
    resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
    this.emitHudSnapshot();
  }

  /**
   * Launches Devon out through the shattered front windscreen after a severe high-speed frontal car smash!
   */
  private ejectDevonThroughWindshield(
    frontalImpactSpeedPx: number,
    impactStrength: number
  ): boolean {
    if (this.mode !== 'driving') return false;
    const spec = getVehicleSpec(this.player.vehicleId);
    const evalRes = evaluateWindshieldEjection({
      vehicleId: this.player.vehicleId,
      zone: 'front',
      frontalImpactSpeedPx,
      impactStrength,
      carX: this.player.x,
      carY: this.player.y,
      carAngle: this.player.angle,
      carLength: spec.length,
      currentHp: this.foot.hp,
    });
    if (!evalRes.eject) return false;

    const dmg = this.player.smashDamage ?? createEmptySmashDamage();
    dmg.front = Math.min(1, Math.max(dmg.front, 0.78));
    dmg.windshieldCrack = 1;
    dmg.windshieldShattered = true;
    dmg.headlightLeftBroken = true;
    dmg.headlightRightBroken = true;
    this.player.smashDamage = dmg;

    this.clearInputs();
    this.mode = 'onfoot';
    this.foot.x = evalRes.spawnX;
    this.foot.y = evalRes.spawnY;
    this.foot.angle = this.player.angle;
    this.foot.attackType = 'none';
    this.foot.attackTimer = 0;
    this.foot.attackCooldown = 0;
    this.foot.stunTimer = 0;
    this.foot.invulnTimer = 0;

    // Car slams to a smoking crunching stop with hazards on
    this.player.vx *= 0.16;
    this.player.vy *= 0.16;
    this.player.speed = Math.hypot(this.player.vx, this.player.vy);
    this.player.hazardTimer = 6.5;

    // Spray glistening broken windscreen glass shards straight out of the nose
    const cos = Math.cos(this.player.angle);
    const sin = Math.sin(this.player.angle);
    const glassX = this.player.x + cos * (spec.length * 0.34);
    const glassY = this.player.y + sin * (spec.length * 0.34);
    this.spawnParticles(glassX, glassY, 26, '#e0f2fe', 90, 290, 2, 5.2, 0.22, 0.62);
    this.spawnParticles(glassX, glassY, 14, '#7dd3fc', 70, 230, 1.8, 4.2, 0.2, 0.52);

    this.sound.playWindshieldShatter();
    this.sound.playCarCrashCrunch(1.0);
    this.shakeTrauma = 0.96;
    this.hitstopTimer = 0.045;

    resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
    this.knockDownDevon(evalRes.launchVx, evalRes.launchVy, evalRes.knockdownDuration);
    this.damageDevonOnFoot(evalRes.hpDamage);
    this.showToast('CRASH IMPACT! EJECTED THROUGH WINDSHIELD!', 'heat', 3.4);
    this.emitHudSnapshot();
    return true;
  }

  /**
   * Throws Devon off his bicycle, e-bike, Lime scooter, delivery moped, Sur-Ron, or hijacked moped on crash!
   */
  private throwDevonOffTwoWheeler(
    pushNx: number,
    pushNy: number,
    bikeSpeedPx: number,
    closingSpeedPx: number,
    isStruckByCar: boolean,
    contactX?: number,
    contactY?: number
  ): boolean {
    const ridingMicro = this.mode === 'onfoot' && this.microMobility.isRiding();
    const ridingEbike = this.mode === 'onfoot' && this.londonLife.isRidingEbike();
    const ridingTrafficMoped = this.mode === 'driving' && this.player.vehicleId === 'ai_moped';
    if (!ridingMicro && !ridingEbike && !ridingTrafficMoped) return false;

    const riderX = ridingTrafficMoped ? this.player.x : this.foot.x;
    const riderY = ridingTrafficMoped ? this.player.y : this.foot.y;
    const riderVx = ridingTrafficMoped ? this.player.vx : this.foot.vx;
    const riderVy = ridingTrafficMoped ? this.player.vy : this.foot.vy;
    const riderAngle = ridingTrafficMoped ? this.player.angle : this.foot.angle;

    const fall = evaluateBikeCrashFallOff({
      bikeSpeedPx,
      closingSpeedPx,
      isStruckByCar,
      riderAngle,
      riderVx,
      riderVy,
      pushNormalX: pushNx,
      pushNormalY: pushNy,
      currentHp: this.foot.hp,
    });
    if (!fall.fallOff) return false;

    const relX = (contactX ?? riderX - pushNx * 12) - riderX;
    const relY = (contactY ?? riderY - pushNy * 12) - riderY;
    const strength = Math.min(1, Math.max(0.32, closingSpeedPx / 250));

    if (ridingMicro) {
      this.microMobility.crashEjectActiveRide(
        this.foot.x,
        this.foot.y,
        this.foot.angle,
        fall.bikeSkidVx,
        fall.bikeSkidVy,
        fall.bikeTipDir,
        strength,
        relX,
        relY
      );
    } else if (ridingEbike) {
      this.londonLife.dismountEbike(
        this.foot.x + fall.bikeSkidVx * 0.12,
        this.foot.y + fall.bikeSkidVy * 0.12,
        this.foot.angle + fall.bikeTipDir * 0.65
      );
    } else if (ridingTrafficMoped) {
      this.clearInputs();
      this.mode = 'onfoot';
      this.foot.x = this.player.x + pushNx * 10;
      this.foot.y = this.player.y + pushNy * 10;
      this.foot.angle = this.player.angle;
      this.player.vx = fall.bikeSkidVx;
      this.player.vy = fall.bikeSkidVy;
      this.player.speed = Math.hypot(this.player.vx, this.player.vy);
      const smash = applyDirectionalSmashDamage(
        this.player.smashDamage,
        this.player.angle,
        relX,
        relY,
        strength,
        { isBike: true, length: 30, width: 14 }
      );
      smash.damage.tippedOnSide = true;
      smash.damage.tippedSideDir = fall.bikeTipDir;
      this.player.smashDamage = smash.damage;
    }

    this.sound.playBikeCrash(strength);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
    this.spawnParticles(riderX, riderY, 14, '#fde047', 50, 195, 2, 4.5, 0.16, 0.42);
    this.spawnParticles(riderX, riderY, 8, '#cbd5e1', 35, 130, 2, 4, 0.16, 0.36);

    resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
    this.knockDownDevon(fall.launchVx, fall.launchVy, fall.knockdownDuration);
    this.damageDevonOnFoot(fall.hpDamage);
    this.showToast('CRASH! THROWN OFF BIKE!', 'heat', 2.4);
    this.emitHudSnapshot();
    return true;
  }

  /**
   * Applies localized directional smash deformation to Devon's vehicle and triggers
   * high-speed windshield ejection (cars) or crash fall-off (hijacked mopeds).
   */
  private applyPlayerCarSmashImpact(
    contactX: number,
    contactY: number,
    intensity: number,
    frontalClosingSpeedPx: number,
    pushNx: number,
    pushNy: number
  ): void {
    const spec = getVehicleSpec(this.player.vehicleId);
    const isMoped = this.player.vehicleId === 'ai_moped';
    const smash = applyDirectionalSmashDamage(
      this.player.smashDamage,
      this.player.angle,
      contactX - this.player.x,
      contactY - this.player.y,
      intensity,
      { isBike: isMoped, length: spec.length, width: spec.width }
    );
    this.player.smashDamage = smash.damage;

    if (smash.newlyShatteredWindshield && !isMoped) {
      this.sound.playWindshieldShatter();
      const cos = Math.cos(this.player.angle);
      const sin = Math.sin(this.player.angle);
      this.spawnParticles(
        this.player.x + cos * (spec.length * 0.34),
        this.player.y + sin * (spec.length * 0.34),
        18,
        '#e0f2fe',
        75,
        240,
        1.8,
        4.6,
        0.18,
        0.5
      );
    }

    if (isMoped) {
      this.throwDevonOffTwoWheeler(
        pushNx,
        pushNy,
        frontalClosingSpeedPx,
        Math.max(frontalClosingSpeedPx, intensity * 260),
        false,
        contactX,
        contactY
      );
      return;
    }

    if (smash.zone === 'front') {
      this.ejectDevonThroughWindshield(frontalClosingSpeedPx, intensity);
    }
  }

  private getMicroMobilityCallbacks(): MicroMobilityStepCallbacks {
    return {
      onDamageDevonOnFoot: (amount, source) => this.damageDevonOnFoot(amount, source),
      onDamageDevonCar: (amount, impactStrength) => this.damageCar(amount, impactStrength),
      onFireEnemyBullet: (x, y, angle, range, damage, carDamage, color, source) =>
        this.fireEnemyBullet(x, y, angle, range, damage, carDamage, color, source),
      onSpawnParticles: (x, y, count, color, minSpeed, maxSpeed, minSize, maxSize, minLife, maxLife) =>
        this.spawnParticles(x, y, count, color, minSpeed, maxSpeed, minSize, maxSize, minLife, maxLife),
      onToast: (text, tone, duration) => this.showToast(text, tone, duration),
      onPlayImpact: (intensity) => this.sound.playImpact(intensity),
      onPlaySlash: () => this.sound.playPunch(true),
      onPlayGunshot: () => this.sound.playEnemyPistolShot(),
      onPlayBikeBell: () => this.sound.playBikeBell(),
      onPinningTick: () => {
        if (this.mode === 'onfoot' && this.wantedStars > 0) {
          this.policePinTimer = Math.min(2.5, this.policePinTimer + 0.04);
        }
      },
      onTriggerDoorPullout: (attackerKind, attackerX, attackerY) =>
        this.triggerCarDoorPullout(attackerKind, attackerX, attackerY),
      onSpawnEstateHangoutCrew: (groupId, estateName, _centerX, _centerY, memberSpots) => {
        for (let m = 0; m < memberSpots.length; m++) {
          const spot = memberSpots[m];
          const rival = this.createAmbientRivalAt(
            spot.x,
            spot.y,
            spot.angle,
            groupId + m * 17
          );
          rival.hangoutGroupId = groupId;
          rival.hangoutAnchorX = spot.x;
          rival.hangoutAnchorY = spot.y;
          rival.aggro = false;
          if (m === 0) {
            rival.chatText = pickEnemySpotLine('hangout_chill', groupId + m);
            rival.chatTimer = 4.2;
          }
          resolveWorldCollisions(rival, rival.radius, this.map, this.viaductPiers, true);
          this.footEnemies.push(rival);
        }
        this.showToast(`B-BLOCK CREW CHILLING ON ${estateName.toUpperCase()}`, 'info', 2.4);
      },
      onDespawnEstateHangoutCrew: (groupId) => {
        for (let i = this.footEnemies.length - 1; i >= 0; i--) {
          if (this.footEnemies[i].hangoutGroupId === groupId) {
            this.footEnemies.splice(i, 1);
          }
        }
      },
    };
  }

  private alertEstateHangoutGroup(groupId: number): void {
    if (this.microMobility.activeHangout?.id === groupId) {
      this.microMobility.activeHangout.alerted = true;
    }
    let idx = 0;
    for (let i = 0; i < this.footEnemies.length; i++) {
      const m = this.footEnemies[i];
      if (m.hangoutGroupId !== groupId || m.koTimer > 0) continue;
      const wasCalm = !m.aggro;
      m.aggro = true;
      m.pursuitTimer = RIVAL_PURSUIT_DURATION_SEC;
      if (wasCalm && idx < 2) {
        const line = pickEnemySpotLine('hangout_alert', m.id + Math.floor(this.simTime) + idx);
        m.chatText = line;
        m.chatTimer = 3.5;
        m.spotShoutCooldown = 8;
        if (idx === 0) {
          speakLine(line, 'gang', false);
        }
      }
      idx++;
    }
  }

  /**
   * GTA-style car door pull-out: angry civilians, B-Block rivals, or Met Police officers/cyclists
   * yank Devon out of slow-moving (< 10 MPH) or stopped cars with a swinging door animation,
   * spoken UK callout, and brief 0.6s stumble onto the tarmac.
   */
  private triggerCarDoorPullout(
    attackerKind: 'road_rage' | 'rival' | 'police',
    attackerX: number,
    attackerY: number,
    attackerEnemy?: FootEnemy
  ): boolean {
    if (
      this.phase !== 'playing' ||
      this.mode !== 'driving' ||
      this.defeatDelayTimer > 0 ||
      this.arrestOverlay !== null ||
      this.doorPulloutCooldown > 0 ||
      this.player.speed >= DOOR_PULLOUT_MAX_SPEED_PX
    ) {
      return false;
    }

    this.doorPulloutCooldown = 3.2;
    this.clearInputs();

    const spec = getVehicleSpec(this.player.vehicleId);
    const sideAngle = this.player.angle - Math.PI / 2;
    const offset = spec.width * 0.5 + 22;
    const ejectX = this.player.x + Math.cos(sideAngle) * offset;
    const ejectY = this.player.y + Math.sin(sideAngle) * offset;

    this.mode = 'onfoot';
    this.foot.x = ejectX;
    this.foot.y = ejectY;
    this.foot.vx = Math.cos(sideAngle) * 145;
    this.foot.vy = Math.sin(sideAngle) * 145;
    this.foot.angle = Math.atan2(attackerY - ejectY, attackerX - ejectX);
    this.foot.attackType = 'none';
    this.foot.attackTimer = 0;
    this.foot.attackCooldown = 0.25;
    this.foot.stunTimer = 0;
    this.foot.stumbleTimer = DOOR_PULLOUT_STUMBLE_SECONDS;
    this.foot.hitFlashTimer = 0.22;

    this.player.vx *= 0.15;
    this.player.vy *= 0.15;
    this.player.speed = Math.hypot(this.player.vx, this.player.vy);

    resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);

    this.microMobility.startDoorPulloutAnim(
      this.player.x,
      this.player.y,
      this.player.angle,
      attackerKind,
      -1
    );
    this.sound.playDoorYank();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
    this.spawnParticles(ejectX, ejectY, 12, '#cbd5e1', 35, 130, 2, 5, 0.18, 0.42);

    const lines = PULLOUT_LINES[attackerKind];
    const line = lines[Math.floor(Math.random() * lines.length)];
    speakLine(
      line,
      attackerKind === 'police' ? 'police' : attackerKind === 'rival' ? 'gang' : 'civilian',
      true
    );

    if (attackerKind === 'road_rage') {
      // Spawn an angry fist-swinging road-rage civilian right beside the open door!
      this.footEnemies.push({
        id: this.nextEnemyId++,
        kind: 'rival',
        weapon: 'fists',
        x: attackerX,
        y: attackerY,
        vx: 0,
        vy: 0,
        angle: Math.atan2(this.foot.y - attackerY, this.foot.x - attackerX),
        hp: 65,
        maxHp: 65,
        radius: 12,
        homeX: attackerX,
        homeY: attackerY,
        aggro: true,
        walkCycle: 0,
        outfitColor: '#334155',
        accentColor: '#f59e0b',
        attackType: 'none',
        attackTimer: 0,
        attackWindup: 0.28,
        attackCooldown: 0.4,
        knockdownTimer: 0,
        hitFlashTimer: 0,
        taserAimTimer: 0,
        taserCooldown: 99,
        taserTargetX: this.foot.x,
        taserTargetY: this.foot.y,
        koTimer: 0,
        droppedCash: false,
        isAmbientRival: true,
        isRoadRage: true,
        pulloutCooldown: 6,
      });
      this.showToast('ROAD RAGE! DRAGGED OUT OF YOUR CAR!', 'heat', 2.4);
    } else if (attackerKind === 'rival') {
      if (attackerEnemy) {
        attackerEnemy.aggro = true;
        attackerEnemy.pulloutCooldown = 6;
        attackerEnemy.attackWindup = 0.28;
        // B-Block rivals may try to jump in and steal Devon's car if he doesn't stop them!
        if (!this.player.wrecked && Math.random() < 0.55) {
          attackerEnemy.stealingCar = true;
          attackerEnemy.stealTimer = 2.6;
          this.showToast('B-BLOCK YANKED YOU OUT · STOP THEM STEALING YOUR WHIP!', 'heat', 2.8);
        } else {
          this.showToast('B-BLOCK DRAGGED YOU OUT OF THE CAR!', 'heat', 2.4);
        }
      } else {
        this.showToast('B-BLOCK DRAGGED YOU OUT OF THE CAR!', 'heat', 2.4);
      }
    } else {
      // Police immediately start arrest/Taser grapple!
      if (attackerEnemy) {
        attackerEnemy.pulloutCooldown = 6;
      }
      this.policePinTimer = Math.max(this.policePinTimer, 1.15);
      this.bustedTimer = Math.min(0.85, this.policePinTimer / 2.5);
      this.showToast('MET POLICE PULLED YOU OUT · BREAK AWAY OR GET NICKED!', 'heat', 2.6);
    }

    this.emitHudSnapshot();
    return true;
  }

  /**
   * Triggers Devon's Punch / Machete Slash or Kick melee attack (or breaks free early if Tasered!).
   */
  public triggerMelee(type: Exclude<MeleeAttackType, 'none'>): void {
    if (this.phase === 'playing' && this.activeInterior !== null) {
      this.sound.unlock();
      this.interiorAttackQueued = true;
      return;
    }
    if (
      this.phase !== 'playing' ||
      this.mode !== 'onfoot' ||
      this.defeatDelayTimer > 0 ||
      this.arrestOverlay !== null ||
      this.pryTillTarget !== null ||
      this.foot.knockdownState === 'knocked_down' ||
      this.foot.knockdownState === 'getting_up'
    ) {
      return;
    }
    this.sound.unlock();

    // Rapidly tapping Punch or Kick breaks free from Met Police Taser stun early!
    if (this.foot.stunTimer > 0) {
      this.foot.stunTimer = applyTaserBreakFreeTap(this.foot.stunTimer);
      this.spawnParticles(this.foot.x, this.foot.y, 7, '#38bdf8', 45, 140, 2, 4.5, 0.14, 0.32);
      if (this.foot.stunTimer <= 0) {
        this.sound.playPunch(true);
        this.showToast('BROKE FREE FROM TASER!', 'spray', 1.8);
      } else {
        this.sound.playPunch(false);
      }
      this.emitHudSnapshot();
      return;
    }

    if (this.foot.attackCooldown > 0 || (this.foot.reboundStaggerTimer ?? 0) > 0) return;

    const stats = MELEE_STATS[type];
    const activeBlade = type === 'punch' ? this.foot.equippedMachete : null;
    const bladeSpec = activeBlade ? MACHETES[activeBlade] : null;

    // Smart Auto-Face / Lock-On Assist so fighting feels crisp and effortless on joystick or keyboard!
    const lockRange = bladeSpec?.isFirearm ? (bladeSpec.fireRange ?? 360) : 165;
    let nearestTargetX: number | null = null;
    let nearestTargetY: number | null = null;
    let nearestTargetDist = lockRange;
    for (let i = 0; i < this.footEnemies.length; i++) {
      const e = this.footEnemies[i];
      if (e.koTimer > 0) continue;
      const d = Math.hypot(e.x - this.foot.x, e.y - this.foot.y);
      if (d < nearestTargetDist) {
        nearestTargetDist = d;
        nearestTargetX = e.x;
        nearestTargetY = e.y;
      }
    }
    for (let i = 0; i < this.microMobility.surronRivals.length; i++) {
      const sr = this.microMobility.surronRivals[i];
      const d = Math.hypot(sr.x - this.foot.x, sr.y - this.foot.y);
      if (d < nearestTargetDist) {
        nearestTargetDist = d;
        nearestTargetX = sr.x;
        nearestTargetY = sr.y;
      }
    }
    if (nearestTargetX !== null && nearestTargetY !== null) {
      this.foot.angle = Math.atan2(nearestTargetY - this.foot.y, nearestTargetX - this.foot.x);
    }

    // Concealed weapon draw (0.18s waistband pull + metallic shing SFX) when entering combat!
    if (this.foot.equippedMachete !== null || Boolean(this.save.hasCrowbar)) {
      if (triggerWeaponDraw(this.foot, true)) {
        this.sound.playBladeDraw();
      }
    }

    // === UNDERGROUND ARMS FIREARMS (SCARCE AMMO + HEAVY KNOCKBACK FLOOR LAUNCHES) ===
    if (bladeSpec?.isFirearm) {
      const firearmKey = bladeSpec.id as FirearmId;
      const currentAmmo = Math.max(0, Math.floor(this.save.firearmAmmo?.[firearmKey] ?? 0));
      if (currentAmmo <= 0) {
        this.foot.attackCooldown = 0.35;
        this.sound.playShotgunPump();
        this.showToast(
          `OUT OF ${firearmKey === 'shotgun' ? 'SHOTGUN SHELLS' : 'HANDGUN ROUNDS'}! BUY AMMO AT IRONWORKS CONTAINER 09`,
          'heat',
          2.4
        );
        this.emitHudSnapshot();
        return;
      }
      this.save.firearmAmmo = {
        ...(this.save.firearmAmmo ?? {}),
        [firearmKey]: currentAmmo - 1,
      };
      persistSaveData(this.save);

      this.foot.attackType = 'punch';
      this.foot.attackTimer = bladeSpec.id === 'shotgun' ? 0.3 : 0.18;
      this.foot.attackDuration = this.foot.attackTimer;
      this.foot.attackCooldown = bladeSpec.cooldown;
      this.foot.attackDidHit = false;

      // Recoil kickback & camera shake
      const recoil = bladeSpec.id === 'shotgun' ? 95 : 42;
      this.foot.vx -= Math.cos(this.foot.angle) * recoil;
      this.foot.vy -= Math.sin(this.foot.angle) * recoil;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (bladeSpec.id === 'shotgun' ? 0.36 : 0.18));

      if (bladeSpec.id === 'shotgun') {
        this.sound.playShotgunBlast();
      } else {
        this.sound.playPistolShot();
      }

      const muzzleX = this.foot.x + Math.cos(this.foot.angle) * 24;
      const muzzleY = this.foot.y + Math.sin(this.foot.angle) * 24;
      this.spawnParticles(
        muzzleX,
        muzzleY,
        bladeSpec.id === 'shotgun' ? 12 : 6,
        '#fbbf24',
        70,
        220,
        2.5,
        5.5,
        0.08,
        0.22
      );

      const pellets = bladeSpec.pellets ?? 1;
      const spread = bladeSpec.spreadAngle ?? 0.04;
      const maxRange = bladeSpec.fireRange ?? 280;
      let hitTarget = false;
      let hitPoliceOrCivilian = false;

      for (let p = 0; p < pellets; p++) {
        const frac = pellets === 1 ? 0 : p / (pellets - 1) - 0.5;
        const jitter = (Math.random() - 0.5) * 0.045;
        const rayAng = this.foot.angle + frac * spread + jitter;
        const dx = Math.cos(rayAng);
        const dy = Math.sin(rayAng);

        let bestDist = maxRange;
        let hitEnemy: FootEnemy | null = null;
        let hitCopCar: PoliceUnit | null = null;
        let hitTraffic: TrafficVehicle | null = null;
        let hitRivalCar: RivalCar | null = null;

        // Check foot enemy intersections along ray
        for (const e of this.footEnemies) {
          if (e.koTimer > 0) continue;
          const rx = e.x - muzzleX;
          const ry = e.y - muzzleY;
          const proj = rx * dx + ry * dy;
          if (proj < 0 || proj > bestDist) continue;
          const perpSq = rx * rx + ry * ry - proj * proj;
          const hitR = e.radius + 9;
          if (perpSq <= hitR * hitR) {
            bestDist = proj;
            hitEnemy = e;
            hitCopCar = null;
            hitTraffic = null;
            hitRivalCar = null;
          }
        }

        // Check Met Police & SWAT cars along ray
        for (const cop of this.police) {
          if (cop.disabledTimer > 0) continue;
          const rx = cop.x - muzzleX;
          const ry = cop.y - muzzleY;
          const proj = rx * dx + ry * dy;
          if (proj < 0 || proj > bestDist) continue;
          const perpSq = rx * rx + ry * ry - proj * proj;
          const hitR = cop.collisionRadius + 6;
          if (perpSq <= hitR * hitR) {
            bestDist = proj;
            hitCopCar = cop;
            hitEnemy = null;
            hitTraffic = null;
            hitRivalCar = null;
          }
        }

        // Check Rival Gang Cars along ray
        for (const rc of this.rivalCars) {
          if (rc.disabledTimer > 0) continue;
          const rx = rc.x - muzzleX;
          const ry = rc.y - muzzleY;
          const proj = rx * dx + ry * dy;
          if (proj < 0 || proj > bestDist) continue;
          const perpSq = rx * rx + ry * ry - proj * proj;
          const hitR = rc.collisionRadius + 6;
          if (perpSq <= hitR * hitR) {
            bestDist = proj;
            hitRivalCar = rc;
            hitEnemy = null;
            hitCopCar = null;
            hitTraffic = null;
          }
        }

        // Check Civilian Traffic along ray -> shooting tires/windshields causes dramatic crashes!
        for (const tv of this.traffic) {
          if (tv.hp <= 0) continue;
          const rx = tv.x - muzzleX;
          const ry = tv.y - muzzleY;
          const proj = rx * dx + ry * dy;
          if (proj < 0 || proj > bestDist) continue;
          const perpSq = rx * rx + ry * ry - proj * proj;
          const hitR = tv.collisionRadius + 5;
          if (perpSq <= hitR * hitR) {
            bestDist = proj;
            hitTraffic = tv;
            hitEnemy = null;
            hitCopCar = null;
            hitRivalCar = null;
          }
        }

        const endX = muzzleX + dx * bestDist;
        const endY = muzzleY + dy * bestDist;
        this.bulletTracers.push({
          x1: muzzleX,
          y1: muzzleY,
          x2: endX,
          y2: endY,
          color: bladeSpec.id === 'shotgun' ? '#f59e0b' : '#fde047',
          width: bladeSpec.id === 'shotgun' ? 2.6 : 3.2,
          life: 0.11,
          maxLife: 0.11,
        });

        if (hitEnemy) {
          hitTarget = true;
          if (hitEnemy.kind === 'officer' || hitEnemy.kind === 'swat') {
            hitPoliceOrCivilian = true;
          }
          hitEnemy.hp -= bladeSpec.damage;
          hitEnemy.hitFlashTimer = 0.14;
          hitEnemy.aggro = true;
          hitEnemy.taserAimTimer = 0;
          hitEnemy.laserAimTimer = 0;
          // Heavy gunshot knockback flings hit enemies 185-300px back flat onto the tarmac!
          const kb = computeGunshotKnockbackImpulse(
            dx,
            dy,
            bladeSpec.id === 'shotgun',
            bestDist
          );
          if (hitEnemy.hp <= 0 && hitEnemy.koTimer <= 0) {
            hitEnemy.vx = kb.vx * 0.55;
            hitEnemy.vy = kb.vy * 0.55;
            this.knockOutFootEnemy(hitEnemy);
          } else {
            triggerKnockdown(hitEnemy, kb.vx, kb.vy, kb.knockdownDurationSec, false);
          }
          this.spawnParticles(endX, endY, 9, '#dc2626', 65, 220, 2, 4.8, 0.14, 0.38);
          this.spawnParticles(endX, endY, 7, '#cbd5e1', 35, 135, 2.5, 5.2, 0.18, 0.48);
        } else if (hitCopCar) {
          hitTarget = true;
          hitPoliceOrCivilian = true;
          hitCopCar.hp -= bladeSpec.damage * 0.7;
          hitCopCar.hitFlashTimer = 0.12;
          this.spawnParticles(endX, endY, 8, '#fbbf24', 60, 200, 2.5, 5, 0.14, 0.35);
          if (hitCopCar.hp <= 0) {
            hitCopCar.disabledTimer = 14;
            this.spawnParticles(hitCopCar.x, hitCopCar.y, 18, '#f97316', 50, 220, 4, 9, 0.3, 0.75);
            this.sound.playImpact(0.7);
          }
        } else if (hitRivalCar) {
          hitTarget = true;
          hitRivalCar.aggro = true;
          hitRivalCar.hp -= bladeSpec.damage * 0.8;
          hitRivalCar.hitFlashTimer = 0.12;
          this.spawnParticles(endX, endY, 8, '#fb923c', 60, 200, 2.5, 5, 0.14, 0.35);
          if (hitRivalCar.hp <= 0) {
            hitRivalCar.disabledTimer = 14;
            this.spawnParticles(hitRivalCar.x, hitRivalCar.y, 20, '#f97316', 55, 220, 4, 10, 0.3, 0.8);
            this.sound.playTireScreechCrash();
          }
        } else if (hitTraffic) {
          hitTarget = true;
          hitPoliceOrCivilian = true;
          triggerTrafficCrash(hitTraffic, dx, dy, Math.round(bladeSpec.damage * 0.85), p % 2 === 0 ? 1 : -1);
          this.spawnParticles(endX, endY, 10, '#fbbf24', 65, 210, 2.5, 5.5, 0.16, 0.45);
          this.spawnParticles(endX, endY, 6, '#52525b', 20, 80, 4, 9, 0.3, 0.7);
          this.sound.playTireScreechCrash();
        } else {
          // Check B-Block Sur-Ron riders & Met Police cyclists along the bullet ray!
          const microTargets: Array<{ x: number; y: number }> = [
            ...this.microMobility.surronRivals,
            ...this.microMobility.policeCyclists,
          ];
          for (let mt = 0; mt < microTargets.length; mt++) {
            const mObj = microTargets[mt];
            const rx = mObj.x - muzzleX;
            const ry = mObj.y - muzzleY;
            const proj = rx * dx + ry * dy;
            if (proj < 0 || proj > bestDist) continue;
            const perpSq = rx * rx + ry * ry - proj * proj;
            if (perpSq <= 24 * 24) {
              const res = this.microMobility.handlePlayerAttack(
                mObj.x,
                mObj.y,
                26,
                bladeSpec.damage,
                dx * 165,
                dy * 165,
                this.getMicroMobilityCallbacks()
              );
              if (res.hitPoliceCyclist) hitPoliceOrCivilian = true;
              if (res.hitSurron || res.hitPoliceCyclist) {
                hitTarget = true;
                break;
              }
            }
          }
          // Check Story Mode moving target vehicles (Met Carrier Van, Taz Hatchback, Drez Armoured Van)
          if (
            !hitTarget &&
            this.story.handlePlayerAttackOnTargetVehicle(
              endX,
              endY,
              28,
              bladeSpec.damage * 0.85,
              this.getStoryCallbacks()
            )
          ) {
            hitTarget = true;
          }
        }
      }

      // Gunfire panics nearby pedestrians; Gang Rules ensure shooting rivals never directly spawns police without a 480px LOS witness!
      this.emitStreetEvent(this.foot.x, this.foot.y, 'gunfire', 480, 4.2);

      if (hitPoliceOrCivilian) {
        this.extraHeat += 260;
        this.raiseWantedIfNeeded();
      } else {
        this.handleGangFightWitness(this.foot.x, this.foot.y);
      }
      if (hitTarget) {
        this.hitstopTimer = MELEE_HITSTOP_SEC;
      }
      this.emitHudSnapshot();
      return;
    }

    // === SERIOUS, WEIGHTY COMMITTED MELEE SWING (0.11s WIND-UP -> LUNGE STRIKE -> 0.22s RECOVERY) ===
    const usingCrowbar = type === 'punch' && !bladeSpec && Boolean(this.save.hasCrowbar);
    this.foot.hasCrowbarEquipped = Boolean(this.save.hasCrowbar);
    const hasSteelWeapon = Boolean(bladeSpec) || usingCrowbar;
    if (!startCommittedMeleeSwing(this.foot, type, hasSteelWeapon)) {
      return;
    }
    if (type === 'punch') {
      this.foot.comboStep = (this.foot.comboStep + 1) % 3;
    }
  }

  /**
   * Executes the committed melee strike the instant the 0.11s wind-up completes:
   * - Short forward step/lunge into the strike direction
   * - Clean silver/steel slash arc + sharp metallic slice & heavy impact thud SFX
   * - 30ms impact hit-stop freeze + subtle camera micro-shake + stagger knockback
   * - Gang Rules: hitting/eliminating rivals NEVER directly adds Wanted Stars (480px LOS witness only!)
   */
  private executeCommittedMeleeStrike(type: Exclude<MeleeAttackType, 'none'>): void {
    const stats = MELEE_STATS[type];
    const activeBlade = type === 'punch' ? this.foot.equippedMachete : null;
    const bladeSpec = activeBlade && !MACHETES[activeBlade].isFirearm ? MACHETES[activeBlade] : null;
    const usingCrowbar = type === 'punch' && !bladeSpec && Boolean(this.save.hasCrowbar);
    this.foot.hasCrowbarEquipped = Boolean(this.save.hasCrowbar);

    const attackDamage = bladeSpec ? bladeSpec.damage : usingCrowbar ? 52 : stats.damage;
    const attackKnockback = bladeSpec ? bladeSpec.knockback : usingCrowbar ? 235 : stats.knockback;
    const attackKnockdown = bladeSpec?.multiTarget ? 0.56 : usingCrowbar ? 0.52 : stats.knockdown;
    const extraReach = usingCrowbar ? 14 : 0;

    // Re-check close opponent right at lunge moment so spacing feels responsive & intentional
    let nearestTargetDist = 165;
    let nearestTargetX: number | null = null;
    let nearestTargetY: number | null = null;
    for (let i = 0; i < this.footEnemies.length; i++) {
      const e = this.footEnemies[i];
      if (e.koTimer > 0) continue;
      if (e.isPatrolOfficer && !e.aggro && this.wantedStars === 0) continue;
      const d = Math.hypot(e.x - this.foot.x, e.y - this.foot.y);
      if (d < nearestTargetDist) {
        nearestTargetDist = d;
        nearestTargetX = e.x;
        nearestTargetY = e.y;
      }
    }
    const moveDotTowardTarget =
      nearestTargetX !== null && nearestTargetY !== null
        ? (this.foot.vx * (nearestTargetX - this.foot.x) +
            this.foot.vy * (nearestTargetY - this.foot.y)) /
          Math.max(1, nearestTargetDist)
        : 0;
    const isPounceLunge =
      nearestTargetX !== null &&
      nearestTargetY !== null &&
      shouldTriggerPounceLunge(
        Boolean(this.foot.sprinting),
        moveDotTowardTarget > 65,
        nearestTargetDist
      );
    this.foot.isPounceAttack = isPounceLunge;

    if (nearestTargetX !== null && nearestTargetY !== null) {
      this.foot.angle = Math.atan2(nearestTargetY - this.foot.y, nearestTargetX - this.foot.x);
    }

    // Committed forward step/lunge (75px burst step on Pounce Lunge breaks basic enemy blocks!)
    if (isPounceLunge) {
      this.foot.pounceLungeTimer = 0.18;
      const burstDist = Math.min(POUNCE_LUNGE_BURST_PX, Math.max(28, nearestTargetDist - 34));
      this.foot.x += Math.cos(this.foot.angle) * burstDist * 0.58;
      this.foot.y += Math.sin(this.foot.angle) * burstDist * 0.58;
      resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
      this.foot.vx += Math.cos(this.foot.angle) * 235;
      this.foot.vy += Math.sin(this.foot.angle) * 235;
      this.spawnParticles(this.foot.x, this.foot.y, 7, '#cbd5e1', 35, 115, 2, 4.2, 0.12, 0.28);
    } else {
      const closeGapBoost =
        nearestTargetX !== null && nearestTargetDist > 40 && nearestTargetDist < 125 ? 58 : 0;
      const lunge = (type === 'kick' ? 148 : bladeSpec || usingCrowbar ? 132 : 108) + closeGapBoost;
      this.foot.vx += Math.cos(this.foot.angle) * lunge;
      this.foot.vy += Math.sin(this.foot.angle) * lunge;
    }

    // Evaluate melee hits against enemies in the forward arc
    let hitAny = false;
    let hitRival = false;
    let hitsLanded = 0;
    const maxTargets = bladeSpec ? (bladeSpec.multiTarget ? 99 : 3) : usingCrowbar ? 3 : 99;
    for (const e of this.footEnemies) {
      if (e.koTimer > 0) continue;
      if (hitsLanded >= maxTargets) break;
      if (
        checkMeleeHit(
          this.foot.x,
          this.foot.y,
          this.foot.angle,
          e.x,
          e.y,
          e.radius + 14 + extraReach + (isPounceLunge ? 10 : 0),
          type,
          activeBlade
        )
      ) {
        hitAny = true;
        hitsLanded++;
        this.foot.attackDidHit = true;
        if (e.kind === 'rival') hitRival = true;
        if (e.isPatrolOfficer) {
          e.isPatrolOfficer = false;
          this.extraHeat += 260;
          this.raiseWantedIfNeeded();
        }

        // Fair Skill-Based Blade Clash (pounce lunges smash straight through basic enemy guards!)
        const wasWindingUp = e.attackWindup > 0;
        const defenderOnGround =
          e.knockdownState === 'knocked_down' || e.knockdownState === 'getting_up';
        const attackerHasBlade = Boolean(bladeSpec) || usingCrowbar;
        const defenderHasBlade =
          e.kind === 'rival' && e.weapon !== 'fists' && !MACHETES[e.weapon].isFirearm;
        const clashRes = isPounceLunge
          ? { clashed: false, openingWindowSec: 0, recoilPx: 0, devonRecoilStaggerSec: 0 }
          : evaluateBladeClash({
              attackerHasBlade,
              defenderHasBlade,
              defenderGuarding: (e.guardTimer ?? 0) > 0,
              defenderSimultaneousSwing: wasWindingUp || e.attackTimer > 0,
              defenderClashVulnerable: (e.clashVulnerableTimer ?? 0) > 0,
              defenderKnockedDown: defenderOnGround,
              isKick: type === 'kick',
              defenderClashCooldown: e.parryCooldown ?? 0,
            });

        const pushAng = Math.atan2(e.y - this.foot.y, e.x - this.foot.x);
        const midX = (this.foot.x + e.x) * 0.5;
        const midY = (this.foot.y + e.y) * 0.5;
        e.aggro = true;
        e.taserAimTimer = 0;
        e.laserAimTimer = 0;

        if (clashRes.clashed) {
          // Loud steel clang, bright silver-gold sparks, 25px mutual recoil pushback & clear 0.35s open counter window!
          e.parryCooldown = BLADE_CLASH_COOLDOWN_SEC;
          e.parryFlashTimer = 0.28;
          e.guardTimer = 0;
          e.attackWindup = 0;
          e.attackTimer = 0;
          e.comboStrikesLeft = 0;
          e.clashVulnerableTimer = clashRes.openingWindowSec;
          e.staggerTimer = clashRes.openingWindowSec;
          e.chatText = 'CLASH!';
          e.chatTimer = 0.85;
          const recoil = clashRes.recoilPx;
          e.x += Math.cos(pushAng) * recoil;
          e.y += Math.sin(pushAng) * recoil;
          e.vx = Math.cos(pushAng) * 90;
          e.vy = Math.sin(pushAng) * 90;
          this.foot.x -= Math.cos(pushAng) * recoil;
          this.foot.y -= Math.sin(pushAng) * recoil;
          this.foot.vx = -Math.cos(pushAng) * 85;
          this.foot.vy = -Math.sin(pushAng) * 85;
          this.foot.reboundStaggerTimer = clashRes.devonRecoilStaggerSec;
          this.foot.staggerTimer = clashRes.devonRecoilStaggerSec;
          this.sound.playBladeClang();
          this.spawnParticles(midX, midY, 14, '#f8fafc', 95, 260, 2.0, 4.4, 0.1, 0.28);
          this.spawnParticles(midX, midY, 10, '#fde047', 80, 230, 1.8, 3.8, 0.08, 0.24);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
        } else {
          const isOpenCounter = (e.clashVulnerableTimer ?? 0) > 0;
          const brokeGuard = isPounceLunge && (e.guardTimer ?? 0) > 0;
          const isGuarding = !brokeGuard && (e.guardTimer ?? 0) > 0 && !isOpenCounter;
          const isHeavyRival =
            e.weapon === 'tactical' || Boolean(e.isShotgunner) || e.maxHp >= 210;
          const dmgRes = computeEnemyIncomingDamage(
            Math.round(attackDamage * (isPounceLunge ? 1.15 : 1.0)),
            isGuarding,
            isOpenCounter || brokeGuard,
            wasWindingUp,
            isHeavyRival
          );
          e.hp -= dmgRes.finalDamage;
          e.hitFlashTimer = 0.14;
          e.clashVulnerableTimer = brokeGuard ? 0.45 : 0;
          if (!dmgRes.blockedPartial) {
            e.attackWindup = 0; // clean unguarded hit interrupts windup
            e.comboStrikesLeft = 0;
            e.guardTimer = 0;
            if (brokeGuard) {
              e.chatText = 'GUARD BROKEN!';
              e.chatTimer = 0.85;
              this.spawnParticles(midX, midY, 10, '#f59e0b', 75, 200, 1.8, 3.8, 0.1, 0.24);
            } else if (
              e.kind === 'rival' &&
              e.hp > 0 &&
              e.hp < e.maxHp * 0.35 &&
              (e.spotShoutCooldown ?? 0) <= 0
            ) {
              const panicLine = pickEnemySpotLine('rival_low_hp', e.id + Math.floor(this.simTime * 5));
              e.chatText = panicLine;
              e.chatTimer = 2.6;
              e.spotShoutCooldown = 6.5;
              speakLine(panicLine, 'gang', false);
            }
          } else {
            e.parryFlashTimer = 0.22;
            e.chatText =
              e.kind === 'rival' && (e.spotShoutCooldown ?? 0) <= 0
                ? pickEnemySpotLine('rival_combat', e.id + Math.floor(this.simTime * 7))
                : 'BLOCKED!';
            e.chatTimer = e.chatText === 'BLOCKED!' ? 0.7 : 2.1;
            if (e.chatText !== 'BLOCKED!') {
              e.spotShoutCooldown = 5.5;
            }
            this.sound.playBladeClang();
            this.spawnParticles(midX, midY, 8, '#e2e8f0', 70, 180, 1.5, 3.4, 0.08, 0.2);
          }

          // Enemy Poise System: NEVER drop enemies flat on the tarmac after a single open hit!
          // Requires breaking poise across multiple clean strikes (or heavy finisher below 35% HP).
          const maxPoise = e.maxPoise ?? (isHeavyRival ? 135 : ENEMY_POISE_MAX_DEFAULT);
          const curPoise = e.poise ?? maxPoise;
          const isComboFinisher = type === 'punch' && this.foot.comboStep === 2;
          const hitKind = usingCrowbar
            ? 'crowbar'
            : bladeSpec
            ? 'blade'
            : type === 'kick'
            ? 'kick'
            : 'punch';
          const poiseRes = evaluateEnemyHitPoise({
            currentPoise: curPoise,
            maxPoise,
            hpAfterHit: e.hp,
            maxHp: e.maxHp,
            attackType: hitKind,
            isComboFinisher,
            isOpenCounter,
          });
          e.maxPoise = maxPoise;
          e.poise = poiseRes.nextPoise;
          e.poiseRegenDelay = ENEMY_POISE_REGEN_DELAY_SEC;
          e.staggerTimer = dmgRes.blockedPartial ? 0.12 : poiseRes.staggerSec;

          if (poiseRes.shouldKnockDown && !dmgRes.blockedPartial && e.hp > 0) {
            triggerKnockdown(
              e,
              Math.cos(pushAng) * Math.max(195, attackKnockback * 0.95),
              Math.sin(pushAng) * Math.max(195, attackKnockback * 0.95),
              2.25 + (e.id % 3) * 0.2,
              false
            );
            this.spawnParticles(e.x, e.y, 8, '#cbd5e1', 35, 120, 2.5, 5, 0.2, 0.48);
          } else {
            const kbScale = dmgRes.blockedPartial ? 0.45 : 0.78;
            e.vx += Math.cos(pushAng) * attackKnockback * kbScale;
            e.vy += Math.sin(pushAng) * attackKnockback * kbScale;
            // Short crisp hitstun so strong rivals recover fast, raise guard, and strike back!
            e.knockdownTimer = Math.max(
              e.knockdownTimer,
              dmgRes.blockedPartial ? 0.1 : poiseRes.staggerSec
            );
          }

          // App Store safe crimson impact sparks + crisp steel glint on contact
          if (!dmgRes.blockedPartial) {
            this.spawnParticles(
              midX,
              midY,
              bladeSpec || usingCrowbar ? 8 : 5,
              '#dc2626',
              45,
              185,
              1.8,
              3.8,
              0.12,
              0.28
            );
            if (bladeSpec || usingCrowbar) {
              this.spawnParticles(midX, midY, 5, '#f8fafc', 60, 210, 1.5, 3.2, 0.08, 0.2);
            }
          }
        }

        if (e.kind === 'rival' && !e.storyTag) {
          e.pursuitTimer = RIVAL_PURSUIT_DURATION_SEC;
        }

        if (e.hp <= 0) {
          this.knockOutFootEnemy(e);
        } else if (
          !clashRes.clashed &&
          e.kind === 'rival' &&
          e.knockdownState !== 'knocked_down'
        ) {
          // Tough rivals immediately snap into defensive stance after absorbing a hit!
          e.guardTimer = BLADE_CLASH_GUARD_SEC;
        }
      }
    }

    // Melee punch/slash/kick can also smash nearby street clutter (O(1) spatial grid query!)
    const meleeBounds = getVisibleGridBounds(this.foot.x, this.foot.y, 240, 240, 80);
    for (let row = meleeBounds.minRow; row <= meleeBounds.maxRow; row++) {
      const gridRow = this.map.cityGrid[row];
      for (let col = meleeBounds.minCol; col <= meleeBounds.maxCol; col++) {
        const cProps = gridRow[col].props;
        for (let pi = 0; pi < cProps.length; pi++) {
          const prop = cProps[pi];
          if (!prop.smashable || prop.smashed) continue;
          if (
            checkMeleeHit(
              this.foot.x,
              this.foot.y,
              this.foot.angle,
              prop.x,
              prop.y,
              Math.max(prop.w, prop.h) * 0.5 + extraReach * 0.5,
              type,
              activeBlade
            )
          ) {
            hitAny = true;
            this.smashProp(
              prop,
              Math.cos(this.foot.angle) * (type === 'kick' ? 280 : 210),
              Math.sin(this.foot.angle) * (type === 'kick' ? 280 : 210)
            );
          }
        }
      }
    }

    // Melee attacks also check Stinky Homeless Guy, Busker tip case, and nearby pedestrians (with witness 999 rules!)
    const strikeX = this.foot.x + Math.cos(this.foot.angle) * 28;
    const strikeY = this.foot.y + Math.sin(this.foot.angle) * 28;
    if (
      this.londonLife.handlePlayerAttackAt(
        strikeX,
        strikeY,
        bladeSpec || usingCrowbar ? 34 : 24,
        attackDamage,
        this.map,
        this.getLondonLifeCallbacks()
      )
    ) {
      hitAny = true;
      this.foot.attackDidHit = true;
    }

    const microMelee = this.microMobility.handlePlayerAttack(
      strikeX,
      strikeY,
      bladeSpec || usingCrowbar ? 42 : 30,
      attackDamage,
      Math.cos(this.foot.angle) * attackKnockback,
      Math.sin(this.foot.angle) * attackKnockback,
      this.getMicroMobilityCallbacks()
    );
    if (microMelee.hitSurron) {
      hitAny = true;
      hitRival = true;
      this.foot.attackDidHit = true;
    }
    if (microMelee.hitPoliceCyclist) {
      hitAny = true;
      this.foot.attackDidHit = true;
      this.extraHeat += 160;
      this.raiseWantedIfNeeded();
    }

    if (
      this.story.handlePlayerAttackOnTargetVehicle(
        strikeX,
        strikeY,
        bladeSpec || usingCrowbar ? 46 : 32,
        attackDamage,
        this.getStoryCallbacks()
      )
    ) {
      hitAny = true;
      this.foot.attackDidHit = true;
    }

    for (let pi = 0; pi < this.pedestrians.length; pi++) {
      const ped = this.pedestrians[pi];
      if (ped.koTimer > 0) continue;
      if (
        checkMeleeHit(
          this.foot.x,
          this.foot.y,
          this.foot.angle,
          ped.x,
          ped.y,
          ped.radius + extraReach * 0.4,
          type,
          activeBlade
        )
      ) {
        hitAny = true;
        this.foot.attackDidHit = true;
        ped.hitFlashTimer = 0.16;
        const wasCalling999 = ped.behavior === 'calling_999';
        ped.koTimer = 3.6;
        const pushAng = Math.atan2(ped.y - this.foot.y, ped.x - this.foot.x);
        ped.vx = Math.cos(pushAng) * 165;
        ped.vy = Math.sin(pushAng) * 165;
        this.spawnParticles(ped.x, ped.y, 7, '#dc2626', 35, 130, 1.8, 3.8, 0.12, 0.28);
        this.londonLife.reportCasualty(ped.x, ped.y, this.map, ped.skinTone, ped.jacketColor);
        if (wasCalling999) {
          ped.call999Timer = 0;
          this.showToast('SILENCED 999 WITNESS BEFORE DISPATCH!', 'spray', 2.4);
        } else {
          this.handlePedestrianCrimeWitness(ped.x, ped.y, ped.id);
        }
        break;
      }
    }

    // Gang Rules: Fighting rivals NEVER directly adds Wanted Stars — only a 480px unobstructed LOS witness can dial 999!
    if (hitRival) {
      this.handleGangFightWitness(this.foot.x, this.foot.y);
    }

    // Knife fights & street brawls make nearby pedestrians split between filming on phones and running away
    if (bladeSpec || usingCrowbar || hitAny) {
      this.emitStreetEvent(
        this.foot.x,
        this.foot.y,
        'knife_fight',
        bladeSpec || usingCrowbar ? 290 : 210,
        3.2
      );
      if (hitAny && this.crowdScreamCooldown <= 0) {
        this.sound.playCrowdScream();
        this.crowdScreamCooldown = 3.6;
      }
    }

    // Crisp Web Audio + 30ms impact hit-stop + subtle camera micro-shake on contact
    if (type === 'kick') {
      this.sound.playKick(hitAny);
      if (hitAny) {
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
        this.hitstopTimer = MELEE_HITSTOP_SEC;
      }
    } else if (bladeSpec || usingCrowbar) {
      this.sound.playBladeSlice(hitAny, bladeSpec?.id === 'tactical' || usingCrowbar);
      if (hitAny) {
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.17);
        this.hitstopTimer = MELEE_HITSTOP_SEC;
      }
    } else {
      this.sound.playPunch(hitAny);
      if (hitAny) {
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.13);
        this.hitstopTimer = MELEE_HITSTOP_SEC;
      }
    }
  }

  private knockOutFootEnemy(e: FootEnemy): void {
    if (e.koTimer > 0) return;
    e.hp = 0;
    e.koTimer = 2.8;
    e.taserAimTimer = 0;
    this.enemiesKo += 1;
    // Adrenaline combat heal on takedown so on-foot scraps feel rewarding & fair
    if (this.mode === 'onfoot' && this.foot.hp > 0 && this.foot.hp < this.foot.maxHp) {
      this.foot.hp = Math.min(this.foot.maxHp, this.foot.hp + 14);
      this.spawnParticles(this.foot.x, this.foot.y, 6, '#34d399', 25, 95, 2, 4, 0.18, 0.38);
    }
    if (e.storyTag) {
      this.showToast(
        e.isStoryBoss ? 'DREZ DEFEATED!' : 'MISSION TARGET ELIMINATED!',
        'cash',
        2.1
      );
    }
    this.londonLife.reportCasualty(e.x, e.y, this.map, '#b07d56', e.outfitColor);

    if (e.kind === 'rival' && !e.droppedCash) {
      e.droppedCash = true;
      // Tighter South London street economy: rival KO drops £10–£30 Hot Cash!
      const dropVal = 10 + Math.floor(Math.random() * 21);
      this.pickups.push({
        id: this.nextPickupId++,
        x: e.x,
        y: e.y,
        value: dropVal,
        type: 'enemy_drop',
        zone: getZoneName(e.x, e.y, this.map),
        collected: false,
        respawnTimer: 9999,
        pulsePhase: Math.random() * 6,
      });

      // ZERO firearm drops from dead bodies! Only melee blades can drop.
      if (e.weapon !== 'fists' && !MACHETES[e.weapon].isFirearm) {
        this.droppedMachetes.push({
          id: this.nextDropId++,
          macheteId: e.weapon,
          x: e.x + 16,
          y: e.y + 8,
          angle: Math.random() * Math.PI * 2,
          pulsePhase: Math.random() * 6,
          life: 60,
        });
        this.showToast(
          `ENFORCER KO! DROPPED £${dropVal} + ${MACHETES[e.weapon].shortName}!`,
          'cash',
          2.6
        );
      } else {
        this.showToast(`RIVAL KNOCKED OUT! DROPPED £${dropVal}`, 'cash', 2.0);
      }

      if (e.storyTag === 'crop_thief') {
        const thievesLeft = this.footEnemies.filter(
          (fe) => fe.storyTag === 'crop_thief' && fe.koTimer <= 0 && fe.hp > 0
        ).length;
        if (thievesLeft === 0 && this.save.growHouse.thiefAlert) {
          this.save.growHouse = repelCropHouseThieves(this.save.growHouse);
          persistSaveData(this.save);
          this.showToast('B-BLOCK THIEVES REPELLED — SOUTHGATE CROP SAFE!', 'spray', 3.0);
        }
      }
    } else if (e.kind === 'officer' || e.kind === 'swat') {
      this.extraHeat += e.kind === 'swat' ? 280 : 180;
      this.raiseWantedIfNeeded();
      this.showToast(
        e.kind === 'swat' ? 'SWAT OPERATOR DOWN! +HEAT' : 'MET OFFICER DOWN! +HEAT',
        'heat',
        2.0
      );
    }
    this.emitHudSnapshot();
  }

  /**
   * Buys or equips a blade or Underground Arms firearm at ARCHES BLADES & SURPLUS using Banked Cash.
   */
  public buyMachete(macheteId: MacheteId): { ok: boolean; error?: string; purchased?: boolean } {
    this.sound.unlock();
    const res = purchaseMachete(this.save, macheteId, {
      missionIndex: this.save.story?.currentMissionIndex ?? 0,
      streetRep: this.londonLife.streetRep,
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.save;
    this.foot.equippedMachete = this.save.equippedMachete;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    const spec = MACHETES[macheteId];
    this.showToast(
      res.purchased ? `BOUGHT ${spec.name.toUpperCase()}!` : `EQUIPPED ${spec.name.toUpperCase()}!`,
      'spray',
      2.6
    );
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, purchased: res.purchased };
  }

  public buyFirearmAmmo(weaponId: FirearmId): { ok: boolean; added?: number; error?: string } {
    this.sound.unlock();
    const res = purchaseFirearmAmmo(this.save, weaponId);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.save;
    persistSaveData(this.save);
    this.sound.playShotgunPump();
    this.showToast(
      `BOUGHT +${res.added} ${weaponId === 'shotgun' ? 'SHOTGUN SHELLS' : 'HANDGUN ROUNDS'} (£${res.price})`,
      'spray',
      2.4
    );
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, added: res.added };
  }

  public launderHotCashAtSafeHouse(): {
    ok: boolean;
    deposited: number;
    fee: number;
    error?: string;
  } {
    this.sound.unlock();
    if (this.hotCash <= 0) {
      return { ok: false, deposited: 0, fee: 0, error: 'No Hot Cash to launder.' };
    }
    const res = launderHotCash(
      this.save.bankedCash,
      this.hotCash,
      Boolean(this.save.launderingUpgraded)
    );
    this.save.bankedCash = res.bankedCash;
    this.save.totalBankedLifetime = (this.save.totalBankedLifetime ?? 0) + res.deposited;
    this.hotCash = 0;
    this.bankedThisRun += res.deposited;
    if (this.bankedThisRun > this.save.bestBankedRun) {
      this.save.bestBankedRun = this.bankedThisRun;
    }
    persistSaveData(this.save);
    this.sound.playCashRegister();
    this.showToast(
      `LAUNDERED +£${res.deposited.toLocaleString()} BANKED (-£${res.launderFee.toLocaleString()} ${Math.round(
        res.feeRate * 100
      )}% CUT)`,
      'cash',
      3.0
    );
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, deposited: res.deposited, fee: res.launderFee };
  }

  public buyLaunderingUpgrade(): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = purchaseLaunderingUpgrade(this.save);
    if (!res.ok) return { ok: false, error: res.error };
    this.save = res.save;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.showToast('LAUNDERING CONNECTIONS UPGRADED! FEE CUT FROM 20% TO 10%', 'spray', 3.0);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  /**
   * Stores Devon's currently equipped machete safely in the Safe House Stash Locker.
   */
  public stashCurrentMachete(): { ok: boolean } {
    this.sound.unlock();
    const prev = this.save.equippedMachete;
    const res = stashEquippedMachete(this.save);
    if (!res.ok) return { ok: false };
    this.save = res.save;
    this.foot.equippedMachete = null;
    persistSaveData(this.save);
    this.sound.playTextChime();
    if (prev) {
      this.showToast(`STASHED ${MACHETES[prev].shortName} IN SAFE HOUSE LOCKER`, 'info', 2.4);
    }
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  /**
   * Equips a machete stored inside Devon's Safe House Stash Locker.
   */
  public equipStoredMachete(macheteId: MacheteId): { ok: boolean } {
    this.sound.unlock();
    const res = equipStashedMachete(this.save, macheteId);
    if (!res.ok) return { ok: false };
    this.save = res.save;
    this.foot.equippedMachete = this.save.equippedMachete;
    persistSaveData(this.save);
    this.sound.playTextChime();
    this.showToast(`EQUIPPED ${MACHETES[macheteId].name.toUpperCase()}`, 'spray', 2.2);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  /**
   * Devon's Safe House: Rest & Heal (Free) — restores 100% HP and clears up to 2 Wanted Stars.
   */
  public safeHouseRestAndHeal(): { ok: boolean; starsCleared: number } {
    this.sound.unlock();
    const beforeStars = this.wantedStars;
    const res = applySafeHouseRest(this.wantedStars, this.foot.maxHp);
    this.foot.hp = res.hp;
    this.foot.stunTimer = 0;
    this.wantedStars = res.wantedStars;
    this.bustedTimer = 0;
    this.policePinTimer = 0;
    if (this.wantedStars === 0) {
      this.extraHeat = 0;
      this.taxiProvoked = false;
      this.police = [];
      this.footEnemies = this.footEnemies.filter((e) => e.kind === 'rival');
      this.roadblocks = [];
      this.helicopter.active = false;
    } else {
      this.extraHeat = Math.max(0, this.extraHeat - 600);
    }
    this.sound.playSprayLockUp();
    const starsCleared = beforeStars - this.wantedStars;
    this.showToast(
      starsCleared > 0
        ? `RESTED AT SAFE HOUSE · 100% HP & -${starsCleared}★ HEAT!`
        : 'RESTED AT SAFE HOUSE · 100% HP RESTORED!',
      'spray',
      2.6
    );
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, starsCleared };
  }

  /**
   * Devon's Safe House Wardrobe: Toggle sharp fade, black knit beanie, or dark baseball cap.
   */
  public setDevonHeadwear(headwear: DevonHeadwear): void {
    this.sound.unlock();
    this.save.devonHeadwear = headwear;
    this.foot.headwear = headwear;
    persistSaveData(this.save);
    const label =
      headwear === 'beanie'
        ? 'BLACK KNIT BEANIE EQUIPPED'
        : headwear === 'cap'
        ? 'DARK CAP EQUIPPED'
        : 'SHARP FADE · NO HAT';
    this.showToast(`WARDROBE · ${label}`, 'info', 2.0);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public buyOrEquipOutfit(outfitId: DevonOutfitId): { ok: boolean; purchased: boolean; error?: string } {
    const spec = DEVON_OUTFITS[outfitId];
    if (!spec) return { ok: false, purchased: false, error: 'Invalid outfit' };
    const owned = this.save.ownedOutfits ?? ['default'];
    if (owned.includes(outfitId)) {
      this.save.equippedOutfit = outfitId;
      this.foot.outfitId = outfitId;
      persistSaveData(this.save);
      this.sound.playTextChime();
      this.showToast(`JD · EQUIPPED ${spec.name.toUpperCase()}`, 'spray', 2.4);
      this.needsPausedRender = true;
      this.emitHudSnapshot();
      return { ok: true, purchased: false };
    }
    const total = this.hotCash + this.save.bankedCash;
    if (total < spec.price) {
      const msg = `NEED £${spec.price} FOR ${spec.shortName.toUpperCase()}`;
      this.showToast(msg, 'heat', 2.2);
      return { ok: false, purchased: false, error: msg };
    }
    let rem = spec.price;
    const fromHot = Math.min(this.hotCash, rem);
    this.hotCash -= fromHot;
    rem -= fromHot;
    if (rem > 0) {
      this.save.bankedCash = Math.max(0, this.save.bankedCash - rem);
    }
    this.save.ownedOutfits = Array.from(new Set<DevonOutfitId>([...owned, outfitId]));
    this.save.equippedOutfit = outfitId;
    this.foot.outfitId = outfitId;
    persistSaveData(this.save);
    this.sound.playCashRegister();
    this.showToast(`BOUGHT & EQUIPPED ${spec.name.toUpperCase()} (-£${spec.price})`, 'cash', 2.8);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, purchased: true };
  }

  private getInteriorPlayerContext(): InteriorPlayerContext {
    return {
      hp: this.foot.hp,
      maxHp: this.foot.maxHp,
      bankedCash: this.save.bankedCash,
      hotCash: this.hotCash,
      sprintStamina: this.sprintStamina,
      equippedMachete: this.foot.equippedMachete,
      stashedMachetes: [...this.save.stashedMachetes],
      headwear: this.save.devonHeadwear ?? 'none',
      ownedOutfits: [...(this.save.ownedOutfits ?? ['default'])],
      outfitId: this.save.equippedOutfit ?? 'default',
      weaponDrawn: Boolean(this.foot.weaponDrawn),
      storyCompleted: Boolean(this.story.save.storyCompleted),
    };
  }

  private getInteriorCallbacks(): InteriorCallbacks {
    return {
      onSpendCash: (amount: number): boolean => {
        if (this.hotCash >= amount) {
          this.hotCash -= amount;
          this.emitHudSnapshot();
          return true;
        }
        if (this.save.bankedCash >= amount) {
          this.save.bankedCash -= amount;
          persistSaveData(this.save);
          this.emitHudSnapshot();
          return true;
        }
        if (this.hotCash + this.save.bankedCash >= amount) {
          const rem = amount - this.hotCash;
          this.hotCash = 0;
          this.save.bankedCash -= rem;
          persistSaveData(this.save);
          this.emitHudSnapshot();
          return true;
        }
        return false;
      },
      onHealPlayer: (amount: number, full?: boolean): void => {
        this.foot.hp = full ? this.foot.maxHp : Math.min(this.foot.maxHp, this.foot.hp + amount);
        this.emitHudSnapshot();
      },
      onRestoreSprintStamina: (): void => {
        this.sprintStamina = 100;
        this.foot.stunTimer = 0;
        this.emitHudSnapshot();
      },
      onGrantHotCash: (amount: number, label: string): void => {
        this.hotCash += amount;
        this.cashCollected += amount;
        this.showToast(`+£${amount} HOT CASH (${label})`, 'cash', 2.8);
        this.emitHudSnapshot();
      },
      onTriggerPoliceCall999: (shopName: string): void => {
        this.extraHeat += 420;
        if (this.wantedStars < 2) {
          this.wantedStars = 2;
        } else {
          this.wantedStars = Math.min(5, this.wantedStars + 1);
        }
        this.peakWanted = Math.max(this.peakWanted, this.wantedStars);
        this.sound.playWantedUp();
        this.showToast(`999 DISPATCHED TO ${shopName.toUpperCase()} · ${this.wantedStars}★ MET HEAT!`, 'heat', 3.4);
        this.emitHudSnapshot();
      },
      onShopRobbedExit: (shopId: string, lootTotal: number, policeCalled: boolean): void => {
        if (shopId === 'sainsburys_local') {
          this.sainsburysShutterTimer = 90;
        } else {
          const shop = this.map.shops.find((s) => s.id === shopId);
          if (shop) {
            shop.shutterTimer = 90;
            shop.alarmTimer = 25;
            shop.robProgress = 0;
          }
        }
        if (lootTotal > 0 && !policeCalled) {
          this.extraHeat += 260;
          if (this.wantedStars < 1) this.wantedStars = 1;
          this.peakWanted = Math.max(this.peakWanted, this.wantedStars);
          this.showToast(`ESCAPED WITH £${lootTotal} HOT CASH · 1★ SHOP ALARM!`, 'cash', 3.2);
        } else if (lootTotal > 0) {
          this.showToast(`SPRINT AWAY! £${lootTotal} HOT CASH — MET UNITS CLOSING IN!`, 'heat', 3.2);
        }
      },
      onRestAndHeal: (): void => {
        this.safeHouseRestAndHeal();
      },
      onCycleHeadwear: (): DevonHeadwear => {
        const cur = this.save.devonHeadwear ?? 'none';
        const next: DevonHeadwear = cur === 'none' ? 'beanie' : cur === 'beanie' ? 'cap' : 'none';
        this.setDevonHeadwear(next);
        return next;
      },
      onStashOrEquipLocker: (): void => {
        if (this.foot.equippedMachete) {
          this.stashCurrentMachete();
        } else if (this.save.stashedMachetes.length > 0) {
          this.equipStoredMachete(this.save.stashedMachetes[0]);
        }
      },
      onLaunderHotCash: (): void => {
        this.launderHotCashAtSafeHouse();
      },
      onDrawWeaponInside: (): void => {
        this.foot.weaponDrawn = true;
        this.foot.weaponDrawProgress = 1;
        this.foot.combatSheatheTimer = 6.0;
        this.sound.playBladeDraw();
      },
      onToast: (text, tone) => this.showToast(text, tone, 2.8),
      onPlayCashSfx: () => this.sound.playCashRegister(),
      onPlayAlarmSfx: () => this.sound.playShopAlarm(),
      onPlayImpactSfx: () => this.sound.playImpact(0.45),
      onBuyOrEquipOutfit: (outfitId: DevonOutfitId) => {
        const res = this.buyOrEquipOutfit(outfitId);
        return { ok: res.ok, bought: res.purchased, reason: res.error };
      },
      onDamagePlayerInside: (amount: number) => {
        const dmgRes = applyDevonFootDamage(this.foot.hp, this.foot.armor, amount);
        this.foot.hp = dmgRes.hp;
        if (dmgRes.armor !== this.foot.armor) {
          this.foot.armor = dmgRes.armor;
          this.save.armor = Math.round(this.foot.armor);
          persistSaveData(this.save);
        }
        this.foot.hitFlashTimer = 0.12;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
        this.sound.playImpact(0.5);
        this.emitHudSnapshot();
        return this.foot.hp;
      },
      onPlayerDefeatedInside: () => {
        this.interiorManager.exit();
        this.activeInterior = null;
        this.outdoorReturnPos = null;
        this.handleUniversalHospitalRespawn('HOSPITALIZED — MISSION FAILED & WEAPONS LOST');
      },
      onDrezDefeated: () => {
        this.story.onDrezHideoutDefeated(this.map, this.getStoryCallbacks());
        this.emitHudSnapshot();
      },
      onDrezDefeatedExit: () => {
        const sh = this.map.safeHouse;
        this.getStoryCallbacks().onSetGpsTo(sh.doorX, sh.doorY + 45, "DEVON'S HOME · MUM", 'Bring the £30,000 home');
      },
      onPlayBladeSlashSfx: () => this.sound.playBladeSlice(false, true),
      onPlayBladeClashSfx: () => this.sound.playBladeClash(),
      onPlayDoorBreachSfx: () => this.sound.playDoorBreach(),
      onDrezVoiceLine: (text: string) => {
        this.speakStoryCharacterLine('DREZ', text, 'RADIO');
      },
    };
  }

  public enterNearbyInterior(): boolean {
    if (this.phase !== 'playing' || this.activeInterior !== null || this.mode !== 'onfoot') {
      return false;
    }
    const door = findNearbyInteriorDoor(
      this.foot.x,
      this.foot.y,
      this.map,
      this.sainsburysShutterTimer
    );
    if (!door) return false;

    if (door.kind === 'safe_house' && this.hasPoliceLineOfSight()) {
      this.showToast('MET POLICE HAVE LINE OF SIGHT · LOSE HEAT FIRST!', 'heat', 2.6);
      this.emitHudSnapshot();
      return false;
    }

    const returnPos: OutdoorReturnPos = {
      x: door.doorX,
      y: door.doorY + 24,
      angle: Math.PI / 2,
    };
    this.activeInterior = door.kind;
    this.outdoorReturnPos = returnPos;
    this.nearbyInteriorDoor = null;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.interiorAttackQueued = false;
    this.clearInputs();
    this.interiorManager.enter(door.kind, returnPos, {
      shopId: door.shopId,
      shopName: door.shopName,
      storyCompleted: Boolean(this.story.save.storyCompleted),
      alreadyShuttered: Boolean(door.shutteredSec && door.shutteredSec > 0),
    });
    this.sound.playTextChime();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return true;
  }

  public triggerInteriorAction(actionId: string): boolean {
    if (!this.activeInterior) return false;
    const res = this.interiorManager.triggerAction(
      actionId,
      this.getInteriorPlayerContext(),
      this.getInteriorCallbacks()
    );
    if (res.exited) {
      this.finishInteriorExit(res.exited.returnPos);
    } else {
      this.needsPausedRender = true;
      this.emitHudSnapshot();
    }
    return res.ok;
  }

  public exitActiveInterior(): boolean {
    if (!this.activeInterior) return false;
    const summary = this.interiorManager.exit();
    if (!summary) return false;
    if (summary.kind === 'supermarket' && summary.robbed) {
      this.getInteriorCallbacks().onShopRobbedExit(
        summary.shopId,
        summary.lootCollected,
        summary.policeCalled
      );
    }
    this.finishInteriorExit(summary.returnPos);
    return true;
  }

  private finishInteriorExit(returnPos: OutdoorReturnPos): void {
    this.activeInterior = null;
    this.outdoorReturnPos = null;
    this.interiorAttackQueued = false;
    this.foot.x = returnPos.x;
    this.foot.y = returnPos.y;
    this.foot.angle = returnPos.angle;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.camX = this.foot.x;
    this.camY = this.foot.y;
    this.safeHouseCooldown = 1.6;
    this.foodShopCooldown = 1.6;
    this.pryTillCooldown = 1.6;
    this.sound.playTextChime();
    if (this.phase === 'playing') {
      this.sound.setLoopsActive(true);
    }
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  /**
   * Knocks Devon flat onto the tarmac with an impact slide, dust puff, and full push-up recovery
   * (with 0.7s get-up invulnerability frames so enemies can never stunlock him).
   */
  private knockDownDevon(impulseVx: number, impulseVy: number, durationSec = 2.45): boolean {
    const floored = triggerKnockdown(this.foot, impulseVx, impulseVy, durationSec, true);
    if (!floored) return false;
    this.foot.attackPhase = 'idle';
    this.foot.attackType = 'none';
    this.foot.attackTimer = 0;
    this.foot.attackWindupTimer = 0;
    this.foot.sprinting = false;
    this.foot.hitFlashTimer = 0.2;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.24);
    this.sound.playImpact(0.42);
    this.spawnParticles(this.foot.x, this.foot.y, 11, '#cbd5e1', 35, 130, 2.5, 5.5, 0.22, 0.52);
    return true;
  }

  /**
   * 5-ray estate corner-cutting steering so pursuing B-Block gang members smoothly
   * cut around building corners and down alleys instead of snagging on walls.
   */
  private steerAroundCorners(x: number, y: number, desiredAngle: number): number {
    const probeDist = 36;
    const offsets = [0, 0.55, -0.55, 1.1, -1.1];
    for (let i = 0; i < offsets.length; i++) {
      const candidate = desiredAngle + offsets[i];
      if (
        isPointClearOfBuildings(
          x + Math.cos(candidate) * probeDist,
          y + Math.sin(candidate) * probeDist,
          13,
          this.map
        )
      ) {
        return candidate;
      }
    }
    return desiredAngle;
  }

  /**
   * Devon's Safe House: Buy Kevlar Puffer Vest (£1,000) — adds 100-point blue Armor bar.
   */
  public buyKevlarVest(): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = purchaseKevlarVest(this.save);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.save;
    this.foot.armor = 100;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.showToast('KEVLAR PUFFER VEST EQUIPPED · 100 ARMOR!', 'spray', 2.6);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public buyCrowbar(): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = purchaseCrowbar(this.save);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.nextSave;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.showToast('HEAVY STEEL CROWBAR BOUGHT · 2X FASTER PRY & JACK!', 'spray', 2.6);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public cycleRadioStation(): void {
    this.sound.unlock();
    this.radioStation = cycleRadioStationId(this.radioStation);
    const info = getRadioStationInfo(this.radioStation);
    this.showToast(
      info.id === 'off' ? 'PIRATE RADIO · OFF' : `PIRATE RADIO · ${info.label}`,
      'info',
      1.8
    );
    this.emitHudSnapshot();
  }

  public setRadioStation(stationId: RadioStationId): void {
    this.sound.unlock();
    this.radioStation = stationId;
    const info = getRadioStationInfo(stationId);
    const label = stationId === 'dub' ? '88.2 BASHMENT' : info.label;
    this.showToast(
      stationId === 'off' ? 'PIRATE RADIO · OFF' : `RADIO TUNED · ${label}`,
      'info',
      1.8
    );
    this.emitHudSnapshot();
  }

  /**
   * Calls a local South London minicab (£25) when on foot/stranded to fast-travel cleanly
   * to a key district drop-off pavement.
   */
  public callMinicab(destId: MinicabDestinationId): { ok: boolean; error?: string } {
    this.sound.unlock();
    if (this.interiorManager.isActive()) {
      return { ok: false, error: 'Step outside onto the street to catch a minicab.' };
    }
    if (this.wantedStars > 0) {
      return { ok: false, error: 'Minicabs will not pick up while Met Police are on you!' };
    }
    if (this.save.bankedCash < MINICAB_FARE && this.hotCash < MINICAB_FARE) {
      return { ok: false, error: `Need £${MINICAB_FARE} cash for a minicab fare.` };
    }
    if (this.save.bankedCash >= MINICAB_FARE) {
      this.save.bankedCash -= MINICAB_FARE;
      persistSaveData(this.save);
    } else {
      this.hotCash = Math.max(0, this.hotCash - MINICAB_FARE);
    }

    const dest = resolveMinicabDestinationCoords(destId, this.map);
    this.mode = 'onfoot';
    this.foot.x = dest.x;
    this.foot.y = dest.y;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.foot.knockdownState = 'standing';
    this.foot.knockdownTimer = 0;
    resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
    this.camX = this.foot.x;
    this.camY = this.foot.y;
    this.sound.playCashPickup(false);
    this.showToast(`MINICAB DROP-OFF · ${dest.label.toUpperCase()} (-£${MINICAB_FARE})`, 'info', 2.8);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public pinQuickSatNav(destId: MinicabDestinationId): void {
    const dest = resolveMinicabDestinationCoords(destId, this.map);
    this.setGpsWaypoint({
      id: `satnav_${destId}`,
      label: dest.label.toUpperCase(),
      subtitle: dest.district,
      category: destId === 'hospital' ? 'hospital' : destId === 'crop_house' ? 'grow_house' : 'custom',
      x: dest.x,
      y: dest.y,
      color: '#22d3ee',
    });
  }

  public throwStreetProjectile(): void {
    if (
      this.mode !== 'onfoot' ||
      this.throwableCount <= 0 ||
      this.foot.knockdownState === 'knocked_down' ||
      this.foot.knockdownState === 'getting_up'
    ) {
      return;
    }
    this.sound.unlock();
    const kind = this.throwableKind ?? 'brick';
    this.throwableCount = Math.max(0, this.throwableCount - 1);
    if (this.throwableCount === 0) {
      this.throwableKind = null;
    }

    const ox = this.foot.x + Math.cos(this.foot.angle) * 16;
    const oy = this.foot.y + Math.sin(this.foot.angle) * 16;
    const range = 290;
    const tx = ox + Math.cos(this.foot.angle) * range;
    const ty = oy + Math.sin(this.foot.angle) * range;
    let impactX = tx;
    let impactY = ty;

    // Check closest enemy or pedestrian along throw arc
    const dx = Math.cos(this.foot.angle);
    const dy = Math.sin(this.foot.angle);
    let hitEnemy: FootEnemy | null = null;
    let hitPed: Pedestrian | null = null;
    let bestProj = range;
    for (let i = 0; i < this.footEnemies.length; i++) {
      const e = this.footEnemies[i];
      if (e.hp <= 0 || e.koTimer > 0) continue;
      const rx = e.x - ox;
      const ry = e.y - oy;
      const proj = rx * dx + ry * dy;
      if (proj > 0 && proj < bestProj) {
        const perpSq = rx * rx + ry * ry - proj * proj;
        if (perpSq <= 30 * 30) {
          bestProj = proj;
          hitEnemy = e;
          hitPed = null;
        }
      }
    }
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (p.koTimer > 0) continue;
      const rx = p.x - ox;
      const ry = p.y - oy;
      const proj = rx * dx + ry * dy;
      if (proj > 0 && proj < bestProj) {
        const perpSq = rx * rx + ry * ry - proj * proj;
        if (perpSq <= 26 * 26) {
          bestProj = proj;
          hitPed = p;
          hitEnemy = null;
        }
      }
    }

    if (hitEnemy) {
      impactX = hitEnemy.x;
      impactY = hitEnemy.y;
      hitEnemy.hp -= kind === 'brick' ? 42 : 28;
      hitEnemy.hitFlashTimer = 0.14;
      hitEnemy.aggro = true;
      if (hitEnemy.kind === 'rival' && !hitEnemy.storyTag) {
        hitEnemy.pursuitTimer = RIVAL_PURSUIT_DURATION_SEC;
      }
      this.sound.playImpact(0.58);
      if (hitEnemy.hp <= 0) {
        hitEnemy.vx += dx * 220;
        hitEnemy.vy += dy * 220;
        this.knockOutFootEnemy(hitEnemy);
      } else {
        triggerKnockdown(hitEnemy, dx * 215, dy * 215, 2.55, false);
        this.spawnParticles(hitEnemy.x, hitEnemy.y, 9, '#cbd5e1', 35, 125, 2.5, 5, 0.2, 0.48);
      }
    } else if (hitPed) {
      impactX = hitPed.x;
      impactY = hitPed.y;
      hitPed.hitFlashTimer = 0.14;
      triggerKnockdown(hitPed, dx * 195, dy * 195, 2.45, false);
      this.spawnParticles(hitPed.x, hitPed.y, 9, '#cbd5e1', 35, 125, 2.5, 5, 0.2, 0.48);
      this.sound.playImpact(0.48);
    } else {
      this.sound.playImpact(0.32);
    }

    this.bulletTracers.push({
      x1: ox,
      y1: oy,
      x2: impactX,
      y2: impactY,
      color: kind === 'brick' ? '#f97316' : '#86efac',
      width: kind === 'brick' ? 4 : 3,
      life: 0.16,
      maxLife: 0.16,
    });
    this.spawnParticles(
      impactX,
      impactY,
      10,
      kind === 'brick' ? '#ea580c' : '#4ade80',
      45,
      165,
      2,
      4.5,
      0.16,
      0.38
    );
    this.emitHudSnapshot();
  }

  private recordCareerStat(field: keyof PlayerCareerStats, delta: number): void {
    const base = normalizeCareerStats(this.save.stats, this.save.totalBankedLifetime);
    base[field] = Math.max(0, base[field] + Math.max(0, Math.floor(delta)));
    base.totalCashEarned = Math.max(base.totalCashEarned, this.save.totalBankedLifetime);
    this.save.stats = base;
    persistSaveData(this.save);
  }

  /**
   * Resets all persistent localStorage save progress cleanly back to a fresh £300 Banked Cash start.
   */
  public resetSaveData(): void {
    this.save = createDefaultSaveData();
    this.story.resetAll();
    try {
      window.localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore storage errors
    }
    persistSaveData(this.save);
    this.player = this.createFreshPlayer(this.save.activeVehicleId);
    this.foot = this.createFreshFoot(this.player.x, this.player.y, this.player.angle);
    this.hotCash = 0;
    this.wantedStars = 0;
    this.pryTillTarget = null;
    this.showToast('SAVE RESET · FRESH £300 BANKED START', 'info', 2.4);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  /**
   * Southgate Crop House (Safe Zero-Heat Indoor Zone): Unlock door for £200 Banked Cash.
   */
  public unlockGrowHouseDoor(): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = unlockGrowHouse(this.save);
    if (!res.ok) return res;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.showToast('SOUTHGATE CROP HOUSE UNLOCKED · PLANT A BATCH!', 'spray', 2.6);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public startCropHouseBatch(): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = startCropBatch(this.save.growHouse);
    if (!res.ok) return { ok: false, error: res.error };
    this.save.growHouse = res.next;
    persistSaveData(this.save);
    this.sound.playTextChime();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public tendCropHouseBatch(): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = tendCropHouse(this.save.growHouse);
    if (!res.ok) return { ok: false, error: res.error };
    this.save.growHouse = res.next;
    persistSaveData(this.save);
    this.sound.playCashPickup(false);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public harvestCropHouseBatch(): {
    ok: boolean;
    hotCash: number;
    wasWatered: boolean;
    error?: string;
  } {
    this.sound.unlock();
    const res = harvestCropHouse(this.save.growHouse);
    if (!res.ok) return { ok: false, hotCash: 0, wasWatered: false, error: res.error };
    this.save.growHouse = res.next;
    this.hotCash += res.hotCash;
    this.cashCollected += res.hotCash;
    persistSaveData(this.save);
    this.sound.playCashRegister();
    this.showToast(
      `HARVESTED +£${res.hotCash.toLocaleString()} HOT CASH${
        res.wasWatered ? '' : ' (-50% UNTENDED)'
      }! LAUNDER IT!`,
      'cash',
      3.4
    );
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, hotCash: res.hotCash, wasWatered: res.wasWatered };
  }

  public upgradeCropHouseTier(kind: CropTierUpgradeKind): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = upgradeCropHouseTier(this.save, kind);
    if (!res.ok) return { ok: false, error: res.error };
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public tickCropHouseWhileOpen(dt: number): void {
    this.stepCropHouseSimulation(dt);
    this.emitHudSnapshot();
  }

  private stepCropHouseSimulation(dt: number): void {
    if (!this.save.growHouse.unlocked) return;
    const step = stepCropHouseGrowth(this.save.growHouse, dt);
    this.save.growHouse = step.next;
    this.cropSavePersistAccum += dt;
    if (
      this.cropSavePersistAccum >= 3.0 ||
      step.justReady ||
      step.metRaidTriggered ||
      step.thiefAlertTriggered ||
      step.cropStolenByThieves
    ) {
      this.cropSavePersistAccum = 0;
      persistSaveData(this.save);
    }

    if (step.needsWaterPrompt) {
      this.showToast(
        'SOUTHGATE CROP AT 40%! WATER & FEED OR LOSE 50% YIELD!',
        'info',
        3.4
      );
    }
    if (step.justReady) {
      this.showToast('SOUTHGATE CROP READY TO HARVEST FOR HOT CASH!', 'cash', 3.4);
    }
    if (step.metRaidTriggered) {
      // Met Police raid Southgate Crop House: crop seized + instant 2-star Wanted alert!
      this.wantedStars = Math.max(this.wantedStars, 2);
      this.extraHeat = Math.max(this.extraHeat, 340);
      if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
      this.sound.playWantedUp();
      this.showToast(
        'MET POLICE RAIDED SOUTHGATE CROP HOUSE! CROP SEIZED · 2★ WANTED!',
        'heat',
        4.2
      );
      const gh = this.map.growHouse;
      this.spawnPoliceUnit('panda', gh.doorX + 180, gh.doorY + 90);
      this.emitHudSnapshot();
    }
    if (step.thiefAlertTriggered) {
      this.showToast(
        'B-BLOCK THIEVES BREAKING INTO SOUTHGATE CROP HOUSE! DEFEND OR HARVEST!',
        'heat',
        4.2
      );
      const gh = this.map.growHouse;
      for (let t = 0; t < 2; t++) {
        const id = this.nextEnemyId++;
        this.footEnemies.push({
          id,
          kind: 'rival',
          weapon: t === 0 ? 'serrated' : 'rusty',
          headwear: pickNpcHeadwear('rival', id),
          x: gh.doorX + (t === 0 ? -42 : 42),
          y: gh.doorY + 34,
          vx: 0,
          vy: 0,
          angle: Math.PI / 2,
          hp: 85,
          maxHp: 85,
          radius: 12,
          homeX: gh.doorX,
          homeY: gh.doorY + 25,
          aggro: true,
          walkCycle: 0,
          outfitColor: '#111317',
          accentColor: '#dc2626',
          attackType: 'none',
          attackTimer: 0,
          attackWindup: 0,
          attackCooldown: 0.4,
          knockdownTimer: 0,
          hitFlashTimer: 0,
          taserAimTimer: 0,
          taserCooldown: 4.5,
          taserTargetX: gh.doorX,
          taserTargetY: gh.doorY,
          koTimer: 0,
          droppedCash: false,
          chatText: t === 0 ? 'Grab the crop before Devon pulls up!' : undefined,
          chatTimer: 4.0,
          storyTag: 'crop_thief',
        });
      }
      this.emitHudSnapshot();
    }
    if (step.cropStolenByThieves) {
      this.showToast('B-BLOCK STOLE YOUR SOUTHGATE CROP! UPGRADE SECURITY DOOR!', 'heat', 4.2);
      this.emitHudSnapshot();
    }
  }

  public buyNextGrowPot(): { ok: boolean; newPotCount?: number; error?: string } {
    this.sound.unlock();
    const res = unlockNextGrowPot(this.save);
    if (!res.ok) return { ok: false, error: res.error };
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, newPotCount: res.newPotCount };
  }

  public buyGrowHouseUpgrade(upgrade: GrowUpgradeId): { ok: boolean; error?: string } {
    this.sound.unlock();
    const res = purchaseGrowUpgrade(this.save, upgrade);
    if (!res.ok) return res;
    persistSaveData(this.save);
    this.sound.playGarageUnlock();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true };
  }

  public recordGrowHarvest(packsAdded: number): void {
    if (packsAdded <= 0) return;
    addHarvestedPacks(this.save, packsAdded);
    persistSaveData(this.save);
    this.sound.playCashPickup(false);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public sellGrowHousePacks(offer: GrowBuyerOffer): {
    ok: boolean;
    packsSold: number;
    earnings: number;
    error?: string;
  } {
    this.sound.unlock();
    const res = sellAllGrowPacks(this.save, offer);
    if (!res.ok) return res;
    const turfMult = this.story.getPayoutMultiplier();
    let finalEarnings = res.earnings;
    if (turfMult > 1) {
      const bonus = Math.round(res.earnings * (turfMult - 1));
      this.save.bankedCash += bonus;
      this.save.totalBankedLifetime += bonus;
      finalEarnings += bonus;
    }
    this.bankedThisRun += finalEarnings;
    if (this.bankedThisRun > this.save.bestBankedRun) {
      this.save.bestBankedRun = this.bankedThisRun;
    }
    persistSaveData(this.save);
    this.sound.playCashRegister();
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ...res, earnings: finalEarnings };
  }

  public buyTakeawayFood(itemId: FoodItemId): {
    ok: boolean;
    error?: string;
    hpRestored?: number;
    cost?: number;
  } {
    this.sound.unlock();
    const item = FOOD_MENU[itemId];
    const res = purchaseTakeawayFood(
      {
        bankedCash: this.save.bankedCash,
        hotCash: this.hotCash,
        hp: this.foot.hp,
        maxHp: this.foot.maxHp,
      },
      itemId
    );
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save.bankedCash = res.bankedCash;
    this.hotCash = res.hotCash;
    this.foot.hp = res.hp;
    persistSaveData(this.save);
    this.sound.playCashRegister();
    this.showToast(
      `ORDERED ${item.shortName} (-£${item.price}) · +${res.healed} HP`,
      'cash',
      2.6
    );
    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return {
      ok: true,
      hpRestored: res.healed,
      cost: item.price,
    };
  }

  public setGpsWaypoint(waypoint: GpsWaypoint): void {
    this.gpsWaypoint = { ...waypoint };
    const pos = this.getActivePosition();
    const routeRes = computeRoadGpsRoute(
      pos.x,
      pos.y,
      waypoint.x,
      waypoint.y,
      this.map.blockSize,
      this.map.gridCols,
      this.map.gridRows
    );
    this.gpsRoute = routeRes.points;
    this.gpsDistanceMeters = routeRes.distanceMeters;
    this.gpsRecalcAccum = 0;
    this.showToast(`GPS SET: ${waypoint.label} (${routeRes.distanceMeters}m)`, 'info', 2.6);
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public clearGpsWaypoint(silent = false): void {
    if (!this.gpsWaypoint) return;
    this.gpsWaypoint = null;
    this.gpsRoute = [];
    this.gpsDistanceMeters = 0;
    if (!silent) {
      this.showToast('GPS ROUTE CLEARED', 'info', 1.8);
    }
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  public getWorldMapSnapshot(): {
    map: MapData;
    playerX: number;
    playerY: number;
    playerAngle: number;
    simTime: number;
    policePositions: Array<{ x: number; y: number; swat: boolean }>;
    parkedCarPos: { x: number; y: number } | null;
    storyMissionPin: { label: string; subtitle: string; x: number; y: number } | null;
  } {
    const pos = this.getActivePosition();
    const storySnap = this.story.getHudSnapshot(this.map, this.getStoryBossHpPct());
    const storyMissionPin = storySnap.activeObjectivePin
      ? {
          label: storySnap.activeObjectivePin.label,
          subtitle: storySnap.activeMission?.objectiveText ?? 'Active Story Objective',
          x: storySnap.activeObjectivePin.x,
          y: storySnap.activeObjectivePin.y,
        }
      : storySnap.nextMissionMarker
      ? {
          label: `CH.${storySnap.nextMissionMarker.chapter} · ${storySnap.nextMissionMarker.title.toUpperCase()}`,
          subtitle: `Story Mission · ${storySnap.nextMissionMarker.locationName}`,
          x: storySnap.nextMissionMarker.x,
          y: storySnap.nextMissionMarker.y,
        }
      : null;
    return {
      map: this.map,
      playerX: pos.x,
      playerY: pos.y,
      playerAngle: pos.angle,
      simTime: this.simTime,
      policePositions: this.police
        .filter((p) => p.disabledTimer <= 0)
        .map((p) => ({ x: p.x, y: p.y, swat: p.archetype === 'swat_suv' })),
      parkedCarPos:
        this.mode === 'onfoot' && !this.player.wrecked
          ? { x: this.player.x, y: this.player.y }
          : null,
      storyMissionPin,
    };
  }

  /**
   * Shopkeeper Fear Meter Robbery Callbacks (live street runs behind semi-transparent overlay).
   */
  public handlePryTillHit(strong: boolean): void {
    this.sound.unlock();
    this.sound.playLatchClink(strong);
    if (this.pryTillTarget) {
      const shop = this.map.shops.find((s) => s.id === this.pryTillTarget!.shopId);
      if (shop) {
        this.spawnParticles(
          shop.doorX,
          shop.doorY,
          strong ? 10 : 6,
          strong ? '#facc15' : '#fb923c',
          40,
          140,
          2,
          4.5,
          0.14,
          0.35
        );
      }
    }
  }

  public handlePryTillSlip(): void {
    this.sound.unlock();
    this.sound.playShopAlarm();
    this.extraHeat += 280;
    this.wantedStars = Math.min(4, Math.max(1, this.wantedStars + 1));
    if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
    if (this.wantedStars >= 3) this.spawnRoadblocks();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.18);
    this.showToast('CLERK TRIPPED PANIC ALARM! (+1★ MET ALERTED)', 'heat', 2.4);
    this.emitHudSnapshot();
  }

  public completePryTillRobbery(bonusCash: number): void {
    const target = this.pryTillTarget;
    this.pryTillTarget = null;
    this.pryTillCooldown = 1.6;
    if (!target) {
      this.emitHudSnapshot();
      return;
    }
    const shop = this.map.shops.find((s) => s.id === target.shopId);
    if (!shop) {
      this.emitHudSnapshot();
      return;
    }

    const basePayout = shop.payout + Math.max(0, Math.floor(bonusCash));
    const totalPayout = Math.round(basePayout * this.story.getPayoutMultiplier());
    shop.robProgress = 0;
    shop.shutterTimer = 90;
    shop.alarmTimer = 14;
    this.activeRobbingShop = null;

    this.hotCash += totalPayout;
    this.cashCollected += 1;
    this.extraHeat += shop.wantedStarsDelta >= 2 ? 620 : 280;
    const spec = getVehicleSpec(this.player.vehicleId);
    const calcStars = calculateWantedStars(
      this.hotCash,
      this.extraHeat,
      spec.hotCashBonusFactor ?? 1
    );
    this.wantedStars = Math.min(
      4,
      Math.max(this.wantedStars + shop.wantedStarsDelta, calcStars)
    );
    if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
    if (this.wantedStars >= 3) {
      this.spawnRoadblocks();
    }

    this.sound.playCashRegister();
    this.sound.playShopAlarm();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.24);
    this.spawnParticles(
      shop.doorX,
      shop.doorY,
      24,
      totalPayout >= 700 ? '#facc15' : '#34d399',
      55,
      195,
      3,
      6.5,
      0.3,
      0.75
    );

    if (shop.keeperFightsBack && !shop.keeperSpawned) {
      shop.keeperSpawned = true;
      this.footEnemies.push({
        id: this.nextEnemyId++,
        kind: 'shopkeeper',
        weapon: 'fists',
        x: shop.doorX + (Math.random() - 0.5) * 14,
        y: shop.doorY + (Math.random() - 0.5) * 14,
        vx: 0,
        vy: 0,
        angle: Math.atan2(this.foot.y - shop.doorY, this.foot.x - shop.doorX),
        hp: 95,
        maxHp: 95,
        radius: 12,
        homeX: shop.doorX,
        homeY: shop.doorY,
        aggro: true,
        walkCycle: 0,
        outfitColor: '#78350f',
        accentColor: '#facc15',
        attackType: 'none',
        attackTimer: 0,
        attackWindup: 0.25,
        attackCooldown: 0.4,
        knockdownTimer: 0,
        hitFlashTimer: 0,
        taserAimTimer: 0,
        taserCooldown: 99,
        taserTargetX: shop.doorX,
        taserTargetY: shop.doorY,
        koTimer: 0,
        droppedCash: false,
      });
      this.showToast(
        `CLEANED OUT ${shop.name.toUpperCase()} +£${totalPayout}! SHOPKEEPER FIGHTING BACK!`,
        'heat',
        3.2
      );
    } else {
      this.showToast(
        `CLEANED OUT ${shop.name.toUpperCase()} +£${totalPayout} (+${shop.wantedStarsDelta}★)!`,
        'cash',
        2.8
      );
    }
    this.emitHudSnapshot();
  }

  public bailOutPryTill(): void {
    if (!this.pryTillTarget) return;
    this.pryTillTarget = null;
    this.pryTillCooldown = 2.6;
    this.activeRobbingShop = null;
    this.clearInputs();
    this.showToast('BAILED OUT OF ROBBERY!', 'info', 1.8);
    this.emitHudSnapshot();
  }

  /**
   * Purchases (if unowned) and delivers a WHIPZ vehicle:
   * - While on foot: spawns curbside on the nearest clear road tile with flashing amber hazards
   *   and a glowing blue GPS marker arrow pointing from Devon to the car.
   * - While already driving: cleanly swaps the vehicle in-place with a crisp visual flash.
   */
  public selectOrBuyVehicle(vehicleId: VehicleId): { ok: boolean; error?: string; purchased?: boolean } {
    this.sound.unlock();
    const res = purchaseOrSelectVehicle(this.save, vehicleId);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.save = res.save;
    persistSaveData(this.save);
    this.sound.playTextChime();
    if (res.purchased) {
      this.sound.playGarageUnlock();
    }

    const mods = this.getActiveVehicleMods(vehicleId);
    const spec = applyVehicleModsToSpec(VEHICLES[vehicleId], mods);
    this.player.vehicleId = vehicleId;
    this.player.customBodyColor = mods?.customBodyColor;
    this.player.customRoofColor = mods?.customRoofColor;
    this.player.busRoute = undefined;
    this.player.maxHp = spec.maxHp;
    this.player.hp = spec.maxHp;
    this.player.wrecked = false;
    this.player.smashDamage = createEmptySmashDamage();
    this.player.fireTimer = 0;
    this.player.hitFlashTimer = 0.14;
    this.player.deliveryFlashTimer = 0.75;

    const inActiveSession = this.phase === 'playing' || this.phase === 'paused';
    if (inActiveSession && this.mode === 'onfoot') {
      // Spawn curbside on the nearest clear road tile next to Devon!
      const spot = findNearestCurbsideRoadSpot(
        this.foot.x,
        this.foot.y,
        this.map,
        this.viaductPiers,
        spec.collisionRadius
      );
      this.player.x = spot.x;
      this.player.y = spot.y;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.speed = 0;
      this.player.angle = spot.angle;
      this.player.hazardTimer = 22;
      this.spawnParticles(spot.x, spot.y, 22, '#38bdf8', 45, 190, 3, 7, 0.25, 0.65);
      this.spawnParticles(spot.x, spot.y, 12, '#fbbf24', 35, 140, 2.5, 5, 0.2, 0.5);
      this.showToast(
        `WHIPZ DELIVERED: ${spec.name.toUpperCase()} · FOLLOW BLUE GPS!`,
        'spray',
        3.2
      );
    } else {
      // Driving or title screen -> clean in-place swap with flash effect
      this.player.hazardTimer = 0;
      if (inActiveSession) {
        this.spawnParticles(this.player.x, this.player.y, 24, '#38bdf8', 50, 210, 3, 7, 0.25, 0.65);
        this.spawnParticles(this.player.x, this.player.y, 12, '#34d399', 40, 160, 2.5, 5, 0.2, 0.5);
        this.showToast(
          res.purchased
            ? `BOUGHT & SWAPPED: ${spec.name.toUpperCase()}!`
            : `WHIPZ SWAP: ${spec.name.toUpperCase()}!`,
          'spray',
          2.6
        );
      }
    }

    this.needsPausedRender = true;
    this.emitHudSnapshot();
    return { ok: true, purchased: res.purchased };
  }

  public setTouchControl(control: keyof InputState, pressed: boolean): void {
    this.sound.unlock();
    if (
      control === 'gas' ||
      control === 'brake' ||
      control === 'left' ||
      control === 'right' ||
      control === 'handbrake' ||
      control === 'sprint' ||
      control === 'block'
    ) {
      this.touchInput[control] = pressed;
    }
  }

  /** Sets smooth 360-degree virtual joystick vector (x, y in -1..1). */
  public setJoystickVector(x: number, y: number): void {
    if (Math.abs(x) > 0.01 || Math.abs(y) > 0.01) {
      this.sound.unlock();
    }
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.joystickX = x / mag;
      this.joystickY = y / mag;
    } else if (mag < 0.06) {
      this.joystickX = 0;
      this.joystickY = 0;
    } else {
      this.joystickX = x;
      this.joystickY = y;
    }
  }

  public clearInputs(): void {
    this.keys.clear();
    this.mouseRightDown = false;
    this.touchInput.gas = false;
    this.touchInput.brake = false;
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.handbrake = false;
    this.touchInput.sprint = false;
    this.touchInput.block = false;
    this.joystickX = 0;
    this.joystickY = 0;
  }

  private getActivePosition(): { x: number; y: number; vx: number; vy: number; angle: number; underArch: boolean; radius: number } {
    if (this.mode === 'onfoot') {
      return {
        x: this.foot.x,
        y: this.foot.y,
        vx: this.foot.vx,
        vy: this.foot.vy,
        angle: this.foot.angle,
        underArch: this.foot.underArch,
        radius: this.foot.radius,
      };
    }
    const spec = getVehicleSpec(this.player.vehicleId);
    return {
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      angle: this.player.angle,
      underArch: this.player.underArch,
      radius: spec.collisionRadius,
    };
  }

  private showToast(
    text: string,
    tone: 'cash' | 'heat' | 'spray' | 'info',
    duration = 2.4
  ): void {
    this.toastText = text;
    this.toastTone = tone;
    this.toastTimer = duration;
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMin: number,
    lifeMax: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const a = Math.random() * Math.PI * 2;
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      p.life = p.maxLife;
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.color = color;
      p.fade = true;
    }
  }

  private pushSkid(x1: number, y1: number, x2: number, y2: number): void {
    const s = this.skids[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skids.length;
    s.x1 = x1;
    s.y1 = y1;
    s.x2 = x2;
    s.y2 = y2;
    s.alpha = 0.9;
  }

  private getCombinedInput(): InputState {
    const joyMag = Math.hypot(this.joystickX, this.joystickY);
    const autoSprintFromStick = this.mode === 'onfoot' && joyMag >= 0.82;
    const inCombatRange =
      this.activeInterior === 'drez_hideout' ||
      (this.mode === 'onfoot' && this.lockedEnemyId !== null);
    const shiftDown = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const blockPressed = Boolean(
      this.touchInput.block ||
        this.mouseRightDown ||
        this.keys.has('KeyB') ||
        this.keys.has('ShiftRight') ||
        (inCombatRange && shiftDown)
    );
    return {
      gas: this.touchInput.gas || this.keys.has('ArrowUp') || this.keys.has('KeyW'),
      brake: this.touchInput.brake || this.keys.has('ArrowDown') || this.keys.has('KeyS'),
      left: this.touchInput.left || this.keys.has('ArrowLeft') || this.keys.has('KeyA'),
      right: this.touchInput.right || this.keys.has('ArrowRight') || this.keys.has('KeyD'),
      handbrake: this.touchInput.handbrake || this.keys.has('Space'),
      sprint:
        !blockPressed &&
        (this.touchInput.sprint || autoSprintFromStick || this.keys.has('ShiftLeft')),
      block: blockPressed,
      analogX: this.joystickX,
      analogY: this.joystickY,
      analogSteer: this.joystickX,
    };
  }

  private isFinalePoliceDisabled(): boolean {
    return isFinalePoliceSuppressed(this.story.activeMissionIndex, this.activeInterior);
  }

  private purgePoliceForFinale(): void {
    this.wantedStars = 0;
    this.extraHeat = 0;
    this.bustedTimer = 0;
    this.policePinTimer = 0;
    if (this.police.length > 0) this.police = [];
    if (this.roadblocks.length > 0) this.roadblocks = [];
    if (this.taserDarts.length > 0) this.taserDarts = [];
    if (this.helicopter.active) this.helicopter.active = false;
    if (this.stopSearchState) this.stopSearchState = null;
    for (let i = this.footEnemies.length - 1; i >= 0; i--) {
      const fe = this.footEnemies[i];
      if (fe.kind === 'officer' || fe.kind === 'swat' || fe.isPatrolOfficer) {
        this.footEnemies.splice(i, 1);
      }
    }
    for (let i = 0; i < this.pedestrians.length; i++) {
      if (this.pedestrians[i].behavior === 'calling_999') {
        this.pedestrians[i].behavior = 'fleeing';
        this.pedestrians[i].call999Timer = 0;
      }
    }
  }

  private raiseWantedIfNeeded(): void {
    if (this.isFinalePoliceDisabled()) return;
    const spec = getVehicleSpec(this.player.vehicleId);
    const bonusFactor = spec.hotCashBonusFactor ?? 1;
    const targetStars = calculateWantedStars(this.hotCash, this.extraHeat, bonusFactor);
    if (targetStars > this.wantedStars) {
      this.wantedStars = targetStars;
      if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
      this.sound.playWantedUp();
      const isStealthTaxi =
        this.mode === 'driving' &&
        Boolean(spec.taxiStealth) &&
        this.wantedStars === 1 &&
        !this.taxiProvoked;
      const label = isStealthTaxi
        ? '1★ BLACK CAB COVER ACTIVE · MET IGNORE YOU'
        : this.wantedStars === 1
        ? '1★ MET PANDA IN PURSUIT'
        : this.wantedStars === 2
        ? '2★ UNMARKED INTERCEPTORS DEPLOYED'
        : this.wantedStars === 3
        ? '3★ CARRIER VANS & ROADBLOCKS AHEAD'
        : this.wantedStars === 4
        ? '4★ TACTICAL UNIT + POLICE HELICOPTER!'
        : '5★ ARMED SWAT RESPONSE · ARMORED SUVs & LASER MACHINE GUNS!';
      this.showToast(label, isStealthTaxi ? 'info' : 'heat', this.wantedStars >= 5 ? 3.8 : 3.0);
      if (!isStealthTaxi) {
        const policeLine =
          this.wantedStars >= 5
            ? 'Armed SWAT unit in pursuit! All units converge!'
            : this.wantedStars >= 3
            ? 'Armed unit in pursuit! Roadblocks deployed!'
            : this.mode === 'driving'
            ? 'Met Police! Pull the vehicle over!'
            : 'Met Police! Stop right there!';
        speakLine(policeLine, 'police', { urgent: true, mode: 'police_radio' });
      }
      if (this.wantedStars >= 3) {
        this.spawnRoadblocks();
      }
    }
  }

  private update(dt: number): void {
    this.simTime += dt;
    this.atmosphere = computeAtmosphereState(
      this.simTime,
      this.overrideHour ?? undefined,
      this.overrideWeather ?? undefined
    );

    // Active British "SOUTHERN" 4-car commuter train passing across the viaduct every 25-35 seconds
    const trainStep = stepSouthernTrainSchedule(this.southernTrain, dt, this.map.worldSize);
    this.southernTrain = trainStep.state;

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = null;
      }
    }
    if (this.missionWeaponLossTimer > 0) {
      this.missionWeaponLossTimer = Math.max(0, this.missionWeaponLossTimer - dt);
      if (this.missionWeaponLossTimer <= 0) {
        this.missionWeaponLossBanner = null;
      }
    }
    if ((this.foot.reboundStaggerTimer ?? 0) > 0) {
      this.foot.reboundStaggerTimer = Math.max(0, (this.foot.reboundStaggerTimer ?? 0) - dt);
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3.2 * dt);
      p.vy *= Math.exp(-3.2 * dt);
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }

    // Title Screen live-world camera framing Crow Heath High Street, Roundabout & WHIPZ Showroom
    if (this.phase === 'title') {
      const orbitA = this.simTime * 0.14;
      this.camX = 11850 + Math.cos(orbitA) * 340;
      this.camY = 12050 + Math.sin(orbitA * 1.1) * 260;
      stepTrafficSystem(
        this.traffic,
        this.map,
        [],
        null,
        this.camX,
        this.camY,
        this.viewW / DEFAULT_CAMERA_ZOOM,
        this.viewH / DEFAULT_CAMERA_ZOOM,
        dt,
        this.simTime
      );
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    // Cinematic interactive letterbox cutscene: silence outdoor sirens/loops & play moody score!
    if (this.story.isCutsceneActive() && this.story.activeCutscene) {
      this.sound.setCutsceneMode(true);
      this.sound.updateCutsceneScore(dt);
      const cs = this.story.activeCutscene;
      const lerpFactor = 1 - Math.exp(-3.8 * dt);
      this.camX += (cs.camX - this.camX) * lerpFactor;
      this.camY += (cs.camY - this.camY) * lerpFactor;
      this.cameraZoom += (cs.camZoom - this.cameraZoom) * lerpFactor;
      stepTrafficSystem(
        this.traffic,
        this.map,
        [],
        null,
        this.camX,
        this.camY,
        this.viewW / this.cameraZoom,
        this.viewH / this.cameraZoom,
        dt * 0.55,
        this.simTime
      );
      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.12) {
        this.hudSyncAccum = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    // Restore outdoor world audio cleanly as soon as cutscene ends
    if (this.sound.isCutsceneMode()) {
      this.sound.setCutsceneMode(false);
    }

    // Smoothly return zoom to standard gameplay zoom after cutscenes
    this.cameraZoom += (DEFAULT_CAMERA_ZOOM - this.cameraZoom) * (1 - Math.exp(-5.0 * dt));

    // Pause hostile gameplay while Mission Failed or Story Victory modal is open
    if (this.story.missionFailed || this.story.storyVictory) {
      return;
    }

    // Active 3.5-second "BUSTED — CROW HEATH CUSTODY CELL" countdown before releasing Devon outside the Police Station
    if (this.arrestOverlay !== null) {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt);
      this.arrestOverlay.remainingSeconds = Number(this.arrestTimer.toFixed(1));
      this.hudSyncAccum += dt;
      if (this.arrestTimer <= 0) {
        this.completePoliceRelease();
      } else if (this.hudSyncAccum >= 0.08) {
        this.hudSyncAccum = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    if (this.defeatDelayTimer > 0) {
      this.defeatDelayTimer -= dt;
      if (this.defeatDelayTimer <= 0) {
        this.phase = 'gameover';
        this.sound.setLoopsActive(false);
        this.emitHudSnapshot();
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.sainsburysShutterTimer > 0) {
      this.sainsburysShutterTimer = Math.max(0, this.sainsburysShutterTimer - dt);
    }

    // Playable 2.5D Interior Mode: pauses outdoor traffic/police/vehicle collisions & outdoor loops while inside!
    if (this.activeInterior !== null) {
      this.sound.setLoopsActive(false);
      const inp = this.getCombinedInput();
      let moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      let moveY = (inp.brake ? 1 : 0) - (inp.gas ? 1 : 0);
      if (Math.hypot(inp.analogX ?? 0, inp.analogY ?? 0) > 0.15) {
        moveX = inp.analogX ?? 0;
        moveY = inp.analogY ?? 0;
      }
      const attackPressed = this.interiorAttackQueued;
      this.interiorAttackQueued = false;

      const exitSummary = this.interiorManager.update(
        dt,
        {
          moveX,
          moveY,
          sprint: Boolean(inp.sprint),
          attackPressed,
          block: Boolean(inp.block),
        },
        this.getInteriorPlayerContext(),
        this.getInteriorCallbacks()
      );
      if (exitSummary) {
        this.finishInteriorExit(exitSummary.returnPos);
        return;
      }
      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.08) {
        this.hudSyncAccum = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    this.timeSurvived += dt;
    if (this.sprayCooldown > 0) this.sprayCooldown -= dt;
    if (this.showroomCooldown > 0) this.showroomCooldown -= dt;
    if (this.bladeShopCooldown > 0) this.bladeShopCooldown -= dt;
    if (this.armourerCooldown > 0) this.armourerCooldown -= dt;
    if (this.safeHouseCooldown > 0) this.safeHouseCooldown -= dt;
    if (this.growHouseCooldown > 0) this.growHouseCooldown -= dt;
    if (this.foodShopCooldown > 0) this.foodShopCooldown -= dt;
    if (this.pryTillCooldown > 0) this.pryTillCooldown -= dt;
    if (this.macheteWarnCooldown > 0) this.macheteWarnCooldown -= dt;
    if (this.safeHouseBlockedCooldown > 0) this.safeHouseBlockedCooldown -= dt;
    if (this.tooBigToastCooldown > 0) this.tooBigToastCooldown -= dt;
    for (let i = this.bulletTracers.length - 1; i >= 0; i--) {
      this.bulletTracers[i].life -= dt;
      if (this.bulletTracers[i].life <= 0) {
        this.bulletTracers.splice(i, 1);
      }
    }
    if (this.player.hitFlashTimer > 0) this.player.hitFlashTimer -= dt;
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;
    if (this.player.hazardTimer > 0) this.player.hazardTimer = Math.max(0, this.player.hazardTimer - dt);
    if (this.player.deliveryFlashTimer > 0) {
      this.player.deliveryFlashTimer = Math.max(0, this.player.deliveryFlashTimer - dt);
    }
    // Heron House Residents' Bay protects & slowly repairs Devon's active vehicle while parked at home
    if (
      !this.player.wrecked &&
      Math.abs(this.player.speed) < 35 &&
      isInsideSafeHouseDriveway(this.player.x, this.player.y, this.map)
    ) {
      if (this.player.hp < this.player.maxHp) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + dt * 18);
      }
    }
    if (this.foot.hitFlashTimer > 0) this.foot.hitFlashTimer -= dt;
    if (this.foot.invulnTimer > 0) this.foot.invulnTimer -= dt;
    if ((this.foot.staggerTimer ?? 0) > 0) {
      this.foot.staggerTimer = Math.max(0, (this.foot.staggerTimer ?? 0) - dt);
    }
    this.foot.idlePhase = (this.foot.idlePhase ?? 0) + dt;
    this.foot.hasCrowbarEquipped = Boolean(this.save.hasCrowbar);

    // Concealed weapon draw/auto-sheathe state machine (0.18s draw, auto-sheathes 5.0s after combat ends!)
    const hasEquippedWeapon = this.foot.equippedMachete !== null || Boolean(this.save.hasCrowbar);
    const hostileRivalClose =
      this.mode === 'onfoot' &&
      this.footEnemies.some(
        (e) =>
          e.koTimer <= 0 &&
          (e.aggro || e.kind === 'officer' || e.kind === 'swat') &&
          Math.hypot(e.x - this.foot.x, e.y - this.foot.y) < 165
      );
    const devonInCombat =
      this.mode === 'onfoot' &&
      (this.foot.attackTimer > 0 ||
        this.foot.attackPhase === 'windup' ||
        this.activeRobbingShop !== null ||
        this.pryTillTarget !== null ||
        hostileRivalClose);
    if (hasEquippedWeapon) {
      if (devonInCombat && !this.foot.weaponDrawn && (this.foot.weaponDrawTimer ?? 0) <= 0) {
        if (triggerWeaponDraw(this.foot, true)) {
          this.sound.playBladeDraw();
        }
      }
      const sheatheState = stepWeaponDrawState(this.foot, dt, true, devonInCombat);
      if (sheatheState === 'sheathed') {
        this.sound.playBladeSheathe();
      }
    } else {
      this.foot.weaponDrawn = false;
      this.foot.weaponDrawProgress = 0;
      this.foot.weaponDrawTimer = 0;
      this.foot.combatSheatheTimer = 0;
    }

    const swingStep = stepCommittedMeleeSwing(this.foot, dt, MELEE_RECOVERY_SEC);
    if (swingStep.executeStrike && swingStep.strikeType && this.mode === 'onfoot') {
      this.executeCommittedMeleeStrike(swingStep.strikeType);
    }
    if (this.foot.stunTimer > 0) {
      this.foot.stunTimer = Math.max(0, this.foot.stunTimer - dt);
      if (Math.random() < 0.45) {
        this.spawnParticles(this.foot.x, this.foot.y, 1, '#38bdf8', 20, 95, 2, 4, 0.12, 0.25);
      }
    }

    const input: InputState =
      this.pryTillTarget !== null
        ? { gas: false, brake: false, left: false, right: false, handbrake: false, sprint: false }
        : this.getCombinedInput();
    const activeMods = this.getActiveVehicleMods(this.player.vehicleId);
    const spec = applyVehicleModsToSpec(getVehicleSpec(this.player.vehicleId), activeMods);

    // 1. Step Active Control Mode (Driving vs Devon On Foot)
    if (this.mode === 'driving') {
      stepCarPhysics(this.player, input, dt, activeMods);

      const preWallVx = this.player.vx;
      const preWallVy = this.player.vy;
      const preWallSpeed = Math.hypot(preWallVx, preWallVy);
      const preFwdSpeed = Math.max(
        0,
        preWallVx * Math.cos(this.player.angle) + preWallVy * Math.sin(this.player.angle)
      );
      const wallRes = this.resolvePlayerWallBounds(spec);
      if (wallRes.impactStrength > 0.2) {
        const dmg = Math.round(wallRes.impactStrength * 11 * spec.armorFactor);
        if (dmg > 0 && wallRes.impactStrength > 0.3) {
          this.damageCar(dmg, wallRes.impactStrength);
        }
        this.sound.playCarCrashCrunch(Math.max(0.24, wallRes.impactStrength));
        this.shakeTrauma = Math.min(1, this.shakeTrauma + wallRes.impactStrength * 0.45);
        this.spawnParticles(
          wallRes.contactX,
          wallRes.contactY,
          Math.round(6 + wallRes.impactStrength * 12),
          '#fbbf24',
          50,
          195,
          2,
          4.5,
          0.18,
          0.42
        );
        this.applyPlayerCarSmashImpact(
          wallRes.contactX,
          wallRes.contactY,
          wallRes.impactStrength,
          Math.max(preFwdSpeed, preWallSpeed * 0.85),
          wallRes.pushNx,
          wallRes.pushNy
        );
      }

      // Subtle suspension jolt when hitting estate/residential speed bumps at speed
      if (this.player.speed > 195 && isOnSpeedBump(this.player.x, this.player.y, this.map)) {
        this.shakeTrauma = Math.min(0.45, Math.max(this.shakeTrauma, 0.14));
        const damp = Math.exp(-0.55 * dt);
        this.player.vx *= damp;
        this.player.vy *= damp;
      }

      // Drift skidmarks & tire smoke
      const cos = Math.cos(this.player.angle);
      const sin = Math.sin(this.player.angle);
      const rearX = this.player.x - cos * (spec.length * 0.36);
      const rearY = this.player.y - sin * (spec.length * 0.36);
      const rlX = rearX - sin * (spec.width * 0.36);
      const rlY = rearY + cos * (spec.width * 0.36);
      const rrX = rearX + sin * (spec.width * 0.36);
      const rrY = rearY - cos * (spec.width * 0.36);

      if (this.player.drifting) {
        if (this.prevRearLeft.valid) {
          this.pushSkid(this.prevRearLeft.x, this.prevRearLeft.y, rlX, rlY);
          this.pushSkid(this.prevRearRight.x, this.prevRearRight.y, rrX, rrY);
        }
        if (Math.random() < 0.55) {
          this.spawnParticles(rearX, rearY, 2, 'rgba(203, 213, 225, 0.55)', 15, 45, 4, 9, 0.25, 0.55);
        }
        this.prevRearLeft = { x: rlX, y: rlY, valid: true };
        this.prevRearRight = { x: rrX, y: rrY, valid: true };
      } else {
        this.prevRearLeft.valid = false;
        this.prevRearRight.valid = false;
      }

      // Keep Devon synced to car while driving
      this.foot.x = this.player.x;
      this.foot.y = this.player.y;
      this.foot.angle = this.player.angle;
    }

    if (this.doorPulloutCooldown > 0) {
      this.doorPulloutCooldown = Math.max(0, this.doorPulloutCooldown - dt);
    }

    if (this.stopSearchCooldown > 0) {
      this.stopSearchCooldown = Math.max(0, this.stopSearchCooldown - dt);
    }

    if (this.mode === 'onfoot') {
      // Nearest hostile enemy lock-on (used for compact 10px overhead chevron + combat block/pounce)
      let bestLockId: number | null = null;
      let bestLockDist = 275;
      for (let i = 0; i < this.footEnemies.length; i++) {
        const fe = this.footEnemies[i];
        if (fe.koTimer > 0 || fe.hp <= 0) continue;
        if (fe.kind === 'fleeing_driver' || fe.kind === 'shopkeeper') continue;
        if (fe.isPatrolOfficer && !fe.aggro && this.wantedStars === 0) continue;
        const d = Math.hypot(fe.x - this.foot.x, fe.y - this.foot.y);
        if (d < bestLockDist) {
          bestLockDist = d;
          bestLockId = fe.id;
        }
      }
      this.lockedEnemyId = bestLockId;

      if ((this.foot.perfectParryFlashTimer ?? 0) > 0) {
        this.foot.perfectParryFlashTimer = Math.max(0, (this.foot.perfectParryFlashTimer ?? 0) - dt);
      }
      if ((this.foot.pounceLungeTimer ?? 0) > 0) {
        this.foot.pounceLungeTimer = Math.max(0, (this.foot.pounceLungeTimer ?? 0) - dt);
      }

      // On-Foot Mode (or TfL Bike / Lime Scooter / Delivery Moped / Sur-Ron / Rental E-Bike)
      const digitalX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const digitalY = (input.brake ? 1 : 0) - (input.gas ? 1 : 0);
      const moveX = digitalX !== 0 ? digitalX : (input.analogX ?? 0);
      const moveY = digitalY !== 0 ? digitalY : (input.analogY ?? 0);
      const activeMicroSpec = this.microMobility.getActiveRideSpec();
      const ridingEbike = this.londonLife.isRidingEbike();

      const canGuardNow =
        Boolean(input.block) &&
        this.foot.stunTimer <= 0 &&
        this.foot.knockdownState !== 'knocked_down' &&
        this.foot.knockdownState !== 'getting_up' &&
        !activeMicroSpec &&
        !ridingEbike;
      if (canGuardNow && !this.prevBlockInput) {
        this.foot.blockStartTime = this.simTime;
      }
      this.foot.blocking = canGuardNow;
      this.prevBlockInput = canGuardNow;

      if (
        this.foot.knockdownState === 'knocked_down' ||
        this.foot.knockdownState === 'getting_up'
      ) {
        // Knocked flat onto the tarmac -> impact slide -> 2.2-3.0s floored -> push-up recovery with 0.7s get-up i-frames
        stepKnockdownRecovery(this.foot, dt, true);
        if (this.foot.knockdownState === 'knocked_down') {
          this.foot.x += this.foot.vx * dt;
          this.foot.y += this.foot.vy * dt;
          resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
        }
        this.foot.sprinting = false;
      } else if ((this.foot.stumbleTimer ?? 0) > 0) {
        // Brief 0.6s crisp stumble onto tarmac after being dragged out of a slow car
        this.foot.stumbleTimer = Math.max(0, (this.foot.stumbleTimer ?? 0) - dt);
        this.foot.vx *= Math.exp(-5.2 * dt);
        this.foot.vy *= Math.exp(-5.2 * dt);
        this.foot.x += this.foot.vx * dt;
        this.foot.y += this.foot.vy * dt;
        this.foot.sprinting = false;
        resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
      } else if (activeMicroSpec) {
        const len = Math.hypot(moveX, moveY);
        const rideTopSpeed = input.sprint ? activeMicroSpec.sprintSpeed : activeMicroSpec.topSpeed;
        if (len > 0.05) {
          const nx = moveX / len;
          const ny = moveY / len;
          const accelFactor = Math.min(1, dt * activeMicroSpec.accel);
          this.foot.vx += (nx * rideTopSpeed - this.foot.vx) * accelFactor;
          this.foot.vy += (ny * rideTopSpeed - this.foot.vy) * accelFactor;
          this.foot.angle = Math.atan2(this.foot.vy, this.foot.vx);
        } else {
          this.foot.vx *= Math.exp(-5.0 * dt);
          this.foot.vy *= Math.exp(-5.0 * dt);
        }
        this.foot.x += this.foot.vx * dt;
        this.foot.y += this.foot.vy * dt;
        this.foot.sprinting = false;
        const preBikeX = this.foot.x;
        const preBikeY = this.foot.y;
        const preBikeVx = this.foot.vx;
        const preBikeVy = this.foot.vy;
        const preBikeSpeed = Math.hypot(preBikeVx, preBikeVy);
        // Two-wheelers weave cleanly through narrow estate bollards & pedestrian alleys!
        const bikeWall = resolveWorldCollisions(
          this.foot,
          activeMicroSpec.collisionRadius,
          this.map,
          this.viaductPiers,
          activeMicroSpec.fitsBollards
        );
        if ((bikeWall.hitWall || bikeWall.hitBollard) && preBikeSpeed >= 118) {
          const pushDx = this.foot.x - preBikeX;
          const pushDy = this.foot.y - preBikeY;
          const pushLen = Math.hypot(pushDx, pushDy);
          const pnx = pushLen > 0.01 ? pushDx / pushLen : -Math.cos(this.foot.angle);
          const pny = pushLen > 0.01 ? pushDy / pushLen : -Math.sin(this.foot.angle);
          const postBikeSpeed = Math.hypot(this.foot.vx, this.foot.vy);
          const speedLoss = Math.max(0, preBikeSpeed - postBikeSpeed);
          if (speedLoss >= 95 || bikeWall.impactStrength >= 0.34) {
            this.throwDevonOffTwoWheeler(
              pnx,
              pny,
              preBikeSpeed,
              Math.max(speedLoss, preBikeSpeed * 0.85),
              false,
              this.foot.x - pnx * 10,
              this.foot.y - pny * 10
            );
          }
        }
      } else if (ridingEbike) {
        const len = Math.hypot(moveX, moveY);
        const bikeTopSpeed = input.sprint ? 315 : 260;
        if (len > 0.05) {
          const nx = moveX / len;
          const ny = moveY / len;
          this.foot.vx += (nx * bikeTopSpeed - this.foot.vx) * Math.min(1, dt * 8.5);
          this.foot.vy += (ny * bikeTopSpeed - this.foot.vy) * Math.min(1, dt * 8.5);
          this.foot.angle = Math.atan2(this.foot.vy, this.foot.vx);
        } else {
          this.foot.vx *= Math.exp(-5.5 * dt);
          this.foot.vy *= Math.exp(-5.5 * dt);
        }
        this.foot.x += this.foot.vx * dt;
        this.foot.y += this.foot.vy * dt;
        this.foot.sprinting = false;
        const preEbX = this.foot.x;
        const preEbY = this.foot.y;
        const preEbSpeed = Math.hypot(this.foot.vx, this.foot.vy);
        // E-Bikes pass cleanly through anti-vehicle estate bollards!
        const ebWall = resolveWorldCollisions(this.foot, 10, this.map, this.viaductPiers, true);
        if ((ebWall.hitWall || ebWall.hitBollard) && preEbSpeed >= 118) {
          const pushDx = this.foot.x - preEbX;
          const pushDy = this.foot.y - preEbY;
          const pushLen = Math.hypot(pushDx, pushDy);
          const pnx = pushLen > 0.01 ? pushDx / pushLen : -Math.cos(this.foot.angle);
          const pny = pushLen > 0.01 ? pushDy / pushLen : -Math.sin(this.foot.angle);
          const speedLoss = Math.max(0, preEbSpeed - Math.hypot(this.foot.vx, this.foot.vy));
          if (speedLoss >= 95 || ebWall.impactStrength >= 0.34) {
            this.throwDevonOffTwoWheeler(
              pnx,
              pny,
              preEbSpeed,
              Math.max(speedLoss, preEbSpeed * 0.85),
              false,
              this.foot.x - pnx * 10,
              this.foot.y - pny * 10
            );
          }
        }
      } else {
        const blockScale = this.foot.blocking ? 0.56 : 1.0;
        stepOnFootMovement(
          this.foot,
          moveX * blockScale,
          moveY * blockScale,
          !this.foot.blocking && input.sprint,
          dt
        );
        if (this.foot.blocking && this.lockedEnemyId !== null) {
          const lockedTarget = this.footEnemies.find((fe) => fe.id === this.lockedEnemyId);
          if (lockedTarget && lockedTarget.koTimer <= 0) {
            this.foot.angle = Math.atan2(lockedTarget.y - this.foot.y, lockedTarget.x - this.foot.x);
          }
        }
        const sprintBuffMult = this.londonLife.getSprintSpeedMultiplier();
        if (sprintBuffMult > 1 && (Math.abs(this.foot.vx) > 1 || Math.abs(this.foot.vy) > 1)) {
          this.foot.x += this.foot.vx * (sprintBuffMult - 1) * dt;
          this.foot.y += this.foot.vy * (sprintBuffMult - 1) * dt;
        }
        resolveWorldCollisions(this.foot, this.foot.radius, this.map, this.viaductPiers, true);
        const footSpeed = Math.hypot(this.foot.vx, this.foot.vy);
        if (footSpeed > 32) {
          this.footstepAccum += dt * (input.sprint ? 3.2 : 2.1);
          if (this.footstepAccum >= 1) {
            this.footstepAccum = 0;
            this.sound.playFootstep(input.sprint, this.atmosphere.rainIntensity);
          }
        }
      }

      // Keep parked / wrecked player car braking naturally to a dead stop & respecting walls
      const parkBrake = this.player.wrecked || this.player.hp <= 0 ? Math.exp(-6.4 * dt) : Math.exp(-4.8 * dt);
      this.player.vx *= parkBrake;
      this.player.vy *= parkBrake;
      if (Math.hypot(this.player.vx, this.player.vy) < 8) {
        this.player.vx = 0;
        this.player.vy = 0;
      }
      this.player.x += this.player.vx * dt;
      this.player.y += this.player.vy * dt;
      this.player.speed = Math.hypot(this.player.vx, this.player.vy);
      if (this.player.speed > 2) {
        this.resolvePlayerWallBounds(spec);
      }
      this.player.drifting = false;
      this.prevRearLeft.valid = false;
      this.prevRearRight.valid = false;

      // Prevent Devon from walking through his own parked car
      const carHit = resolveCircleCircle(
        this.foot.x,
        this.foot.y,
        this.foot.radius,
        this.player.x,
        this.player.y,
        spec.collisionRadius
      );
      if (carHit.hit) {
        const footSpeed = Math.hypot(this.foot.vx, this.foot.vy);
        this.foot.x += carHit.nx * carHit.overlap;
        this.foot.y += carHit.ny * carHit.overlap;
        if ((this.microMobility.isRiding() || this.londonLife.isRidingEbike()) && footSpeed >= 125) {
          this.player.smashDamage = applyDirectionalSmashDamage(
            this.player.smashDamage,
            this.player.angle,
            this.foot.x - this.player.x,
            this.foot.y - this.player.y,
            Math.min(0.42, footSpeed / 360),
            { isBike: this.player.vehicleId === 'ai_moped', length: spec.length, width: spec.width }
          ).damage;
          this.throwDevonOffTwoWheeler(carHit.nx, carHit.ny, footSpeed, footSpeed, false, this.foot.x, this.foot.y);
        }
      }
    } else {
      this.lockedEnemyId = null;
      this.foot.blocking = false;
      this.prevBlockInput = false;
      if (this.stopSearchState) {
        this.respondToStopSearch('run');
      }
    }

    // Rare Met Police Foot Patrol Officers (0★) & Section 1 Stop & Search (4-minute cooldown)
    this.updatePatrolOfficersAndStopSearch(dt);

    // Low HP / wrecked car smoke
    if ((this.player.wrecked || this.player.hp < this.player.maxHp * 0.38) && Math.random() < 0.32) {
      const cos = Math.cos(this.player.angle);
      const sin = Math.sin(this.player.angle);
      const hoodX = this.player.x + cos * (spec.length * 0.35);
      const hoodY = this.player.y + sin * (spec.length * 0.35);
      this.spawnParticles(
        hoodX,
        hoodY,
        1,
        this.player.wrecked ? '#18181b' : '#475569',
        10,
        35,
        5,
        12,
        0.35,
        0.78
      );
      if (this.player.wrecked && Math.random() < 0.25) {
        this.spawnParticles(hoodX, hoodY, 2, '#fb923c', 25, 90, 2, 4, 0.14, 0.34);
      }
    }

    for (let i = 0; i < this.skids.length; i++) {
      if (this.skids[i].alpha > 0) {
        this.skids[i].alpha = Math.max(0, this.skids[i].alpha - dt * 0.035);
      }
    }

    const activePos = this.getActivePosition();

    // 2. Check Open Viaduct Railway Arch Cover (works BOTH driving AND on foot!)
    const wasUnderArch = activePos.underArch;
    const nowUnderArch = isUnderRailwayArch(activePos.x, activePos.y, this.map.viaduct);
    if (this.mode === 'driving') {
      this.player.underArch = nowUnderArch;
      this.foot.underArch = nowUnderArch;
    } else {
      this.foot.underArch = nowUnderArch;
      this.player.underArch = isUnderRailwayArch(this.player.x, this.player.y, this.map.viaduct);
    }

    if (nowUnderArch && !wasUnderArch && this.wantedStars > 0) {
      this.showToast('UNDER VIADUCT ARCH · BREAKING SIGHTLINE', 'info', 2.2);
    }
    if (nowUnderArch && this.wantedStars > 0) {
      this.archHideTimer += dt;
      const copNearby =
        this.police.some(
          (c) => c.disabledTimer <= 0 && Math.hypot(c.x - activePos.x, c.y - activePos.y) < 190
        ) ||
        this.footEnemies.some(
          (e) =>
            (e.kind === 'officer' || e.kind === 'swat') &&
            e.koTimer <= 0 &&
            Math.hypot(e.x - activePos.x, e.y - activePos.y) < 180
        );
      if (!copNearby && this.archHideTimer > 3.6) {
        this.archHideTimer = 0;
        this.wantedStars = Math.max(0, this.wantedStars - 1);
        this.extraHeat = Math.max(0, this.extraHeat - 400);
        this.showToast(
          this.wantedStars === 0 ? 'LOST THE MET UNDER THE VIADUCT ARCHES!' : 'HEAT COOLED DOWN -1★',
          'spray',
          2.4
        );
        if (this.wantedStars === 0) {
          this.taxiProvoked = false;
          this.roadblocks = [];
          this.helicopter.active = false;
        }
        this.emitHudSnapshot();
      }
    } else {
      this.archHideTimer = Math.max(0, this.archHideTimer - dt * 0.5);
    }

    // 3. Rival KO Cash Drops + 12 Interactive Shop Robberies!
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (p.collected) {
        this.pickups.splice(i, 1);
        continue;
      }
      const d = Math.hypot(activePos.x - p.x, activePos.y - p.y);
      if (d < activePos.radius + 24) {
        p.collected = true;
        this.hotCash += p.value;
        this.cashCollected += 1;
        if (p.type === 'enemy_drop') {
          // Gang Rules: collecting cash dropped by rival gang members NEVER adds Wanted Stars!
          this.showToast(`+£${p.value} RIVAL CASH`, 'cash', 1.8);
        } else {
          const prevStars = this.wantedStars;
          this.raiseWantedIfNeeded();
          if (this.wantedStars === prevStars) {
            this.showToast(`+£${p.value} HOT CASH`, 'cash', 1.8);
          }
        }
        this.sound.playCashPickup(false);
        this.spawnParticles(p.x, p.y, 12, '#34d399', 55, 170, 2.5, 5.5, 0.3, 0.65);
        this.emitHudSnapshot();
      }
    }

    // 3.5 Dropped Rival Machete Pickups (walk over on foot to grab!)
    for (let i = this.droppedMachetes.length - 1; i >= 0; i--) {
      const dm = this.droppedMachetes[i];
      dm.life -= dt;
      if (dm.life <= 0) {
        this.droppedMachetes.splice(i, 1);
        continue;
      }
      if (this.mode === 'onfoot' && Math.hypot(this.foot.x - dm.x, this.foot.y - dm.y) <= 28) {
        const pickedSpec = MACHETES[dm.macheteId];
        if (!this.foot.equippedMachete) {
          this.foot.equippedMachete = dm.macheteId;
          this.save.equippedMachete = dm.macheteId;
          this.showToast(`PICKED UP ${pickedSpec.name.toUpperCase()}!`, 'spray', 2.4);
        } else if (
          this.foot.equippedMachete !== dm.macheteId &&
          !this.save.stashedMachetes.includes(dm.macheteId)
        ) {
          const curSpec = MACHETES[this.foot.equippedMachete];
          if (pickedSpec.price > curSpec.price) {
            if (!this.save.stashedMachetes.includes(this.foot.equippedMachete)) {
              this.save.stashedMachetes.push(this.foot.equippedMachete);
            }
            this.foot.equippedMachete = dm.macheteId;
            this.save.equippedMachete = dm.macheteId;
            this.showToast(`EQUIPPED ${pickedSpec.shortName} (OLD BLADE STASHED)`, 'spray', 2.6);
          } else {
            this.save.stashedMachetes.push(dm.macheteId);
            this.showToast(`STASHED ${pickedSpec.shortName} TO SAFE HOUSE LOCKER`, 'info', 2.4);
          }
        } else {
          this.showToast(`ALREADY CARRYING ${pickedSpec.shortName}`, 'info', 1.8);
        }
        persistSaveData(this.save);
        this.sound.playCashPickup(false);
        this.spawnParticles(dm.x, dm.y, 12, '#f8fafc', 40, 150, 2, 4.5, 0.2, 0.45);
        this.droppedMachetes.splice(i, 1);
        this.emitHudSnapshot();
      }
    }

    this.updateShopRobberies(dt);

    // 4. All 10 Green Spray Lock-Up Bays (rejects oversized box trucks & double-decker buses!)
    const activeLockUp = findActiveSprayGarage(activePos.x, activePos.y, this.map);
    if (activeLockUp) {
      if (this.mode === 'driving' && isVehicleTooBigForLockUp(this.player.vehicleId)) {
        if (this.tooBigToastCooldown <= 0) {
          this.tooBigToastCooldown = 2.5;
          this.sound.playImpact(0.32);
          this.showToast('VEHICLE TOO BIG FOR LOCK-UP', 'heat', 2.4);
          this.emitHudSnapshot();
        }
      } else if (
        this.sprayCooldown <= 0 &&
        (this.hotCash > 0 ||
          this.player.hp < this.player.maxHp ||
          this.player.wrecked ||
          this.foot.hp < this.foot.maxHp ||
          this.wantedStars > 0)
      ) {
        const res = applySprayLockUp({
          bankedCash: this.save.bankedCash,
          hotCash: this.hotCash,
          hp: this.player.hp,
          maxHp: this.player.maxHp,
          wantedStars: this.wantedStars,
          launderingUpgraded: Boolean(this.save.launderingUpgraded),
          vehicleTier: getVehicleSpec(this.player.vehicleId).tier,
        });
        this.save.bankedCash = res.bankedCash;
        this.save.totalBankedLifetime = (this.save.totalBankedLifetime ?? 0) + res.deposited;
        this.hotCash = res.hotCash;
        this.extraHeat = 0;
        this.taxiProvoked = false;
        this.player.hp = res.hp;
        this.player.wrecked = false;
        this.player.smashDamage = createEmptySmashDamage();
        this.foot.hp = this.foot.maxHp;
        this.foot.stunTimer = 0;
        this.wantedStars = res.wantedStars;
        this.bustedTimer = 0;
        this.policePinTimer = 0;
        this.bankedThisRun += res.deposited;
        if (this.bankedThisRun > this.save.bestBankedRun) {
          this.save.bestBankedRun = this.bankedThisRun;
        }
        persistSaveData(this.save);
        if (res.launderFee > 0 || res.repairFee > 0) {
          const feeParts: string[] = [];
          if (res.deposited > 0) feeParts.push(`+£${res.deposited.toLocaleString()} BANKED`);
          if (res.launderFee > 0) feeParts.push(`-£${res.launderFee} LAUNDER CUT`);
          if (res.repairFee > 0) feeParts.push(`-£${res.repairFee} REPAIR`);
          this.showToast(`LOCK-UP: ${feeParts.join(' · ')}`, 'spray', 3.4);
        }

        // If Devon ran in on foot after losing his car, bring his freshly resprayed WHIPZ car to this bay!
        if (
          this.mode === 'onfoot' &&
          (isVehicleTooBigForLockUp(this.player.vehicleId) ||
            Math.hypot(this.player.x - activeLockUp.entryX, this.player.y - activeLockUp.entryY) > 220)
        ) {
          if (isVehicleTooBigForLockUp(this.player.vehicleId)) {
            const ownSpec = VEHICLES[this.save.activeVehicleId];
            this.player.vehicleId = this.save.activeVehicleId;
            this.player.customBodyColor = undefined;
            this.player.customRoofColor = undefined;
            this.player.busRoute = undefined;
            this.player.maxHp = ownSpec.maxHp;
            this.player.hp = ownSpec.maxHp;
          }
          this.player.x = activeLockUp.entryX;
          this.player.y = activeLockUp.entryY;
          this.player.vx = 0;
          this.player.vy = 0;
          this.player.angle = Math.PI / 2;
        }

        this.police = [];
        this.footEnemies = this.footEnemies.filter((e) => e.kind === 'rival');
        this.taserDarts = [];
        this.roadblocks = [];
        this.helicopter.active = false;
        this.sprayCooldown = 2.5;
        this.hitstopTimer = 0.04;
        this.sound.playSprayLockUp();

        this.spawnParticles(activePos.x, activePos.y, 28, '#34d399', 40, 180, 5, 12, 0.4, 0.85);
        const msg =
          res.deposited > 0
            ? `SPRAYED AT ${activeLockUp.name.toUpperCase()} · +£${res.deposited.toLocaleString()}!`
            : `REPAIRED & HEAT CLEARED (${activeLockUp.name.toUpperCase()})!`;
        this.showToast(msg, 'spray', 3.0);
        this.emitHudSnapshot();
      }
    }

    // 4.5 Physical WHIPZ Showroom Drive-In / Walk-In Trigger (opens WHIPZ Dealership!)
    if (this.showroomCooldown <= 0 && isInsideWhipzShowroom(activePos.x, activePos.y, this.map)) {
      this.showroomCooldown = 6.0;
      this.player.vx *= 0.25;
      this.player.vy *= 0.25;
      this.clearInputs();
      this.sound.playTextChime();
      this.showToast('WHIPZ SHOWROOM · BROWSE & DELIVER 15 MOTORS', 'spray', 2.6);
      this.emitHudSnapshot();
      this.onOpenShowroom?.();
      return;
    }

    // 4.6 Back-Alley Machete Shop ("ARCHES BLADES & SURPLUS") Doorway Trigger (On Foot)
    if (
      this.mode === 'onfoot' &&
      this.bladeShopCooldown <= 0 &&
      isInsideBladeShop(this.foot.x, this.foot.y, this.map)
    ) {
      this.bladeShopCooldown = 4.0;
      this.foot.vx = 0;
      this.foot.vy = 0;
      this.clearInputs();
      this.sound.playTextChime();
      this.emitHudSnapshot();
      this.onOpenBladeShop?.();
      return;
    }

    // 4.6b Hidden Ironworks Underground Armourer Shipping Container 09 Doorway Trigger (On Foot)
    if (
      this.mode === 'onfoot' &&
      this.armourerCooldown <= 0 &&
      isInsideArmourerContainer(this.foot.x, this.foot.y, this.map)
    ) {
      this.armourerCooldown = 4.0;
      this.foot.vx = 0;
      this.foot.vy = 0;
      this.clearInputs();
      this.sound.playTextChime();
      this.emitHudSnapshot();
      this.onOpenArmourer?.();
      return;
    }

    // 4.7 Cyan Playable Interior Doorway Prompt Detection (Chicken Shop, Supermarket, Safe House)
    if (this.mode === 'onfoot' && this.pryTillTarget === null) {
      this.nearbyInteriorDoor = findNearbyInteriorDoor(
        this.foot.x,
        this.foot.y,
        this.map,
        this.sainsburysShutterTimer
      );
    } else {
      this.nearbyInteriorDoor = null;
    }

    // 4.8 Southgate Crop House Doorway Trigger (On Foot — Safe Zero-Heat Indoor Grow & Sell GUI!)
    if (
      this.mode === 'onfoot' &&
      this.growHouseCooldown <= 0 &&
      isInsideGrowHouse(this.foot.x, this.foot.y, this.map.growHouse)
    ) {
      this.growHouseCooldown = 3.5;
      this.foot.vx = 0;
      this.foot.vy = 0;
      this.clearInputs();
      this.sound.playTextChime();
      this.emitHudSnapshot();
      this.onOpenGrowHouse?.();
      return;
    }

    // 5. Update Street Events, Pedestrians, Armed Rival Cars, Smart AI Traffic, Props, Police, Foot Enemies & Helicopter
    for (let i = this.streetEvents.length - 1; i >= 0; i--) {
      this.streetEvents[i].ttl -= dt;
      if (this.streetEvents[i].ttl <= 0) {
        this.streetEvents.splice(i, 1);
      }
    }
    if (this.wantedStars > 0) {
      for (const cop of this.police) {
        if (cop.disabledTimer <= 0 && Math.hypot(cop.x - this.camX, cop.y - this.camY) < 900) {
          if (Math.random() < dt * 2.2) {
            this.emitStreetEvent(cop.x, cop.y, 'police_sirens', 320, 2.4);
          }
        }
      }
    }

    this.updateTrafficSystem(dt);
    this.updateRivalCars(dt);
    this.updatePedestrians(dt);
    this.updateStreetProps(dt);
    // Smooth 0.25s door swing interpolation on Devon's car (closes cleanly after exit or when driving)
    if (this.mode === 'driving' || Math.hypot(this.player.vx, this.player.vy) > 30) {
      this.player.leftDoorTarget = 0;
      this.player.rightDoorTarget = 0;
    } else if ((this.player.doorAutoCloseTimer ?? 0) > 0 && !this.player.wrecked) {
      this.player.doorAutoCloseTimer = Math.max(0, (this.player.doorAutoCloseTimer ?? 0) - dt);
      if (this.player.doorAutoCloseTimer <= 0) {
        this.player.leftDoorTarget = 0;
      }
    }
    this.player.leftDoorOpen = stepDoorOpenValue(this.player.leftDoorOpen, this.player.leftDoorTarget ?? 0, dt);
    this.player.rightDoorOpen = stepDoorOpenValue(this.player.rightDoorOpen, this.player.rightDoorTarget ?? 0, dt);

    const llCallbacks = this.getLondonLifeCallbacks();
    const npcSirens = this.npcCrimeSystem.getActiveSirenPositions();
    const bikeChaseSirens = this.londonLife.getTwoWheelerChaseSirens();
    const allSirenPositions: Array<{ x: number; y: number }> = [...npcSirens, ...bikeChaseSirens];
    for (let pIdx = 0; pIdx < this.police.length; pIdx++) {
      const c = this.police[pIdx];
      if (c.disabledTimer <= 0 && (this.wantedStars > 0 || c.speed > 35)) {
        allSirenPositions.push({ x: c.x, y: c.y });
      }
    }
    const sirensActiveNow =
      this.wantedStars > 0 ||
      allSirenPositions.some((sp) => Math.hypot(sp.x - activePos.x, sp.y - activePos.y) < 520);
    this.londonLife.update(
      dt,
      this.simTime,
      activePos.x,
      activePos.y,
      activePos.angle,
      Math.hypot(activePos.vx, activePos.vy),
      this.mode,
      this.wantedStars,
      this.atmosphere.darkness,
      this.map,
      this.traffic,
      llCallbacks,
      sirensActiveNow,
      this.pickups,
      allSirenPositions
    );
    this.npcCrimeSystem.update(
      dt,
      this.simTime,
      this.traffic,
      this.footEnemies,
      this.map,
      {
        onPlayImpactSound: (ix, iy, heavy) => {
          if (Math.hypot(ix - this.camX, iy - this.camY) < 640) {
            this.sound.playImpact(heavy ? 0.34 : 0.22);
          }
        },
        onDispatchAmbulance: (ax, ay, skin, jacket) => {
          this.londonLife.reportCasualty(ax, ay, this.map, skin, jacket);
        },
      },
      activePos.x,
      activePos.y
    );
    // Allow Met Police to also roll up and arrest openly armed/shooting gang rivals on main streets
    if (this.npcCrimeSystem.arrestResponses.length < 2 && Math.floor(this.simTime * 2) !== Math.floor((this.simTime - dt) * 2)) {
      for (let eIdx = 0; eIdx < this.footEnemies.length; eIdx++) {
        const rival = this.footEnemies[eIdx];
        if (
          rival.kind === 'rival' &&
          rival.aggro &&
          rival.koTimer <= 0 &&
          rival.hp > 0 &&
          (!rival.arrestState || rival.arrestState === 'none') &&
          (rival.muzzleFlashTimer ?? 0) > 0 &&
          Math.hypot(rival.x - activePos.x, rival.y - activePos.y) < 580
        ) {
          this.npcCrimeSystem.reportCrime(
            {
              kind: 'rival_shooting',
              x: rival.x,
              y: rival.y,
              hasWeapon: true,
              isGangRival: true,
              linkedEnemyId: rival.id,
            },
            this.map,
            this.footEnemies
          );
          break;
        }
      }
    }
    if (this.mode === 'driving') {
      const pSpec = getVehicleSpec(this.player.vehicleId);
      if (
        this.londonLife.handleVehicleImpact(
          this.player.x,
          this.player.y,
          this.player.vx,
          this.player.vy,
          pSpec.collisionRadius,
          this.map,
          llCallbacks
        )
      ) {
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
        this.sound.playImpact(0.45);
      }
    }
    this.microMobility.update(
      dt,
      this.simTime,
      this.map,
      this.viaductPiers,
      {
        x: activePos.x,
        y: activePos.y,
        vx: activePos.vx,
        vy: activePos.vy,
        angle: activePos.angle,
        speed: Math.hypot(activePos.vx, activePos.vy),
        radius: this.mode === 'driving' ? getVehicleSpec(this.player.vehicleId).collisionRadius : this.foot.radius,
        mode: this.mode,
        underArch: activePos.underArch,
      },
      this.wantedStars,
      this.traffic,
      this.camX,
      this.camY,
      this.viewW / DEFAULT_CAMERA_ZOOM,
      this.viewH / DEFAULT_CAMERA_ZOOM,
      this.getMicroMobilityCallbacks()
    );
    const devonWeaponOpenlyDrawn =
      this.mode === 'onfoot' &&
      this.foot.equippedMachete !== null &&
      Boolean(this.foot.weaponDrawn);
    const { nearestBashmentDist } = this.communityLandmarks.update(
      dt,
      this.simTime,
      activePos.x,
      activePos.y,
      devonWeaponOpenlyDrawn
    );
    if (this.isFinalePoliceDisabled()) {
      this.purgePoliceForFinale();
    }
    const pinningFromCars = this.updatePoliceSystem(dt);
    this.resolveCrossFleetVehicleCollisions();
    this.stepAndResolveUnifiedSolidVehicles(dt);
    const pinningFromOfficers = this.updateFootEnemies(dt);
    this.updateTaserDarts(dt);
    this.updateRoadblocks();
    this.updateHelicopter(dt);

    // Unified Police Arrest / BUSTED progression:
    // On foot with 1+ Stars:
    //  (1) Taser-stunned AND an officer reaches Devon (< 44px) -> immediate Crow Heath Custody Arrest!
    //  (2) Pinned/stationary (< 38 px/s) next to Met units (< 76px) for 2.5 seconds -> Crow Heath Custody Arrest!
    //  (3) Knocked to 0 HP by police -> Crow Heath Custody Arrest (handled in damageDevonOnFoot)!
    const totalPinning = pinningFromCars + pinningFromOfficers;
    const activeSpeed = Math.hypot(activePos.vx, activePos.vy);

    if (this.mode === 'onfoot' && this.wantedStars >= 1) {
      const officerTouchingStunned =
        this.foot.stunTimer > 0 &&
        this.footEnemies.some(
          (e) =>
            (e.kind === 'officer' || e.kind === 'swat') &&
            e.koTimer <= 0 &&
            e.knockdownTimer <= 0 &&
            Math.hypot(e.x - this.foot.x, e.y - this.foot.y) < 44
        );

      if (officerTouchingStunned) {
        this.triggerPoliceArrest();
        return;
      }

      const metUnitClose =
        pinningFromOfficers > 0 ||
        this.police.some(
          (c) =>
            c.disabledTimer <= 0 &&
            Math.hypot(c.x - this.foot.x, c.y - this.foot.y) < c.collisionRadius + 76
        );

      if (metUnitClose && (activeSpeed < 38 || this.foot.stunTimer > 0)) {
        this.policePinTimer += dt;
        this.bustedTimer = Math.min(1, this.policePinTimer / 2.5);
        if (this.policePinTimer >= 2.5) {
          this.triggerPoliceArrest();
          return;
        }
      } else {
        this.policePinTimer = Math.max(0, this.policePinTimer - dt * 1.4);
        this.bustedTimer = Math.min(1, this.policePinTimer / 2.5);
      }
    } else {
      this.policePinTimer = 0;
      const canBeBustedInCar =
        this.wantedStars > 0 && totalPinning > 0 && this.mode === 'driving' && activeSpeed < 48;
      if (canBeBustedInCar) {
        this.bustedTimer += dt * (0.4 + totalPinning * 0.14);
        if (this.bustedTimer >= 1) {
          this.triggerPoliceArrest();
          return;
        }
      } else {
        this.bustedTimer = Math.max(0, this.bustedTimer - dt * 0.85);
      }
    }

    // 5b. True 2D Building-Raycast Police Line-of-Sight, LKP Freezing & 6.5-Second Out-of-Sight Escape
    if (this.wantedStars > 0) {
      let spotted = false;
      const losTarget = { x: activePos.x, y: activePos.y, underArch: activePos.underArch };

      for (let i = 0; i < this.police.length; i++) {
        const cop = this.police[i];
        if (cop.disabledTimer > 0) continue;
        if (
          canSeePlayer(
            { x: cop.x, y: cop.y, maxRange: 560 },
            losTarget,
            this.map,
            this.viaductPiers
          )
        ) {
          spotted = true;
          break;
        }
      }
      if (!spotted) {
        for (let i = 0; i < this.footEnemies.length; i++) {
          const fe = this.footEnemies[i];
          if ((fe.kind === 'officer' || fe.kind === 'swat') && fe.koTimer <= 0 && fe.hp > 0) {
            if (
              canSeePlayer(
                {
                  x: fe.x,
                  y: fe.y,
                  angle: fe.angle,
                  maxRange: fe.kind === 'swat' ? 460 : 440,
                  visionHalfCone: fe.searchingLkp ? 1.25 : undefined,
                  closeAwarenessDist: 115,
                },
                losTarget,
                this.map,
                this.viaductPiers
              )
            ) {
              spotted = true;
              break;
            }
          }
        }
      }
      if (!spotted) {
        for (let i = 0; i < this.microMobility.policeCyclists.length; i++) {
          const pc = this.microMobility.policeCyclists[i];
          if (
            canSeePlayer(
              { x: pc.x, y: pc.y, angle: pc.angle, maxRange: 440, visionHalfCone: 1.35, closeAwarenessDist: 110 },
              losTarget,
              this.map,
              this.viaductPiers
            )
          ) {
            spotted = true;
            break;
          }
        }
      }
      if (!spotted && this.helicopter.active && this.helicopter.lockedOn) {
        spotted = true;
      }

      this.policeHasVisual = spotted;
      if (spotted) {
        this.lastKnownPlayerX = activePos.x;
        this.lastKnownPlayerY = activePos.y;
        this.hasLastKnownPos = true;
      } else if (!this.hasLastKnownPos) {
        this.lastKnownPlayerX = activePos.x;
        this.lastKnownPlayerY = activePos.y;
        this.hasLastKnownPos = true;
      }

      const evRes = stepWantedEvasion(this.wantedStars, spotted, this.evasionTimer, dt);
      this.evasionTimer = evRes.timer;
      this.evasionProgress = evRes.progress;
      this.evadingSearch = evRes.evading;
      if (evRes.cleared) {
        this.wantedStars = 0;
        this.extraHeat = 0;
        this.police = [];
        this.footEnemies = this.footEnemies.filter((e) => e.kind !== 'officer' && e.kind !== 'swat');
        this.helicopter.active = false;
        this.evadingSearch = false;
        this.evasionTimer = 0;
        this.evasionProgress = 0;
        this.policeHasVisual = false;
        this.hasLastKnownPos = false;
        this.recordCareerStat('chasesEscaped', 1);
        this.showToast('OUT OF SIGHT · MET WANTED CLEARED!', 'spray', 2.8);
        this.emitHudSnapshot();
      }
    } else {
      this.evadingSearch = false;
      this.evasionTimer = 0;
      this.evasionProgress = 0;
      this.policeHasVisual = false;
      this.hasLastKnownPos = false;
    }

    if (this.mode === 'onfoot' && this.throwableCount < 3) {
      const picked = this.londonLife.collectNearbyThrowable(this.foot.x, this.foot.y);
      if (picked) {
        this.throwableKind = picked;
        this.throwableCount = Math.min(3, this.throwableCount + 1);
        this.showToast(`PICKED UP ${picked.toUpperCase()} (${this.throwableCount}/3)`, 'info', 1.6);
        this.emitHudSnapshot();
      }
    }

    // 6. Camera follow with smooth look-ahead
    const lookFactor = this.mode === 'driving' ? 0.24 : 0.12;
    const lookAheadX = activePos.vx * lookFactor;
    const lookAheadY = activePos.vy * lookFactor;
    const targetCamX = Math.max(
      this.viewW * 0.3,
      Math.min(this.map.worldSize - this.viewW * 0.3, activePos.x + lookAheadX)
    );
    const targetCamY = Math.max(
      this.viewH * 0.3,
      Math.min(this.map.worldSize - this.viewH * 0.3, activePos.y + lookAheadY)
    );
    const camLerp = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    // 7. Continuous Web Audio Loops (balanced at 35% master volume + London crowd, viaduct echo, LAS siren, bus brakes)
    let closestCop = 9999;
    for (const c of this.police) {
      if (c.disabledTimer > 0) continue;
      const d = Math.hypot(c.x - activePos.x, c.y - activePos.y);
      if (d < closestCop) closestCop = d;
    }
    if (this.crowdScreamCooldown > 0) this.crowdScreamCooldown = Math.max(0, this.crowdScreamCooldown - dt);
    if (this.busBrakeAudioCooldown > 0) {
      this.busBrakeAudioCooldown = Math.max(0, this.busBrakeAudioCooldown - dt);
    } else {
      for (let ti = 0; ti < this.traffic.length; ti++) {
        const tv = this.traffic[ti];
        if (tv.kind === 'double_decker_bus' && tv.speed < 24) {
          const d = Math.hypot(tv.x - activePos.x, tv.y - activePos.y);
          if (d < 360) {
            this.sound.playBusAirBrake(Math.max(0.2, 1 - d / 360));
            this.busBrakeAudioCooldown = 7.5;
            break;
          }
        }
      }
    }
    let nearbyPeds = 0;
    for (let pi = 0; pi < this.pedestrians.length; pi++) {
      const ped = this.pedestrians[pi];
      if (ped.koTimer <= 0 && Math.hypot(ped.x - activePos.x, ped.y - activePos.y) < 420) {
        nearbyPeds++;
      }
    }
    const crowdDensity = Math.min(1, nearbyPeds / 14);
    const closestAmbulanceDist = this.londonLife.getClosestAmbulanceDist(activePos.x, activePos.y);

    const activeMicroSpec = this.microMobility.getActiveRideSpec();
    const footSpeedNow = Math.hypot(this.foot.vx, this.foot.vy);
    const isSilentTwoWheeler =
      this.mode === 'onfoot' &&
      (this.londonLife.isRidingEbike() || Boolean(activeMicroSpec?.silent));
    const isMopedRide = this.mode === 'onfoot' && Boolean(activeMicroSpec && !activeMicroSpec.silent);
    const engineSpeedRatio =
      this.mode === 'driving'
        ? Math.min(1, this.player.speed / spec.maxSpeed)
        : isMopedRide && activeMicroSpec
        ? Math.min(0.82, footSpeedNow / activeMicroSpec.sprintSpeed)
        : isSilentTwoWheeler
        ? Math.min(1, footSpeedNow / (activeMicroSpec?.sprintSpeed ?? 315))
        : 0;

    // Spatial muffled UK Drill gain inside/within 750px of council estates, night car meets, or drill video shoots
    const currentZoneName = getZoneName(activePos.x, activePos.y, this.map);
    let nearestDrillDist = isCouncilEstateZone(currentZoneName) ? 140 : 9999;
    if (this.londonLife.nightYardCarMeet?.active) {
      const dMeet = Math.hypot(
        this.londonLife.nightYardCarMeet.x - activePos.x,
        this.londonLife.nightYardCarMeet.y - activePos.y
      );
      if (dMeet < nearestDrillDist) nearestDrillDist = dMeet;
    }
    if (this.londonLife.activeAmbientEvent?.kind === 'drill_video_shoot') {
      const dShoot = Math.hypot(
        this.londonLife.activeAmbientEvent.x - activePos.x,
        this.londonLife.activeAmbientEvent.y - activePos.y
      );
      if (dShoot < nearestDrillDist) nearestDrillDist = dShoot;
    }
    if (nearestDrillDist > 420 && this.microMobility.activeHangout) {
      const dHang = Math.hypot(
        this.microMobility.activeHangout.centerX - activePos.x,
        this.microMobility.activeHangout.centerY - activePos.y
      );
      if (dHang < nearestDrillDist) nearestDrillDist = dHang;
    }
    const estateDrillGain = computeEstateDrillProximityGain(nearestDrillDist);

    // Spatial Southern 4-car commuter train hum & rhythmic rail clatter when near the viaduct tracks
    let trainProximityGain = 0;
    if (this.southernTrain.active && this.map.viaduct) {
      const trainCenterX = this.southernTrain.x + 280;
      const distToTrain = Math.hypot(activePos.x - trainCenterX, activePos.y - this.map.viaduct.y);
      trainProximityGain = computeTrainProximityGain(distToTrain);
    }

    this.sound.updateLoops(
      dt,
      engineSpeedRatio,
      this.mode === 'driving' && this.player.drifting,
      closestCop,
      this.wantedStars,
      this.helicopter.active,
      this.mode === 'onfoot' && !isMopedRide,
      crowdDensity,
      activePos.underArch,
      closestAmbulanceDist,
      isSilentTwoWheeler,
      this.radioStation,
      this.mode === 'driving' && !this.player.wrecked,
      estateDrillGain,
      trainProximityGain,
      this.atmosphere.rainIntensity
    );
    if (this.atmosphere.lightningFlash > 0.32) {
      this.sound.playThunderRumble(this.atmosphere.rainIntensity);
    }
    this.sound.updateBashmentSpeaker(nearestBashmentDist, dt);

    // 7.5 Live Road-Snapped Sat-Nav GPS Update & Arrival Detection
    if (this.gpsWaypoint) {
      if (hasArrivedAtGps(activePos.x, activePos.y, this.gpsWaypoint)) {
        const arrivedName = this.gpsWaypoint.label;
        this.gpsWaypoint = null;
        this.gpsRoute = [];
        this.gpsDistanceMeters = 0;
        this.showToast(`ARRIVED AT ${arrivedName}`, 'spray', 2.8);
        this.emitHudSnapshot();
      } else {
        this.gpsRecalcAccum += dt;
        if (this.gpsRecalcAccum >= 0.22 || this.gpsRoute.length < 2) {
          this.gpsRecalcAccum = 0;
          const routeRes = computeRoadGpsRoute(
            activePos.x,
            activePos.y,
            this.gpsWaypoint.x,
            this.gpsWaypoint.y,
            this.map.blockSize,
            this.map.gridCols,
            this.map.gridRows
          );
          this.gpsRoute = routeRes.points;
          this.gpsDistanceMeters = routeRes.distanceMeters;
        }
      }
    }

    // 7.6 4-Chapter, 10-Mission Story Mode Engine Update
    const inSprayNow = findActiveSprayGarage(activePos.x, activePos.y, this.map) !== null;
    const atSafeHouseNow =
      isInsideSafeHouseDoor(activePos.x, activePos.y, this.map) ||
      isInsideSafeHouseDriveway(activePos.x, activePos.y, this.map);
    const missionNearbyTraffic: Array<{ x: number; y: number; vx: number; vy: number; radius: number }> = [];
    const activeTargetVeh = this.story.targetVehicle;
    if (activeTargetVeh && !activeTargetVeh.stopped && !activeTargetVeh.stolenByPlayer) {
      for (let ti = 0; ti < this.traffic.length; ti++) {
        const tv = this.traffic[ti];
        if (Math.abs(tv.x - activeTargetVeh.x) > 320 || Math.abs(tv.y - activeTargetVeh.y) > 320) continue;
        missionNearbyTraffic.push({
          x: tv.x,
          y: tv.y,
          vx: tv.vx,
          vy: tv.vy,
          radius: tv.collisionRadius,
        });
      }
      for (let pi = 0; pi < this.police.length; pi++) {
        const cop = this.police[pi];
        if (Math.abs(cop.x - activeTargetVeh.x) > 320 || Math.abs(cop.y - activeTargetVeh.y) > 320) continue;
        missionNearbyTraffic.push({
          x: cop.x,
          y: cop.y,
          vx: cop.vx,
          vy: cop.vy,
          radius: cop.collisionRadius,
        });
      }
    }
    this.story.update(
      dt,
      this.map,
      {
        x: activePos.x,
        y: activePos.y,
        vx: this.mode === 'driving' ? this.player.vx : this.foot.vx,
        vy: this.mode === 'driving' ? this.player.vy : this.foot.vy,
        angle: activePos.angle,
        speed: this.mode === 'driving' ? this.player.speed : Math.hypot(this.foot.vx, this.foot.vy),
        radius: this.mode === 'driving' ? getVehicleSpec(this.player.vehicleId).collisionRadius : this.foot.radius,
        mode: this.mode,
        underArch: activePos.underArch,
        equippedMachete: this.foot.equippedMachete,
      },
      this.wantedStars,
      inSprayNow,
      atSafeHouseNow,
      this.getStoryCallbacks(),
      missionNearbyTraffic
    );

    // 7.7 Vehicle Fire (< 15 HP -> 3.5s thick black smoke & orange bonnet flames -> CAR WRECKED explosion!)
    const fireStep = stepVehicleFireState(this.player, dt);
    if (fireStep.ignited) {
      this.showToast('ENGINE ON FIRE! BAIL OUT — BLOWS IN 3.5S!', 'heat', 3.4);
    }
    if (fireStep.onFire) {
      const cosA = Math.cos(this.player.angle);
      const sinA = Math.sin(this.player.angle);
      const hoodX = this.player.x + cosA * (spec.length * 0.34);
      const hoodY = this.player.y + sinA * (spec.length * 0.34);
      if (Math.random() < 0.72) {
        this.spawnParticles(hoodX, hoodY, 2, '#18181b', 18, 65, 5.5, 11.5, 0.45, 0.9);
      }
      if (Math.random() < 0.85) {
        this.spawnParticles(hoodX, hoodY, 2, '#f97316', 20, 82, 3.5, 7.5, 0.16, 0.38);
      }
    } else if (fireStep.exploded) {
      if (this.mode === 'driving') {
        this.exitCarToFoot(true);
      } else {
        this.player.wrecked = true;
        this.player.hp = 0;
        this.shakeTrauma = 0.85;
        this.spawnParticles(this.player.x, this.player.y, 34, '#f97316', 60, 240, 5, 13, 0.35, 0.85);
        this.spawnParticles(this.player.x, this.player.y, 18, '#fef08a', 40, 170, 3, 7, 0.2, 0.5);
        this.showToast('CAR WRECKED! ENGINE EXPLODED!', 'heat', 3.4);
      }
    }

    // 7.8 Repeatable Free-Roam Side Missions Engine Update
    this.sideMissions.update(
      dt,
      {
        x: activePos.x,
        y: activePos.y,
        mode: this.mode,
        ridingTwoWheeler: this.londonLife.isRidingEbike() || this.microMobility.isRiding(),
        storyActive: this.story.isMissionActive() || this.story.isCutsceneActive(),
      },
      this.map,
      this.getSideMissionCallbacks()
    );

    // 7.85 Southgate Crop House real-time grow cycle, Raid Heat & B-Block theft risk
    this.stepCropHouseSimulation(dt);

    // 7.9 Endgame Turf Fronts 120-Second Passive Banked Cash Payout
    const turfIncome = computeTotalTurfIncomePerMin(this.save.turfFronts);
    if (turfIncome > 0) {
      this.turfPayoutTimer -= dt;
      if (this.turfPayoutTimer <= 0) {
        this.turfPayoutTimer = TURF_PASSIVE_INTERVAL_SEC;
        this.save.bankedCash += turfIncome;
        this.save.totalBankedLifetime += turfIncome;
        this.bankedThisRun += turfIncome;
        if (this.bankedThisRun > this.save.bestBankedRun) {
          this.save.bestBankedRun = this.bankedThisRun;
        }
        persistSaveData(this.save);
        this.sound.playCashPickup(true);
        this.showToast(`TURF FRONTS PAYOUT · +£${turfIncome.toLocaleString()} BANKED!`, 'cash', 3.4);
        this.emitHudSnapshot();
      }
    } else {
      this.turfPayoutTimer = TURF_PASSIVE_INTERVAL_SEC;
    }

    // 8. Throttled HUD & Mini-Map Refresh
    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= (this.isSoftwareRenderer ? 0.16 : 0.085)) {
      this.hudSyncAccum = 0;
      this.emitHudSnapshot();
    }
    this.minimapAccum += dt;
    if (
      this.minimapAccum >= (this.isSoftwareRenderer ? 0.14 : 0.05) &&
      this.minimapCtx &&
      this.minimapCanvas
    ) {
      this.minimapAccum = 0;
      const storySnap = this.story.getHudSnapshot(this.map, this.getStoryBossHpPct());
      const storyRadarPin = storySnap.activeObjectivePin
        ? { x: storySnap.activeObjectivePin.x, y: storySnap.activeObjectivePin.y }
        : storySnap.nextMissionMarker
        ? { x: storySnap.nextMissionMarker.x, y: storySnap.nextMissionMarker.y }
        : null;
      drawMiniMapRadar(
        this.minimapCtx,
        this.minimapCanvas.width,
        this.map,
        activePos.x,
        activePos.y,
        activePos.angle,
        this.mode === 'onfoot' ? this.player : null,
        this.police,
        this.footEnemies,
        this.pickups,
        this.simTime,
        this.traffic,
        this.gpsWaypoint,
        this.gpsRoute,
        this.londonLife.ambulances,
        storyRadarPin
      );
    }
  }

  /**
   * Steps all interactive robbable shops: strictly requires an equipped weapon (machete or firearm)!
   * Stepping into an open shop doorway launches the live-street Shopkeeper FEAR METER overlay.
   */
  private updateShopRobberies(dt: number): void {
    // Tick shutter & alarm timers on all shops
    for (const shop of this.map.shops) {
      if (shop.shutterTimer > 0) {
        shop.shutterTimer = Math.max(0, shop.shutterTimer - dt);
        if (shop.shutterTimer === 0) {
          shop.keeperSpawned = false;
        }
      }
      if (shop.alarmTimer > 0) {
        shop.alarmTimer = Math.max(0, shop.alarmTimer - dt);
      }
    }

    // If Devon is currently intimidating a clerk, keep him facing the counter (cancel if stunned/arrested)
    if (this.pryTillTarget !== null) {
      if (this.mode !== 'onfoot' || this.foot.stunTimer > 0 || !this.foot.equippedMachete) {
        this.pryTillTarget = null;
        this.activeRobbingShop = null;
        this.emitHudSnapshot();
        return;
      }
      const activeShop = this.map.shops.find((s) => s.id === this.pryTillTarget!.shopId);
      if (!activeShop || activeShop.shutterTimer > 0) {
        this.pryTillTarget = null;
        this.activeRobbingShop = null;
        this.emitHudSnapshot();
        return;
      }
      this.activeRobbingShop = activeShop;
      this.foot.angle = Math.atan2(activeShop.clerkY - this.foot.y, activeShop.clerkX - this.foot.x);
      return;
    }

    // Corner shops / supermarkets are now entered as playable 2.5D interiors via Cyan doorway ENTER prompt!
  }

  /**
   * Steps smart UK left-hand AI traffic + resolves collisions with player & Met Police.
   */
  private updateTrafficSystem(dt: number): void {
    const activePos = this.getActivePosition();
    const activeSpd = Math.hypot(activePos.vx, activePos.vy);
    const obstacles: TrafficObstacle[] = [
      {
        x: activePos.x,
        y: activePos.y,
        radius: activePos.radius + 6,
        speed: activeSpd,
        stopped: activeSpd < 18,
        isPedestrian: this.mode === 'onfoot',
      },
    ];
    if (this.mode === 'onfoot' && !this.player.wrecked) {
      obstacles.push({
        x: this.player.x,
        y: this.player.y,
        radius: getVehicleSpec(this.player.vehicleId).collisionRadius + 6,
        speed: 0,
        stopped: true,
      });
    }
    for (const cop of this.police) {
      if (cop.disabledTimer <= 0) {
        obstacles.push({
          x: cop.x,
          y: cop.y,
          radius: cop.collisionRadius + 6,
          speed: cop.speed,
          stopped: cop.speed < 18,
        });
      }
    }

    for (const rc of this.rivalCars) {
      if (rc.disabledTimer <= 0) {
        obstacles.push({
          x: rc.x,
          y: rc.y,
          radius: rc.collisionRadius + 6,
          speed: rc.speed,
          stopped: rc.speed < 18,
        });
      }
    }

    // Feed active story mission target vehicle (Met Carrier Van, Taz Hatch, Drez Armoured Van) into civilian traffic sensors
    const missionVeh = this.story.targetVehicle;
    if (missionVeh && !missionVeh.stolenByPlayer) {
      const mSpd = Math.hypot(missionVeh.vx, missionVeh.vy);
      obstacles.push({
        x: missionVeh.x,
        y: missionVeh.y,
        radius: missionVeh.collisionRadius + 6,
        speed: mSpd,
        stopped: missionVeh.stopped || mSpd < 18,
      });
    }

    // Feed stationary/double-parked event vehicles, landmark cars, hangout cars & crime cruisers
    // into AI traffic 5-ray sensors so AI smoothly passes around them instead of gridlocking!
    const sensorSolidPool: SolidVehiclePoolEntry[] = [];
    this.londonLife.collectSolidVehicles(activePos.x, activePos.y, 1300, sensorSolidPool);
    this.communityLandmarks.collectSolidVehicles(activePos.x, activePos.y, 1300, sensorSolidPool);
    this.npcCrimeSystem.collectSolidVehicles(activePos.x, activePos.y, 1300, sensorSolidPool);
    this.microMobility.collectSolidVehicles(activePos.x, activePos.y, 1300, sensorSolidPool);
    for (let si = 0; si < sensorSolidPool.length; si++) {
      const sv = sensorSolidPool[si];
      // Don't make cars swerve into oncoming lanes for bikes parked on the pavement kerb
      if (sv.category === 'micromobility' && sv.stationary) continue;
      const spd = Math.hypot(sv.vx, sv.vy);
      obstacles.push({
        x: sv.x,
        y: sv.y,
        radius: Math.max(14, Math.max(sv.width, sv.length * 0.56) * 0.52),
        speed: spd,
        stopped: sv.stationary || spd < 18,
      });
    }

    // Feed ONLY pedestrians actually stepping onto active road asphalt (never sidewalk walkers!)
    // so AI traffic brakes cleanly for road-crossers without panicking over pavement crowds.
    for (let pi = 0; pi < this.pedestrians.length; pi++) {
      const ped = this.pedestrians[pi];
      if ((ped.hp ?? 100) <= 0 || ped.koTimer > 0 || (ped.knockdownTimer ?? 0) > 0) continue;
      if (Math.abs(ped.x - activePos.x) > 900 || Math.abs(ped.y - activePos.y) > 900) continue;
      const pRow = Math.max(0, Math.min(this.map.gridRows - 1, Math.floor(ped.y / this.map.blockSize)));
      const pCol = Math.max(0, Math.min(this.map.gridCols - 1, Math.floor(ped.x / this.map.blockSize)));
      const cellRoads = this.map.cityGrid[pRow]?.[pCol]?.roads;
      if (!cellRoads) continue;
      let onCarriageway = false;
      for (let ri = 0; ri < cellRoads.length; ri++) {
        const rd = cellRoads[ri];
        if (rd.kind === 'carpark') continue;
        if (
          ped.x >= rd.x + 14 &&
          ped.x <= rd.x + rd.w - 14 &&
          ped.y >= rd.y + 14 &&
          ped.y <= rd.y + rd.h - 14
        ) {
          onCarriageway = true;
          break;
        }
      }
      if (!onCarriageway) continue;
      obstacles.push({
        x: ped.x,
        y: ped.y,
        radius: 11,
        speed: Math.hypot(ped.vx, ped.vy),
        stopped: false,
        isPedestrian: true,
      });
    }

    const emergencyAmbulances = this.londonLife.getEmergencyAmbulanceVehicles();
    const crashEvents = stepTrafficSystem(
      this.traffic,
      this.map,
      obstacles,
      this.mode === 'onfoot' ? { x: this.foot.x, y: this.foot.y } : null,
      this.camX,
      this.camY,
      this.viewW / DEFAULT_CAMERA_ZOOM,
      this.viewH / DEFAULT_CAMERA_ZOOM,
      dt,
      this.simTime,
      emergencyAmbulances
    );
    for (const ce of crashEvents) {
      this.spawnParticles(ce.x, ce.y, 12, '#fde047', 65, 220, 2, 4.5, 0.14, 0.42);
      this.spawnParticles(ce.x, ce.y, 6, '#fb923c', 45, 165, 2.5, 5, 0.18, 0.46);
      if (Math.hypot(ce.x - this.camX, ce.y - this.camY) < 760) {
        this.sound.playCarCrashCrunch(ce.intensity);
        if (ce.roadRageHorn) {
          this.sound.playCarHorn();
        }
        this.shakeTrauma = Math.min(1, this.shakeTrauma + ce.intensity * 0.18);
      }
      // Significant AI-to-AI vehicle crash -> stop both drivers -> 60% Exchange Details (6-8s) or 40% Road-Rage Fight!
      if (
        ce.vehicleAId !== undefined &&
        ce.vehicleBId !== undefined &&
        (ce.impactSpeed ?? 0) >= 64 &&
        Math.hypot(ce.x - this.camX, ce.y - this.camY) < 880
      ) {
        const va = this.traffic.find((v) => v.id === ce.vehicleAId);
        const vb = this.traffic.find((v) => v.id === ce.vehicleBId);
        if (va && vb) {
          this.npcCrimeSystem.triggerVehicleCrash(va, vb, ce.impactSpeed ?? 95, this.simTime);
        }
      }
    }

    // Respawn traffic smoothly up to 42 vehicles when hijacked vehicles leave a gap
    if (this.traffic.length < 38) {
      this.trafficRespawnTimer += dt;
      if (this.trafficRespawnTimer >= 3.2) {
        this.trafficRespawnTimer = 0;
        const fresh = spawnInitialTraffic(this.map, 1);
        if (fresh[0] && Math.hypot(fresh[0].x - activePos.x, fresh[0].y - activePos.y) > 950) {
          fresh[0].id = Date.now() % 100000 + Math.floor(Math.random() * 1000);
          this.traffic.push(fresh[0]);
        }
      }
    }

    const pSpec = getVehicleSpec(this.player.vehicleId);
    const playerMass = getPlayerVehicleMass(this.player.vehicleId);

    for (let i = 0; i < this.traffic.length; i++) {
      const tv = this.traffic[i];
      // Fast frustum skip for far-away traffic collisions
      if (
        !isInViewportFrustum(
          tv.x,
          tv.y,
          tv.length,
          tv.length,
          this.camX,
          this.camY,
          this.viewW,
          this.viewH,
          VIEWPORT_CULL_MARGIN
        )
      ) {
        continue;
      }

      if (tv.hp <= 0) {
        if (!tv.abandoned) {
          tv.abandoned = true;
          tv.speed *= 0.25;
          if (!(tv.kind === 'moped' && tv.riderEjected) && this.footEnemies.length < 36) {
            const ejectAngle = tv.angle + Math.PI * 0.5;
            const driverX = tv.x + Math.cos(ejectAngle) * (tv.width * 0.5 + 16);
            const driverY = tv.y + Math.sin(ejectAngle) * (tv.width * 0.5 + 16);
            this.footEnemies.push({
              id: this.nextEnemyId++,
              kind: 'fleeing_driver',
              weapon: 'fists',
              x: driverX,
              y: driverY,
              vx: Math.cos(ejectAngle) * 145,
              vy: Math.sin(ejectAngle) * 145,
              angle: ejectAngle,
              hp: 40,
              maxHp: 40,
              radius: 11,
              homeX: driverX,
              homeY: driverY,
              aggro: false,
              walkCycle: 0,
              outfitColor: '#475569',
              accentColor: '#cbd5e1',
              attackType: 'none',
              attackTimer: 0,
              attackWindup: 0,
              attackCooldown: 1,
              knockdownTimer: 0,
              hitFlashTimer: 0,
              taserAimTimer: 0,
              taserCooldown: 99,
              taserTargetX: driverX,
              taserTargetY: driverY,
              koTimer: 0,
              droppedCash: false,
              fleeTimer: 8.5,
            });
          }
        }
        if (Math.random() < dt * 7.5) {
          const hoodX = tv.x + Math.cos(tv.angle) * (tv.length * 0.34);
          const hoodY = tv.y + Math.sin(tv.angle) * (tv.length * 0.34);
          this.spawnParticles(hoodX, hoodY, 1, '#262933', 10, 34, 4.5, 9.5, 0.38, 0.85);
          if (Math.random() < 0.26) {
            this.spawnParticles(hoodX, hoodY, 1, '#fb923c', 22, 75, 1.8, 3.6, 0.14, 0.34);
          }
        }
      }

      if (this.mode === 'driving') {
        const preCarFwdSpeed = Math.max(
          0,
          this.player.vx * Math.cos(this.player.angle) + this.player.vy * Math.sin(this.player.angle)
        );
        const pBody = {
          x: this.player.x,
          y: this.player.y,
          vx: this.player.vx,
          vy: this.player.vy,
          angle: this.player.angle,
          length: pSpec.length,
          width: pSpec.width,
          mass: playerMass,
          speed: this.player.speed,
          angularVel: this.player.angularVel,
        };
        const tvBody = {
          x: tv.x,
          y: tv.y,
          vx: tv.vx,
          vy: tv.vy,
          angle: tv.angle,
          length: tv.length,
          width: tv.width,
          mass: getTrafficVehicleMass(tv.kind),
          speed: tv.speed,
        };
        const impact = resolveVehiclePairCollision(pBody, tvBody);
        if (impact.hit) {
          this.player.x = pBody.x;
          this.player.y = pBody.y;
          this.player.vx = pBody.vx;
          this.player.vy = pBody.vy;
          this.player.speed = Math.hypot(this.player.vx, this.player.vy);
          this.player.angularVel = pBody.angularVel;

          tv.x = tvBody.x;
          tv.y = tvBody.y;
          tv.vx = tvBody.vx;
          tv.vy = tvBody.vy;
          tv.speed = Math.hypot(tv.vx, tv.vy);

          // Re-clamp both vehicles against solid walls so impact knockback NEVER shoves either into a wall
          this.resolvePlayerWallBounds(pSpec);
          resolveVehicleWallCollision(tv, this.map, this.viaductPiers);

          if (impact.intensity > 0.14) {
            tv.hitFlashTimer = 0.1;
            const pDmg = Math.round(impact.damageA * pSpec.armorFactor);
            if (pDmg > 0) this.damageCar(pDmg, impact.intensity);
            if (impact.damageB > 0) {
              tv.hp = Math.max(0, tv.hp - impact.damageB);
            }
            // Directional smash deformation on the struck traffic vehicle!
            tv.smashDamage = applyDirectionalSmashDamage(
              tv.smashDamage,
              tv.angle,
              impact.contactX - tv.x,
              impact.contactY - tv.y,
              impact.intensity,
              { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
            ).damage;

            // Knock AI traffic moped rider flying off onto tarmac!
            if (tv.kind === 'moped' && !tv.riderEjected) {
              if (
                ejectTrafficMopedRider(
                  tv,
                  impact.nx,
                  impact.ny,
                  Math.max(impact.closingSpeed, preCarFwdSpeed),
                  impact.contactX,
                  impact.contactY
                )
              ) {
                this.sound.playBikeCrash(Math.max(0.55, impact.intensity));
                this.showToast('KNOCKED MOPED RIDER OFF BIKE!', 'info', 2.0);
              }
            }

            this.sound.playCarCrashCrunch(Math.max(0.28, impact.intensity));
            if ((tv.hornCooldown ?? 0) <= 0 && !tv.riderEjected) {
              tv.roadRageText = pickRoadRageLine(
                tv.id + Math.floor(this.simTime * 5),
                tv.kind === 'double_decker_bus' || tv.kind === 'box_truck'
              );
              tv.roadRageTimer = 2.8;
              tv.hornCooldown = 4.2;
              this.sound.playCarHorn();
            }
            this.shakeTrauma = Math.min(1, this.shakeTrauma + impact.intensity * 0.42);
            this.spawnParticles(
              impact.contactX,
              impact.contactY,
              Math.round(8 + impact.intensity * 12),
              '#fde047',
              55,
              215,
              2,
              4.5,
              0.14,
              0.42
            );
            this.spawnParticles(
              impact.contactX,
              impact.contactY,
              Math.round(4 + impact.intensity * 6),
              '#fb923c',
              40,
              160,
              2,
              4,
              0.16,
              0.38
            );

            // Apply directional smash damage to Devon's vehicle + high-speed windshield ejection!
            this.applyPlayerCarSmashImpact(
              impact.contactX,
              impact.contactY,
              impact.intensity,
              Math.max(preCarFwdSpeed, impact.closingSpeed),
              -impact.nx,
              -impact.ny
            );
          }
        }
      } else {
        const hitFoot = resolveCircleCircle(
          this.foot.x,
          this.foot.y,
          this.foot.radius,
          tv.x,
          tv.y,
          tv.collisionRadius
        );
        if (hitFoot.hit) {
          const ridingBike = this.microMobility.isRiding() || this.londonLife.isRidingEbike();
          const devonBikeSpeed = Math.hypot(this.foot.vx, this.foot.vy);
          const relClosing = Math.hypot(this.foot.vx - tv.vx, this.foot.vy - tv.vy);
          this.foot.x += hitFoot.nx * hitFoot.overlap;
          this.foot.y += hitFoot.ny * hitFoot.overlap;

          if (ridingBike && (relClosing >= 82 || tv.speed >= 65 || devonBikeSpeed >= 115)) {
            // Dent the struck traffic car & eject moped rider if bike-on-moped crash!
            tv.smashDamage = applyDirectionalSmashDamage(
              tv.smashDamage,
              tv.angle,
              this.foot.x - tv.x,
              this.foot.y - tv.y,
              Math.min(0.55, relClosing / 280),
              { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
            ).damage;
            if (tv.kind === 'moped' && !tv.riderEjected && relClosing >= 90) {
              ejectTrafficMopedRider(tv, -hitFoot.nx, -hitFoot.ny, relClosing, this.foot.x, this.foot.y);
            }
            this.throwDevonOffTwoWheeler(
              hitFoot.nx,
              hitFoot.ny,
              devonBikeSpeed,
              Math.max(relClosing, tv.speed, devonBikeSpeed),
              tv.kind !== 'moped',
              this.foot.x,
              this.foot.y
            );
          } else if (tv.speed > 26) {
            const bumpMph = speedPxToMph(tv.speed);
            if (bumpMph < NON_FATAL_CAR_BUMP_MAX_MPH) {
              if (this.knockDownDevon(hitFoot.nx * 195, hitFoot.ny * 195, 2.35)) {
                this.damageDevonOnFoot(8);
              }
            } else {
              this.knockDownDevon(hitFoot.nx * 235, hitFoot.ny * 235, 2.8);
              this.damageDevonOnFoot(14);
            }
          }
        }
      }
    }
  }

  private smashProp(prop: MapData['props'][number], pushVx: number, pushVy: number): void {
    if (prop.smashed) return;
    prop.smashed = true;
    prop.vx = pushVx;
    prop.vy = pushVy;
    prop.rotVel = (Math.random() - 0.5) * 14;
    prop.respawnTimer = 45;

    const isGlass = prop.kind === 'bus_shelter';
    const debrisColor = isGlass
      ? '#bae6fd'
      : prop.kind === 'market_stall_prop'
      ? prop.color ?? '#f97316'
      : prop.kind === 'traffic_cone'
      ? '#f97316'
      : prop.kind === 'pallet'
      ? '#b45309'
      : '#64748b';
    this.spawnParticles(prop.x, prop.y, isGlass ? 16 : 9, debrisColor, 55, 210, 2, 5, 0.22, 0.55);
    this.sound.playPropSmash(isGlass);
  }

  /**
   * Steps smashable props (debris scatter + respawn) & yellow Gatso speed camera flashes,
   * strictly queried via O(1) 24x24 spatial-grid culling for locked 60fps mobile performance!
   */
  private updateStreetProps(dt: number): void {
    const pSpec = getVehicleSpec(this.player.vehicleId);
    const worldViewW = this.viewW / DEFAULT_CAMERA_ZOOM;
    const worldViewH = this.viewH / DEFAULT_CAMERA_ZOOM;
    const bounds = getVisibleGridBounds(
      this.camX,
      this.camY,
      worldViewW,
      worldViewH,
      VIEWPORT_CULL_MARGIN + 220
    );

    for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
      const gridRow = this.map.cityGrid[row];
      for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
        const cProps = gridRow[col].props;
        for (let i = 0; i < cProps.length; i++) {
          const p = cProps[i];
          if (p.gatsoCooldown && p.gatsoCooldown > 0) {
            p.gatsoCooldown = Math.max(0, p.gatsoCooldown - dt);
          }
          if (p.gatsoFlashTimer && p.gatsoFlashTimer > 0) {
            p.gatsoFlashTimer = Math.max(0, p.gatsoFlashTimer - dt);
          }

          if (p.smashed) {
            p.respawnTimer -= dt;
            if (Math.abs(p.vx) > 2 || Math.abs(p.vy) > 2) {
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              p.angle += p.rotVel * dt;
              const damp = Math.exp(-5.0 * dt);
              p.vx *= damp;
              p.vy *= damp;
              p.rotVel *= damp;
            }
            if (p.respawnTimer <= 0) {
              if (
                !isInViewportFrustum(
                  p.origX,
                  p.origY,
                  40,
                  40,
                  this.camX,
                  this.camY,
                  worldViewW,
                  worldViewH,
                  VIEWPORT_CULL_MARGIN
                )
              ) {
                p.smashed = false;
                p.x = p.origX;
                p.y = p.origY;
                p.angle = p.origAngle;
                p.vx = 0;
                p.vy = 0;
                p.rotVel = 0;
              }
            }
            continue;
          }

          if (
            !isInViewportFrustum(
              p.x,
              p.y,
              Math.max(p.w, p.h) + 60,
              Math.max(p.w, p.h) + 60,
              this.camX,
              this.camY,
              worldViewW,
              worldViewH,
              VIEWPORT_CULL_MARGIN
            )
          ) {
            continue;
          }

          // Yellow Gatso Speed Camera check: ONLY when driving -> £10 fine, ZERO police chase or Wanted Stars!
          if (
            p.kind === 'gatso_camera' &&
            this.mode === 'driving' &&
            this.player.speed >= GATSO_SPEED_THRESHOLD &&
            (!p.gatsoCooldown || p.gatsoCooldown <= 0)
          ) {
            const dist = Math.hypot(this.player.x - p.x, this.player.y - p.y);
            if (dist <= 116) {
              const fine = applySpeedCameraFine({
                mode: this.mode,
                speed: this.player.speed,
                bankedCash: this.save.bankedCash,
                hotCash: this.hotCash,
              });
              if (fine.triggered) {
                p.gatsoFlashTimer = 0.72;
                p.gatsoCooldown = 8.0;
                this.save.bankedCash = fine.bankedCash;
                this.hotCash = fine.hotCash;
                persistSaveData(this.save);
                this.sound.playGatsoDoubleShutter();
                this.showToast(
                  fine.finePaid > 0
                    ? `GATSO SPEED CAMERA FLASH (>45 MPH)! -£${fine.finePaid} FINE`
                    : 'GATSO SPEED CAMERA FLASH (>45 MPH)! £10 FINE',
                  'info',
                  2.4
                );
                this.emitHudSnapshot();
              }
            }
          }

          // Smashable props knocked flying by player vehicle or Met Police!
          if (p.smashable) {
            const propR = Math.max(p.w, p.h) * 0.45;
            if (this.mode === 'driving') {
              const hit = resolveCircleCircle(
                this.player.x,
                this.player.y,
                pSpec.collisionRadius,
                p.x,
                p.y,
                propR
              );
              if (hit.hit) {
                const kickSpeed = Math.max(180, this.player.speed * 1.15);
                this.smashProp(p, -hit.nx * kickSpeed, -hit.ny * kickSpeed);
                this.player.vx *= 0.96;
                this.player.vy *= 0.96;
                this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.12);
                continue;
              }
            }
            for (const cop of this.police) {
              if (cop.disabledTimer > 0) continue;
              const hitC = resolveCircleCircle(cop.x, cop.y, cop.collisionRadius, p.x, p.y, propR);
              if (hitC.hit) {
                this.smashProp(p, -hitC.nx * Math.max(160, cop.speed), -hitC.ny * Math.max(160, cop.speed));
                break;
              }
            }
          }
        }
      }
    }
  }

  private damageCar(amount: number, impactStrength: number): void {
    if (this.player.invulnTimer > 0 || this.defeatDelayTimer > 0 || this.player.wrecked) return;
    const mods = this.getActiveVehicleMods(this.player.vehicleId);
    // Bulletproof tyres absorb half of small-arms/moderate damage and keep wheels intact
    const effectiveAmount = mods?.bulletproofTyres ? Math.max(1, Math.round(amount * 0.72)) : amount;
    const wasAboveFireThreshold = this.player.hp >= VEHICLE_FIRE_THRESHOLD_HP;
    let nextHp = Math.max(0, this.player.hp - effectiveAmount);
    // Guarantee the 3.5-second bonnet fire warning before explosion when dropping below 15 HP!
    if (wasAboveFireThreshold && nextHp <= 0) {
      nextHp = 5;
    }
    this.player.hp = nextHp;
    this.player.hitFlashTimer = 0.08;
    this.player.invulnTimer = 0.42;
    if (impactStrength > 0.55) {
      this.hitstopTimer = 0.045;
    }
    if (this.player.hp <= 0) {
      // Already burning or fatal secondary hit -> explode & eject Devon on foot with 35 HP!
      this.player.fireTimer = 0;
      this.exitCarToFoot(true);
    }
  }

  private hasPoliceLineOfSight(): boolean {
    if (this.wantedStars <= 0 || this.foot.underArch) return false;
    const target = { x: this.foot.x, y: this.foot.y, underArch: this.foot.underArch };
    const copClose = this.police.some(
      (c) =>
        c.disabledTimer <= 0 &&
        canSeePlayer({ x: c.x, y: c.y, maxRange: 440 }, target, this.map, this.viaductPiers)
    );
    const officerClose = this.footEnemies.some(
      (e) =>
        (e.kind === 'officer' || e.kind === 'swat') &&
        e.koTimer <= 0 &&
        canSeePlayer({ x: e.x, y: e.y, maxRange: 420 }, target, this.map, this.viaductPiers)
    );
    return copClose || officerClose;
  }

  private damageDevonOnFoot(amount: number, source: 'police' | 'rival' | 'traffic' = 'rival'): void {
    if (this.foot.invulnTimer > 0 || this.defeatDelayTimer > 0 || this.arrestOverlay !== null) return;
    const dmgRes = applyDevonFootDamage(this.foot.hp, this.foot.armor, amount);
    this.foot.hp = dmgRes.hp;
    if (dmgRes.armor !== this.foot.armor) {
      this.foot.armor = dmgRes.armor;
      this.save.armor = Math.round(this.foot.armor);
      persistSaveData(this.save);
    }
    this.foot.hitFlashTimer = 0.1;
    this.foot.invulnTimer = 0.62;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
    if (dmgRes.armorAbsorbed > 0) {
      this.spawnParticles(this.foot.x, this.foot.y, 7, '#38bdf8', 35, 130, 2, 4, 0.14, 0.3);
    }
    if (this.foot.hp <= 0) {
      if (source === 'police' && this.wantedStars >= 1) {
        this.triggerPoliceArrest();
      } else {
        this.triggerGameOver('knocked_out');
      }
    }
  }

  /**
   * Public handler for the compact translucent Section 1 Stop & Search bottom prompt.
   * Complying unarmed lets Devon walk free; complying with any blade/crowbar/firearm confiscates
   * all carried weapons and transfers him into the walkable Police Station custody cell.
   * Running triggers a 1★ foot chase.
   */
  public respondToStopSearch(choice: 'comply' | 'run'): void {
    const state = this.stopSearchState;
    if (!state) return;
    this.stopSearchState = null;
    this.stopSearchCooldown = STOP_SEARCH_COOLDOWN_SEC;

    const officer = this.footEnemies.find((e) => e.id === state.officerId);
    if (officer) {
      officer.stopSearchChecked = true;
    }

    if (choice === 'comply') {
      const hasIllegalWeapon = Boolean(this.foot.equippedMachete || this.save.hasCrowbar);
      if (!hasIllegalWeapon) {
        if (officer) {
          officer.chatText = 'All clear mate, enjoy your evening.';
          officer.chatTimer = 3.2;
        }
        this.showToast('SECTION 1 STOP & SEARCH CLEAR — WALK FREE', 'spray', 2.6);
        this.emitHudSnapshot();
      } else {
        const stripped = stripAllWeaponsOnMissionDeath(this.save);
        this.save = stripped.save;
        this.foot.equippedMachete = null;
        this.foot.hasCrowbarEquipped = false;
        persistSaveData(this.save);
        if (officer) {
          const arrestLine = pickEnemySpotLine('police_arrest', officer.id + Math.floor(this.simTime));
          officer.chatText = arrestLine;
          officer.chatTimer = 3.2;
          speakLine(arrestLine, 'police', false);
        }
        this.showToast('STOP & SEARCH: WEAPONS CONFISCATED — ARRESTED!', 'heat', 3.5);
        this.enterWalkablePoliceCustody('STOP & SEARCH — ILLEGAL WEAPONS CONFISCATED · BAILED');
      }
    } else {
      this.wantedStars = Math.max(1, this.wantedStars);
      this.peakWanted = Math.max(this.peakWanted, this.wantedStars);
      this.extraHeat = Math.max(this.extraHeat, 180);
      this.sound.playWantedUp();
      if (officer) {
        officer.isPatrolOfficer = false;
        officer.aggro = true;
        const chaseLine = pickEnemySpotLine('police_pursuit', officer.id + Math.floor(this.simTime * 3));
        officer.chatText = chaseLine;
        officer.chatTimer = 3.2;
        speakLine(chaseLine, 'police', false);
      }
      this.showToast('BOLTED FROM STOP & SEARCH — 1★ MET PURSUIT!', 'heat', 3.0);
      this.emitHudSnapshot();
    }
  }

  private updatePatrolOfficersAndStopSearch(dt: number): void {
    if (this.phase !== 'playing' || this.activeInterior !== null || this.isFinalePoliceDisabled()) return;

    // 1. Tick active 3.5s Stop & Search prompt countdown
    if (this.stopSearchState) {
      const off = this.footEnemies.find((e) => e.id === this.stopSearchState?.officerId);
      if (!off || off.koTimer > 0 || this.wantedStars > 0 || this.mode !== 'onfoot') {
        this.stopSearchState = null;
        this.emitHudSnapshot();
      } else {
        const dist = Math.hypot(off.x - this.foot.x, off.y - this.foot.y);
        off.vx = 0;
        off.vy = 0;
        off.angle = Math.atan2(this.foot.y - off.y, this.foot.x - off.x);
        this.stopSearchState.remainingSec = Math.max(0, this.stopSearchState.remainingSec - dt);
        if (dist > 195) {
          this.respondToStopSearch('run');
        } else if (this.stopSearchState.remainingSec <= 0) {
          this.respondToStopSearch(dist > 160 ? 'run' : 'comply');
        }
      }
      return;
    }

    // 2. Maintain 1-2 peaceful patrolling Met foot officers on streets near Devon at 0★
    this.patrolOfficerSpawnAccum += dt;
    if (this.wantedStars === 0 && this.patrolOfficerSpawnAccum >= 3.2) {
      this.patrolOfficerSpawnAccum = 0;
      const activePatrols = this.footEnemies.filter((e) => e.isPatrolOfficer && e.koTimer <= 0);
      if (activePatrols.length < 2) {
        const activePos = this.getActivePosition();
        const ang = Math.random() * Math.PI * 2;
        const dist = 340 + Math.random() * 260;
        const sx = Math.max(300, Math.min(this.map.worldSize - 300, activePos.x + Math.cos(ang) * dist));
        const sy = Math.max(300, Math.min(this.map.worldSize - 300, activePos.y + Math.sin(ang) * dist));
        if (isPointClearOfBuildings(sx, sy, 22, this.map)) {
          const patrolCop: FootEnemy = {
            id: this.nextEnemyId++,
            kind: 'officer',
            weapon: 'fists',
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            angle: Math.random() * Math.PI * 2,
            hp: 80,
            maxHp: 80,
            radius: 12,
            homeX: sx,
            homeY: sy,
            aggro: false,
            walkCycle: 0,
            outfitColor: '#1e3a8a',
            accentColor: '#facc15',
            attackType: 'none',
            attackTimer: 0,
            attackWindup: 0,
            attackCooldown: 0.6,
            knockdownTimer: 0,
            hitFlashTimer: 0,
            taserAimTimer: 0,
            taserCooldown: 2.0,
            taserTargetX: sx,
            taserTargetY: sy,
            koTimer: 0,
            droppedCash: false,
            headwear: 'police_cap',
            knockdownState: 'standing',
            isPatrolOfficer: true,
            stopSearchChecked: false,
          };
          this.footEnemies.push(patrolCop);
        }
      }
    }

    // 3. Trigger rare Section 1 Stop & Search when walking within 130px of a patrolling officer at 0★ (240s cooldown)
    if (
      this.wantedStars === 0 &&
      this.mode === 'onfoot' &&
      this.stopSearchCooldown <= 0 &&
      !this.story.isCutsceneActive() &&
      !this.story.isMissionActive() &&
      !this.microMobility.isRiding() &&
      !this.londonLife.isRidingEbike()
    ) {
      for (let i = 0; i < this.footEnemies.length; i++) {
        const e = this.footEnemies[i];
        if (!e.isPatrolOfficer || e.stopSearchChecked || e.koTimer > 0) continue;
        const d = Math.hypot(e.x - this.foot.x, e.y - this.foot.y);
        if (d <= STOP_SEARCH_TRIGGER_DIST_PX) {
          this.stopSearchState = {
            officerId: e.id,
            remainingSec: STOP_SEARCH_DURATION_SEC,
            maxSec: STOP_SEARCH_DURATION_SEC,
          };
          const stopLine = pickEnemySpotLine('police_stop', e.id + Math.floor(this.simTime));
          e.chatText = stopLine;
          e.chatTimer = STOP_SEARCH_DURATION_SEC + 0.6;
          e.vx = 0;
          e.vy = 0;
          speakLine(stopLine, 'police', false);
          this.sound.playTextChime();
          this.emitHudSnapshot();
          break;
        }
      }
    }
  }

  private enterWalkablePoliceCustody(bannerText: string): void {
    const ps = this.map.policeStation;
    const hadMission = this.story.isMissionActive() || this.sideMissions.isActive();
    if (this.story.isMissionActive()) {
      this.story.cancelActiveMissionForHospital(this.map, this.getStoryCallbacks());
    }
    if (this.sideMissions.isActive()) {
      this.sideMissions.abandon(this.getSideMissionCallbacks(), true);
    }

    const settled = applyPoliceArrest({
      hotCash: this.hotCash,
      bankedCash: this.save.bankedCash,
      equippedMachete: this.foot.equippedMachete,
      stashedMachetes: this.save.stashedMachetes,
    });
    const stripped = stripAllWeaponsOnMissionDeath(this.save);
    this.save = {
      ...stripped.save,
      bankedCash: settled.bankedCash,
      equippedMachete: null,
    };
    this.hotCashLost += this.hotCash;
    this.hotCash = 0;
    this.foot.equippedMachete = null;
    this.foot.hasCrowbarEquipped = false;
    this.foot.hp = settled.hp;
    this.foot.stunTimer = 0;
    this.foot.knockdownState = 'standing';
    this.foot.knockdownTimer = 0;
    this.wantedStars = 0;
    this.extraHeat = 0;
    this.taxiProvoked = false;
    this.bustedTimer = 0;
    this.policePinTimer = 0;
    this.activeRobbingShop = null;
    this.pryTillTarget = null;
    this.stopSearchState = null;
    this.arrestOverlay = null;
    this.arrestTimer = 0;
    this.police = [];
    this.footEnemies = this.footEnemies.filter((e) => e.kind === 'rival');
    this.taserDarts = [];
    this.roadblocks = [];
    this.helicopter.active = false;
    persistSaveData(this.save);

    this.mode = 'onfoot';
    this.foot.x = ps.releaseX;
    this.foot.y = ps.releaseY;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.foot.angle = Math.PI / 2;
    this.foot.invulnTimer = 2.0;
    this.camX = ps.releaseX;
    this.camY = ps.releaseY;

    const returnPos: OutdoorReturnPos = {
      x: ps.releaseX,
      y: ps.releaseY,
      angle: Math.PI / 2,
    };
    this.activeInterior = 'police_station';
    this.outdoorReturnPos = returnPos;
    this.nearbyInteriorDoor = null;
    this.interiorAttackQueued = false;
    this.clearInputs();
    this.sound.playGameOver();
    this.interiorManager.enter('police_station', returnPos, {
      shopId: 'police_station',
      shopName: 'CROW HEATH POLICE STATION',
      arrestMode: true,
      arrestBanner: hadMission
        ? 'ARRESTED — MISSION FAILED & ILLEGAL WEAPONS CONFISCATED'
        : bannerText,
    });
    // Single authoritative banner via interiorHud.statusNote (avoid stacking duplicate toasts!)
    this.toastText = null;
    this.toastTimer = 0;
    this.missionWeaponLossBanner = null;
    this.missionWeaponLossTimer = 0;
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  /**
   * Mandatory universal Hospital A&E respawn whenever Devon's HP reaches 0 —
   * including during ANY Story Mission, Side Mission, Drez Hideout duel, or Free Roam.
   * Immediately cancels the active mission, strips all carried weapons, charges the A&E fee,
   * restores 100 HP, and spawns Devon beside the curtained A&E bed inside Crow Heath General.
   */
  private handleUniversalHospitalRespawn(customBanner?: string): void {
    const hadStory = this.story.isMissionActive();
    const hadSide = this.sideMissions.isActive();
    const hadMission = hadStory || hadSide;

    if (hadStory) {
      this.story.cancelActiveMissionForHospital(this.map, this.getStoryCallbacks());
    }
    if (hadSide) {
      this.sideMissions.abandon(this.getSideMissionCallbacks(), true);
    }

    const stripped = stripAllWeaponsOnMissionDeath(this.save);
    this.save = stripped.save;
    const bill = Math.min(HOSPITAL_BILL_FEE, Math.max(0, this.save.bankedCash));
    if (bill > 0) {
      this.save.bankedCash = Math.max(0, this.save.bankedCash - bill);
    }
    this.foot.equippedMachete = null;
    this.foot.hasCrowbarEquipped = false;
    persistSaveData(this.save);

    this.hotCashLost += this.hotCash;
    this.hotCash = 0;
    this.wantedStars = 0;
    this.extraHeat = 0;
    this.bustedTimer = 0;
    this.policePinTimer = 0;
    this.stopSearchState = null;
    this.police = [];
    this.footEnemies = this.footEnemies.filter((e) => e.kind === 'rival');
    this.roadblocks = [];
    this.taserDarts = [];
    this.helicopter.active = false;
    this.defeatDelayTimer = 0;

    this.mode = 'onfoot';
    this.foot.hp = this.foot.maxHp;
    this.foot.stunTimer = 0;
    this.foot.knockdownState = 'standing';
    this.foot.knockdownTimer = 0;
    this.foot.invulnTimer = 2.0;
    this.player.wrecked = false;
    this.player.hp = this.player.maxHp;
    this.player.fireTimer = 0;

    const hosp = this.map.hospital;
    const exitPos: OutdoorReturnPos = {
      x: hosp.doorX,
      y: hosp.doorY - 26,
      angle: -Math.PI / 2,
    };
    this.foot.x = exitPos.x;
    this.foot.y = exitPos.y;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.camX = exitPos.x;
    this.camY = exitPos.y;

    const banner =
      customBanner ??
      (hadMission
        ? 'HOSPITALIZED — MISSION FAILED & WEAPONS LOST'
        : bill > 0
        ? `HOSPITALIZED AT CROW HEATH A&E — WEAPONS LOST (-£${bill})`
        : 'HOSPITALIZED AT CROW HEATH A&E — WEAPONS LOST');
    // Single authoritative banner via interiorHud.statusNote (prevent triple-stacked banners!)
    this.missionWeaponLossBanner = null;
    this.missionWeaponLossTimer = 0;
    this.toastText = null;
    this.toastTimer = 0;

    this.activeInterior = 'hospital';
    this.outdoorReturnPos = exitPos;
    this.nearbyInteriorDoor = null;
    this.interiorAttackQueued = false;
    this.clearInputs();
    this.sound.playGameOver();
    this.interiorManager.enter('hospital', exitPos, {
      shopId: 'hospital',
      shopName: 'CROW HEATH GENERAL A&E',
      hospitalRespawnMode: true,
      hospitalBanner: banner,
    });
    this.needsPausedRender = true;
    this.emitHudSnapshot();
  }

  private triggerPoliceArrest(): void {
    if (this.arrestOverlay !== null || this.defeatDelayTimer > 0 || this.phase === 'gameover') return;
    if (this.foot.hp <= 0) {
      this.handleUniversalHospitalRespawn();
      return;
    }
    speakLine(pickEnemySpotLine('police_arrest', Math.floor(this.simTime * 5)), 'police', false);
    this.enterWalkablePoliceCustody('PROCESSED & BAILED — ILLEGAL WEAPONS CONFISCATED');
  }

  private completePoliceRelease(): void {
    const ps = this.map.policeStation;
    this.arrestOverlay = null;
    this.arrestTimer = 0;
    this.mode = 'onfoot';
    this.foot.x = ps.releaseX;
    this.foot.y = ps.releaseY;
    this.foot.vx = 0;
    this.foot.vy = 0;
    this.foot.angle = Math.PI / 2;
    this.foot.hp = 75;
    this.foot.stunTimer = 0;
    this.foot.invulnTimer = 2.0;
    this.wantedStars = 0;
    this.extraHeat = 0;
    this.bustedTimer = 0;
    this.policePinTimer = 0;

    // Clear pursuing Met Police vehicles, foot officers & roadblocks
    this.police = [];
    this.footEnemies = this.footEnemies.filter((e) => e.kind === 'rival');
    this.taserDarts = [];
    this.roadblocks = [];
    this.helicopter.active = false;

    this.camX = this.foot.x;
    this.camY = this.foot.y;
    this.clearInputs();
    this.sound.setLoopsActive(true);
    this.showToast('RELEASED FROM CROW HEATH POLICE STATION · 75 HP · 0★', 'info', 3.4);
    this.emitHudSnapshot();
  }

  private triggerGameOver(reason: GameOverReason): void {
    if (this.defeatDelayTimer > 0 || this.phase === 'gameover') return;
    // Universal NHS Hospital A&E respawn for EVERY KO/death (including inside Story & Side Missions!)
    if (reason === 'knocked_out' || this.foot.hp <= 0) {
      this.handleUniversalHospitalRespawn();
      return;
    }
    // Vehicle wrecked during a Story/Side mission fails the job without killing Devon
    if (this.story.isMissionActive() || this.sideMissions.isActive()) {
      this.wantedStars = 0;
      this.extraHeat = 0;
      this.police = [];
      this.roadblocks = [];
      this.taserDarts = [];
      this.helicopter.active = false;
      this.foot.hp = 85;
      this.foot.stunTimer = 0;
      this.player.wrecked = false;
      this.player.hp = this.player.maxHp;
      this.clearInputs();
      this.sound.playGameOver();
      if (this.story.isMissionActive()) {
        this.story.failActiveMission(
          reason === 'wrecked' ? 'YOUR GETAWAY MOTOR WAS WRECKED!' : 'LIFTED BY MET POLICE!',
          this.getStoryCallbacks()
        );
      } else if (this.sideMissions.isActive()) {
        this.sideMissions.abandon(this.getSideMissionCallbacks(), true);
      }
      this.emitHudSnapshot();
      return;
    }
    this.gameOverReason = reason;
    this.hotCashLost = this.hotCash;
    this.hotCash = 0;
    this.extraHeat = 0;
    this.clearInputs();
    this.sound.playGameOver();
    this.defeatDelayTimer = 0.55;
    this.emitHudSnapshot();
  }

  private getTargetPoliceMix(): PoliceArchetype[] {
    if (this.isFinalePoliceDisabled()) return [];
    return getTargetPoliceMixForStars(this.wantedStars);
  }

  private spawnPoliceUnit(
    archetype: PoliceArchetype,
    overrideX?: number,
    overrideY?: number
  ): void {
    if (this.isFinalePoliceDisabled()) return;
    const activePos = this.getActivePosition();
    let best = { x: this.map.roundabout.cx, y: this.map.roundabout.cy };
    if (overrideX !== undefined && overrideY !== undefined) {
      best = { x: overrideX, y: overrideY };
    } else {
      let bestScore = Infinity;
      for (const node of this.map.trafficNodes) {
        const d = Math.hypot(node.x - activePos.x, node.y - activePos.y);
        if (d < 500 || d > 1650) continue;
        const score = Math.abs(d - 820);
        if (score < bestScore) {
          bestScore = score;
          best = node;
        }
      }
    }

    const stats: Record<
      PoliceArchetype,
      { hp: number; w: number; l: number; r: number; speed: number; accel: number; turn: number }
    > = {
      panda: { hp: 75, w: 34, l: 62, r: 19.2, speed: 385, accel: 360, turn: 3.1 },
      interceptor: { hp: 95, w: 36, l: 66, r: 20.4, speed: 475, accel: 460, turn: 3.3 },
      carrier: { hp: 190, w: 46, l: 84, r: 32.0, speed: 395, accel: 310, turn: 2.3 },
      tactical: { hp: 135, w: 41, l: 73, r: 24.0, speed: 525, accel: 510, turn: 3.4 },
      swat_suv: { hp: 290, w: 46, l: 84, r: 29.0, speed: 510, accel: 480, turn: 2.9 },
    };

    const s = stats[archetype];
    const jitter = overrideX !== undefined ? 0 : (Math.random() - 0.5) * 40;
    this.police.push({
      id: this.nextPoliceId++,
      archetype,
      x: best.x + jitter,
      y: best.y + jitter,
      vx: 0,
      vy: 0,
      angle: Math.atan2(activePos.y - best.y, activePos.x - best.x),
      steerAngle: 0,
      speed: 0,
      hp: s.hp,
      maxHp: s.hp,
      width: s.w,
      length: s.l,
      collisionRadius: s.r,
      maxSpeed: s.speed,
      accel: s.accel,
      turnRate: s.turn,
      sirenPhase: Math.random() * 10,
      hitFlashTimer: 0,
      stuckTimer: 0,
      ramWindup: 0,
      ramCooldown: 2 + Math.random() * 2,
      disabledTimer: 0,
      patrolTargetX: this.map.roundabout.cx,
      patrolTargetY: this.map.roundabout.cy,
      officersDeployed: 0,
      occupantsRemaining: archetype === 'swat_suv' || archetype === 'carrier' ? 3 : 2,
      doorsOpen: false,
      doorOpenProgress: 0,
      abandoned: false,
      bailoutCooldown: 0,
    });
  }

  private deployOfficerFromPoliceCar(cop: PoliceUnit): void {
    const activeOfficers = this.footEnemies.filter(
      (e) => (e.kind === 'officer' || e.kind === 'swat') && e.koTimer <= 0
    ).length;
    if (activeOfficers >= 8) return;

    const isSwat = cop.archetype === 'swat_suv' || this.wantedStars >= 5;
    const side = cop.officersDeployed % 2 === 0 ? 1 : -1;
    const spawnAngle = cop.angle + side * (Math.PI / 2);
    const sx = cop.x + Math.cos(spawnAngle) * (cop.width * 0.5 + 18);
    const sy = cop.y + Math.sin(spawnAngle) * (cop.width * 0.5 + 18);

    const officer: FootEnemy = {
      id: this.nextEnemyId++,
      kind: isSwat ? 'swat' : 'officer',
      weapon: 'fists',
      isGunman: isSwat,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      angle: cop.angle,
      hp: isSwat ? 155 : 80,
      maxHp: isSwat ? 155 : 80,
      radius: isSwat ? 13 : 12,
      homeX: sx,
      homeY: sy,
      aggro: true,
      walkCycle: 0,
      outfitColor: isSwat ? '#090b10' : '#1e3a8a',
      accentColor: isSwat ? '#ef4444' : '#facc15',
      attackType: 'none',
      attackTimer: 0,
      attackWindup: 0,
      attackCooldown: 0.45,
      knockdownTimer: 0,
      hitFlashTimer: 0,
      taserAimTimer: 0,
      taserCooldown: isSwat ? 99 : 1.4,
      taserTargetX: sx,
      taserTargetY: sy,
      fireCooldown: isSwat ? 0.35 : 0,
      laserAimTimer: isSwat ? 0.25 : 0,
      laserTargetX: this.getActivePosition().x,
      laserTargetY: this.getActivePosition().y,
      burstRemaining: 0,
      burstInterval: 0,
      muzzleFlashTimer: 0,
      strafeDir: cop.officersDeployed % 2 === 0 ? 1 : -1,
      koTimer: 0,
      droppedCash: false,
      headwear: isSwat ? 'none' : 'police_cap',
      knockdownState: 'standing',
    };
    resolveWorldCollisions(officer, officer.radius, this.map, this.viaductPiers, true);
    this.footEnemies.push(officer);
    cop.officersDeployed += 1;
    this.sound.playCarDoor();
    this.showToast(
      isSwat
        ? 'ARMED SWAT DEPLOYED · LASER MACHINE GUNS!'
        : 'MET FOOT OFFICERS DEPLOYED · WATCH FOR TASERS!',
      'heat',
      2.6
    );
  }

  private spawnRoadblocks(): void {
    if (this.roadblocks.filter((r) => !r.smashed).length >= 3) return;
    const activePos = this.getActivePosition();
    for (const node of this.map.trafficNodes) {
      // Skip roundabout centers for roadblocks
      if (this.map.roundabouts.some((rb) => Math.hypot(node.x - rb.cx, node.y - rb.cy) < rb.outerRadius + 60)) {
        continue;
      }
      const dist = Math.hypot(node.x - activePos.x, node.y - activePos.y);
      if (dist > 360 && dist < 1150) {
        const exists = this.roadblocks.some(
          (r) => !r.smashed && Math.hypot(r.x - node.x, r.y - node.y) < 160
        );
        if (!exists) {
          const isHoriz = Math.abs(node.x - activePos.x) > Math.abs(node.y - activePos.y);
          this.roadblocks.push({
            id: this.nextRoadblockId++,
            x: node.x,
            y: node.y,
            angle: isHoriz ? Math.PI / 2 : 0,
            width: 112,
            height: 20,
            hp: 60,
            smashed: false,
          });
          if (this.roadblocks.filter((r) => !r.smashed).length >= 3) break;
        }
      }
    }
  }

  private updateRoadblocks(): void {
    const pSpec = getVehicleSpec(this.player.vehicleId);
    for (const rb of this.roadblocks) {
      if (rb.smashed) continue;
      const isVert = Math.abs(Math.sin(rb.angle)) > 0.7;
      const rw = isVert ? rb.height : rb.width;
      const rh = isVert ? rb.width : rb.height;

      if (this.mode === 'driving') {
        const hit = resolveCircleRect(
          this.player.x,
          this.player.y,
          pSpec.collisionRadius,
          rb.x - rw * 0.5,
          rb.y - rh * 0.5,
          rw,
          rh
        );
        if (hit.hit) {
          const heavyRammer = pSpec.ramPower >= 1.85;
          const smashThreshold = heavyRammer ? 125 : 270;
          if (this.player.speed >= smashThreshold) {
            rb.smashed = true;
            this.player.vx *= heavyRammer ? 0.92 : 0.65;
            this.player.vy *= heavyRammer ? 0.92 : 0.65;
            this.damageCar(Math.round(14 * pSpec.armorFactor), 0.6);
            this.sound.playImpact(0.8);
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
            this.hitstopTimer = 0.045;
            this.spawnParticles(rb.x, rb.y, 20, '#facc15', 70, 240, 3, 7, 0.3, 0.7);
            this.spawnParticles(rb.x, rb.y, 12, '#3b82f6', 60, 210, 3, 6, 0.25, 0.6);
            this.showToast('SMASHED THROUGH ROADBLOCK!', 'info', 1.8);
          } else {
            this.player.x += hit.nx * hit.overlap;
            this.player.y += hit.ny * hit.overlap;
            this.player.vx *= -0.25;
            this.player.vy *= -0.25;
            this.sound.playImpact(0.35);
          }
        }
      } else {
        const hitFoot = resolveCircleRect(
          this.foot.x,
          this.foot.y,
          this.foot.radius,
          rb.x - rw * 0.5,
          rb.y - rh * 0.5,
          rw,
          rh
        );
        if (hitFoot.hit) {
          this.foot.x += hitFoot.nx * hitFoot.overlap;
          this.foot.y += hitFoot.ny * hitFoot.overlap;
        }
      }
    }
  }

  private updatePoliceSystem(dt: number): number {
    if (this.isFinalePoliceDisabled()) {
      this.purgePoliceForFinale();
      return 0;
    }
    const desiredMix = this.getTargetPoliceMix();
    const activePos = this.getActivePosition();
    if (this.tpacCalloutCooldown > 0) {
      this.tpacCalloutCooldown = Math.max(0, this.tpacCalloutCooldown - dt);
    }
    if (this.policeRamStarCooldown > 0) {
      this.policeRamStarCooldown = Math.max(0, this.policeRamStarCooldown - dt);
    }

    this.police = this.police.filter((c) => c.disabledTimer <= 0 || c.disabledTimer > 0.01);

    if (desiredMix.length > 0) {
      this.policeSpawnTimer -= dt;
      if (this.policeSpawnTimer <= 0) {
        const activeCops = this.police.filter((c) => c.disabledTimer <= 0);
        if (activeCops.length < desiredMix.length) {
          const nextType = desiredMix[activeCops.length] ?? 'panda';
          this.spawnPoliceUnit(nextType);
          this.policeSpawnTimer = 2.8;
        }
      }
    }

    const pSpec = getVehicleSpec(this.player.vehicleId);
    const taxiStealthActive =
      this.mode === 'driving' &&
      Boolean(pSpec.taxiStealth) &&
      this.wantedStars === 1 &&
      !this.taxiProvoked;
    let pinningCount = 0;

    // Assign coordinated Met Police TPAC pack indices across active units
    const packIndexById = new Map<number, number>();
    let packCursor = 0;
    for (let k = 0; k < this.police.length; k++) {
      if (this.police[k].disabledTimer <= 0) {
        packIndexById.set(this.police[k].id, packCursor++);
      }
    }

    const targetSpeed = Math.hypot(activePos.vx, activePos.vy);

    for (let i = this.police.length - 1; i >= 0; i--) {
      const cop = this.police[i];
      if (cop.hitFlashTimer > 0) cop.hitFlashTimer -= dt;
      if ((cop.bailoutCooldown ?? 0) > 0) {
        cop.bailoutCooldown = Math.max(0, (cop.bailoutCooldown ?? 0) - dt);
      }
      const copDoorTarget = cop.doorsOpen ? 1 : 0;
      cop.doorOpenProgress = stepDoorOpenValue(cop.doorOpenProgress, copDoorTarget, dt);
      cop.leftDoorOpen = stepDoorOpenValue(cop.leftDoorOpen, copDoorTarget, dt);
      cop.rightDoorOpen = stepDoorOpenValue(cop.rightDoorOpen, copDoorTarget, dt);
      cop.rearLeftDoorOpen = stepDoorOpenValue(cop.rearLeftDoorOpen, copDoorTarget, dt);
      cop.rearRightDoorOpen = stepDoorOpenValue(cop.rearRightDoorOpen, copDoorTarget, dt);

      if (cop.disabledTimer > 0) {
        cop.disabledTimer -= dt;
        const wreckDecay = Math.exp(-6.4 * dt);
        cop.vx *= wreckDecay;
        cop.vy *= wreckDecay;
        if (Math.hypot(cop.vx, cop.vy) < 8) {
          cop.vx = 0;
          cop.vy = 0;
        }
        cop.x += cop.vx * dt;
        cop.y += cop.vy * dt;
        cop.speed = Math.hypot(cop.vx, cop.vy);
        resolveVehicleWallCollision(cop, this.map, this.viaductPiers);
        if (!cop.abandoned && (cop.occupantsRemaining ?? 0) > 0) {
          cop.doorsOpen = true;
          this.deployOfficerFromPoliceCar(cop);
          cop.occupantsRemaining = 0;
          cop.abandoned = true;
        }
        if (Math.random() < 0.32) {
          this.spawnParticles(cop.x, cop.y, 1, '#27272a', 10, 34, 5, 11, 0.32, 0.72);
          if (Math.random() < 0.28) {
            this.spawnParticles(cop.x, cop.y, 2, '#fb923c', 25, 85, 2, 4, 0.14, 0.32);
          }
        }
        if (cop.disabledTimer <= 0.01) {
          this.police.splice(i, 1);
        }
        continue;
      }

      // Empty police vehicle left idling on the road with open doors after all officers bailed out (hijackable mid-fight!)
      if (cop.abandoned) {
        const distAbandoned = Math.hypot(activePos.x - cop.x, activePos.y - cop.y);
        if (distAbandoned > 1650) {
          this.police.splice(i, 1);
          continue;
        }
        cop.vx *= Math.exp(-5.5 * dt);
        cop.vy *= Math.exp(-5.5 * dt);
        cop.x += cop.vx * dt;
        cop.y += cop.vy * dt;
        cop.speed = Math.hypot(cop.vx, cop.vy);
        resolveVehicleWallCollision(cop, this.map, this.viaductPiers);
        continue;
      }

      const distToPlayer = Math.hypot(activePos.x - cop.x, activePos.y - cop.y);
      const copOffScreen =
        Math.abs(cop.x - this.camX) > this.viewW * 0.72 ||
        Math.abs(cop.y - this.camY) > this.viewH * 0.72;
      // Immediately despawn/recycle off-screen Met police cars within 350px of any map border
      if (copOffScreen && isWithinBorderDespawnZone(cop.x, cop.y, this.map.worldSize)) {
        this.police.splice(i, 1);
        continue;
      }
      if (this.wantedStars === 0 && distToPlayer > 1400) {
        this.police.splice(i, 1);
        continue;
      }

      // Real building-raycast Line-of-Sight check for this police vehicle
      const copHasVisual =
        this.wantedStars > 0 &&
        !taxiStealthActive &&
        canSeePlayer(
          { x: cop.x, y: cop.y, maxRange: 560 },
          { x: activePos.x, y: activePos.y, underArch: activePos.underArch },
          this.map,
          this.viaductPiers
        );
      if (copHasVisual) {
        cop.searchingLkp = false;
        cop.searchLkpX = activePos.x;
        cop.searchLkpY = activePos.y;
      }

      // Only re-route far-behind police cars while Met actually has active visual (NEVER teleport onto a hidden Devon!)
      if (
        this.wantedStars > 0 &&
        this.policeHasVisual &&
        !taxiStealthActive &&
        !activePos.underArch &&
        distToPlayer > 1280
      ) {
        const aheadX = activePos.x + Math.cos(activePos.angle) * 520;
        const aheadY = activePos.y + Math.sin(activePos.angle) * 520;
        let bestNode: { x: number; y: number } | null = null;
        let bestScore = Infinity;
        for (let nIdx = 0; nIdx < this.map.trafficNodes.length; nIdx++) {
          const node = this.map.trafficNodes[nIdx];
          if (!isSafeInteriorTrafficNode(node, this.map.worldSize)) continue;
          const dPlayer = Math.hypot(node.x - activePos.x, node.y - activePos.y);
          if (dPlayer < 580 || dPlayer > 940) continue;
          const score = Math.hypot(node.x - aheadX, node.y - aheadY);
          if (score < bestScore) {
            bestScore = score;
            bestNode = node;
          }
        }
        if (bestNode) {
          cop.x = bestNode.x;
          cop.y = bestNode.y;
          cop.angle = Math.atan2(activePos.y - bestNode.y, activePos.x - bestNode.x);
          cop.vx = Math.cos(cop.angle) * 210;
          cop.vy = Math.sin(cop.angle) * 210;
          cop.stuckTimer = 0;
          cop.stuckWatchdog = 0;
        }
      }

      // Automatic Dual-Officer Foot Bail-Out: when a pursuing Met Police car catches up within 170px of Devon
      // on foot OR slows below 10 mph beside him, swing BOTH front doors open and deploy BOTH officers immediately!
      const occupantsLeft =
        cop.occupantsRemaining ??
        Math.max(0, (cop.archetype === 'swat_suv' || cop.archetype === 'carrier' ? 3 : 2) - cop.officersDeployed);
      const wantsDualFootBailout = shouldPoliceDualBailOut({
        activeChase: this.wantedStars > 0 && !taxiStealthActive,
        playerOnFoot: this.mode === 'onfoot',
        distToPlayer,
        speedPx: cop.speed,
        occupantsRemaining: occupantsLeft,
      });
      if (wantsDualFootBailout) {
        cop.doorsOpen = true;
        cop.leftDoorOpen = 1;
        cop.rightDoorOpen = 1;
        cop.vx *= 0.25;
        cop.vy *= 0.25;
        let leftNow = occupantsLeft;
        const deployCount = Math.min(2, leftNow);
        for (let d = 0; d < deployCount; d++) {
          this.deployOfficerFromPoliceCar(cop);
          leftNow = Math.max(0, leftNow - 1);
        }
        cop.occupantsRemaining = leftNow;
        cop.bailoutCooldown = 0.45;
        if (leftNow <= 0) {
          cop.abandoned = true;
        }
      } else if (
        shouldChaseVehicleBailOut({
          activeChase: this.wantedStars > 0 && !taxiStealthActive,
          distToPlayer,
          speedPx: cop.speed,
          stuckTimer: cop.stuckTimer,
          occupantsRemaining: occupantsLeft,
          bailoutCooldown: cop.bailoutCooldown ?? 0,
          hasVisual: copHasVisual || distToPlayer < 260,
        })
      ) {
        cop.doorsOpen = true;
        this.deployOfficerFromPoliceCar(cop);
        cop.occupantsRemaining = Math.max(0, occupantsLeft - 1);
        cop.bailoutCooldown = 0.35;
        if (cop.occupantsRemaining <= 0) {
          cop.abandoned = true;
        }
      }

      // Stop police vehicle at safe standoff if Devon is on foot & officers/SWAT already deployed with visual
      const holdStandoff =
        (this.mode === 'onfoot' || cop.archetype === 'swat_suv') &&
        copHasVisual &&
        cop.officersDeployed > 0 &&
        distToPlayer < (cop.archetype === 'swat_suv' ? 215 : 175);

      let targetX = activePos.x;
      let targetY = activePos.y;
      let speedMultiplier = 1.0;

      if (cop.ramCooldown > 0) cop.ramCooldown = Math.max(0, cop.ramCooldown - dt);

      if (this.wantedStars === 0 || taxiStealthActive) {
        cop.tpacRole = undefined;
        cop.ramWindup = 0;
        cop.searchingLkp = false;
        targetX = cop.patrolTargetX;
        targetY = cop.patrolTargetY;
        if (Math.hypot(targetX - cop.x, targetY - cop.y) < 120) {
          cop.patrolTargetX = 1100 + Math.random() * (this.map.worldSize - 2200);
          cop.patrolTargetY = 1100 + Math.random() * (this.map.worldSize - 2200);
        }
      } else if (!this.policeHasVisual && !copHasVisual) {
        // OUT OF SIGHT (50–90s search phase): Actively sweep alleys & roads around Devon's Last Known Position!
        cop.tpacRole = undefined;
        cop.ramWindup = 0;
        cop.searchingLkp = true;
        const lkpX = this.hasLastKnownPos ? this.lastKnownPlayerX : (cop.searchLkpX ?? cop.patrolTargetX);
        const lkpY = this.hasLastKnownPos ? this.lastKnownPlayerY : (cop.searchLkpY ?? cop.patrolTargetY);
        cop.searchLkpX = lkpX;
        cop.searchLkpY = lkpY;
        const distToLkp = Math.hypot(lkpX - cop.x, lkpY - cop.y);
        if (distToLkp > 260 && cop.searchWaypointX === undefined) {
          targetX = lkpX;
          targetY = lkpY;
          speedMultiplier = 0.85;
        } else {
          cop.searchWaypointTimer = (cop.searchWaypointTimer ?? 0) - dt;
          const distToWp =
            cop.searchWaypointX !== undefined && cop.searchWaypointY !== undefined
              ? Math.hypot(cop.searchWaypointX - cop.x, cop.searchWaypointY - cop.y)
              : 0;
          if (cop.searchWaypointX === undefined || cop.searchWaypointTimer <= 0 || distToWp < 72) {
            const stepIdx = Math.floor(this.simTime * 0.25) + cop.id;
            const wp = computeAlleySearchWaypoint(lkpX, lkpY, cop.id, stepIdx, this.map);
            cop.searchWaypointX = wp.x;
            cop.searchWaypointY = wp.y;
            cop.searchWaypointTimer = 5.5 + (cop.id % 3) * 1.2;
          }
          targetX = cop.searchWaypointX ?? lkpX;
          targetY = cop.searchWaypointY ?? lkpY;
          speedMultiplier = 0.62;
        }
      } else {
        // Coordinated UK Met Police TPAC (Tactical Pursuit and Containment) & PIT Ramming!
        const packIdx = packIndexById.get(cop.id) ?? 0;
        const tpac = computeTpacDirective(
          cop,
          {
            x: activePos.x,
            y: activePos.y,
            vx: activePos.vx,
            vy: activePos.vy,
            angle: activePos.angle,
            speed: targetSpeed,
          },
          packIdx,
          this.mode === 'driving'
        );
        cop.tpacRole = tpac.role;
        targetX = tpac.targetX;
        targetY = tpac.targetY;
        speedMultiplier = tpac.speedMultiplier;

        if (cop.ramWindup > 0) {
          cop.ramWindup -= dt;
          if (cop.ramWindup <= 0) {
            const ramAng = Math.atan2(targetY - cop.y, targetX - cop.x);
            const surge = cop.archetype === 'carrier' ? 235 : 205;
            cop.vx += Math.cos(ramAng) * surge;
            cop.vy += Math.sin(ramAng) * surge;
            cop.ramCooldown = cop.archetype === 'carrier' ? 3.2 : 3.6;
          }
        } else if (this.mode === 'driving' && tpac.shouldRam && copHasVisual) {
          cop.ramWindup = 0.42;
        }
      }

      // Forward left/center/right building-corner wall sensors so Met cars brake & steer cleanly around walls
      let desiredAngle = Math.atan2(targetY - cop.y, targetX - cop.x);
      let wallBrakeFactor = 1.0;
      if (!holdStandoff) {
        const ws = senseForwardWalls(
          cop.x,
          cop.y,
          cop.angle,
          cop.length,
          cop.width,
          cop.speed,
          this.map,
          this.viaductPiers
        );
        wallBrakeFactor = ws.brakeFactor;
        if (ws.steerAdjust !== 0) {
          desiredAngle = cop.angle + ws.steerAdjust * 0.92;
        }
      }

      let angleDiff = desiredAngle - cop.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      if (holdStandoff) {
        cop.vx *= Math.exp(-5.5 * dt);
        cop.vy *= Math.exp(-5.5 * dt);
        cop.steerAngle = (cop.steerAngle ?? 0) * Math.exp(-8 * dt);
      } else if (cop.stuckTimer > 0.65) {
        const revDir = cop.id % 2 === 0 ? 1 : -1;
        cop.angle += revDir * cop.turnRate * 1.45 * dt;
        cop.steerAngle = revDir * 0.4;
        cop.vx -= Math.cos(cop.angle) * cop.accel * 0.65 * dt;
        cop.vy -= Math.sin(cop.angle) * cop.accel * 0.65 * dt;
        cop.stuckTimer -= dt * 1.65;
      } else {
        const turnStep = Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), cop.turnRate * 1.15 * dt);
        cop.angle += turnStep;
        cop.steerAngle = Math.max(-0.42, Math.min(0.42, angleDiff * 1.1));
        const thrust = (cop.ramWindup > 0 ? 0.55 : speedMultiplier) * wallBrakeFactor;
        cop.vx += Math.cos(cop.angle) * cop.accel * thrust * dt;
        cop.vy += Math.sin(cop.angle) * cop.accel * thrust * dt;
      }

      const cCos = Math.cos(cop.angle);
      const cSin = Math.sin(cop.angle);
      let fVel = cop.vx * cCos + cop.vy * cSin;
      let lVel = -cop.vx * cSin + cop.vy * cCos;
      lVel *= Math.exp(-5.8 * dt);
      const speedCap =
        (this.wantedStars === 0 ? cop.maxSpeed * 0.55 : cop.maxSpeed * Math.min(1.25, speedMultiplier)) *
        Math.max(0.45, wallBrakeFactor);
      if (fVel > speedCap) fVel = speedCap;
      if (fVel < -140) fVel = -140;

      cop.vx = cCos * fVel - cSin * lVel;
      cop.vy = cSin * fVel + cCos * lVel;
      cop.x += cop.vx * dt;
      cop.y += cop.vy * dt;
      cop.speed = Math.hypot(cop.vx, cop.vy);

      const col = resolveVehicleWallCollision(cop, this.map, this.viaductPiers);
      if (col.hitWall || col.hitBollard) {
        if (col.hitBollard && cop.archetype === 'carrier') {
          this.spawnParticles(cop.x, cop.y, 5, '#facc15', 30, 120, 2, 4, 0.18, 0.35);
          // Carrier van blocked at Crow Heath Estate bollards -> Met officers hop out on foot!
          const maxCarrierDeploy = cop.archetype === 'carrier' ? 3 : 2;
          if (this.wantedStars > 0 && distToPlayer < 460 && cop.officersDeployed < maxCarrierDeploy) {
            this.deployOfficerFromPoliceCar(cop);
          }
        }
        if (cop.speed < 65) {
          cop.stuckTimer += dt * 2.2;
        }
      } else {
        cop.stuckTimer = Math.max(0, cop.stuckTimer - dt);
      }

      // 2.5s Anti-Freeze Watchdog for police units so no patrol car ever freezes on curbs or borders
      if (!holdStandoff && cop.speed < 18) {
        cop.stuckWatchdog = (cop.stuckWatchdog ?? 0) + dt;
        if (cop.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
          cop.stuckWatchdog = 0;
          if (copOffScreen) {
            this.police.splice(i, 1);
            continue;
          }
          // Unstick on-screen unit cleanly toward map interior
          const inwardAng = Math.atan2(this.map.worldSize * 0.5 - cop.y, this.map.worldSize * 0.5 - cop.x);
          cop.angle = inwardAng;
          cop.vx = Math.cos(inwardAng) * 145;
          cop.vy = Math.sin(inwardAng) * 145;
          cop.stuckTimer = 0;
        }
      } else {
        cop.stuckWatchdog = Math.max(0, (cop.stuckWatchdog ?? 0) - dt * 1.5);
      }

      for (let j = i - 1; j >= 0; j--) {
        const other = this.police[j];
        const bodyA = {
          x: cop.x,
          y: cop.y,
          vx: cop.vx,
          vy: cop.vy,
          angle: cop.angle,
          length: cop.length,
          width: cop.width,
          mass: getPoliceVehicleMass(cop.archetype),
          speed: cop.speed,
        };
        const bodyB = {
          x: other.x,
          y: other.y,
          vx: other.vx,
          vy: other.vy,
          angle: other.angle,
          length: other.length,
          width: other.width,
          mass: getPoliceVehicleMass(other.archetype),
          speed: other.speed,
        };
        const sep = resolveVehiclePairCollision(bodyA, bodyB);
        if (sep.hit) {
          cop.x = bodyA.x;
          cop.y = bodyA.y;
          cop.vx = bodyA.vx;
          cop.vy = bodyA.vy;
          cop.speed = Math.hypot(cop.vx, cop.vy);
          other.x = bodyB.x;
          other.y = bodyB.y;
          other.vx = bodyB.vx;
          other.vy = bodyB.vy;
          other.speed = Math.hypot(other.vx, other.vy);
          resolveVehicleWallCollision(cop, this.map, this.viaductPiers);
          resolveVehicleWallCollision(other, this.map, this.viaductPiers);
          if (sep.intensity > 0.25) {
            this.spawnParticles(sep.contactX, sep.contactY, 7, '#fde047', 45, 175, 2, 4, 0.14, 0.35);
          }
        }
      }

      // Police vs Player Car or Devon On Foot
      if (this.mode === 'driving') {
        const pBody = {
          x: this.player.x,
          y: this.player.y,
          vx: this.player.vx,
          vy: this.player.vy,
          angle: this.player.angle,
          length: pSpec.length,
          width: pSpec.width,
          mass: getPlayerVehicleMass(this.player.vehicleId),
          speed: this.player.speed,
          angularVel: this.player.angularVel,
        };
        const copBody = {
          x: cop.x,
          y: cop.y,
          vx: cop.vx,
          vy: cop.vy,
          angle: cop.angle,
          length: cop.length,
          width: cop.width,
          mass: getPoliceVehicleMass(cop.archetype),
          speed: cop.speed,
        };
        const hitP = resolveVehiclePairCollision(pBody, copBody);
        if (hitP.hit) {
          if (pSpec.taxiStealth && !this.taxiProvoked) {
            this.taxiProvoked = true;
            this.showToast('BLACK CAB COVER BLOWN · MET ENGAGING!', 'heat', 2.2);
          }

          this.player.x = pBody.x;
          this.player.y = pBody.y;
          this.player.vx = pBody.vx;
          this.player.vy = pBody.vy;
          this.player.speed = Math.hypot(this.player.vx, this.player.vy);
          this.player.angularVel = pBody.angularVel;

          cop.x = copBody.x;
          cop.y = copBody.y;
          cop.vx = copBody.vx;
          cop.vy = copBody.vy;
          cop.speed = Math.hypot(cop.vx, cop.vy);

          this.resolvePlayerWallBounds(pSpec);
          resolveVehicleWallCollision(cop, this.map, this.viaductPiers);

          const closing = hitP.closingSpeed;
          const strength = hitP.intensity;

          const isTpacRam =
            this.wantedStars > 0 &&
            (cop.tpacRole === 'pit_ram' || cop.archetype === 'carrier' || cop.ramWindup > 0);

          // Apply authentic Met Police TPAC PIT maneuver rear-quarter spin!
          if (isTpacRam && closing > 90 && !pSpec.instantWreckPolice) {
            const pitSpin = computePitManeuverSpin(
              cop.x,
              cop.y,
              this.player.x,
              this.player.y,
              this.player.angle,
              closing
            );
            this.player.angularVel = Math.max(
              -5.5,
              Math.min(5.5, this.player.angularVel + pitSpin * 0.52)
            );
            if (closing > 145) {
              this.sound.playTireScreechCrash();
              if (this.tpacCalloutCooldown <= 0) {
                this.tpacCalloutCooldown = 4.5;
                this.showToast('MET TPAC · PIT MANEUVER RAM!', 'heat', 2.0);
              }
            }
          }

          const instantWreck = Boolean(pSpec.instantWreckPolice) && strength > 0.12;
          if (strength > 0.15 || instantWreck) {
            // Ramming a Met Police car escalates +1 Wanted Star cleanly!
            if (this.policeRamStarCooldown <= 0 && this.wantedStars < 5) {
              this.policeRamStarCooldown = 4.5;
              this.wantedStars = Math.min(5, this.wantedStars + 1);
              this.extraHeat += 280;
              this.showToast('RAMMED MET POLICE CAR! +1★ WANTED!', 'heat', 2.2);
              this.emitHudSnapshot();
            }

            const copDmg = instantWreck
              ? cop.maxHp + 50
              : Math.max(hitP.damageB, Math.round(strength * 42 * pSpec.ramPower));
            const pDmg = Math.max(
              Math.round(hitP.damageA * pSpec.armorFactor),
              Math.round(
                strength * (cop.archetype === 'carrier' ? 22 : isTpacRam ? 16 : 13) * pSpec.armorFactor
              )
            );
            cop.hp -= copDmg;
            cop.hitFlashTimer = 0.08;
            cop.smashDamage = applyDirectionalSmashDamage(
              cop.smashDamage,
              cop.angle,
              hitP.contactX - cop.x,
              hitP.contactY - cop.y,
              strength,
              { length: cop.length, width: cop.width }
            ).damage;
            this.damageCar(pDmg, strength);
            this.sound.playCarCrashCrunch(Math.max(0.45, strength));
            this.shakeTrauma = Math.min(1, this.shakeTrauma + strength * 0.55);
            this.spawnParticles(
              hitP.contactX,
              hitP.contactY,
              Math.round(10 + strength * 14),
              '#fde047',
              60,
              230,
              2.5,
              5.5,
              0.16,
              0.46
            );
            this.spawnParticles(
              hitP.contactX,
              hitP.contactY,
              Math.round(6 + strength * 8),
              '#fb923c',
              45,
              190,
              2.5,
              5,
              0.2,
              0.5
            );
            this.applyPlayerCarSmashImpact(
              hitP.contactX,
              hitP.contactY,
              strength,
              Math.max(hitP.closingSpeed, this.player.speed),
              -hitP.nx,
              -hitP.ny
            );

            if (cop.hp <= 0) {
              cop.disabledTimer = 2.6;
              this.extraHeat += 250;
              this.raiseWantedIfNeeded();
              this.hitstopTimer = 0.055;
              this.spawnParticles(cop.x, cop.y, 26, '#f97316', 50, 220, 4, 11, 0.3, 0.78);
              this.showToast(
                instantWreck ? 'G-WAGON WRECKED MET UNIT!' : 'MET UNIT WRECKED!',
                'heat',
                1.9
              );
            }
          }
        }
        if (
          this.wantedStars > 0 &&
          !taxiStealthActive &&
          distToPlayer < pSpec.collisionRadius + cop.collisionRadius + 42
        ) {
          pinningCount++;
        }
      } else {
        // Police car bumps Devon on foot or riding a two-wheeler
        const hitFoot = resolveCircleCircle(
          this.foot.x,
          this.foot.y,
          this.foot.radius,
          cop.x,
          cop.y,
          cop.collisionRadius
        );
        if (hitFoot.hit) {
          const ridingBike = this.microMobility.isRiding() || this.londonLife.isRidingEbike();
          const devonBikeSpeed = Math.hypot(this.foot.vx, this.foot.vy);
          const relClosing = Math.hypot(this.foot.vx - cop.vx, this.foot.vy - cop.vy);
          this.foot.x += hitFoot.nx * hitFoot.overlap;
          this.foot.y += hitFoot.ny * hitFoot.overlap;
          if (ridingBike && (relClosing >= 82 || cop.speed >= 65 || devonBikeSpeed >= 115)) {
            cop.smashDamage = applyDirectionalSmashDamage(
              cop.smashDamage,
              cop.angle,
              this.foot.x - cop.x,
              this.foot.y - cop.y,
              Math.min(0.45, relClosing / 300),
              { length: cop.length, width: cop.width }
            ).damage;
            this.throwDevonOffTwoWheeler(
              hitFoot.nx,
              hitFoot.ny,
              devonBikeSpeed,
              Math.max(relClosing, cop.speed, devonBikeSpeed),
              true,
              this.foot.x,
              this.foot.y
            );
          } else if (cop.speed > 26) {
            const bumpMph = speedPxToMph(cop.speed);
            if (bumpMph < NON_FATAL_CAR_BUMP_MAX_MPH) {
              if (this.knockDownDevon(hitFoot.nx * 195, hitFoot.ny * 195, 2.45)) {
                this.damageDevonOnFoot(9, 'police');
              }
            } else {
              this.knockDownDevon(hitFoot.nx * 240, hitFoot.ny * 240, 2.85);
              this.damageDevonOnFoot(15, 'police');
            }
          }
        }
      }
    }

    return pinningCount;
  }

  private resolvePlayerWallBounds(spec: {
    length: number;
    width: number;
    collisionRadius: number;
  }) {
    const body = {
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      angle: this.player.angle,
      length: spec.length,
      width: spec.width,
      collisionRadius: spec.collisionRadius,
      speed: this.player.speed,
    };
    const wallRes = resolveVehicleWallCollision(body, this.map, this.viaductPiers);
    if (wallRes.hitWall || wallRes.hitBollard) {
      this.player.x = body.x;
      this.player.y = body.y;
      this.player.vx = body.vx;
      this.player.vy = body.vy;
      this.player.speed = Math.hypot(body.vx, body.vy);
    }
    return wallRes;
  }

  /**
   * Pairwise physical vehicle-to-vehicle collision resolution across ALL vehicle fleets:
   * - Met Police cars vs Traffic vehicles & Rival cars
   * - Rival cars vs Traffic vehicles
   * - Box-body UK Ambulances vs Player car, Traffic vehicles, Police cars, and Rival cars
   * Ensures vehicles NEVER pass through one another, transfers mass-weighted knockback,
   * re-clamps against solid walls, spawns metallic impact sparks, plays crunch SFX,
   * deducts HP from both vehicles, and triggers road-rage horns/shouts.
   */
  private resolveCrossFleetVehicleCollisions(): void {
    const spawnCrashSparks = (x: number, y: number, intensity: number) => {
      if (intensity <= 0.14) return;
      this.spawnParticles(
        x,
        y,
        Math.round(6 + intensity * 11),
        '#fde047',
        50,
        210,
        2,
        4.5,
        0.14,
        0.4
      );
      this.spawnParticles(
        x,
        y,
        Math.round(3 + intensity * 5),
        '#fb923c',
        35,
        155,
        2,
        4,
        0.15,
        0.35
      );
      const distToCam = Math.hypot(x - this.camX, y - this.camY);
      if (distToCam < 1050) {
        this.sound.playCarCrashCrunch(Math.max(0.24, intensity * Math.max(0.35, 1 - distToCam / 1100)));
      }
    };

    const triggerTrafficRoadRage = (tv: TrafficVehicle) => {
      if ((tv.hornCooldown ?? 0) <= 0) {
        tv.roadRageText = pickRoadRageLine(
          tv.id + Math.floor(this.simTime * 5),
          tv.kind === 'double_decker_bus' || tv.kind === 'box_truck'
        );
        tv.roadRageTimer = 2.6;
        tv.hornCooldown = 4.4;
        if (Math.hypot(tv.x - this.camX, tv.y - this.camY) < 950) {
          this.sound.playCarHorn();
        }
      }
    };

    // 1. Met Police Cars vs Traffic Vehicles
    for (const cop of this.police) {
      for (const tv of this.traffic) {
        const dx = cop.x - tv.x;
        const dy = cop.y - tv.y;
        const maxR = (cop.length + tv.length) * 0.52 + 12;
        if (dx * dx + dy * dy > maxR * maxR) continue;

        const copBody = {
          x: cop.x,
          y: cop.y,
          vx: cop.vx,
          vy: cop.vy,
          angle: cop.angle,
          length: cop.length,
          width: cop.width,
          mass: getPoliceVehicleMass(cop.archetype),
          speed: cop.speed,
        };
        const tvBody = {
          x: tv.x,
          y: tv.y,
          vx: tv.vx,
          vy: tv.vy,
          angle: tv.angle,
          length: tv.length,
          width: tv.width,
          mass: getTrafficVehicleMass(tv.kind),
          speed: tv.speed,
        };
        const res = resolveVehiclePairCollision(copBody, tvBody);
        if (!res.hit) continue;

        cop.x = copBody.x;
        cop.y = copBody.y;
        cop.vx = copBody.vx;
        cop.vy = copBody.vy;
        cop.speed = Math.hypot(cop.vx, cop.vy);

        tv.x = tvBody.x;
        tv.y = tvBody.y;
        tv.vx = tvBody.vx;
        tv.vy = tvBody.vy;
        tv.speed = Math.hypot(tv.vx, tv.vy);

        resolveVehicleWallCollision(cop, this.map, this.viaductPiers);
        resolveVehicleWallCollision(tv, this.map, this.viaductPiers);

        if (res.intensity > 0.14) {
          cop.hp = Math.max(0, cop.hp - res.damageA);
          cop.hitFlashTimer = 0.08;
          tv.hp = Math.max(0, tv.hp - res.damageB);
          tv.hitFlashTimer = 0.08;
          if (tv.hp <= 0) tv.abandoned = true;
          cop.smashDamage = applyDirectionalSmashDamage(
            cop.smashDamage,
            cop.angle,
            res.contactX - cop.x,
            res.contactY - cop.y,
            res.intensity,
            { length: cop.length, width: cop.width }
          ).damage;
          tv.smashDamage = applyDirectionalSmashDamage(
            tv.smashDamage,
            tv.angle,
            res.contactX - tv.x,
            res.contactY - tv.y,
            res.intensity,
            { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
          ).damage;
          if (tv.kind === 'moped' && !tv.riderEjected) {
            ejectTrafficMopedRider(tv, res.nx, res.ny, Math.max(res.closingSpeed, 130), res.contactX, res.contactY);
          }
          triggerTrafficRoadRage(tv);
          spawnCrashSparks(res.contactX, res.contactY, res.intensity);
        }
      }
    }

    // 2. Rival Cars vs Traffic Vehicles & Met Police Cars
    for (const rc of this.rivalCars) {
      for (const tv of this.traffic) {
        const dx = rc.x - tv.x;
        const dy = rc.y - tv.y;
        const maxR = (rc.length + tv.length) * 0.52 + 12;
        if (dx * dx + dy * dy > maxR * maxR) continue;

        const rcBody = {
          x: rc.x,
          y: rc.y,
          vx: rc.vx,
          vy: rc.vy,
          angle: rc.angle,
          length: rc.length,
          width: rc.width,
          mass: RIVAL_CAR_MASS,
          speed: rc.speed,
        };
        const tvBody = {
          x: tv.x,
          y: tv.y,
          vx: tv.vx,
          vy: tv.vy,
          angle: tv.angle,
          length: tv.length,
          width: tv.width,
          mass: getTrafficVehicleMass(tv.kind),
          speed: tv.speed,
        };
        const res = resolveVehiclePairCollision(rcBody, tvBody);
        if (!res.hit) continue;

        rc.x = rcBody.x;
        rc.y = rcBody.y;
        rc.vx = rcBody.vx;
        rc.vy = rcBody.vy;
        rc.speed = Math.hypot(rc.vx, rc.vy);

        tv.x = tvBody.x;
        tv.y = tvBody.y;
        tv.vx = tvBody.vx;
        tv.vy = tvBody.vy;
        tv.speed = Math.hypot(tv.vx, tv.vy);

        resolveVehicleWallCollision(rc, this.map, this.viaductPiers);
        resolveVehicleWallCollision(tv, this.map, this.viaductPiers);

        if (res.intensity > 0.14) {
          rc.hp = Math.max(0, rc.hp - res.damageA);
          rc.hitFlashTimer = 0.08;
          tv.hp = Math.max(0, tv.hp - res.damageB);
          tv.hitFlashTimer = 0.08;
          if (tv.hp <= 0) tv.abandoned = true;
          rc.smashDamage = applyDirectionalSmashDamage(
            rc.smashDamage,
            rc.angle,
            res.contactX - rc.x,
            res.contactY - rc.y,
            res.intensity,
            { length: rc.length, width: rc.width }
          ).damage;
          tv.smashDamage = applyDirectionalSmashDamage(
            tv.smashDamage,
            tv.angle,
            res.contactX - tv.x,
            res.contactY - tv.y,
            res.intensity,
            { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
          ).damage;
          if (tv.kind === 'moped' && !tv.riderEjected) {
            ejectTrafficMopedRider(tv, res.nx, res.ny, Math.max(res.closingSpeed, 130), res.contactX, res.contactY);
          }
          triggerTrafficRoadRage(tv);
          spawnCrashSparks(res.contactX, res.contactY, res.intensity);
        }
      }

      for (const cop of this.police) {
        const dx = rc.x - cop.x;
        const dy = rc.y - cop.y;
        const maxR = (rc.length + cop.length) * 0.52 + 12;
        if (dx * dx + dy * dy > maxR * maxR) continue;

        const rcBody = {
          x: rc.x,
          y: rc.y,
          vx: rc.vx,
          vy: rc.vy,
          angle: rc.angle,
          length: rc.length,
          width: rc.width,
          mass: RIVAL_CAR_MASS,
          speed: rc.speed,
        };
        const copBody = {
          x: cop.x,
          y: cop.y,
          vx: cop.vx,
          vy: cop.vy,
          angle: cop.angle,
          length: cop.length,
          width: cop.width,
          mass: getPoliceVehicleMass(cop.archetype),
          speed: cop.speed,
        };
        const res = resolveVehiclePairCollision(rcBody, copBody);
        if (!res.hit) continue;

        rc.x = rcBody.x;
        rc.y = rcBody.y;
        rc.vx = rcBody.vx;
        rc.vy = rcBody.vy;
        rc.speed = Math.hypot(rc.vx, rc.vy);

        cop.x = copBody.x;
        cop.y = copBody.y;
        cop.vx = copBody.vx;
        cop.vy = copBody.vy;
        cop.speed = Math.hypot(cop.vx, cop.vy);

        resolveVehicleWallCollision(rc, this.map, this.viaductPiers);
        resolveVehicleWallCollision(cop, this.map, this.viaductPiers);

        if (res.intensity > 0.14) {
          rc.hp = Math.max(0, rc.hp - res.damageA);
          rc.hitFlashTimer = 0.08;
          cop.hp = Math.max(0, cop.hp - res.damageB);
          cop.hitFlashTimer = 0.08;
          rc.smashDamage = applyDirectionalSmashDamage(
            rc.smashDamage,
            rc.angle,
            res.contactX - rc.x,
            res.contactY - rc.y,
            res.intensity,
            { length: rc.length, width: rc.width }
          ).damage;
          cop.smashDamage = applyDirectionalSmashDamage(
            cop.smashDamage,
            cop.angle,
            res.contactX - cop.x,
            res.contactY - cop.y,
            res.intensity,
            { length: cop.length, width: cop.width }
          ).damage;
          spawnCrashSparks(res.contactX, res.contactY, res.intensity);
        }
      }
    }

    // 3. Active Box-Body UK Ambulances vs Player, Traffic, Police, and Rivals
    const pSpec = getVehicleSpec(this.player.vehicleId);
    for (const amb of this.londonLife.ambulances) {
      // 3a. Player vehicle vs Ambulance
      if (this.mode === 'driving') {
        const dx = this.player.x - amb.x;
        const dy = this.player.y - amb.y;
        const maxR = (pSpec.length + amb.length) * 0.54 + 14;
        if (dx * dx + dy * dy <= maxR * maxR) {
          const pBody = {
            x: this.player.x,
            y: this.player.y,
            vx: this.player.vx,
            vy: this.player.vy,
            angle: this.player.angle,
            angularVel: this.player.angularVel,
            length: pSpec.length,
            width: pSpec.width,
            mass: getPlayerVehicleMass(this.player.vehicleId),
            speed: this.player.speed,
          };
          const ambBody = {
            x: amb.x,
            y: amb.y,
            vx: amb.vx,
            vy: amb.vy,
            angle: amb.angle,
            length: amb.length,
            width: amb.width,
            mass: AMBULANCE_MASS,
            speed: amb.speed,
          };
          const res = resolveVehiclePairCollision(pBody, ambBody);
          if (res.hit) {
            this.player.x = pBody.x;
            this.player.y = pBody.y;
            this.player.vx = pBody.vx;
            this.player.vy = pBody.vy;
            this.player.speed = Math.hypot(this.player.vx, this.player.vy);
            this.player.angularVel = pBody.angularVel;

            amb.x = ambBody.x;
            amb.y = ambBody.y;
            amb.vx = ambBody.vx;
            amb.vy = ambBody.vy;
            amb.speed = Math.hypot(amb.vx, amb.vy);

            this.resolvePlayerWallBounds(pSpec);
            resolveVehicleWallCollision(amb, this.map, this.viaductPiers);

            if (res.intensity > 0.14) {
              const pDmg = Math.round(res.damageA * pSpec.armorFactor);
              if (pDmg > 0) this.damageCar(pDmg, res.intensity);
              amb.hp = Math.max(25, amb.hp - res.damageB);
              amb.hitFlashTimer = 0.1;
              this.shakeTrauma = Math.min(1, this.shakeTrauma + res.intensity * 0.45);
              spawnCrashSparks(res.contactX, res.contactY, res.intensity);
            }
          }
        }
      }

      // 3b. Ambulance vs Traffic Vehicles
      for (const tv of this.traffic) {
        const dx = amb.x - tv.x;
        const dy = amb.y - tv.y;
        const maxR = (amb.length + tv.length) * 0.54 + 12;
        if (dx * dx + dy * dy > maxR * maxR) continue;

        const ambBody = {
          x: amb.x,
          y: amb.y,
          vx: amb.vx,
          vy: amb.vy,
          angle: amb.angle,
          length: amb.length,
          width: amb.width,
          mass: AMBULANCE_MASS,
          speed: amb.speed,
        };
        const tvBody = {
          x: tv.x,
          y: tv.y,
          vx: tv.vx,
          vy: tv.vy,
          angle: tv.angle,
          length: tv.length,
          width: tv.width,
          mass: getTrafficVehicleMass(tv.kind),
          speed: tv.speed,
        };
        const res = resolveVehiclePairCollision(ambBody, tvBody);
        if (!res.hit) continue;

        amb.x = ambBody.x;
        amb.y = ambBody.y;
        amb.vx = ambBody.vx;
        amb.vy = ambBody.vy;
        amb.speed = Math.hypot(amb.vx, amb.vy);

        tv.x = tvBody.x;
        tv.y = tvBody.y;
        tv.vx = tvBody.vx;
        tv.vy = tvBody.vy;
        tv.speed = Math.hypot(tv.vx, tv.vy);

        resolveVehicleWallCollision(amb, this.map, this.viaductPiers);
        resolveVehicleWallCollision(tv, this.map, this.viaductPiers);

        if (res.intensity > 0.16) {
          amb.hitFlashTimer = 0.08;
          tv.hp = Math.max(0, tv.hp - res.damageB);
          tv.hitFlashTimer = 0.08;
          if (tv.hp <= 0) tv.abandoned = true;
          triggerTrafficRoadRage(tv);
          spawnCrashSparks(res.contactX, res.contactY, res.intensity);
        }
      }

      // 3c. Ambulance vs Met Police Cars
      for (const cop of this.police) {
        const dx = amb.x - cop.x;
        const dy = amb.y - cop.y;
        const maxR = (amb.length + cop.length) * 0.54 + 12;
        if (dx * dx + dy * dy > maxR * maxR) continue;

        const ambBody = {
          x: amb.x,
          y: amb.y,
          vx: amb.vx,
          vy: amb.vy,
          angle: amb.angle,
          length: amb.length,
          width: amb.width,
          mass: AMBULANCE_MASS,
          speed: amb.speed,
        };
        const copBody = {
          x: cop.x,
          y: cop.y,
          vx: cop.vx,
          vy: cop.vy,
          angle: cop.angle,
          length: cop.length,
          width: cop.width,
          mass: getPoliceVehicleMass(cop.archetype),
          speed: cop.speed,
        };
        const res = resolveVehiclePairCollision(ambBody, copBody);
        if (!res.hit) continue;

        amb.x = ambBody.x;
        amb.y = ambBody.y;
        amb.vx = ambBody.vx;
        amb.vy = ambBody.vy;
        amb.speed = Math.hypot(amb.vx, amb.vy);

        cop.x = copBody.x;
        cop.y = copBody.y;
        cop.vx = copBody.vx;
        cop.vy = copBody.vy;
        cop.speed = Math.hypot(cop.vx, cop.vy);

        resolveVehicleWallCollision(amb, this.map, this.viaductPiers);
        resolveVehicleWallCollision(cop, this.map, this.viaductPiers);

        if (res.intensity > 0.16) {
          amb.hitFlashTimer = 0.08;
          cop.hitFlashTimer = 0.08;
          cop.hp = Math.max(0, cop.hp - res.damageB);
          spawnCrashSparks(res.contactX, res.contactY, res.intensity);
        }
      }
    }
  }

  /**
   * Unified Solid Vehicle Physics Registry:
   * - Advances resting handbrake friction for all jolted parked/event/landmark/hangout cars
   * - Registers EVERY active world vehicle within 1,400px (player car, traffic, Met Police,
   *   rival gang cars, boxy UK ambulances, kerbside parked cars, Besa Café & gang hangout cars,
   *   clamped coupes, drill-video Mercs, car-meet cars, bus/bin-lorry standoff, stop-and-search
   *   panda, dodgy Transit van, traffic warden hatch, delivery mopeds, and crime-system cruisers)
   *   into one exact SAT OBB collision pool so ZERO ghosting can occur anywhere in South London!
   * - Also blocks Devon on foot against every solid parked/event car OBB.
   */
  private stepAndResolveUnifiedSolidVehicles(dt: number): void {
    const activePos = this.getActivePosition();
    const poolRadius = 1400;
    const poolRadiusSq = poolRadius * poolRadius;

    // 1. Advance resting handbrake friction on jolted stationary/parked vehicles (zero-cost when at rest)
    this.londonLife.stepEventVehiclePhysics(dt, activePos.x, activePos.y, this.map, this.viaductPiers);
    this.communityLandmarks.stepParkedCarPhysics(dt, activePos.x, activePos.y, this.map, this.viaductPiers);
    this.microMobility.stepHangoutCarPhysics(dt, this.map, this.viaductPiers);

    const cellBounds = getVisibleGridBounds(
      activePos.x,
      activePos.y,
      poolRadius * 2,
      poolRadius * 2,
      120
    );
    for (let row = cellBounds.minRow; row <= cellBounds.maxRow; row++) {
      const gridRow = this.map.cityGrid[row];
      for (let col = cellBounds.minCol; col <= cellBounds.maxCol; col++) {
        const parkedList = gridRow[col].parkedCars;
        for (let k = 0; k < parkedList.length; k++) {
          stepRestingVehicleFriction(parkedList[k], dt, this.map, this.viaductPiers);
        }
      }
    }

    // 2. Build the unified active solid vehicle pool (distance-culled to 1,400px for locked 60fps!)
    const pool: SolidVehiclePoolEntry[] = [];

    // 2a. Player car (solid whether driving OR parked while Devon is on foot!)
    const pSpec = getVehicleSpec(this.player.vehicleId);
    const pMass = getPlayerVehicleMass(this.player.vehicleId);
    const playerPreImpactSpeed = Math.hypot(this.player.vx, this.player.vy);
    pool.push({
      id: 'player_car',
      category: 'player',
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      angle: this.player.angle,
      angularVel: 0,
      length: pSpec.length,
      width: pSpec.width,
      mass: pMass,
      stationary: this.mode !== 'driving',
      skipPairWith: ['traffic', 'police', 'rival', 'ambulance', 'micromobility'],
      writeBack: (nx, ny, nvx, nvy, nAngle) => {
        this.player.x = nx;
        this.player.y = ny;
        this.player.vx = nvx;
        this.player.vy = nvy;
        this.player.angle = nAngle;
        this.player.speed = Math.hypot(nvx, nvy);
      },
      onImpact: (impact, damageTaken, other) => {
        if (impact.intensity < 0.08) return;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + impact.intensity * 0.36);
        if (this.mode === 'driving') {
          const dmg = Math.max(2, Math.round(damageTaken * 0.72));
          this.player.hp = Math.max(0, this.player.hp - dmg);
          this.player.hitFlashTimer = 0.14;
          if (this.player.hp <= 0) this.player.wrecked = true;
          this.player.smashDamage = applyDirectionalSmashDamage(
            this.player.smashDamage,
            this.player.angle,
            impact.contactX - this.player.x,
            impact.contactY - this.player.y,
            impact.intensity,
            { isBike: false, length: pSpec.length, width: pSpec.width }
          ).damage;

          // High-speed frontal smash into heavy stationary vehicle / parked lorry can eject Devon!
          const cosA = Math.cos(this.player.angle);
          const sinA = Math.sin(this.player.angle);
          const relFwd = (impact.contactX - this.player.x) * cosA + (impact.contactY - this.player.y) * sinA;
          if (relFwd > pSpec.length * 0.2 && impact.intensity >= 0.65 && playerPreImpactSpeed >= 330) {
            this.ejectDevonThroughWindshield(playerPreImpactSpeed, impact.intensity);
          }

          if (other.category === 'hangout' && this.microMobility.activeHangout) {
            this.alertEstateHangoutGroup(this.microMobility.activeHangout.id);
          }
        }
      },
    });

    // 2b. Active AI traffic within 1,400px (solid against ALL parked/event/landmark/hangout cars)
    for (let i = 0; i < this.traffic.length; i++) {
      const tv = this.traffic[i];
      const dx = tv.x - activePos.x;
      const dy = tv.y - activePos.y;
      if (dx * dx + dy * dy > poolRadiusSq) continue;
      pool.push({
        id: `traffic_${tv.id}`,
        category: 'traffic',
        x: tv.x,
        y: tv.y,
        vx: tv.vx,
        vy: tv.vy,
        angle: tv.angle,
        angularVel: tv.angularVel ?? 0,
        length: tv.length,
        width: tv.width,
        mass: getTrafficVehicleMass(tv.kind),
        stationary: tv.abandoned || tv.hp <= 0 || (tv.crashedTimer ?? 0) > 0,
        skipPairWith: ['player', 'traffic', 'police', 'rival', 'ambulance', 'micromobility'],
        writeBack: (nx, ny, nvx, nvy, nAngle, nAngVel) => {
          tv.x = nx;
          tv.y = ny;
          tv.vx = nvx;
          tv.vy = nvy;
          tv.angle = nAngle;
          tv.angularVel = nAngVel;
          tv.speed = Math.hypot(nvx, nvy);
        },
        onImpact: (impact, damageTaken) => {
          if (impact.intensity < 0.1) return;
          tv.hitFlashTimer = 0.14;
          tv.hp = Math.max(0, tv.hp - damageTaken);
          if (tv.hp <= 0) tv.abandoned = true;
          tv.smashDamage = applyDirectionalSmashDamage(
            tv.smashDamage,
            tv.angle,
            impact.contactX - tv.x,
            impact.contactY - tv.y,
            impact.intensity,
            { isBike: tv.kind === 'moped', length: tv.length, width: tv.width }
          ).damage;
          if (tv.kind === 'moped' && !tv.riderEjected && impact.closingSpeed >= 75) {
            ejectTrafficMopedRider(
              tv,
              -impact.nx,
              -impact.ny,
              impact.closingSpeed,
              impact.contactX,
              impact.contactY
            );
          }
        },
      });
    }

    // 2c. Active Met Police cruisers within 1,400px
    for (let i = 0; i < this.police.length; i++) {
      const cop = this.police[i];
      const dx = cop.x - activePos.x;
      const dy = cop.y - activePos.y;
      if (dx * dx + dy * dy > poolRadiusSq) continue;
      pool.push({
        id: `police_${cop.id}`,
        category: 'police',
        x: cop.x,
        y: cop.y,
        vx: cop.vx,
        vy: cop.vy,
        angle: cop.angle,
        angularVel: 0,
        length: cop.length,
        width: cop.width,
        mass: getPoliceVehicleMass(cop.archetype),
        stationary: cop.disabledTimer > 0,
        skipPairWith: ['player', 'traffic', 'police', 'rival', 'ambulance', 'micromobility'],
        writeBack: (nx, ny, nvx, nvy, nAngle) => {
          cop.x = nx;
          cop.y = ny;
          cop.vx = nvx;
          cop.vy = nvy;
          cop.angle = nAngle;
          cop.speed = Math.hypot(nvx, nvy);
        },
        onImpact: (impact, damageTaken) => {
          if (impact.intensity < 0.12) return;
          cop.hitFlashTimer = 0.12;
          cop.hp = Math.max(0, cop.hp - Math.round(damageTaken * 0.75));
          cop.smashDamage = applyDirectionalSmashDamage(
            cop.smashDamage,
            cop.angle,
            impact.contactX - cop.x,
            impact.contactY - cop.y,
            impact.intensity,
            { isBike: false, length: cop.length, width: cop.width }
          ).damage;
        },
      });
    }

    // 2d. Active Rival Gang cars within 1,400px
    for (let i = 0; i < this.rivalCars.length; i++) {
      const rc = this.rivalCars[i];
      const dx = rc.x - activePos.x;
      const dy = rc.y - activePos.y;
      if (dx * dx + dy * dy > poolRadiusSq) continue;
      pool.push({
        id: `rival_${rc.id}`,
        category: 'rival',
        x: rc.x,
        y: rc.y,
        vx: rc.vx,
        vy: rc.vy,
        angle: rc.angle,
        angularVel: 0,
        length: rc.length,
        width: rc.width,
        mass: RIVAL_CAR_MASS,
        stationary: rc.disabledTimer > 0,
        skipPairWith: ['player', 'traffic', 'police', 'rival', 'ambulance', 'micromobility'],
        writeBack: (nx, ny, nvx, nvy, nAngle) => {
          rc.x = nx;
          rc.y = ny;
          rc.vx = nvx;
          rc.vy = nvy;
          rc.angle = nAngle;
          rc.speed = Math.hypot(nvx, nvy);
        },
        onImpact: (impact, damageTaken) => {
          if (impact.intensity < 0.12) return;
          rc.hitFlashTimer = 0.12;
          rc.hp = Math.max(0, rc.hp - Math.round(damageTaken * 0.75));
        },
      });
    }

    // 2e. Active Boxy UK Ambulances within 1,400px
    for (let i = 0; i < this.londonLife.ambulances.length; i++) {
      const amb = this.londonLife.ambulances[i];
      const dx = amb.x - activePos.x;
      const dy = amb.y - activePos.y;
      if (dx * dx + dy * dy > poolRadiusSq) continue;
      pool.push({
        id: `ambulance_${amb.id}`,
        category: 'ambulance',
        x: amb.x,
        y: amb.y,
        vx: amb.vx,
        vy: amb.vy,
        angle: amb.angle,
        angularVel: 0,
        length: amb.length,
        width: amb.width,
        mass: AMBULANCE_MASS,
        stationary: false,
        skipPairWith: ['player', 'traffic', 'police', 'rival', 'ambulance', 'micromobility'],
        writeBack: (nx, ny, nvx, nvy, nAngle) => {
          amb.x = nx;
          amb.y = ny;
          amb.vx = nvx;
          amb.vy = nvy;
          amb.angle = nAngle;
          amb.speed = Math.hypot(nvx, nvy);
        },
        onImpact: (impact) => {
          if (impact.intensity >= 0.14) amb.hitFlashTimer = 0.1;
        },
      });
    }

    // 2f. All Random Event, Landmark, Hangout, Micromobility & Crime-System vehicles
    this.londonLife.collectSolidVehicles(activePos.x, activePos.y, poolRadius, pool);
    this.npcCrimeSystem.collectSolidVehicles(activePos.x, activePos.y, poolRadius, pool);
    this.communityLandmarks.collectSolidVehicles(activePos.x, activePos.y, poolRadius, pool);
    this.microMobility.collectSolidVehicles(activePos.x, activePos.y, poolRadius, pool);

    // 2g. All kerbside parked civilian cars, parked lorries & station police vans in visible grid cells
    for (let row = cellBounds.minRow; row <= cellBounds.maxRow; row++) {
      const gridRow = this.map.cityGrid[row];
      for (let col = cellBounds.minCol; col <= cellBounds.maxCol; col++) {
        const parkedList = gridRow[col].parkedCars;
        for (let k = 0; k < parkedList.length; k++) {
          const pc = parkedList[k];
          const dx = pc.x - activePos.x;
          const dy = pc.y - activePos.y;
          if (dx * dx + dy * dy > poolRadiusSq) continue;
          const mass = pc.isLorry ? 3.2 : pc.isPoliceVan ? 1.85 : 1.35;
          pool.push({
            id: `parked_${pc.id}`,
            category: 'parked',
            x: pc.x,
            y: pc.y,
            vx: pc.vx ?? 0,
            vy: pc.vy ?? 0,
            angle: pc.angle,
            angularVel: pc.angularVel ?? 0,
            length: pc.length,
            width: pc.width,
            mass,
            stationary: true,
            writeBack: (nx, ny, nvx, nvy, nAngle, nAngVel) => {
              pc.x = nx;
              pc.y = ny;
              pc.vx = nvx;
              pc.vy = nvy;
              pc.angle = nAngle;
              pc.angularVel = nAngVel;
            },
            onImpact: (impact, damageTaken) => {
              if (impact.intensity < 0.08) return;
              const maxHp = pc.maxHp ?? (pc.isLorry ? 220 : 100);
              pc.maxHp = maxHp;
              pc.hp = Math.max(0, (pc.hp ?? maxHp) - Math.max(damageTaken, Math.round(impact.intensity * 26)));
              pc.hitFlashTimer = 0.22;
              pc.smashDamage = applyDirectionalSmashDamage(
                pc.smashDamage,
                pc.angle,
                impact.contactX - pc.x,
                impact.contactY - pc.y,
                Math.max(0.22, impact.intensity),
                { isBike: false, length: pc.length, width: pc.width }
              ).damage;
            },
          });
        }
      }
    }

    // 2f. Active Story Mission Target Vehicle (Met Carrier Van, Taz Hatch, Drez Armoured Van, Getaway Coupe)
    // Included in the unified OBB solid pool so Devon, traffic, and police collide physically with ZERO ghosting!
    const mtv = this.story.targetVehicle;
    if (mtv && !mtv.stolenByPlayer) {
      const dx = mtv.x - activePos.x;
      const dy = mtv.y - activePos.y;
      if (dx * dx + dy * dy <= poolRadiusSq) {
        if (mtv.stopped) {
          stepRestingVehicleFriction(mtv, dt, this.map, this.viaductPiers);
        }
        const missionMass =
          mtv.kind === 'drez_armoured_van'
            ? 3.0
            : mtv.kind === 'met_carrier'
            ? 2.4
            : mtv.kind === 'getaway_coupe'
            ? 1.25
            : 1.05;
        pool.push({
          id: `mission_${mtv.id}`,
          category: 'mission',
          x: mtv.x,
          y: mtv.y,
          vx: mtv.vx,
          vy: mtv.vy,
          angle: mtv.angle,
          angularVel: mtv.angularVel ?? 0,
          length: mtv.length,
          width: mtv.width,
          mass: missionMass,
          stationary: mtv.stopped || mtv.kind === 'getaway_coupe',
          writeBack: (nx, ny, nvx, nvy, nAngle, nAngVel) => {
            const deltaVx = nvx - mtv.vx;
            const deltaVy = nvy - mtv.vy;
            mtv.x = nx;
            mtv.y = ny;
            mtv.angle = nAngle;
            mtv.angularVel = Math.max(-2.4, Math.min(2.4, nAngVel));
            if (mtv.stopped || mtv.kind === 'getaway_coupe') {
              mtv.vx = nvx;
              mtv.vy = nvy;
              mtv.speed = Math.hypot(nvx, nvy);
            } else {
              // Transfer collision velocity change into decaying lateral/shunt knockback & forward speed
              mtv.knockVx = Math.max(-260, Math.min(260, (mtv.knockVx ?? 0) + deltaVx * 0.78));
              mtv.knockVy = Math.max(-260, Math.min(260, (mtv.knockVy ?? 0) + deltaVy * 0.78));
              const fwdSpd = nvx * Math.cos(nAngle) + nvy * Math.sin(nAngle);
              mtv.speed = Math.max(-65, Math.min(mtv.maxSpeed, fwdSpd));
              mtv.vx = nvx;
              mtv.vy = nvy;
            }
          },
          onImpact: (impact, _damageTaken, other) => {
            if (mtv.stopped || mtv.kind === 'getaway_coupe') return;
            if (other.category === 'player' && this.mode === 'driving') {
              if (impact.closingSpeed > 38 && mtv.hitFlashTimer <= 0) {
                const ramDamage = Math.min(95, Math.max(45, impact.closingSpeed * 0.34));
                mtv.hp = Math.max(0, mtv.hp - ramDamage);
                mtv.hitFlashTimer = 0.28;
                mtv.ramStunTimer = 0.4;
                this.sound.playImpact(0.78);
                this.spawnParticles(impact.contactX, impact.contactY, 14, '#facc15', 55, 220, 2.5, 5.5, 0.2, 0.5);
                if (mtv.hp <= 0) {
                  mtv.stopped = true;
                  mtv.speed = 0;
                  mtv.vx = 0;
                  mtv.vy = 0;
                  mtv.knockVx = 0;
                  mtv.knockVy = 0;
                  mtv.angularVel = 0;
                  this.spawnParticles(mtv.x, mtv.y, 26, '#f97316', 50, 240, 4, 9, 0.3, 0.8);
                }
              }
            }
          },
        });
      }
    }

    // 3. Resolve ALL solid vehicle-vs-vehicle OBB collisions in one unified pass!
    const poolHits = resolveUnifiedSolidVehiclePool(pool, this.map, this.viaductPiers);
    let playedScreech = false;
    for (let h = 0; h < poolHits.length; h++) {
      const hit = poolHits[h];
      const intensity = hit.impact.intensity;
      if (intensity < 0.08) continue;

      const cx = hit.impact.contactX;
      const cy = hit.impact.contactY;
      const sparkCount = Math.min(18, Math.max(4, Math.round(intensity * 18)));
      this.spawnParticles(cx, cy, sparkCount, '#fde047', 65, 215, 2, 4.2, 0.14, 0.36);
      this.spawnParticles(cx, cy, Math.max(3, Math.round(intensity * 8)), '#cbd5e1', 25, 85, 3, 6.5, 0.22, 0.55);

      const camDist = Math.hypot(cx - this.camX, cy - this.camY);
      if (camDist < 780) {
        this.sound.playCarCrashCrunch(Math.min(1, intensity * 1.1));
        if (!playedScreech && intensity >= 0.2) {
          this.sound.playTireScreechCrash();
          playedScreech = true;
        }
      }
    }

    // 4. Block Devon on foot cleanly against ALL solid parked/event/landmark/hangout car OBBs!
    if (this.mode === 'onfoot') {
      resolveFootAgainstSolidVehicles(this.foot, pool);
    }
  }

  /**
   * Fires a live enemy bullet (Rival Gunman, Drive-By Rival Car, or 5★ SWAT Laser Machine Gun).
   * Can hit Devon on foot, damage Devon's car, OR strike civilian traffic to cause dramatic crashes!
   */
  private fireEnemyBullet(
    originX: number,
    originY: number,
    angle: number,
    range: number,
    footDamage: number,
    carDamage: number,
    color: string,
    source: 'police' | 'rival',
    isShotgun = false
  ): void {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let bestDist = range;
    let hitTarget: 'none' | 'foot' | 'car' | 'traffic' = 'none';
    let hitTrafficCar: TrafficVehicle | null = null;

    // 1. Check Devon on foot
    if (this.mode === 'onfoot') {
      const rx = this.foot.x - originX;
      const ry = this.foot.y - originY;
      const proj = rx * dx + ry * dy;
      if (proj > 0 && proj < bestDist) {
        const perpSq = rx * rx + ry * ry - proj * proj;
        const hitR = this.foot.radius + 7;
        if (perpSq <= hitR * hitR) {
          bestDist = proj;
          hitTarget = 'foot';
        }
      }
    } else if (!this.player.wrecked) {
      // 2. Check Devon's vehicle when driving
      const pSpec = getVehicleSpec(this.player.vehicleId);
      const rx = this.player.x - originX;
      const ry = this.player.y - originY;
      const proj = rx * dx + ry * dy;
      if (proj > 0 && proj < bestDist) {
        const perpSq = rx * rx + ry * ry - proj * proj;
        const hitR = pSpec.collisionRadius + 5;
        if (perpSq <= hitR * hitR) {
          bestDist = proj;
          hitTarget = 'car';
        }
      }
    }

    // 3. Check civilian traffic cars -> stray or aimed gunfire causes spinouts & pileup crashes!
    for (const tv of this.traffic) {
      if (tv.hp <= 0) continue;
      const rx = tv.x - originX;
      const ry = tv.y - originY;
      const proj = rx * dx + ry * dy;
      if (proj > 0 && proj < bestDist) {
        const perpSq = rx * rx + ry * ry - proj * proj;
        const hitR = tv.collisionRadius + 4;
        if (perpSq <= hitR * hitR) {
          bestDist = proj;
          hitTarget = 'traffic';
          hitTrafficCar = tv;
        }
      }
    }

    const endX = originX + dx * bestDist;
    const endY = originY + dy * bestDist;
    this.bulletTracers.push({
      x1: originX,
      y1: originY,
      x2: endX,
      y2: endY,
      color,
      width: isShotgun ? 2.8 : source === 'police' ? 2.6 : 2.2,
      life: 0.11,
      maxLife: 0.11,
    });
    this.spawnParticles(originX, originY, 3, color, 40, 110, 1.8, 3.6, 0.06, 0.14);

    if (hitTarget === 'foot') {
      const kb = computeGunshotKnockbackImpulse(dx, dy, isShotgun, bestDist);
      this.damageDevonOnFoot(footDamage, source);
      if (this.foot.hp > 0) {
        // Massive backward launch flinging Devon 180-300px back flat onto the tarmac!
        this.knockDownDevon(kb.vx, kb.vy, kb.knockdownDurationSec);
      }
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (isShotgun ? 0.36 : 0.22));
      this.spawnParticles(endX, endY, 9, '#f87171', 55, 195, 2, 4.6, 0.12, 0.34);
    } else if (hitTarget === 'car') {
      const pSpec = getVehicleSpec(this.player.vehicleId);
      this.damageCar(Math.max(2, Math.round(carDamage * pSpec.armorFactor)), 0.35);
      this.spawnParticles(endX, endY, 6, '#fbbf24', 50, 175, 2, 4.2, 0.12, 0.32);
    } else if (hitTarget === 'traffic' && hitTrafficCar) {
      triggerTrafficCrash(hitTrafficCar, dx, dy, 22, Math.random() < 0.5 ? 1 : -1);
      this.spawnParticles(endX, endY, 10, '#fbbf24', 60, 195, 2.2, 5, 0.16, 0.44);
      this.spawnParticles(endX, endY, 5, '#52525b', 20, 70, 4, 8, 0.25, 0.65);
      if (Math.hypot(endX - this.camX, endY - this.camY) < 700) {
        this.sound.playTireScreechCrash();
      }
    }

    // All gunfire (even from rivals & SWAT) triggers pedestrian fleeing & traffic panic crashes!
    this.emitStreetEvent(originX, originY, 'gunfire', 440, 3.8);
  }

  /**
   * Streams & simulates wandering South London pedestrians strictly on pavements:
   * - Civilians NEVER walk across roads mid-block; they wait at UK traffic-light crossings for the Green Man
   * - Spontaneous South London conversations & random street encounters (buskers, arguments, fruit vendors, cab hails, tip-offs)
   * - Gunfire -> ALL nearby pedestrians flee along pavements
   * - Knife fights & Police sirens -> split between recording on glowing phones ("REC ●") and fleeing
   */
  private updatePedestrians(dt: number): void {
    const activePos = this.getActivePosition();
    const spec = getVehicleSpec(this.player.vehicleId);

    // Maintain ~40 pedestrians & lighter rival density (max 2) around the camera
    this.ambientSpawnAccum += dt;
    if (this.ambientSpawnAccum >= 0.45) {
      this.ambientSpawnAccum = 0;
      let spawnedThisTick = 0;
      while (this.pedestrians.length < 40 && spawnedThisTick < 4) {
        if (spawnedThisTick === 0 && this.pedestrians.length < 35 && Math.random() < 0.25) {
          this.spawnRandomEncounterNear(
            this.camX,
            this.camY,
            this.nextPedId * 29 + Math.floor(this.simTime * 11)
          );
          spawnedThisTick += 2;
          continue;
        }
        const pt = findPavementSpawnPoint(
          this.camX,
          this.camY,
          this.map,
          this.nextPedId * 17 + spawnedThisTick * 31,
          240,
          860
        );
        if (!pt) break;
        this.pedestrians.push(
          this.createPedestrianAt(pt.x, pt.y, pt.walkAngle, this.nextPedId * 19 + spawnedThisTick)
        );
        spawnedThisTick++;
      }

      // Roaming rivals: denser & heavily knife-armed around council estates, moderate on main roads
      const inEstate = isCouncilEstateZone(getZoneName(this.camX, this.camY, this.map));
      const maxAmbientRivals = inEstate ? 5 : 2;
      const spawnChance = inEstate ? dt * 0.95 : dt * 0.34;
      const ambientRivals = this.footEnemies.filter((e) => e.isAmbientRival && e.koTimer <= 0).length;
      if (ambientRivals < maxAmbientRivals && Math.random() < spawnChance) {
        const pt = findPavementSpawnPoint(
          this.camX,
          this.camY,
          this.map,
          this.nextEnemyId * 23 + Math.floor(this.simTime * 10),
          inEstate ? 340 : 480,
          inEstate ? 860 : 940
        );
        if (pt) {
          const forceKnife = inEstate ? Math.random() < 0.85 : Math.random() < 0.35;
          this.footEnemies.push(
            this.createAmbientRivalAt(
              pt.x,
              pt.y,
              pt.walkAngle,
              this.nextEnemyId * 29,
              forceKnife
            )
          );
        }
      }
    }

    let chattingCount = 0;
    for (let k = 0; k < this.pedestrians.length; k++) {
      if (this.pedestrians[k].behavior === 'chatting') chattingCount++;
    }

    for (let i = this.pedestrians.length - 1; i >= 0; i--) {
      const p = this.pedestrians[i];
      if (p.hitFlashTimer > 0) p.hitFlashTimer -= dt;
      if (p.chatCooldown && p.chatCooldown > 0) {
        p.chatCooldown = Math.max(0, p.chatCooldown - dt);
      }
      if (p.crossingWaitTimer && p.crossingWaitTimer > 0 && p.behavior !== 'waiting_crossing') {
        p.crossingWaitTimer = Math.max(0, p.crossingWaitTimer - dt);
      }

      // Recycle far-away pedestrians cleanly
      if (Math.hypot(p.x - this.camX, p.y - this.camY) > 1080) {
        this.pedestrians.splice(i, 1);
        continue;
      }

      if (p.koTimer > 0) {
        p.koTimer -= dt;
        p.vx *= Math.exp(-7 * dt);
        p.vy *= Math.exp(-7 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.koTimer <= 0) {
          this.pedestrians.splice(i, 1);
        }
        continue;
      }

      // Non-fatal tarmac knockdown -> 2.2-3.0s floored -> push-up recovery back onto feet!
      if (p.knockdownState === 'knocked_down' || p.knockdownState === 'getting_up') {
        const kdRes = stepKnockdownRecovery(p, dt, false);
        if (p.knockdownState === 'knocked_down') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          resolveWorldCollisions(p, p.radius, this.map, this.viaductPiers, true);
        }
        if (kdRes.justStoodUp) {
          if (p.behavior !== 'road_rage') {
            p.behavior = 'fleeing';
            p.behaviorTimer = 5.0;
          }
        }
        continue;
      }

      // Random encounter: friendly tip-off drops a £35 note on the pavement when Devon walks up on foot
      if (
        p.encounterKind === 'tip_off' &&
        (p.chatCooldown ?? 0) <= 0 &&
        this.mode === 'onfoot' &&
        Math.hypot(p.x - this.foot.x, p.y - this.foot.y) < 58
      ) {
        p.chatCooldown = 999;
        p.chatText = 'Keep your head down bruv, dropped £35!';
        p.chatTimer = 4.5;
        this.pickups.push({
          id: this.nextPickupId++,
          x: p.x + 14,
          y: p.y + 8,
          value: 35,
          type: 'enemy_drop',
          zone: getZoneName(p.x, p.y, this.map),
          collected: false,
          respawnTimer: 9999,
          pulsePhase: Math.random() * 6,
        });
        this.showToast('STREET TIP-OFF · LOCALS DROPPED £35 ON THE PAVEMENT!', 'cash', 2.4);
      }

      // Realistic 5-second civilian "CALLING 999!" witness countdown with real building-raycast LOS!
      if (p.behavior === 'calling_999') {
        const intimidate =
          this.mode === 'onfoot' &&
          (this.foot.attackTimer > 0 ||
            this.foot.attackPhase === 'windup' ||
            (this.foot.sprinting && Math.hypot(p.x - this.foot.x, p.y - this.foot.y) < 88));
        const outcome = stepWitness999Call(
          p,
          dt,
          activePos.x,
          activePos.y,
          activePos.underArch,
          intimidate,
          this.checkWorldLineOfSight
        );
        if (outcome === 'dispatched') {
          if (this.isFinalePoliceDisabled()) {
            p.behavior = 'fleeing';
            p.call999Timer = 0;
            continue;
          }
          this.extraHeat += 120;
          this.lastKnownPlayerX = activePos.x;
          this.lastKnownPlayerY = activePos.y;
          this.hasLastKnownPos = true;
          this.policeHasVisual = false;
          this.raiseWantedIfNeeded();
          if (this.wantedStars < 1) {
            this.wantedStars = 1;
            if (this.wantedStars > this.peakWanted) this.peakWanted = this.wantedStars;
            this.sound.playWantedUp();
            this.emitHudSnapshot();
          }
          this.showToast('999 CALL COMPLETED! MET POLICE DISPATCHED (+1★)', 'heat', 2.8);
          speakLine('Met Police responding to nine nine nine call!', 'police', { urgent: true, mode: 'police_radio' });
        } else if (outcome === 'intimidated') {
          this.showToast('WITNESS INTIMIDATED — 999 CALL STOPPED!', 'spray', 2.2);
        } else if (outcome === 'lost_los') {
          this.showToast('BROKE LINE OF SIGHT — 999 CALL DROPPED', 'spray', 2.2);
        }
        continue;
      }

      // Context-aware reaction to gunfire, knife fights, and police sirens
      // (If already mid-crosswalk, let them finish reaching the far kerb safely!)
      if (p.behavior !== 'crossing') {
        const reaction = decidePedestrianReaction(p, this.streetEvents);
        if (reaction.behavior !== 'walking') {
          p.behavior = reaction.behavior;
          p.focusX = reaction.focusX;
          p.focusY = reaction.focusY;
          p.behaviorTimer = reaction.behavior === 'fleeing' ? 3.2 : 2.6;
          if (reaction.behavior === 'recording') {
            p.recordCaption = RECORDING_CAPTIONS[p.id % RECORDING_CAPTIONS.length];
          }
          p.chatText = undefined;
          p.chatPartnerId = undefined;
        } else if (
          (p.behavior === 'fleeing' || p.behavior === 'recording') &&
          p.behaviorTimer > 0
        ) {
          p.behaviorTimer -= dt;
          if (p.behaviorTimer <= 0) {
            p.behavior = 'walking';
          }
        }
      }

      const prevX = p.x;
      const prevY = p.y;

      if (p.behavior === 'fleeing') {
        const fleeAng = Math.atan2(p.y - p.focusY, p.x - p.focusX);
        p.angle = fleeAng;
        const sprintSpeed = 162 + (p.id % 5) * 7;
        p.vx = Math.cos(fleeAng) * sprintSpeed;
        p.vy = Math.sin(fleeAng) * sprintSpeed;
      } else if (p.behavior === 'recording') {
        const distToEvent = Math.hypot(p.focusX - p.x, p.focusY - p.y);
        const angToEvent = Math.atan2(p.focusY - p.y, p.focusX - p.x);
        p.angle = angToEvent;
        if (distToEvent < 95) {
          p.vx = -Math.cos(angToEvent) * 58;
          p.vy = -Math.sin(angToEvent) * 58;
        } else if (distToEvent > 185) {
          p.vx = Math.cos(angToEvent) * 44;
          p.vy = Math.sin(angToEvent) * 44;
        } else {
          p.vx *= Math.exp(-10 * dt);
          p.vy *= Math.exp(-10 * dt);
        }
      } else if (p.behavior === 'chatting') {
        p.vx *= Math.exp(-10 * dt);
        p.vy *= Math.exp(-10 * dt);
        const nearPlayer = Math.hypot(p.x - activePos.x, p.y - activePos.y) < 260;
        stepTwoWayBanter(p, dt, nearPlayer);
      } else if (p.behavior === 'waiting_crossing') {
        // Stand safely at the kerb facing across the zebra crossing until the Green Man lights up!
        p.vx *= Math.exp(-12 * dt);
        p.vy *= Math.exp(-12 * dt);
        const tx = p.crossingTargetX ?? p.x;
        const ty = p.crossingTargetY ?? p.y;
        p.angle = Math.atan2(ty - p.y, tx - p.x);
        p.crossingWaitTimer = (p.crossingWaitTimer ?? 0) + dt;

        const axis = p.crossingAxis ?? 'h';
        const greenMan = isPedestrianCrosswalkGreen(axis, this.simTime);
        if (greenMan) {
          // Look both ways: make sure no fast vehicle is barreling through the crosswalk midpoint
          const midX = (p.x + tx) * 0.5;
          const midY = (p.y + ty) * 0.5;
          let roadClear =
            this.mode !== 'driving' ||
            this.player.speed < 45 ||
            Math.hypot(this.player.x - midX, this.player.y - midY) > 105;
          if (roadClear) {
            for (let t = 0; t < this.traffic.length; t++) {
              const tv = this.traffic[t];
              if (tv.speed > 30 && Math.hypot(tv.x - midX, tv.y - midY) < 92) {
                roadClear = false;
                break;
              }
            }
          }
          if (roadClear) {
            for (let c = 0; c < this.police.length; c++) {
              const cop = this.police[c];
              if (cop.speed > 35 && Math.hypot(cop.x - midX, cop.y - midY) < 105) {
                roadClear = false;
                break;
              }
            }
          }
          if (roadClear) {
            p.behavior = 'crossing';
            p.chatText = undefined;
          }
        } else if ((p.crossingWaitTimer ?? 0) > 15) {
          // Give up waiting and continue along the pavement
          p.behavior = 'walking';
          p.chatText = undefined;
          p.crossingWaitTimer = 6;
          p.wanderAngle += Math.PI * 0.5;
        }
      } else if (p.behavior === 'crossing') {
        const tx = p.crossingTargetX ?? p.x;
        const ty = p.crossingTargetY ?? p.y;
        const dx = tx - p.x;
        const dy = ty - p.y;
        const rem = Math.hypot(dx, dy);
        if (rem < 11) {
          p.x = tx;
          p.y = ty;
          p.behavior = 'walking';
          p.crossingWaitTimer = 9;
          // Turn along the new sidewalk (cardinal direction perpendicular to crossing)
          p.wanderAngle =
            p.crossingAxis === 'h'
              ? p.id % 2 === 0
                ? Math.PI / 2
                : -Math.PI / 2
              : p.id % 2 === 0
              ? 0
              : Math.PI;
          p.angle = p.wanderAngle;
          p.vx = 0;
          p.vy = 0;
        } else {
          const crossSpeed = Math.max(66, p.walkSpeed * 1.28);
          p.angle = Math.atan2(dy, dx);
          p.vx = (dx / rem) * crossSpeed;
          p.vy = (dy / rem) * crossSpeed;
        }
      } else if (p.behavior === 'road_rage') {
        p.roadRageTimer = (p.roadRageTimer ?? 8) - dt;
        const distToCar = Math.hypot(this.player.x - p.x, this.player.y - p.y);
        if (
          this.mode !== 'driving' ||
          (p.roadRageTimer ?? 0) <= 0 ||
          distToCar > 280 ||
          this.player.speed > 155
        ) {
          p.behavior = 'walking';
          p.chatText = undefined;
          p.vx = 0;
          p.vy = 0;
        } else {
          const doorAng = this.player.angle - Math.PI / 2;
          const doorX = this.player.x + Math.cos(doorAng) * (spec.width * 0.5 + 10);
          const doorY = this.player.y + Math.sin(doorAng) * (spec.width * 0.5 + 10);
          const dDoor = Math.hypot(doorX - p.x, doorY - p.y);
          const chaseAng = Math.atan2(doorY - p.y, doorX - p.x);
          p.angle = chaseAng;
          p.vx = Math.cos(chaseAng) * 145;
          p.vy = Math.sin(chaseAng) * 145;
          if (
            (dDoor <= 26 || distToCar <= spec.collisionRadius + 24) &&
            this.player.speed < DOOR_PULLOUT_MAX_SPEED_PX
          ) {
            if (this.triggerCarDoorPullout('road_rage', p.x, p.y)) {
              // Replaced by the fist-swinging road-rage FootEnemy right beside the door
              this.pedestrians.splice(i, 1);
              continue;
            }
          }
        }
      } else {
        // Strict sidewalk walking: stay aligned to cardinal pavement edges & chat with passers-by
        p.wanderTimer -= dt;
        if (p.wanderTimer <= 0) {
          p.wanderTimer = 3.2 + (p.id % 5) * 0.8;
          // Snap neatly to a cardinal pavement direction
          p.wanderAngle = Math.round(p.wanderAngle / (Math.PI / 2)) * (Math.PI / 2);
        }

        // Two-way South London NPC-to-NPC banter & dark-humored UK street chatter (3x higher frequency!)
        if ((p.chatCooldown ?? 0) <= 0 && chattingCount < 34) {
          for (let j = i - 1; j >= 0; j--) {
            const other = this.pedestrians[j];
            if (other.behavior !== 'walking' || (other.chatCooldown ?? 0) > 0) continue;
            const d = Math.hypot(p.x - other.x, p.y - other.y);
            if (d < 78 && d > 8) {
              const nearPlayer = Math.hypot(p.x - activePos.x, p.y - activePos.y) < 310;
              const playerDrivingFast =
                this.mode === 'driving' &&
                Math.hypot(this.player.vx, this.player.vy) > 170 &&
                nearPlayer;
              const pedZone = getZoneName(p.x, p.y, this.map);
              const roll = (p.id + other.id + Math.floor(this.simTime * 0.5)) % 6;
              let preferredCategory: BanterCategory | undefined;
              if (playerDrivingFast) {
                preferredCategory = 'nosy_traffic';
              } else if (roll === 0 || roll === 1) {
                preferredCategory = 'uk_welfare_bills';
              } else if (roll === 2 || roll === 3) {
                preferredCategory = 'uk_insurance_cctv';
              } else if (roll === 4) {
                preferredCategory = 'uk_football_ends';
              } else if (isCouncilEstateZone(pedZone)) {
                preferredCategory = 'estate_roast';
              } else if (Math.abs(p.y - 12100) < 350) {
                preferredCategory = 'chicken_cost';
              }
              startTwoWayBanter(p, other, p.id + other.id + Math.floor(this.simTime), {
                preferredCategory,
                nearPlayer,
              });
              chattingCount += 2;
              break;
            }
          }
        }

        if (p.behavior === 'walking') {
          const nextX = p.x + Math.cos(p.wanderAngle) * p.walkSpeed * dt;
          const nextY = p.y + Math.sin(p.wanderAngle) * p.walkSpeed * dt;
          if (isPointOnStreetRoadway(nextX, nextY, this.map, 4)) {
            // Reached a kerb edge! Check if there is an official traffic-light crossing right here.
            const cw =
              (p.crossingWaitTimer ?? 0) <= 0
                ? findCrosswalkNearCorner(p.x, p.y, this.map, 95)
                : null;
            if (cw && (p.id + Math.floor(this.simTime)) % 2 === 0) {
              p.x = cw.waitX;
              p.y = cw.waitY;
              p.behavior = 'waiting_crossing';
              p.crossingAxis = cw.axis;
              p.crossingTargetX = cw.targetX;
              p.crossingTargetY = cw.targetY;
              p.crossingWaitTimer = 0;
              p.vx = 0;
              p.vy = 0;
              if (!isPedestrianCrosswalkGreen(cw.axis, this.simTime)) {
                p.chatText = 'Waiting for green man...';
              }
            } else {
              // No crossing here (mid-block or choosing to stay on block) -> turn 90° along pavement!
              const turnDir = p.id % 2 === 0 ? 1 : -1;
              const candA = p.wanderAngle + turnDir * (Math.PI / 2);
              const candB = p.wanderAngle - turnDir * (Math.PI / 2);
              if (
                !isPointOnStreetRoadway(
                  p.x + Math.cos(candA) * 18,
                  p.y + Math.sin(candA) * 18,
                  this.map,
                  4
                )
              ) {
                p.wanderAngle = candA;
              } else if (
                !isPointOnStreetRoadway(
                  p.x + Math.cos(candB) * 18,
                  p.y + Math.sin(candB) * 18,
                  this.map,
                  4
                )
              ) {
                p.wanderAngle = candB;
              } else {
                p.wanderAngle += Math.PI;
              }
              p.angle = p.wanderAngle;
              p.vx = Math.cos(p.wanderAngle) * p.walkSpeed;
              p.vy = Math.sin(p.wanderAngle) * p.walkSpeed;
            }
          } else {
            p.angle = p.wanderAngle;
            p.vx = Math.cos(p.wanderAngle) * p.walkSpeed;
            p.vy = Math.sin(p.wanderAngle) * p.walkSpeed;
          }
        }
      }

      if ((p.shoveCooldown ?? 0) > 0) p.shoveCooldown = Math.max(0, (p.shoveCooldown ?? 0) - dt);
      if ((p.shoveAnimTimer ?? 0) > 0) p.shoveAnimTimer = Math.max(0, (p.shoveAnimTimer ?? 0) - dt);

      // Smooth crowd shoulder-shove when Devon walks/sprints into non-hostile pedestrians (NO KO, NO 999!)
      if (
        this.mode === 'onfoot' &&
        !this.microMobility.isRiding() &&
        !this.londonLife.isRidingEbike() &&
        p.behavior !== 'road_rage' &&
        p.behavior !== 'calling_999'
      ) {
        const shove = computePedestrianShove(
          this.foot.x,
          this.foot.y,
          this.foot.vx,
          this.foot.vy,
          p.x,
          p.y,
          p.radius,
          this.foot.radius,
          p.id + Math.floor(this.simTime * 2)
        );
        if (shove.shoved) {
          p.x += shove.sepX;
          p.y += shove.sepY;
          p.vx = shove.pushVx;
          p.vy = shove.pushVy;
          p.shoveAnimTimer = 0.32;
          if ((p.shoveCooldown ?? 0) <= 0) {
            p.shoveCooldown = 2.6;
            p.chatText = shove.reactionLine;
            p.chatTimer = 1.9;
            if (p.behavior === 'chatting') {
              p.behavior = 'walking';
              p.chatPartnerId = undefined;
            }
          }
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.walkCycle += Math.hypot(p.vx, p.vy) * dt * 0.11;

      // Hard safety clamp: non-crossing, non-road-rage civilian pedestrians NEVER step onto active road asphalt!
      if (p.behavior !== 'crossing' && p.behavior !== 'road_rage') {
        const clamped = clampCivilianOutOfRoadway(p.x, p.y, prevX, prevY, this.map);
        p.x = clamped.x;
        p.y = clamped.y;
        if (clamped.hitCurb && p.behavior === 'walking') {
          p.wanderAngle += Math.PI * 0.5;
        }
      }

      const wall = resolveWorldCollisions(p, p.radius, this.map, this.viaductPiers, true);
      if (wall.hitWall || wall.hitBollard) {
        p.wanderAngle += Math.PI * 0.5;
        p.wanderTimer = 1.6;
      }

      // Driving fast into a pedestrian knocks them down & draws Met attention; low-speed bump triggers road rage!
      if (this.mode === 'driving') {
        const hitCar = resolveCircleCircle(
          this.player.x,
          this.player.y,
          spec.collisionRadius,
          p.x,
          p.y,
          p.radius
        );
        if (hitCar.hit) {
          const hitMph = speedPxToMph(this.player.speed);
          if (hitMph >= NON_FATAL_CAR_BUMP_MAX_MPH) {
            p.koTimer = 3.6;
            p.vx = -hitCar.nx * 210;
            p.vy = -hitCar.ny * 210;
            p.hitFlashTimer = 0.15;
            this.sound.playImpact(0.32);
            this.spawnParticles(p.x, p.y, 7, '#f8fafc', 35, 130, 2, 4, 0.15, 0.35);
            // Dispatch London Ambulance Service (LAS) & run realistic witness-based 999 rule (NO automatic star!)
            this.londonLife.reportCasualty(p.x, p.y, this.map, p.skinTone, p.jacketColor);
            this.handlePedestrianCrimeWitness(p.x, p.y, p.id);
          } else if (this.player.speed > 26) {
            // Non-fatal car bump (< 22 mph): knock civilian flat onto tarmac with slide + dust puff, then they climb back up!
            p.x -= hitCar.nx * hitCar.overlap;
            p.y -= hitCar.ny * hitCar.overlap;
            p.hitFlashTimer = 0.14;
            if (
              triggerKnockdown(
                p,
                -hitCar.nx * 185,
                -hitCar.ny * 185,
                2.25 + (p.id % 4) * 0.22,
                false
              )
            ) {
              this.sound.playImpact(0.28);
              this.spawnParticles(p.x, p.y, 8, '#cbd5e1', 30, 115, 2.2, 4.8, 0.18, 0.44);
              if (p.behavior !== 'road_rage' && p.behavior !== 'calling_999') {
                p.behavior = 'road_rage';
                p.roadRageTimer = 10;
                p.chatText = 'Watch where you driving!!';
                p.chatTimer = 3.0;
                speakLine('Oi! Watch where you driving bruv!', 'civilian', false);
              }
            }
          } else {
            p.x -= hitCar.nx * hitCar.overlap;
            p.y -= hitCar.ny * hitCar.overlap;
            if (p.behavior !== 'road_rage' && p.behavior !== 'calling_999') {
              p.behavior = 'road_rage';
              p.roadRageTimer = 10;
              p.chatText = 'Get out the whip!!';
              p.chatTimer = 3.0;
              speakLine('Oi! Get out the whip right now!', 'civilian', false);
            }
          }
        }
      }

      // AI traffic car or moped hitting a pedestrian -> realistic knockback, HP loss, knockdown + 50/50 hit-and-run vs stop-and-check!
      if (p.koTimer <= 0) {
        for (let tIdx = 0; tIdx < this.traffic.length; tIdx++) {
          const tv = this.traffic[tIdx];
          if (tv.speed < 42 || tv.abandoned) continue;
          if (Math.abs(tv.x - p.x) > 54 || Math.abs(tv.y - p.y) > 54) continue;
          const aiHit = resolveCircleCircle(tv.x, tv.y, tv.collisionRadius, p.x, p.y, p.radius);
          if (aiHit.hit) {
            const impactForce = Math.min(240, Math.max(125, tv.speed * 0.95));
            const dmg = tv.kind === 'moped' ? 28 : Math.min(68, Math.round(tv.speed * 0.24));
            p.maxHp = p.maxHp ?? 100;
            p.hp = Math.max(10, (p.hp ?? 100) - dmg);
            p.injuredTimer = 6.5;
            p.hitFlashTimer = 0.16;
            p.x -= aiHit.nx * (aiHit.overlap + 4);
            p.y -= aiHit.ny * (aiHit.overlap + 4);
            triggerKnockdown(p, -aiHit.nx * impactForce, -aiHit.ny * impactForce, 2.6, false);
            this.spawnParticles(p.x, p.y, 7, '#cbd5e1', 30, 120, 2, 4.5, 0.16, 0.42);
            if (Math.hypot(p.x - this.camX, p.y - this.camY) < 620) {
              this.sound.playImpact(0.28);
            }
            const reaction = this.npcCrimeSystem.handleAiVehicleHitPedestrian(
              tv,
              p,
              this.simTime,
              this.map,
              {
                onDispatchAmbulance: (ax, ay, skin, jacket) => {
                  this.londonLife.reportCasualty(ax, ay, this.map, skin, jacket);
                },
              }
            );
            if (reaction === 'hit_and_run') {
              p.chatText = 'HE JUST RAN ME OVER!! CALL 999!';
              p.chatTimer = 3.2;
            } else {
              p.chatText = 'Aaargh! My leg!!';
              p.chatTimer = 3.0;
            }
            break;
          }
        }
      }

      if (this.mode !== 'driving' && Math.hypot(p.x - activePos.x, p.y - activePos.y) < 32) {
        const sep = resolveCircleCircle(
          this.foot.x,
          this.foot.y,
          this.foot.radius,
          p.x,
          p.y,
          p.radius
        );
        if (sep.hit) {
          p.x -= sep.nx * sep.overlap;
          p.y -= sep.ny * sep.overlap;
        }
      }
    }
  }

  /**
   * Streams & simulates armed Rival Gang Cars patrolling South London streets:
   * - Cruise street network until spotting Devon nearby or getting shot/rammed
   * - Chase Devon, fire live drive-by pistol shots, and pull up to bail out armed knife/gun rivals!
   */
  private updateRivalCars(dt: number): void {
    const activePos = this.getActivePosition();
    const pSpec = getVehicleSpec(this.player.vehicleId);

    // Rare gang-car presence: max 1 patrolling rival car spawned infrequently
    if (this.rivalCars.length < 1 && Math.random() < dt * 0.045) {
      const rc = this.spawnRivalCarNear(
        this.camX,
        this.camY,
        this.nextRivalCarId * 31 + Math.floor(this.simTime * 7)
      );
      if (rc) this.rivalCars.push(rc);
    }

    for (let i = this.rivalCars.length - 1; i >= 0; i--) {
      const rc = this.rivalCars[i];
      if (rc.hitFlashTimer > 0) rc.hitFlashTimer -= dt;
      if (rc.muzzleFlashTimer > 0) rc.muzzleFlashTimer -= dt;
      if (rc.fireCooldown > 0) rc.fireCooldown -= dt;
      if ((rc.chatTimer ?? 0) > 0) rc.chatTimer = Math.max(0, (rc.chatTimer ?? 0) - dt);
      if ((rc.bailoutCooldown ?? 0) > 0) {
        rc.bailoutCooldown = Math.max(0, (rc.bailoutCooldown ?? 0) - dt);
      }
      const rcDoorTarget = rc.doorsOpen ? 1 : 0;
      rc.doorOpenProgress = stepDoorOpenValue(rc.doorOpenProgress, rcDoorTarget, dt);
      rc.leftDoorOpen = stepDoorOpenValue(rc.leftDoorOpen, rcDoorTarget, dt);
      rc.rightDoorOpen = stepDoorOpenValue(rc.rightDoorOpen, rcDoorTarget, dt);
      rc.rearLeftDoorOpen = stepDoorOpenValue(rc.rearLeftDoorOpen, rcDoorTarget, dt);
      rc.rearRightDoorOpen = stepDoorOpenValue(rc.rearRightDoorOpen, rcDoorTarget, dt);

      const distToCam = Math.hypot(rc.x - this.camX, rc.y - this.camY);
      const rcOffScreen =
        Math.abs(rc.x - this.camX) > this.viewW * 0.72 ||
        Math.abs(rc.y - this.camY) > this.viewH * 0.72;
      if (
        distToCam > 1850 ||
        (rcOffScreen && isWithinBorderDespawnZone(rc.x, rc.y, this.map.worldSize))
      ) {
        this.rivalCars.splice(i, 1);
        continue;
      }

      if (rc.disabledTimer > 0) {
        rc.disabledTimer -= dt;
        const wreckDecay = Math.exp(-6.4 * dt);
        rc.vx *= wreckDecay;
        rc.vy *= wreckDecay;
        if (Math.hypot(rc.vx, rc.vy) < 8) {
          rc.vx = 0;
          rc.vy = 0;
        }
        rc.x += rc.vx * dt;
        rc.y += rc.vy * dt;
        rc.speed = Math.hypot(rc.vx, rc.vy);
        resolveVehicleWallCollision(rc, this.map, this.viaductPiers);
        if (!rc.abandoned && rc.crewRemaining > 0) {
          rc.doorsOpen = true;
          const exitAng = rc.angle + Math.PI / 2;
          const sx = rc.x + Math.cos(exitAng) * (rc.width * 0.5 + 16);
          const sy = rc.y + Math.sin(exitAng) * (rc.width * 0.5 + 16);
          const bailed = this.createAmbientRivalAt(sx, sy, exitAng, rc.id + 17);
          bailed.aggro = true;
          resolveWorldCollisions(bailed, bailed.radius, this.map, this.viaductPiers, true);
          this.footEnemies.push(bailed);
          rc.crewRemaining = 0;
          rc.abandoned = true;
        }
        if (Math.random() < 0.3) {
          this.spawnParticles(rc.x, rc.y, 1, '#27272a', 10, 34, 5, 10, 0.3, 0.68);
          if (Math.random() < 0.28) {
            this.spawnParticles(rc.x, rc.y, 2, '#fb923c', 24, 85, 2, 4, 0.14, 0.3);
          }
        }
        if (rc.disabledTimer <= 0) {
          this.rivalCars.splice(i, 1);
        }
        continue;
      }

      // Empty B-Block chase whip left idling with doors open after crew jumped out (hijackable mid-fight!)
      if (rc.abandoned) {
        rc.vx *= Math.exp(-5.5 * dt);
        rc.vy *= Math.exp(-5.5 * dt);
        rc.x += rc.vx * dt;
        rc.y += rc.vy * dt;
        rc.speed = Math.hypot(rc.vx, rc.vy);
        resolveVehicleWallCollision(rc, this.map, this.viaductPiers);
        continue;
      }

      const distToPlayer = Math.hypot(activePos.x - rc.x, activePos.y - rc.y);
      if (!rc.aggro && distToPlayer < 165) {
        rc.aggro = true;
        const line = pickEnemySpotLine('rival', rc.id + Math.floor(this.simTime));
        rc.chatText = line;
        rc.chatTimer = 3.4;
        speakLine(line, 'gang', false);
      } else if (rc.aggro && distToPlayer > 680) {
        rc.aggro = false;
      }

      let targetX: number;
      let targetY: number;
      let targetSpeed = 165;

      if (rc.aggro) {
        targetX = activePos.x;
        targetY = activePos.y;
        targetSpeed = distToPlayer < 185 ? 55 : 330;

        // Drive-by shooting from tinted passenger window when within 340px!
        if (distToPlayer >= 85 && distToPlayer <= 340 && rc.fireCooldown <= 0) {
          rc.fireCooldown = 1.45 + Math.random() * 0.65;
          rc.muzzleFlashTimer = 0.14;
          const aimAng =
            Math.atan2(activePos.y - rc.y, activePos.x - rc.x) + (Math.random() - 0.5) * 0.14;
          const muzzleX = rc.x + Math.cos(aimAng) * (rc.width * 0.5 + 4);
          const muzzleY = rc.y + Math.sin(aimAng) * (rc.width * 0.5 + 4);
          this.fireEnemyBullet(muzzleX, muzzleY, aimAng, 360, 12, 9, '#fb923c', 'rival');
          this.sound.playEnemyPistolShot();
        }

        // B-Block Car Door Bail-Out: swing doors visibly open & hop out 2-3 armed gang members when within 260px, wedged, or < 5 mph!
        if (
          shouldChaseVehicleBailOut({
            activeChase: rc.aggro,
            distToPlayer,
            speedPx: rc.speed,
            stuckTimer: rc.stuckWatchdog ?? 0,
            occupantsRemaining: rc.crewRemaining,
            bailoutCooldown: rc.bailoutCooldown ?? 0,
          })
        ) {
          rc.doorsOpen = true;
          const side = rc.crewRemaining % 2 === 0 ? 1 : -1;
          const exitAng = rc.angle + side * (Math.PI / 2);
          const sx = rc.x + Math.cos(exitAng) * (rc.width * 0.5 + 16);
          const sy = rc.y + Math.sin(exitAng) * (rc.width * 0.5 + 16);
          // Mix armed knife enforcers & gunmen hopping out of the whip
          const rivalSeed = rc.crewRemaining === 1 ? 5 : 35 + rc.crewRemaining * 11;
          const bailed = this.createAmbientRivalAt(sx, sy, exitAng, rivalSeed);
          bailed.aggro = true;
          bailed.pursuitTimer = RIVAL_PURSUIT_DURATION_SEC;
          const callout = pickRivalChaseCallout(bailed.id);
          bailed.chatText = callout;
          bailed.chatTimer = 2.8;
          bailed.chaseCalloutCooldown = 5.5;
          resolveWorldCollisions(bailed, bailed.radius, this.map, this.viaductPiers, true);
          this.footEnemies.push(bailed);
          rc.crewRemaining -= 1;
          rc.bailoutCooldown = 0.35;
          this.sound.playCarDoor();
          if (rc.crewRemaining <= 0) {
            rc.abandoned = true;
            this.showToast('B-BLOCK CREW HOPPED OUT · EMPTY WHIP IDLING!', 'heat', 2.4);
          }
        }
      } else {
        // Patrol Crow Heath traffic nodes
        const toNode = this.map.trafficNodes[rc.toNodeId];
        if (!toNode) {
          this.rivalCars.splice(i, 1);
          continue;
        }
        targetX = toNode.x;
        targetY = toNode.y;
        if (Math.hypot(targetX - rc.x, targetY - rc.y) < 70) {
          const safeNeighbors = toNode.neighbors.filter((n) => {
            const nb = this.map.trafficNodes[n];
            return nb && isSafeInteriorTrafficNode(nb, this.map.worldSize);
          });
          const basePool = safeNeighbors.length > 0 ? safeNeighbors : toNode.neighbors;
          const nextIds = basePool.filter((n) => n !== rc.fromNodeId);
          const pickPool = nextIds.length > 0 ? nextIds : basePool;
          rc.fromNodeId = rc.toNodeId;
          rc.toNodeId = pickPool[Math.floor(Math.random() * pickPool.length)] ?? rc.toNodeId;
        }
      }

      let desiredAngle = Math.atan2(targetY - rc.y, targetX - rc.x);
      const rcWall = senseForwardWalls(
        rc.x,
        rc.y,
        rc.angle,
        rc.length,
        rc.width,
        rc.speed,
        this.map,
        this.viaductPiers
      );
      if (rcWall.steerAdjust !== 0) {
        desiredAngle = rc.angle + rcWall.steerAdjust * 0.9;
      }
      let angleDiff = desiredAngle - rc.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const turnRate = rc.aggro ? 3.0 : 2.3;
      rc.angle += Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), turnRate * dt);
      rc.steerAngle = Math.max(-0.4, Math.min(0.4, angleDiff));

      const cos = Math.cos(rc.angle);
      const sin = Math.sin(rc.angle);
      const accel = (rc.aggro ? 320 : 185) * rcWall.brakeFactor;
      rc.vx += cos * accel * dt;
      rc.vy += sin * accel * dt;

      let fVel = rc.vx * cos + rc.vy * sin;
      let lVel = -rc.vx * sin + rc.vy * cos;
      lVel *= Math.exp(-5.2 * dt);
      const rcCap = targetSpeed * Math.max(0.42, rcWall.brakeFactor);
      if (fVel > rcCap) fVel = rcCap;
      if (fVel < -90) fVel = -90;
      rc.vx = cos * fVel - sin * lVel;
      rc.vy = sin * fVel + cos * lVel;
      rc.x += rc.vx * dt;
      rc.y += rc.vy * dt;
      rc.speed = Math.hypot(rc.vx, rc.vy);

      resolveVehicleWallCollision(rc, this.map, this.viaductPiers);

      // 2.5s Anti-Freeze Watchdog for Rival Gang Cars
      if (rc.speed < 18) {
        rc.stuckWatchdog = (rc.stuckWatchdog ?? 0) + dt;
        if (rc.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
          rc.stuckWatchdog = 0;
          if (rcOffScreen) {
            this.rivalCars.splice(i, 1);
            continue;
          }
          const inwardAng = Math.atan2(this.map.worldSize * 0.5 - rc.y, this.map.worldSize * 0.5 - rc.x);
          rc.angle = inwardAng;
          rc.vx = Math.cos(inwardAng) * 135;
          rc.vy = Math.sin(inwardAng) * 135;
        }
      } else {
        rc.stuckWatchdog = Math.max(0, (rc.stuckWatchdog ?? 0) - dt * 1.5);
      }

      // Rival Car vs Player Car collision (real multi-circle mass-weighted impact!)
      if (this.mode === 'driving') {
        const pBody = {
          x: this.player.x,
          y: this.player.y,
          vx: this.player.vx,
          vy: this.player.vy,
          angle: this.player.angle,
          length: pSpec.length,
          width: pSpec.width,
          mass: getPlayerVehicleMass(this.player.vehicleId),
          speed: this.player.speed,
          angularVel: this.player.angularVel,
        };
        const rcBody = {
          x: rc.x,
          y: rc.y,
          vx: rc.vx,
          vy: rc.vy,
          angle: rc.angle,
          length: rc.length,
          width: rc.width,
          mass: RIVAL_CAR_MASS,
          speed: rc.speed,
        };
        const hitP = resolveVehiclePairCollision(pBody, rcBody);
        if (hitP.hit) {
          rc.aggro = true;
          this.player.x = pBody.x;
          this.player.y = pBody.y;
          this.player.vx = pBody.vx;
          this.player.vy = pBody.vy;
          this.player.speed = Math.hypot(this.player.vx, this.player.vy);
          this.player.angularVel = pBody.angularVel;
          rc.x = rcBody.x;
          rc.y = rcBody.y;
          rc.vx = rcBody.vx;
          rc.vy = rcBody.vy;
          rc.speed = Math.hypot(rc.vx, rc.vy);

          this.resolvePlayerWallBounds(pSpec);
          resolveVehicleWallCollision(rc, this.map, this.viaductPiers);

          if (hitP.intensity > 0.14) {
            rc.hp -= Math.max(hitP.damageB, Math.round(hitP.intensity * 46 * pSpec.ramPower));
            rc.hitFlashTimer = 0.1;
            rc.smashDamage = applyDirectionalSmashDamage(
              rc.smashDamage,
              rc.angle,
              hitP.contactX - rc.x,
              hitP.contactY - rc.y,
              hitP.intensity,
              { length: rc.length, width: rc.width }
            ).damage;
            this.damageCar(
              Math.max(Math.round(hitP.damageA * pSpec.armorFactor), Math.round(hitP.intensity * 14 * pSpec.armorFactor)),
              hitP.intensity
            );
            this.sound.playCarCrashCrunch(Math.max(0.38, hitP.intensity));
            this.spawnParticles(
              hitP.contactX,
              hitP.contactY,
              11,
              '#fde047',
              50,
              205,
              2.2,
              4.8,
              0.16,
              0.44
            );
            this.applyPlayerCarSmashImpact(
              hitP.contactX,
              hitP.contactY,
              hitP.intensity,
              Math.max(hitP.closingSpeed, this.player.speed),
              -hitP.nx,
              -hitP.ny
            );
            if (rc.hp <= 0) {
              rc.disabledTimer = 10;
              this.spawnParticles(rc.x, rc.y, 20, '#f97316', 50, 210, 4, 9, 0.3, 0.75);
              this.showToast('WRECKED RIVAL GANG CAR!', 'cash', 2.0);
            }
          }
        }
      } else {
        const hitF = resolveCircleCircle(
          this.foot.x,
          this.foot.y,
          this.foot.radius,
          rc.x,
          rc.y,
          rc.collisionRadius
        );
        if (hitF.hit) {
          const ridingBike = this.microMobility.isRiding() || this.londonLife.isRidingEbike();
          const devonBikeSpeed = Math.hypot(this.foot.vx, this.foot.vy);
          const relClosing = Math.hypot(this.foot.vx - rc.vx, this.foot.vy - rc.vy);
          this.foot.x += hitF.nx * hitF.overlap;
          this.foot.y += hitF.ny * hitF.overlap;
          if (ridingBike && (relClosing >= 82 || rc.speed >= 65 || devonBikeSpeed >= 115)) {
            rc.smashDamage = applyDirectionalSmashDamage(
              rc.smashDamage,
              rc.angle,
              this.foot.x - rc.x,
              this.foot.y - rc.y,
              Math.min(0.45, relClosing / 300),
              { length: rc.length, width: rc.width }
            ).damage;
            this.throwDevonOffTwoWheeler(
              hitF.nx,
              hitF.ny,
              devonBikeSpeed,
              Math.max(relClosing, rc.speed, devonBikeSpeed),
              true,
              this.foot.x,
              this.foot.y
            );
          } else if (rc.speed > 26) {
            const bumpMph = speedPxToMph(rc.speed);
            if (bumpMph < NON_FATAL_CAR_BUMP_MAX_MPH) {
              if (this.knockDownDevon(hitF.nx * 195, hitF.ny * 195, 2.45)) {
                this.damageDevonOnFoot(10, 'rival');
              }
            } else {
              this.knockDownDevon(hitF.nx * 240, hitF.ny * 240, 2.85);
              this.damageDevonOnFoot(16, 'rival');
            }
          }
        }
      }
    }
  }

  /**
   * Steps Pavement-Wandering Armed Rivals (knives & guns), Met Police Officers (tasers & batons),
   * and 5-Star Black SWAT Operators (tactical red laser sights + 4-round machine gun bursts).
   */
  private updateFootEnemies(dt: number): number {
    const activePos = this.getActivePosition();
    const spec = getVehicleSpec(this.player.vehicleId);
    let pinningOfficers = 0;

    for (let i = this.footEnemies.length - 1; i >= 0; i--) {
      const e = this.footEnemies[i];
      if (e.hitFlashTimer > 0) e.hitFlashTimer -= dt;
      if (e.muzzleFlashTimer && e.muzzleFlashTimer > 0) {
        e.muzzleFlashTimer = Math.max(0, e.muzzleFlashTimer - dt);
      }
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if ((e.guardTimer ?? 0) > 0) e.guardTimer = Math.max(0, (e.guardTimer ?? 0) - dt);
      if ((e.parryCooldown ?? 0) > 0) e.parryCooldown = Math.max(0, (e.parryCooldown ?? 0) - dt);
      if ((e.parryFlashTimer ?? 0) > 0) e.parryFlashTimer = Math.max(0, (e.parryFlashTimer ?? 0) - dt);
      if ((e.backstepTimer ?? 0) > 0) e.backstepTimer = Math.max(0, (e.backstepTimer ?? 0) - dt);
      if ((e.counterLungeTimer ?? 0) > 0) e.counterLungeTimer = Math.max(0, (e.counterLungeTimer ?? 0) - dt);
      if ((e.shotgunReloadTimer ?? 0) > 0) e.shotgunReloadTimer = Math.max(0, (e.shotgunReloadTimer ?? 0) - dt);
      if (e.attackTimer > 0) {
        e.attackTimer = Math.max(0, e.attackTimer - dt);
        if (e.attackTimer === 0) e.attackType = 'none';
      }
      if (e.taserCooldown > 0) e.taserCooldown = Math.max(0, e.taserCooldown - dt);
      if (e.fireCooldown && e.fireCooldown > 0 && e.kind !== 'swat') {
        e.fireCooldown = Math.max(0, e.fireCooldown - dt);
      }
      if ((e.chatTimer ?? 0) > 0) {
        e.chatTimer = Math.max(0, (e.chatTimer ?? 0) - dt);
      }
      if ((e.spotShoutCooldown ?? 0) > 0) {
        e.spotShoutCooldown = Math.max(0, (e.spotShoutCooldown ?? 0) - dt);
      }

      // Fleeing civilian driver pulled out of a hijacked car
      if (e.kind === 'fleeing_driver') {
        e.fleeTimer = (e.fleeTimer ?? 6) - dt;
        const fleeAng = Math.atan2(e.y - activePos.y, e.x - activePos.x);
        e.angle = fleeAng;
        e.vx = Math.cos(fleeAng) * 168;
        e.vy = Math.sin(fleeAng) * 168;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.walkCycle += 168 * dt * 0.11;
        resolveWorldCollisions(e, e.radius, this.map, this.viaductPiers, true);
        if (e.fleeTimer <= 0 || Math.hypot(e.x - activePos.x, e.y - activePos.y) > 780) {
          this.footEnemies.splice(i, 1);
        }
        continue;
      }

      // Recycle streamed ambient rivals far from the camera (keep pursuing B-Block rivals active up to 1,850px!)
      const ambientDespawnDist = e.aggro && (e.pursuitTimer ?? 0) > 0 ? 1850 : 1120;
      if (e.isAmbientRival && Math.hypot(e.x - this.camX, e.y - this.camY) > ambientDespawnDist) {
        this.footEnemies.splice(i, 1);
        continue;
      }

      // KO fade-out before cleanup (rivals respawn after a while; ambient/officers/swat/shopkeepers despawn)
      if (e.koTimer > 0) {
        e.koTimer -= dt;
        e.vx *= Math.exp(-8 * dt);
        e.vy *= Math.exp(-8 * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.koTimer <= 0) {
          if (
            e.kind === 'officer' ||
            e.kind === 'swat' ||
            e.kind === 'shopkeeper' ||
            e.isAmbientRival ||
            Boolean(e.storyTag)
          ) {
            this.footEnemies.splice(i, 1);
          } else {
            if (Math.hypot(activePos.x - e.homeX, activePos.y - e.homeY) > 650) {
              e.x = e.homeX;
              e.y = e.homeY;
              e.hp = e.maxHp;
              e.aggro = false;
              e.droppedCash = false;
              e.knockdownTimer = 0;
            } else {
              e.koTimer = 1.0;
            }
          }
        }
        continue;
      }

      // Full floor knockdown-and-get-up recovery (2.2-3.0s floored -> 0.65s push-up climb -> resume!)
      if (e.knockdownState === 'knocked_down' || e.knockdownState === 'getting_up') {
        stepKnockdownRecovery(e, dt, false);
        e.taserAimTimer = 0;
        e.laserAimTimer = 0;
        e.burstRemaining = 0;
        e.attackWindup = 0;
        if (e.knockdownState === 'knocked_down') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          resolveWorldCollisions(e, e.radius, this.map, this.viaductPiers, true);
        }
        continue;
      }

      // Brief melee stagger hitstun
      if (e.knockdownTimer > 0) {
        e.knockdownTimer = Math.max(0, e.knockdownTimer - dt);
        e.taserAimTimer = 0;
        e.laserAimTimer = 0;
        e.burstRemaining = 0;
        e.vx *= Math.exp(-7 * dt);
        e.vy *= Math.exp(-7 * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        resolveWorldCollisions(e, e.radius, this.map, this.viaductPiers, true);
        continue;
      }

      // Car vs Foot Enemy collision: high-speed (>= 22 mph) KOs; low-speed (< 22 mph) non-fatal floor knockdown!
      if (this.mode === 'driving') {
        const hitCar = resolveCircleCircle(
          this.player.x,
          this.player.y,
          spec.collisionRadius,
          e.x,
          e.y,
          e.radius
        );
        if (hitCar.hit) {
          const ramKoSpeed = e.storyTag ? 82 : 105;
          const hitMph = speedPxToMph(this.player.speed);
          if (this.player.speed > ramKoSpeed && hitMph >= NON_FATAL_CAR_BUMP_MAX_MPH) {
            e.vx = -hitCar.nx * 240;
            e.vy = -hitCar.ny * 240;
            this.knockOutFootEnemy(e);
            this.sound.playImpact(0.42);
            this.spawnParticles(e.x, e.y, 10, '#f8fafc', 40, 160, 2, 4.5, 0.16, 0.35);
            continue;
          } else if (this.player.speed > 26) {
            e.x -= hitCar.nx * hitCar.overlap;
            e.y -= hitCar.ny * hitCar.overlap;
            e.hp -= 18;
            e.hitFlashTimer = 0.14;
            e.aggro = true;
            if (e.kind === 'rival' && !e.storyTag) {
              e.pursuitTimer = RIVAL_PURSUIT_DURATION_SEC;
            }
            if (e.hp <= 0) {
              e.vx = -hitCar.nx * 200;
              e.vy = -hitCar.ny * 200;
              this.knockOutFootEnemy(e);
            } else {
              triggerKnockdown(
                e,
                -hitCar.nx * 195,
                -hitCar.ny * 195,
                2.35 + (e.id % 3) * 0.25,
                false
              );
              this.spawnParticles(e.x, e.y, 9, '#cbd5e1', 35, 125, 2.5, 5, 0.2, 0.48);
            }
            this.sound.playImpact(0.32);
            continue;
          } else {
            e.x -= hitCar.nx * hitCar.overlap;
            e.y -= hitCar.ny * hitCar.overlap;
          }
        }
      }

      const distToPlayer = Math.hypot(activePos.x - e.x, activePos.y - e.y);

      // Despawn far-away foot officers, SWAT, or shopkeepers when out of range (keep 0★ patrol officers & story targets!)
      if (
        !e.storyTag &&
        (e.kind === 'officer' || e.kind === 'swat') &&
        ((this.wantedStars === 0 && !e.isPatrolOfficer) || distToPlayer > 1150)
      ) {
        this.footEnemies.splice(i, 1);
        continue;
      }
      if (!e.storyTag && e.kind === 'shopkeeper' && distToPlayer > 750) {
        this.footEnemies.splice(i, 1);
        continue;
      }

      if ((e.pulloutCooldown ?? 0) > 0) {
        e.pulloutCooldown = Math.max(0, (e.pulloutCooldown ?? 0) - dt);
      }

      // B-Block Rival attempting to steal Devon's parked car after yanking him out!
      if (e.stealingCar) {
        if (this.mode !== 'onfoot' || this.player.wrecked) {
          e.stealingCar = false;
        } else {
          const carDist = Math.hypot(this.player.x - e.x, this.player.y - e.y);
          const angToCar = Math.atan2(this.player.y - e.y, this.player.x - e.x);
          e.angle = angToCar;
          if (carDist > spec.collisionRadius + 16) {
            e.vx = Math.cos(angToCar) * 142;
            e.vy = Math.sin(angToCar) * 142;
          } else {
            e.vx *= Math.exp(-8 * dt);
            e.vy *= Math.exp(-8 * dt);
            e.stealTimer = (e.stealTimer ?? 2.2) - dt;
            if ((e.stealTimer ?? 0) <= 0) {
              // B-Block rival steals Devon's car and speeds away as a fleeing RivalCar!
              const safeNodes = this.map.trafficNodes.filter((n) =>
                isSafeInteriorTrafficNode(n, this.map.worldSize)
              );
              const nearest = safeNodes.reduce(
                (best, n) =>
                  Math.hypot(n.x - this.player.x, n.y - this.player.y) <
                  Math.hypot(best.x - this.player.x, best.y - this.player.y)
                    ? n
                    : best,
                safeNodes[0] ?? this.map.trafficNodes[0]
              );
              const toId = nearest.neighbors[0] ?? nearest.id;
              this.rivalCars.push({
                id: this.nextRivalCarId++,
                x: this.player.x,
                y: this.player.y,
                vx: Math.cos(this.player.angle) * 240,
                vy: Math.sin(this.player.angle) * 240,
                angle: this.player.angle,
                steerAngle: 0,
                speed: 240,
                hp: Math.max(80, this.player.hp),
                maxHp: this.player.maxHp,
                width: spec.width,
                length: spec.length,
                collisionRadius: spec.collisionRadius,
                bodyColor: this.player.customBodyColor ?? spec.bodyColor,
                roofColor: this.player.customRoofColor ?? spec.roofColor,
                accentColor: '#dc2626',
                fromNodeId: nearest.id,
                toNodeId: toId,
                aggro: false,
                fireCooldown: 2.5,
                crewRemaining: 0,
                muzzleFlashTimer: 0,
                hitFlashTimer: 0,
                disabledTimer: 0,
                stuckWatchdog: 0,
              });
              this.player.wrecked = true;
              this.player.hp = 0;
              this.player.x = -5000;
              this.player.y = -5000;
              this.sound.playCarDoor();
              speakLine('Safe for the whip bruv, man is gone!', 'gang', true);
              this.showToast('B-BLOCK STOLE YOUR CAR! HIJACK TRAFFIC OR CALL WHIPZ!', 'heat', 3.4);
              this.footEnemies.splice(i, 1);
              this.emitHudSnapshot();
              continue;
            }
          }
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.walkCycle += Math.hypot(e.vx, e.vy) * dt * 0.11;
          resolveWorldCollisions(e, e.radius, this.map, this.viaductPiers, true);
          continue;
        }
      }

      // Rival turf aggro logic — story mission enemies lock on cleanly when Devon reaches their zone
      const playerDrivingSlow =
        this.mode === 'driving' && this.player.speed < DOOR_PULLOUT_MAX_SPEED_PX;
      // Extended B-Block foot pursuit step (1,650px leash, 20s sustained chase, burst sprint, chase callouts!)
      let rivalPursuitSpeed: number | null = null;
      if (e.kind === 'rival') {
        if (e.storyTag) {
          const distFromHome = Math.hypot(e.x - e.homeX, e.y - e.homeY);
          if (!e.aggro && distToPlayer < 420) {
            e.aggro = true;
          } else if (e.aggro && (distToPlayer > 560 || distFromHome > 460)) {
            e.aggro = false;
          }
        } else {
          const gunfireNearby = this.streetEvents.some(
            (ev) => ev.kind === 'gunfire' && Math.hypot(ev.x - e.x, ev.y - e.y) < 175
          );
          const spotRangeOnFoot = e.hangoutGroupId !== undefined ? 128 : 96;
          const spotRangeCar = e.hangoutGroupId !== undefined ? 165 : 145;
          if (
            !e.aggro &&
            ((this.mode === 'onfoot' && (distToPlayer < spotRangeOnFoot || (gunfireNearby && distToPlayer < 185))) ||
              (playerDrivingSlow && distToPlayer < spotRangeCar))
          ) {
            if (e.hangoutGroupId !== undefined) {
              this.alertEstateHangoutGroup(e.hangoutGroupId);
            } else {
              e.aggro = true;
              e.pursuitTimer = RIVAL_PURSUIT_DURATION_SEC;
              if ((e.spotShoutCooldown ?? 0) <= 0) {
                const line = pickEnemySpotLine('rival_turf', e.id + Math.floor(this.simTime * 3));
                e.chatText = line;
                e.chatTimer = 3.4;
                e.spotShoutCooldown = 8.5;
                speakLine(line, 'gang', false);
              }
            }
          } else if (e.aggro) {
            const pStep = stepRivalFootPursuit(e, distToPlayer, dt);
            rivalPursuitSpeed = pStep.chaseSpeed;
            if ((e.chaseCalloutCooldown ?? 0) > 0) {
              e.chaseCalloutCooldown = Math.max(0, (e.chaseCalloutCooldown ?? 0) - dt);
            }
            if (
              pStep.stillChasing &&
              distToPlayer > 75 &&
              distToPlayer < 460 &&
              (e.chaseCalloutCooldown ?? 0) <= 0
            ) {
              const seed = e.id + Math.floor(this.simTime);
              const shout =
                seed % 3 === 0
                  ? pickRivalChaseCallout(seed)
                  : pickEnemySpotLine('rival_chase', seed);
              e.chatText = shout;
              e.chatTimer = 2.8;
              e.chaseCalloutCooldown = 6.2;
              speakLine(shout, 'gang', false);
            }
          }
        }
      }

      const taxiStealthActive =
        this.mode === 'driving' &&
        Boolean(spec.taxiStealth) &&
        this.wantedStars === 1 &&
        !this.taxiProvoked;

      const canPulloutFromCar =
        playerDrivingSlow &&
        (e.pulloutCooldown ?? 0) <= 0 &&
        (e.kind === 'officer' || e.kind === 'swat'
          ? (Boolean(e.storyTag) || this.wantedStars > 0) && !taxiStealthActive
          : e.kind === 'rival' && e.aggro);

      const isPoliceUnit = e.kind === 'officer' || e.kind === 'swat';
      const policeUnitLos = isPoliceUnit
        ? canSeePlayer(
            {
              x: e.x,
              y: e.y,
              angle: e.angle,
              maxRange: e.kind === 'swat' ? 460 : 440,
              visionHalfCone: e.searchingLkp ? 1.25 : undefined,
              closeAwarenessDist: 115,
            },
            { x: activePos.x, y: activePos.y, underArch: activePos.underArch },
            this.map,
            this.viaductPiers
          )
        : true;

      const canSeePlayerNow = e.storyTag
        ? isPoliceUnit
          ? policeUnitLos && (this.mode === 'onfoot' || canPulloutFromCar)
          : e.aggro && (this.mode === 'onfoot' || canPulloutFromCar)
        : isPoliceUnit
        ? this.wantedStars > 0 && !taxiStealthActive && policeUnitLos
        : !(activePos.underArch && distToPlayer > 195) &&
          e.aggro &&
          (this.mode === 'onfoot' || canPulloutFromCar);

      if (isPoliceUnit && canSeePlayerNow) {
        e.searchingLkp = false;
        e.searchLkpX = activePos.x;
        e.searchLkpY = activePos.y;
      }

      // Met Police & SWAT shout authentic UK callouts when spotting Wanted Devon!
      if (
        canSeePlayerNow &&
        isPoliceUnit &&
        distToPlayer < 265 &&
        (e.spotShoutCooldown ?? 0) <= 0
      ) {
        const line = pickEnemySpotLine('police_pursuit', e.id + Math.floor(this.simTime * 2));
        e.chatText = line;
        e.chatTimer = 3.1;
        e.spotShoutCooldown = 9.5;
        speakLine(line, 'police', false);
      }

      if (!canSeePlayerNow) {
        e.taserAimTimer = 0;
        e.laserAimTimer = 0;
        e.burstRemaining = 0;
        e.attackWindup = 0;

        // Police / SWAT foot units who lost visual sweep road junctions around Last Known Position (LKP)!
        if (isPoliceUnit && this.wantedStars > 0 && !taxiStealthActive && this.hasLastKnownPos) {
          e.searchingLkp = true;
          const lkpX = this.lastKnownPlayerX;
          const lkpY = this.lastKnownPlayerY;
          e.searchLkpX = lkpX;
          e.searchLkpY = lkpY;
          e.searchSweepTimer = (e.searchSweepTimer ?? 0) + dt;
          const stepIdx = Math.floor(e.searchSweepTimer / 4.2) + e.id;
          const junctionWp = computeAlleySearchWaypoint(lkpX, lkpY, e.id, stepIdx, this.map);
          const distWp = Math.hypot(junctionWp.x - e.x, junctionWp.y - e.y);
          if (distWp > 42) {
            const angWp = this.steerAroundCorners(e.x, e.y, Math.atan2(junctionWp.y - e.y, junctionWp.x - e.x));
            e.angle = angWp;
            e.vx = Math.cos(angWp) * 114;
            e.vy = Math.sin(angWp) * 114;
          } else {
            const sweepOff = Math.sin(e.searchSweepTimer * 2.1 + e.id) * 1.25;
            const angSweep = e.angle + sweepOff * dt * 2.5;
            e.angle = angSweep;
            e.vx = Math.cos(angSweep) * 42;
            e.vy = Math.sin(angSweep) * 42;
          }
        } else if (e.storyTag) {
          // Story Mission Targets: stay strictly anchored at their objective spot — NEVER wander off down random streets!
          const dHome = Math.hypot(e.homeX - e.x, e.homeY - e.y);
          if (dHome > 24) {
            const angHome = Math.atan2(e.homeY - e.y, e.homeX - e.x);
            e.angle = angHome;
            e.vx = Math.cos(angHome) * 84;
            e.vy = Math.sin(angHome) * 84;
          } else {
            e.vx *= Math.exp(-10 * dt);
            e.vy *= Math.exp(-10 * dt);
            e.angle = Math.atan2(activePos.y - e.y, activePos.x - e.x);
          }
        } else if (
          e.hangoutGroupId !== undefined &&
          e.hangoutAnchorX !== undefined &&
          e.hangoutAnchorY !== undefined
        ) {
          // Rare Estate Hangout Crew: chill together around their parked cars & chat instead of wandering away!
          const dAnchor = Math.hypot(e.hangoutAnchorX - e.x, e.hangoutAnchorY - e.y);
          if (dAnchor > 10) {
            const angBack = Math.atan2(e.hangoutAnchorY - e.y, e.hangoutAnchorX - e.x);
            e.angle = angBack;
            e.vx = Math.cos(angBack) * 52;
            e.vy = Math.sin(angBack) * 52;
          } else {
            e.vx *= Math.exp(-8 * dt);
            e.vy *= Math.exp(-8 * dt);
            // Face group center & cycle authentic estate chill banter bubbles
            const grp = this.microMobility.activeHangout;
            if (grp && grp.id === e.hangoutGroupId) {
              e.angle = Math.atan2(grp.centerY - e.y, grp.centerX - e.x);
            }
            if ((e.chatTimer ?? 0) <= 0 && (e.spotShoutCooldown ?? 0) <= 0 && distToPlayer < 460) {
              e.chatText = pickEnemySpotLine('hangout_chill', e.id + Math.floor(this.simTime * 0.5));
              e.chatTimer = 3.4;
              e.spotShoutCooldown = 7 + (e.id % 5) * 1.8;
            }
          }
        } else {
          // Organic pavement wandering (instead of standing frozen on homeX/homeY!)
          e.wanderTimer = (e.wanderTimer ?? 2.0) - dt;
          if (e.wanderTimer <= 0) {
            e.wanderTimer = 2.0 + Math.random() * 2.8;
            e.wanderAngle = (e.wanderAngle ?? e.angle) + (Math.random() - 0.5) * 1.4;
          }
          const wAng = e.wanderAngle ?? e.angle;
          e.angle = wAng;
          const patrolSpeed = 58;
          e.vx = Math.cos(wAng) * patrolSpeed;
          e.vy = Math.sin(wAng) * patrolSpeed;
        }
      } else if (canPulloutFromCar && distToPlayer < 195) {
        // March straight to Devon's driver door and yank him out!
        const doorSideAng = this.player.angle - Math.PI / 2;
        const doorX = this.player.x + Math.cos(doorSideAng) * (spec.width * 0.5 + 10);
        const doorY = this.player.y + Math.sin(doorSideAng) * (spec.width * 0.5 + 10);
        const dDoor = Math.hypot(doorX - e.x, doorY - e.y);
        const angToDoor = Math.atan2(doorY - e.y, doorX - e.x);
        e.angle = angToDoor;
        e.vx = Math.cos(angToDoor) * 148;
        e.vy = Math.sin(angToDoor) * 148;
        if (dDoor <= 28 || distToPlayer <= spec.collisionRadius + 24) {
          this.triggerCarDoorPullout(
            e.kind === 'rival' ? 'rival' : 'police',
            e.x,
            e.y,
            e
          );
        }
      } else {
        const angToPlayer = Math.atan2(activePos.y - e.y, activePos.x - e.x);
        e.angle = angToPlayer;

        // === 5-STAR BLACK SWAT OPERATOR: RED TACTICAL LASER + 4-ROUND MACHINE GUN BURST ===
        if (e.kind === 'swat') {
          const trackLerp = 1 - Math.exp(-8.5 * dt);
          e.laserTargetX = (e.laserTargetX ?? activePos.x) + (activePos.x - (e.laserTargetX ?? activePos.x)) * trackLerp;
          e.laserTargetY = (e.laserTargetY ?? activePos.y) + (activePos.y - (e.laserTargetY ?? activePos.y)) * trackLerp;

          const burstStep = stepSwatLaserBurst(e, distToPlayer, dt);
          if (burstStep.laserLocked) {
            e.angle = Math.atan2((e.laserTargetY ?? activePos.y) - e.y, (e.laserTargetX ?? activePos.x) - e.x);
          }

          if (burstStep.fireRound) {
            e.muzzleFlashTimer = 0.08;
            const aimAng =
              Math.atan2((e.laserTargetY ?? activePos.y) - e.y, (e.laserTargetX ?? activePos.x) - e.x) +
              (Math.random() - 0.5) * 0.065;
            const muzzleX = e.x + Math.cos(aimAng) * 19;
            const muzzleY = e.y + Math.sin(aimAng) * 19;
            this.fireEnemyBullet(muzzleX, muzzleY, aimAng, 430, 8, 9, '#ef4444', 'police');
            this.sound.playMachineGunShot();
          }

          if (distToPlayer <= 50 && this.mode === 'onfoot') {
            pinningOfficers++;
          }

          // Tactical spacing: advance when far, strafe smoothly when in firing range
          const strafe = e.strafeDir ?? 1;
          if (distToPlayer > 275) {
            e.vx = Math.cos(angToPlayer) * 145;
            e.vy = Math.sin(angToPlayer) * 145;
          } else if (distToPlayer < 120) {
            const perpAng = angToPlayer + strafe * (Math.PI / 2);
            e.vx = -Math.cos(angToPlayer) * 65 + Math.cos(perpAng) * 75;
            e.vy = -Math.sin(angToPlayer) * 65 + Math.sin(perpAng) * 75;
          } else {
            const perpAng = angToPlayer + strafe * (Math.PI / 2);
            const moveSpd = (e.burstRemaining ?? 0) > 0 ? 32 : 78;
            e.vx = Math.cos(perpAng) * moveSpd;
            e.vy = Math.sin(perpAng) * moveSpd;
          }
        } else if (e.kind === 'officer') {
          // === MET POLICE FOOT OFFICER: TASER AIMING (0.8s LASER) + BATON + ARREST ===
          if (e.taserAimTimer > 0) {
            e.vx *= Math.exp(-10 * dt);
            e.vy *= Math.exp(-10 * dt);
            e.taserAimTimer += dt;
            const trackLerp = 1 - Math.exp(-6.2 * dt);
            e.taserTargetX += (activePos.x - e.taserTargetX) * trackLerp;
            e.taserTargetY += (activePos.y - e.taserTargetY) * trackLerp;
            e.angle = Math.atan2(e.taserTargetY - e.y, e.taserTargetX - e.x);

            if (e.taserAimTimer >= TASER_AIM_TIME) {
              e.taserAimTimer = 0;
              e.taserCooldown = 4.6;
              const fireAng = Math.atan2(e.taserTargetY - e.y, e.taserTargetX - e.x);
              const dartSpeed = 610;
              this.taserDarts.push({
                id: this.nextDartId++,
                x: e.x + Math.cos(fireAng) * 14,
                y: e.y + Math.sin(fireAng) * 14,
                startX: e.x,
                startY: e.y,
                vx: Math.cos(fireAng) * dartSpeed,
                vy: Math.sin(fireAng) * dartSpeed,
                life: 0.55,
                active: true,
              });
              this.sound.playTaserZap();
            }
          } else if (
            this.mode === 'onfoot' &&
            this.foot.stunTimer <= 0 &&
            e.taserCooldown <= 0 &&
            distToPlayer >= 90 &&
            distToPlayer <= 255
          ) {
            e.taserAimTimer = 0.01;
            e.taserTargetX = activePos.x;
            e.taserTargetY = activePos.y;
            this.sound.playTaserCharge();
          } else if (distToPlayer <= 46 && this.mode === 'onfoot') {
            e.vx *= Math.exp(-8 * dt);
            e.vy *= Math.exp(-8 * dt);
            pinningOfficers++;
            if (this.foot.stunTimer <= 0 && e.attackCooldown <= 0) {
              e.attackType = 'punch';
              e.attackTimer = 0.24;
              e.attackCooldown = 1.25;
              const blk = evaluatePlayerBlockOrParry(
                Boolean(this.foot.blocking),
                this.simTime - (this.foot.blockStartTime ?? -99),
                7
              );
              if (blk.parried) {
                this.hitstopTimer = Math.max(this.hitstopTimer, blk.hitstopSec);
                this.foot.perfectParryFlashTimer = 0.28;
                e.clashVulnerableTimer = blk.attackerStunSec;
                e.staggerTimer = blk.attackerStunSec;
                e.knockdownTimer = Math.max(e.knockdownTimer, blk.attackerStunSec);
                e.vx = -Math.cos(angToPlayer) * 145;
                e.vy = -Math.sin(angToPlayer) * 145;
                this.sound.playBladeClash();
                this.spawnParticles((this.foot.x + e.x) * 0.5, (this.foot.y + e.y) * 0.5, 14, '#fef08a', 85, 230, 2, 4.2, 0.1, 0.26);
                this.showToast('PERFECT PARRY — COUNTER NOW!', 'spray', 1.4);
              } else {
                this.damageDevonOnFoot(blk.finalDamage, 'police');
                if (blk.blocked) {
                  this.sound.playBladeClang();
                  this.spawnParticles((this.foot.x + e.x) * 0.5, (this.foot.y + e.y) * 0.5, 7, '#e2e8f0', 55, 165, 1.6, 3.2, 0.08, 0.2);
                } else {
                  this.sound.playPunch(true);
                }
              }
            }
          } else {
            const chaseSpeed = this.foot.stunTimer > 0 ? 158 : 132;
            e.vx = Math.cos(angToPlayer) * chaseSpeed;
            e.vy = Math.sin(angToPlayer) * chaseSpeed;
            if (distToPlayer < 64) pinningOfficers++;
          }
        } else if (e.isShotgunner || e.weapon === 'shotgun') {
          // === HEAVY B-BLOCK SHOTGUN ENFORCER: 5-PELLET CONE BLAST + 1.4s PUMP-RELOAD WINDOW ===
          if (e.aggro && distToPlayer < 380 && !e.weaponDrawn && (e.weaponDrawTimer ?? 0) <= 0) {
            triggerWeaponDraw(e, true);
          }
          stepWeaponDrawState(e, dt, true, e.aggro && distToPlayer < 420);
          if ((e.poiseRegenDelay ?? 0) > 0) {
            e.poiseRegenDelay = Math.max(0, (e.poiseRegenDelay ?? 0) - dt);
          } else if (e.maxPoise && (e.poise ?? e.maxPoise) < e.maxPoise) {
            e.poise = Math.min(e.maxPoise, (e.poise ?? e.maxPoise) + ENEMY_POISE_REGEN_PER_SEC * dt);
          }
          const strafe = e.strafeDir ?? (e.id % 2 === 0 ? 1 : -1);
          const perpAng = angToPlayer + strafe * (Math.PI / 2);
          if ((e.shotgunReloadTimer ?? 0) > 0) {
            // Vulnerable 1.4s pump-reload window where Devon can rush in or duck behind cover!
            e.vx = -Math.cos(angToPlayer) * 42 + Math.cos(perpAng) * 55;
            e.vy = -Math.sin(angToPlayer) * 42 + Math.sin(perpAng) * 55;
          } else if (distToPlayer > 225) {
            const steerAng = this.steerAroundCorners(e.x, e.y, angToPlayer);
            const spd = rivalPursuitSpeed ?? 158;
            e.angle = steerAng;
            e.vx = Math.cos(steerAng) * spd;
            e.vy = Math.sin(steerAng) * spd;
          } else if (distToPlayer < 88) {
            e.vx = -Math.cos(angToPlayer) * 85 + Math.cos(perpAng) * 65;
            e.vy = -Math.sin(angToPlayer) * 85 + Math.sin(perpAng) * 65;
          } else {
            e.vx = Math.cos(perpAng) * 78;
            e.vy = Math.sin(perpAng) * 78;
          }

          if (
            distToPlayer <= 275 &&
            (e.shotgunReloadTimer ?? 0) <= 0 &&
            (e.fireCooldown ?? 0) <= 0
          ) {
            e.shotgunReloadTimer = ENEMY_SHOTGUN_RELOAD_SEC;
            e.fireCooldown = ENEMY_SHOTGUN_RELOAD_SEC + 0.25;
            e.muzzleFlashTimer = 0.18;
            e.chatText = 'Pump reload!';
            e.chatTimer = 1.2;
            const muzzleX = e.x + Math.cos(angToPlayer) * 18;
            const muzzleY = e.y + Math.sin(angToPlayer) * 18;
            const spread = 0.36;
            for (let p = 0; p < ENEMY_SHOTGUN_PELLETS; p++) {
              const frac = p / (ENEMY_SHOTGUN_PELLETS - 1) - 0.5;
              const pelletAng = angToPlayer + frac * spread + (Math.random() - 0.5) * 0.05;
              this.fireEnemyBullet(
                muzzleX,
                muzzleY,
                pelletAng,
                275,
                9,
                7,
                '#f59e0b',
                'rival',
                true
              );
            }
            this.emitStreetEvent(e.x, e.y, 'gunfire', 460, 3.5);
            this.sound.playShotgunBlast();
            window.setTimeout(() => this.sound.playShotgunPump(), 260);
          }
        } else if (e.isGunman) {
          // === ARMED RIVAL GUNMAN: PERSISTENT FOOT PURSUIT + CORNER-CUTTING + LIVE HANDGUN BURSTS ===
          if (e.aggro && distToPlayer < 400 && !e.weaponDrawn && (e.weaponDrawTimer ?? 0) <= 0) {
            triggerWeaponDraw(e, true);
          }
          stepWeaponDrawState(e, dt, true, e.aggro && distToPlayer < 440);
          if ((e.poiseRegenDelay ?? 0) > 0) {
            e.poiseRegenDelay = Math.max(0, (e.poiseRegenDelay ?? 0) - dt);
          } else if (e.maxPoise && (e.poise ?? e.maxPoise) < e.maxPoise) {
            e.poise = Math.min(e.maxPoise, (e.poise ?? e.maxPoise) + ENEMY_POISE_REGEN_PER_SEC * dt);
          }
          const strafe = e.strafeDir ?? 1;
          const perpAng = angToPlayer + strafe * (Math.PI / 2);
          if (distToPlayer > 250) {
            const steerAng = this.steerAroundCorners(e.x, e.y, angToPlayer);
            const spd = rivalPursuitSpeed ?? 168;
            e.angle = steerAng;
            e.vx = Math.cos(steerAng) * spd;
            e.vy = Math.sin(steerAng) * spd;
          } else if (distToPlayer < 105) {
            e.vx = -Math.cos(angToPlayer) * 95 + Math.cos(perpAng) * 70;
            e.vy = -Math.sin(angToPlayer) * 95 + Math.sin(perpAng) * 70;
          } else {
            e.vx = Math.cos(perpAng) * 92;
            e.vy = Math.sin(perpAng) * 92;
          }

          if (distToPlayer <= 345 && (e.fireCooldown ?? 0) <= 0) {
            const isFollowUpShot = (e.comboStrikesLeft ?? 0) > 0;
            if (isFollowUpShot) {
              e.comboStrikesLeft = Math.max(0, (e.comboStrikesLeft ?? 0) - 1);
              e.fireCooldown = e.comboStrikesLeft > 0 ? 0.24 : 1.15 + Math.random() * 0.55;
            } else {
              e.comboStrikesLeft = Math.random() < 0.45 ? 1 : 0;
              e.fireCooldown = e.comboStrikesLeft > 0 ? 0.24 : 1.15 + Math.random() * 0.55;
            }
            e.muzzleFlashTimer = 0.12;
            const aimAng = angToPlayer + (Math.random() - 0.5) * 0.14;
            const muzzleX = e.x + Math.cos(aimAng) * 16;
            const muzzleY = e.y + Math.sin(aimAng) * 16;
            this.fireEnemyBullet(muzzleX, muzzleY, aimAng, 355, 9, 9, '#fde047', 'rival', false);
            this.emitStreetEvent(e.x, e.y, 'gunfire', 460, 3.5);
            this.sound.playEnemyPistolShot();
          }
        } else {
          // === TOUGH B-BLOCK ENFORCERS & BRAWLERS: HIGH DEFENCE, POISE, & 2-3 HIT STRIKE COMBOS ===
          const hasBlade = e.weapon !== 'fists';
          const isHeavyBlade = e.weapon === 'tactical' || e.maxHp >= 200;
          const strikeRange = hasBlade ? 60 : 48;
          if ((e.clashVulnerableTimer ?? 0) > 0) {
            e.clashVulnerableTimer = Math.max(0, (e.clashVulnerableTimer ?? 0) - dt);
          }
          if ((e.staggerTimer ?? 0) > 0) {
            e.staggerTimer = Math.max(0, (e.staggerTimer ?? 0) - dt);
          }
          if ((e.poiseRegenDelay ?? 0) > 0) {
            e.poiseRegenDelay = Math.max(0, (e.poiseRegenDelay ?? 0) - dt);
          } else if (e.maxPoise && (e.poise ?? e.maxPoise) < e.maxPoise) {
            e.poise = Math.min(e.maxPoise, (e.poise ?? e.maxPoise) + ENEMY_POISE_REGEN_PER_SEC * dt);
          }
          if (hasBlade) {
            if (e.aggro && distToPlayer < 260 && !e.weaponDrawn && (e.weaponDrawTimer ?? 0) <= 0) {
              triggerWeaponDraw(e, true);
            }
            stepWeaponDrawState(e, dt, true, e.aggro && distToPlayer < 320);
          }
          if (e.strafeDir === undefined) {
            e.strafeDir = e.id % 2 === 0 ? 1 : -1;
          }

          // Active defensive guard stance when closing distance (works for both blade rivals & tough brawlers!)
          if (
            this.mode === 'onfoot' &&
            distToPlayer < 115 &&
            e.attackWindup <= 0 &&
            e.attackTimer <= 0 &&
            (e.guardTimer ?? 0) <= 0 &&
            (e.clashVulnerableTimer ?? 0) <= 0 &&
            (e.parryCooldown ?? 0) <= 0 &&
            (e.comboStrikesLeft ?? 0) <= 0 &&
            Math.random() < dt * (hasBlade ? 4.2 : 2.8)
          ) {
            e.guardTimer = BLADE_CLASH_GUARD_SEC;
          }

          // Opportunistic backstep dodge out of Devon's windup, then aggressive counter-lunge combo!
          if (
            this.mode === 'onfoot' &&
            this.foot.attackPhase === 'windup' &&
            distToPlayer < 82 &&
            e.attackWindup <= 0 &&
            (e.clashVulnerableTimer ?? 0) <= 0 &&
            (e.backstepTimer ?? 0) <= 0 &&
            (e.parryCooldown ?? 0) <= 0 &&
            Math.random() < (hasBlade ? 0.38 : 0.24)
          ) {
            e.backstepTimer = 0.22;
            e.counterLungeTimer = 0.42;
            e.parryCooldown = 0.95;
            e.vx = -Math.cos(angToPlayer) * 215;
            e.vy = -Math.sin(angToPlayer) * 215;
          }

          if ((e.backstepTimer ?? 0) > 0 || (e.clashVulnerableTimer ?? 0) > 0) {
            e.vx *= Math.exp(-5 * dt);
            e.vy *= Math.exp(-5 * dt);
          } else if (e.attackWindup > 0) {
            // Committed telegraph pause so Devon can read swings, space/dodge, and clash cleanly!
            e.vx *= Math.exp(-11 * dt);
            e.vy *= Math.exp(-11 * dt);
            e.attackWindup -= dt;
            if (e.attackWindup <= 0) {
              const remainingAfter = Math.max(0, (e.comboStrikesLeft ?? 1) - 1);
              e.comboStrikesLeft = remainingAfter;
              const isFinisherStrike = remainingAfter === 0;
              const useKick = !hasBlade && (isFinisherStrike || Math.random() < 0.32);
              e.attackType = useKick ? 'kick' : 'punch';
              e.attackTimer = 0.2;
              // Fast chain follow-up (0.14s) inside 2-3 hit combos, brief 0.68-0.82s breather after combo ends
              e.attackCooldown =
                remainingAfter > 0
                  ? 0.14
                  : hasBlade
                  ? isHeavyBlade
                    ? 0.66
                    : 0.74
                  : 0.78;
              // Committed forward lunge on every strike in the combo!
              const lungeMult = (e.counterLungeTimer ?? 0) > 0 ? 1.45 : remainingAfter > 0 ? 1.18 : 1.05;
              e.counterLungeTimer = 0;
              e.vx += Math.cos(angToPlayer) * (hasBlade ? 115 : 84) * lungeMult;
              e.vy += Math.sin(angToPlayer) * (hasBlade ? 115 : 84) * lungeMult;
              if (hasBlade) {
                this.emitStreetEvent(e.x, e.y, 'knife_fight', 280, 3.0);
              }
              if (distToPlayer <= (hasBlade ? 64 : useKick ? 52 : 46)) {
                const dmg = hasBlade
                  ? e.weapon === 'tactical'
                    ? 18
                    : e.weapon === 'serrated'
                    ? 15
                    : 12
                  : useKick
                  ? 12
                  : 9;
                const blk = evaluatePlayerBlockOrParry(
                  Boolean(this.foot.blocking),
                  this.simTime - (this.foot.blockStartTime ?? -99),
                  dmg
                );
                const midHitX = (this.foot.x + e.x) * 0.5;
                const midHitY = (this.foot.y + e.y) * 0.5;
                if (blk.parried) {
                  // Perfect Parry (0.18s window): bright steel sparks, loud clang, 35ms hit-stop, 0.6s guard-break stun!
                  this.hitstopTimer = Math.max(this.hitstopTimer, blk.hitstopSec);
                  this.foot.perfectParryFlashTimer = 0.28;
                  e.clashVulnerableTimer = blk.attackerStunSec;
                  e.staggerTimer = blk.attackerStunSec;
                  e.knockdownTimer = Math.max(e.knockdownTimer, blk.attackerStunSec);
                  e.guardTimer = 0;
                  e.attackWindup = 0;
                  e.comboStrikesLeft = 0;
                  e.vx = -Math.cos(angToPlayer) * 155;
                  e.vy = -Math.sin(angToPlayer) * 155;
                  e.chatText = 'PARRIED!';
                  e.chatTimer = 0.9;
                  this.sound.playBladeClash();
                  this.spawnParticles(midHitX, midHitY, 16, '#ffffff', 95, 250, 2.0, 4.4, 0.1, 0.26);
                  this.spawnParticles(midHitX, midHitY, 12, '#fde047', 85, 220, 1.8, 3.8, 0.08, 0.24);
                  this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
                  this.showToast('PERFECT PARRY — COUNTER NOW!', 'spray', 1.4);
                } else if (blk.blocked) {
                  // Held Block: 75% damage reduction & zero stagger/knockdown!
                  this.damageDevonOnFoot(blk.finalDamage, 'rival');
                  this.foot.vx += Math.cos(angToPlayer) * 42;
                  this.foot.vy += Math.sin(angToPlayer) * 42;
                  this.spawnParticles(midHitX, midHitY, 8, '#e2e8f0', 60, 180, 1.6, 3.4, 0.08, 0.2);
                  this.sound.playBladeClang();
                } else {
                  this.damageDevonOnFoot(dmg, 'rival');
                  if (useKick) {
                    this.knockDownDevon(Math.cos(angToPlayer) * 185, Math.sin(angToPlayer) * 185, 2.25);
                  } else {
                    this.foot.vx += Math.cos(angToPlayer) * (hasBlade ? 112 : 74);
                    this.foot.vy += Math.sin(angToPlayer) * (hasBlade ? 112 : 74);
                  }
                  if (hasBlade) {
                    this.spawnParticles(this.foot.x, this.foot.y, 7, '#dc2626', 45, 150, 1.8, 3.8, 0.12, 0.26);
                    this.sound.playBladeSlice(true, e.weapon === 'tactical');
                  } else if (useKick) {
                    this.sound.playKick(true);
                  } else {
                    this.sound.playPunch(true);
                  }
                }
              } else if (hasBlade) {
                this.sound.playBladeSlice(false, false);
              }

              // After finishing a combo flurry, snap straight into defensive guard!
              if (remainingAfter === 0 && (e.clashVulnerableTimer ?? 0) <= 0) {
                e.guardTimer = BLADE_CLASH_GUARD_SEC;
              }
            }
          } else if (
            distToPlayer > 82 &&
            distToPlayer <= 145 &&
            e.attackCooldown <= 0 &&
            (e.counterLungeTimer ?? 0) <= 0 &&
            (e.clashVulnerableTimer ?? 0) <= 0 &&
            Math.random() < dt * (e.isStoryBoss || hasBlade ? 2.4 : 1.4)
          ) {
            // Smarter Enemy AI: B-Block fighters, mission guards & bosses launch forward pounce lunges to close space!
            e.counterLungeTimer = 0.45;
            e.vx += Math.cos(angToPlayer) * (hasBlade ? 215 : 185);
            e.vy += Math.sin(angToPlayer) * (hasBlade ? 215 : 185);
            e.comboStrikesLeft = rollEnemyComboStrikes(hasBlade, isHeavyBlade);
            e.attackWindup = 0.24;
            e.attackWindupMax = 0.24;
            e.guardTimer = 0;
            if ((e.spotShoutCooldown ?? 0) <= 0 && !e.isStoryBoss) {
              const combatLine = pickEnemySpotLine('rival_combat', e.id + Math.floor(this.simTime * 4));
              e.chatText = combatLine;
              e.chatTimer = 2.4;
              e.spotShoutCooldown = 6.8;
              speakLine(combatLine, 'gang', false);
            }
          } else if (
            distToPlayer <= strikeRange + ((e.counterLungeTimer ?? 0) > 0 ? 24 : (e.comboStrikesLeft ?? 0) > 0 ? 18 : 0) &&
            (e.attackCooldown <= 0 ||
              ((e.counterLungeTimer ?? 0) > 0 && this.foot.attackPhase === 'recovery'))
          ) {
            const isCounter = (e.counterLungeTimer ?? 0) > 0 && this.foot.attackPhase === 'recovery';
            const isChainedFollowUp = (e.comboStrikesLeft ?? 0) > 0;
            if (!isChainedFollowUp) {
              e.comboStrikesLeft = rollEnemyComboStrikes(hasBlade, isHeavyBlade);
            }
            const windupDur = isChainedFollowUp
              ? 0.19
              : isCounter
              ? 0.22
              : hasBlade
              ? 0.32
              : 0.28;
            e.attackWindup = windupDur;
            e.attackWindupMax = windupDur;
            e.guardTimer = 0;
          } else {
            // Persistent burst-sprint chase + active pair flanking around Devon!
            const guardSlow = (e.guardTimer ?? 0) > 0 ? 0.72 : 1.0;
            const baseChaseSpeed =
              rivalPursuitSpeed !== null && distToPlayer > 78
                ? rivalPursuitSpeed
                : hasBlade
                ? 154
                : 144;
            const rivalSpeed = baseChaseSpeed * guardSlow;
            const steerAng =
              distToPlayer > 72 ? this.steerAroundCorners(e.x, e.y, angToPlayer) : angToPlayer;
            e.angle = steerAng;
            const flankWeight = distToPlayer < 145 ? 0.44 : 0.14;
            const perpAng = steerAng + (e.strafeDir ?? 1) * (Math.PI / 2);
            e.vx = Math.cos(steerAng) * rivalSpeed + Math.cos(perpAng) * rivalSpeed * flankWeight;
            e.vy = Math.sin(steerAng) * rivalSpeed + Math.sin(perpAng) * rivalSpeed * flankWeight;
          }
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.walkCycle += Math.hypot(e.vx, e.vy) * dt * 0.11;
      const wallCol = resolveWorldCollisions(e, e.radius, this.map, this.viaductPiers, true);
      if ((wallCol.hitWall || wallCol.hitBollard) && !canSeePlayerNow) {
        e.wanderAngle = (e.wanderAngle ?? e.angle) + Math.PI * 0.65;
        e.wanderTimer = 1.6;
      }

      // Enemy vs Enemy separation
      for (let j = i - 1; j >= 0; j--) {
        const other = this.footEnemies[j];
        if (other.koTimer > 0) continue;
        const sep = resolveCircleCircle(e.x, e.y, e.radius, other.x, other.y, other.radius);
        if (sep.hit) {
          e.x += sep.nx * sep.overlap * 0.5;
          e.y += sep.ny * sep.overlap * 0.5;
          other.x -= sep.nx * sep.overlap * 0.5;
          other.y -= sep.ny * sep.overlap * 0.5;
        }
      }

      // Separation against Devon on foot
      if (this.mode === 'onfoot') {
        const sepP = resolveCircleCircle(
          this.foot.x,
          this.foot.y,
          this.foot.radius,
          e.x,
          e.y,
          e.radius
        );
        if (sepP.hit) {
          this.foot.x += sepP.nx * sepP.overlap * 0.45;
          this.foot.y += sepP.ny * sepP.overlap * 0.45;
          e.x -= sepP.nx * sepP.overlap * 0.55;
          e.y -= sepP.ny * sepP.overlap * 0.55;
        }
      }
    }

    return pinningOfficers;
  }

  private updateTaserDarts(dt: number): void {
    for (let i = this.taserDarts.length - 1; i >= 0; i--) {
      const d = this.taserDarts[i];
      if (!d.active) {
        this.taserDarts.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;

      // Check obstacle hit
      const hitWall = resolveWorldCollisions(d, 4, this.map, this.viaductPiers, true);
      if (hitWall.hitWall || d.life <= 0) {
        this.spawnParticles(d.x, d.y, 6, '#facc15', 30, 110, 2, 4, 0.12, 0.25);
        this.taserDarts.splice(i, 1);
        continue;
      }

      // Check hit against Devon on foot
      if (this.mode === 'onfoot') {
        const dist = Math.hypot(this.foot.x - d.x, this.foot.y - d.y);
        if (dist < this.foot.radius + 9) {
          d.active = false;
          this.taserDarts.splice(i, 1);
          this.foot.stunTimer = TASER_STUN_DURATION;
          this.foot.vx = 0;
          this.foot.vy = 0;
          this.damageDevonOnFoot(8, 'police');
          this.sound.playTaserZap();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
          this.spawnParticles(this.foot.x, this.foot.y, 18, '#38bdf8', 50, 180, 2.5, 5.5, 0.22, 0.52);
          this.spawnParticles(this.foot.x, this.foot.y, 10, '#facc15', 40, 140, 2, 4, 0.18, 0.42);
          this.showToast('TASERED! RAPID-TAP PUNCH / KICK TO BREAK FREE!', 'heat', 2.4);
          this.emitHudSnapshot();
        }
      }
    }
  }

  private updateHelicopter(dt: number): void {
    const activePos = this.getActivePosition();
    const shouldBeActive = this.wantedStars >= 4;
    if (shouldBeActive && !this.helicopter.active) {
      this.helicopter.active = true;
      this.helicopter.x = activePos.x - 420;
      this.helicopter.y = activePos.y - 360;
      this.helicopter.spotX = activePos.x;
      this.helicopter.spotY = activePos.y;
    } else if (!shouldBeActive) {
      this.helicopter.active = false;
      return;
    }

    this.helicopter.rotorAngle += dt * 22;

    const heliCanSee = canSeePlayer(
      { x: this.helicopter.x, y: this.helicopter.y, maxRange: 640, isHelicopter: true },
      { x: activePos.x, y: activePos.y, underArch: activePos.underArch },
      this.map,
      this.viaductPiers
    );

    const anchorX =
      heliCanSee || this.policeHasVisual
        ? activePos.x
        : this.hasLastKnownPos
        ? this.lastKnownPlayerX
        : this.helicopter.spotX;
    const anchorY =
      heliCanSee || this.policeHasVisual
        ? activePos.y
        : this.hasLastKnownPos
        ? this.lastKnownPlayerY
        : this.helicopter.spotY;

    const orbitX = anchorX + Math.cos(this.simTime * 0.7) * 165;
    const orbitY = anchorY + Math.sin(this.simTime * 0.7) * 145 - 60;
    this.helicopter.x += (orbitX - this.helicopter.x) * (1 - Math.exp(-2.2 * dt));
    this.helicopter.y += (orbitY - this.helicopter.y) * (1 - Math.exp(-2.2 * dt));

    const trackTargetX = heliCanSee
      ? activePos.x + activePos.vx * 0.18
      : anchorX + Math.cos(this.simTime * 1.4) * 155;
    const trackTargetY = heliCanSee
      ? activePos.y + activePos.vy * 0.18
      : anchorY + Math.sin(this.simTime * 1.1) * 145;

    const spotLerp = 1 - Math.exp(-4.2 * dt);
    this.helicopter.spotX += (trackTargetX - this.helicopter.spotX) * spotLerp;
    this.helicopter.spotY += (trackTargetY - this.helicopter.spotY) * spotLerp;
    this.helicopter.lockedOn =
      heliCanSee &&
      Math.hypot(this.helicopter.spotX - activePos.x, this.helicopter.spotY - activePos.y) <
        this.helicopter.searchRadius * 0.85;
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Self-contained 2.5D Playable Interior Renderer (skips outdoor world render for locked 60fps)
    if (this.activeInterior !== null) {
      this.interiorManager.render(
        ctx,
        this.viewW,
        this.viewH,
        this.simTime,
        this.getInteriorPlayerContext()
      );
      ctx.restore();
      return;
    }

    const shakeMag = this.shakeTrauma * this.shakeTrauma * 14;
    const shakeX = shakeMag > 0.2 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0.2 ? (Math.random() * 2 - 1) * shakeMag : 0;

    const drawCamX = this.camX + shakeX;
    const drawCamY = this.camY + shakeY;

    // Smooth cutscene zoom or 20% pulled-back gameplay zoom (0.80x)
    const zoom = this.cameraZoom;
    const worldViewW = this.viewW / zoom;
    const worldViewH = this.viewH / zoom;

    ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-drawCamX, -drawCamY);

    // === LAYER 1: GROUND, WET ASPHALT, COURTYARDS, BASKETBALL CAGES, ROAD MARKINGS, 4 SPRAY BAYS & GRAFFITI ===
    drawGroundAndRoads(ctx, this.map, this.textures, drawCamX, drawCamY, worldViewW, worldViewH);
    drawWeatheredRoadMarkings(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawSprayGarageBay(ctx, this.map, this.textures, this.simTime, drawCamX, drawCamY, worldViewW, worldViewH);
    drawGraffitiMurals(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH);
    const rideHighlightTarget =
      this.phase === 'playing' && this.mode === 'onfoot' && !this.microMobility.isRiding()
        ? this.microMobility.findNearestRideTarget(this.foot.x, this.foot.y)
        : null;
    this.londonLife.drawGroundLayer(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    this.microMobility.drawGroundLayer(
      ctx,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      rideHighlightTarget
    );
    const activePlayerX = this.mode === 'onfoot' ? this.foot.x : this.player.x;
    const activePlayerY = this.mode === 'onfoot' ? this.foot.y : this.player.y;
    this.communityLandmarks.drawGroundLayer(
      ctx,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      activePlayerX,
      activePlayerY
    );

    // === LAYER 2: SKIDMARKS, ROBBABLE SHOPS, RIVAL DROPS, STREET PROPS, TRAFFIC, POLICE & DEVON ===
    drawSkidMarks(ctx, this.skids, drawCamX, drawCamY, worldViewW, worldViewH);
    drawRobbableShops(ctx, this.map.shops, this.textures, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawWorldGpsRoute(ctx, this.gpsRoute, this.gpsWaypoint, this.simTime);
    drawCashPickups(ctx, this.pickups, this.textures, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawDroppedMachetes(ctx, this.droppedMachetes, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawStreetProps(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawRoadblocks(ctx, this.roadblocks, this.simTime);
    drawParkedCivilianCars(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH);

    const hijackTarget =
      this.phase === 'playing' && this.mode === 'onfoot'
        ? findHijackableTrafficVehicle(this.foot.x, this.foot.y, this.traffic)
        : null;
    const vehicleLightStrength = this.atmosphere.streetLightStrength;
    drawTrafficVehicles(
      ctx,
      this.traffic,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      hijackTarget ? hijackTarget.id : null,
      this.simTime,
      vehicleLightStrength
    );
    drawRivalCars(ctx, this.rivalCars, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);

    for (const cop of this.police) {
      if (
        !isInViewportFrustum(
          cop.x,
          cop.y,
          cop.length,
          cop.length,
          drawCamX,
          drawCamY,
          worldViewW,
          worldViewH,
          VIEWPORT_CULL_MARGIN
        )
      ) {
        continue;
      }
      drawPoliceUnit(
        ctx,
        cop,
        this.textures,
        drawCamX,
        drawCamY,
        this.simTime,
        vehicleLightStrength
      );
    }

    // AI Crash Incident Drivers (Exchange Details / Road-Rage Brawls), Shocked Ped Checks & NPC Police Arrest Cruisers
    this.npcCrimeSystem.render(ctx, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);

    if (this.phase !== 'title') {
      const canEnterCar =
        this.mode === 'onfoot' &&
        !this.player.wrecked &&
        Math.hypot(this.foot.x - this.player.x, this.foot.y - this.player.y) <= CAR_ENTER_RADIUS;
      drawPlayerCar(
        ctx,
        this.player,
        this.bustedTimer,
        this.mode === 'driving',
        canEnterCar,
        drawCamX,
        drawCamY,
        this.simTime,
        vehicleLightStrength
      );
      // Animated orange bonnet flames when vehicle HP < 15 (3.5s burn countdown before CAR WRECKED!)
      if (!this.player.wrecked && (this.player.fireTimer ?? 0) > 0) {
        const carSpec = getVehicleSpec(this.player.vehicleId);
        const cosA = Math.cos(this.player.angle);
        const sinA = Math.sin(this.player.angle);
        const hx = this.player.x + cosA * (carSpec.length * 0.34);
        const hy = this.player.y + sinA * (carSpec.length * 0.34);
        const flick = 0.8 + 0.35 * Math.sin(this.simTime * 28);
        ctx.save();
        ctx.translate(hx, hy);
        const fGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22 * flick);
        fGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        fGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.82)');
        fGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 22 * flick, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Wandering pedestrians (recording / fleeing), rival street crew, Met foot officers, 5★ SWAT & Devon!
    drawPedestrians(ctx, this.pedestrians, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawFootEnemies(
      ctx,
      this.footEnemies,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      this.lockedEnemyId
    );
    drawTaserDarts(ctx, this.taserDarts, this.simTime);
    drawBulletTracers(ctx, this.bulletTracers);
    this.londonLife.drawActorsLayer(
      ctx,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      this.atmosphere.darkness,
      this.foot.x,
      this.foot.y,
      this.foot.angle
    );
    this.microMobility.drawActorsLayer(
      ctx,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      this.atmosphere.darkness,
      this.foot.x,
      this.foot.y,
      this.foot.angle,
      this.wantedStars,
      rideHighlightTarget
    );
    this.communityLandmarks.drawActorsLayer(
      ctx,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      activePlayerX,
      activePlayerY
    );
    if (this.phase !== 'title' && this.mode === 'onfoot' && !this.story.isCutsceneActive()) {
      drawDevonOnFoot(ctx, this.foot, this.bustedTimer, this.simTime);
    }
    if (this.phase !== 'title') {
      this.story.drawWorldLayer(
        ctx,
        this.map,
        drawCamX,
        drawCamY,
        worldViewW,
        worldViewH,
        this.simTime
      );
      this.sideMissions.drawWorldMarkers(
        ctx,
        this.map,
        drawCamX,
        drawCamY,
        worldViewW,
        worldViewH,
        this.simTime,
        this.story.isMissionActive() || this.story.isCutsceneActive()
      );
    }

    // === LAYER 3: CONCRETE BOLLARDS, TREES, PARKED RED DOUBLE-DECKER BUSES (300px Culled) ===
    const left = drawCamX - worldViewW * 0.5 - VIEWPORT_CULL_MARGIN;
    const right = drawCamX + worldViewW * 0.5 + VIEWPORT_CULL_MARGIN;
    const top = drawCamY - worldViewH * 0.5 - VIEWPORT_CULL_MARGIN;
    const bottom = drawCamY + worldViewH * 0.5 + VIEWPORT_CULL_MARGIN;

    drawBollardsAndTrees(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH);
    for (const bus of this.map.buses) {
      if (bus.x + bus.w < left || bus.x > right || bus.y + bus.h < top || bus.y > bottom) {
        continue;
      }
      drawParkedBus25D(ctx, bus, drawCamX, drawCamY);
    }

    // === LAYER 4: 2.5D EXTRUDED BRICK, ESTATE & MARKET BUILDINGS (O(1) 24x24 SPATIAL GRID!) ===
    const visBounds = getVisibleGridBounds(
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      VIEWPORT_CULL_MARGIN
    );
    const visibleBuildings: MapData['buildings'] = [];
    for (let row = visBounds.minRow; row <= visBounds.maxRow; row++) {
      const gridRow = this.map.cityGrid[row];
      for (let col = visBounds.minCol; col <= visBounds.maxCol; col++) {
        const cellBuildings = gridRow[col].buildings;
        for (let i = 0; i < cellBuildings.length; i++) {
          const b = cellBuildings[i];
          if (b.x + b.w >= left && b.x <= right && b.y + b.h >= top && b.y <= bottom) {
            visibleBuildings.push(b);
          }
        }
      }
    }
    // Only scan outer skyline buffer when camera is within 2200px of the 24,000m world perimeter
    if (
      left < 2200 ||
      right > this.map.worldSize - 2200 ||
      top < 2200 ||
      bottom > this.map.worldSize - 2200
    ) {
      for (let i = 0; i < this.map.skylineBuildings.length; i++) {
        const sb = this.map.skylineBuildings[i];
        if (sb.x + sb.w >= left && sb.x <= right && sb.y + sb.h >= top && sb.y <= bottom) {
          visibleBuildings.push(sb);
        }
      }
    }
    visibleBuildings.sort((a, b) => {
      const southDiff = (a.y + a.h) - (b.y + b.h);
      if (Math.abs(southDiff) > 8) return southDiff;
      const dxA = Math.abs(a.x + a.w * 0.5 - drawCamX);
      const dxB = Math.abs(b.x + b.w * 0.5 - drawCamX);
      return dxB - dxA;
    });

    for (let i = 0; i < visibleBuildings.length; i++) {
      drawBrickBuilding25D(
        ctx,
        visibleBuildings[i],
        this.textures,
        drawCamX,
        drawCamY,
        this.simTime,
        this.atmosphere
      );
    }

    // === LAYER 4.5: GLOWING AMBER SHOP DOORWAY MARKERS + OVERHEAD SPRAY SHOP & WHIPZ SHOWROOM SIGNS ===
    drawRobbableShopMarkers(
      ctx,
      this.map.shops,
      this.textures,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime
    );
    drawFoodShopMarkers(
      ctx,
      this.map.foodShops,
      this.textures,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime
    );
    drawOverheadLocationSigns(
      ctx,
      this.map,
      this.textures,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime
    );
    this.communityLandmarks.drawRoofLayer(
      ctx,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.simTime,
      activePlayerX,
      activePlayerY
    );

    // === LAYER 5: ESTATE ENTRANCE SIGNS, OVERHEAD SKY-WALKWAYS, WASHING LINES & RAILWAY VIADUCT ===
    drawEstateEntranceSigns(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH);
    drawElevatedEstateFeatures(ctx, this.map, drawCamX, drawCamY, worldViewW, worldViewH, this.simTime);
    drawRailwayViaduct(
      ctx,
      this.map,
      this.textures,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.southernTrain.active ? this.southernTrain.x : -99999
    );

    // === LAYER 6: PARTICLES, ORANGE SODIUM STREETLIGHTS, BLUE GPS MARKER & 4-STAR HELICOPTER ===
    drawParticles(ctx, this.particles);
    drawSodiumStreetLights(
      ctx,
      this.map,
      this.textures,
      drawCamX,
      drawCamY,
      worldViewW,
      worldViewH,
      this.atmosphere,
      this.simTime
    );
    if (this.phase !== 'title' && this.mode === 'onfoot' && this.player.hazardTimer > 0) {
      drawDeliveryGpsMarker(ctx, this.foot.x, this.foot.y, this.player, this.simTime);
    }
    const activeUnderArch = this.mode === 'onfoot' ? this.foot.underArch : this.player.underArch;
    drawPoliceHelicopter(ctx, this.helicopter, activeUnderArch);

    ctx.restore();

    // === LAYER 7: SCREEN-SPACE SOUTH LONDON DAY/NIGHT GRADE, DYNAMIC UK WEATHER & SPEED LINES ===
    const renderSpeedMph =
      this.phase === 'playing' && this.mode === 'driving'
        ? Math.round(Math.abs(this.player.speed) * 0.19)
        : 0;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    drawAtmosphericDuskAndRain(
      ctx,
      this.viewW,
      this.viewH,
      drawCamX,
      drawCamY,
      this.simTime,
      this.atmosphere,
      renderSpeedMph
    );
    ctx.restore();

    // Critical low-HP or electric taser peripheral vignette during active gameplay
    const activeHp = this.mode === 'onfoot' ? this.foot.hp : this.player.hp;
    const activeMaxHp = this.mode === 'onfoot' ? this.foot.maxHp : this.player.maxHp;
    if (this.phase === 'playing' && (this.foot.stunTimer > 0 || activeHp < activeMaxHp * 0.32)) {
      const isTaser = this.mode === 'onfoot' && this.foot.stunTimer > 0;
      const pulse = 0.22 + 0.14 * Math.sin(this.simTime * (isTaser ? 18 : 7));
      const vGrad = ctx.createRadialGradient(
        this.viewW * 0.5,
        this.viewH * 0.5,
        Math.min(this.viewW, this.viewH) * 0.3,
        this.viewW * 0.5,
        this.viewH * 0.5,
        Math.max(this.viewW, this.viewH) * 0.72
      );
      vGrad.addColorStop(0, isTaser ? 'rgba(56, 189, 248, 0)' : 'rgba(185, 28, 28, 0)');
      vGrad.addColorStop(
        1,
        isTaser ? `rgba(56, 189, 248, ${pulse})` : `rgba(185, 28, 28, ${pulse})`
      );
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }
  }

  private emitHudSnapshot(): void {
    const activePos = this.getActivePosition();
    const inSpray = findActiveSprayGarage(activePos.x, activePos.y, this.map) !== null;
    const activePoliceCount = this.police.filter((c) => c.disabledTimer <= 0).length;
    const activeOfficerCount = this.footEnemies.filter(
      (e) => (e.kind === 'officer' || e.kind === 'swat') && e.koTimer <= 0
    ).length;
    const ownDist = this.player.wrecked
      ? Infinity
      : Math.hypot(this.foot.x - this.player.x, this.foot.y - this.player.y);
    const canEnterCar = this.mode === 'onfoot' && ownDist <= CAR_ENTER_RADIUS;
    const hijackTarget =
      this.mode === 'onfoot'
        ? findHijackableTrafficVehicle(this.foot.x, this.foot.y, this.traffic)
        : null;
    const hijackDist = hijackTarget
      ? Math.hypot(this.foot.x - hijackTarget.x, this.foot.y - hijackTarget.y)
      : Infinity;
    const hangoutCarTarget =
      this.mode === 'onfoot' && !this.microMobility.isRiding()
        ? this.microMobility.findNearestHangoutCar(this.foot.x, this.foot.y, 88)
        : null;
    const hangoutCarDist = hangoutCarTarget
      ? Math.hypot(this.foot.x - hangoutCarTarget.x, this.foot.y - hangoutCarTarget.y)
      : Infinity;
    const abandonedChaseTarget =
      this.mode === 'onfoot' && !this.microMobility.isRiding()
        ? this.findNearestAbandonedChaseCar(this.foot.x, this.foot.y, CAR_ENTER_RADIUS)
        : null;
    const abandonedChaseDist = abandonedChaseTarget ? abandonedChaseTarget.dist : Infinity;
    let hijackTargetName: string | null = null;
    if (
      abandonedChaseTarget &&
      abandonedChaseDist <= hijackDist &&
      abandonedChaseDist <= hangoutCarDist &&
      (ownDist > CAR_ENTER_RADIUS || abandonedChaseDist < ownDist)
    ) {
      hijackTargetName = abandonedChaseTarget.label;
    } else if (
      hangoutCarTarget &&
      hangoutCarDist <= hijackDist &&
      (ownDist > CAR_ENTER_RADIUS || hangoutCarDist < ownDist)
    ) {
      hijackTargetName = 'B-Block Whip';
    } else if (hijackTarget && (ownDist > CAR_ENTER_RADIUS || hijackDist < ownDist)) {
      hijackTargetName = TRAFFIC_VEHICLE_SPECS[hijackTarget.kind].name;
    }

    const rideTarget =
      this.mode === 'onfoot' && !this.microMobility.isRiding()
        ? this.microMobility.findNearestRideTarget(this.foot.x, this.foot.y)
        : null;
    const rideDist = rideTarget ? rideTarget.dist : Infinity;
    const rideTargetLabel =
      rideTarget &&
      rideDist < hijackDist &&
      (ownDist > CAR_ENTER_RADIUS || rideDist < ownDist)
        ? rideTarget.label
        : null;
    const activeRideLabel = this.microMobility.getActiveRideLabel();

    const carProtectedAtHome =
      !this.player.wrecked && isInsideSafeHouseDriveway(this.player.x, this.player.y, this.map);

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      bankedCash: this.save.bankedCash,
      totalBankedLifetime: this.save.totalBankedLifetime,
      mumFundGoal: MUM_FUND_GOAL,
      hotCash: this.hotCash,
      hp: Math.round(this.mode === 'onfoot' ? this.foot.hp : this.player.hp),
      maxHp: this.mode === 'onfoot' ? this.foot.maxHp : this.player.maxHp,
      armor: Math.round(this.foot.armor),
      maxArmor: this.foot.maxArmor,
      equippedMachete: this.foot.equippedMachete,
      stashedMachetes: [...this.save.stashedMachetes],
      growHouse: { ...this.save.growHouse },
      pryTillTarget: this.pryTillTarget ? { ...this.pryTillTarget } : null,
      arrestOverlay: this.arrestOverlay ? { ...this.arrestOverlay } : null,
      carHp: Math.round(this.player.hp),
      carMaxHp: this.player.maxHp,
      carWrecked: this.player.wrecked,
      canEnterCar:
        canEnterCar ||
        hijackTargetName !== null ||
        rideTargetLabel !== null ||
        this.microMobility.isRiding(),
      hijackTargetName: rideTargetLabel ? null : hijackTargetName,
      activeRideLabel,
      rideTargetLabel,
      robbingShopName: this.activeRobbingShop ? this.activeRobbingShop.name : null,
      robbingProgress: this.activeRobbingShop
        ? Math.min(1, this.activeRobbingShop.robProgress / SHOP_ROB_DURATION)
        : 0,
      deliveredCarBeacon: this.mode === 'onfoot' && !this.player.wrecked && this.player.hazardTimer > 0,
      canAffordNewCar: hasAffordableUnownedCar(this.save.bankedCash, this.save.unlockedVehicles),
      stunned: this.mode === 'onfoot' && this.foot.stunTimer > 0,
      stunRemaining: Number(this.foot.stunTimer.toFixed(1)),
      wantedStars: this.wantedStars,
      heatProgress: activePos.underArch ? Math.min(1, this.archHideTimer / 3.6) : 0,
      bustedProgress: this.bustedTimer,
      speedMph:
        this.mode === 'driving'
          ? Math.round(this.player.speed * 0.19)
          : Math.round(Math.hypot(this.foot.vx, this.foot.vy) * (activeRideLabel ? 0.14 : 0.08)),
      zoneName: getZoneName(activePos.x, activePos.y, this.map),
      underArch: activePos.underArch,
      inSprayBay: inSpray,
      activeVehicleId: this.save.activeVehicleId,
      currentVehicleName: getVehicleSpec(this.player.vehicleId).name,
      unlockedVehicles: [...this.save.unlockedVehicles],
      muted: this.sound.isMuted(),
      policeCount: activePoliceCount,
      officerCount: activeOfficerCount,
      helicopterActive: this.helicopter.active,
      clockText: this.atmosphere.clockText,
      weatherLabel: this.atmosphere.weatherLabel,
      timePhase: this.atmosphere.phase,
      carProtectedAtHome,
      gpsWaypoint: this.gpsWaypoint ? { ...this.gpsWaypoint } : null,
      gpsDistanceMeters: this.gpsDistanceMeters,
      carOnFire: !this.player.wrecked && (this.player.fireTimer ?? 0) > 0,
      carFireRemaining:
        !this.player.wrecked && (this.player.fireTimer ?? 0) > 0
          ? Number((this.player.fireTimer ?? 0).toFixed(1))
          : 0,
      sideMission: this.sideMissions.getHudSnapshot(),
      turfFronts: { ...DEFAULT_TURF_FRONTS, ...(this.save.turfFronts ?? {}) },
      turfIncomePerMin: computeTotalTurfIncomePerMin(this.save.turfFronts),
      turfNextPayoutSec: Math.ceil(this.turfPayoutTimer),
      vehicleMods: this.save.vehicleMods ? { ...this.save.vehicleMods } : {},
      story: this.story.getHudSnapshot(this.map, this.getStoryBossHpPct()),
      evadingSearch: this.evadingSearch,
      evasionProgress: this.evasionProgress,
      radioStation: this.radioStation,
      radioBeatLevel: this.sound.getRadioBeatLevel(),
      weaponDrawn: Boolean(this.foot.weaponDrawn),
      throwableCount: this.throwableCount,
      throwableKind: this.throwableKind,
      hasCrowbar: Boolean(this.save.hasCrowbar),
      devonHeadwear: this.save.devonHeadwear ?? 'none',
      equippedOutfit: this.save.equippedOutfit ?? 'default',
      launderingUpgraded: Boolean(this.save.launderingUpgraded),
      firearmAmmo: { ...(this.save.firearmAmmo ?? {}) },
      undergroundGunsUnlocked: isUndergroundArmsUnlocked(
        this.save.story?.currentMissionIndex ?? 0,
        this.londonLife.streetRep
      ),
      missionWeaponLossBanner: this.missionWeaponLossBanner,
      careerStats: normalizeCareerStats(this.save.stats, this.save.totalBankedLifetime),
      ridingEbike: this.londonLife.isRidingEbike() || this.microMobility.isRiding(),
      streetRep: this.londonLife.streetRep,
      contextAction: this.londonLife.activeContextAction
        ? {
            id: this.londonLife.activeContextAction.id,
            label: this.londonLife.activeContextAction.label,
            accent: this.londonLife.activeContextAction.accent,
          }
        : null,
      toastText: this.toastText,
      toastTone: this.toastTone,
      stopSearchPrompt: this.stopSearchState
        ? {
            officerId: this.stopSearchState.officerId,
            remainingSec: Number(this.stopSearchState.remainingSec.toFixed(1)),
            maxSec: this.stopSearchState.maxSec,
            hasWeapon: Boolean(this.foot.equippedMachete || this.save.hasCrowbar),
          }
        : null,
      playerBlocking: Boolean(this.foot.blocking || this.interiorManager.devonBlocking),
      activeInterior: this.activeInterior,
      nearbyInteriorDoor: this.activeInterior ? null : this.nearbyInteriorDoor,
      interiorHud: this.activeInterior
        ? this.interiorManager.getHudSnapshot(this.getInteriorPlayerContext())
        : null,
      runStats: {
        bankedThisRun: this.bankedThisRun,
        hotCashLost: this.hotCashLost,
        peakWanted: this.peakWanted,
        cashCollected: this.cashCollected,
        enemiesKo: this.enemiesKo,
        timeSurvived: Math.round(this.timeSurvived),
        reason: this.gameOverReason,
      },
    });
  }

  private handleResize = (): void => {
    const w = Math.max(320, Math.floor(window.innerWidth));
    const h = Math.max(320, Math.floor(window.innerHeight));
    this.dpr = this.isSoftwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(w * this.dpr);
    const targetH = Math.floor(h * this.dpr);
    this.viewW = w;
    this.viewH = h;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.needsPausedRender = true;
      if (this.map && this.textures) {
        this.render();
      }
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      if (this.phase === 'playing') {
        e.preventDefault();
      }
    }
    this.sound.unlock();
    unlockSpeechEngine();
    this.keys.add(e.code);

    if (this.phase === 'playing' && !e.repeat) {
      // Playable 2.5D Interior hotkeys
      if (this.activeInterior !== null) {
        if (e.code === 'KeyE' || e.code === 'KeyF') {
          const res = this.interiorManager.triggerPrimaryAction(
            this.getInteriorPlayerContext(),
            this.getInteriorCallbacks()
          );
          if (res.exited) {
            this.finishInteriorExit(res.exited.returnPos);
          } else {
            this.needsPausedRender = true;
            this.emitHudSnapshot();
          }
          return;
        } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
          const snap = this.interiorManager.getHudSnapshot(this.getInteriorPlayerContext());
          const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2;
          const act = snap?.actions[idx];
          if (act && !act.disabled) {
            this.triggerInteriorAction(act.id);
          }
          return;
        } else if (
          e.code === 'KeyJ' ||
          e.code === 'KeyK' ||
          e.code === 'KeyZ' ||
          e.code === 'KeyX' ||
          e.code === 'Space'
        ) {
          this.interiorAttackQueued = true;
          return;
        }
        return;
      }

      if (e.code === 'KeyH' && this.mode === 'driving') {
        this.sound.playCarHorn();
        this.londonLife.handlePlayerHorn(
          this.player.x,
          this.player.y,
          this.getLondonLifeCallbacks()
        );
      } else if (e.code === 'KeyR' && this.mode === 'driving') {
        this.cycleRadioStation();
      } else if (e.code === 'KeyQ' && this.mode === 'onfoot' && this.throwableCount > 0) {
        this.throwStreetProjectile();
      } else if (e.code === 'KeyE' || e.code === 'KeyF') {
        if (this.story.getHudSnapshot(this.map, null).drezDoorPrompt?.active) {
          if (this.kickOpenDrezDoor()) return;
        }
        if (this.mode === 'onfoot' && this.nearbyInteriorDoor) {
          if (this.enterNearbyInterior()) return;
        }
        if (this.mode === 'onfoot' && this.londonLife.activeContextAction) {
          if (this.triggerContextAction()) return;
        }
        this.toggleExitEnterCar();
      } else if (this.mode === 'onfoot') {
        if (e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'Space') {
          this.triggerMelee('punch');
        } else if (e.code === 'KeyK' || e.code === 'KeyX') {
          this.triggerMelee('kick');
        }
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.clearInputs();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearInputs();
      this.sound.setLoopsActive(false);
    } else {
      this.lastFrameMs = performance.now();
      if (this.phase === 'playing' && this.activeInterior === null) {
        this.sound.setLoopsActive(true);
      }
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button === 2 && this.phase === 'playing') {
      this.mouseRightDown = true;
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.mouseRightDown = false;
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') {
      e.preventDefault();
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
