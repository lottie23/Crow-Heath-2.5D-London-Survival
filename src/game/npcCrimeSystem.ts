import { getViaductPierRects, isInViewportFrustum, resolveWorldCollisions, VIEWPORT_CULL_MARGIN } from './physics';
import { FootEnemy, MapData, Pedestrian, TrafficVehicle } from './types';
import {
  findNearestRoadNode,
  isCircleBlockedByWorldWall,
  resolveVehicleWallCollision,
  senseForwardWalls,
  SolidVehiclePoolEntry,
} from './vehiclePhysics';
import {
  computeVehicleLocalRoofLift,
  drawSculptedVehicle25D,
  stepDoorOpenValue,
} from './vehicleRenderer';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export type RoadRageWeapon = 'bat' | 'wrench' | 'crowbar' | 'knife';
export type CrashOutcomeKind = 'exchange_details' | 'road_rage_fight';
export type PedHitReactionKind = 'hit_and_run' | 'stop_and_check';
export type NpcCrimeKind =
  | 'street_fight'
  | 'weapon_pull'
  | 'hit_and_run'
  | 'crash_brawl'
  | 'uc_brawl'
  | 'rival_fight'
  | 'rival_shooting';

export type NpcArrestStage =
  | 'responding'
  | 'exiting'
  | 'warning'
  | 'pursuing_resister'
  | 'cuffing'
  | 'escorting'
  | 'boarding'
  | 'departing';

export interface NpcCrimeAlert {
  kind: NpcCrimeKind;
  x: number;
  y: number;
  suspectName?: string;
  hasWeapon?: boolean;
  isGangRival?: boolean;
  linkedIncidentId?: number;
  linkedEnemyId?: number;
  linkedVehicleId?: number;
}

export interface MultiRayObstacle {
  x: number;
  y: number;
  radius: number;
  speed: number;
  stopped: boolean;
}

export interface MultiRayAvoidanceInput {
  x: number;
  y: number;
  angle: number;
  speed: number;
  radius: number;
  isMoped: boolean;
  isRecklessMoped?: boolean;
  obstacles: MultiRayObstacle[];
  map: MapData;
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>;
  nearRedLightDist?: number | null;
}

export interface MultiRayAvoidanceResult {
  /** Steering angle nudge in radians (-0.75..+0.75) */
  steerAdjust: number;
  /** Speed factor (0..1.18) accounting for red lights, stopped cars, and weaving gaps */
  speedFactor: number;
  /** Optional target speed cap (px/s) to smoothly match slower vehicle ahead without rear-ending */
  matchedSpeed: number | null;
  /** True when center ray detects a stopped/crashed obstacle and a clear lane exists to overtake */
  shouldOvertake: boolean;
  /** Preferred lateral overtaking direction (-1 = left, +1 = right, 0 = none) */
  overtakeDir: -1 | 0 | 1;
  /** Per-ray clearance fractions (0..1) for the 5 forward rays [-40°, -18°, 0°, +18°, +40°] */
  rayClearance: [number, number, number, number, number];
}

export const MULTI_RAY_OFFSETS_RAD: readonly [number, number, number, number, number] = [
  (-40 * Math.PI) / 180, // -40°
  (-18 * Math.PI) / 180, // -18°
  0, // 0°
  (18 * Math.PI) / 180, // +18°
  (40 * Math.PI) / 180, // +40°
];

/**
 * Pure 5-ray forward hazard & traffic sensor for AI cars and mopeds:
 * - Probes [-40°, -18°, 0°, +18°, +40°] for stopped/crashed/event vehicles, slow cars, buses, crossing peds & walls.
 * - Smoothly matches speed behind slower vehicles ahead without rear-ending them.
 * - Computes smooth braking distance for junctions/traffic lights.
 * - Biases steering into the clear adjacent lane around stationary obstacles & double-parked event cars.
 * - Allows AI mopeds to weave carefully through gaps (or speed recklessly when flagged).
 */
export function computeMultiRayTrafficAvoidance(
  input: MultiRayAvoidanceInput
): MultiRayAvoidanceResult {
  const {
    x,
    y,
    angle,
    speed,
    radius,
    isMoped,
    isRecklessMoped,
    obstacles,
    map,
    viaductPiers,
    nearRedLightDist,
  } = input;

  const baseProbeDist = isMoped
    ? clamp(84 + speed * 0.44, 78, 180)
    : clamp(112 + speed * 0.56, 102, 245);

  const clearances: [number, number, number, number, number] = [1, 1, 1, 1, 1];
  let centerHitStopped = false;
  let centerHitSlow = false;
  let centerObstacleDist = baseProbeDist;
  let leadVehicleSpeed: number | null = null;

  for (let rIdx = 0; rIdx < 5; rIdx++) {
    const rayAng = angle + MULTI_RAY_OFFSETS_RAD[rIdx];
    const cos = Math.cos(rayAng);
    const sin = Math.sin(rayAng);
    const maxDist = rIdx === 2 ? baseProbeDist : baseProbeDist * (rIdx === 1 || rIdx === 3 ? 0.88 : 0.72);
    const steps = 4;

    for (let s = 1; s <= steps; s++) {
      const d = (maxDist * s) / steps;
      const px = x + cos * d;
      const py = y + sin * d;

      // Check solid walls / buildings / piers / islands
      if (isCircleBlockedByWorldWall(px, py, radius * 0.88, map, viaductPiers)) {
        clearances[rIdx] = Math.min(clearances[rIdx], (s - 0.5) / steps);
        break;
      }

      // Check dynamic road obstacles (cars, buses, crashed wrecks, parked/event vehicles, crossing peds)
      let hitObs = false;
      for (let o = 0; o < obstacles.length; o++) {
        const ob = obstacles[o];
        const minGap = radius + ob.radius + (isMoped ? 3.5 : 8.5);
        const dx = px - ob.x;
        const dy = py - ob.y;
        if (dx * dx + dy * dy < minGap * minGap) {
          const frac = (s - 0.5) / steps;
          clearances[rIdx] = Math.min(clearances[rIdx], frac);
          if (rIdx === 2) {
            centerObstacleDist = Math.min(centerObstacleDist, d);
            if (ob.stopped || ob.speed < 20) {
              centerHitStopped = true;
            } else {
              centerHitSlow = true;
              leadVehicleSpeed =
                leadVehicleSpeed === null ? ob.speed : Math.min(leadVehicleSpeed, ob.speed);
            }
          }
          hitObs = true;
          break;
        }
      }
      if (hitObs) break;
    }
  }

  const leftScore = clearances[0] * 0.42 + clearances[1] * 0.58;
  const rightScore = clearances[4] * 0.42 + clearances[3] * 0.58;
  const centerClear = clearances[2];

  let steerAdjust = 0;
  let speedFactor = isMoped && isRecklessMoped ? 1.15 : 1.0;
  let matchedSpeed: number | null = null;
  let shouldOvertake = false;
  let overtakeDir: -1 | 0 | 1 = 0;

  if (centerClear < 0.94) {
    // Prefer the clearer lateral side (UK overtaking prefers right-hand offside if roughly tied)
    const dir: -1 | 1 = rightScore >= leftScore - 0.05 ? 1 : -1;
    const bestSide = dir === 1 ? rightScore : leftScore;

    if (centerHitStopped && bestSide >= 0.58) {
      // Stationary obstacle / crash scene / double-parked event car ahead -> steer smoothly around it!
      shouldOvertake = true;
      overtakeDir = dir;
      steerAdjust = dir * (isMoped ? 0.5 : 0.42) * (1.18 - centerClear);
      speedFactor = isMoped
        ? isRecklessMoped
          ? 0.96
          : 0.78
        : clamp(0.46 + bestSide * 0.36, 0.38, 0.82);
    } else if (centerHitSlow && leadVehicleSpeed !== null) {
      // Smoothly match speed behind a slower moving car/bus without rear-ending
      const gapFrac = clamp((centerObstacleDist - (radius * 2.6 + 18)) / 95, 0, 1);
      matchedSpeed = leadVehicleSpeed * (0.68 + 0.30 * gapFrac);
      if (isMoped && bestSide >= 0.88 && leadVehicleSpeed < speed * 0.55) {
        shouldOvertake = true;
        overtakeDir = dir;
        steerAdjust = dir * 0.36 * (1.05 - centerClear);
      } else {
        speedFactor = Math.min(speedFactor, clamp(0.28 + centerClear * 0.65, 0.14, 0.88));
      }
    } else if (bestSide >= 0.45) {
      steerAdjust = dir * 0.34 * (1 - centerClear);
      speedFactor = clamp(centerClear * 0.72, 0.12, 0.68);
    } else {
      // Blocked across all front rays: brake smoothly to avoid pile-up
      speedFactor = centerObstacleDist < radius * 2.8 ? 0 : clamp((centerClear - 0.2) * 0.8, 0, 0.4);
    }
  } else {
    // Gentle centering away from side walls or adjacent vehicles
    const sideDiff = rightScore - leftScore;
    if (Math.abs(sideDiff) > 0.16) {
      steerAdjust = clamp(sideDiff * 0.36, -0.34, 0.34);
    }
  }

  // Smooth braking distance for red traffic lights / junctions
  if (nearRedLightDist !== null && nearRedLightDist !== undefined && nearRedLightDist >= 0) {
    const stopZone = isMoped ? 120 : 168;
    if (nearRedLightDist < stopZone) {
      // Reckless mopeds occasionally blow amber/late lights if completely clear ahead
      if (!(isMoped && isRecklessMoped && centerClear > 0.9 && nearRedLightDist < 42)) {
        const brakeFrac = clamp((nearRedLightDist - 36) / (stopZone - 36), 0, 1);
        speedFactor = Math.min(speedFactor, brakeFrac * brakeFrac);
      }
    }
  }

  return {
    steerAdjust: clamp(steerAdjust, -0.75, 0.75),
    speedFactor: clamp(speedFactor, 0, 1.18),
    matchedSpeed,
    shouldOvertake,
    overtakeDir,
    rayClearance: clearances,
  };
}

/** Exact 50% hit-and-run vs 50% stop-and-check roll when an AI vehicle strikes a pedestrian. */
export function rollPedestrianHitReaction(roll: number): PedHitReactionKind {
  return roll < 0.5 ? 'hit_and_run' : 'stop_and_check';
}

/** Exact 60% exchange details (6–8s) vs 40% road-rage fight roll for AI-to-AI crashes. */
export function rollCrashIncidentOutcome(
  roll: number,
  durationRoll = 0.5
): { kind: CrashOutcomeKind; exchangeDuration: number } {
  const exchangeDuration = 6.0 + clamp(durationRoll, 0, 1) * 2.0; // 6.0..8.0s
  if (roll < 0.6) {
    return { kind: 'exchange_details', exchangeDuration };
  }
  return { kind: 'road_rage_fight', exchangeDuration };
}

/** ~25% chance a road-rage fighter pulls a melee weapon (bat, wrench, crowbar, or knife). */
export function rollRoadRageWeapon(roll: number, weaponIndexRoll = 0.25): RoadRageWeapon | null {
  if (roll >= 0.25) return null;
  const weapons: readonly RoadRageWeapon[] = ['bat', 'wrench', 'crowbar', 'knife'];
  const idx = Math.min(weapons.length - 1, Math.max(0, Math.floor(weaponIndexRoll * weapons.length)));
  return weapons[idx];
}

/** Exact 50% chance a Universal Credit / owed-money argument escalates into a brawl. */
export function rollUcArgumentEscalation(roll: number): boolean {
  return roll < 0.5;
}

/** Decides whether an offending NPC/gang member complies with Met arrest or resists/runs/fights back. */
export function rollNpcArrestBehavior(
  isGangRival: boolean,
  hasWeapon: boolean,
  roll: number
): 'comply' | 'resist' {
  const resistThreshold = isGangRival ? 0.58 : hasWeapon ? 0.42 : 0.24;
  return roll < resistThreshold ? 'resist' : 'comply';
}

/**
 * Generates an active alley / side-street search waypoint near LKP so Met patrol cruisers
 * sweep surrounding roads & estate corners during the extended 50–90s search window.
 */
export function computeAlleySearchWaypoint(
  lkpX: number,
  lkpY: number,
  unitId: number,
  stepIndex: number,
  map: MapData
): { x: number; y: number } {
  const candidates: Array<{ x: number; y: number; dist: number }> = [];
  for (let i = 0; i < map.trafficNodes.length; i++) {
    const n = map.trafficNodes[i];
    if (n.isBorderEdge) continue;
    const d = Math.hypot(n.x - lkpX, n.y - lkpY);
    if (d >= 110 && d <= 640) {
      candidates.push({ x: n.x, y: n.y, dist: d });
    }
  }
  if (candidates.length > 0) {
    const pick = candidates[Math.abs(unitId * 7 + stepIndex * 3) % candidates.length];
    return { x: pick.x, y: pick.y };
  }
  const ang = ((unitId * 1.9 + stepIndex * 1.35) % (Math.PI * 2));
  const r = 190 + ((unitId + stepIndex) % 3) * 85;
  return {
    x: clamp(lkpX + Math.cos(ang) * r, 240, map.worldSize - 240),
    y: clamp(lkpY + Math.sin(ang) * r, 240, map.worldSize - 240),
  };
}

export interface CrashDriverActor {
  id: number;
  vehicleId: number;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  ko: boolean;
  jacketColor: string;
  pantsColor: string;
  skinTone: string;
  weapon: RoadRageWeapon | null;
  phase: number;
  swingTimer: number;
  speechText: string;
  speechTimer: number;
  arrestState: 'none' | 'hands_up' | 'handcuffed' | 'escorted' | 'in_cruiser';
}

export interface AiCrashIncident {
  id: number;
  x: number;
  y: number;
  vehicleAId: number;
  vehicleBId: number;
  outcome: CrashOutcomeKind;
  stage: 'exiting' | 'arguing' | 'exchanging' | 'fighting' | 'returning' | 'resolved';
  timer: number;
  exchangeDuration: number;
  phoneFlashTimer: number;
  drivers: [CrashDriverActor, CrashDriverActor];
  policeReported: boolean;
}

export interface PedHitCheckIncident {
  id: number;
  vehicleId: number;
  pedX: number;
  pedY: number;
  driverX: number;
  driverY: number;
  vehicleX: number;
  vehicleY: number;
  angle: number;
  stage: 'walking_to_ped' | 'checking' | 'police_questioning' | 'returning' | 'done';
  timer: number;
  jacketColor: string;
  skinTone: string;
  speechText: string;
  phase: number;
  /** Responding Met Police cruiser & questioning officer at the scene */
  policeCruiserX: number;
  policeCruiserY: number;
  policeCruiserAngle: number;
  policeCruiserSpeed: number;
  policeSirenPhase: number;
  policeLeftDoorOpen: number;
  policeRightDoorOpen: number;
  policeArrived: boolean;
  policeDeparting: boolean;
  officerX: number;
  officerY: number;
  officerAngle: number;
  officerPhase: number;
  officerOut: boolean;
  officerSpeechText: string;
  ambulanceDispatched: boolean;
}

export interface HitAndRunPoliceChase {
  id: number;
  fleeingVehicleId: number;
  cruiserX: number;
  cruiserY: number;
  cruiserAngle: number;
  cruiserSpeed: number;
  sirenPhase: number;
  leftDoorOpen: number;
  rightDoorOpen: number;
  rearLeftDoorOpen: number;
  rearRightDoorOpen: number;
  stage: 'chasing' | 'boxing_in' | 'arresting' | 'escorting' | 'boarding' | 'departing';
  stageTimer: number;
  age: number;
  officers: ArrestOfficerActor[];
  driverX: number;
  driverY: number;
  driverAngle: number;
  driverPhase: number;
  driverSkin: string;
  driverJacket: string;
  driverState: 'in_car' | 'hands_up' | 'handcuffed' | 'in_cruiser';
  driverSpeech: string;
  departAngle: number;
}

export interface AmbientPolicePatrolCar {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  steerAngle: number;
  speed: number;
  targetSpeed: number;
  fromNodeId: number;
  toNodeId: number;
  archetype: 'panda' | 'interceptor';
  sirenPhase: number;
  lightsFlashing: boolean;
  leftDoorOpen: number;
  rightDoorOpen: number;
  rearLeftDoorOpen: number;
  rearRightDoorOpen: number;
  stuckTimer: number;
}

export interface AmbientPoliceCyclist {
  id: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  targetX: number;
  targetY: number;
  pedalPhase: number;
  strobePhase: number;
  skinTone: string;
  chatText: string;
  chatTimer: number;
}

export interface ArrestOfficerActor {
  id: number;
  x: number;
  y: number;
  angle: number;
  phase: number;
  taserFlashTimer: number;
  speechText: string;
  speechTimer: number;
}

export interface NpcArrestSuspect {
  id: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  jacketColor: string;
  skinTone: string;
  hasWeapon: boolean;
  weapon: RoadRageWeapon | 'gun' | null;
  isGangRival: boolean;
  behavior: 'comply' | 'resist';
  arrestState: 'active' | 'hands_up' | 'handcuffed' | 'escorted' | 'in_cruiser' | 'downed';
  phase: number;
  speechText: string;
  speechTimer: number;
  linkedEnemyId?: number;
  linkedCrashDriver?: CrashDriverActor;
}

export interface PoliceNpcArrestResponse {
  id: number;
  crimeKind: NpcCrimeKind;
  targetX: number;
  targetY: number;
  cruiserX: number;
  cruiserY: number;
  cruiserAngle: number;
  cruiserSpeed: number;
  sirenPhase: number;
  leftDoorOpen: number;
  rightDoorOpen: number;
  rearLeftDoorOpen: number;
  rearRightDoorOpen: number;
  stage: NpcArrestStage;
  stageTimer: number;
  officers: ArrestOfficerActor[];
  suspects: NpcArrestSuspect[];
  departAngle: number;
  age: number;
}

export interface NpcCrimeCallbacks {
  onToast?: (msg: string, tone: 'heat' | 'neutral' | 'spray' | 'cash') => void;
  onPlaySirenPulse?: (x: number, y: number) => void;
  onPlayImpactSound?: (x: number, y: number, heavy: boolean) => void;
  onDispatchAmbulance?: (x: number, y: number, skinTone: string, jacketColor: string) => void;
}

const EXCHANGE_ARGUE_A = [
  'Look at my bumper!!',
  'You went straight into my door!',
  'My insurance is gonna skyrocket!',
];
const EXCHANGE_ARGUE_B = [
  'Give me your insurance details!',
  'Let me take a photo of your plate!',
  'Swap details right now, mate!',
];
const RAGE_INSULT_A = [
  'Are you blind?!',
  'Pay for that right now!',
  'You just wrote off my motor!!',
];
const RAGE_INSULT_B = [
  'Step out then, let’s have it!',
  'You pulled out on me bruv!',
  'Touch my car again and watch!!',
];
const DRIVER_JACKETS = ['#1e293b', '#334155', '#1d4ed8', '#3f3f46', '#7c2d12', '#14532d'];
const SKIN_TONES = ['#6f4222', '#8d5524', '#c68642', '#e0ac69', '#5c3317', '#d8a684'];

export const TARGET_AMBIENT_PATROL_CARS = 4; // Strictly within 3–5 active ambient Met Police cars
export const TARGET_AMBIENT_POLICE_CYCLISTS = 2; // Strictly within 1–2 Met Police cyclists

export class NpcCrimeAndCrashManager {
  public crashIncidents: AiCrashIncident[] = [];
  public pedHitIncidents: PedHitCheckIncident[] = [];
  public hitAndRunChases: HitAndRunPoliceChase[] = [];
  public arrestResponses: PoliceNpcArrestResponse[] = [];
  public ambientPatrolCars: AmbientPolicePatrolCar[] = [];
  public ambientPoliceCyclists: AmbientPoliceCyclist[] = [];
  public totalArrestsCompleted = 0;
  public totalHitAndRunsReported = 0;

  private nextId = 1;
  private crashCooldownByVehicle = new Map<number, number>();
  private pedHitCooldownByVehicle = new Map<number, number>();

  public reset(): void {
    this.crashIncidents = [];
    this.pedHitIncidents = [];
    this.hitAndRunChases = [];
    this.arrestResponses = [];
    this.ambientPatrolCars = [];
    this.ambientPoliceCyclists = [];
    this.totalArrestsCompleted = 0;
    this.totalHitAndRunsReported = 0;
    this.crashCooldownByVehicle.clear();
    this.pedHitCooldownByVehicle.clear();
    this.nextId = 1;
  }

  public getActiveSirenPositions(): Array<{ x: number; y: number }> {
    const out: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < this.arrestResponses.length; i++) {
      const r = this.arrestResponses[i];
      if (r.stage !== 'departing' || r.age < 38) {
        out.push({ x: r.cruiserX, y: r.cruiserY });
      }
    }
    for (let i = 0; i < this.hitAndRunChases.length; i++) {
      const c = this.hitAndRunChases[i];
      if (c.stage !== 'departing' || c.age < 35) {
        out.push({ x: c.cruiserX, y: c.cruiserY });
      }
    }
    for (let i = 0; i < this.pedHitIncidents.length; i++) {
      const h = this.pedHitIncidents[i];
      if (!h.policeDeparting) {
        out.push({ x: h.policeCruiserX, y: h.policeCruiserY });
      }
    }
    return out;
  }

  /**
   * Registers EVERY active crime/patrol/hit-and-run/questioning Met Police cruiser into the
   * Unified Solid Vehicle Physics Pool so ZERO event police cruisers ever ghost!
   */
  public collectSolidVehicles(
    refX: number,
    refY: number,
    maxDist: number,
    out: SolidVehiclePoolEntry[]
  ): void {
    const within = (x: number, y: number) =>
      Math.abs(x - refX) <= maxDist && Math.abs(y - refY) <= maxDist;

    for (let i = 0; i < this.arrestResponses.length; i++) {
      const r = this.arrestResponses[i];
      if (!within(r.cruiserX, r.cruiserY)) continue;
      out.push({
        id: `npc_arrest_cruiser_${r.id}`,
        category: 'event',
        x: r.cruiserX,
        y: r.cruiserY,
        vx: Math.cos(r.cruiserAngle) * r.cruiserSpeed,
        vy: Math.sin(r.cruiserAngle) * r.cruiserSpeed,
        angle: r.cruiserAngle,
        angularVel: 0,
        length: 66,
        width: 34,
        mass: 1.4,
        stationary: r.cruiserSpeed < 6,
        writeBack: (nx, ny, nvx, nvy) => {
          r.cruiserX = nx;
          r.cruiserY = ny;
          r.cruiserSpeed = Math.hypot(nvx, nvy);
        },
      });
    }

    for (let i = 0; i < this.hitAndRunChases.length; i++) {
      const c = this.hitAndRunChases[i];
      if (!within(c.cruiserX, c.cruiserY)) continue;
      out.push({
        id: `npc_hnr_cruiser_${c.id}`,
        category: 'event',
        x: c.cruiserX,
        y: c.cruiserY,
        vx: Math.cos(c.cruiserAngle) * c.cruiserSpeed,
        vy: Math.sin(c.cruiserAngle) * c.cruiserSpeed,
        angle: c.cruiserAngle,
        angularVel: 0,
        length: 66,
        width: 34,
        mass: 1.45,
        stationary: c.cruiserSpeed < 6,
        writeBack: (nx, ny, nvx, nvy) => {
          c.cruiserX = nx;
          c.cruiserY = ny;
          c.cruiserSpeed = Math.hypot(nvx, nvy);
        },
      });
    }

    for (let i = 0; i < this.pedHitIncidents.length; i++) {
      const h = this.pedHitIncidents[i];
      if (!within(h.policeCruiserX, h.policeCruiserY)) continue;
      out.push({
        id: `npc_pedhit_cruiser_${h.id}`,
        category: 'event',
        x: h.policeCruiserX,
        y: h.policeCruiserY,
        vx: Math.cos(h.policeCruiserAngle) * h.policeCruiserSpeed,
        vy: Math.sin(h.policeCruiserAngle) * h.policeCruiserSpeed,
        angle: h.policeCruiserAngle,
        angularVel: 0,
        length: 66,
        width: 34,
        mass: 1.4,
        stationary: h.policeCruiserSpeed < 6,
        writeBack: (nx, ny, nvx, nvy) => {
          h.policeCruiserX = nx;
          h.policeCruiserY = ny;
          h.policeCruiserSpeed = Math.hypot(nvx, nvy);
        },
      });
    }

    for (let i = 0; i < this.ambientPatrolCars.length; i++) {
      const p = this.ambientPatrolCars[i];
      if (!within(p.x, p.y)) continue;
      out.push({
        id: `npc_patrol_cruiser_${p.id}`,
        category: 'event',
        x: p.x,
        y: p.y,
        vx: Math.cos(p.angle) * p.speed,
        vy: Math.sin(p.angle) * p.speed,
        angle: p.angle,
        angularVel: 0,
        length: 66,
        width: 34,
        mass: 1.35,
        stationary: p.speed < 6,
        writeBack: (nx, ny, nvx, nvy) => {
          p.x = nx;
          p.y = ny;
          p.speed = Math.hypot(nvx, nvy);
        },
      });
    }
  }

  /**
   * Picks and removes the closest ambient patrolling Met cruiser within `maxDist` of (x, y)
   * so patrolling cars naturally divert onto nearby hit-and-runs, questioning scenes, and brawls!
   */
  private claimNearestAmbientPatrolCar(
    x: number,
    y: number,
    maxDist = 1100
  ): { x: number; y: number; angle: number } | null {
    let bestIdx = -1;
    let bestDist = maxDist;
    for (let i = 0; i < this.ambientPatrolCars.length; i++) {
      const pc = this.ambientPatrolCars[i];
      const d = Math.hypot(pc.x - x, pc.y - y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const claimed = this.ambientPatrolCars.splice(bestIdx, 1)[0];
      return { x: claimed.x, y: claimed.y, angle: claimed.angle };
    }
    return null;
  }

  /**
   * Called when two AI vehicles (cars or mopeds) collide at significant speed.
   * Stops both vehicles, spawns articulated drivers, and rolls 60% Exchange Details vs 40% Road-Rage Fight.
   */
  public triggerVehicleCrash(
    va: TrafficVehicle,
    vb: TrafficVehicle,
    impactSpeed: number,
    simTime: number,
    forcedOutcomeRoll?: number,
    forcedWeaponRoll?: number
  ): AiCrashIncident | null {
    if (impactSpeed < 64) return null;
    if (this.crashIncidents.length >= 2) return null;
    if ((va.incidentLockTimer ?? 0) > 0 || (vb.incidentLockTimer ?? 0) > 0) return null;

    const cdA = this.crashCooldownByVehicle.get(va.id) ?? -99;
    const cdB = this.crashCooldownByVehicle.get(vb.id) ?? -99;
    if (simTime - cdA < 18 || simTime - cdB < 18) return null;

    this.crashCooldownByVehicle.set(va.id, simTime);
    this.crashCooldownByVehicle.set(vb.id, simTime);

    const outcomeRes = rollCrashIncidentOutcome(
      forcedOutcomeRoll ?? Math.random(),
      Math.random()
    );

    const midX = (va.x + vb.x) * 0.5;
    const midY = (va.y + vb.y) * 0.5;

    // Lock both vehicles cleanly with blinking hazard lights
    const lockSec = outcomeRes.kind === 'exchange_details' ? outcomeRes.exchangeDuration + 6.5 : 22;
    va.incidentLockTimer = lockSec;
    vb.incidentLockTimer = lockSec;
    va.speed = 0;
    vb.speed = 0;
    va.vx = 0;
    va.vy = 0;
    vb.vx = 0;
    vb.vy = 0;

    const exitOffsetA = va.width * 0.5 + 10;
    const exitOffsetB = vb.width * 0.5 + 10;
    const ax = va.x - Math.sin(va.angle) * exitOffsetA;
    const ay = va.y + Math.cos(va.angle) * exitOffsetA;
    const bx = vb.x + Math.sin(vb.angle) * exitOffsetB;
    const by = vb.y - Math.cos(vb.angle) * exitOffsetB;

    const id = this.nextId++;
    let weaponA: RoadRageWeapon | null = null;
    let weaponB: RoadRageWeapon | null = null;
    if (outcomeRes.kind === 'road_rage_fight') {
      weaponA = rollRoadRageWeapon(forcedWeaponRoll ?? Math.random(), Math.random());
      weaponB = rollRoadRageWeapon(Math.random(), Math.random());
    }

    const driverA: CrashDriverActor = {
      id: this.nextId++,
      vehicleId: va.id,
      homeX: ax,
      homeY: ay,
      x: ax,
      y: ay,
      angle: Math.atan2(midY - ay, midX - ax),
      hp: 85,
      maxHp: 85,
      ko: false,
      jacketColor: DRIVER_JACKETS[id % DRIVER_JACKETS.length],
      pantsColor: '#111827',
      skinTone: SKIN_TONES[id % SKIN_TONES.length],
      weapon: weaponA,
      phase: 0,
      swingTimer: 0,
      speechText:
        outcomeRes.kind === 'exchange_details'
          ? EXCHANGE_ARGUE_A[id % EXCHANGE_ARGUE_A.length]
          : RAGE_INSULT_A[id % RAGE_INSULT_A.length],
      speechTimer: 3.4,
      arrestState: 'none',
    };

    const driverB: CrashDriverActor = {
      id: this.nextId++,
      vehicleId: vb.id,
      homeX: bx,
      homeY: by,
      x: bx,
      y: by,
      angle: Math.atan2(midY - by, midX - bx),
      hp: 85,
      maxHp: 85,
      ko: false,
      jacketColor: DRIVER_JACKETS[(id + 2) % DRIVER_JACKETS.length],
      pantsColor: '#1f2937',
      skinTone: SKIN_TONES[(id + 3) % SKIN_TONES.length],
      weapon: weaponB,
      phase: 1.4,
      swingTimer: 0,
      speechText:
        outcomeRes.kind === 'exchange_details'
          ? EXCHANGE_ARGUE_B[id % EXCHANGE_ARGUE_B.length]
          : RAGE_INSULT_B[id % RAGE_INSULT_B.length],
      speechTimer: 3.6,
      arrestState: 'none',
    };

    const incident: AiCrashIncident = {
      id,
      x: midX,
      y: midY,
      vehicleAId: va.id,
      vehicleBId: vb.id,
      outcome: outcomeRes.kind,
      stage: 'exiting',
      timer: 0,
      exchangeDuration: outcomeRes.exchangeDuration,
      phoneFlashTimer: 0,
      drivers: [driverA, driverB],
      policeReported: false,
    };

    this.crashIncidents.push(incident);
    return incident;
  }

  /**
   * Called when an AI car or moped knocks down a pedestrian above 8 mph (~42 px/s).
   * - ~50% Hit-and-Run Police Chase: driver panics ("Nah I'm not getting nicked!") & speeds away,
   *   immediately alerting patrolling Met Police cars to turn on sirens/lights and actively chase,
   *   box in, open doors on both cars, and arrest the fleeing driver.
   * - ~50% Stop & Police Questioning + UK Ambulance Pickup: car stops with hazards flashing,
   *   driver door swings open, driver exits ("Oh no, I didn't see him!"), Met Police cruiser pulls up
   *   with blue strobes to question the driver ("Stay right here, we're taking details"), AND the boxy
   *   orange-and-yellow UK ambulance rolls up to load the injured pedestrian.
   */
  public handleAiVehicleHitPedestrian(
    vehicle: TrafficVehicle,
    ped: Pedestrian,
    simTime: number,
    map: MapData,
    callbacks?: NpcCrimeCallbacks,
    forcedRoll?: number
  ): PedHitReactionKind {
    const last = this.pedHitCooldownByVehicle.get(vehicle.id) ?? -99;
    if (simTime - last < 6.0) return 'stop_and_check';
    this.pedHitCooldownByVehicle.set(vehicle.id, simTime);

    const reaction = rollPedestrianHitReaction(forcedRoll ?? Math.random());
    if (reaction === 'hit_and_run') {
      vehicle.hitAndRunTimer = 26.0;
      vehicle.panicTimer = 14.0;
      vehicle.roadRageText = "Nah I'm not getting nicked!";
      vehicle.roadRageTimer = 3.2;
      this.totalHitAndRunsReported++;

      // Launch active Hit-and-Run Police Chase with a patrolling or nearby Met cruiser!
      if (this.hitAndRunChases.length < 2) {
        const claimed = this.claimNearestAmbientPatrolCar(vehicle.x, vehicle.y, 1250);
        const backAng = vehicle.angle + Math.PI;
        const spawnX = claimed
          ? claimed.x
          : clamp(vehicle.x + Math.cos(backAng) * 280, 220, map.worldSize - 220);
        const spawnY = claimed
          ? claimed.y
          : clamp(vehicle.y + Math.sin(backAng) * 280, 220, map.worldSize - 220);
        const startAng = claimed
          ? claimed.angle
          : Math.atan2(vehicle.y - spawnY, vehicle.x - spawnX);

        const chaseId = this.nextId++;
        this.hitAndRunChases.push({
          id: chaseId,
          fleeingVehicleId: vehicle.id,
          cruiserX: spawnX,
          cruiserY: spawnY,
          cruiserAngle: startAng,
          cruiserSpeed: 245,
          sirenPhase: 0,
          leftDoorOpen: 0,
          rightDoorOpen: 0,
          rearLeftDoorOpen: 0,
          rearRightDoorOpen: 0,
          stage: 'chasing',
          stageTimer: 0,
          age: 0,
          officers: [],
          driverX: vehicle.x,
          driverY: vehicle.y,
          driverAngle: vehicle.angle,
          driverPhase: 0,
          driverSkin: SKIN_TONES[chaseId % SKIN_TONES.length],
          driverJacket: DRIVER_JACKETS[chaseId % DRIVER_JACKETS.length],
          driverState: 'in_car',
          driverSpeech: "Nah I'm not getting nicked!",
          departAngle: startAng + Math.PI * 0.45,
        });
        callbacks?.onPlaySirenPulse?.(spawnX, spawnY);
      }

      // Also dispatch UK ambulance for the struck pedestrian!
      callbacks?.onDispatchAmbulance?.(ped.x, ped.y, ped.skinTone, ped.jacketColor);
      return 'hit_and_run';
    }

    // ~50% Stop & Police Questioning + UK Ambulance Pickup!
    vehicle.checkingPedTimer = 14.0;
    vehicle.incidentLockTimer = Math.max(vehicle.incidentLockTimer ?? 0, 14.0);
    vehicle.speed = 0;
    vehicle.vx = 0;
    vehicle.vy = 0;
    vehicle.roadRageText = "Oh no, I didn't see him!";
    vehicle.roadRageTimer = 3.0;

    // Immediately dispatch boxy orange-and-yellow UK ambulance along road network!
    callbacks?.onDispatchAmbulance?.(ped.x, ped.y, ped.skinTone, ped.jacketColor);

    if (this.pedHitIncidents.length < 3) {
      const id = this.nextId++;
      const exitX = vehicle.x - Math.sin(vehicle.angle) * (vehicle.width * 0.5 + 10);
      const exitY = vehicle.y + Math.cos(vehicle.angle) * (vehicle.width * 0.5 + 10);

      const claimed = this.claimNearestAmbientPatrolCar(vehicle.x, vehicle.y, 1150);
      const approachAng = ((id * 1.35) % (Math.PI * 2));
      const pCruiserX = claimed
        ? claimed.x
        : clamp(vehicle.x + Math.cos(approachAng) * 320, 220, map.worldSize - 220);
      const pCruiserY = claimed
        ? claimed.y
        : clamp(vehicle.y + Math.sin(approachAng) * 320, 220, map.worldSize - 220);
      const pCruiserAng = claimed
        ? claimed.angle
        : Math.atan2(vehicle.y - pCruiserY, vehicle.x - pCruiserX);

      this.pedHitIncidents.push({
        id,
        vehicleId: vehicle.id,
        pedX: ped.x,
        pedY: ped.y,
        driverX: exitX,
        driverY: exitY,
        vehicleX: exitX,
        vehicleY: exitY,
        angle: Math.atan2(ped.y - exitY, ped.x - exitX),
        stage: 'walking_to_ped',
        timer: 0,
        jacketColor: DRIVER_JACKETS[id % DRIVER_JACKETS.length],
        skinTone: SKIN_TONES[(id + 1) % SKIN_TONES.length],
        speechText: "Oh no, I didn't see him!",
        phase: 0,
        policeCruiserX: pCruiserX,
        policeCruiserY: pCruiserY,
        policeCruiserAngle: pCruiserAng,
        policeCruiserSpeed: 210,
        policeSirenPhase: 0,
        policeLeftDoorOpen: 0,
        policeRightDoorOpen: 0,
        policeArrived: false,
        policeDeparting: false,
        officerX: pCruiserX,
        officerY: pCruiserY,
        officerAngle: pCruiserAng,
        officerPhase: 0,
        officerOut: false,
        officerSpeechText: "Stay right here, we're taking details",
        ambulanceDispatched: true,
      });
      callbacks?.onPlaySirenPulse?.(pCruiserX, pCruiserY);
    }
    return 'stop_and_check';
  }

  /**
   * Dispatches a Met Police patrol cruiser & officers to arrest offending NPCs, civilian drivers,
   * UC/crash brawlers, or live B-Block gang enemies.
   */
  public reportCrime(
    alert: NpcCrimeAlert,
    map: MapData,
    footEnemies: FootEnemy[],
    callbacks?: NpcCrimeCallbacks,
    forcedBehaviorRoll?: number
  ): PoliceNpcArrestResponse | null {
    // Avoid duplicating police responses to the same spot within 220px
    for (let i = 0; i < this.arrestResponses.length; i++) {
      const r = this.arrestResponses[i];
      if (Math.hypot(r.targetX - alert.x, r.targetY - alert.y) < 220 && r.stage !== 'departing') {
        return r;
      }
    }
    if (this.arrestResponses.length >= 2) return null;

    // Pick a clean nearby road approach spawn ~340..460px from the crime scene
    const spawnAngle = ((this.nextId * 1.45) % (Math.PI * 2));
    const spawnDist = 380;
    const cruiserX = clamp(alert.x + Math.cos(spawnAngle) * spawnDist, 240, map.worldSize - 240);
    const cruiserY = clamp(alert.y + Math.sin(spawnAngle) * spawnDist, 240, map.worldSize - 240);
    const approachAng = Math.atan2(alert.y - cruiserY, alert.x - cruiserX);

    const suspects: NpcArrestSuspect[] = [];

    // 1. Link crash-brawl drivers if this alert came from an active road-rage fight
    if (alert.linkedIncidentId !== undefined) {
      const inc = this.crashIncidents.find((c) => c.id === alert.linkedIncidentId);
      if (inc) {
        for (let d = 0; d < inc.drivers.length; d++) {
          const drv = inc.drivers[d];
          if (drv.ko) continue;
          const beh = rollNpcArrestBehavior(
            false,
            drv.weapon !== null,
            forcedBehaviorRoll ?? Math.random()
          );
          suspects.push({
            id: this.nextId++,
            x: drv.x,
            y: drv.y,
            angle: drv.angle,
            hp: drv.hp,
            jacketColor: drv.jacketColor,
            skinTone: drv.skinTone,
            hasWeapon: drv.weapon !== null,
            weapon: drv.weapon,
            isGangRival: false,
            behavior: beh,
            arrestState: 'active',
            phase: drv.phase,
            speechText: beh === 'resist' ? 'Get off me!' : 'Alright, hands up!',
            speechTimer: 0,
            linkedCrashDriver: drv,
          });
        }
      }
    }

    // 2. Link live gang FootEnemy near the crime scene (for rival fights/shootings)
    if (suspects.length === 0 && (alert.linkedEnemyId !== undefined || alert.isGangRival)) {
      const enemy =
        footEnemies.find((e) => e.id === alert.linkedEnemyId && e.koTimer <= 0 && e.hp > 0) ??
        footEnemies.find(
          (e) =>
            e.kind === 'rival' &&
            e.koTimer <= 0 &&
            e.hp > 0 &&
            (!e.arrestState || e.arrestState === 'none') &&
            Math.hypot(e.x - alert.x, e.y - alert.y) < 220
        );
      if (enemy) {
        const hasWep = enemy.weapon !== 'fists' || Boolean(enemy.isGunman || enemy.isShotgunner);
        const beh = rollNpcArrestBehavior(true, hasWep, forcedBehaviorRoll ?? Math.random());
        enemy.resistingArrest = beh === 'resist';
        suspects.push({
          id: this.nextId++,
          x: enemy.x,
          y: enemy.y,
          angle: enemy.angle,
          hp: enemy.hp,
          jacketColor: enemy.outfitColor,
          skinTone: '#6f4222',
          hasWeapon: hasWep,
          weapon: enemy.isGunman || enemy.isShotgunner ? 'gun' : enemy.weapon !== 'fists' ? 'knife' : null,
          isGangRival: true,
          behavior: beh,
          arrestState: 'active',
          phase: 0,
          speechText: beh === 'resist' ? 'F*ck the feds! Run!' : 'Alright guv, I’m dropping it!',
          speechTimer: 0,
          linkedEnemyId: enemy.id,
        });
      }
    }

    // 3. Fallback suspect for street/UC/hit-and-run crimes so officers always perform a real visible arrest!
    if (suspects.length === 0) {
      const beh = rollNpcArrestBehavior(
        Boolean(alert.isGangRival),
        Boolean(alert.hasWeapon),
        forcedBehaviorRoll ?? Math.random()
      );
      suspects.push({
        id: this.nextId++,
        x: alert.x + 12,
        y: alert.y - 6,
        angle: approachAng + Math.PI,
        hp: 75,
        jacketColor: alert.isGangRival ? '#18181b' : '#334155',
        skinTone: SKIN_TONES[this.nextId % SKIN_TONES.length],
        hasWeapon: Boolean(alert.hasWeapon),
        weapon: alert.hasWeapon ? 'bat' : null,
        isGangRival: Boolean(alert.isGangRival),
        behavior: beh,
        arrestState: 'active',
        phase: 0,
        speechText: beh === 'resist' ? 'You ain’t nicking me!' : 'Don’t tase me, hands up!',
        speechTimer: 0,
      });
    }

    const claimed = this.claimNearestAmbientPatrolCar(alert.x, alert.y, 1100);
    const finalCruiserX = claimed ? claimed.x : cruiserX;
    const finalCruiserY = claimed ? claimed.y : cruiserY;
    const finalApproachAng = claimed ? claimed.angle : approachAng;

    const response: PoliceNpcArrestResponse = {
      id: this.nextId++,
      crimeKind: alert.kind,
      targetX: alert.x,
      targetY: alert.y,
      cruiserX: finalCruiserX,
      cruiserY: finalCruiserY,
      cruiserAngle: finalApproachAng,
      cruiserSpeed: 235,
      sirenPhase: 0,
      leftDoorOpen: 0,
      rightDoorOpen: 0,
      rearLeftDoorOpen: 0,
      rearRightDoorOpen: 0,
      stage: 'responding',
      stageTimer: 0,
      officers: [],
      suspects,
      departAngle: finalApproachAng + Math.PI * 0.5,
      age: 0,
    };

    this.arrestResponses.push(response);
    callbacks?.onPlaySirenPulse?.(finalCruiserX, finalCruiserY);
    return response;
  }

  public update(
    dt: number,
    simTime: number,
    traffic: TrafficVehicle[],
    footEnemies: FootEnemy[],
    map: MapData,
    callbacks?: NpcCrimeCallbacks,
    focusX?: number,
    focusY?: number
  ): void {
    const vehicleById = new Map<number, TrafficVehicle>();
    for (let i = 0; i < traffic.length; i++) {
      vehicleById.set(traffic[i].id, traffic[i]);
    }
    const viaductPiers = getViaductPierRects(map.viaduct, map.worldSize);
    const activeFocusX = focusX ?? map.worldSize * 0.5;
    const activeFocusY = focusY ?? map.worldSize * 0.5;

    // 0. Maintain & drive 3–5 Ambient Met Police Patrol Cars + 1–2 Met Police Cyclists (even at 0★!)
    this.updateAmbientPolicePatrols(dt, simTime, activeFocusX, activeFocusY, map, viaductPiers, traffic);

    // 1. Update AI Vehicle Crash Incidents (Exchange Details 60% vs Road-Rage Fight 40%)
    for (let i = this.crashIncidents.length - 1; i >= 0; i--) {
      const inc = this.crashIncidents[i];
      inc.timer += dt;
      if (inc.phoneFlashTimer > 0) inc.phoneFlashTimer = Math.max(0, inc.phoneFlashTimer - dt);

      const va = vehicleById.get(inc.vehicleAId);
      const vb = vehicleById.get(inc.vehicleBId);
      const [dA, dB] = inc.drivers;

      // Keep vehicles stopped while drivers are outside & swing driver doors smoothly open/closed over 0.25s
      const wantDoorOpen = inc.stage !== 'resolved' && !(inc.stage === 'returning' && inc.timer > 2.4) ? 1 : 0;
      if (inc.stage !== 'resolved') {
        if (va) {
          va.incidentLockTimer = Math.max(va.incidentLockTimer ?? 0, 1.0);
          va.speed = 0;
          va.vx = 0;
          va.vy = 0;
          va.leftDoorOpen = stepDoorOpenValue(va.leftDoorOpen, wantDoorOpen, dt);
        }
        if (vb) {
          vb.incidentLockTimer = Math.max(vb.incidentLockTimer ?? 0, 1.0);
          vb.speed = 0;
          vb.vx = 0;
          vb.vy = 0;
          vb.rightDoorOpen = stepDoorOpenValue(vb.rightDoorOpen, wantDoorOpen, dt);
        }
      }

      for (let k = 0; k < 2; k++) {
        const drv = inc.drivers[k];
        if (drv.speechTimer > 0) drv.speechTimer = Math.max(0, drv.speechTimer - dt);
        if (drv.swingTimer > 0) drv.swingTimer = Math.max(0, drv.swingTimer - dt);
      }

      if (inc.stage === 'exiting') {
        // Walk both drivers toward crash midpoint
        const targetAx = inc.x - 16;
        const targetAy = inc.y;
        const targetBx = inc.x + 16;
        const targetBy = inc.y;
        const arrivedA = this.stepWalkActor(dA, targetAx, targetAy, 64, dt);
        const arrivedB = this.stepWalkActor(dB, targetBx, targetBy, 64, dt);
        if ((arrivedA && arrivedB) || inc.timer >= 2.2) {
          inc.stage = inc.outcome === 'exchange_details' ? 'arguing' : 'fighting';
          inc.timer = 0;
          dA.angle = Math.atan2(dB.y - dA.y, dB.x - dA.x);
          dB.angle = Math.atan2(dA.y - dB.y, dA.x - dB.x);
          if (inc.stage === 'fighting') {
            dA.speechText = dA.weapon ? `Catch this ${dA.weapon}!!` : 'Are you blind?! Pay for that!';
            dB.speechText = dB.weapon ? 'Try me then bruv!!' : 'Pay for that right now!';
            dA.speechTimer = 3.2;
            dB.speechTimer = 3.2;
          }
        }
      } else if (inc.stage === 'arguing') {
        // Brief argument (1.8s) before phone photo & insurance note-taking (6–8s)
        dA.phase += dt * 4.5;
        dB.phase += dt * 4.5;
        if (inc.timer >= 1.8) {
          inc.stage = 'exchanging';
          inc.timer = 0;
          dA.speechText = 'Taking photos of the damage...';
          dB.speechText = 'Writing down your reg & policy...';
          dA.speechTimer = inc.exchangeDuration;
          dB.speechTimer = inc.exchangeDuration;
          inc.phoneFlashTimer = 0.25;
        }
      } else if (inc.stage === 'exchanging') {
        dA.phase += dt * 2.5;
        dB.phase += dt * 2.5;
        // Periodic phone camera flash while photographing bumper
        if (Math.floor(inc.timer * 1.4) !== Math.floor((inc.timer - dt) * 1.4)) {
          inc.phoneFlashTimer = 0.2;
        }
        if (inc.timer >= inc.exchangeDuration) {
          inc.stage = 'returning';
          inc.timer = 0;
          dA.speechText = 'Insurance will sort it.';
          dB.speechText = 'Safe, watch yourself next time.';
          dA.speechTimer = 2.0;
          dB.speechTimer = 2.0;
        }
      } else if (inc.stage === 'fighting') {
        // Report road-rage brawl to Met Police after 1.6s so a patrol cruiser rolls up!
        if (!inc.policeReported && inc.timer >= 1.6) {
          inc.policeReported = true;
          this.reportCrime(
            {
              kind: dA.weapon || dB.weapon ? 'weapon_pull' : 'crash_brawl',
              x: inc.x,
              y: inc.y,
              hasWeapon: Boolean(dA.weapon || dB.weapon),
              isGangRival: false,
              linkedIncidentId: inc.id,
            },
            map,
            footEnemies,
            callbacks
          );
        }

        // Pause brawl if police already put them under arrest
        if (dA.arrestState !== 'none' || dB.arrestState !== 'none') {
          if (dA.arrestState === 'in_cruiser' || dB.arrestState === 'in_cruiser') {
            inc.stage = 'resolved';
          }
        } else if (!dA.ko && !dB.ko) {
          // Active fistfight / melee weapon exchange
          const dist = Math.hypot(dB.x - dA.x, dB.y - dA.y);
          dA.angle = Math.atan2(dB.y - dA.y, dB.x - dA.x);
          dB.angle = Math.atan2(dA.y - dB.y, dA.x - dB.x);
          if (dist > 24) {
            this.stepWalkActor(dA, dB.x, dB.y, 72, dt);
            this.stepWalkActor(dB, dA.x, dA.y, 72, dt);
          } else {
            dA.phase += dt * 9.5;
            dB.phase += dt * 9.5;
            if (dA.swingTimer <= 0) {
              dA.swingTimer = 0.85 + ((inc.id % 3) * 0.12);
              const dmg = dA.weapon ? 24 : 14;
              dB.hp = Math.max(0, dB.hp - dmg);
              callbacks?.onPlayImpactSound?.(dB.x, dB.y, Boolean(dA.weapon));
              if (dB.hp <= 0) {
                dB.ko = true;
                dA.speechText = 'Stay down mate!';
                dA.speechTimer = 2.6;
                inc.stage = 'returning';
                inc.timer = 0;
              }
            } else if (dB.swingTimer <= 0) {
              dB.swingTimer = 0.92;
              const dmg = dB.weapon ? 24 : 14;
              dA.hp = Math.max(0, dA.hp - dmg);
              callbacks?.onPlayImpactSound?.(dA.x, dA.y, Boolean(dB.weapon));
              if (dA.hp <= 0) {
                dA.ko = true;
                dB.speechText = 'Told you not to test me!';
                dB.speechTimer = 2.6;
                inc.stage = 'returning';
                inc.timer = 0;
              }
            }
          }
        } else if (inc.timer > 18) {
          inc.stage = 'returning';
          inc.timer = 0;
        }
      } else if (inc.stage === 'returning') {
        const retA = dA.ko || dA.arrestState !== 'none' || this.stepWalkActor(dA, dA.homeX, dA.homeY, 68, dt);
        const retB = dB.ko || dB.arrestState !== 'none' || this.stepWalkActor(dB, dB.homeX, dB.homeY, 68, dt);
        if ((retA && retB) || inc.timer >= 3.2) {
          inc.stage = 'resolved';
        }
      }

      if (inc.stage === 'resolved') {
        if (va) {
          va.incidentLockTimer = 0;
          va.crashedTimer = 0;
        }
        if (vb) {
          vb.incidentLockTimer = 0;
          vb.crashedTimer = 0;
        }
        this.crashIncidents.splice(i, 1);
      }
    }

    // 2. Update Pedestrian Stop-and-Check + Met Police Questioning Incidents
    for (let i = this.pedHitIncidents.length - 1; i >= 0; i--) {
      const h = this.pedHitIncidents[i];
      h.timer += dt;
      h.policeSirenPhase += dt * 11;
      const v = vehicleById.get(h.vehicleId);
      if (v && h.stage !== 'done') {
        v.checkingPedTimer = Math.max(v.checkingPedTimer ?? 0, 0.8);
        v.incidentLockTimer = Math.max(v.incidentLockTimer ?? 0, 0.8);
        v.speed = 0;
        v.leftDoorOpen = stepDoorOpenValue(v.leftDoorOpen, h.stage === 'returning' && h.timer > 1.8 ? 0 : 1, dt);
      }

      // Drive responding Met Police cruiser smoothly up to the pedestrian hit scene
      if (!h.policeArrived && !h.policeDeparting) {
        const stopX = h.vehicleX + 58;
        const stopY = h.vehicleY + 26;
        const pdx = stopX - h.policeCruiserX;
        const pdy = stopY - h.policeCruiserY;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist > 44) {
          const desiredAng = Math.atan2(pdy, pdx);
          h.policeCruiserAngle += normalizeAngle(desiredAng - h.policeCruiserAngle) * Math.min(1, dt * 4.5);
          h.policeCruiserSpeed = pdist < 130 ? 95 : 215;
          h.policeCruiserX += Math.cos(h.policeCruiserAngle) * h.policeCruiserSpeed * dt;
          h.policeCruiserY += Math.sin(h.policeCruiserAngle) * h.policeCruiserSpeed * dt;
          const pBody = {
            x: h.policeCruiserX,
            y: h.policeCruiserY,
            vx: Math.cos(h.policeCruiserAngle) * h.policeCruiserSpeed,
            vy: Math.sin(h.policeCruiserAngle) * h.policeCruiserSpeed,
            angle: h.policeCruiserAngle,
            length: 66,
            width: 34,
            collisionRadius: 21,
          };
          resolveVehicleWallCollision(pBody, map, viaductPiers);
          h.policeCruiserX = pBody.x;
          h.policeCruiserY = pBody.y;
        } else {
          h.policeArrived = true;
          h.policeCruiserSpeed = 0;
          h.officerOut = true;
          h.officerX = h.policeCruiserX - Math.sin(h.policeCruiserAngle) * 22;
          h.officerY = h.policeCruiserY + Math.cos(h.policeCruiserAngle) * 22;
          h.officerAngle = Math.atan2(h.driverY - h.officerY, h.driverX - h.officerX);
          h.officerSpeechText = "Stay right here, we're taking details";
        }
      }

      // Smoothly swing cruiser doors open when officer steps out to question, then shut before departing
      const wantCruiserDoor = h.policeArrived && !h.policeDeparting ? 1 : 0;
      h.policeLeftDoorOpen = stepDoorOpenValue(h.policeLeftDoorOpen, wantCruiserDoor, dt);
      h.policeRightDoorOpen = stepDoorOpenValue(h.policeRightDoorOpen, wantCruiserDoor * 0.65, dt);

      if (h.officerOut && !h.policeDeparting) {
        // Walk officer right up beside the panicked driver to take details
        this.stepWalkActor(
          {
            get x() { return h.officerX; },
            set x(val: number) { h.officerX = val; },
            get y() { return h.officerY; },
            set y(val: number) { h.officerY = val; },
            get angle() { return h.officerAngle; },
            set angle(val: number) { h.officerAngle = val; },
            get phase() { return h.officerPhase; },
            set phase(val: number) { h.officerPhase = val; },
          },
          h.driverX + 18,
          h.driverY + 8,
          72,
          dt
        );
        h.officerAngle = Math.atan2(h.driverY - h.officerY, h.driverX - h.officerX);
      }

      if (h.stage === 'walking_to_ped') {
        const dx = h.pedX - h.driverX;
        const dy = h.pedY - h.driverY;
        const dist = Math.hypot(dx, dy);
        if (dist > 18 && h.timer < 2.2) {
          h.angle = Math.atan2(dy, dx);
          h.driverX += (dx / dist) * 74 * dt;
          h.driverY += (dy / dist) * 74 * dt;
          h.phase += dt * 8;
        } else {
          h.stage = 'checking';
          h.timer = 0;
          h.speechText = "Oh no, I didn't see him!";
        }
      } else if (h.stage === 'checking') {
        h.phase += dt * 2.5;
        if (h.timer >= 2.8 || h.policeArrived) {
          h.stage = 'police_questioning';
          h.timer = 0;
          h.speechText = 'I braked as hard as I could, officer!';
        }
      } else if (h.stage === 'police_questioning') {
        h.phase += dt * 2.0;
        if (h.officerOut) {
          h.angle = Math.atan2(h.officerY - h.driverY, h.officerX - h.driverX);
        }
        if (h.timer >= 5.2) {
          h.stage = 'returning';
          h.timer = 0;
          h.speechText = 'Ambulance is on the way!';
          h.policeDeparting = true;
          h.officerOut = false;
        }
      } else if (h.stage === 'returning') {
        const dx = h.vehicleX - h.driverX;
        const dy = h.vehicleY - h.driverY;
        const dist = Math.hypot(dx, dy);
        if (dist > 10 && h.timer < 2.4) {
          h.angle = Math.atan2(dy, dx);
          h.driverX += (dx / dist) * 70 * dt;
          h.driverY += (dy / dist) * 70 * dt;
          h.phase += dt * 7;
        } else {
          h.stage = 'done';
        }
      }

      if (h.stage === 'done') {
        if (v) {
          v.checkingPedTimer = 0;
          v.incidentLockTimer = 0;
          v.leftDoorOpen = 0;
        }
        this.pedHitIncidents.splice(i, 1);
      }
    }

    // 2b. Update Active Hit-and-Run Police Chases (Pursuit along roads -> Box-in -> Doors open -> Arrest!)
    for (let i = this.hitAndRunChases.length - 1; i >= 0; i--) {
      const ch = this.hitAndRunChases[i];
      ch.age += dt;
      ch.stageTimer += dt;
      ch.sirenPhase += dt * 12;

      const fleeing = vehicleById.get(ch.fleeingVehicleId);

      // Smooth 0.25s door swing animation for Met cruiser
      const frontOpen = ch.stage === 'arresting' || ch.stage === 'escorting' || ch.stage === 'boarding' ? 1 : 0;
      const rearOpen = ch.stage === 'escorting' ? 1 : 0;
      ch.leftDoorOpen = stepDoorOpenValue(ch.leftDoorOpen, frontOpen, dt);
      ch.rightDoorOpen = stepDoorOpenValue(ch.rightDoorOpen, frontOpen, dt);
      ch.rearLeftDoorOpen = stepDoorOpenValue(ch.rearLeftDoorOpen, rearOpen, dt);
      ch.rearRightDoorOpen = stepDoorOpenValue(ch.rearRightDoorOpen, 0, dt);

      if (ch.stage === 'chasing') {
        if (!fleeing || fleeing.hp <= 0 || ch.age > 24) {
          ch.stage = 'departing';
          ch.stageTimer = 0;
        } else {
          fleeing.hitAndRunTimer = Math.max(fleeing.hitAndRunTimer ?? 0, 2.0);
          const dx = fleeing.x - ch.cruiserX;
          const dy = fleeing.y - ch.cruiserY;
          const dist = Math.hypot(dx, dy);

          // Active pursuit steering with forward wall sensors + solid building collision!
          let desiredAng = Math.atan2(dy, dx);
          const wallSense = senseForwardWalls(
            ch.cruiserX,
            ch.cruiserY,
            ch.cruiserAngle,
            66,
            34,
            ch.cruiserSpeed,
            map,
            viaductPiers
          );
          if (wallSense.steerAdjust !== 0) {
            desiredAng = ch.cruiserAngle + wallSense.steerAdjust * 0.95;
          }
          ch.cruiserAngle += normalizeAngle(desiredAng - ch.cruiserAngle) * Math.min(1, dt * 5.2);
          // Slightly faster than fleeing traffic so Met cruiser catches & boxes them in reliably
          const chaseSpd = clamp((fleeing.speed + 95) * wallSense.brakeFactor, 165, 315);
          ch.cruiserSpeed = chaseSpd;
          ch.cruiserX += Math.cos(ch.cruiserAngle) * ch.cruiserSpeed * dt;
          ch.cruiserY += Math.sin(ch.cruiserAngle) * ch.cruiserSpeed * dt;
          const colBody = {
            x: ch.cruiserX,
            y: ch.cruiserY,
            vx: Math.cos(ch.cruiserAngle) * ch.cruiserSpeed,
            vy: Math.sin(ch.cruiserAngle) * ch.cruiserSpeed,
            angle: ch.cruiserAngle,
            length: 66,
            width: 34,
            collisionRadius: 21,
          };
          resolveVehicleWallCollision(colBody, map, viaductPiers);
          ch.cruiserX = colBody.x;
          ch.cruiserY = colBody.y;

          if (dist < 68 || ch.stageTimer > 11.0) {
            // Box in the fleeing car!
            ch.stage = 'boxing_in';
            ch.stageTimer = 0;
            ch.cruiserSpeed = 0;
            fleeing.speed = 0;
            fleeing.vx = 0;
            fleeing.vy = 0;
            fleeing.incidentLockTimer = 14.0;
            fleeing.hitAndRunTimer = 0;
            fleeing.roadRageText = 'Alright! Stopping! Hands up!';
            fleeing.roadRageTimer = 2.8;
          }
        }
      } else if (ch.stage === 'boxing_in') {
        if (fleeing) {
          fleeing.speed = 0;
          fleeing.incidentLockTimer = Math.max(fleeing.incidentLockTimer ?? 0, 2.0);
          fleeing.leftDoorOpen = stepDoorOpenValue(fleeing.leftDoorOpen, 1, dt);
        }
        if (ch.stageTimer >= 0.45) {
          ch.stage = 'arresting';
          ch.stageTimer = 0;
          const fx = fleeing ? fleeing.x : ch.cruiserX + 52;
          const fy = fleeing ? fleeing.y : ch.cruiserY;
          const fa = fleeing ? fleeing.angle : ch.cruiserAngle;
          ch.driverX = fx - Math.sin(fa) * 20;
          ch.driverY = fy + Math.cos(fa) * 20;
          ch.driverAngle = Math.atan2(ch.cruiserY - ch.driverY, ch.cruiserX - ch.driverX);
          ch.driverState = 'hands_up';
          ch.driverSpeech = 'Alright, I panicked! Hands up!';

          const off1X = ch.cruiserX - Math.sin(ch.cruiserAngle) * 22;
          const off1Y = ch.cruiserY + Math.cos(ch.cruiserAngle) * 22;
          const off2X = ch.cruiserX + Math.sin(ch.cruiserAngle) * 22;
          const off2Y = ch.cruiserY - Math.cos(ch.cruiserAngle) * 22;
          ch.officers = [
            {
              id: this.nextId++,
              x: off1X,
              y: off1Y,
              angle: ch.cruiserAngle,
              phase: 0,
              taserFlashTimer: 0,
              speechText: 'Met Police! Out of the car!',
              speechTimer: 3.0,
            },
            {
              id: this.nextId++,
              x: off2X,
              y: off2Y,
              angle: ch.cruiserAngle,
              phase: 1.1,
              taserFlashTimer: 0,
              speechText: 'Hit-and-run! You are nicked!',
              speechTimer: 2.8,
            },
          ];
        }
      } else if (ch.stage === 'arresting') {
        if (fleeing) {
          fleeing.speed = 0;
          fleeing.incidentLockTimer = Math.max(fleeing.incidentLockTimer ?? 0, 2.0);
          fleeing.leftDoorOpen = stepDoorOpenValue(fleeing.leftDoorOpen, 1, dt);
        }
        if (ch.officers[0]) {
          this.stepWalkActor(ch.officers[0], ch.driverX - 12, ch.driverY, 82, dt);
        }
        if (ch.officers[1]) {
          this.stepWalkActor(ch.officers[1], ch.driverX + 16, ch.driverY + 8, 76, dt);
        }
        if (ch.stageTimer >= 2.2) {
          ch.driverState = 'handcuffed';
          ch.stage = 'escorting';
          ch.stageTimer = 0;
          if (ch.officers[0]) {
            ch.officers[0].speechText = 'Into the back of the car!';
            ch.officers[0].speechTimer = 2.4;
          }
        }
      } else if (ch.stage === 'escorting') {
        if (fleeing) {
          fleeing.leftDoorOpen = stepDoorOpenValue(fleeing.leftDoorOpen, 0, dt);
        }
        const rearDoorX = ch.cruiserX - Math.cos(ch.cruiserAngle) * 14 - Math.sin(ch.cruiserAngle) * 20;
        const rearDoorY = ch.cruiserY - Math.sin(ch.cruiserAngle) * 14 + Math.cos(ch.cruiserAngle) * 20;
        const reached = this.stepWalkActor(
          {
            get x() { return ch.driverX; },
            set x(val: number) { ch.driverX = val; },
            get y() { return ch.driverY; },
            set y(val: number) { ch.driverY = val; },
            get angle() { return ch.driverAngle; },
            set angle(val: number) { ch.driverAngle = val; },
            get phase() { return ch.driverPhase; },
            set phase(val: number) { ch.driverPhase = val; },
          },
          rearDoorX,
          rearDoorY,
          66,
          dt
        );
        if (ch.officers[0]) {
          this.stepWalkActor(ch.officers[0], ch.driverX - 10, ch.driverY + 8, 72, dt);
        }
        if (reached || ch.stageTimer >= 4.0) {
          ch.driverState = 'in_cruiser';
          this.totalArrestsCompleted++;
          ch.stage = 'boarding';
          ch.stageTimer = 0;
        }
      } else if (ch.stage === 'boarding') {
        let allIn = true;
        for (let o = 0; o < ch.officers.length; o++) {
          if (!this.stepWalkActor(ch.officers[o], ch.cruiserX, ch.cruiserY, 76, dt)) {
            allIn = false;
          }
        }
        if (allIn || ch.stageTimer >= 1.6) {
          ch.officers = [];
          ch.stage = 'departing';
          ch.stageTimer = 0;
          if (fleeing) {
            fleeing.abandoned = true;
            fleeing.incidentLockTimer = 0;
            fleeing.leftDoorOpen = 0;
          }
        }
      } else if (ch.stage === 'departing') {
        ch.cruiserAngle += normalizeAngle(ch.departAngle - ch.cruiserAngle) * Math.min(1, dt * 3.0);
        ch.cruiserSpeed = Math.min(220, ch.cruiserSpeed + 180 * dt);
        ch.cruiserX += Math.cos(ch.cruiserAngle) * ch.cruiserSpeed * dt;
        ch.cruiserY += Math.sin(ch.cruiserAngle) * ch.cruiserSpeed * dt;
        if (ch.stageTimer >= 4.0 || ch.age >= 36) {
          this.hitAndRunChases.splice(i, 1);
        }
      }
    }

    // 3. Update Police NPC Arrest Sequences (All NPCs, drivers, brawlers & gang rivals!)
    for (let i = this.arrestResponses.length - 1; i >= 0; i--) {
      const resp = this.arrestResponses[i];
      resp.age += dt;
      resp.stageTimer += dt;
      resp.sirenPhase += dt * 11;

      // Smooth 0.25s hinged doors on responding Met Police cruiser
      const arrestFrontOpen =
        resp.stage === 'exiting' ||
        resp.stage === 'warning' ||
        resp.stage === 'pursuing_resister' ||
        resp.stage === 'cuffing' ||
        resp.stage === 'escorting' ||
        resp.stage === 'boarding'
          ? 1
          : 0;
      const arrestRearOpen = resp.stage === 'escorting' ? 1 : 0;
      resp.leftDoorOpen = stepDoorOpenValue(resp.leftDoorOpen, arrestFrontOpen, dt);
      resp.rightDoorOpen = stepDoorOpenValue(resp.rightDoorOpen, arrestFrontOpen, dt);
      resp.rearLeftDoorOpen = stepDoorOpenValue(resp.rearLeftDoorOpen, arrestRearOpen, dt);
      resp.rearRightDoorOpen = stepDoorOpenValue(resp.rearRightDoorOpen, 0, dt);

      // Sync linked FootEnemy positions while active
      for (let s = 0; s < resp.suspects.length; s++) {
        const susp = resp.suspects[s];
        if (susp.speechTimer > 0) susp.speechTimer = Math.max(0, susp.speechTimer - dt);
        if (susp.linkedEnemyId !== undefined) {
          const enemy = footEnemies.find((e) => e.id === susp.linkedEnemyId);
          if (enemy) {
            if (susp.arrestState === 'active') {
              susp.x = enemy.x;
              susp.y = enemy.y;
            } else if (susp.arrestState === 'in_cruiser') {
              enemy.arrestState = 'in_cruiser';
              enemy.koTimer = 0.05;
              enemy.hp = 0;
            } else {
              enemy.x = susp.x;
              enemy.y = susp.y;
              enemy.angle = susp.angle;
              enemy.vx = 0;
              enemy.vy = 0;
              enemy.arrestState =
                susp.arrestState === 'hands_up'
                  ? 'hands_up'
                  : susp.arrestState === 'handcuffed'
                  ? 'handcuffed'
                  : susp.arrestState === 'escorted'
                  ? 'escorted'
                  : 'none';
            }
          }
        }
        if (susp.linkedCrashDriver) {
          if (susp.arrestState !== 'active') {
            susp.linkedCrashDriver.x = susp.x;
            susp.linkedCrashDriver.y = susp.y;
            susp.linkedCrashDriver.arrestState =
              susp.arrestState === 'downed' ? 'handcuffed' : susp.arrestState;
          } else {
            susp.x = susp.linkedCrashDriver.x;
            susp.y = susp.linkedCrashDriver.y;
          }
        }
      }

      for (let o = 0; o < resp.officers.length; o++) {
        const off = resp.officers[o];
        if (off.speechTimer > 0) off.speechTimer = Math.max(0, off.speechTimer - dt);
        if (off.taserFlashTimer > 0) off.taserFlashTimer = Math.max(0, off.taserFlashTimer - dt);
      }

      const rearDoorX = resp.cruiserX - Math.cos(resp.cruiserAngle) * 14 - Math.sin(resp.cruiserAngle) * 20;
      const rearDoorY = resp.cruiserY - Math.sin(resp.cruiserAngle) * 14 + Math.cos(resp.cruiserAngle) * 20;

      if (resp.stage === 'responding') {
        const leadSuspect = resp.suspects[0];
        const aimX = leadSuspect ? leadSuspect.x : resp.targetX;
        const aimY = leadSuspect ? leadSuspect.y : resp.targetY;
        const dx = aimX - resp.cruiserX;
        const dy = aimY - resp.cruiserY;
        const dist = Math.hypot(dx, dy);
        if (dist > 78 && resp.stageTimer < 6.0) {
          const desiredAng = Math.atan2(dy, dx);
          resp.cruiserAngle += normalizeAngle(desiredAng - resp.cruiserAngle) * Math.min(1, dt * 4.5);
          const spd = dist < 140 ? 115 : 235;
          resp.cruiserSpeed = spd;
          resp.cruiserX += Math.cos(resp.cruiserAngle) * spd * dt;
          resp.cruiserY += Math.sin(resp.cruiserAngle) * spd * dt;
        } else {
          resp.cruiserSpeed = 0;
          resp.stage = 'exiting';
          resp.stageTimer = 0;
          // Spawn 2 articulated Met Police officers exiting both front doors
          const off1X = resp.cruiserX - Math.sin(resp.cruiserAngle) * 22;
          const off1Y = resp.cruiserY + Math.cos(resp.cruiserAngle) * 22;
          const off2X = resp.cruiserX + Math.sin(resp.cruiserAngle) * 22;
          const off2Y = resp.cruiserY - Math.cos(resp.cruiserAngle) * 22;
          resp.officers = [
            {
              id: this.nextId++,
              x: off1X,
              y: off1Y,
              angle: resp.cruiserAngle,
              phase: 0,
              taserFlashTimer: 0,
              speechText: 'Police! Hands up! Drop it!',
              speechTimer: 3.2,
            },
            {
              id: this.nextId++,
              x: off2X,
              y: off2Y,
              angle: resp.cruiserAngle,
              phase: 1.2,
              taserFlashTimer: 0,
              speechText: 'Met Police! Don’t move!',
              speechTimer: 2.8,
            },
          ];
        }
      } else if (resp.stage === 'exiting') {
        if (resp.stageTimer >= 0.6) {
          resp.stage = 'warning';
          resp.stageTimer = 0;
          const anyResisting = resp.suspects.some((s) => s.behavior === 'resist');
          for (let s = 0; s < resp.suspects.length; s++) {
            const susp = resp.suspects[s];
            susp.speechTimer = 2.8;
            if (susp.behavior === 'comply') {
              susp.arrestState = 'hands_up';
              susp.weapon = null;
              susp.speechText = 'Hands up! Don’t shoot!';
            } else {
              susp.speechText = susp.isGangRival ? 'F*ck the feds!!' : 'Get off me!!';
            }
          }
          if (anyResisting) {
            resp.stage = 'pursuing_resister';
            resp.stageTimer = 0;
            if (resp.officers[0]) {
              resp.officers[0].speechText = 'Suspect resisting! Taser deployed!';
              resp.officers[0].speechTimer = 2.8;
            }
          }
        }
      } else if (resp.stage === 'warning') {
        // Officers advance toward compliant suspects with hands raised
        const target = resp.suspects[0];
        if (target && resp.officers[0]) {
          this.stepWalkActor(resp.officers[0], target.x - 14, target.y, 78, dt);
          if (resp.officers[1]) {
            this.stepWalkActor(resp.officers[1], target.x + 18, target.y + 10, 74, dt);
          }
        }
        if (resp.stageTimer >= 1.5) {
          resp.stage = 'cuffing';
          resp.stageTimer = 0;
          for (let s = 0; s < resp.suspects.length; s++) {
            resp.suspects[s].arrestState = 'handcuffed';
          }
          if (resp.officers[0]) {
            resp.officers[0].speechText = 'You’re nicked. Hands behind your back.';
            resp.officers[0].speechTimer = 2.4;
          }
        }
      } else if (resp.stage === 'pursuing_resister') {
        // Resisting suspect runs/fights back while Met officers chase & execute a takedown
        let allSubdued = true;
        for (let s = 0; s < resp.suspects.length; s++) {
          const susp = resp.suspects[s];
          if (susp.behavior === 'comply') {
            susp.arrestState = 'hands_up';
            continue;
          }
          if (susp.arrestState !== 'downed' && susp.arrestState !== 'handcuffed') {
            allSubdued = false;
            // Flee away from cruiser / officer
            const awayAng = Math.atan2(susp.y - resp.cruiserY, susp.x - resp.cruiserX);
            susp.angle = awayAng;
            susp.x = clamp(susp.x + Math.cos(awayAng) * 86 * dt, 160, map.worldSize - 160);
            susp.y = clamp(susp.y + Math.sin(awayAng) * 86 * dt, 160, map.worldSize - 160);
            susp.phase += dt * 10;

            const off = resp.officers[s % resp.officers.length];
            if (off) {
              this.stepWalkActor(off, susp.x, susp.y, 132, dt);
              const dist = Math.hypot(off.x - susp.x, off.y - susp.y);
              if (dist < 68 && resp.stageTimer >= 1.2) {
                off.taserFlashTimer = 0.45;
                off.speechText = 'TASER! TASER! STAY DOWN!';
                off.speechTimer = 2.4;
                susp.arrestState = 'downed';
                susp.weapon = null;
                susp.speechText = 'AAARGH! ALRIGHT!';
                susp.speechTimer = 2.0;
                callbacks?.onPlayImpactSound?.(susp.x, susp.y, true);
              }
            }
          }
        }
        if (allSubdued || resp.stageTimer >= 4.2) {
          for (let s = 0; s < resp.suspects.length; s++) {
            resp.suspects[s].arrestState = 'handcuffed';
          }
          resp.stage = 'cuffing';
          resp.stageTimer = 0;
        }
      } else if (resp.stage === 'cuffing') {
        if (resp.stageTimer >= 1.4) {
          resp.stage = 'escorting';
          resp.stageTimer = 0;
          for (let s = 0; s < resp.suspects.length; s++) {
            resp.suspects[s].arrestState = 'escorted';
          }
          if (resp.officers[0]) {
            resp.officers[0].speechText = 'Into the back of the car.';
            resp.officers[0].speechTimer = 2.2;
          }
        }
      } else if (resp.stage === 'escorting') {
        // Walk handcuffed suspects cleanly to rear cruiser door with officers alongside
        let allBoarded = true;
        for (let s = 0; s < resp.suspects.length; s++) {
          const susp = resp.suspects[s];
          if (susp.arrestState === 'in_cruiser') continue;
          const reached = this.stepWalkActor(susp, rearDoorX, rearDoorY, 64, dt);
          const off = resp.officers[s % resp.officers.length];
          if (off) {
            this.stepWalkActor(off, susp.x - 10, susp.y + 8, 70, dt);
          }
          if (reached || resp.stageTimer >= 4.5) {
            susp.arrestState = 'in_cruiser';
            this.totalArrestsCompleted++;
          } else {
            allBoarded = false;
          }
        }
        if (allBoarded) {
          resp.stage = 'boarding';
          resp.stageTimer = 0;
        }
      } else if (resp.stage === 'boarding') {
        let allIn = true;
        for (let o = 0; o < resp.officers.length; o++) {
          const off = resp.officers[o];
          const reached = this.stepWalkActor(off, resp.cruiserX, resp.cruiserY, 76, dt);
          if (!reached) allIn = false;
        }
        if (allIn || resp.stageTimer >= 1.8) {
          resp.officers = [];
          resp.stage = 'departing';
          resp.stageTimer = 0;
        }
      } else if (resp.stage === 'departing') {
        resp.cruiserAngle += normalizeAngle(resp.departAngle - resp.cruiserAngle) * Math.min(1, dt * 3.0);
        resp.cruiserSpeed = Math.min(220, resp.cruiserSpeed + 180 * dt);
        resp.cruiserX += Math.cos(resp.cruiserAngle) * resp.cruiserSpeed * dt;
        resp.cruiserY += Math.sin(resp.cruiserAngle) * resp.cruiserSpeed * dt;
        if (resp.stageTimer >= 4.5 || resp.age >= 38) {
          this.arrestResponses.splice(i, 1);
        }
      }

      if (resp.age > 45 && resp.stage !== 'departing') {
        this.arrestResponses.splice(i, 1);
      }
    }
  }

  /**
   * Maintains 3–5 ambient Met Police patrol cruisers driving along UK left-hand roads
   * plus 1–2 Met Police cyclists with hi-vis cycle helmets patrolling High Street & estates
   * even when Devon has 0 Wanted Stars!
   */
  private updateAmbientPolicePatrols(
    dt: number,
    _simTime: number,
    focusX: number,
    focusY: number,
    map: MapData,
    viaductPiers: Array<{ x: number; y: number; w: number; h: number }>,
    traffic: TrafficVehicle[] = []
  ): void {
    const nodes = map.trafficNodes;
    if (!nodes || nodes.length === 0) return;

    // 1. Recycle patrol cars that drifted >1,900px away so 3–5 cruisers are always active nearby
    for (let i = this.ambientPatrolCars.length - 1; i >= 0; i--) {
      const pc = this.ambientPatrolCars[i];
      if (Math.hypot(pc.x - focusX, pc.y - focusY) > 1900) {
        this.ambientPatrolCars.splice(i, 1);
      }
    }

    // Spawn ambient Met Police cruisers up to TARGET_AMBIENT_PATROL_CARS (4) on nearby road nodes
    let spawnAttempts = 0;
    while (this.ambientPatrolCars.length < TARGET_AMBIENT_PATROL_CARS && spawnAttempts < 12) {
      spawnAttempts++;
      let chosenIdx = -1;
      let bestScore = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.isBorderEdge || !n.neighbors || n.neighbors.length === 0) continue;
        const d = Math.hypot(n.x - focusX, n.y - focusY);
        if (d < 420 || d > 1450) continue;
        // Spread cruisers evenly around the player
        let tooClose = false;
        for (let k = 0; k < this.ambientPatrolCars.length; k++) {
          if (Math.hypot(this.ambientPatrolCars[k].x - n.x, this.ambientPatrolCars[k].y - n.y) < 340) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        const score = Math.abs(d - 820) + ((i * 37 + this.nextId * 19) % 140);
        if (score < bestScore) {
          bestScore = score;
          chosenIdx = i;
        }
      }
      let fromNode = chosenIdx >= 0 ? nodes[chosenIdx] : null;
      if (!fromNode) {
        fromNode = findNearestRoadNode(focusX + 600, focusY + 250, map);
      }
      if (!fromNode || !fromNode.neighbors || fromNode.neighbors.length === 0) break;
      const toNodeId = fromNode.neighbors[(this.nextId + spawnAttempts) % fromNode.neighbors.length];
      const toNode = nodes[toNodeId];
      if (!toNode) break;
      const ang = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);
      // Authentic UK left-hand lane offset (44px arterial / 34px side road)
      const isArterial = !!(fromNode.isBusRoute && toNode.isBusRoute);
      const laneOff = isArterial ? 44 : 34;
      const laneX = fromNode.x + Math.sin(ang) * laneOff;
      const laneY = fromNode.y - Math.cos(ang) * laneOff;
      const id = this.nextId++;
      this.ambientPatrolCars.push({
        id,
        x: laneX,
        y: laneY,
        vx: Math.cos(ang) * 140,
        vy: Math.sin(ang) * 140,
        angle: ang,
        steerAngle: 0,
        speed: 140,
        targetSpeed: 148 + (id % 3) * 12,
        fromNodeId: fromNode.id,
        toNodeId: toNode.id,
        archetype: id % 3 === 0 ? 'interceptor' : 'panda',
        sirenPhase: id * 1.3,
        lightsFlashing: false,
        leftDoorOpen: 0,
        rightDoorOpen: 0,
        rearLeftDoorOpen: 0,
        rearRightDoorOpen: 0,
        stuckTimer: 0,
      });
    }

    // Drive every ambient Met Police cruiser smoothly along UK left-hand lanes with roundabout & traffic braking
    for (let i = 0; i < this.ambientPatrolCars.length; i++) {
      const pc = this.ambientPatrolCars[i];
      pc.sirenPhase += dt * 6;
      const targetNode = nodes[pc.toNodeId];
      if (!targetNode) continue;

      const prevNode = nodes[pc.fromNodeId] ?? targetNode;
      const segAng = Math.atan2(targetNode.y - prevNode.y, targetNode.x - prevNode.x);
      const isArterial = !!(prevNode.isBusRoute && targetNode.isBusRoute);
      const laneOff = isArterial ? 44 : 34;
      let laneTargetX = targetNode.x + Math.sin(segAng) * laneOff;
      let laneTargetY = targetNode.y - Math.cos(segAng) * laneOff;

      // Curve smoothly clockwise around roundabouts so patrol cruisers never cut across islands!
      let inRoundabout = false;
      for (let r = 0; r < map.roundabouts.length; r++) {
        const rb = map.roundabouts[r];
        const dHub = Math.hypot(pc.x - rb.cx, pc.y - rb.cy);
        if (dHub < rb.outerRadius + 40) {
          inRoundabout = true;
          const radialA = Math.atan2(pc.y - rb.cy, pc.x - rb.cx);
          const orbitR = rb.innerRadius + 58;
          laneTargetX = rb.cx + Math.cos(radialA + 0.5) * orbitR;
          laneTargetY = rb.cy + Math.sin(radialA + 0.5) * orbitR;
          break;
        }
      }

      const dx = laneTargetX - pc.x;
      const dy = laneTargetY - pc.y;
      const dist = Math.hypot(dx, dy);

      if (Math.hypot(targetNode.x + Math.sin(segAng) * laneOff - pc.x, targetNode.y - Math.cos(segAng) * laneOff - pc.y) < 78) {
        const validNeighbors = targetNode.neighbors.filter((nid) => {
          const nb = nodes[nid];
          return nb && !nb.isBorderEdge && nid !== pc.fromNodeId;
        });
        const nextId =
          validNeighbors.length > 0
            ? validNeighbors[(pc.id + Math.floor(pc.x + pc.y)) % validNeighbors.length]
            : targetNode.neighbors[0] ?? pc.fromNodeId;
        pc.fromNodeId = pc.toNodeId;
        pc.toNodeId = nextId;
      }

      let desiredAng = Math.atan2(dy, dx);
      const wallSense = senseForwardWalls(pc.x, pc.y, pc.angle, 66, 34, pc.speed, map, viaductPiers);
      if (wallSense.steerAdjust !== 0) {
        desiredAng = pc.angle + wallSense.steerAdjust * 0.85;
      }
      const angDiff = normalizeAngle(desiredAng - pc.angle);
      pc.steerAngle = clamp(angDiff * 0.65, -0.4, 0.4);
      pc.angle += clamp(angDiff * 4.0 * dt, -3.2 * dt, 3.2 * dt);

      let desiredSpd =
        pc.targetSpeed *
        wallSense.brakeFactor *
        (inRoundabout ? 0.52 : Math.abs(angDiff) > 0.45 ? 0.6 : 1.0);

      // Forward collision-avoidance braking against civilian traffic & fellow patrol cruisers!
      const cosP = Math.cos(pc.angle);
      const sinP = Math.sin(pc.angle);
      const stopDist = (pc.speed * pc.speed) / 620 + 96;
      for (let t = 0; t < traffic.length; t++) {
        const tv = traffic[t];
        const tdx = tv.x - pc.x;
        const tdy = tv.y - pc.y;
        if (Math.abs(tdx) > 220 || Math.abs(tdy) > 220) continue;
        const fwd = tdx * cosP + tdy * sinP;
        const lat = Math.abs(-tdx * sinP + tdy * cosP);
        if (fwd > 4 && fwd < stopDist + tv.length * 0.5 && lat < 24 + tv.width * 0.52) {
          if (fwd < 54 + tv.length * 0.5) {
            desiredSpd = 0;
            break;
          }
          desiredSpd = Math.min(desiredSpd, Math.max(0, tv.speed) * 0.85);
        }
      }
      for (let j = 0; j < this.ambientPatrolCars.length; j++) {
        if (i === j) continue;
        const other = this.ambientPatrolCars[j];
        const tdx = other.x - pc.x;
        const tdy = other.y - pc.y;
        if (Math.abs(tdx) > 190 || Math.abs(tdy) > 190) continue;
        const fwd = tdx * cosP + tdy * sinP;
        const lat = Math.abs(-tdx * sinP + tdy * cosP);
        if (fwd > 4 && fwd < 145 && lat < 44) {
          desiredSpd = fwd < 82 ? 0 : Math.min(desiredSpd, other.speed * 0.85);
        }
      }

      pc.speed += clamp(desiredSpd - pc.speed, -340 * dt, 195 * dt);
      pc.vx = Math.cos(pc.angle) * pc.speed;
      pc.vy = Math.sin(pc.angle) * pc.speed;
      pc.x += pc.vx * dt;
      pc.y += pc.vy * dt;

      const body = {
        x: pc.x,
        y: pc.y,
        vx: pc.vx,
        vy: pc.vy,
        angle: pc.angle,
        length: 66,
        width: 34,
        collisionRadius: 21,
      };
      const wRes = resolveVehicleWallCollision(body, map, viaductPiers);
      pc.x = body.x;
      pc.y = body.y;
      if (wRes.hitWall || (pc.speed < 12 && desiredSpd > 30)) {
        pc.stuckTimer += dt;
        if (pc.stuckTimer > 2.2) {
          pc.stuckTimer = 0;
          const rn = findNearestRoadNode(pc.x, pc.y, map);
          if (rn && rn.neighbors.length > 0) {
            pc.fromNodeId = rn.id;
            pc.toNodeId = rn.neighbors[0];
          }
        }
      } else {
        pc.stuckTimer = Math.max(0, pc.stuckTimer - dt);
      }
    }

    // 2. Maintain 1–2 Ambient Met Police Cyclists (hi-vis vest + cycle helmet) on High Street / estate perimeters
    for (let i = this.ambientPoliceCyclists.length - 1; i >= 0; i--) {
      const cyc = this.ambientPoliceCyclists[i];
      if (Math.hypot(cyc.x - focusX, cyc.y - focusY) > 1750) {
        this.ambientPoliceCyclists.splice(i, 1);
      }
    }

    while (this.ambientPoliceCyclists.length < TARGET_AMBIENT_POLICE_CYCLISTS) {
      const id = this.nextId++;
      const spawnAng = (id * 2.1) % (Math.PI * 2);
      const sx = clamp(focusX + Math.cos(spawnAng) * 560, 260, map.worldSize - 260);
      const sy = clamp(focusY + Math.sin(spawnAng) * 560, 260, map.worldSize - 260);
      const nearest = findNearestRoadNode(sx, sy, map);
      const px = nearest ? nearest.x + 56 : sx;
      const py = nearest ? nearest.y + 56 : sy;
      const destNode =
        nearest && nearest.neighbors.length > 0 ? nodes[nearest.neighbors[0]] : nearest;
      this.ambientPoliceCyclists.push({
        id,
        x: px,
        y: py,
        angle: destNode ? Math.atan2(destNode.y - py, destNode.x - px) : 0,
        speed: 112,
        targetX: destNode ? destNode.x + 56 : px + 360,
        targetY: destNode ? destNode.y + 56 : py,
        pedalPhase: id * 1.7,
        strobePhase: id * 0.9,
        skinTone: SKIN_TONES[id % SKIN_TONES.length],
        chatText: 'Met cycle patrol — all clear.',
        chatTimer: 0,
      });
    }

    for (let i = 0; i < this.ambientPoliceCyclists.length; i++) {
      const cyc = this.ambientPoliceCyclists[i];
      cyc.pedalPhase += dt * 11;
      cyc.strobePhase += dt * 9;
      if (cyc.chatTimer > 0) cyc.chatTimer = Math.max(0, cyc.chatTimer - dt);

      const dx = cyc.targetX - cyc.x;
      const dy = cyc.targetY - cyc.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 42) {
        const nearest = findNearestRoadNode(cyc.x, cyc.y, map);
        if (nearest && nearest.neighbors.length > 0) {
          const next = nodes[nearest.neighbors[(cyc.id + Math.floor(cyc.pedalPhase)) % nearest.neighbors.length]];
          if (next) {
            cyc.targetX = next.x + 54;
            cyc.targetY = next.y + 54;
          }
        }
      }
      const desired = Math.atan2(dy, dx);
      cyc.angle += normalizeAngle(desired - cyc.angle) * Math.min(1, dt * 4.8);
      const vx = Math.cos(cyc.angle) * cyc.speed;
      const vy = Math.sin(cyc.angle) * cyc.speed;
      const cycBody = { x: cyc.x + vx * dt, y: cyc.y + vy * dt, vx, vy };
      resolveWorldCollisions(cycBody, 12, map, viaductPiers, true);
      cyc.x = cycBody.x;
      cyc.y = cycBody.y;
    }
  }

  private stepWalkActor(
    actor: { x: number; y: number; angle: number; phase: number },
    tx: number,
    ty: number,
    speed: number,
    dt: number
  ): boolean {
    const dx = tx - actor.x;
    const dy = ty - actor.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 9) return true;
    actor.angle = Math.atan2(dy, dx);
    const step = Math.min(dist, speed * dt);
    actor.x += (dx / dist) * step;
    actor.y += (dy / dist) * step;
    actor.phase += dt * 8.5;
    return false;
  }

  /**
   * Renders ambient Met Police patrols & cyclists, crash drivers, shocked ped-check + police questioning scenes,
   * active hit-and-run police chases, and responding Met Police arrest units with dynamic hinged doors.
   */
  public render(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    simTime: number
  ): void {
    // 0. Render Ambient Patrolling Met Police Cruisers (3–5 active even at 0★!)
    for (let i = 0; i < this.ambientPatrolCars.length; i++) {
      const pc = this.ambientPatrolCars[i];
      if (!isInViewportFrustum(pc.x, pc.y, 160, 160, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      const lift = computeVehicleLocalRoofLift(pc.x, pc.y, pc.angle, 13, camX, camY);
      drawSculptedVehicle25D(ctx, {
        x: pc.x,
        y: pc.y,
        angle: pc.angle,
        length: 66,
        width: 34,
        bodyColor: pc.archetype === 'interceptor' ? '#1e2430' : '#f8fafc',
        roofColor: pc.archetype === 'interceptor' ? '#2b3344' : '#e2e8f0',
        modelId: 'police',
        policeArchetype: pc.archetype,
        steerAngle: pc.steerAngle,
        ldx: lift.ldx,
        ldy: lift.ldy,
        lightsOn: true,
        braking: pc.speed < 45,
        sirenPhase: pc.lightsFlashing ? pc.sirenPhase : 0,
        leftDoorOpen: pc.leftDoorOpen,
        rightDoorOpen: pc.rightDoorOpen,
        rearLeftDoorOpen: pc.rearLeftDoorOpen,
        rearRightDoorOpen: pc.rearRightDoorOpen,
        time: simTime,
      });
    }

    // 0b. Render Ambient Met Police Cyclists (1–2 active wearing hi-vis cycle helmets!)
    for (let i = 0; i < this.ambientPoliceCyclists.length; i++) {
      const cyc = this.ambientPoliceCyclists[i];
      if (!isInViewportFrustum(cyc.x, cyc.y, 90, 90, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      drawMetPoliceCyclist(ctx, cyc.x, cyc.y, cyc.angle, cyc.pedalPhase, cyc.strobePhase, cyc.skinTone);
    }
    // 1. Render AI Crash Incident Drivers (Exchange Details or Road-Rage Fight)
    for (let i = 0; i < this.crashIncidents.length; i++) {
      const inc = this.crashIncidents[i];
      if (!isInViewportFrustum(inc.x, inc.y, 180, 180, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      for (let d = 0; d < inc.drivers.length; d++) {
        const drv = inc.drivers[d];
        if (drv.arrestState === 'in_cruiser') continue;
        const holdingPhone = inc.stage === 'exchanging' && d === 0;
        const holdingNotes = inc.stage === 'exchanging' && d === 1;
        drawArticulatedNpc(ctx, {
          x: drv.x,
          y: drv.y,
          angle: drv.angle,
          jacketColor: drv.jacketColor,
          pantsColor: drv.pantsColor,
          skinTone: drv.skinTone,
          phase: drv.phase,
          ko: drv.ko,
          holdingPhone,
          phoneFlash: holdingPhone && inc.phoneFlashTimer > 0,
          holdingNotes,
          meleeWeapon: inc.stage === 'fighting' ? drv.weapon : null,
          swinging: drv.swingTimer > 0.55,
          handsUp: drv.arrestState === 'hands_up',
          handcuffed: drv.arrestState === 'handcuffed' || drv.arrestState === 'escorted',
        });
        if (drv.speechTimer > 0 && drv.speechText) {
          drawCrimeSpeechBubble(
            ctx,
            drv.x,
            drv.y - 30,
            drv.speechText,
            inc.outcome === 'road_rage_fight' ? '#ef4444' : '#38bdf8'
          );
        }
      }
    }

    // 2. Render Shocked Drivers + Responding Met Police Cruiser & Questioning Officer
    for (let i = 0; i < this.pedHitIncidents.length; i++) {
      const h = this.pedHitIncidents[i];
      if (
        isInViewportFrustum(h.policeCruiserX, h.policeCruiserY, 180, 180, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)
      ) {
        const pLift = computeVehicleLocalRoofLift(
          h.policeCruiserX,
          h.policeCruiserY,
          h.policeCruiserAngle,
          13,
          camX,
          camY
        );
        drawSculptedVehicle25D(ctx, {
          x: h.policeCruiserX,
          y: h.policeCruiserY,
          angle: h.policeCruiserAngle,
          length: 66,
          width: 34,
          bodyColor: '#f8fafc',
          roofColor: '#e2e8f0',
          modelId: 'police',
          policeArchetype: 'panda',
          ldx: pLift.ldx,
          ldy: pLift.ldy,
          lightsOn: true,
          braking: h.policeCruiserSpeed < 30,
          sirenPhase: h.policeSirenPhase,
          leftDoorOpen: h.policeLeftDoorOpen,
          rightDoorOpen: h.policeRightDoorOpen,
          time: simTime,
        });
      }

      if (isInViewportFrustum(h.driverX, h.driverY, 140, 140, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        drawArticulatedNpc(ctx, {
          x: h.driverX,
          y: h.driverY,
          angle: h.angle,
          jacketColor: h.jacketColor,
          pantsColor: '#111827',
          skinTone: h.skinTone,
          phase: h.phase,
          kneeling: h.stage === 'checking',
        });
        drawCrimeSpeechBubble(ctx, h.driverX, h.driverY - 28, h.speechText, '#fbbf24');

        if (h.officerOut) {
          drawArticulatedNpc(ctx, {
            x: h.officerX,
            y: h.officerY,
            angle: h.officerAngle,
            jacketColor: '#0f172a',
            pantsColor: '#0f172a',
            skinTone: '#d8a684',
            phase: h.officerPhase,
            isPolice: true,
            holdingNotes: h.stage === 'police_questioning',
          });
          drawCrimeSpeechBubble(ctx, h.officerX, h.officerY - 32, h.officerSpeechText, '#38bdf8');
        }
      }
    }

    // 2b. Render Active Hit-and-Run Police Chases (Pursuit Cruiser + Box-in Arrest)
    for (let i = 0; i < this.hitAndRunChases.length; i++) {
      const ch = this.hitAndRunChases[i];
      if (!isInViewportFrustum(ch.cruiserX, ch.cruiserY, 260, 260, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
        continue;
      }
      const cLift = computeVehicleLocalRoofLift(ch.cruiserX, ch.cruiserY, ch.cruiserAngle, 13, camX, camY);
      drawSculptedVehicle25D(ctx, {
        x: ch.cruiserX,
        y: ch.cruiserY,
        angle: ch.cruiserAngle,
        length: 66,
        width: 34,
        bodyColor: '#f8fafc',
        roofColor: '#e2e8f0',
        modelId: 'police',
        policeArchetype: 'panda',
        ldx: cLift.ldx,
        ldy: cLift.ldy,
        lightsOn: true,
        braking: ch.cruiserSpeed < 30,
        sirenPhase: ch.sirenPhase,
        leftDoorOpen: ch.leftDoorOpen,
        rightDoorOpen: ch.rightDoorOpen,
        rearLeftDoorOpen: ch.rearLeftDoorOpen,
        rearRightDoorOpen: ch.rearRightDoorOpen,
        time: simTime,
      });

      if (ch.driverState === 'hands_up' || ch.driverState === 'handcuffed') {
        drawArticulatedNpc(ctx, {
          x: ch.driverX,
          y: ch.driverY,
          angle: ch.driverAngle,
          jacketColor: ch.driverJacket,
          pantsColor: '#111827',
          skinTone: ch.driverSkin,
          phase: ch.driverPhase,
          handsUp: ch.driverState === 'hands_up',
          handcuffed: ch.driverState === 'handcuffed',
        });
        drawCrimeSpeechBubble(ctx, ch.driverX, ch.driverY - 30, ch.driverSpeech, '#f97316');
      }

      for (let o = 0; o < ch.officers.length; o++) {
        const off = ch.officers[o];
        drawArticulatedNpc(ctx, {
          x: off.x,
          y: off.y,
          angle: off.angle,
          jacketColor: '#0f172a',
          pantsColor: '#0f172a',
          skinTone: '#d8a684',
          phase: off.phase,
          isPolice: true,
        });
        if (off.speechTimer > 0 && off.speechText) {
          drawCrimeSpeechBubble(ctx, off.x, off.y - 32, off.speechText, '#38bdf8');
        }
      }
    }

    // 3. Render Responding Met Police Cruisers, Arresting Officers & Handcuffed Suspects
    for (let i = 0; i < this.arrestResponses.length; i++) {
      const resp = this.arrestResponses[i];
      if (
        !isInViewportFrustum(resp.cruiserX, resp.cruiserY, 260, 260, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)
      ) {
        continue;
      }

      const lift = computeVehicleLocalRoofLift(resp.cruiserX, resp.cruiserY, resp.cruiserAngle, 13, camX, camY);
      drawSculptedVehicle25D(ctx, {
        x: resp.cruiserX,
        y: resp.cruiserY,
        angle: resp.cruiserAngle,
        length: 66,
        width: 34,
        bodyColor: '#f8fafc',
        roofColor: '#e2e8f0',
        modelId: 'police',
        policeArchetype: 'panda',
        ldx: lift.ldx,
        ldy: lift.ldy,
        lightsOn: true,
        sirenPhase: resp.sirenPhase,
        braking: resp.cruiserSpeed < 30,
        leftDoorOpen: resp.leftDoorOpen,
        rightDoorOpen: resp.rightDoorOpen,
        rearLeftDoorOpen: resp.rearLeftDoorOpen,
        rearRightDoorOpen: resp.rearRightDoorOpen,
        time: simTime,
      });

      // Draw suspects not already drawn by crashIncidents or footEnemies
      for (let s = 0; s < resp.suspects.length; s++) {
        const susp = resp.suspects[s];
        if (susp.arrestState === 'in_cruiser') continue;
        if (!susp.linkedCrashDriver && susp.linkedEnemyId === undefined) {
          drawArticulatedNpc(ctx, {
            x: susp.x,
            y: susp.y,
            angle: susp.angle,
            jacketColor: susp.jacketColor,
            pantsColor: '#0f172a',
            skinTone: susp.skinTone,
            phase: susp.phase,
            ko: susp.arrestState === 'downed',
            handsUp: susp.arrestState === 'hands_up',
            handcuffed: susp.arrestState === 'handcuffed' || susp.arrestState === 'escorted',
          });
        }
        if (susp.speechTimer > 0 && susp.speechText) {
          drawCrimeSpeechBubble(ctx, susp.x, susp.y - 30, susp.speechText, '#f97316');
        }
      }

      // Draw Met arresting officers + taser arc if taking down a resister
      for (let o = 0; o < resp.officers.length; o++) {
        const off = resp.officers[o];
        drawArticulatedNpc(ctx, {
          x: off.x,
          y: off.y,
          angle: off.angle,
          jacketColor: '#0f172a',
          pantsColor: '#0f172a',
          skinTone: '#d8a684',
          phase: off.phase,
          isPolice: true,
        });

        if (off.taserFlashTimer > 0 && resp.suspects[0]) {
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(off.x, off.y);
          ctx.lineTo(resp.suspects[0].x, resp.suspects[0].y);
          ctx.stroke();
          ctx.restore();
        }

        if (off.speechTimer > 0 && off.speechText) {
          drawCrimeSpeechBubble(ctx, off.x, off.y - 32, off.speechText, '#38bdf8');
        }
      }
    }
  }
}

function drawArticulatedNpc(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    angle: number;
    jacketColor: string;
    pantsColor: string;
    skinTone: string;
    phase: number;
    ko?: boolean;
    kneeling?: boolean;
    isPolice?: boolean;
    holdingPhone?: boolean;
    phoneFlash?: boolean;
    holdingNotes?: boolean;
    meleeWeapon?: RoadRageWeapon | null;
    swinging?: boolean;
    handsUp?: boolean;
    handcuffed?: boolean;
  }
): void {
  const stride = opts.ko || opts.kneeling || opts.handsUp ? 0 : Math.sin(opts.phase) * 4.2;
  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.rotate(opts.angle);
  if (opts.ko) {
    ctx.globalAlpha = 0.72;
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, opts.ko ? 12 : 8.5, opts.ko ? 7 : 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opts.ko) {
    // Floored pose
    ctx.fillStyle = opts.pantsColor;
    ctx.fillRect(-11, -4, 9, 8);
    ctx.fillStyle = opts.jacketColor;
    ctx.beginPath();
    ctx.roundRect(-3, -6, 11, 12, 3.5);
    ctx.fill();
    ctx.fillStyle = opts.skinTone;
    ctx.beginPath();
    ctx.arc(10, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Legs
  if (!opts.kneeling) {
    ctx.fillStyle = opts.pantsColor;
    ctx.beginPath();
    ctx.roundRect(-2 + stride * 0.75, -5.2, 6, 3.8, 1.8);
    ctx.roundRect(-2 - stride * 0.75, 1.4, 6, 3.8, 1.8);
    ctx.fill();
  }

  // Arms (raised hands-up, handcuffed behind back, phone/notes, or swinging)
  ctx.fillStyle = opts.jacketColor;
  if (opts.handsUp) {
    ctx.beginPath();
    ctx.roundRect(1, -11.5, 7, 3.4, 1.6);
    ctx.roundRect(1, 8.1, 7, 3.4, 1.6);
    ctx.fill();
    ctx.fillStyle = opts.skinTone;
    ctx.beginPath();
    ctx.arc(8.5, -9.8, 2.2, 0, Math.PI * 2);
    ctx.arc(8.5, 9.8, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (opts.handcuffed) {
    // Arms pulled behind back + metallic silver cuffs
    ctx.beginPath();
    ctx.roundRect(-8.5, -7.5, 5.5, 3.4, 1.5);
    ctx.roundRect(-8.5, 4.1, 5.5, 3.4, 1.5);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8.5, -4);
    ctx.lineTo(-8.5, 4);
    ctx.stroke();
  } else {
    const rightArmFwd = opts.swinging ? 7.5 : opts.holdingPhone || opts.holdingNotes ? 5.2 : -stride * 0.6;
    ctx.beginPath();
    ctx.roundRect(-2.5 + stride * 0.6, -10.2, 6.8, 3.5, 1.7);
    ctx.roundRect(-2.5 + rightArmFwd, 6.7, 6.8, 3.5, 1.7);
    ctx.fill();
    ctx.fillStyle = opts.skinTone;
    ctx.beginPath();
    ctx.arc(4.5 + stride * 0.6, -8.5, 2.0, 0, Math.PI * 2);
    ctx.arc(4.5 + rightArmFwd, 8.5, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Torso / Jacket
  ctx.fillStyle = opts.jacketColor;
  ctx.beginPath();
  ctx.roundRect(-6.2, -8.2, 12.4, 16.4, 4.8);
  ctx.fill();

  // Met Police hi-vis vest
  if (opts.isPolice) {
    ctx.fillStyle = '#bef264';
    ctx.beginPath();
    ctx.roundRect(-5.0, -7.0, 10.0, 14.0, 3);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-4.2, -5.2, 8.4, 1.7);
    ctx.fillRect(-4.2, 3.5, 8.4, 1.7);
  }

  // Head
  ctx.fillStyle = opts.skinTone;
  ctx.beginPath();
  ctx.arc(1.2, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();

  if (opts.isPolice) {
    // Sillitoe chequered Met Police flat cap
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0.5, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(0.8, 0, 3.9, -1.1, 1.1);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(-0.3, 0, 4.1, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
  }

  // Phone + camera flash or insurance notes pad
  if (opts.holdingPhone) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(7.5, 6.2, 3.5, 4.8);
    if (opts.phoneFlash) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(12.5, 8.5, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (opts.holdingNotes) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(7.2, 5.5, 5.2, 6.4);
    ctx.fillStyle = '#475569';
    ctx.fillRect(8.2, 7.0, 3.2, 1.0);
    ctx.fillRect(8.2, 9.2, 3.2, 1.0);
  }

  // Road-rage melee weapon (bat, wrench, crowbar, or knife)
  if (opts.meleeWeapon && !opts.handsUp && !opts.handcuffed) {
    ctx.save();
    ctx.translate(8.5, 8.5);
    ctx.rotate(opts.swinging ? -0.9 : 0.35);
    if (opts.meleeWeapon === 'bat') {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.roundRect(0, -1.6, 13, 3.2, 1.4);
      ctx.fill();
    } else if (opts.meleeWeapon === 'crowbar') {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(12, 0);
      ctx.lineTo(14, -3);
      ctx.stroke();
    } else if (opts.meleeWeapon === 'wrench') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(11, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sharp steel knife blade
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(0, -1.2);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 1.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawCrimeSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  borderColor: string
): void {
  ctx.save();
  ctx.font = '800 9px system-ui, -apple-system, sans-serif';
  const tw = Math.min(220, Math.max(64, ctx.measureText(text).width + 14));
  const bh = 17;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.92)';
  ctx.beginPath();
  ctx.roundRect(x - tw * 0.5, y, tw, bh, 4);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + bh * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Renders a crisp 2.5D Met Police cyclist wearing a high-vis jacket, Sillitoe chequered trim,
 * high-vis cycle helmet, and flashing blue handlebar strobe on a black patrol mountain bike.
 */
export function drawMetPoliceCyclist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  pedalPhase: number,
  strobePhase: number,
  skinTone: string,
  flashingBlue = false
): void {
  const pedal = Math.sin(pedalPhase) * 2.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 16, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Front & rear bicycle tyres
  ctx.fillStyle = '#090b10';
  ctx.fillRect(-15, -2.0, 9, 4.0);
  ctx.fillRect(6, -2.0, 9, 4.0);

  // Matte-black patrol MTB frame & handlebars
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(10, 0);
  ctx.stroke();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(8, -8.5);
  ctx.lineTo(8, 8.5);
  ctx.stroke();

  // Blue flashing patrol strobe on handlebars
  const strobeOn = flashingBlue && Math.floor(strobePhase) % 2 === 0;
  ctx.fillStyle = strobeOn ? '#38bdf8' : '#1d4ed8';
  ctx.beginPath();
  ctx.arc(11, 0, strobeOn ? 3.2 : 1.8, 0, Math.PI * 2);
  ctx.fill();
  if (strobeOn) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.beginPath();
    ctx.arc(11, 0, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pedaling boots/legs
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-3 + pedal, -5.8, 5.5, 3.2);
  ctx.fillRect(-3 - pedal, 2.6, 5.5, 3.2);

  // Arms gripping handlebars
  ctx.fillStyle = '#bef264';
  ctx.beginPath();
  ctx.roundRect(0, -8.5, 8.5, 2.8, 1.3);
  ctx.roundRect(0, 5.7, 8.5, 2.8, 1.3);
  ctx.fill();

  // Hi-vis Met cycle officer torso
  ctx.fillStyle = '#bef264';
  ctx.beginPath();
  ctx.roundRect(-6.5, -7.2, 11.5, 14.4, 4);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-5.8, -6.5, 3.5, 13.0);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-1.5, -6.0, 2.0, 12.0);

  // Head + crisp high-vis Met Police cycle helmet with vent stripes
  ctx.fillStyle = skinTone;
  ctx.beginPath();
  ctx.arc(1.5, 0, 4.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(1.2, 0, 5.4, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bef264';
  ctx.fillRect(-2.5, -2.8, 7.2, 1.6);
  ctx.fillRect(-2.5, 1.2, 7.2, 1.6);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(1.2, 0, 5.4, 4.4, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

