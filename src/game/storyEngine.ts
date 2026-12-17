import { isPointClearOfBuildings } from './streetLife';
import {
  FootEnemy,
  MacheteId,
  MapData,
  TrafficNode,
  TrafficVehicleKind,
  VehicleSpec,
} from './types';
import { getViaductPierRects } from './physics';
import {
  computeRoadSplineLookahead,
  CORNER_BRAKE_MAX_SPEED_PX,
  CORNER_BRAKE_MIN_SPEED_PX,
  getJunctionTurnRadius,
  getRoadLeftLaneOffset,
  getUkLeftLaneNormal,
  isSafeInteriorTrafficNode,
} from './traffic';
import { resolveVehicleWallCollision, senseForwardWalls } from './vehiclePhysics';
import { drawSculptedVehicle25D } from './vehicleRenderer';
import {
  enforceMissionDoorwayClearance,
  MIN_BLADE_SHOP_CLEARANCE,
  MIN_MISSION_DOORWAY_CLEARANCE,
} from './interiors';

export type StoryCharacterId = 'DEVON' | 'MARCIA' | 'KIERAN' | 'RAY' | 'DREZ' | 'MERCER' | 'DOCTOR';

/**
 * Police are completely locked out during the Mission 10 finale ("Blackthorn Burial")
 * and inside Drez's stash house so the final showdown & drive home stay pure and uninterrupted.
 */
export function isFinalePoliceSuppressed(
  activeMissionIndex: number | null,
  activeInterior: string | null = null
): boolean {
  return activeMissionIndex === 9 || activeInterior === 'drez_hideout';
}

export interface StorySaveState {
  currentMissionIndex: number; // 0..9, 10 means all 10 completed
  introSeen: boolean;
  storyCompleted: boolean;
  turfBonusActive: boolean;
  drezCoupeUnlocked: boolean;
}

export const DEFAULT_STORY_SAVE_STATE: StorySaveState = {
  currentMissionIndex: 0,
  introSeen: false,
  storyCompleted: false,
  turfBonusActive: false,
  drezCoupeUnlocked: false,
};

/**
 * Unlockable reward vehicle granted free in the WHIPZ app upon completing Mission 10.
 * Kept separate from VEHICLE_LIST (10 base dealership cars) so dealership invariants stay intact.
 */
export const DREZ_COUPE_VEHICLE_ID = 'drez_coupe' as const;

export const DREZ_COUPE_SPEC: VehicleSpec = {
  id: 'drez_coupe' as VehicleSpec['id'],
  name: "Drez's Matte-Black Tuned Coupe",
  tier: 11,
  price: 0,
  tagline: 'Story Reward · Blackthorn Boss Coupe',
  perkLabel: 'FREE BOSS COUPE · +25% TURF KING',
  description:
    "Drez's twin-turbo matte-black coupe with crimson B-Block trim, seized after the Blackthorn MUGA Takeover. Blistering drift speed and reinforced chassis.",
  maxSpeed: 650,
  reverseSpeed: 230,
  accel: 720,
  brakeForce: 700,
  turnRate: 3.55,
  driftGrip: 1.9,
  normalGrip: 7.7,
  maxHp: 235,
  armorFactor: 0.4,
  ramPower: 2.35,
  width: 37,
  length: 70,
  collisionRadius: 20.5,
  bodyColor: '#0f1116',
  accentColor: '#dc2626',
  roofColor: '#1b1f28',
  hotCashBonusFactor: 1.25,
  stats: { speed: 99, drift: 96, armor: 88 },
};

export interface CutsceneActorProp {
  characterId: StoryCharacterId;
  x: number;
  y: number;
  angle: number;
}

export interface CutsceneLine {
  speaker: StoryCharacterId;
  text: string;
  /** Optional camera world target override for dramatic scene pan */
  camX?: number;
  camY?: number;
  camZoom?: number;
}

export interface ActiveCutsceneState {
  id: string;
  title: string;
  chapterLabel: string;
  locationLabel: string;
  lines: CutsceneLine[];
  lineIndex: number;
  camX: number;
  camY: number;
  camZoom: number;
  actors: CutsceneActorProp[];
  /** Callback tag executed when scene finishes */
  onCompleteAction:
    | 'after_intro'
    | 'start_mission'
    | 'after_finale'
    | 'none';
  missionIndex?: number;
}

export interface LiveCommsBanner {
  id: number;
  speaker: StoryCharacterId;
  text: string;
  channel: 'BURNER' | 'RADIO';
  remaining: number;
  maxDuration: number;
}

export interface StoryMissionDefinition {
  index: number; // 0..9
  chapter: 1 | 2 | 3 | 4;
  chapterTitle: string;
  title: string;
  rewardCash: number;
  startLocationName: string;
  smsSender: StoryCharacterId;
  smsTime: string;
  smsBody: string;
}

export const STORY_MISSIONS: readonly StoryMissionDefinition[] = [
  {
    index: 0,
    chapter: 1,
    chapterTitle: 'FOR MUM',
    title: 'Hospital Bills & Corner Graft',
    rewardCash: 600,
    startLocationName: 'The Viaduct Arches',
    smsSender: 'KIERAN',
    smsTime: '19:15',
    smsBody:
      "Bro, sorry about your Mum's scan. Ray said come meet us under The Viaduct Arches right now — he's got a starter run and steel for you so we can start stacking that £25k.",
  },
  {
    index: 1,
    chapter: 1,
    chapterTitle: 'FOR MUM',
    title: 'Hands Off Our Ends',
    rewardCash: 900,
    startLocationName: 'Southgate Crop House',
    smsSender: 'KIERAN',
    smsTime: '20:02',
    smsBody:
      "Devon pull up to Southgate Crop House ASAP! Drez's B-Block collectors are taxing our corners up High Street & Gorse Terraces and nicking our bread.",
  },
  {
    index: 2,
    chapter: 2,
    chapterTitle: 'TURF WAR',
    title: 'Midnight Drops',
    rewardCash: 1500,
    startLocationName: 'The Viaduct Arches',
    smsSender: 'RAY',
    smsTime: '21:10',
    smsBody:
      "Heard your Mum's specialist deposit is due soon. Meet me at The Viaduct Arches — five rapid drop-offs across Ashfield & Moorland. Fast whip needed, £1,500 cash.",
  },
  {
    index: 3,
    chapter: 2,
    chapterTitle: 'TURF WAR',
    title: 'Kick-Off at Southgate',
    rewardCash: 1800,
    startLocationName: "Devon's Safe House",
    smsSender: 'KIERAN',
    smsTime: '21:48',
    smsBody:
      "EMERGENCY! Get back to your flat in Crow Heath Estate right now or pick up my call — B-Block just rolled up to Southgate Crop House with blades!",
  },
  {
    index: 4,
    chapter: 2,
    chapterTitle: 'TURF WAR',
    title: 'Poison the Well',
    rewardCash: 2200,
    startLocationName: 'The Viaduct Arches',
    smsSender: 'RAY',
    smsTime: '22:14',
    smsBody:
      "Time to hit Drez back where it hurts. Come to The Viaduct Arches — we're slipping past Blackthorn bollards and cracking open his courtyard stash safe.",
  },
  {
    index: 5,
    chapter: 3,
    chapterTitle: 'SNAKES & SIRENS',
    title: 'Undercover Sting',
    rewardCash: 2500,
    startLocationName: 'Southgate Sidings',
    smsSender: 'RAY',
    smsTime: '22:45',
    smsBody:
      "Big wholesale handover at Southgate Sidings tonight. Come through quiet — something feels off about the buyer but the £2,500 cut is too big to leave.",
  },
  {
    index: 6,
    chapter: 3,
    chapterTitle: 'SNAKES & SIRENS',
    title: 'Lifted',
    rewardCash: 3000,
    startLocationName: "Devon's Safe House",
    smsSender: 'RAY',
    smsTime: '23:12',
    smsBody:
      "DEVON! Get to your Safe House in Crow Heath Estate NOW! DS Mercer and Trident just lifted Kieran — they're putting him in a Met carrier van!",
  },
  {
    index: 7,
    chapter: 3,
    chapterTitle: 'SNAKES & SIRENS',
    title: 'Loose Ends',
    rewardCash: 3500,
    startLocationName: 'The Viaduct Arches',
    smsSender: 'KIERAN',
    smsTime: '23:41',
    smsBody:
      "Still buzzing you got me out that carrier van bro. Ray found out who snitched to Mercer — it's Taz. Meet us at The Viaduct Arches before he reaches the station.",
  },
  {
    index: 8,
    chapter: 4,
    chapterTitle: 'KING OF THE ENDS',
    title: 'Hijack the Plug',
    rewardCash: 4500,
    startLocationName: 'Ironworks Estate',
    smsSender: 'RAY',
    smsTime: '00:18',
    smsBody:
      "We're almost at the £25,000 for Marcia. Meet me down at Ironworks Estate — Drez's armoured cash-and-supply van rolls out in ten minutes. £4,500 score inside.",
  },
  {
    index: 9,
    chapter: 4,
    chapterTitle: 'KING OF THE ENDS',
    title: 'Blackthorn Burial',
    rewardCash: 5000,
    startLocationName: "Devon's Safe House",
    smsSender: 'KIERAN',
    smsTime: '01:05',
    smsBody:
      "This is it, D. Drez locked down Blackthorn MUGA with his top crew. Link me and Ray at your flat — end B-Block tonight and bring Mum's £30,000 home.",
  },
];

export interface StorySmsMessage {
  id: string;
  sender: StoryCharacterId;
  time: string;
  missionNumber: number;
  title: string;
  body: string;
  isCurrent: boolean;
}

export interface MissionTargetVehicle {
  id: string;
  kind: 'met_carrier' | 'taz_hatch' | 'drez_armoured_van' | 'getaway_coupe';
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  maxSpeed: number;
  hp: number;
  maxHp: number;
  length: number;
  width: number;
  collisionRadius: number;
  bodyColor: string;
  roofColor: string;
  accentColor: string;
  destX: number;
  destY: number;
  stopped: boolean;
  stolenByPlayer: boolean;
  hitFlashTimer: number;
  /** Real road-graph route (map.trafficNodes IDs) so mission vehicles drive like authentic UK road traffic */
  routeNodeIds?: number[];
  /** Index into routeNodeIds pointing to the current target intersection node (toNodeId) */
  routeCursor?: number;
  fromNodeId?: number;
  toNodeId?: number;
  nextNodeId?: number;
  /** Visual front-wheel steering angle (-0.42..0.42 rad) */
  steerAngle?: number;
  /** Brake-light state when decelerating into corners, traffic, or impacts */
  braking?: boolean;
  /** Lateral/impact shunt velocity from collisions (decays with tyre grip) */
  knockVx?: number;
  knockVy?: number;
  /** Yaw spin impulse from side T-bone / PIT collisions (decays smoothly) */
  angularVel?: number;
  /** Brief throttle dip after a heavy ram impact */
  ramStunTimer?: number;
  /** Stuck watchdog & reverse-and-turn unstuck recovery timers */
  stuckTimer?: number;
  reverseTimer?: number;
  reverseSteerDir?: -1 | 1;
  repathCooldown?: number;
  /** Current patrol checkpoint index for Mission 9 Drez Armoured Van street loop */
  patrolWaypointIdx?: number;
}

export interface MissionTrafficObstacle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

const MISSION_9_PATROL_WAYPOINTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 18500, y: 8500 },
  { x: 18500, y: 17800 },
  { x: 6040, y: 18050 },
  { x: 6400, y: 8400 },
];

/**
 * Finds the nearest safe interior road intersection node (`map.trafficNodes`) to a world position.
 */
export function findNearestSafeRoadNode(map: MapData, x: number, y: number): TrafficNode | null {
  let best: TrafficNode | null = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < map.trafficNodes.length; i++) {
    const n = map.trafficNodes[i];
    if (!isSafeInteriorTrafficNode(n, map.worldSize)) continue;
    if (!n.neighbors || n.neighbors.length === 0) continue;
    const dx = n.x - x;
    const dy = n.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = n;
    }
  }
  return best;
}

/**
 * Computes the shortest real street-by-street path across `map.trafficNodes` using Dijkstra
 * (runs only on spawn or off-route recovery — ~180 nodes, <0.15ms).
 */
export function findRoadGraphPath(map: MapData, startNodeId: number, goalNodeId: number): number[] {
  const nodes = map.trafficNodes;
  if (!nodes[startNodeId] || !nodes[goalNodeId]) return [];
  if (startNodeId === goalNodeId) return [startNodeId];

  const dist = new Float64Array(nodes.length);
  dist.fill(Infinity);
  const prev = new Int32Array(nodes.length);
  prev.fill(-1);
  const visited = new Uint8Array(nodes.length);

  dist[startNodeId] = 0;

  for (let iter = 0; iter < nodes.length; iter++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === goalNodeId) break;
    visited[u] = 1;

    const uNode = nodes[u];
    if (!uNode || !uNode.neighbors) continue;
    for (let k = 0; k < uNode.neighbors.length; k++) {
      const v = uNode.neighbors[k];
      if (visited[v]) continue;
      const vNode = nodes[v];
      if (!isSafeInteriorTrafficNode(vNode, map.worldSize)) continue;
      const edgeCost = Math.hypot(vNode.x - uNode.x, vNode.y - uNode.y);
      const alt = bestD + edgeCost;
      if (alt < dist[v]) {
        dist[v] = alt;
        prev[v] = u;
      }
    }
  }

  if (prev[goalNodeId] === -1) return [startNodeId];
  const path: number[] = [];
  let cur = goalNodeId;
  while (cur !== -1) {
    path.push(cur);
    if (cur === startNodeId) break;
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

/**
 * Spawns a moving mission target vehicle squarely on a real UK left-hand road lane near `(desiredX, desiredY)`,
 * aligned straight along the road heading toward `(destX, destY)` with a full road-graph route.
 */
export function spawnTargetVehicleOnRoad(
  map: MapData,
  desiredX: number,
  desiredY: number,
  destX: number,
  destY: number,
  vehicleRadius: number
): {
  x: number;
  y: number;
  angle: number;
  fromNodeId: number;
  toNodeId: number;
  nextNodeId?: number;
  routeNodeIds: number[];
  routeCursor: number;
} {
  const startNode = findNearestSafeRoadNode(map, desiredX, desiredY);
  const goalNode = findNearestSafeRoadNode(map, destX, destY);

  if (!startNode || !goalNode) {
    const fallback = findClearPoint(desiredX, desiredY, vehicleRadius + 10, map);
    return {
      x: fallback.x,
      y: fallback.y,
      angle: Math.atan2(destY - fallback.y, destX - fallback.x),
      fromNodeId: 0,
      toNodeId: 0,
      routeNodeIds: [],
      routeCursor: 0,
    };
  }

  let route = findRoadGraphPath(map, startNode.id, goalNode.id);
  if (route.length < 2) {
    // Pick any valid safe neighbor so the car still spawns on a real road segment
    const safeNeighbor = startNode.neighbors.find((nid) =>
      isSafeInteriorTrafficNode(map.trafficNodes[nid], map.worldSize)
    );
    if (safeNeighbor !== undefined) {
      route = [startNode.id, safeNeighbor];
    }
  }

  const fromNode = map.trafficNodes[route[0]] ?? startNode;
  const toNode = map.trafficNodes[route[1]] ?? fromNode;
  const nextNodeId = route.length > 2 ? route[2] : undefined;

  const { nx, ny, fx, fy } = getUkLeftLaneNormal(fromNode.x, fromNode.y, toNode.x, toNode.y);
  const laneOff = getRoadLeftLaneOffset(fromNode, toNode);
  const segLen = Math.hypot(toNode.x - fromNode.x, toNode.y - fromNode.y);
  const roadAngle = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);

  // Project desired point onto the first road edge (clamped cleanly inside the straight road segment)
  const rawProj =
    segLen > 1 ? ((desiredX - fromNode.x) * fx + (desiredY - fromNode.y) * fy) / segLen : 0.3;
  const baseT = Math.max(0.18, Math.min(0.68, rawProj));
  const candidateTs = [baseT, 0.35, 0.55, 0.2, 0.75];

  let spawnX = fromNode.x + fx * segLen * baseT + nx * laneOff;
  let spawnY = fromNode.y + fy * segLen * baseT + ny * laneOff;
  let foundClear = false;
  for (let i = 0; i < candidateTs.length; i++) {
    const t = candidateTs[i];
    const cx = fromNode.x + fx * segLen * t + nx * laneOff;
    const cy = fromNode.y + fy * segLen * t + ny * laneOff;
    const clearRoundabout = !map.roundabouts.some(
      (rb) => Math.hypot(cx - rb.cx, cy - rb.cy) < rb.innerRadius + vehicleRadius + 16
    );
    if (clearRoundabout && isPointClearOfBuildings(cx, cy, vehicleRadius * 0.85, map)) {
      spawnX = cx;
      spawnY = cy;
      foundClear = true;
      break;
    }
  }
  if (!foundClear) {
    const clr = findClearPoint(spawnX, spawnY, vehicleRadius + 8, map);
    spawnX = clr.x;
    spawnY = clr.y;
  }

  return {
    x: spawnX,
    y: spawnY,
    angle: roadAngle,
    fromNodeId: fromNode.id,
    toNodeId: toNode.id,
    nextNodeId,
    routeNodeIds: route,
    routeCursor: route.length > 1 ? 1 : 0,
  };
}

export interface MissionGoldMarker {
  x: number;
  y: number;
  radius: number;
  label: string;
  kind: 'start' | 'objective' | 'pry_safe' | 'pickup' | 'dropoff';
}

export interface StoryMissionHudState {
  active: boolean;
  missionIndex: number;
  chapter: number;
  chapterTitle: string;
  title: string;
  objectiveText: string;
  timerSeconds: number | null;
  pryProgress: number | null; // 0..1 when prying safe or van rear doors
  pryLabel: string | null;
  bossName: string | null;
  bossHpPct: number | null; // 0..1 for target van or Drez boss bar
}

export interface MissionFailedState {
  missionIndex: number;
  missionTitle: string;
  reason: string;
}

export interface StoryVictoryState {
  visible: boolean;
  totalCashBanked: number;
  turfBonusPct: number;
  unlockedCarName: string;
}

export interface StoryHudSnapshot {
  currentMissionIndex: number;
  introSeen: boolean;
  storyCompleted: boolean;
  turfBonusActive: boolean;
  drezCoupeUnlocked: boolean;
  activeCutscene: ActiveCutsceneState | null;
  commsBanner: LiveCommsBanner | null;
  activeMission: StoryMissionHudState | null;
  nextMissionMarker: {
    missionIndex: number;
    chapter: number;
    title: string;
    locationName: string;
    x: number;
    y: number;
  } | null;
  activeObjectivePin: {
    label: string;
    x: number;
    y: number;
  } | null;
  missionFailed: MissionFailedState | null;
  storyVictory: StoryVictoryState | null;
  smsMessages: StorySmsMessage[];
  unreadStorySms: boolean;
  /** Interactive Mission 10 Stage 2 prompt when standing outside Drez's locked stash house door */
  drezDoorPrompt: {
    active: boolean;
    x: number;
    y: number;
    dialogue: string;
  } | null;
}

export interface StoryEngineCallbacks {
  onGrantBankedCash: (amount: number, reason: string) => void;
  onEquipFreeMacheteIfUnarmed: (id: MacheteId) => void;
  onSetWantedStars: (stars: number, spawnRoadblocks?: boolean) => void;
  onClearHeatAndPolice: () => void;
  onSpawnMissionEnemy: (spec: {
    tag: string;
    x: number;
    y: number;
    kind: 'rival' | 'officer';
    weapon: 'fists' | MacheteId;
    isGunman?: boolean;
    isShotgunner?: boolean;
    hp: number;
    outfitColor: string;
    accentColor: string;
    shoutText?: string;
    isBoss?: boolean;
  }) => number;
  onClearMissionEnemies: () => void;
  onCountAliveMissionEnemies: (tagPrefix?: string) => number;
  onFindNearestAliveMissionEnemy?: (tagPrefix?: string) => { x: number; y: number } | null;
  onGetBossHpPct: () => number | null;
  onSpawnMissionRivalCar: (x: number, y: number) => void;
  onSpawnMissionSurron: (x: number, y: number) => void;
  onPutDevonInCar: (x: number, y: number, angle: number, bodyColor: string, accentColor: string) => void;
  onSetGpsTo: (x: number, y: number, label: string, subtitle?: string) => void;
  onToast: (text: string, tone: 'cash' | 'heat' | 'spray' | 'info', duration?: number) => void;
  onPlayImpact: (intensity: number) => void;
  onPlayCash: () => void;
  onSpawnParticles: (
    x: number,
    y: number,
    count: number,
    color: string,
    minSpd: number,
    maxSpd: number,
    minR: number,
    maxR: number,
    minLife: number,
    maxLife: number
  ) => void;
  onPersistStoryState: (state: StorySaveState) => void;
  onUnlockDrezCoupe: () => void;
  onSpeakCharacterLine: (
    character: StoryCharacterId,
    text: string,
    channel?: 'BURNER' | 'RADIO'
  ) => void;
  /** Optional Mission 10 Stage 2 -> 3 indoor breach callbacks */
  onEnterDrezHideout?: () => void;
  onPlayDoorBreach?: () => void;
}

const CHARACTER_SPRITE_PALETTE: Record<
  StoryCharacterId,
  { skin: string; hair: string; jacket: string; accent: string; headwear?: string }
> = {
  DEVON: { skin: '#5c3520', hair: '#111318', jacket: '#181c24', accent: '#9ca3af' },
  MARCIA: { skin: '#7c4b2d', hair: '#1e1b2e', jacket: '#6d4c66', accent: '#93c5fd', headwear: 'headwrap' },
  KIERAN: { skin: '#a46c46', hair: '#161414', jacket: '#14532d', accent: '#cbd5e1' },
  RAY: { skin: '#492918', hair: '#0f1115', jacket: '#2c1e18', accent: '#d97706', headwear: 'beanie' },
  DREZ: { skin: '#7c4c2f', hair: '#0a0a0c', jacket: '#111317', accent: '#dc2626', headwear: 'skimask' },
  MERCER: { skin: '#ddb69e', hair: '#6b7280', jacket: '#27303c', accent: '#1d4ed8' },
  DOCTOR: { skin: '#c69775', hair: '#1e293b', jacket: '#f8fafc', accent: '#0d9488' },
};

function findClearPoint(x: number, y: number, radius: number, map: MapData): { x: number; y: number } {
  if (isPointClearOfBuildings(x, y, radius, map)) return { x, y };
  for (const r of [55, 110, 175, 240, 320]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tx = Math.max(450, Math.min(map.worldSize - 450, x + Math.cos(a) * r));
      const ty = Math.max(450, Math.min(map.worldSize - 450, y + Math.sin(a) * r));
      if (isPointClearOfBuildings(tx, ty, radius, map)) return { x: tx, y: ty };
    }
  }
  return { x, y };
}

export function getBlackthornMugaCenter(map: MapData): { x: number; y: number } {
  // Prefer a real MUGA cage inside Blackthorn Estate (NE quadrant: x >= 13000, y <= 11500)
  for (const c of map.courts) {
    const cx = c.x + c.w * 0.5;
    const cy = c.y + c.h * 0.5;
    if (cx >= 13000 && cy <= 11500) {
      return { x: cx, y: cy };
    }
  }
  return findClearPoint(18520, 8520, 48, map);
}

export function getIronworksChopShopPoint(map: MapData): { x: number; y: number } {
  const iron = map.sprayGarages.find((g) => g.id === 'spray_ironworks');
  if (iron) return { x: iron.entryX, y: iron.entryY };
  return findClearPoint(4450, 19450, 40, map);
}

function findNearestSprayGarage(x: number, y: number, map: MapData) {
  let best = map.sprayGarages[0];
  let bestDist = Infinity;
  for (const g of map.sprayGarages) {
    const d = Math.hypot(g.entryX - x, g.entryY - y);
    if (d < bestDist) {
      bestDist = d;
      best = g;
    }
  }
  return best;
}

function isNearAnySprayGarage(x: number, y: number, radius: number, map: MapData): boolean {
  for (const g of map.sprayGarages) {
    if (Math.hypot(g.entryX - x, g.entryY - y) <= radius) return true;
  }
  return false;
}

function findNearestOpenViaductArch(x: number, y: number, map: MapData): { x: number; y: number } {
  const archY = map.viaduct.y + map.viaduct.h * 0.5;
  let bestX = map.bladeShop.doorX;
  let bestDist = Infinity;
  for (const arch of map.viaduct.arches) {
    if (!arch.open) continue;
    const cx = arch.x + arch.w * 0.5;
    const d = Math.hypot(cx - x, archY - y);
    if (d < bestDist) {
      bestDist = d;
      bestX = cx;
    }
  }
  return { x: bestX, y: archY };
}

export function getMissionStartPoint(missionIndex: number, map: MapData): { x: number; y: number } {
  let raw: { x: number; y: number };
  switch (missionIndex) {
    case 0: // Mission 1: Railway Arch Underpass (well clear of Viaduct Blades >=350px)
      raw = { x: map.bladeShop.doorX - 420, y: map.bladeShop.doorY + 260 };
      break;
    case 2: // Mission 3: High Street Bus Shelter (clear of Viaduct Blades & High St shops)
      raw = { x: map.bladeShop.doorX + 460, y: map.bladeShop.doorY + 280 };
      break;
    case 4: // Mission 5: Viaduct Eastern Underpass
      raw = { x: map.bladeShop.doorX + 520, y: map.bladeShop.doorY - 260 };
      break;
    case 7: // Mission 8: Viaduct Western Yard
      raw = { x: map.bladeShop.doorX - 480, y: map.bladeShop.doorY - 260 };
      break;
    case 1: // Mission 2: Southgate Sidings Forecourt (clear of Crop House doorway >=250px)
      raw = { x: map.growHouse.doorX + 310, y: map.growHouse.doorY + 180 };
      break;
    case 3: // Mission 4: Crow Heath Estate Forecourt (clear of Safe House doorway >=250px)
    case 6: // Mission 7: Crow Heath Estate Forecourt
    case 9: // Mission 10: Crow Heath Estate Forecourt
      raw = { x: map.safeHouse.doorX + 320, y: map.safeHouse.doorY + 210 };
      break;
    case 5: // Mission 6: Southgate Sidings
      raw = findClearPoint(6040, 17050, 38, map);
      break;
    case 8: // Mission 9: Ironworks Estate
      raw = getIronworksChopShopPoint(map);
      break;
    default:
      raw = { x: map.safeHouse.doorX + 320, y: map.safeHouse.doorY + 210 };
      break;
  }
  return enforceMissionDoorwayClearance(
    raw.x,
    raw.y,
    map,
    MIN_MISSION_DOORWAY_CLEARANCE,
    MIN_BLADE_SHOP_CLEARANCE
  );
}

export class StoryEngine {
  public save: StorySaveState = { ...DEFAULT_STORY_SAVE_STATE };
  public activeCutscene: ActiveCutsceneState | null = null;
  public commsBanner: LiveCommsBanner | null = null;
  public missionFailed: MissionFailedState | null = null;
  public storyVictory: StoryVictoryState | null = null;
  public unreadStorySms = false;

  // Live mission runtime state
  public activeMissionIndex: number | null = null;
  public stage = 0;
  public objectiveText = '';
  public timerSeconds: number | null = null;
  public pryProgress: number | null = null;
  public pryLabel: string | null = null;
  public surviveTimer = 0;
  public archCoverTimer = 0;
  public activeMarkers: MissionGoldMarker[] = [];
  public targetVehicle: MissionTargetVehicle | null = null;
  public missionPickup: { x: number; y: number; label: string; collected: boolean } | null = null;
  public subTargets: Array<{ x: number; y: number; label: string; done: boolean; spawned: boolean }> = [];
  public safePos: { x: number; y: number } | null = null;
  public startCooldown = 0;

  private nextCommsId = 1;
  private cachedStartPoint: { missionIndex: number; x: number; y: number } | null = null;
  private gpsRefreshAccum = 0;
  private m5LookoutSpawned = false;
  private lastTazPos: { x: number; y: number } | null = null;
  private drezDoorBegged = false;
  private drezDoorPromptActive = false;

  public hydrate(saved: Partial<StorySaveState> | undefined): void {
    this.save = {
      currentMissionIndex:
        typeof saved?.currentMissionIndex === 'number'
          ? Math.max(0, Math.min(STORY_MISSIONS.length, Math.floor(saved.currentMissionIndex)))
          : 0,
      introSeen: Boolean(saved?.introSeen),
      storyCompleted: Boolean(saved?.storyCompleted),
      turfBonusActive: Boolean(saved?.turfBonusActive || saved?.storyCompleted),
      drezCoupeUnlocked: Boolean(saved?.drezCoupeUnlocked || saved?.storyCompleted),
    };
    this.clearActiveMissionRuntime();
    this.activeCutscene = null;
    this.commsBanner = null;
    this.missionFailed = null;
    this.storyVictory = null;
    this.cachedStartPoint = null;
  }

  public resetAll(): void {
    this.save = { ...DEFAULT_STORY_SAVE_STATE };
    this.clearActiveMissionRuntime();
    this.activeCutscene = null;
    this.commsBanner = null;
    this.missionFailed = null;
    this.storyVictory = null;
    this.unreadStorySms = false;
    this.cachedStartPoint = null;
  }

  public clearActiveMissionRuntime(): void {
    this.activeMissionIndex = null;
    this.stage = 0;
    this.objectiveText = '';
    this.timerSeconds = null;
    this.pryProgress = null;
    this.pryLabel = null;
    this.surviveTimer = 0;
    this.archCoverTimer = 0;
    this.activeMarkers = [];
    this.targetVehicle = null;
    this.missionPickup = null;
    this.subTargets = [];
    this.safePos = null;
    this.gpsRefreshAccum = 0;
    this.m5LookoutSpawned = false;
    this.lastTazPos = null;
    this.drezDoorBegged = false;
    this.drezDoorPromptActive = false;
  }

  public isCutsceneActive(): boolean {
    return this.activeCutscene !== null;
  }

  public isMissionActive(): boolean {
    return this.activeMissionIndex !== null;
  }

  public getPayoutMultiplier(): number {
    return this.save.turfBonusActive ? 1.25 : 1.0;
  }

  public markSmsRead(): void {
    this.unreadStorySms = false;
  }

  public pushComms(
    speaker: StoryCharacterId,
    text: string,
    channel: 'BURNER' | 'RADIO' = 'BURNER',
    duration = 4.6,
    cb?: Pick<StoryEngineCallbacks, 'onSpeakCharacterLine'>
  ): void {
    this.commsBanner = {
      id: this.nextCommsId++,
      speaker,
      text,
      channel,
      remaining: duration,
      maxDuration: duration,
    };
    cb?.onSpeakCharacterLine(speaker, text, channel);
  }

  public getNextStartPoint(map: MapData): { missionIndex: number; x: number; y: number } | null {
    if (this.save.storyCompleted || this.save.currentMissionIndex >= STORY_MISSIONS.length) {
      return null;
    }
    if (
      !this.cachedStartPoint ||
      this.cachedStartPoint.missionIndex !== this.save.currentMissionIndex
    ) {
      const pt = getMissionStartPoint(this.save.currentMissionIndex, map);
      this.cachedStartPoint = {
        missionIndex: this.save.currentMissionIndex,
        x: pt.x,
        y: pt.y,
      };
    }
    return this.cachedStartPoint;
  }

  public triggerOpeningCutscene(map: MapData, cb: StoryEngineCallbacks): void {
    const hospX = map.hospital?.doorX ?? 11650;
    const hospY = map.hospital?.doorY ?? 11200;
    const shX = map.safeHouse.doorX;
    const shY = map.safeHouse.doorY;
    const lines: CutsceneLine[] = [
      {
        speaker: 'MARCIA',
        text: "Devon, the consultant just left. NHS waiting list is fourteen months — I haven't got fourteen months, love.",
        camX: hospX,
        camY: hospY,
        camZoom: 1.08,
      },
      {
        speaker: 'MARCIA',
        text: "Harley Street can take me straight away for £25,000 upfront. Promise me you won't do nothing stupid.",
        camX: hospX,
        camY: hospY,
        camZoom: 1.12,
      },
      {
        speaker: 'DEVON',
        text: "Stop stressing, Mum. You're getting that op — I'll find every penny myself.",
        camX: hospX + 18,
        camY: hospY + 14,
        camZoom: 1.12,
      },
      {
        speaker: 'KIERAN',
        text: "Yo D, heard about Mum. Ray's waiting under The Viaduct Arches with work right now — follow the gold ring.",
        camX: shX,
        camY: shY,
        camZoom: 1.02,
      },
    ];

    this.activeCutscene = {
      id: 'intro_25k_deadline',
      title: 'THE £25,000 DEADLINE',
      chapterLabel: 'PROLOGUE · CROW HEATH GENERAL',
      locationLabel: 'CROW HEATH GENERAL HOSPITAL',
      lines,
      lineIndex: 0,
      camX: hospX,
      camY: hospY,
      camZoom: 1.08,
      actors: [
        { characterId: 'MARCIA', x: hospX - 18, y: hospY + 16, angle: 0.1 },
        { characterId: 'DEVON', x: hospX + 16, y: hospY + 20, angle: Math.PI - 0.1 },
        { characterId: 'KIERAN', x: shX + 24, y: shY + 22, angle: Math.PI * 0.5 },
      ],
      onCompleteAction: 'after_intro',
    };
    cb.onSpeakCharacterLine(lines[0].speaker, lines[0].text);
  }

  public triggerMissionBriefing(missionIndex: number, map: MapData, cb: StoryEngineCallbacks): void {
    const def = STORY_MISSIONS[missionIndex];
    if (!def) return;
    const pt = getMissionStartPoint(missionIndex, map);
    const lines = this.buildMissionBriefingLines(missionIndex, map, pt);
    const actors = this.buildMissionBriefingActors(missionIndex, pt);
    const first = lines[0];

    this.activeCutscene = {
      id: `briefing_m${missionIndex + 1}`,
      title: def.title.toUpperCase(),
      chapterLabel: `CHAPTER ${def.chapter} — ${def.chapterTitle}`,
      locationLabel: def.startLocationName.toUpperCase(),
      lines,
      lineIndex: 0,
      camX: first.camX ?? pt.x,
      camY: first.camY ?? pt.y,
      camZoom: first.camZoom ?? 1.06,
      actors,
      onCompleteAction: 'start_mission',
      missionIndex,
    };
    cb.onSpeakCharacterLine(first.speaker, first.text);
  }

  /**
   * Replays any already-completed story mission from the burner phone without resetting campaign progress.
   */
  public replayMission(missionIndex: number, map: MapData, cb: StoryEngineCallbacks): boolean {
    if (missionIndex < 0 || missionIndex >= STORY_MISSIONS.length) return false;
    const isCompleted = this.save.storyCompleted || missionIndex < this.save.currentMissionIndex;
    if (!isCompleted) return false;

    cb.onClearMissionEnemies();
    this.clearActiveMissionRuntime();
    this.missionFailed = null;
    this.storyVictory = null;
    const def = STORY_MISSIONS[missionIndex];
    cb.onToast(`STORY REPLAY · CH.${def.chapter}: ${def.title.toUpperCase()}`, 'info', 3.5);
    this.triggerMissionBriefing(missionIndex, map, cb);
    return true;
  }

  private triggerFinalHospitalCutscene(map: MapData, cb: StoryEngineCallbacks): void {
    const shX = map.safeHouse.doorX;
    const shY = map.safeHouse.doorY;
    const lines: CutsceneLine[] = [
      {
        speaker: 'DEVON',
        text: "Thirty grand, Mum — every note accounted for. Clinic's cleared, and your surgical team's right outside.",
        camX: shX,
        camY: shY + 14,
        camZoom: 1.12,
      },
      {
        speaker: 'DOCTOR',
        text: "Afternoon, Mrs. Brooks. Everything's set for theatre this morning — walk steady with us to the transport.",
        camX: shX - 18,
        camY: shY + 26,
        camZoom: 1.14,
      },
      {
        speaker: 'MARCIA',
        text: "You kept your word, my boy. Look after yourself while I'm in there — no more running through the rain.",
        camX: shX - 6,
        camY: shY + 20,
        camZoom: 1.16,
      },
      {
        speaker: 'DEVON',
        text: "You just come back strong, Mum. Drez is finished — Crow Heath is quiet tonight.",
        camX: shX + 6,
        camY: shY + 16,
        camZoom: 1.04,
      },
    ];

    this.activeCutscene = {
      id: 'finale_hospital_ending',
      title: 'HOME SAFE · £30,000 PAID',
      chapterLabel: 'CHAPTER 4 FINALE · FOR MUM',
      locationLabel: "HERON HOUSE · DEVON'S FRONT DOOR",
      lines,
      lineIndex: 0,
      camX: shX,
      camY: shY + 14,
      camZoom: 1.12,
      actors: [
        { characterId: 'MARCIA', x: shX, y: shY + 24, angle: Math.PI * 0.5 },
        { characterId: 'DOCTOR', x: shX - 24, y: shY + 30, angle: Math.PI * 0.42 },
        { characterId: 'DOCTOR', x: shX + 24, y: shY + 30, angle: Math.PI * 0.58 },
        { characterId: 'DEVON', x: shX + 12, y: shY + 8, angle: Math.PI * 0.65 },
        { characterId: 'KIERAN', x: shX - 36, y: shY + 12, angle: 0.25 },
      ],
      onCompleteAction: 'after_finale',
    };
    cb.onSpeakCharacterLine(lines[0].speaker, lines[0].text);
  }

  public advanceCutscene(map: MapData, cb: StoryEngineCallbacks): void {
    const cs = this.activeCutscene;
    if (!cs) return;
    if (cs.lineIndex + 1 < cs.lines.length) {
      cs.lineIndex += 1;
      const line = cs.lines[cs.lineIndex];
      if (line.camX !== undefined) cs.camX = line.camX;
      if (line.camY !== undefined) cs.camY = line.camY;
      if (line.camZoom !== undefined) cs.camZoom = line.camZoom;
      cb.onSpeakCharacterLine(line.speaker, line.text);
      return;
    }
    this.finishCutscene(map, cb);
  }

  public skipCutscene(map: MapData, cb: StoryEngineCallbacks): void {
    if (!this.activeCutscene) return;
    this.finishCutscene(map, cb);
  }

  private finishCutscene(map: MapData, cb: StoryEngineCallbacks): void {
    const cs = this.activeCutscene;
    if (!cs) return;
    this.activeCutscene = null;

    if (cs.onCompleteAction === 'after_intro') {
      this.save.introSeen = true;
      this.unreadStorySms = true;
      cb.onPersistStoryState({ ...this.save });
      const firstPt = this.getNextStartPoint(map);
      if (firstPt) {
        cb.onSetGpsTo(
          firstPt.x,
          firstPt.y,
          'CH.1 · HOSPITAL BILLS & CORNER GRAFT',
          'Meet Ray & Kieran at The Viaduct Arches'
        );
      }
      cb.onToast('NEW TEXT FROM KIERAN · HEAD TO GOLD RING AT VIADUCT ARCHES', 'cash', 4.0);
      return;
    }

    if (cs.onCompleteAction === 'start_mission' && cs.missionIndex !== undefined) {
      this.beginMissionGameplay(cs.missionIndex, map, cb);
      return;
    }

    if (cs.onCompleteAction === 'after_finale') {
      this.save.currentMissionIndex = STORY_MISSIONS.length;
      this.save.storyCompleted = true;
      this.save.turfBonusActive = true;
      this.save.drezCoupeUnlocked = true;
      cb.onUnlockDrezCoupe();
      cb.onPersistStoryState({ ...this.save });
      this.storyVictory = {
        visible: true,
        totalCashBanked: 30000,
        turfBonusPct: 25,
        unlockedCarName: DREZ_COUPE_SPEC.name,
      };
    }
  }

  public dismissVictoryScreen(): void {
    this.storyVictory = null;
  }

  public failActiveMission(reason: string, cb: StoryEngineCallbacks): void {
    if (this.activeMissionIndex === null) return;
    const def = STORY_MISSIONS[this.activeMissionIndex];
    const failedIdx = this.activeMissionIndex;
    cb.onClearMissionEnemies();
    this.clearActiveMissionRuntime();
    this.startCooldown = 4.0;
    this.missionFailed = {
      missionIndex: failedIdx,
      missionTitle: def ? def.title : 'STORY JOB',
      reason,
    };
  }

  public retryFailedMission(map: MapData, cb: StoryEngineCallbacks): void {
    if (!this.missionFailed) return;
    const idx = this.missionFailed.missionIndex;
    this.missionFailed = null;
    this.beginMissionGameplay(idx, map, cb);
  }

  public dismissFailedToFreeRoam(map: MapData, cb: StoryEngineCallbacks): void {
    this.missionFailed = null;
    this.startCooldown = 5.0;
    const nextPt = this.getNextStartPoint(map);
    if (nextPt) {
      const def = STORY_MISSIONS[nextPt.missionIndex];
      cb.onSetGpsTo(nextPt.x, nextPt.y, `CH.${def.chapter} · ${def.title.toUpperCase()}`, def.startLocationName);
    }
  }

  /**
   * Immediately cancels any active Story Mission on Hospitalization / Arrest
   * without showing a blocking retry modal, restoring the Gold start marker so Devon
   * must walk out of Hospital/Custody and travel back to restart from the beginning.
   */
  public cancelActiveMissionForHospital(map: MapData, cb: StoryEngineCallbacks): boolean {
    const hadActive = this.activeMissionIndex !== null || this.missionFailed !== null;
    if (!hadActive) return false;
    cb.onClearMissionEnemies();
    this.clearActiveMissionRuntime();
    this.missionFailed = null;
    this.startCooldown = 5.0;
    const nextPt = this.getNextStartPoint(map);
    if (nextPt) {
      const def = STORY_MISSIONS[nextPt.missionIndex];
      cb.onSetGpsTo(nextPt.x, nextPt.y, `CH.${def.chapter} · ${def.title.toUpperCase()}`, def.startLocationName);
    }
    return true;
  }

  /**
   * Starts the live gameplay objectives for Mission index 0..9 right after its briefing cutscene.
   */
  public beginMissionGameplay(missionIndex: number, map: MapData, cb: StoryEngineCallbacks): void {
    const def = STORY_MISSIONS[missionIndex];
    if (!def) return;
    cb.onClearMissionEnemies();
    this.clearActiveMissionRuntime();
    this.missionFailed = null;
    this.activeMissionIndex = missionIndex;
    this.stage = 0;

    switch (missionIndex) {
      case 0: {
        // MISSION 1: Hospital Bills & Corner Graft
        cb.onEquipFreeMacheteIfUnarmed('rusty');
        const archX = map.bladeShop.doorX;
        const archY = map.bladeShop.doorY + 125;
        const p1 = findClearPoint(archX - 65, archY + 35, 22, map);
        const p2 = findClearPoint(archX + 75, archY + 45, 22, map);
        cb.onSpawnMissionEnemy({
          tag: 'm1_runner',
          x: p1.x,
          y: p1.y,
          kind: 'rival',
          weapon: 'rusty',
          hp: 65,
          outfitColor: '#18181b',
          accentColor: '#ef4444',
          shoutText: 'Oi! Ray got a new runner?! Drop the bag!',
        });
        cb.onSpawnMissionEnemy({
          tag: 'm1_runner',
          x: p2.x,
          y: p2.y,
          kind: 'rival',
          weapon: 'fists',
          hp: 60,
          outfitColor: '#1f2937',
          accentColor: '#ef4444',
          shoutText: "B-Block's arch now blud!",
        });
        this.objectiveText = 'DEFEAT B-BLOCK RUNNERS AT THE ARCH EXIT (0/2)';
        this.activeMarkers = [{ x: p1.x, y: p1.y, radius: 75, label: 'B-BLOCK TARGET', kind: 'objective' }];
        cb.onSetGpsTo(archX, archY + 35, 'DEFEAT B-BLOCK RUNNERS', 'Outside The Viaduct Arches');
        this.pushComms('RAY', "Two B-Block runners blocking the arch exit! Put that blade to work, Devon!", 'BURNER', 4.5, cb);
        break;
      }

      case 1: {
        // MISSION 2: Hands Off Our Ends (3 marked corners — collectors spawn upon arrival so they NEVER wander off!)
        const corners = [
          { ...findClearPoint(10520, 12080, 32, map), label: 'HIGH STREET WEST CORNER' },
          { ...findClearPoint(14520, 12080, 32, map), label: 'HIGH STREET EAST CORNER' },
          { ...findClearPoint(16060, 16080, 32, map), label: 'GORSE TERRACES CORNER' },
        ];
        this.subTargets = corners.map((c) => ({ ...c, done: false, spawned: false }));
        this.objectiveText = `DRIVE TO CORNER 1/3 · ${corners[0].label}`;
        this.activeMarkers = [
          { x: corners[0].x, y: corners[0].y, radius: 85, label: corners[0].label, kind: 'objective' },
        ];
        cb.onSetGpsTo(corners[0].x, corners[0].y, corners[0].label, 'Corner 1/3 · Clear B-Block collectors');
        this.pushComms('KIERAN', "Three corners marked on your Sat-Nav. Pull up to each gold ring and drop Drez's collectors!", 'BURNER', 4.8, cb);
        break;
      }

      case 2: {
        // MISSION 3: Midnight Drops (160s countdown + 10s per drop, 5 estate drops + 2 B-Block hatchbacks)
        const drops = [
          { ...findClearPoint(8050, 5050, 36, map), label: 'DROP 1 · ASHFIELD NORTH' },
          { ...findClearPoint(5050, 4050, 36, map), label: 'DROP 2 · ASHFIELD COURT' },
          { ...findClearPoint(3050, 6050, 36, map), label: 'DROP 3 · ASHFIELD WEST' },
          { ...findClearPoint(3050, 10050, 36, map), label: 'DROP 4 · MOORLAND NORTH' },
          { ...findClearPoint(5050, 12050, 36, map), label: 'DROP 5 · MOORLAND WALK-UPS' },
        ];
        this.subTargets = drops.map((d) => ({ ...d, done: false, spawned: true }));
        this.timerSeconds = 160;
        this.objectiveText = 'HIT 5 ESTATE DROP POINTS (0/5)';
        this.activeMarkers = [
          { x: drops[0].x, y: drops[0].y, radius: 95, label: drops[0].label, kind: 'dropoff' },
        ];
        cb.onSpawnMissionRivalCar(map.bladeShop.doorX - 380, map.bladeShop.doorY + 140);
        cb.onSpawnMissionRivalCar(map.bladeShop.doorX + 360, map.bladeShop.doorY + 140);
        cb.onSetGpsTo(drops[0].x, drops[0].y, drops[0].label, '160s Countdown (+10s per drop)');
        this.pushComms('RAY', "Two B-Block hatchbacks just clocked you! Foot down — hit all 5 estate drops!", 'RADIO', 4.8, cb);
        break;
      }

      case 3: {
        // MISSION 4: Kick-Off at Southgate (115s fair race to Crop House -> 4 raiders -> steal coupe to Chop Shop)
        this.timerSeconds = 115;
        const ghX = map.growHouse.doorX;
        const ghY = map.growHouse.doorY;
        this.objectiveText = 'RACE TO SOUTHGATE CROP HOUSE!';
        this.activeMarkers = [{ x: ghX, y: ghY, radius: 145, label: 'SOUTHGATE CROP HOUSE', kind: 'objective' }];
        cb.onSetGpsTo(ghX, ghY, 'DEFEND SOUTHGATE CROP HOUSE', 'Get down Southgate before B-Block breaks in!');
        this.pushComms('KIERAN', "They're smashing the Crop House shutter! Floor it down to Southgate, bro!", 'BURNER', 4.8, cb);
        break;
      }

      case 4: {
        // MISSION 5: Poison the Well (Slip into Blackthorn -> lookout spawns on arrival -> 3s pry -> escape Sur-Rons)
        cb.onEquipFreeMacheteIfUnarmed('rusty');
        const safeSpot = findClearPoint(16520, 6520, 42, map);
        this.safePos = safeSpot;
        this.m5LookoutSpawned = false;
        this.objectiveText = 'INFILTRATE BLACKTHORN TO DREZ STASH SAFE';
        this.activeMarkers = [
          { x: safeSpot.x, y: safeSpot.y, radius: 76, label: "DREZ'S STASH SAFE", kind: 'objective' },
        ];
        cb.onSetGpsTo(safeSpot.x, safeSpot.y, "BLACKTHORN · DREZ'S STASH SAFE", 'Take out the lookout & pry safe');
        this.pushComms('RAY', "Slip past the Blackthorn bollards, drop Drez's lookout, and crack his courtyard safe.", 'BURNER', 4.8, cb);
        break;
      }

      case 5: {
        // MISSION 6: Undercover Sting (3-star + roadblocks, survive 35s -> break LOS under Viaduct Arches -> Spray Lock-Up)
        cb.onSetWantedStars(3, true);
        this.surviveTimer = 35;
        this.timerSeconds = 35;
        this.objectiveText = 'SURVIVE DS MERCER TRIDENT STING (3★)';
        this.activeMarkers = [];
        this.pushComms('MERCER', "All Trident units — suspect Devon fleeing Southgate Sidings! Box him in, deploy roadblocks!", 'RADIO', 5.0, cb);
        break;
      }

      case 6: {
        // MISSION 7: Lifted (Spawn Met carrier van squarely on UK left-hand road near Safe House heading to Police Station)
        const ps = map.policeStation;
        const sh = map.safeHouse;
        const roadSpawn = spawnTargetVehicleOnRoad(
          map,
          sh.doorX + 900,
          sh.doorY + 560,
          ps.releaseX,
          ps.releaseY,
          24
        );
        const initSpeed = 140;
        this.targetVehicle = {
          id: 'm7_carrier_van',
          kind: 'met_carrier',
          label: 'MET CARRIER VAN (KIERAN)',
          x: roadSpawn.x,
          y: roadSpawn.y,
          vx: Math.cos(roadSpawn.angle) * initSpeed,
          vy: Math.sin(roadSpawn.angle) * initSpeed,
          angle: roadSpawn.angle,
          speed: initSpeed,
          maxSpeed: 185,
          hp: 140,
          maxHp: 140,
          length: 84,
          width: 40,
          collisionRadius: 24,
          bodyColor: '#f8fafc',
          roofColor: '#1d4ed8',
          accentColor: '#facc15',
          destX: ps.releaseX,
          destY: ps.releaseY,
          stopped: false,
          stolenByPlayer: false,
          hitFlashTimer: 0,
          routeNodeIds: roadSpawn.routeNodeIds,
          routeCursor: roadSpawn.routeCursor,
          fromNodeId: roadSpawn.fromNodeId,
          toNodeId: roadSpawn.toNodeId,
          nextNodeId: roadSpawn.nextNodeId,
          steerAngle: 0,
          braking: false,
          knockVx: 0,
          knockVy: 0,
          angularVel: 0,
          ramStunTimer: 0,
          stuckTimer: 0,
          reverseTimer: 0,
          reverseSteerDir: 1,
          repathCooldown: 0,
        };
        cb.onSetWantedStars(2, false);
        this.objectiveText = 'INTERCEPT & RAM THE MET CARRIER VAN!';
        cb.onSetGpsTo(roadSpawn.x, roadSpawn.y, 'MET CARRIER VAN', 'Ram it off the road!');
        this.pushComms('RAY', "Carrier van just pulled out near Crow Heath Estate heading for the station — RAM IT OFF THE ROAD!", 'BURNER', 5.0, cb);
        break;
      }

      case 7: {
        // MISSION 8: Loose Ends (Spawn Taz's white hatchback squarely on UK road near Viaduct Arches heading to Police Station)
        const ps = map.policeStation;
        const roadSpawn = spawnTargetVehicleOnRoad(
          map,
          map.bladeShop.doorX + 760,
          map.bladeShop.doorY + 780,
          ps.releaseX,
          ps.releaseY,
          19
        );
        const initSpeed = 165;
        this.targetVehicle = {
          id: 'm8_taz_hatch',
          kind: 'taz_hatch',
          label: "TAZ'S WHITE HATCHBACK",
          x: roadSpawn.x,
          y: roadSpawn.y,
          vx: Math.cos(roadSpawn.angle) * initSpeed,
          vy: Math.sin(roadSpawn.angle) * initSpeed,
          angle: roadSpawn.angle,
          speed: initSpeed,
          maxSpeed: 225,
          hp: 120,
          maxHp: 120,
          length: 62,
          width: 33,
          collisionRadius: 19,
          bodyColor: '#f1f5f9',
          roofColor: '#e2e8f0',
          accentColor: '#0ea5e9',
          destX: ps.releaseX,
          destY: ps.releaseY,
          stopped: false,
          stolenByPlayer: false,
          hitFlashTimer: 0,
          routeNodeIds: roadSpawn.routeNodeIds,
          routeCursor: roadSpawn.routeCursor,
          fromNodeId: roadSpawn.fromNodeId,
          toNodeId: roadSpawn.toNodeId,
          nextNodeId: roadSpawn.nextNodeId,
          steerAngle: 0,
          braking: false,
          knockVx: 0,
          knockVy: 0,
          angularVel: 0,
          ramStunTimer: 0,
          stuckTimer: 0,
          reverseTimer: 0,
          reverseSteerDir: 1,
          repathCooldown: 0,
        };
        this.objectiveText = "INTERCEPT & RAM TAZ'S WHITE HATCHBACK";
        cb.onSetGpsTo(roadSpawn.x, roadSpawn.y, "TAZ'S WHITE HATCHBACK", 'Ram & disable before station!');
        this.pushComms('KIERAN', "Taz just flew past the arches in a white hatch heading for Mercer's station — wreck him!", 'BURNER', 4.8, cb);
        break;
      }

      case 8: {
        // MISSION 9: Hijack the Plug (Spawn Drez's armoured cash van squarely on Ironworks road patrolling South London)
        cb.onEquipFreeMacheteIfUnarmed('rusty');
        const iron = getIronworksChopShopPoint(map);
        const firstDest = MISSION_9_PATROL_WAYPOINTS[0];
        const roadSpawn = spawnTargetVehicleOnRoad(
          map,
          iron.x + 680,
          iron.y - 460,
          firstDest.x,
          firstDest.y,
          25
        );
        const initSpeed = 148;
        this.targetVehicle = {
          id: 'm9_drez_van',
          kind: 'drez_armoured_van',
          label: "DREZ'S ARMOURED CASH VAN",
          x: roadSpawn.x,
          y: roadSpawn.y,
          vx: Math.cos(roadSpawn.angle) * initSpeed,
          vy: Math.sin(roadSpawn.angle) * initSpeed,
          angle: roadSpawn.angle,
          speed: initSpeed,
          maxSpeed: 198,
          hp: 190,
          maxHp: 190,
          length: 88,
          width: 42,
          collisionRadius: 25,
          bodyColor: '#111317',
          roofColor: '#1f2937',
          accentColor: '#dc2626',
          destX: firstDest.x,
          destY: firstDest.y,
          stopped: false,
          stolenByPlayer: false,
          hitFlashTimer: 0,
          routeNodeIds: roadSpawn.routeNodeIds,
          routeCursor: roadSpawn.routeCursor,
          fromNodeId: roadSpawn.fromNodeId,
          toNodeId: roadSpawn.toNodeId,
          nextNodeId: roadSpawn.nextNodeId,
          steerAngle: 0,
          braking: false,
          knockVx: 0,
          knockVy: 0,
          angularVel: 0,
          ramStunTimer: 0,
          stuckTimer: 0,
          reverseTimer: 0,
          reverseSteerDir: 1,
          repathCooldown: 0,
          patrolWaypointIdx: 0,
        };
        this.objectiveText = "T-BONE & STOP DREZ'S ARMOURED CASH VAN";
        cb.onSetGpsTo(roadSpawn.x, roadSpawn.y, "DREZ'S ARMOURED VAN", 'Ironworks Road');
        this.pushComms('RAY', "There's Drez's black armoured van pulling out! Slam into it until it stalls, then crack the rear doors!", 'RADIO', 5.0, cb);
        break;
      }

      case 9: {
        // MISSION 10: Blackthorn Burial (Multi-Stage Finale: 6 minions -> Drez flees & begs -> KICK DOOR OPEN -> 2-phase indoor duel -> Drive home to Mum & Doctors!)
        // Clear and keep all Met Police locked out for the entire finale!
        cb.onClearHeatAndPolice();
        cb.onEquipFreeMacheteIfUnarmed('tactical');
        const muga = getBlackthornMugaCenter(map);
        this.drezDoorBegged = false;
        this.drezDoorPromptActive = false;
        this.objectiveText = 'STORM BLACKTHORN CENTRAL MUGA CAGE';
        this.activeMarkers = [
          { x: muga.x, y: muga.y, radius: 135, label: 'BLACKTHORN MUGA CAGE', kind: 'objective' },
        ];
        cb.onSetGpsTo(muga.x, muga.y, 'BLACKTHORN MUGA CAGE', 'Final Showdown vs Drez');
        this.pushComms('KIERAN', "Blackthorn MUGA is pinned. Feds are backed off — drop his crew, finish Drez, and take Mum's £30,000 home.", 'BURNER', 4.8, cb);
        break;
      }
    }
  }

  private spawnCornerCollectors(cornerIndex: number, map: MapData, cb: StoryEngineCallbacks): void {
    const corner = this.subTargets[cornerIndex];
    if (!corner || corner.spawned) return;
    corner.spawned = true;
    const p1 = findClearPoint(corner.x - 36, corner.y - 18, 20, map);
    const p2 = findClearPoint(corner.x + 36, corner.y + 18, 20, map);
    cb.onSpawnMissionEnemy({
      tag: `m2_c${cornerIndex}`,
      x: p1.x,
      y: p1.y,
      kind: 'rival',
      weapon: 'serrated',
      hp: 85,
      outfitColor: '#111317',
      accentColor: '#dc2626',
      shoutText: 'Drez owns this corner now bruv!',
    });
    cb.onSpawnMissionEnemy({
      tag: `m2_c${cornerIndex}`,
      x: p2.x,
      y: p2.y,
      kind: 'rival',
      weapon: 'rusty',
      hp: 80,
      outfitColor: '#1f2937',
      accentColor: '#ef4444',
      shoutText: "You ain't taking nothing from B-Block!",
    });
  }

  /**
   * Called every simulation tick while `phase === 'playing'`.
   */
  public update(
    dt: number,
    map: MapData,
    playerPos: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      angle: number;
      speed: number;
      radius: number;
      mode: 'driving' | 'onfoot';
      underArch: boolean;
      equippedMachete: MacheteId | null;
    },
    wantedStars: number,
    inSprayBay: boolean,
    atSafeHouse: boolean,
    cb: StoryEngineCallbacks,
    nearbyVehicles?: ReadonlyArray<MissionTrafficObstacle>
  ): void {
    if (this.startCooldown > 0) {
      this.startCooldown = Math.max(0, this.startCooldown - dt);
    }

    if (this.commsBanner) {
      this.commsBanner.remaining -= dt;
      if (this.commsBanner.remaining <= 0) {
        this.commsBanner = null;
      }
    }

    if (this.activeCutscene || this.missionFailed || this.storyVictory) {
      return;
    }

    // 1. Free-roam start-ring detection for next unlocked mission
    if (this.activeMissionIndex === null) {
      const nextPt = this.getNextStartPoint(map);
      if (nextPt && this.startCooldown <= 0) {
        const dist = Math.hypot(playerPos.x - nextPt.x, playerPos.y - nextPt.y);
        if (dist <= 78) {
          this.triggerMissionBriefing(nextPt.missionIndex, map, cb);
        }
      }
      return;
    }

    // 2. Countdown timer check (Missions 3 & 4)
    if (this.timerSeconds !== null && this.activeMissionIndex !== 5) {
      this.timerSeconds = Math.max(0, this.timerSeconds - dt);
      if (this.timerSeconds <= 0) {
        this.failActiveMission('TIME RAN OUT BEFORE COMPLETING THE OBJECTIVE', cb);
        return;
      }
    }

    // 3. Update active moving mission vehicle (Missions 7, 8, 9)
    if (this.targetVehicle && !this.targetVehicle.stopped && !this.targetVehicle.stolenByPlayer) {
      this.stepTargetVehicle(dt, map, playerPos, cb, nearbyVehicles);
    }

    // 4. Per-mission stage state machine
    switch (this.activeMissionIndex) {
      case 0:
        this.updateMission1(dt, map, playerPos, wantedStars, cb);
        break;
      case 1:
        this.updateMission2(map, playerPos, cb);
        break;
      case 2:
        this.updateMission3(map, playerPos, cb);
        break;
      case 3:
        this.updateMission4(map, playerPos, cb);
        break;
      case 4:
        this.updateMission5(dt, map, playerPos, cb);
        break;
      case 5:
        this.updateMission6(dt, map, playerPos, wantedStars, inSprayBay, cb);
        break;
      case 6:
        this.updateMission7(map, playerPos, cb);
        break;
      case 7:
        this.updateMission8(map, playerPos, cb);
        break;
      case 8:
        this.updateMission9(dt, map, playerPos, inSprayBay, atSafeHouse, cb);
        break;
      case 9:
        this.updateMission10(map, playerPos, atSafeHouse, cb);
        break;
    }
  }

  private cachedViaductPiers: Array<{ x: number; y: number; w: number; h: number }> | null = null;

  private getViaductPiers(map: MapData): Array<{ x: number; y: number; w: number; h: number }> {
    if (!this.cachedViaductPiers) {
      this.cachedViaductPiers = getViaductPierRects(map.viaduct, map.worldSize);
    }
    return this.cachedViaductPiers;
  }

  private recomputeTargetVehicleRoute(tv: MissionTargetVehicle, map: MapData): void {
    const startNode = findNearestSafeRoadNode(map, tv.x, tv.y);
    const goalNode = findNearestSafeRoadNode(map, tv.destX, tv.destY);
    if (!startNode || !goalNode) return;
    let route = findRoadGraphPath(map, startNode.id, goalNode.id);
    if (route.length < 2) {
      const safeNeighbor = startNode.neighbors.find((nid) =>
        isSafeInteriorTrafficNode(map.trafficNodes[nid], map.worldSize)
      );
      if (safeNeighbor !== undefined) {
        route = [startNode.id, safeNeighbor];
      }
    }
    tv.routeNodeIds = route;
    tv.routeCursor = route.length > 1 ? 1 : 0;
    tv.fromNodeId = route[0] ?? startNode.id;
    tv.toNodeId = route[1] ?? route[0] ?? startNode.id;
    tv.nextNodeId = route.length > 2 ? route[2] : undefined;
  }

  private stepTargetVehicle(
    dt: number,
    map: MapData,
    playerPos: { x: number; y: number; vx: number; vy: number; speed: number; radius: number; mode: 'driving' | 'onfoot' },
    cb: StoryEngineCallbacks,
    nearbyVehicles?: ReadonlyArray<MissionTrafficObstacle>
  ): void {
    const tv = this.targetVehicle;
    if (!tv) return;
    if (tv.hitFlashTimer > 0) tv.hitFlashTimer = Math.max(0, tv.hitFlashTimer - dt);
    if ((tv.ramStunTimer ?? 0) > 0) tv.ramStunTimer = Math.max(0, (tv.ramStunTimer ?? 0) - dt);
    if ((tv.repathCooldown ?? 0) > 0) tv.repathCooldown = Math.max(0, (tv.repathCooldown ?? 0) - dt);

    const nodes = map.trafficNodes;
    const piers = this.getViaductPiers(map);

    // Ensure vehicle has an active street-by-street road-graph route
    if (
      !tv.routeNodeIds ||
      tv.routeNodeIds.length < 2 ||
      tv.fromNodeId === undefined ||
      tv.toNodeId === undefined ||
      !nodes[tv.fromNodeId] ||
      !nodes[tv.toNodeId]
    ) {
      this.recomputeTargetVehicleRoute(tv, map);
    }

    const mappedTrafficKind: TrafficVehicleKind =
      tv.kind === 'taz_hatch'
        ? 'hatchback'
        : tv.kind === 'getaway_coupe'
        ? 'saloon'
        : 'delivery_van';

    const route = tv.routeNodeIds ?? [];
    let cursor = tv.routeCursor ?? 1;
    let fromNode = tv.fromNodeId !== undefined ? nodes[tv.fromNodeId] : undefined;
    let toNode = tv.toNodeId !== undefined ? nodes[tv.toNodeId] : undefined;
    let nextNode =
      tv.nextNodeId !== undefined && nodes[tv.nextNodeId] ? nodes[tv.nextNodeId] : null;

    // Detect if heavy player ramming shoved the target vehicle far off its planned road segment -> cleanly re-route onto nearest street
    if (fromNode && toNode && (tv.repathCooldown ?? 0) <= 0 && cursor < route.length) {
      const segDx = toNode.x - fromNode.x;
      const segDy = toNode.y - fromNode.y;
      const segLen = Math.hypot(segDx, segDy) || 1;
      const fx = segDx / segLen;
      const fy = segDy / segLen;
      const relX = tv.x - fromNode.x;
      const relY = tv.y - fromNode.y;
      const along = relX * fx + relY * fy;
      const perp = Math.abs(-relX * fy + relY * fx);
      if (perp > 280 || along < -260 || along > segLen + 280) {
        this.recomputeTargetVehicleRoute(tv, map);
        tv.repathCooldown = 1.6;
        cursor = tv.routeCursor ?? 1;
        fromNode = tv.fromNodeId !== undefined ? nodes[tv.fromNodeId] : undefined;
        toNode = tv.toNodeId !== undefined ? nodes[tv.toNodeId] : undefined;
        nextNode =
          tv.nextNodeId !== undefined && nodes[tv.nextNodeId] ? nodes[tv.nextNodeId] : null;
      }
    }

    const distDest = Math.hypot(tv.destX - tv.x, tv.destY - tv.y);
    const distPlayer = Math.hypot(playerPos.x - tv.x, playerPos.y - tv.y);

    // 1. Compute smooth UK left-hand lane lookahead along the road network (matching normal traffic!)
    let targetX = tv.destX;
    let targetY = tv.destY;
    let upcomingTurnRad = 0;
    let distToNode = distDest;
    let nearRoundaboutDist: number | null = null;
    let readyToExitRoundaboutHub = false;

    const onFinalForecourtApproach =
      tv.kind !== 'drez_armoured_van' && cursor >= route.length && distDest < 680;

    if (!onFinalForecourtApproach && fromNode && toNode) {
      const spline = computeRoadSplineLookahead({
        x: tv.x,
        y: tv.y,
        speed: Math.max(0, tv.speed),
        fromNode,
        toNode,
        nextNode,
        kind: mappedTrafficKind,
        map,
      });
      targetX = spline.targetX;
      targetY = spline.targetY;
      upcomingTurnRad = spline.upcomingTurnRad;
      distToNode = spline.distToNode;
      nearRoundaboutDist = spline.nearRoundaboutDist;
      readyToExitRoundaboutHub = spline.readyToExitRoundaboutHub;

      const turnRadius = getJunctionTurnRadius(mappedTrafficKind);
      if (distToNode < turnRadius || readyToExitRoundaboutHub) {
        const arrivedNodeId = toNode.id;
        if (cursor + 1 < route.length) {
          cursor += 1;
          tv.routeCursor = cursor;
          tv.fromNodeId = arrivedNodeId;
          tv.toNodeId = route[cursor];
          tv.nextNodeId = cursor + 1 < route.length ? route[cursor + 1] : undefined;
        } else if (tv.kind === 'drez_armoured_van') {
          // Seamlessly chain to the next South London arterial patrol checkpoint without ever stopping or U-turning
          const nextIdx = ((tv.patrolWaypointIdx ?? 0) + 1) % MISSION_9_PATROL_WAYPOINTS.length;
          tv.patrolWaypointIdx = nextIdx;
          const nextWp = MISSION_9_PATROL_WAYPOINTS[nextIdx];
          tv.destX = nextWp.x;
          tv.destY = nextWp.y;
          const nextGoal = findNearestSafeRoadNode(map, nextWp.x, nextWp.y);
          const nextLeg = nextGoal ? findRoadGraphPath(map, arrivedNodeId, nextGoal.id) : [];
          if (nextLeg.length >= 2) {
            tv.routeNodeIds = nextLeg;
            tv.routeCursor = 1;
            tv.fromNodeId = nextLeg[0];
            tv.toNodeId = nextLeg[1];
            tv.nextNodeId = nextLeg.length > 2 ? nextLeg[2] : undefined;
          }
        } else {
          // Reached final road node right beside Police Station -> pull into station release point
          tv.routeCursor = route.length;
        }
      }
    }

    // 2. Forward wall look-ahead sensor + traffic-ahead awareness
    const wallSense = senseForwardWalls(
      tv.x,
      tv.y,
      tv.angle,
      tv.length,
      tv.width,
      Math.max(0, tv.speed),
      map,
      piers
    );

    let trafficBrakeFactor = 1.0;
    let trafficPassSteer = 0;
    if (nearbyVehicles && nearbyVehicles.length > 0 && (tv.reverseTimer ?? 0) <= 0) {
      const cosH = Math.cos(tv.angle);
      const sinH = Math.sin(tv.angle);
      const lookAhead = 148 + Math.max(0, tv.speed) * 0.25;
      for (let i = 0; i < nearbyVehicles.length; i++) {
        const other = nearbyVehicles[i];
        const rx = other.x - tv.x;
        const ry = other.y - tv.y;
        const forward = rx * cosH + ry * sinH;
        if (forward < 14 || forward > lookAhead) continue;
        const lateral = -rx * sinH + ry * cosH;
        const clearLat = tv.width * 0.55 + other.radius + 8;
        if (Math.abs(lateral) < clearLat) {
          const proximity = 1 - forward / lookAhead;
          trafficBrakeFactor = Math.min(trafficBrakeFactor, Math.max(0.28, 1 - proximity * 0.85));
          // Gently steer around slower/stopped vehicles in the lane
          if (forward < 115 && !wallSense.centerBlocked) {
            trafficPassSteer = lateral >= 0 ? -0.34 : 0.34;
          }
        }
      }
    }

    // 3. Realistic target speed: natural rubber-band + corner/roundabout braking + ram stun
    const rubberBand =
      distPlayer > 1150 ? 0.6 : distPlayer > 680 ? 0.8 : distPlayer < 260 ? 1.0 : 0.9;
    let targetSpeed = tv.maxSpeed * rubberBand;

    // Slow down smoothly for sharp 90° turns & roundabouts (just like normal UK road cars!)
    if (upcomingTurnRad > 0.32 && distToNode < 235) {
      const cornerFactor = Math.max(0.46, 1 - upcomingTurnRad * 0.34);
      const cornerCap = Math.max(
        CORNER_BRAKE_MIN_SPEED_PX + 12,
        Math.min(CORNER_BRAKE_MAX_SPEED_PX + (tv.kind === 'taz_hatch' ? 32 : 18), tv.maxSpeed * cornerFactor)
      );
      targetSpeed = Math.min(targetSpeed, cornerCap);
    }
    if (nearRoundaboutDist !== null && nearRoundaboutDist < 175) {
      targetSpeed = Math.min(targetSpeed, tv.kind === 'taz_hatch' ? 115 : 96);
    }
    targetSpeed *= wallSense.brakeFactor * trafficBrakeFactor;
    if ((tv.ramStunTimer ?? 0) > 0) {
      targetSpeed *= 0.55;
    }

    // 4. Reverse-and-turn unstuck recovery if pinned against a wall or pileup
    let desiredAngle = Math.atan2(targetY - tv.y, targetX - tv.x);
    if (wallSense.steerAdjust !== 0) {
      desiredAngle = tv.angle + wallSense.steerAdjust * 0.82;
    } else if (trafficPassSteer !== 0) {
      desiredAngle += trafficPassSteer;
    }

    let isReversing = false;
    if ((tv.reverseTimer ?? 0) > 0) {
      tv.reverseTimer = Math.max(0, (tv.reverseTimer ?? 0) - dt);
      isReversing = true;
      targetSpeed = -54;
    } else {
      const currMoveSpd = Math.hypot(tv.vx, tv.vy);
      if (currMoveSpd < 16 && targetSpeed > 28 && (tv.ramStunTimer ?? 0) <= 0) {
        tv.stuckTimer = (tv.stuckTimer ?? 0) + dt;
        if (tv.stuckTimer >= 1.25) {
          tv.stuckTimer = 0;
          tv.reverseTimer = 1.05;
          tv.reverseSteerDir = wallSense.leftBlocked && !wallSense.rightBlocked ? -1 : 1;
          isReversing = true;
          targetSpeed = -54;
        }
      } else {
        tv.stuckTimer = Math.max(0, (tv.stuckTimer ?? 0) - dt * 1.5);
      }
    }

    // 5. Smooth acceleration, braking & realistic speed-dependent Ackermann steering
    const accelRate = tv.kind === 'taz_hatch' ? 235 : 178;
    const brakeRate = 340;
    if (targetSpeed > tv.speed) {
      tv.speed = Math.min(targetSpeed, tv.speed + accelRate * dt);
    } else {
      tv.speed = Math.max(targetSpeed, tv.speed - brakeRate * dt);
    }
    tv.braking =
      (!isReversing && targetSpeed < tv.speed - 16) ||
      wallSense.brakeFactor < 0.72 ||
      trafficBrakeFactor < 0.7 ||
      (tv.ramStunTimer ?? 0) > 0;

    let angleDiff = desiredAngle - tv.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    const maxTurnRate = tv.kind === 'taz_hatch' ? 2.65 : 2.18;
    const turnAuthority = Math.min(1, 0.28 + Math.abs(tv.speed) / 92);
    if (isReversing) {
      const revDir = tv.reverseSteerDir ?? 1;
      tv.angle += revDir * 1.35 * dt;
      tv.steerAngle = -revDir * 0.36;
    } else {
      const maxStep = maxTurnRate * turnAuthority * dt;
      const steerDelta = Math.max(-maxStep, Math.min(maxStep, angleDiff * 4.2 * dt));
      tv.angle += steerDelta;
      const targetWheelAngle = Math.max(-0.42, Math.min(0.42, angleDiff * 0.65));
      tv.steerAngle = (tv.steerAngle ?? 0) + (targetWheelAngle - (tv.steerAngle ?? 0)) * Math.min(1, dt * 10);
    }

    // 6. Integrate forward tyre velocity + decaying ram/shunt momentum + solid multi-circle wall resolution
    const gripDecay = Math.exp(-5.4 * dt);
    tv.knockVx = (tv.knockVx ?? 0) * gripDecay;
    tv.knockVy = (tv.knockVy ?? 0) * gripDecay;
    if (Math.hypot(tv.knockVx, tv.knockVy) < 4) {
      tv.knockVx = 0;
      tv.knockVy = 0;
    }
    tv.angularVel = (tv.angularVel ?? 0) * Math.exp(-6.5 * dt);
    if (Math.abs(tv.angularVel) < 0.02) tv.angularVel = 0;
    tv.angle += tv.angularVel * dt;

    tv.vx = Math.cos(tv.angle) * tv.speed + tv.knockVx;
    tv.vy = Math.sin(tv.angle) * tv.speed + tv.knockVy;
    tv.x = Math.max(400, Math.min(map.worldSize - 400, tv.x + tv.vx * dt));
    tv.y = Math.max(400, Math.min(map.worldSize - 400, tv.y + tv.vy * dt));

    const wallRes = resolveVehicleWallCollision(tv, map, piers);
    if (wallRes.hitWall || wallRes.hitBollard) {
      tv.knockVx *= 0.35;
      tv.knockVy *= 0.35;
      // Preserve signed speed along heading after wall projection
      const forwardSpd = tv.vx * Math.cos(tv.angle) + tv.vy * Math.sin(tv.angle);
      tv.speed = Math.max(-65, Math.min(tv.maxSpeed, forwardSpd));
    }

    // Keep Sat-Nav GPS locked onto the moving target vehicle every 1.2s
    this.gpsRefreshAccum += dt;
    if (this.gpsRefreshAccum >= 1.2) {
      this.gpsRefreshAccum = 0;
      cb.onSetGpsTo(tv.x, tv.y, tv.label, 'Ram to disable!');
    }

    // Punchy ramming / collision damage + realistic physical shunt impulse from Devon's car
    const overlapDist = playerPos.radius + tv.collisionRadius + 10;
    const hitDist = Math.hypot(playerPos.x - tv.x, playerPos.y - tv.y);
    if (hitDist <= overlapDist && playerPos.mode === 'driving') {
      const relVx = playerPos.vx - tv.vx;
      const relVy = playerPos.vy - tv.vy;
      const relSpeed = Math.hypot(relVx, relVy);
      if (relSpeed > 38 && tv.hitFlashTimer <= 0) {
        const ramDamage = Math.min(95, Math.max(45, relSpeed * 0.34));
        tv.hp = Math.max(0, tv.hp - ramDamage);
        tv.hitFlashTimer = 0.28;
        tv.ramStunTimer = 0.4;
        // Apply weight-scaled lateral/forward shunt impulse so ramming feels punchy & real
        const massScale = tv.kind === 'taz_hatch' ? 0.62 : tv.kind === 'met_carrier' ? 0.42 : 0.34;
        tv.knockVx = Math.max(-240, Math.min(240, (tv.knockVx ?? 0) + relVx * massScale));
        tv.knockVy = Math.max(-240, Math.min(240, (tv.knockVy ?? 0) + relVy * massScale));
        // Slight realistic yaw kick on off-axis hits
        const cross = Math.cos(tv.angle) * relVy - Math.sin(tv.angle) * relVx;
        tv.angularVel = Math.max(-2.2, Math.min(2.2, (tv.angularVel ?? 0) + (cross / 280) * massScale));
        tv.speed *= 0.72;
        cb.onPlayImpact(0.78);
        cb.onSpawnParticles(tv.x, tv.y, 14, '#facc15', 55, 220, 2.5, 5.5, 0.2, 0.5);
        if (tv.hp <= 0) {
          tv.stopped = true;
          tv.speed = 0;
          tv.vx = 0;
          tv.vy = 0;
          tv.knockVx = 0;
          tv.knockVy = 0;
          tv.angularVel = 0;
          cb.onSpawnParticles(tv.x, tv.y, 26, '#f97316', 50, 240, 4, 9, 0.3, 0.8);
        }
      }
    }

    // Escape failure check if Met carrier van or Taz reaches Crow Heath Police Station!
    if ((tv.kind === 'met_carrier' || tv.kind === 'taz_hatch') && distDest < 130 && !tv.stopped) {
      this.failActiveMission(
        tv.kind === 'met_carrier'
          ? 'THE MET CARRIER VAN REACHED CROW HEATH POLICE STATION WITH KIERAN!'
          : 'TAZ REACHED THE POLICE STATION AND SNITCHED TO DS MERCER!',
        cb
      );
    }
  }

  /** Allows player firearms / melee strikes to damage target mission vehicles (Taz, Carrier Van, Drez Van) */
  public handlePlayerAttackOnTargetVehicle(
    attackX: number,
    attackY: number,
    radius: number,
    damage: number,
    cb: StoryEngineCallbacks
  ): boolean {
    const tv = this.targetVehicle;
    if (!tv || tv.stopped || tv.stolenByPlayer) return false;
    if (Math.hypot(tv.x - attackX, tv.y - attackY) <= radius + tv.collisionRadius + 8) {
      tv.hp = Math.max(0, tv.hp - damage);
      tv.hitFlashTimer = 0.16;
      cb.onPlayImpact(0.5);
      cb.onSpawnParticles(tv.x, tv.y, 10, '#f59e0b', 40, 175, 2, 4.5, 0.15, 0.4);
      if (tv.hp <= 0) {
        tv.stopped = true;
        tv.speed = 0;
        tv.vx = 0;
        tv.vy = 0;
      }
      return true;
    }
    return false;
  }

  /** Lets Devon hijack the parked B-Block getaway coupe during Mission 4 via [E] */
  public tryEnterMissionVehicle(devonX: number, devonY: number, cb: StoryEngineCallbacks): boolean {
    const tv = this.targetVehicle;
    if (!tv || tv.kind !== 'getaway_coupe' || tv.stolenByPlayer) return false;
    if (Math.hypot(devonX - tv.x, devonY - tv.y) <= 118) {
      tv.stolenByPlayer = true;
      cb.onPutDevonInCar(tv.x, tv.y, tv.angle, tv.bodyColor, tv.accentColor);
      return true;
    }
    return false;
  }

  private updateMission1(
    _dt: number,
    map: MapData,
    playerPos: { x: number; y: number },
    wantedStars: number,
    cb: StoryEngineCallbacks
  ): void {
    if (this.stage === 0) {
      const alive = cb.onCountAliveMissionEnemies('m1_runner');
      this.objectiveText = `DEFEAT B-BLOCK RUNNERS (${2 - alive}/2)`;
      const nearest = cb.onFindNearestAliveMissionEnemy?.('m1_runner');
      if (nearest) {
        this.activeMarkers = [{ x: nearest.x, y: nearest.y, radius: 68, label: 'B-BLOCK TARGET', kind: 'objective' }];
      }
      if (alive === 0) {
        this.stage = 1;
        cb.onSetWantedStars(1, false);
        const sg = findNearestSprayGarage(playerPos.x, playerPos.y, map);
        this.objectiveText = 'LOSE THE 1-STAR MET PATROL (SPRAY BAY OR HIDE)';
        this.activeMarkers = sg
          ? [{ x: sg.entryX, y: sg.entryY, radius: 105, label: 'SPRAY LOCK-UP (CLEAR HEAT)', kind: 'dropoff' }]
          : [];
        if (sg) {
          cb.onSetGpsTo(sg.entryX, sg.entryY, sg.name.toUpperCase(), 'Clear 1★ Met patrol');
        }
        this.pushComms('KIERAN', "Blue lights rolling up the High Road! Shake that 1-star patrol then bring the pack to Southgate Crop House!", 'BURNER', 5.0, cb);
      }
    } else if (this.stage === 1) {
      if (wantedStars === 0) {
        this.stage = 2;
        const ghX = map.growHouse.doorX;
        const ghY = map.growHouse.doorY;
        this.objectiveText = 'DELIVER STARTER PACK TO KIERAN AT SOUTHGATE CROP HOUSE';
        this.activeMarkers = [{ x: ghX, y: ghY, radius: 105, label: 'DELIVER TO KIERAN', kind: 'dropoff' }];
        cb.onSetGpsTo(ghX, ghY, 'SOUTHGATE CROP HOUSE', 'Deliver starter pack to Kieran');
        this.pushComms('KIERAN', "Heat's off! Pull up to Southgate Crop House with the pack, bro!", 'BURNER', 4.4, cb);
      }
    } else if (this.stage === 2) {
      const ghX = map.growHouse.doorX;
      const ghY = map.growHouse.doorY;
      if (Math.hypot(playerPos.x - ghX, playerPos.y - ghY) <= 125) {
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission2(map: MapData, playerPos: { x: number; y: number }, cb: StoryEngineCallbacks): void {
    const activeIdx = this.subTargets.findIndex((t) => !t.done);
    if (activeIdx < 0) {
      this.completeActiveMission(map, cb);
      return;
    }
    const target = this.subTargets[activeIdx];
    const distToCorner = Math.hypot(playerPos.x - target.x, playerPos.y - target.y);

    // Spawn each corner's 2 collectors only once Devon arrives nearby (prevents wandering off miles away!)
    if (!target.spawned) {
      this.objectiveText = `DRIVE TO CORNER ${activeIdx + 1}/3 · ${target.label}`;
      this.activeMarkers = [
        { x: target.x, y: target.y, radius: 85, label: target.label, kind: 'objective' },
      ];
      if (distToCorner <= 850) {
        this.spawnCornerCollectors(activeIdx, map, cb);
        cb.onToast(`CORNER ${activeIdx + 1}/3 · ELIMINATE THE 2 GOLD-MARKED COLLECTORS!`, 'cash', 2.6);
      }
      return;
    }

    const tagPrefix = `m2_c${activeIdx}`;
    const alive = cb.onCountAliveMissionEnemies(tagPrefix);
    this.objectiveText = `CORNER ${activeIdx + 1}/3 · DEFEAT COLLECTORS (${2 - alive}/2)`;

    // Live-pin the glowing gold marker directly onto the nearest surviving collector!
    const nearestCollector = cb.onFindNearestAliveMissionEnemy?.(tagPrefix);
    if (nearestCollector) {
      this.activeMarkers = [
        {
          x: nearestCollector.x,
          y: nearestCollector.y,
          radius: 62,
          label: `TARGET (${alive} LEFT)`,
          kind: 'objective',
        },
      ];
    }

    if (alive === 0) {
      target.done = true;
      const doneCount = this.subTargets.filter((t) => t.done).length;
      cb.onPlayCash();
      cb.onToast(`CORNER ${doneCount}/3 CLEARED · STOLEN CASH RECOVERED!`, 'cash', 2.8);
      const nextIdx = this.subTargets.findIndex((t) => !t.done);
      if (nextIdx < 0) {
        this.completeActiveMission(map, cb);
        return;
      }
      const nextCorner = this.subTargets[nextIdx];
      this.activeMarkers = [
        { x: nextCorner.x, y: nextCorner.y, radius: 85, label: nextCorner.label, kind: 'objective' },
      ];
      cb.onSetGpsTo(nextCorner.x, nextCorner.y, nextCorner.label, `Corner ${nextIdx + 1}/3`);
      this.objectiveText = `DRIVE TO CORNER ${nextIdx + 1}/3 · ${nextCorner.label}`;
      if (doneCount === 1) {
        this.pushComms('DREZ', "Hearing someone's touching my runners on High Street... you're dead, Devon!", 'BURNER', 4.5, cb);
      }
    }
  }

  private updateMission3(map: MapData, playerPos: { x: number; y: number }, cb: StoryEngineCallbacks): void {
    const activeIdx = this.subTargets.findIndex((t) => !t.done);
    if (activeIdx < 0) {
      this.completeActiveMission(map, cb);
      return;
    }
    const drop = this.subTargets[activeIdx];
    if (Math.hypot(playerPos.x - drop.x, playerPos.y - drop.y) <= 125) {
      drop.done = true;
      if (this.timerSeconds !== null) {
        this.timerSeconds += 10;
      }
      const doneCount = this.subTargets.filter((t) => t.done).length;
      cb.onPlayCash();
      cb.onToast(`DROP ${doneCount}/5 COMPLETE · +10s TIME BONUS!`, 'cash', 2.0);
      cb.onSpawnParticles(drop.x, drop.y, 18, '#facc15', 40, 170, 3, 6, 0.25, 0.6);
      const nextIdx = this.subTargets.findIndex((t) => !t.done);
      if (nextIdx < 0) {
        this.completeActiveMission(map, cb);
        return;
      }
      const nextDrop = this.subTargets[nextIdx];
      this.objectiveText = `HIT 5 ESTATE DROP POINTS (${doneCount}/5)`;
      this.activeMarkers = [
        { x: nextDrop.x, y: nextDrop.y, radius: 95, label: nextDrop.label, kind: 'dropoff' },
      ];
      cb.onSetGpsTo(nextDrop.x, nextDrop.y, nextDrop.label, `Drop ${doneCount + 1}/5`);
      if (doneCount === 2) {
        this.pushComms('KIERAN', "Two down, three left! Keep dodging those B-Block hatchbacks through the estates!", 'RADIO', 4.2, cb);
      }
    }
  }

  private updateMission4(map: MapData, playerPos: { x: number; y: number; mode: 'driving' | 'onfoot' }, cb: StoryEngineCallbacks): void {
    const ghX = map.growHouse.doorX;
    const ghY = map.growHouse.doorY;

    if (this.stage === 0) {
      if (Math.hypot(playerPos.x - ghX, playerPos.y - ghY) <= 210) {
        this.stage = 1;
        this.timerSeconds = null; // Made it in time!
        const offsets = [
          [-55, 25],
          [55, 25],
          [-35, 68],
          [42, 68],
        ];
        for (let i = 0; i < offsets.length; i++) {
          const pt = findClearPoint(ghX + offsets[i][0], ghY + offsets[i][1], 18, map);
          cb.onSpawnMissionEnemy({
            tag: 'm4_raider',
            x: pt.x,
            y: pt.y,
            kind: 'rival',
            weapon: i === 3 ? 'tactical' : i % 2 === 0 ? 'serrated' : 'tactical',
            hp: i === 3 ? 115 : 85,
            outfitColor: '#111317',
            accentColor: i === 3 ? '#f59e0b' : '#dc2626',
            shoutText:
              i === 3
                ? 'Stay back! B-Block blade enforcer on the Crop House!'
                : i === 0
                ? 'Kick the Crop House door off!'
                : 'B-Block taking this grow!',
          });
        }
        // Park their matte-black getaway coupe nearby
        const coupePt = findClearPoint(ghX + 125, ghY + 45, 24, map);
        this.targetVehicle = {
          id: 'm4_getaway_coupe',
          kind: 'getaway_coupe',
          label: 'B-BLOCK GETAWAY COUPE',
          x: coupePt.x,
          y: coupePt.y,
          vx: 0,
          vy: 0,
          angle: 0,
          speed: 0,
          maxSpeed: 0,
          hp: 160,
          maxHp: 160,
          length: 66,
          width: 35,
          collisionRadius: 20,
          bodyColor: '#111317',
          roofColor: '#1f2937',
          accentColor: '#dc2626',
          destX: coupePt.x,
          destY: coupePt.y,
          stopped: true,
          stolenByPlayer: false,
          hitFlashTimer: 0,
        };
        this.objectiveText = 'WIPE OUT B-BLOCK RAIDERS (0/4)';
        this.activeMarkers = [{ x: ghX, y: ghY + 40, radius: 90, label: 'DEFEND CROP HOUSE', kind: 'objective' }];
        this.pushComms('KIERAN', "There's four of them with machetes at the shutter! Drop 'em all!", 'BURNER', 4.4, cb);
      }
    } else if (this.stage === 1) {
      const alive = cb.onCountAliveMissionEnemies('m4_raider');
      this.objectiveText = `WIPE OUT B-BLOCK RAIDERS (${4 - alive}/4)`;
      const nearestRaider = cb.onFindNearestAliveMissionEnemy?.('m4_raider');
      if (nearestRaider) {
        this.activeMarkers = [{ x: nearestRaider.x, y: nearestRaider.y, radius: 64, label: `RAIDER (${alive} LEFT)`, kind: 'objective' }];
      }
      if (alive === 0) {
        this.stage = 2;
        const coupe = this.targetVehicle;
        this.objectiveText = 'GET IN THE B-BLOCK GETAWAY COUPE [E]';
        if (coupe) {
          this.activeMarkers = [{ x: coupe.x, y: coupe.y, radius: 80, label: 'STEAL GETAWAY COUPE [E]', kind: 'objective' }];
          cb.onSetGpsTo(coupe.x, coupe.y, 'B-BLOCK GETAWAY COUPE', 'Walk up or press [E] to steal');
        }
        this.pushComms('KIERAN', "Nice work! Grab their matte-black coupe outside and dump it at Ironworks Chop Shop!", 'BURNER', 4.6, cb);
      }
    } else if (this.stage === 2) {
      // Allow easy walk-up entry on foot (mobile-friendly!) in addition to [E]
      if (
        this.targetVehicle &&
        !this.targetVehicle.stolenByPlayer &&
        playerPos.mode === 'onfoot' &&
        Math.hypot(playerPos.x - this.targetVehicle.x, playerPos.y - this.targetVehicle.y) <= 62
      ) {
        this.tryEnterMissionVehicle(playerPos.x, playerPos.y, cb);
      }
      if (this.targetVehicle?.stolenByPlayer) {
        this.stage = 3;
        const chop = getIronworksChopShopPoint(map);
        this.objectiveText = 'DUMP THE GETAWAY COUPE AT IRONWORKS CHOP SHOP';
        this.activeMarkers = [{ x: chop.x, y: chop.y, radius: 120, label: 'IRONWORKS CHOP SHOP', kind: 'dropoff' }];
        cb.onSetGpsTo(chop.x, chop.y, 'IRONWORKS CHOP SHOP', 'Dump stolen B-Block coupe');
      }
    } else if (this.stage === 3) {
      const chop = getIronworksChopShopPoint(map);
      if (Math.hypot(playerPos.x - chop.x, playerPos.y - chop.y) <= 155) {
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission5(
    dt: number,
    map: MapData,
    playerPos: { x: number; y: number; mode: 'driving' | 'onfoot' },
    cb: StoryEngineCallbacks
  ): void {
    const safe = this.safePos;
    if (!safe) return;

    if (this.stage === 0) {
      if (!this.m5LookoutSpawned) {
        this.objectiveText = 'INFILTRATE BLACKTHORN TO DREZ STASH SAFE';
        if (Math.hypot(playerPos.x - safe.x, playerPos.y - safe.y) <= 900) {
          this.m5LookoutSpawned = true;
          const lookoutPos = findClearPoint(safe.x - 54, safe.y + 38, 22, map);
          cb.onSpawnMissionEnemy({
            tag: 'm5_lookout',
            x: lookoutPos.x,
            y: lookoutPos.y,
            kind: 'rival',
            weapon: 'tactical',
            hp: 118,
            outfitColor: '#111318',
            accentColor: '#f59e0b',
            shoutText: "Who's creeping through Blackthorn?! Draw your steel!",
          });
          cb.onToast('LOOKOUT SPOTTED BY THE SAFE — TAKE HIM OUT!', 'heat', 2.4);
        }
        return;
      }

      const alive = cb.onCountAliveMissionEnemies('m5_lookout');
      this.objectiveText = 'TAKE OUT THE BLACKTHORN LOOKOUT (0/1)';
      const nearestLookout = cb.onFindNearestAliveMissionEnemy?.('m5_lookout');
      if (nearestLookout) {
        this.activeMarkers = [{ x: nearestLookout.x, y: nearestLookout.y, radius: 64, label: 'BLACKTHORN LOOKOUT', kind: 'objective' }];
      }
      if (alive === 0) {
        this.stage = 1;
        this.pryProgress = 0;
        this.pryLabel = 'PRYING DREZ STASH SAFE';
        this.objectiveText = 'STAND BY THE STASH SAFE ON FOOT TO PRY OPEN (3s)';
        this.activeMarkers = [{ x: safe.x, y: safe.y, radius: 74, label: 'PRY SAFE (3s)', kind: 'pry_safe' }];
        cb.onSetGpsTo(safe.x, safe.y, "DREZ'S STASH SAFE", 'Stand by safe on foot (3s)');
        this.pushComms('RAY', "Lookout's down! Stand next to the metal safe on foot — your blade will pry it in 3 seconds!", 'BURNER', 4.6, cb);
      }
    } else if (this.stage === 1) {
      const nearSafe = playerPos.mode === 'onfoot' && Math.hypot(playerPos.x - safe.x, playerPos.y - safe.y) <= 88;
      if (nearSafe) {
        this.pryProgress = Math.min(1, (this.pryProgress ?? 0) + dt / 3.0);
        if (this.pryProgress >= 1) {
          this.pryProgress = null;
          this.pryLabel = null;
          this.stage = 2;
          cb.onPlayCash();
          cb.onSpawnParticles(safe.x, safe.y, 24, '#facc15', 45, 190, 3, 6.5, 0.25, 0.65);
          // Spawn B-Block Sur-Ron ambush!
          cb.onSpawnMissionSurron(safe.x - 240, safe.y + 120);
          const escapePt = { x: map.bladeShop.doorX, y: map.bladeShop.doorY + 90 };
          this.objectiveText = 'ESCAPE BLACKTHORN — B-BLOCK SUR-RONS INBOUND!';
          this.activeMarkers = [{ x: escapePt.x, y: escapePt.y, radius: 130, label: 'ESCAPE TO VIADUCT', kind: 'dropoff' }];
          cb.onSetGpsTo(escapePt.x, escapePt.y, 'ESCAPE BLACKTHORN', 'Lose B-Block Sur-Rons');
          this.pushComms('KIERAN', "B-Block Sur-Rons pulling up behind you, bro! Get clear of Blackthorn right now!", 'BURNER', 4.8, cb);
        }
      } else if ((this.pryProgress ?? 0) > 0) {
        this.pryProgress = Math.max(0, (this.pryProgress ?? 0) - dt * 0.4);
      }
    } else if (this.stage === 2) {
      const distFromSafe = Math.hypot(playerPos.x - safe.x, playerPos.y - safe.y);
      const outsideBlackthorn = playerPos.x < 12950 || playerPos.y > 11100 || distFromSafe > 1650;
      if (outsideBlackthorn) {
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission6(
    dt: number,
    map: MapData,
    playerPos: { x: number; y: number; underArch: boolean },
    wantedStars: number,
    inSprayBay: boolean,
    cb: StoryEngineCallbacks
  ): void {
    if (this.stage === 0) {
      this.surviveTimer = Math.max(0, this.surviveTimer - dt);
      this.timerSeconds = Math.ceil(this.surviveTimer);
      this.objectiveText = `SURVIVE TRIDENT STING (${Math.ceil(this.surviveTimer)}s)`;
      if (this.surviveTimer <= 0) {
        this.stage = 1;
        this.timerSeconds = null;
        this.archCoverTimer = 0;
        const arch = findNearestOpenViaductArch(playerPos.x, playerPos.y, map);
        this.objectiveText = 'BREAK LINE-OF-SIGHT UNDER THE VIADUCT ARCHES';
        this.activeMarkers = [{ x: arch.x, y: arch.y, radius: 135, label: 'HIDE UNDER VIADUCT ARCH', kind: 'objective' }];
        cb.onSetGpsTo(arch.x, arch.y, 'THE VIADUCT ARCHES', 'Hide under arch for 2s');
        this.pushComms('RAY', "You survived the sting! Duck under The Viaduct Arches to break Mercer's chopper & patrol lock!", 'BURNER', 4.8, cb);
      }
    } else if (this.stage === 1) {
      const marker = this.activeMarkers[0];
      const inArchZone =
        playerPos.underArch ||
        (marker ? Math.hypot(playerPos.x - marker.x, playerPos.y - marker.y) <= 115 : false);
      if (inArchZone) {
        this.archCoverTimer += dt;
        this.objectiveText = `HOLDING ARCH COVER (${Math.min(100, Math.round((this.archCoverTimer / 2.0) * 100))}%)`;
        if (this.archCoverTimer >= 2.0) {
          this.stage = 2;
          const sg = findNearestSprayGarage(playerPos.x, playerPos.y, map);
          this.objectiveText = 'RESPRAY AT ANY GREEN SPRAY LOCK-UP';
          this.activeMarkers = [{ x: sg.entryX, y: sg.entryY, radius: 115, label: 'SPRAY LOCK-UP', kind: 'dropoff' }];
          cb.onSetGpsTo(sg.entryX, sg.entryY, sg.name.toUpperCase(), 'Respray to lose Trident heat');
          this.pushComms('RAY', "Line-of-sight broken! Hit any green Spray Lock-Up to swap plates and clear Mercer's tail!", 'BURNER', 4.6, cb);
        }
      }
    } else if (this.stage === 2) {
      if (inSprayBay || wantedStars === 0 || isNearAnySprayGarage(playerPos.x, playerPos.y, 115, map)) {
        cb.onClearHeatAndPolice();
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission7(map: MapData, playerPos: { x: number; y: number }, cb: StoryEngineCallbacks): void {
    const tv = this.targetVehicle;
    if (this.stage === 0) {
      if (tv) {
        this.activeMarkers = [{ x: tv.x, y: tv.y, radius: 75, label: 'RAM MET CARRIER VAN', kind: 'objective' }];
        if (tv.stopped) {
          this.stage = 1;
          // Spawn 3 escort Met officers around the disabled van
          const offsets = [
            [-55, -25],
            [55, -25],
            [0, 58],
          ];
          for (let i = 0; i < offsets.length; i++) {
            const ep = findClearPoint(tv.x + offsets[i][0], tv.y + offsets[i][1], 18, map);
            cb.onSpawnMissionEnemy({
              tag: 'm7_escort',
              x: ep.x,
              y: ep.y,
              kind: 'officer',
              weapon: 'fists',
              hp: 70,
              outfitColor: '#1e3a8a',
              accentColor: '#facc15',
              shoutText: i === 0 ? 'Armed backup! Protect the prisoner van!' : 'Step back from the van!',
            });
          }
          this.objectiveText = 'FIGHT OFF MET ESCORT OFFICERS (0/3)';
          this.pushComms('KIERAN', "YES DEVON! You stopped the van! Drop the three escort feds and crack the back latch!", 'BURNER', 4.8, cb);
        }
      }
    } else if (this.stage === 1) {
      const alive = cb.onCountAliveMissionEnemies('m7_escort');
      this.objectiveText = `FIGHT OFF MET ESCORT OFFICERS (${3 - alive}/3)`;
      const nearestEscort = cb.onFindNearestAliveMissionEnemy?.('m7_escort');
      if (nearestEscort) {
        this.activeMarkers = [{ x: nearestEscort.x, y: nearestEscort.y, radius: 62, label: `ESCORT (${alive} LEFT)`, kind: 'objective' }];
      }
      if (alive === 0) {
        this.stage = 2;
        this.targetVehicle = null;
        const sh = map.safeHouse;
        this.objectiveText = 'DRIVE KIERAN BACK TO CROW HEATH ESTATE';
        this.activeMarkers = [{ x: sh.doorX, y: sh.doorY + 55, radius: 120, label: 'CROW HEATH ESTATE', kind: 'dropoff' }];
        cb.onSetGpsTo(sh.doorX, sh.doorY + 55, 'CROW HEATH ESTATE', 'Bring Kieran home safe');
        this.pushComms('KIERAN', "I'm in! Floor it back to Crow Heath Estate before Mercer sends the whole borough!", 'BURNER', 4.8, cb);
      }
    } else if (this.stage === 2) {
      const sh = map.safeHouse;
      if (Math.hypot(playerPos.x - sh.doorX, playerPos.y - (sh.doorY + 55)) <= 145) {
        cb.onClearHeatAndPolice();
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission8(map: MapData, playerPos: { x: number; y: number }, cb: StoryEngineCallbacks): void {
    const tv = this.targetVehicle;
    if (this.stage === 0 && tv) {
      this.activeMarkers = [{ x: tv.x, y: tv.y, radius: 70, label: "WRECK TAZ'S HATCH", kind: 'objective' }];
      if (tv.stopped) {
        this.stage = 1;
        const tazPt = findClearPoint(tv.x + 42, tv.y + 24, 18, map);
        this.lastTazPos = { x: tazPt.x, y: tazPt.y };
        cb.onSpawnMissionEnemy({
          tag: 'm8_taz',
          x: tazPt.x,
          y: tazPt.y,
          kind: 'rival',
          weapon: 'rusty',
          hp: 85,
          outfitColor: '#334155',
          accentColor: '#38bdf8',
          shoutText: "Mercer promised me immunity! Stay back!",
        });
        this.objectiveText = 'KNOCK OUT INFORMANT TAZ!';
        this.activeMarkers = [{ x: tazPt.x, y: tazPt.y, radius: 70, label: 'KNOCK OUT TAZ', kind: 'objective' }];
        cb.onSetGpsTo(tazPt.x, tazPt.y, 'KNOCK OUT TAZ', 'Grab his burner phone');
        this.pushComms('RAY', "His hatch is smoking! Knock Taz out and grab his burner phone before Trident pings it!", 'BURNER', 4.6, cb);
      }
    } else if (this.stage === 1) {
      const alive = cb.onCountAliveMissionEnemies('m8_taz');
      const liveTaz = cb.onFindNearestAliveMissionEnemy?.('m8_taz');
      if (liveTaz) {
        this.lastTazPos = { x: liveTaz.x, y: liveTaz.y };
        this.activeMarkers = [{ x: liveTaz.x, y: liveTaz.y, radius: 64, label: 'KNOCK OUT TAZ', kind: 'objective' }];
      }
      if (alive === 0) {
        this.stage = 2;
        const phoneX = this.lastTazPos?.x ?? (this.targetVehicle ? this.targetVehicle.x + 26 : playerPos.x + 22);
        const phoneY = this.lastTazPos?.y ?? (this.targetVehicle ? this.targetVehicle.y + 18 : playerPos.y + 14);
        this.missionPickup = { x: phoneX, y: phoneY, label: "TAZ'S BURNER PHONE", collected: false };
        this.objectiveText = "GRAB TAZ'S BURNER PHONE";
        this.activeMarkers = [{ x: phoneX, y: phoneY, radius: 64, label: 'GRAB BURNER PHONE', kind: 'pickup' }];
        cb.onSetGpsTo(phoneX, phoneY, "TAZ'S BURNER PHONE", 'Walk or drive over to grab');
        cb.onToast("TAZ DROPPED HIS BURNER PHONE — GRAB IT!", 'cash', 3.0);
      }
    } else if (this.stage === 2 && this.missionPickup) {
      if (Math.hypot(playerPos.x - this.missionPickup.x, playerPos.y - this.missionPickup.y) <= 74) {
        this.missionPickup.collected = true;
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission9(
    dt: number,
    map: MapData,
    playerPos: { x: number; y: number; mode: 'driving' | 'onfoot' },
    inSprayBay: boolean,
    atSafeHouse: boolean,
    cb: StoryEngineCallbacks
  ): void {
    const tv = this.targetVehicle;
    if (this.stage === 0 && tv) {
      this.activeMarkers = [{ x: tv.x, y: tv.y, radius: 80, label: "STOP DREZ'S ARMOURED VAN", kind: 'objective' }];
      if (tv.stopped) {
        this.stage = 1;
        this.pryProgress = 0;
        this.pryLabel = 'PRYING ARMOURED VAN DOORS';
        this.objectiveText = 'STAND BY THE VAN ON FOOT TO PRY REAR DOORS (3s)';
        this.activeMarkers = [{ x: tv.x, y: tv.y, radius: 85, label: 'PRY VAN DOORS (3s)', kind: 'pry_safe' }];
        cb.onSetGpsTo(tv.x, tv.y, "DREZ'S VAN", 'Stand beside van on foot (3s)');
        this.pushComms('RAY', "Van's dead! Jump out on foot and pry the rear doors open with your blade!", 'BURNER', 4.6, cb);
      }
    } else if (this.stage === 1 && tv) {
      const nearVan = playerPos.mode === 'onfoot' && Math.hypot(playerPos.x - tv.x, playerPos.y - tv.y) <= 96;
      if (nearVan) {
        this.pryProgress = Math.min(1, (this.pryProgress ?? 0) + dt / 3.0);
        if (this.pryProgress >= 1) {
          this.pryProgress = null;
          this.pryLabel = null;
          this.stage = 2;
          this.targetVehicle = null;
          cb.onPlayCash();
          cb.onSetWantedStars(4, true);
          const sg = findNearestSprayGarage(playerPos.x, playerPos.y, map);
          this.objectiveText = '4★ MET CHASE! BANK SCORE AT SPRAY LOCK-UP OR SAFE HOUSE';
          this.activeMarkers = [
            { x: sg.entryX, y: sg.entryY, radius: 115, label: 'SPRAY LOCK-UP', kind: 'dropoff' },
            { x: map.safeHouse.doorX, y: map.safeHouse.doorY + 55, radius: 120, label: 'SAFE HOUSE', kind: 'dropoff' },
          ];
          cb.onSetGpsTo(sg.entryX, sg.entryY, 'SPRAY LOCK-UP / SAFE HOUSE', 'Bank the £4,500 van score!');
          this.pushComms('MERCER', "Four-star emergency! Armed Met & helicopter scrambled on Devon — stop him reaching a Lock-Up!", 'RADIO', 5.0, cb);
        }
      } else if ((this.pryProgress ?? 0) > 0) {
        this.pryProgress = Math.max(0, (this.pryProgress ?? 0) - dt * 0.35);
      }
    } else if (this.stage === 2) {
      const nearSafeHouse =
        Math.hypot(playerPos.x - map.safeHouse.doorX, playerPos.y - (map.safeHouse.doorY + 55)) <= 130;
      if (inSprayBay || atSafeHouse || nearSafeHouse || isNearAnySprayGarage(playerPos.x, playerPos.y, 120, map)) {
        cb.onClearHeatAndPolice();
        this.completeActiveMission(map, cb);
      }
    }
  }

  private updateMission10(
    map: MapData,
    playerPos: { x: number; y: number },
    atSafeHouse: boolean,
    cb: StoryEngineCallbacks
  ): void {
    const muga = getBlackthornMugaCenter(map);
    const hideoutDoor = map.drezHideoutDoor ?? { doorX: muga.x - 52, doorY: muga.y + 42 };

    if (this.stage === 0) {
      if (Math.hypot(playerPos.x - muga.x, playerPos.y - muga.y) <= 280) {
        this.stage = 1;
        // Stage 1: Drez hangs back behind 6 elite B-Block enforcers (4 blade fighters + 2 shotgun guards)
        const drezBack = findClearPoint(hideoutDoor.doorX + 26, hideoutDoor.doorY - 24, 22, map);
        cb.onSpawnMissionEnemy({
          tag: 'm10_drez_boss',
          x: drezBack.x,
          y: drezBack.y,
          kind: 'rival',
          weapon: 'tactical',
          hp: 450,
          outfitColor: '#090b10',
          accentColor: '#dc2626',
          shoutText: "DROP HIM LADS! SHOW HIM WHO RUNS BLACKTHORN!",
          isBoss: true,
        });
        const ringOffsets = [
          [-75, -55],
          [75, -55],
          [-85, 45],
          [85, 45],
          [-18, -86],
          [32, -82],
        ];
        for (let i = 0; i < ringOffsets.length; i++) {
          const isShotgun = i >= 4;
          const ep = findClearPoint(muga.x + ringOffsets[i][0], muga.y + ringOffsets[i][1], 18, map);
          cb.onSpawnMissionEnemy({
            tag: 'm10_enforcer',
            x: ep.x,
            y: ep.y,
            kind: 'rival',
            weapon: isShotgun ? 'shotgun' : i < 2 ? 'tactical' : 'serrated',
            isShotgunner: isShotgun,
            hp: isShotgun ? 120 : 102,
            outfitColor: '#111317',
            accentColor: isShotgun ? '#f59e0b' : '#dc2626',
            shoutText:
              i === 4
                ? 'PUMP OUT! DROP HIM!'
                : i === 0
                ? 'B-BLOCK! RUSH HIM!'
                : undefined,
          });
        }
        this.objectiveText = "CLEAR DREZ'S 6 B-BLOCK ENFORCERS (0/6)";
        this.activeMarkers = [{ x: muga.x, y: muga.y, radius: 135, label: 'B-BLOCK ENFORCERS', kind: 'objective' }];
        this.pushComms('DREZ', "Six of my top boys first, Devon. Let's see if you even reach me.", 'RADIO', 4.6, cb);
      }
    } else if (this.stage === 1) {
      const guardsAlive = cb.onCountAliveMissionEnemies('m10_enforcer');
      const nearestGuard = cb.onFindNearestAliveMissionEnemy?.('m10_enforcer');
      if (nearestGuard) {
        this.activeMarkers = [{ x: nearestGuard.x, y: nearestGuard.y, radius: 68, label: `ENFORCER (${guardsAlive} LEFT)`, kind: 'objective' }];
      }
      this.objectiveText = `CLEAR DREZ'S 6 B-BLOCK ENFORCERS (${6 - guardsAlive}/6)`;

      // Once all 6 minions fall, Drez panics & bolts inside his Blackthorn stash house!
      if (guardsAlive === 0) {
        cb.onClearMissionEnemies();
        this.stage = 2;
        this.drezDoorBegged = false;
        this.drezDoorPromptActive = false;
        this.objectiveText = 'DREZ FLED INSIDE! CHASE HIM TO THE STASH HOUSE DOOR';
        this.activeMarkers = [
          { x: hideoutDoor.doorX, y: hideoutDoor.doorY, radius: 74, label: "DREZ'S STASH HOUSE", kind: 'objective' },
        ];
        cb.onSetGpsTo(hideoutDoor.doorX, hideoutDoor.doorY, "DREZ'S STASH HOUSE", 'Kick the door in');
        this.pushComms('DREZ', "Nah, this ain't over!", 'RADIO', 3.4, cb);
        cb.onToast('DREZ RAN INSIDE & SLAMMED THE DOOR — CHASE HIM!', 'heat', 3.4);
      }
    } else if (this.stage === 2) {
      // Stage 2: Drez begs through the locked door -> show interactive KICK DOOR OPEN prompt
      const distDoor = Math.hypot(playerPos.x - hideoutDoor.doorX, playerPos.y - hideoutDoor.doorY);
      this.drezDoorPromptActive = distDoor <= 108;
      this.activeMarkers = [
        { x: hideoutDoor.doorX, y: hideoutDoor.doorY, radius: 74, label: 'KICK DOOR OPEN', kind: 'objective' },
      ];
      if (this.drezDoorPromptActive) {
        this.objectiveText = 'KICK DOOR OPEN TO CONFRONT DREZ';
        if (!this.drezDoorBegged) {
          this.drezDoorBegged = true;
          this.pushComms(
            'DREZ',
            "Devon! Yo bro, chill—let's talk! Keep the P's, keep the ends, I swear on my life I won't touch you or your mum!",
            'BURNER',
            6.5,
            cb
          );
        }
      } else {
        this.objectiveText = 'WALK UP TO THE STASH HOUSE DOOR';
      }
    } else if (this.stage === 3) {
      // Stage 3: Indoor 2-phase sword fight inside 'drez_hideout' (driven by InteriorManager -> onDrezHideoutDefeated)
      this.drezDoorPromptActive = false;
      this.objectiveText = 'DEFEAT DREZ INSIDE THE STASH HOUSE';
      this.activeMarkers = [];
    } else if (this.stage === 4) {
      // Stage 4: Exit hideout, escape heat, and drive back home to Mum with the £30,000!
      const sh = map.safeHouse;
      const distHome = Math.hypot(playerPos.x - sh.doorX, playerPos.y - (sh.doorY + 45));
      this.objectiveText = 'DRIVE HOME TO MUM — HAND OVER THE £30,000';
      this.activeMarkers = [
        { x: sh.doorX, y: sh.doorY + 45, radius: 118, label: "DEVON'S HOME · MUM", kind: 'dropoff' },
      ];
      if (atSafeHouse || distHome <= 132) {
        cb.onClearMissionEnemies();
        this.clearActiveMissionRuntime();
        cb.onClearHeatAndPolice();
        this.triggerFinalHospitalCutscene(map, cb);
      }
    }
  }

  /**
   * Stage 2 -> Stage 3 breach trigger: kicks Drez's locked stash house door open and enters 'drez_hideout'.
   */
  public kickOpenDrezDoor(map: MapData, cb: StoryEngineCallbacks): boolean {
    if (this.activeMissionIndex !== 9 || this.stage !== 2) return false;
    this.stage = 3;
    this.drezDoorPromptActive = false;
    this.objectiveText = 'DEFEAT DREZ INSIDE THE STASH HOUSE';
    this.activeMarkers = [];
    cb.onPlayDoorBreach?.();
    cb.onEnterDrezHideout?.();
    return true;
  }

  /**
   * Stage 3 -> Stage 4 transition called when Devon defeats Drez inside 'drez_hideout'.
   */
  public onDrezHideoutDefeated(map: MapData, cb: StoryEngineCallbacks): void {
    if (this.activeMissionIndex !== 9 || this.stage !== 3) return;
    const def = STORY_MISSIONS[9];
    cb.onGrantBankedCash(def.rewardCash, def.title);
    cb.onPlayCash();
    this.stage = 4;
    const sh = map.safeHouse;
    this.objectiveText = 'DRIVE HOME TO MUM — HAND OVER THE £30,000';
    this.activeMarkers = [
      { x: sh.doorX, y: sh.doorY + 45, radius: 118, label: "DEVON'S HOME · MUM", kind: 'dropoff' },
    ];
    cb.onSetGpsTo(sh.doorX, sh.doorY + 45, "DEVON'S HOME · MUM", 'Bring the £30,000 home');
    this.pushComms('DEVON', "Drez is finished. Heading home to Mum with the thirty grand.", 'BURNER', 4.6, cb);
    cb.onToast('DREZ DEFEATED! EXIT THE HOUSE & DRIVE HOME TO MUM!', 'cash', 4.4);
  }

  private completeActiveMission(map: MapData, cb: StoryEngineCallbacks): void {
    if (this.activeMissionIndex === null) return;
    const completedIdx = this.activeMissionIndex;
    const def = STORY_MISSIONS[completedIdx];
    cb.onClearMissionEnemies();
    this.clearActiveMissionRuntime();

    cb.onGrantBankedCash(def.rewardCash, def.title);
    cb.onPlayCash();

    if (completedIdx + 1 > this.save.currentMissionIndex) {
      this.save.currentMissionIndex = Math.min(STORY_MISSIONS.length, completedIdx + 1);
    }
    this.cachedStartPoint = null;
    this.unreadStorySms = this.save.currentMissionIndex < STORY_MISSIONS.length;
    this.startCooldown = 3.5;
    cb.onPersistStoryState({ ...this.save });

    cb.onToast(
      `MISSION COMPLETE: ${def.title.toUpperCase()} · +£${def.rewardCash.toLocaleString()} BANKED!`,
      'cash',
      4.5
    );

    const nextPt = this.getNextStartPoint(map);
    if (nextPt) {
      const nextDef = STORY_MISSIONS[nextPt.missionIndex];
      cb.onSetGpsTo(
        nextPt.x,
        nextPt.y,
        `CH.${nextDef.chapter} · ${nextDef.title.toUpperCase()}`,
        nextDef.startLocationName
      );
      this.pushComms(
        nextDef.smsSender,
        `New text on your burner — meet at ${nextDef.startLocationName} for "${nextDef.title}".`,
        'BURNER',
        4.6,
        cb
      );
    }
  }

  public getUnlockedSmsMessages(): StorySmsMessage[] {
    if (!this.save.introSeen && this.save.currentMissionIndex === 0) {
      return [];
    }
    const maxIdx = Math.min(this.save.currentMissionIndex, STORY_MISSIONS.length - 1);
    const list: StorySmsMessage[] = [];
    for (let i = maxIdx; i >= 0; i--) {
      const m = STORY_MISSIONS[i];
      list.push({
        id: `story_sms_${m.index + 1}`,
        sender: m.smsSender,
        time: m.smsTime,
        missionNumber: m.index + 1,
        title: `CH.${m.chapter} · ${m.title}`,
        body: m.smsBody,
        isCurrent: !this.save.storyCompleted && i === this.save.currentMissionIndex,
      });
    }
    return list;
  }

  public getHudSnapshot(map: MapData, bossHpPct: number | null): StoryHudSnapshot {
    const nextPt = this.activeMissionIndex === null ? this.getNextStartPoint(map) : null;
    const nextDef = nextPt ? STORY_MISSIONS[nextPt.missionIndex] : null;
    const activeDef =
      this.activeMissionIndex !== null ? STORY_MISSIONS[this.activeMissionIndex] : null;

    let activeBossName: string | null = null;
    let activeBossPct: number | null = null;
    if (this.targetVehicle && !this.targetVehicle.stopped && !this.targetVehicle.stolenByPlayer) {
      activeBossName = this.targetVehicle.label;
      activeBossPct = Math.max(0, Math.min(1, this.targetVehicle.hp / Math.max(1, this.targetVehicle.maxHp)));
    } else if (this.activeMissionIndex === 9 && (this.stage === 1 || this.stage === 3) && bossHpPct !== null) {
      activeBossName = 'DREZ — B-BLOCK KINGPIN';
      activeBossPct = bossHpPct;
    }

    const activeObjectivePin =
      this.activeMissionIndex !== null
        ? this.targetVehicle && !this.targetVehicle.stolenByPlayer
          ? { label: this.targetVehicle.label, x: this.targetVehicle.x, y: this.targetVehicle.y }
          : this.activeMarkers[0]
          ? { label: this.activeMarkers[0].label, x: this.activeMarkers[0].x, y: this.activeMarkers[0].y }
          : null
        : null;

    const muga = getBlackthornMugaCenter(map);
    const hideoutDoor = map.drezHideoutDoor ?? { doorX: muga.x - 52, doorY: muga.y + 42 };
    const drezDoorPrompt =
      this.activeMissionIndex === 9 && this.stage === 2 && this.drezDoorPromptActive
        ? {
            active: true,
            x: hideoutDoor.doorX,
            y: hideoutDoor.doorY,
            dialogue:
              "Devon! Yo bro, chill—let's talk! Keep the P's, keep the ends, I swear on my life I won't touch you or your mum!",
          }
        : null;

    return {
      currentMissionIndex: this.save.currentMissionIndex,
      introSeen: this.save.introSeen,
      storyCompleted: this.save.storyCompleted,
      turfBonusActive: this.save.turfBonusActive,
      drezCoupeUnlocked: this.save.drezCoupeUnlocked,
      activeCutscene: this.activeCutscene
        ? {
            ...this.activeCutscene,
            lines: this.activeCutscene.lines,
            actors: this.activeCutscene.actors,
          }
        : null,
      commsBanner: this.commsBanner ? { ...this.commsBanner } : null,
      activeMission: activeDef
        ? {
            active: true,
            missionIndex: activeDef.index,
            chapter: activeDef.chapter,
            chapterTitle: activeDef.chapterTitle,
            title: activeDef.title,
            objectiveText: this.objectiveText,
            timerSeconds: this.timerSeconds !== null ? Math.ceil(this.timerSeconds) : null,
            pryProgress: this.pryProgress,
            pryLabel: this.pryLabel,
            bossName: activeBossName,
            bossHpPct: activeBossPct,
          }
        : null,
      nextMissionMarker:
        nextPt && nextDef
          ? {
              missionIndex: nextDef.index,
              chapter: nextDef.chapter,
              title: nextDef.title,
              locationName: nextDef.startLocationName,
              x: nextPt.x,
              y: nextPt.y,
            }
          : null,
      activeObjectivePin,
      missionFailed: this.missionFailed ? { ...this.missionFailed } : null,
      storyVictory: this.storyVictory ? { ...this.storyVictory } : null,
      smsMessages: this.getUnlockedSmsMessages(),
      unreadStorySms: this.unreadStorySms,
      drezDoorPrompt,
    };
  }

  /**
   * Draws glowing GOLD mission start rings, active mission objective beacons,
   * Drez's metal stash safe, Taz's burner phone, mission vehicles, and cutscene character sprites.
   */
  public drawWorldLayer(
    ctx: CanvasRenderingContext2D,
    map: MapData,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ): void {
    const halfW = viewW * 0.5 + 240;
    const halfH = viewH * 0.5 + 240;

    // 1. Free-roam next mission glowing GOLD start ring
    if (this.activeMissionIndex === null && !this.activeCutscene) {
      const nextPt = this.getNextStartPoint(map);
      if (
        nextPt &&
        Math.abs(nextPt.x - camX) <= halfW &&
        Math.abs(nextPt.y - camY) <= halfH
      ) {
        const def = STORY_MISSIONS[nextPt.missionIndex];
        this.drawGoldBeaconRing(
          ctx,
          nextPt.x,
          nextPt.y,
          56,
          `CH.${def.chapter} · ${def.title.toUpperCase()}`,
          time
        );
      }
    }

    // 2. Active mission gold markers
    for (const m of this.activeMarkers) {
      if (Math.abs(m.x - camX) > halfW || Math.abs(m.y - camY) > halfH) continue;
      this.drawGoldBeaconRing(ctx, m.x, m.y, Math.min(82, m.radius * 0.72), m.label, time);
    }

    // 3. Mission 5 Metal Stash Safe prop
    if (this.activeMissionIndex === 4 && this.safePos) {
      const sx = this.safePos.x;
      const sy = this.safePos.y;
      if (Math.abs(sx - camX) <= halfW && Math.abs(sy - camY) <= halfH) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(-15, -11, 34, 26);
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.fillRect(-16, -14, 32, 26);
        ctx.strokeRect(-16, -14, 32, 26);
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(4, -1, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(4, -1, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. Mission 8 Glowing Burner Phone pickup
    if (this.missionPickup && !this.missionPickup.collected) {
      const px = this.missionPickup.x;
      const py = this.missionPickup.y;
      if (Math.abs(px - camX) <= halfW && Math.abs(py - camY) <= halfH) {
        const pulse = 0.55 + 0.45 * Math.sin(time * 7);
        ctx.save();
        ctx.translate(px, py);
        ctx.fillStyle = `rgba(250, 204, 21, ${0.28 * pulse})`;
        ctx.beginPath();
        ctx.arc(0, 0, 18 + pulse * 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-5, -8, 10, 16);
        ctx.strokeRect(-5, -8, 10, 16);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-3.5, -5.5, 7, 9);
        ctx.restore();
      }
    }

    // 5. Mission Special Vehicle (Met Carrier Van, Taz Hatch, Drez Armoured Van, Getaway Coupe)
    if (this.targetVehicle && !this.targetVehicle.stolenByPlayer) {
      const tv = this.targetVehicle;
      if (Math.abs(tv.x - camX) <= halfW && Math.abs(tv.y - camY) <= halfH) {
        drawSculptedVehicle25D(ctx, {
          x: tv.x,
          y: tv.y,
          angle: tv.angle,
          length: tv.length,
          width: tv.width,
          bodyColor: tv.hitFlashTimer > 0 ? '#ffffff' : tv.bodyColor,
          roofColor: tv.roofColor,
          accentColor: tv.accentColor,
          modelId:
            tv.kind === 'met_carrier'
              ? 'police'
              : tv.kind === 'drez_armoured_van'
              ? 'gwagon'
              : tv.kind === 'taz_hatch'
              ? 'corsa'
              : 'drez_coupe',
          policeArchetype: tv.kind === 'met_carrier' ? 'carrier' : undefined,
          steerAngle: tv.steerAngle ?? 0,
          ldx: 2,
          ldy: -4,
          lightsOn: true,
          braking: tv.stopped || Boolean(tv.braking),
          time,
          sirenPhase: tv.kind === 'met_carrier' ? time * 8 : undefined,
        });

        // Overhead gold target arrow & mini HP bar
        const bob = Math.sin(time * 6) * 4;
        ctx.save();
        ctx.translate(tv.x, tv.y - 44 + bob);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#090b10';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(-9, -4);
        ctx.lineTo(9, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (!tv.stopped) {
          const pct = Math.max(0, tv.hp / Math.max(1, tv.maxHp));
          ctx.fillStyle = 'rgba(9, 11, 16, 0.85)';
          ctx.fillRect(-26, -15, 52, 6);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-25, -14, 50 * pct, 4);
        }
        ctx.restore();
      }
    }

    // 6. Cutscene top-down character sprites (matching locked portrait palettes 1:1!)
    if (this.activeCutscene) {
      const speakingChar = this.activeCutscene.lines[this.activeCutscene.lineIndex]?.speaker;
      for (const actor of this.activeCutscene.actors) {
        this.drawStoryCharacterSprite(
          ctx,
          actor.characterId,
          actor.x,
          actor.y,
          actor.angle,
          actor.characterId === speakingChar,
          time
        );
      }
    }
  }

  private drawGoldBeaconRing(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    label: string,
    time: number
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
    ctx.save();
    ctx.translate(x, y);

    const grad = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius * (1.1 + pulse * 0.18));
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
    grad.addColorStop(0.7, 'rgba(245, 158, 11, 0.14)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (1.1 + pulse * 0.18), 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(250, 204, 21, ${0.72 + pulse * 0.28})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.86 + pulse * 0.08), 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.62, time * 0.9, time * 0.9 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp gold star center emblem
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0c0e14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 11 : 4.8;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Floating readable tag
    ctx.font = '800 11px "Barlow Condensed", system-ui, sans-serif';
    const tw = Math.min(240, ctx.measureText(label).width + 16);
    ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5, -radius - 26, tw, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -radius - 16);
    ctx.restore();
  }

  private drawStoryCharacterSprite(
    ctx: CanvasRenderingContext2D,
    id: StoryCharacterId,
    x: number,
    y: number,
    angle: number,
    speaking: boolean,
    time: number
  ): void {
    const pal = CHARACTER_SPRITE_PALETTE[id];
    ctx.save();
    ctx.translate(x, y);

    if (speaking) {
      const p = 0.55 + 0.45 * Math.sin(time * 7);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + 0.45 * p})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 19 + p * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(angle);
    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shoulders / jacket matching locked portrait
    ctx.fillStyle = pal.jacket;
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-6, -12, 13, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Accent trim (hoodie collar / red B-Block stripe / Met tie)
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-1, -7, 4, 14);

    // Head
    ctx.fillStyle = pal.skin;
    ctx.beginPath();
    ctx.arc(2, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Hair / headwear
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.arc(0.5, 0, 7, Math.PI * 0.42, Math.PI * 1.58);
    ctx.fill();

    ctx.restore();

    // Nameplate
    ctx.save();
    ctx.translate(x, y - 22);
    ctx.font = '800 10px "JetBrains Mono", monospace';
    const w = ctx.measureText(id).width + 10;
    ctx.fillStyle = 'rgba(9, 12, 18, 0.88)';
    ctx.fillRect(-w * 0.5, -7, w, 14);
    ctx.fillStyle = speaking ? '#facc15' : '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id, 0, 0);
    ctx.restore();
  }

  private buildMissionBriefingActors(
    missionIndex: number,
    pt: { x: number; y: number }
  ): CutsceneActorProp[] {
    switch (missionIndex) {
      case 0:
      case 7:
        return [
          { characterId: 'DEVON', x: pt.x - 24, y: pt.y + 8, angle: 0 },
          { characterId: 'RAY', x: pt.x + 22, y: pt.y - 6, angle: Math.PI },
          { characterId: 'KIERAN', x: pt.x + 8, y: pt.y + 26, angle: -Math.PI * 0.6 },
        ];
      case 1:
      case 3:
        return [
          { characterId: 'DEVON', x: pt.x - 18, y: pt.y + 6, angle: 0 },
          { characterId: 'KIERAN', x: pt.x + 20, y: pt.y + 4, angle: Math.PI },
        ];
      case 5:
        return [
          { characterId: 'DEVON', x: pt.x - 24, y: pt.y + 12, angle: 0 },
          { characterId: 'RAY', x: pt.x + 12, y: pt.y + 14, angle: Math.PI },
          { characterId: 'MERCER', x: pt.x + 48, y: pt.y - 24, angle: Math.PI * 0.78 },
        ];
      case 9:
        return [
          { characterId: 'DEVON', x: pt.x - 20, y: pt.y + 10, angle: 0 },
          { characterId: 'KIERAN', x: pt.x + 18, y: pt.y + 18, angle: Math.PI },
          { characterId: 'RAY', x: pt.x + 22, y: pt.y - 16, angle: Math.PI * 0.85 },
        ];
      default:
        return [
          { characterId: 'DEVON', x: pt.x - 20, y: pt.y + 8, angle: 0 },
          { characterId: 'RAY', x: pt.x + 20, y: pt.y + 6, angle: Math.PI },
        ];
    }
  }

  private buildMissionBriefingLines(
    missionIndex: number,
    map: MapData,
    pt: { x: number; y: number }
  ): CutsceneLine[] {
    switch (missionIndex) {
      case 0:
        return [
          {
            speaker: 'RAY',
            text: "Twenty-five grand is heavy, Devon. If you've got bottle, these arches will pay it.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'RAY',
            text: "Take this Rusty Machete — never walk Crow Heath empty-handed. Run the starter pack to Kieran at Southgate.",
            camX: pt.x + 10,
            camY: pt.y - 4,
            camZoom: 1.12,
          },
          {
            speaker: 'KIERAN',
            text: "Two B-Block runners are posted right outside the arch. Clear them and link me at the Crop House.",
            camX: pt.x,
            camY: pt.y + 40,
            camZoom: 1.04,
          },
        ];
      case 1:
        return [
          {
            speaker: 'KIERAN',
            text: "Drez sent armed collectors straight onto our High Street and Gorse Terraces spots.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'DEVON',
            text: "Send the three pins. I'll clear every last one of them.",
            camX: pt.x - 10,
            camY: pt.y + 6,
            camZoom: 1.1,
          },
        ];
      case 2:
        return [
          {
            speaker: 'RAY',
            text: "Five urgent drops across Ashfield and Moorland tonight — £1,500 clean for Marcia's deposit.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'RAY',
            text: "Two and a half minutes on the clock plus bonus time each drop. Keep your foot down.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.05,
          },
        ];
      case 3:
        return [
          {
            speaker: 'KIERAN',
            text: "B-Block rolled up four deep with blades at Southgate Crop House — they're kicking the shutter in!",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.1,
          },
          {
            speaker: 'DEVON',
            text: "Hold the inside lock, K. I'm on my way — and I'm taking their whip to Ironworks too.",
            camX: map.growHouse.doorX,
            camY: map.growHouse.doorY,
            camZoom: 1.02,
          },
        ];
      case 4:
        return [
          {
            speaker: 'RAY',
            text: "Drez hides a metal stash safe behind the Blackthorn walkways. Time to hit his pockets.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'DEVON',
            text: "Slip the bollards, drop his lookout, pry the safe, and cut before his Sur-Rons pull up.",
            camX: 16520,
            camY: 6520,
            camZoom: 0.96,
          },
        ];
      case 5:
        return [
          {
            speaker: 'RAY',
            text: "Wait — that van by the Southgate containers has blacked-out plates...",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.06,
          },
          {
            speaker: 'MERCER',
            text: "MET TRIDENT! HANDS UP! DS Mercer — your Viaduct run ends tonight, Devon!",
            camX: pt.x + 42,
            camY: pt.y - 20,
            camZoom: 1.14,
          },
          {
            speaker: 'RAY',
            text: "IT'S A STING! Survive the roadblocks, duck under The Viaduct Arches, and hit a Spray Lock-Up!",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.04,
          },
        ];
      case 6:
        return [
          {
            speaker: 'RAY',
            text: "Mercer just raided the High Street and lifted Kieran into a Met carrier van.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.1,
          },
          {
            speaker: 'DEVON',
            text: "Kieran's not doing bird. Where's the van?",
            camX: pt.x - 12,
            camY: pt.y + 8,
            camZoom: 1.12,
          },
          {
            speaker: 'RAY',
            text: "Heading for Crow Heath nick! Ram it off the road, clear the escort, and bring him back to the estate.",
            camX: map.policeStation.releaseX,
            camY: map.policeStation.releaseY,
            camZoom: 0.95,
          },
        ];
      case 7:
        return [
          {
            speaker: 'KIERAN',
            text: "I heard Mercer in the van — Taz snitched on Southgate Sidings.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'RAY',
            text: "He's speeding toward the station in a white hatch. Wreck it and grab his burner.",
            camX: pt.x + 14,
            camY: pt.y,
            camZoom: 1.1,
          },
        ];
      case 8:
        return [
          {
            speaker: 'RAY',
            text: "Pulled the route off Taz's burner. Drez's armoured van leaves Ironworks right now with £4,500 inside.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'DEVON',
            text: "T-bone the van, crack the rear doors, and dust the Met heat.",
            camX: pt.x - 10,
            camY: pt.y + 10,
            camZoom: 1.06,
          },
        ];
      case 9:
      default: {
        const muga = getBlackthornMugaCenter(map);
        return [
          {
            speaker: 'KIERAN',
            text: "Drez locked down Blackthorn MUGA with six heavy hitters — blades and pumps.",
            camX: pt.x,
            camY: pt.y,
            camZoom: 1.08,
          },
          {
            speaker: 'RAY',
            text: "Drop his crew, bury Drez, and you've got £30,000 clean for Marcia's surgery.",
            camX: muga.x,
            camY: muga.y,
            camZoom: 0.96,
          },
          {
            speaker: 'DEVON',
            text: "For Mum. We end Blackthorn tonight.",
            camX: pt.x - 12,
            camY: pt.y + 8,
            camZoom: 1.12,
          },
        ];
      }
    }
  }
}

export function isStoryMissionEnemy(enemy: FootEnemy, tagPrefix?: string): boolean {
  const tag = (enemy as FootEnemy & { storyTag?: string }).storyTag;
  if (!tag) return false;
  if (!tagPrefix) return true;
  return tag.startsWith(tagPrefix);
}
