import { computeMultiRayTrafficAvoidance, MultiRayObstacle } from './npcCrimeSystem';
import { getViaductPierRects } from './physics';
import {
  MapData,
  TrafficNode,
  TrafficVehicle,
  TrafficVehicleKind,
  TRAFFIC_VEHICLE_SPECS,
} from './types';
import {
  applyDirectionalSmashDamage,
  createEmptySmashDamage,
  evaluateBikeCrashFallOff,
} from './crashDamage';
import {
  getTrafficVehicleMass,
  pickRoadRageLine,
  resolveVehiclePairCollision,
  resolveVehicleWallCollision,
  senseForwardWalls,
} from './vehiclePhysics';

export const LEFT_LANE_OFFSET = 46;
export const SIDE_ROAD_LEFT_LANE_OFFSET = 34;
export const HIJACK_MAX_SPEED = 105;
export const HIJACK_RADIUS = 82;
/** Any off-screen AI vehicle within 350px of a world border is immediately recycled inward. */
export const AI_BORDER_DESPAWN_MARGIN = 350;
/** Minimum safe interior margin for the continuous Perimeter Ring Road (>= 500px inside map edge). */
export const PERIMETER_RING_MIN_INSET = 500;
/** Any AI vehicle stalled near zero speed (and not waiting at a red light) for 2.5s is unstuck or recycled. */
export const AI_STUCK_WATCHDOG_SECONDS = 2.5;
/** Automatic reverse-and-turn unstuck recovery constants (1 px/s ≈ 0.19 mph). */
export const AI_STUCK_SPEED_PX = 8.0; // ~1.5 mph
export const AI_REVERSE_STUCK_THRESHOLD_SECONDS = 2.0;
export const AI_REVERSE_RECOVERY_SPEED_PX = -42; // ~-8 mph
export const AI_REVERSE_RECOVERY_DURATION_SECONDS = 1.2;
/** Predictive corner & roundabout target speed band: 12–16 mph (63–84 px/s). */
export const CORNER_BRAKE_MIN_SPEED_PX = 63;
export const CORNER_BRAKE_MAX_SPEED_PX = 84;

const HATCH_PALETTE: Array<[string, string]> = [
  ['#2563eb', '#3b82f6'],
  ['#64748b', '#94a3b8'],
  ['#0f766e', '#14b8a6'],
  ['#7f1d1d', '#991b1b'],
  ['#374151', '#4b5563'],
  ['#d97706', '#f59e0b'],
];

const SALOON_PALETTE: Array<[string, string]> = [
  ['#1e293b', '#334155'],
  ['#475569', '#64748b'],
  ['#1e3a8a', '#2563eb'],
  ['#27272a', '#3f3f46'],
  ['#78716c', '#a8a29e'],
];

const MOPED_PALETTE: Array<[string, string]> = [
  ['#0ea5e9', '#38bdf8'],
  ['#ef4444', '#f87171'],
  ['#18181b', '#3f3f46'],
  ['#f59e0b', '#fbbf24'],
  ['#10b981', '#34d399'],
];

const BUS_ROUTES = ['12', '37', '63', '196', '345', 'P4', '133', '171'];

/**
 * Returns true if a world position is inside the 350px border despawn/recycle zone.
 */
export function isWithinBorderDespawnZone(x: number, y: number, worldSize: number): boolean {
  return (
    x < AI_BORDER_DESPAWN_MARGIN ||
    x > worldSize - AI_BORDER_DESPAWN_MARGIN ||
    y < AI_BORDER_DESPAWN_MARGIN ||
    y > worldSize - AI_BORDER_DESPAWN_MARGIN
  );
}

/**
 * Returns true if a traffic node sits safely inside the >= 500px perimeter ring boundary.
 */
export function isSafeInteriorTrafficNode(node: TrafficNode | undefined, worldSize: number): boolean {
  if (!node || node.isBorderEdge) return false;
  return (
    node.x >= PERIMETER_RING_MIN_INSET &&
    node.x <= worldSize - PERIMETER_RING_MIN_INSET &&
    node.y >= PERIMETER_RING_MIN_INSET &&
    node.y <= worldSize - PERIMETER_RING_MIN_INSET
  );
}

/**
 * Computes the authentic UK left-hand lane offset vector for a road segment
 * from node A to node B in screen coordinates (+X right, +Y down).
 *
 * Facing East (+1, 0)  -> Left is North (0, -1)
 * Facing West (-1, 0)  -> Left is South (0, +1)
 * Facing South (0, +1) -> Left is East  (+1, 0)
 * Facing North (0, -1) -> Left is West  (-1, 0)
 */
export function getUkLeftLaneNormal(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): { nx: number; ny: number; fx: number; fy: number } {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy) || 1;
  const fx = dx / len;
  const fy = dy / len;
  return { nx: fy, ny: -fx, fx, fy };
}

/**
 * Returns the roundabout orbit radius for a traffic vehicle class.
 * Double-decker buses (e.g. Route 196) and box trucks swing wider around central hubs
 * so their long chassis never wedge or clip on roundabout kerbs.
 */
export function getRoundaboutOrbitRadius(kind: TrafficVehicleKind, innerRadius: number): number {
  if (kind === 'double_decker_bus') return innerRadius + 72;
  if (kind === 'box_truck') return innerRadius + 62;
  return innerRadius + 46;
}

/**
 * Returns the intersection lookahead turn radius for smooth wide-body junction cornering.
 */
export function getJunctionTurnRadius(kind: TrafficVehicleKind): number {
  if (kind === 'double_decker_bus') return 112;
  if (kind === 'box_truck') return 98;
  return 78;
}

/**
 * Returns the authentic UK left-hand lane offset (px from road centreline) adapted to road width:
 * - Wide arterial / bus routes (196px road width) -> 46px left offset
 * - Narrower residential side roads (136px road width) -> 34px left offset
 * Opposing traffic passes cleanly with generous central & kerb clearance.
 */
export function getRoadLeftLaneOffset(fromNode: TrafficNode, toNode: TrafficNode): number {
  if (fromNode.isBusRoute && toNode.isBusRoute) return LEFT_LANE_OFFSET;
  const horizontal = Math.abs(toNode.x - fromNode.x) >= Math.abs(toNode.y - fromNode.y);
  const coord = horizontal ? fromNode.y : fromNode.x;
  const mod4000 = ((coord % 4000) + 4000) % 4000;
  if (mod4000 < 260 || mod4000 > 3740) return LEFT_LANE_OFFSET;
  return SIDE_ROAD_LEFT_LANE_OFFSET;
}

/**
 * Computes a smooth lookahead steering point 140–180px ahead along the UK left-hand road spline,
 * blending smoothly around upcoming corners (fromNode -> toNode -> nextNode) and curving
 * clockwise around roundabout central islands.
 */
export function computeRoadSplineLookahead(params: {
  x: number;
  y: number;
  speed: number;
  fromNode: TrafficNode;
  toNode: TrafficNode;
  nextNode: TrafficNode | null;
  kind: TrafficVehicleKind;
  map: MapData;
  lateralBias?: number;
}): {
  targetX: number;
  targetY: number;
  lookaheadDist: number;
  distToNode: number;
  upcomingTurnRad: number;
  nearRoundaboutDist: number | null;
  laneOffset: number;
  nx: number;
  ny: number;
  readyToExitRoundaboutHub: boolean;
} {
  const { x, y, speed, fromNode, toNode, nextNode, kind, map, lateralBias = 0 } = params;
  const { nx, ny, fx, fy } = getUkLeftLaneNormal(fromNode.x, fromNode.y, toNode.x, toNode.y);
  const baseLaneOffset = getRoadLeftLaneOffset(fromNode, toNode);
  const laneOffset = baseLaneOffset + lateralBias;

  const segStartX = fromNode.x + nx * laneOffset;
  const segStartY = fromNode.y + ny * laneOffset;
  const segEndX = toNode.x + nx * laneOffset;
  const segEndY = toNode.y + ny * laneOffset;

  const segDx = segEndX - segStartX;
  const segDy = segEndY - segStartY;
  const segLen = Math.hypot(segDx, segDy) || 1;

  // Project vehicle along the current left-hand lane segment
  const proj = Math.max(0, Math.min(segLen, (x - segStartX) * fx + (y - segStartY) * fy));
  const distToNode = Math.hypot(segEndX - x, segEndY - y);

  // Lookahead aim point strictly within 140–180px ahead along the road spline
  const lookaheadDist = Math.max(140, Math.min(180, 140 + Math.max(0, speed) * 0.16));
  const s = proj + lookaheadDist;

  let upcomingTurnRad = 0;
  let targetX = segStartX + fx * Math.min(segLen, s);
  let targetY = segStartY + fy * Math.min(segLen, s);

  if (nextNode) {
    const nextNorm = getUkLeftLaneNormal(toNode.x, toNode.y, nextNode.x, nextNode.y);
    const dot = Math.max(-1, Math.min(1, fx * nextNorm.fx + fy * nextNorm.fy));
    upcomingTurnRad = Math.acos(dot);

    if (s > segLen) {
      const nextLaneOff = getRoadLeftLaneOffset(toNode, nextNode) + lateralBias;
      const overshoot = s - segLen;
      const nextSegLen = Math.hypot(nextNode.x - toNode.x, nextNode.y - toNode.y) || 1;
      const cornerR = Math.min(64, segLen * 0.25, nextSegLen * 0.25);

      if (upcomingTurnRad > 0.25 && cornerR > 20) {
        // Tight quadratic Bézier spline inside the junction box (never diagonal-cuts opposing lanes!)
        const p0x = segEndX - fx * cornerR;
        const p0y = segEndY - fy * cornerR;
        const p1x = (segEndX + (toNode.x + nextNorm.nx * nextLaneOff)) * 0.5;
        const p1y = (segEndY + (toNode.y + nextNorm.ny * nextLaneOff)) * 0.5;
        const p2x = toNode.x + nextNorm.nx * nextLaneOff + nextNorm.fx * cornerR;
        const p2y = toNode.y + nextNorm.ny * nextLaneOff + nextNorm.fy * cornerR;
        const u = Math.max(0, Math.min(1, (overshoot + cornerR * 0.45) / (cornerR * 1.9)));
        const inv = 1 - u;
        targetX = inv * inv * p0x + 2 * inv * u * p1x + u * u * p2x;
        targetY = inv * inv * p0y + 2 * inv * u * p1y + u * u * p2y;
      } else {
        const clampedOut = Math.min(nextSegLen, overshoot);
        targetX = toNode.x + nextNorm.nx * nextLaneOff + nextNorm.fx * clampedOut;
        targetY = toNode.y + nextNorm.ny * nextLaneOff + nextNorm.fy * clampedOut;
      }
    }
  }

  // Smooth clockwise roundabout orbit curving & clean exit release
  const isHeavy = kind === 'double_decker_bus' || kind === 'box_truck';
  let nearRoundaboutDist: number | null = null;
  let readyToExitRoundaboutHub = false;
  for (let r = 0; r < map.roundabouts.length; r++) {
    const rb = map.roundabouts[r];
    const dToHub = Math.hypot(x - rb.cx, y - rb.cy);
    const edgeDist = Math.max(0, dToHub - rb.outerRadius);
    if (dToHub < rb.outerRadius + 185) {
      if (nearRoundaboutDist === null || edgeDist < nearRoundaboutDist) {
        nearRoundaboutDist = edgeDist;
      }
    }
    const detectRadius = rb.outerRadius + (isHeavy ? 60 : 38);
    if (dToHub < detectRadius) {
      // Determine desired exit arm angle (if toNode is the roundabout hub, use nextNode; else toNode)
      const toIsHub = Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) < 60;
      const exitNode = toIsHub ? nextNode : toNode;
      const radialA = Math.atan2(y - rb.cy, x - rb.cx);
      let alignedWithExit = false;
      if (exitNode && Math.hypot(exitNode.x - rb.cx, exitNode.y - rb.cy) > rb.outerRadius) {
        const exitArmA = Math.atan2(exitNode.y - rb.cy, exitNode.x - rb.cx);
        let cwDelta = exitArmA - radialA;
        while (cwDelta < -Math.PI) cwDelta += Math.PI * 2;
        while (cwDelta > Math.PI) cwDelta -= Math.PI * 2;
        // Release smoothly onto the exit left-hand lane once within the exit quadrant
        if (cwDelta >= -0.25 && cwDelta <= 0.72 && dToHub >= rb.innerRadius + 30) {
          alignedWithExit = true;
          if (toIsHub) {
            readyToExitRoundaboutHub = true;
            // Aim straight down the exit arm's UK left-hand lane (NEVER back toward the roundabout hub!)
            const exitNorm = getUkLeftLaneNormal(rb.cx, rb.cy, exitNode.x, exitNode.y);
            const exitLaneOff = getRoadLeftLaneOffset(toNode, exitNode) + lateralBias;
            const aimOut = rb.outerRadius + 95;
            targetX = rb.cx + exitNorm.nx * exitLaneOff + exitNorm.fx * aimOut;
            targetY = rb.cy + exitNorm.ny * exitLaneOff + exitNorm.fy * aimOut;
          }
        }
      }
      if (!alignedWithExit) {
        const minR = getRoundaboutOrbitRadius(kind, rb.innerRadius);
        const orbitR = minR + (isHeavy ? 20 : 14);
        const cwArc = isHeavy ? 0.44 : 0.56;
        targetX = rb.cx + Math.cos(radialA + cwArc) * orbitR;
        targetY = rb.cy + Math.sin(radialA + cwArc) * orbitR;
      }
    }
  }

  return {
    targetX,
    targetY,
    lookaheadDist,
    distToNode,
    upcomingTurnRad,
    nearRoundaboutDist,
    laneOffset: baseLaneOffset,
    nx,
    ny,
    readyToExitRoundaboutHub,
  };
}

/**
 * Predictive corner & roundabout braking:
 * Slows AI vehicles smoothly down to ~12–16 mph (63–84 px/s) approaching sharp turns
 * or roundabouts, then allows full acceleration on straightaways.
 */
export function computePredictiveCornerSpeed(params: {
  maxSpeed: number;
  upcomingTurnRad: number;
  distToNode: number;
  nearRoundaboutDist: number | null;
  kind: TrafficVehicleKind;
}): number {
  const { maxSpeed, upcomingTurnRad, distToNode, nearRoundaboutDist, kind } = params;
  const isHeavy = kind === 'double_decker_bus' || kind === 'box_truck';
  const cornerTarget =
    isHeavy
      ? CORNER_BRAKE_MIN_SPEED_PX + 2 // ~12.4 mph (65 px/s)
      : kind === 'moped'
      ? CORNER_BRAKE_MAX_SPEED_PX // ~16.0 mph (84 px/s)
      : 76; // ~14.4 mph (76 px/s)

  let cap = maxSpeed;

  // Sharp upcoming corner (e.g. 90-degree junction turn): brake smoothly within 245px
  if (upcomingTurnRad > 0.55 && distToNode < 245) {
    const severity = Math.min(1, (upcomingTurnRad - 0.55) / (Math.PI * 0.5 - 0.55));
    const proximity = 1 - Math.max(0, Math.min(1, (distToNode - 105) / 140));
    const blend = severity * proximity;
    const cornerCap = maxSpeed + (cornerTarget - maxSpeed) * blend;
    cap = Math.min(cap, cornerCap);
  }

  // Roundabout approach & orbit: brake smoothly to ~12–15 mph
  if (nearRoundaboutDist !== null && nearRoundaboutDist < 175) {
    const rbTarget = isHeavy ? CORNER_BRAKE_MIN_SPEED_PX : 74;
    const proximity = 1 - Math.max(0, Math.min(1, nearRoundaboutDist / 175));
    const rbCap = maxSpeed + (rbTarget - maxSpeed) * proximity;
    cap = Math.min(cap, rbCap);
  }

  return Math.max(CORNER_BRAKE_MIN_SPEED_PX, cap);
}

/**
 * Computes the world lane waypoint for a traffic vehicle traveling from `fromNode` to `toNode`
 * at parameter `t` (0..1), neatly offset onto the UK left-hand side of the road and
 * curving clockwise around central roundabout islands!
 */
export function getLanePosition(
  fromNode: TrafficNode,
  toNode: TrafficNode,
  t: number,
  map: MapData,
  kind: TrafficVehicleKind = 'hatchback'
): { x: number; y: number; angle: number } {
  const { nx, ny, fx, fy } = getUkLeftLaneNormal(fromNode.x, fromNode.y, toNode.x, toNode.y);
  const laneOff = getRoadLeftLaneOffset(fromNode, toNode);
  let x = fromNode.x + (toNode.x - fromNode.x) * t + nx * laneOff;
  let y = fromNode.y + (toNode.y - fromNode.y) * t + ny * laneOff;

  // Gently curve clockwise outside any roundabout central island so traffic never clips the hub!
  for (const rb of map.roundabouts) {
    const dx = x - rb.cx;
    const dy = y - rb.cy;
    const dist = Math.hypot(dx, dy);
    const minOrbit = getRoundaboutOrbitRadius(kind, rb.innerRadius);
    if (dist < minOrbit && dist > 0.001) {
      x = rb.cx + (dx / dist) * minOrbit;
      y = rb.cy + (dy / dist) * minOrbit;
    }
  }

  return { x, y, angle: Math.atan2(fy, fx) };
}

/**
 * Recycles a stalled or border-adjacent AI traffic vehicle onto a clean interior road edge
 * (strictly inside the >=500px perimeter ring road, ~1100..2200px from camera).
 */
export function recycleTrafficVehicleToInterior(
  v: TrafficVehicle,
  traffic: TrafficVehicle[],
  map: MapData,
  camX: number,
  camY: number,
  simTime: number,
  allowNearCamera = false
): boolean {
  const nodes = map.trafficNodes;
  const nodeCols = map.gridCols + 1;
  const nodeRows = map.gridRows + 1;
  if (nodes.length !== nodeCols * nodeRows) return false;

  const camC = Math.max(1, Math.min(map.gridCols - 1, Math.round(camX / map.blockSize)));
  const camR = Math.max(1, Math.min(map.gridRows - 1, Math.round(camY / map.blockSize)));
  const ringOffsets: Array<[number, number]> = [
    [-2, -1], [-2, 0], [-2, 1],
    [2, -1], [2, 0], [2, 1],
    [-1, -2], [0, -2], [1, -2],
    [-1, 2], [0, 2], [1, 2],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];

  const baseIdx = Math.abs(v.id + Math.floor(simTime * 5));
  for (let attempt = 0; attempt < ringOffsets.length; attempt++) {
    const pick = ringOffsets[(baseIdx + attempt) % ringOffsets.length];
    const rr = Math.max(1, Math.min(map.gridRows - 1, camR + pick[0]));
    const rc = Math.max(1, Math.min(map.gridCols - 1, camC + pick[1]));
    const rFrom = nodes[rr * nodeCols + rc];
    if (!isSafeInteriorTrafficNode(rFrom, map.worldSize)) continue;
    const safeNeighbors = rFrom.neighbors.filter((nid) =>
      isSafeInteriorTrafficNode(nodes[nid], map.worldSize)
    );
    if (safeNeighbors.length === 0) continue;
    const nextId = safeNeighbors[(v.id + rr + rc + attempt) % safeNeighbors.length];
    const rTo = nodes[nextId];
    if (!rTo) continue;

    const rPos = getLanePosition(rFrom, rTo, 0.35, map);
    if (isWithinBorderDespawnZone(rPos.x, rPos.y, map.worldSize)) continue;
    const dNew = Math.hypot(rPos.x - camX, rPos.y - camY);
    if (!allowNearCamera && dNew < 980) continue;
    const clearOthers = !traffic.some(
      (o) => o.id !== v.id && Math.hypot(o.x - rPos.x, o.y - rPos.y) < 175
    );
    if (!clearOthers) continue;

    v.fromNodeId = rFrom.id;
    v.toNodeId = rTo.id;
    v.nextNodeId = pickNextTrafficNode(rTo, rFrom.id, nodes, v.kind, v.id + Math.floor(simTime * 11));
    v.x = rPos.x;
    v.y = rPos.y;
    v.angle = rPos.angle;
    v.angularVel = 0;
    v.speed = v.maxSpeed * 0.72;
    v.vx = Math.cos(rPos.angle) * v.speed;
    v.vy = Math.sin(rPos.angle) * v.speed;
    v.stoppedTimer = 0;
    v.stuckWatchdog = 0;
    v.stuckTimer = 0;
    v.reverseRecoveryTimer = 0;
    v.reverseSteerDir = 0;
    v.waitingAtRedLight = false;
    v.panicTimer = 0;
    v.crashedTimer = 0;
    v.abandoned = false;
    v.hp = v.maxHp;
    v.smashDamage = createEmptySmashDamage();
    v.riderEjected = false;
    v.riderFallTimer = 0;
    v.riderShoutText = undefined;
    return true;
  }

  return false;
}

/**
 * Spawns smart AI civilian vehicles distributed around the 24,000x24,000 UK road grid
 * (strictly inside the >=500px perimeter ring road, concentrated near Crow Heath High Street at startup).
 */
export function spawnInitialTraffic(map: MapData, count = 32): TrafficVehicle[] {
  const vehicles: TrafficVehicle[] = [];
  const nodes = map.trafficNodes;
  if (nodes.length < 2) return vehicles;

  const roster: TrafficVehicleKind[] = [
    'double_decker_bus',
    'double_decker_bus',
    'double_decker_bus',
    'double_decker_bus',
    'box_truck',
    'box_truck',
    'box_truck',
    'delivery_van',
    'delivery_van',
    'delivery_van',
    'delivery_van',
    'blackcab',
    'blackcab',
    'blackcab',
    'blackcab',
    'saloon',
    'saloon',
    'saloon',
    'saloon',
    'hatchback',
    'hatchback',
    'hatchback',
    'hatchback',
    'moped',
    'moped',
    'moped',
    'moped',
    'moped',
  ];

  // Collect directed safe interior road edges (>= 500px inside world borders!)
  const nearEdges: Array<{ from: TrafficNode; to: TrafficNode; isBus: boolean }> = [];
  const allEdges: Array<{ from: TrafficNode; to: TrafficNode; isBus: boolean }> = [];
  for (const from of nodes) {
    if (!isSafeInteriorTrafficNode(from, map.worldSize)) continue;
    const nearSpawn =
      Math.abs(from.x - map.spawn.x) <= 3400 && Math.abs(from.y - map.spawn.y) <= 3400;
    for (const nId of from.neighbors) {
      const to = nodes[nId];
      if (!isSafeInteriorTrafficNode(to, map.worldSize)) continue;
      const e = {
        from,
        to,
        isBus: !!(from.isBusRoute && to.isBusRoute),
      };
      allEdges.push(e);
      if (nearSpawn) nearEdges.push(e);
    }
  }

  const activeEdges = nearEdges.length >= 16 ? nearEdges : allEdges;
  const busEdges = activeEdges.filter((e) => e.isBus);
  let nextId = 1;

  // Showcase opening UK left-hand traffic right along Crow Heath High Street (row=12, y=12098)
  const findEdge = (fx: number, fy: number, tx: number, ty: number) =>
    allEdges.find(
      (e) =>
        Math.abs(e.from.x - fx) < 25 &&
        Math.abs(e.from.y - fy) < 25 &&
        Math.abs(e.to.x - tx) < 25 &&
        Math.abs(e.to.y - ty) < 25
    );
  const featuredStarts: Array<{
    edge: { from: TrafficNode; to: TrafficNode; isBus: boolean } | undefined;
    t: number;
    kind: TrafficVehicleKind;
    royalMail?: boolean;
  }> = [
    { edge: findEdge(12098, 12098, 11068, 12098), t: 0.28, kind: 'double_decker_bus' },
    { edge: findEdge(10068, 12098, 11068, 12098), t: 0.72, kind: 'blackcab' },
    { edge: findEdge(12098, 12098, 13068, 12098), t: 0.26, kind: 'delivery_van', royalMail: true },
    { edge: findEdge(12098, 11068, 12098, 12098), t: 0.45, kind: 'double_decker_bus' },
    { edge: findEdge(11068, 12098, 12098, 12098), t: 0.68, kind: 'delivery_van', royalMail: true },
    { edge: findEdge(12098, 12098, 12098, 11068), t: 0.24, kind: 'moped' },
  ];

  for (let i = 0; i < count; i++) {
    const featured = count >= 6 ? featuredStarts[i] : undefined;
    const kind = featured?.kind ?? roster[i % roster.length];
    const pool = kind === 'double_decker_bus' && busEdges.length > 0 ? busEdges : activeEdges;
    let chosen = featured?.edge ?? pool[(i * 7 + 3) % pool.length];
    let t = featured?.edge ? featured.t : 0.25 + ((i * 37) % 55) / 100;
    let pos = getLanePosition(chosen.from, chosen.to, t, map);

    if (!featured?.edge) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const tooCloseToSpawn = Math.hypot(pos.x - map.spawn.x, pos.y - map.spawn.y) < 260;
        const tooCloseToOther = vehicles.some((v) => Math.hypot(v.x - pos.x, v.y - pos.y) < 190);
        if (!tooCloseToSpawn && !tooCloseToOther) break;
        chosen = pool[(i * 7 + 3 + attempt * 5) % pool.length];
        t = 0.2 + ((i * 29 + attempt * 17) % 60) / 100;
        pos = getLanePosition(chosen.from, chosen.to, t, map);
      }
    }

    const spec = TRAFFIC_VEHICLE_SPECS[kind];
    let bodyColor = spec.bodyColor;
    let roofColor = spec.roofColor;
    const isRoyalMail =
      kind === 'delivery_van' && (Boolean(featured?.royalMail) || i % 2 === 0);
    if (isRoyalMail) {
      bodyColor = '#dc2626';
      roofColor = '#b91c1c';
    } else if (kind === 'hatchback') {
      [bodyColor, roofColor] = HATCH_PALETTE[i % HATCH_PALETTE.length];
    } else if (kind === 'saloon') {
      [bodyColor, roofColor] = SALOON_PALETTE[i % SALOON_PALETTE.length];
    } else if (kind === 'moped') {
      [bodyColor, roofColor] = MOPED_PALETTE[i % MOPED_PALETTE.length];
    }

    const isRecklessMoped = kind === 'moped' && i % 4 === 0;
    const cruiseSpeed =
      kind === 'double_decker_bus'
        ? 155
        : kind === 'box_truck'
        ? 165
        : kind === 'delivery_van'
        ? 195
        : kind === 'blackcab'
        ? 215
        : kind === 'moped'
        ? isRecklessMoped
          ? 275
          : 222
        : 205 + (i % 4) * 14;

    vehicles.push({
      id: nextId++,
      kind,
      x: pos.x,
      y: pos.y,
      vx: Math.cos(pos.angle) * cruiseSpeed * 0.5,
      vy: Math.sin(pos.angle) * cruiseSpeed * 0.5,
      angle: pos.angle,
      steerAngle: 0,
      speed: cruiseSpeed * 0.5,
      targetSpeed: cruiseSpeed,
      maxSpeed: cruiseSpeed,
      width: spec.width,
      length: spec.length,
      collisionRadius: spec.collisionRadius,
      bodyColor,
      roofColor,
      busRoute: kind === 'double_decker_bus' ? BUS_ROUTES[i % BUS_ROUTES.length] : undefined,
      isRoyalMail: isRoyalMail || undefined,
      isRecklessMoped: kind === 'moped' ? isRecklessMoped : undefined,
      weavePhase: kind === 'moped' ? i * 1.37 : undefined,
      overtakeOffset: 0,
      overtakeTimer: 0,
      overtakeDir: 0,
      fromNodeId: chosen.from.id,
      toNodeId: chosen.to.id,
      nextNodeId: pickNextTrafficNode(chosen.to, chosen.from.id, nodes, kind, nextId * 19 + i),
      angularVel: 0,
      stuckTimer: 0,
      reverseRecoveryTimer: 0,
      reverseSteerDir: 0,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      hitFlashTimer: 0,
      stoppedTimer: 0,
      stuckWatchdog: 0,
      waitingAtRedLight: false,
      abandoned: false,
    });
  }

  return vehicles;
}

/**
 * Checks whether Devon (on foot) is close enough to hijack a stopped or slow AI traffic vehicle.
 */
export function findHijackableTrafficVehicle(
  devonX: number,
  devonY: number,
  traffic: TrafficVehicle[]
): TrafficVehicle | null {
  let best: TrafficVehicle | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < traffic.length; i++) {
    const tv = traffic[i];
    if (tv.hp <= 0) continue;
    const reach = HIJACK_RADIUS + tv.collisionRadius * 0.65;
    const d = Math.hypot(tv.x - devonX, tv.y - devonY);
    if (d <= reach && tv.speed <= HIJACK_MAX_SPEED && d < bestDist) {
      bestDist = d;
      best = tv;
    }
  }
  return best;
}

/**
 * Picks the next intersection neighbor cleanly (preferring straight or 90-degree turns along
 * the safe interior road graph & continuous Perimeter Ring Road, never turning into border walls!).
 */
export function pickNextTrafficNode(
  currentNode: TrafficNode,
  prevNodeId: number,
  allNodes: TrafficNode[],
  kind: TrafficVehicleKind,
  seed: number
): number {
  const safeAll = currentNode.neighbors.filter((n) => !allNodes[n]?.isBorderEdge);
  const basePool = safeAll.length > 0 ? safeAll : currentNode.neighbors;
  const candidates = basePool.filter((n) => n !== prevNodeId);
  if (candidates.length === 0) return basePool[0] ?? prevNodeId;

  if (kind === 'double_decker_bus') {
    const busChoices = candidates.filter((n) => allNodes[n]?.isBusRoute);
    if (busChoices.length > 0) {
      return busChoices[Math.abs(seed) % busChoices.length];
    }
  }

  return candidates[Math.abs(seed) % candidates.length];
}

export interface TrafficObstacle {
  x: number;
  y: number;
  radius: number;
  speed?: number;
  stopped?: boolean;
  isPedestrian?: boolean;
}

export interface TrafficCrashEvent {
  x: number;
  y: number;
  intensity: number;
  roadRageHorn?: boolean;
  vehicleAId?: number;
  vehicleBId?: number;
  impactSpeed?: number;
}

export interface EmergencyYieldVehicle {
  x: number;
  y: number;
  angle: number;
  speed: number;
}

const MOPED_CRASH_SHOUTS = [
  'OI! MY PED!!',
  'ARE YOU MAD?!',
  'UGH—MY LEG!',
  'WATCH THE ROAD!!',
  'YOU SMASHED MY BIKE!',
];

/**
 * Knocks an AI traffic moped rider off onto the tarmac, sending rider & tipped moped skidding separately.
 */
export function ejectTrafficMopedRider(
  v: TrafficVehicle,
  pushNx: number,
  pushNy: number,
  closingSpeed: number,
  contactX: number,
  contactY: number
): boolean {
  if (v.kind !== 'moped' || v.riderEjected) return false;
  const fall = evaluateBikeCrashFallOff({
    bikeSpeedPx: v.speed,
    closingSpeedPx: Math.max(closingSpeed, 110),
    isStruckByCar: true,
    riderAngle: v.angle,
    riderVx: v.vx,
    riderVy: v.vy,
    pushNormalX: pushNx,
    pushNormalY: pushNy,
  });
  if (!fall.fallOff) return false;

  v.riderEjected = true;
  v.riderFallTimer = 10.5;
  v.riderFallX = v.x + pushNx * 8;
  v.riderFallY = v.y + pushNy * 8;
  v.riderFallVx = fall.launchVx;
  v.riderFallVy = fall.launchVy;
  v.riderFallAngle = Math.atan2(fall.launchVy, fall.launchVx);
  v.riderShoutText = MOPED_CRASH_SHOUTS[v.id % MOPED_CRASH_SHOUTS.length];
  v.roadRageText = undefined;
  v.roadRageTimer = 0;

  v.vx = fall.bikeSkidVx;
  v.vy = fall.bikeSkidVy;
  v.speed = Math.hypot(v.vx, v.vy);
  v.spinVel = fall.bikeTipDir * (3.6 + Math.min(3.0, closingSpeed * 0.01));
  v.crashedTimer = Math.max(v.crashedTimer ?? 0, 10.5);
  v.abandoned = true;

  const smashRes = applyDirectionalSmashDamage(
    v.smashDamage,
    v.angle,
    contactX - v.x,
    contactY - v.y,
    Math.min(1, Math.max(0.32, closingSpeed / 240)),
    { isBike: true, length: v.length, width: v.width }
  );
  smashRes.damage.tippedOnSide = true;
  smashRes.damage.tippedSideDir = fall.bikeTipDir;
  v.smashDamage = smashRes.damage;
  return true;
}

const recentTrafficPairCrashTime = new Map<string, number>();
let lastTrafficStepSimTime = -1;

/**
 * Advances all smart AI traffic vehicles along the UK left-hand road graph.
 * Includes:
 * - Solid building/wall/pier collision resolution on ALL active, panicked, crashed, and abandoned AI vehicles
 * - Forward left/center/right obstacle look-ahead wall sensors
 * - Real pairwise mass-weighted car-to-car collision & knockback with HP damage and road-rage shouts
 * - Emergency ambulance yielding (nearby traffic pulls aside to clear the lane)
 * - Continuous Perimeter Ring-Road routing (>= 500px inside map boundaries)
 * - Immediate off-screen border despawn/recycle within 350px of any map edge
 * - 2.5-second anti-freeze stuck watchdog (unsticks or recycles stalled cars not waiting at a red light)
 */
export function stepTrafficSystem(
  traffic: TrafficVehicle[],
  map: MapData,
  obstacles: TrafficObstacle[],
  devonOnFoot: { x: number; y: number } | null,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  dt: number,
  simTime: number,
  emergencyAmbulances: EmergencyYieldVehicle[] = []
): TrafficCrashEvent[] {
  const crashes: TrafficCrashEvent[] = [];
  const nodes = map.trafficNodes;
  const viaductPiers = getViaductPierRects(map.viaduct, map.worldSize);
  const activeHalfW = viewW * 0.5 + 360;
  const activeHalfH = viewH * 0.5 + 360;

  for (let i = 0; i < traffic.length; i++) {
    const v = traffic[i];
    if (v.hitFlashTimer > 0) v.hitFlashTimer = Math.max(0, v.hitFlashTimer - dt);
    if ((v.roadRageTimer ?? 0) > 0) v.roadRageTimer = Math.max(0, (v.roadRageTimer ?? 0) - dt);
    if ((v.hornCooldown ?? 0) > 0) v.hornCooldown = Math.max(0, (v.hornCooldown ?? 0) - dt);

    const nearCamera =
      Math.abs(v.x - camX) <= activeHalfW && Math.abs(v.y - camY) <= activeHalfH;

    // 1. IMMEDIATE OFF-SCREEN BORDER DESPAWN / RECYCLE (within 350px of any world edge!)
    if (!nearCamera && isWithinBorderDespawnZone(v.x, v.y, map.worldSize)) {
      if (recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, false)) {
        continue;
      }
      // Fallback: snap directly onto nearest safe interior node so it never freezes near a border
      const safeNode = nodes.find((n) => isSafeInteriorTrafficNode(n, map.worldSize));
      if (safeNode && safeNode.neighbors.length > 0) {
        const nextNode = nodes[safeNode.neighbors[0]];
        if (nextNode) {
          const p = getLanePosition(safeNode, nextNode, 0.35, map);
          v.fromNodeId = safeNode.id;
          v.toNodeId = nextNode.id;
          v.x = p.x;
          v.y = p.y;
          v.angle = p.angle;
          v.speed = v.maxSpeed * 0.7;
          v.vx = Math.cos(p.angle) * v.speed;
          v.vy = Math.sin(p.angle) * v.speed;
          v.stuckWatchdog = 0;
          continue;
        }
      }
    }

    // Knocked-off AI traffic moped & fallen rider tumbling on tarmac
    if (v.riderEjected) {
      v.riderFallTimer = Math.max(0, (v.riderFallTimer ?? 0) - dt);
      // Slide & spin the tipped-over moped to a halt
      v.vx *= Math.exp(-4.2 * dt);
      v.vy *= Math.exp(-4.2 * dt);
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      if (v.spinVel) {
        v.angle += v.spinVel * dt;
        v.spinVel *= Math.exp(-4.5 * dt);
      }
      resolveVehicleWallCollision(v, map, viaductPiers);
      v.speed = Math.hypot(v.vx, v.vy);

      // Slide the knocked-off rider separately across the tarmac
      if (typeof v.riderFallX === 'number' && typeof v.riderFallY === 'number') {
        v.riderFallVx = (v.riderFallVx ?? 0) * Math.exp(-4.8 * dt);
        v.riderFallVy = (v.riderFallVy ?? 0) * Math.exp(-4.8 * dt);
        v.riderFallX += v.riderFallVx * dt;
        v.riderFallY += v.riderFallVy * dt;
      }

      if ((v.riderFallTimer ?? 0) <= 0 && !nearCamera) {
        recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, false);
      }
      continue;
    }

    // Crashed / tire-blown spinout wreckage (blinking hazards, sliding to a smoky halt)
    if ((v.crashedTimer ?? 0) > 0) {
      v.crashedTimer = Math.max(0, (v.crashedTimer ?? 0) - dt);
      v.vx *= Math.exp(-3.4 * dt);
      v.vy *= Math.exp(-3.4 * dt);
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      if (v.spinVel) {
        v.angle += v.spinVel * dt;
        v.spinVel *= Math.exp(-3.8 * dt);
      }
      resolveVehicleWallCollision(v, map, viaductPiers);
      v.speed = Math.hypot(v.vx, v.vy);
      if (v.crashedTimer <= 0 && v.hp > 0 && !v.abandoned) {
        v.spinVel = 0;
      }
      continue;
    }

    if ((v.incidentLockTimer ?? 0) > 0) {
      v.incidentLockTimer = Math.max(0, (v.incidentLockTimer ?? 0) - dt);
      v.vx *= Math.exp(-7 * dt);
      v.vy *= Math.exp(-7 * dt);
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      v.speed = Math.hypot(v.vx, v.vy);
      v.stuckWatchdog = 0;
      v.waitingAtRedLight = true;
      continue;
    }
    if ((v.checkingPedTimer ?? 0) > 0) {
      v.checkingPedTimer = Math.max(0, (v.checkingPedTimer ?? 0) - dt);
      v.vx *= Math.exp(-7 * dt);
      v.vy *= Math.exp(-7 * dt);
      v.speed = 0;
      v.stuckWatchdog = 0;
      v.waitingAtRedLight = true;
      continue;
    }
    if ((v.hitAndRunTimer ?? 0) > 0) {
      v.hitAndRunTimer = Math.max(0, (v.hitAndRunTimer ?? 0) - dt);
    }

    if (v.abandoned || v.hp <= 0) {
      const brakeDecay = v.hp <= 0 ? Math.exp(-6.6 * dt) : Math.exp(-5.4 * dt);
      v.vx *= brakeDecay;
      v.vy *= brakeDecay;
      if (Math.hypot(v.vx, v.vy) < 8) {
        v.vx = 0;
        v.vy = 0;
      }
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      v.spinVel = 0;
      v.steerAngle = (v.steerAngle ?? 0) * Math.exp(-10 * dt);
      resolveVehicleWallCollision(v, map, viaductPiers);
      v.speed = Math.hypot(v.vx, v.vy);
      continue;
    }

    // Panicked civilian driver after nearby gunfire: wild swerving that causes real pileups & crashes!
    if ((v.panicTimer ?? 0) > 0) {
      v.panicTimer = Math.max(0, (v.panicTimer ?? 0) - dt);
      const swerve = (v.panicSteer ?? 0.5) * (1.25 + Math.sin(simTime * 8 + v.id) * 0.45);
      v.angle += swerve * 2.1 * dt;
      v.steerAngle = Math.max(-0.46, Math.min(0.46, swerve));
      v.speed = Math.min(v.maxSpeed * 1.45, Math.max(150, v.speed + 240 * dt));
      v.vx = Math.cos(v.angle) * v.speed;
      v.vy = Math.sin(v.angle) * v.speed;
      v.x += v.vx * dt;
      v.y += v.vy * dt;

      // Check panicked car smashing into another traffic car -> multi-car crash!
      for (let j = 0; j < traffic.length; j++) {
        if (i === j) continue;
        const other = traffic[j];
        const dx = v.x - other.x;
        const dy = v.y - other.y;
        const minDist = v.collisionRadius + other.collisionRadius;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const ov = minDist - dist;
          v.x += nx * ov * 0.55;
          v.y += ny * ov * 0.55;
          other.x -= nx * ov * 0.45;
          other.y -= ny * ov * 0.45;

          v.crashedTimer = 11;
          v.panicTimer = 0;
          v.spinVel = (v.id % 2 === 0 ? 1 : -1) * 3.8;
          v.hitFlashTimer = 0.14;
          v.hp = Math.max(10, v.hp - 36);
          v.vx = nx * 130;
          v.vy = ny * 130;

          other.crashedTimer = 11;
          other.panicTimer = 0;
          other.spinVel = (other.id % 2 === 0 ? -1 : 1) * 3.2;
          other.hitFlashTimer = 0.14;
          other.hp = Math.max(10, other.hp - 36);
          other.vx = -nx * 135;
          other.vy = -ny * 135;

          const cx = (v.x + other.x) * 0.5;
          const cy = (v.y + other.y) * 0.5;
          v.smashDamage = applyDirectionalSmashDamage(
            v.smashDamage,
            v.angle,
            cx - v.x,
            cy - v.y,
            0.78,
            { isBike: v.kind === 'moped', length: v.length, width: v.width }
          ).damage;
          other.smashDamage = applyDirectionalSmashDamage(
            other.smashDamage,
            other.angle,
            cx - other.x,
            cy - other.y,
            0.78,
            { isBike: other.kind === 'moped', length: other.length, width: other.width }
          ).damage;
          if (v.kind === 'moped' && !v.riderEjected) {
            ejectTrafficMopedRider(v, nx, ny, 220, cx, cy);
          }
          if (other.kind === 'moped' && !other.riderEjected) {
            ejectTrafficMopedRider(other, -nx, -ny, 220, cx, cy);
          }

          crashes.push({
            x: cx,
            y: cy,
            intensity: 0.85,
            roadRageHorn: true,
            vehicleAId: v.id,
            vehicleBId: other.id,
            impactSpeed: Math.max(120, Math.hypot(v.vx - other.vx, v.vy - other.vy)),
          });
          break;
        }
      }

      // Solid multi-circle wall resolution for panicked vehicles (never clip through walls!)
      const panicWall = resolveVehicleWallCollision(v, map, viaductPiers);
      if (panicWall.hitWall) {
        v.crashedTimer = 12;
        v.panicTimer = 0;
        v.spinVel = (v.id % 2 === 0 ? 1 : -1) * 3.1;
        v.hitFlashTimer = 0.14;
        v.hp = Math.max(10, v.hp - 36);
        v.smashDamage = applyDirectionalSmashDamage(
          v.smashDamage,
          v.angle,
          panicWall.contactX - v.x,
          panicWall.contactY - v.y,
          Math.max(0.52, panicWall.impactStrength),
          { isBike: v.kind === 'moped', length: v.length, width: v.width }
        ).damage;
        if (v.kind === 'moped' && !v.riderEjected) {
          ejectTrafficMopedRider(v, panicWall.pushNx, panicWall.pushNy, 195, panicWall.contactX, panicWall.contactY);
        }
        crashes.push({ x: v.x, y: v.y, intensity: Math.max(0.5, panicWall.impactStrength) });
      }

      v.x = Math.max(AI_BORDER_DESPAWN_MARGIN, Math.min(map.worldSize - AI_BORDER_DESPAWN_MARGIN, v.x));
      v.y = Math.max(AI_BORDER_DESPAWN_MARGIN, Math.min(map.worldSize - AI_BORDER_DESPAWN_MARGIN, v.y));
      continue;
    }

    // Seamless off-screen traffic recycling across the massive 24,000x24,000 world
    const distFromCam = Math.hypot(v.x - camX, v.y - camY);
    if (distFromCam > 2750) {
      if (recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, false)) {
        continue;
      }
    }

    // Legitimate Bus Stop pickup hold: keep double-decker bus straight & stopped in its lane (never reverse-spin!)
    if ((v.busStopPauseTimer ?? 0) > 0) {
      v.busStopPauseTimer = Math.max(0, (v.busStopPauseTimer ?? 0) - dt);
      v.speed *= Math.exp(-8 * dt);
      v.vx = Math.cos(v.angle) * v.speed;
      v.vy = Math.sin(v.angle) * v.speed;
      v.angularVel = 0;
      v.waitingAtRedLight = true;
      v.stuckTimer = 0;
      v.stuckWatchdog = 0;
      v.reverseRecoveryTimer = 0;
      continue;
    }

    // Automatic Reverse-and-Turn Unstuck Recovery: reverse gently at -8 mph (-42 px/s) for 1.2s,
    // checking rear clearance so cars NEVER reverse blindly into queued cars or spin 95° sideways!
    if ((v.reverseRecoveryTimer ?? 0) > 0) {
      v.reverseRecoveryTimer = Math.max(0, (v.reverseRecoveryTimer ?? 0) - dt);
      const revDir = (v.reverseSteerDir ?? 1) || 1;
      const rCos = Math.cos(v.angle);
      const rSin = Math.sin(v.angle);
      let rearBlocked = false;
      for (let j = 0; j < traffic.length; j++) {
        if (i === j) continue;
        const o = traffic[j];
        const odx = o.x - v.x;
        const ody = o.y - v.y;
        const maxR = v.length * 0.5 + o.length * 0.5 + 32;
        if (Math.abs(odx) > maxR || Math.abs(ody) > maxR) continue;
        const fwd = odx * rCos + ody * rSin;
        const lat = Math.abs(-odx * rSin + ody * rCos);
        if (fwd < -4 && fwd > -maxR && lat < (v.width + o.width) * 0.58 + 6) {
          rearBlocked = true;
          break;
        }
      }
      if (rearBlocked) {
        v.speed *= Math.exp(-10 * dt);
        v.angularVel = 0;
      } else {
        const targetRevSpeed = AI_REVERSE_RECOVERY_SPEED_PX;
        v.speed = v.speed + (targetRevSpeed - v.speed) * Math.min(1, dt * 6.5);
        v.angularVel = revDir * 0.62;
        v.angle += v.angularVel * dt;
      }
      v.steerAngle = Math.max(-0.44, Math.min(0.44, -revDir * 0.36));
      v.vx = Math.cos(v.angle) * v.speed;
      v.vy = Math.sin(v.angle) * v.speed;
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      resolveVehicleWallCollision(v, map, viaductPiers);
      v.stuckTimer = 0;
      v.stuckWatchdog = 0;
      if (v.reverseRecoveryTimer <= 0) {
        // Finished reversing cleanly -> pull forward smoothly back into lane!
        v.angularVel = 0;
        v.speed = Math.max(22, v.maxSpeed * 0.22);
      }
      v.x = Math.max(AI_BORDER_DESPAWN_MARGIN, Math.min(map.worldSize - AI_BORDER_DESPAWN_MARGIN, v.x));
      v.y = Math.max(AI_BORDER_DESPAWN_MARGIN, Math.min(map.worldSize - AI_BORDER_DESPAWN_MARGIN, v.y));
      continue;
    }

    let fromNode = nodes[v.fromNodeId];
    let toNode = nodes[v.toNodeId];
    // Guard against any legacy/border-edge target node: redirect immediately inward onto safe perimeter ring!
    if (!fromNode || !toNode || toNode.isBorderEdge) {
      if (fromNode && !fromNode.isBorderEdge) {
        v.toNodeId = pickNextTrafficNode(fromNode, v.fromNodeId, nodes, v.kind, v.id + Math.floor(simTime * 7));
        toNode = nodes[v.toNodeId];
        if (toNode) {
          v.nextNodeId = pickNextTrafficNode(toNode, v.fromNodeId, nodes, v.kind, v.id + toNode.id * 17);
        }
      } else {
        recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, !nearCamera);
        continue;
      }
    }
    if (!fromNode || !toNode) continue;

    // Ensure a valid pre-planned nextNodeId for smooth 140–180px corner spline lookahead & predictive braking
    let nextNode = v.nextNodeId !== undefined ? nodes[v.nextNodeId] : undefined;
    if (!nextNode || nextNode.id === v.fromNodeId || nextNode.id === v.toNodeId || nextNode.isBorderEdge) {
      const seed = Math.floor(simTime * 13 + v.id * 31 + toNode.id * 17);
      v.nextNodeId = pickNextTrafficNode(toNode, v.fromNodeId, nodes, v.kind, seed);
      nextNode = nodes[v.nextNodeId];
    }

    const isMoped = v.kind === 'moped';
    const isHeavy = v.kind === 'double_decker_bus' || v.kind === 'box_truck';
    if (isMoped) {
      v.weavePhase = (v.weavePhase ?? 0) + dt * (v.isRecklessMoped ? 3.4 : 2.1);
    }

    // Decay smooth overtaking lane offset once clear of stopped/crashed/double-parked vehicles
    if ((v.overtakeTimer ?? 0) > 0) {
      v.overtakeTimer = Math.max(0, (v.overtakeTimer ?? 0) - dt);
      const targetOff = (v.overtakeDir ?? 1) * (isMoped ? 28 : isHeavy ? 34 : 44);
      v.overtakeOffset = (v.overtakeOffset ?? 0) + (targetOff - (v.overtakeOffset ?? 0)) * Math.min(1, dt * 4.2);
    } else if (Math.abs(v.overtakeOffset ?? 0) > 0.5) {
      v.overtakeOffset = (v.overtakeOffset ?? 0) * Math.exp(-3.2 * dt);
    } else {
      v.overtakeOffset = 0;
    }

    const mopedWeave = isMoped ? Math.sin(v.weavePhase ?? 0) * (v.isRecklessMoped ? 14 : 7.5) : 0;
    const lateralBias = -(v.overtakeOffset ?? 0) + mopedWeave;

    // Smooth 140–180px lookahead steering along the UK left-hand road spline + roundabout orbit
    const spline = computeRoadSplineLookahead({
      x: v.x,
      y: v.y,
      speed: v.speed,
      fromNode,
      toNode,
      nextNode: nextNode ?? null,
      kind: v.kind,
      map,
      lateralBias,
    });
    const { nx, ny, distToNode, upcomingTurnRad, nearRoundaboutDist, laneOffset: baseLaneOffset } = spline;
    let targetX = spline.targetX;
    let targetY = spline.targetY;

    // Keep heavy buses/trucks from clipping roundabout central hubs
    if (isHeavy) {
      for (let r = 0; r < map.roundabouts.length; r++) {
        const rb = map.roundabouts[r];
        const dToHub = Math.hypot(v.x - rb.cx, v.y - rb.cy);
        const minR = getRoundaboutOrbitRadius(v.kind, rb.innerRadius);
        if (dToHub < minR - 6 && dToHub > 0.01) {
          const push = (minR - 6 - dToHub) * Math.min(1, dt * 4.5);
          v.x += ((v.x - rb.cx) / dToHub) * push;
          v.y += ((v.y - rb.cy) / dToHub) * push;
        }
      }
    }

    // Arrived at intersection OR reached roundabout exit quadrant -> advance cleanly onto pre-planned nextNodeId!
    if (distToNode < getJunctionTurnRadius(v.kind) || spline.readyToExitRoundaboutHub) {
      const prevFrom = v.fromNodeId;
      const chosenNext =
        v.nextNodeId !== undefined && nodes[v.nextNodeId] && !nodes[v.nextNodeId].isBorderEdge
          ? v.nextNodeId
          : pickNextTrafficNode(toNode, prevFrom, nodes, v.kind, Math.floor(simTime * 13 + v.id * 31 + toNode.id * 17));
      v.fromNodeId = v.toNodeId;
      v.toNodeId = chosenNext;
      const newToNode = nodes[chosenNext];
      if (newToNode) {
        v.nextNodeId = pickNextTrafficNode(
          newToNode,
          v.fromNodeId,
          nodes,
          v.kind,
          Math.floor(simTime * 17 + v.id * 37 + newToNode.id * 13)
        );
      }
    }

    const dx = targetX - v.x;
    const dy = targetY - v.y;
    let desiredAngle = Math.atan2(dy, dx);

    // Forward wall look-ahead sensor
    const wallSense = senseForwardWalls(
      v.x,
      v.y,
      v.angle,
      v.length,
      v.width,
      Math.max(0, v.speed),
      map,
      viaductPiers
    );
    if (wallSense.steerAdjust !== 0) {
      desiredAngle = v.angle + wallSense.steerAdjust * 0.85;
    }

    // Check junction traffic-light red phase WITH 1.8s all-red clearance (applies to ALL traffic so off-screen cars never T-bone!)
    // Skip traffic lights at roundabout hubs (roundabouts use UK Give-Way-To-The-Right instead!).
    const toNodeIsRoundabout = map.roundabouts.some(
      (rb) => Math.hypot(toNode.x - rb.cx, toNode.y - rb.cy) < 60
    );
    let nearRedLightDist: number | null = null;
    if (!toNodeIsRoundabout && distToNode > 48 && distToNode < 195) {
      const movingHoriz = Math.abs(toNode.x - fromNode.x) >= Math.abs(toNode.y - fromNode.y);
      const signalCycle = (simTime + (toNode.id % 4) * 3.5) % 16;
      // 0..6.2 = Horiz GREEN, 6.2..8.0 = ALL RED clearance, 8.0..14.2 = Vert GREEN, 14.2..16.0 = ALL RED clearance
      const isGreen = movingHoriz
        ? signalCycle >= 0 && signalCycle < 6.2
        : signalCycle >= 8.0 && signalCycle < 14.2;
      if (!isGreen && (v.hitAndRunTimer ?? 0) <= 0) {
        nearRedLightDist = distToNode;
      }
    }

    // Never overtake inside roundabouts, near intersections, or at red lights!
    const inNoOvertakeZone =
      nearRoundaboutDist !== null || distToNode < 215 || nearRedLightDist !== null;
    if (inNoOvertakeZone && (v.overtakeTimer ?? 0) > 0) {
      v.overtakeTimer = 0;
    }

    // 5-ray forward hazard & traffic sensors (-40°, -18°, 0°, +18°, +40°):
    // Smooth speed-matching behind slower traffic/buses + oncoming-safe passing around stationary obstacles!
    let multiRaySpeedFactor = 1.0;
    let matchedLeadSpeed: number | null = null;
    let preferredUnstuckDir: -1 | 1 = v.id % 2 === 0 ? 1 : -1;
    if (nearCamera) {
      const nearbyObs: MultiRayObstacle[] = [];
      for (let j = 0; j < traffic.length; j++) {
        if (i === j) continue;
        const other = traffic[j];
        if (Math.abs(other.x - v.x) > 260 || Math.abs(other.y - v.y) > 260) continue;
        // Only mark a traffic car as a passable stationary obstacle if it is genuinely wrecked/abandoned/locked,
        // NOT merely queuing at a red light, junction, or bus stop!
        const genuinelyDisabled =
          other.abandoned ||
          (other.crashedTimer ?? 0) > 0 ||
          (other.incidentLockTimer ?? 0) > 0 ||
          (other.checkingPedTimer ?? 0) > 0;
        nearbyObs.push({
          x: other.x,
          y: other.y,
          radius: other.collisionRadius,
          speed: other.speed,
          stopped: genuinelyDisabled,
        });
      }
      for (let k = 0; k < obstacles.length; k++) {
        const obs = obstacles[k];
        // Pedestrians on the road are handled by clean straight-ahead braking, NEVER swerving into oncoming lanes!
        if (obs.isPedestrian) continue;
        if (Math.abs(obs.x - v.x) > 250 || Math.abs(obs.y - v.y) > 250) continue;
        nearbyObs.push({
          x: obs.x,
          y: obs.y,
          radius: obs.radius,
          speed: obs.speed ?? 0,
          stopped: obs.stopped ?? (obs.speed ?? 0) < 18,
        });
      }

      const rayRes = computeMultiRayTrafficAvoidance({
        x: v.x,
        y: v.y,
        angle: v.angle,
        speed: Math.max(0, v.speed),
        radius: v.collisionRadius,
        isMoped,
        isRecklessMoped: v.isRecklessMoped,
        obstacles: nearbyObs,
        map,
        viaductPiers,
        nearRedLightDist,
      });

      if (rayRes.overtakeDir !== 0) {
        preferredUnstuckDir = rayRes.overtakeDir;
      }
      if (rayRes.shouldOvertake && !inNoOvertakeZone) {
        // Verify oncoming lane is completely clear for 340px before committing to pass a disabled/parked obstacle!
        const cosH = Math.cos(v.angle);
        const sinH = Math.sin(v.angle);
        let oncomingBlocked = false;
        for (let j = 0; j < traffic.length; j++) {
          if (i === j) continue;
          const other = traffic[j];
          const odx = other.x - v.x;
          const ody = other.y - v.y;
          if (Math.abs(odx) > 360 || Math.abs(ody) > 360) continue;
          const fwd = odx * cosH + ody * sinH;
          const latSigned = -odx * sinH + ody * cosH;
          const dotH = cosH * Math.cos(other.angle) + sinH * Math.sin(other.angle);
          if (fwd > -30 && fwd < 340 && dotH < -0.35 && Math.abs(latSigned) < 125) {
            oncomingBlocked = true;
            break;
          }
        }
        if (!oncomingBlocked) {
          v.overtakeDir = rayRes.overtakeDir;
          v.overtakeTimer = Math.max(v.overtakeTimer ?? 0, isMoped ? 1.25 : isHeavy ? 1.45 : 1.75);
        }
      }
      // Strict UK lane discipline: regular cars stay dead-center in their left lane when following traffic
      // and ONLY steer laterally when actively overtaking a disabled/parked obstacle!
      if (
        Math.abs(rayRes.steerAdjust) > 0.02 &&
        !inNoOvertakeZone &&
        (isMoped || (v.overtakeTimer ?? 0) > 0)
      ) {
        desiredAngle += rayRes.steerAdjust * (isMoped ? 0.36 : 0.28);
      }
      multiRaySpeedFactor = rayRes.speedFactor;
      matchedLeadSpeed = rayRes.matchedSpeed;
    } else if (nearRedLightDist !== null) {
      // Off-camera smooth red-light stopping distance so cars arrive cleanly at junctions
      const brakeFrac = Math.max(0, Math.min(1, (nearRedLightDist - 52) / 140));
      multiRaySpeedFactor = Math.min(multiRaySpeedFactor, brakeFrac * brakeFrac);
    }

    // Smooth angular-velocity steering (zero twitchy instant snapping!)
    let angleDiff = desiredAngle - v.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    const maxYawRate =
      v.kind === 'double_decker_bus'
        ? 2.25
        : v.kind === 'box_truck'
        ? 2.65
        : isMoped
        ? 5.2
        : 4.1;
    const steerGain = isHeavy ? 3.4 : isMoped ? 5.6 : 4.6;
    const targetAngVel = Math.max(-maxYawRate, Math.min(maxYawRate, angleDiff * steerGain));
    const yawEase = isHeavy ? 7.2 : isMoped ? 11.5 : 9.4;
    v.angularVel = (v.angularVel ?? 0) + (targetAngVel - (v.angularVel ?? 0)) * Math.min(1, dt * yawEase);
    v.angle += v.angularVel * dt;
    v.steerAngle = Math.max(-0.44, Math.min(0.44, v.angularVel * (isHeavy ? 0.19 : 0.14)));

    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);

    // Predictive corner & roundabout braking (12–16 mph on sharp turns / roundabouts, full speed on straights)
    const predictiveCap = computePredictiveCornerSpeed({
      maxSpeed: v.maxSpeed,
      upcomingTurnRad,
      distToNode,
      nearRoundaboutDist,
      kind: v.kind,
    });

    let desiredSpeed = predictiveCap * wallSense.brakeFactor * multiRaySpeedFactor;
    if (matchedLeadSpeed !== null && (v.overtakeTimer ?? 0) <= 0.15) {
      desiredSpeed = Math.min(desiredSpeed, matchedLeadSpeed);
    }
    if ((v.hitAndRunTimer ?? 0) > 0) {
      desiredSpeed = Math.max(desiredSpeed, v.maxSpeed * 1.32);
    }
    // Gentle extra trim if currently mid-corner at a steep heading error
    if (Math.abs(angleDiff) > 0.45) {
      desiredSpeed = Math.min(desiredSpeed, isHeavy ? 64 : isMoped ? 82 : 74);
    }

    // Emergency UK Ambulance yielding: pull aside cleanly toward the left kerb & slow down!
    let yieldingForAmbulance = false;
    for (let aIdx = 0; aIdx < emergencyAmbulances.length; aIdx++) {
      const amb = emergencyAmbulances[aIdx];
      const adx = v.x - amb.x;
      const ady = v.y - amb.y;
      const aDist = Math.hypot(adx, ady);
      if (aDist > 310 || aDist < 1) continue;
      const ambFwd = adx * Math.cos(amb.angle) + ady * Math.sin(amb.angle);
      if (ambFwd > -45 && ambFwd < 300) {
        yieldingForAmbulance = true;
        desiredSpeed = Math.min(desiredSpeed, 22);
        v.x += nx * Math.min(18, 42 * dt);
        v.y += ny * Math.min(18, 42 * dt);
        break;
      }
    }

    let yieldingRightOfWay = yieldingForAmbulance || (nearRedLightDist !== null && desiredSpeed < 18);

    // =========================================================================
    // UNIVERSAL COLLISION-PREVENTION & RIGHT-OF-WAY SYSTEM (ALL TRAFFIC CARS!)
    // Runs on-screen AND off-screen with fast AABB reject so zero cars drive blind.
    // =========================================================================

    // A. UK ROUNDABOUT GIVE-WAY-TO-THE-RIGHT: yield cleanly before entering an occupied roundabout!
    let insideRoundaboutRing = false;
    if ((v.hitAndRunTimer ?? 0) <= 0) {
      for (let r = 0; r < map.roundabouts.length; r++) {
        const rb = map.roundabouts[r];
        const rx = v.x - rb.cx;
        const ry = v.y - rb.cy;
        const dHub = Math.hypot(rx, ry);
        if (dHub < rb.outerRadius + 6) {
          insideRoundaboutRing = true;
          continue;
        }
        // Approaching roundabout give-way line (strictly OUTSIDE the circulating ring, heading inward)
        const approachingRing =
          dHub >= rb.outerRadius + 6 &&
          dHub <= rb.outerRadius + 118 &&
          rx * cos + ry * sin < -0.28 * dHub;
        if (!approachingRing) continue;

        const entryAng = Math.atan2(ry, rx);
        for (let j = 0; j < traffic.length; j++) {
          if (i === j) continue;
          const other = traffic[j];
          if (other.abandoned || other.hp <= 0) continue;
          const odHub = Math.hypot(other.x - rb.cx, other.y - rb.cy);
          // Only yield to vehicles ACTUALLY circulating inside the ring (not another car waiting at a different entry!)
          if (odHub >= rb.outerRadius + 4) continue;
          // Break any rare stalemate if the car inside the ring has been completely stopped too
          if (other.speed < 6 && v.stoppedTimer > 3.5) continue;
          const otherAng = Math.atan2(other.y - rb.cy, other.x - rb.cx);
          // In screen coords clockwise = +angle, so traffic approaching from our RIGHT has smaller angle (-1.75..+0.35)
          let delta = otherAng - entryAng;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          if (delta >= -1.75 && delta <= 0.36) {
            desiredSpeed = dHub < rb.outerRadius + 46 ? 0 : Math.min(desiredSpeed, 26);
            yieldingRightOfWay = true;
            break;
          }
        }
        if (yieldingRightOfWay) break;
      }
    }

    // B. UNIVERSAL FORWARD SAFETY CONE + TIME-TO-COLLISION (TTC) CONFLICT YIELDING
    //    Prevents rear-ending, T-bone junction crashes, and roundabout merging scrapes!
    const dynStopDist =
      (Math.max(0, v.speed) * Math.max(0, v.speed)) / (2 * (isMoped ? 380 : 320)) +
      v.length * 0.5 +
      (isMoped ? 26 : 42);
    const maxScanDist = Math.max(210, dynStopDist + 90);
    let blocked = false;

    for (let j = 0; j < traffic.length; j++) {
      if (i === j) continue;
      const other = traffic[j];
      const odx = other.x - v.x;
      const ody = other.y - v.y;
      if (Math.abs(odx) > maxScanDist || Math.abs(ody) > maxScanDist) continue;

      const fwd = odx * cos + ody * sin;
      const lat = Math.abs(-odx * sin + ody * cos);
      const otherCos = Math.cos(other.angle);
      const otherSin = Math.sin(other.angle);
      const headingDot = cos * otherCos + sin * otherSin;

      // 1. Same-direction lead car (generous safe bumper gap, NEVER disabled during overtaking!)
      if (headingDot > 0.52) {
        const minGap = v.length * 0.5 + other.length * 0.5 + (isMoped ? 26 : insideRoundaboutRing ? 28 : 42);
        const followCheck = dynStopDist + other.length * 0.5 + (insideRoundaboutRing ? 36 : 56);
        const latCorridor = (v.width + other.width) * (isMoped ? 0.48 : insideRoundaboutRing ? 0.48 : 0.56) + (insideRoundaboutRing ? 3 : 8);
        if (fwd > 4 && fwd < followCheck && lat < latCorridor) {
          blocked = true;
          if (fwd < minGap) {
            desiredSpeed = 0;
          } else {
            const gapFrac = Math.max(0, Math.min(1, (fwd - minGap) / Math.max(46, followCheck - minGap)));
            const leadSpd = Math.max(0, other.speed);
            desiredSpeed = Math.min(desiredSpeed, leadSpd * (0.68 + 0.28 * gapFrac));
          }
          // Legitimately queuing behind an active vehicle (red light, bus stop, or moving queue):
          // stay neatly in single file instead of triggering reverse-spin!
          const otherActiveQueue =
            !other.abandoned &&
            (other.crashedTimer ?? 0) <= 0 &&
            (other.incidentLockTimer ?? 0) <= 0 &&
            (other.checkingPedTimer ?? 0) <= 0 &&
            (other.waitingAtRedLight || (other.busStopPauseTimer ?? 0) > 0 || other.speed > 10);
          if (otherActiveQueue && desiredSpeed < 16) {
            yieldingRightOfWay = true;
          }
        }
      } else if (headingDot > -0.78) {
        // 2. Crossing / turning / roundabout-merging vehicle -> full-hull + predictive TTC check!
        const myHullR = Math.max(v.length, v.width) * 0.48;
        const otherHullR = Math.max(other.length, other.width) * 0.48;
        const safeSep = myHullR + otherHullR + 18;
        const otherFwdToMe = -odx * otherCos - ody * otherSin;
        const otherFootprintHalf = Math.max(other.width, other.length) * 0.52;
        const stoppedLatCorridor = v.width * 0.52 + otherFootprintHalf + 6;
        // If `other` is stopped/crawling directly across our forward path, yield unless `other` is
        // ALSO facing us at <24 px/s and we win the deterministic ID tie-breaker (zero deadlocks!).
        const mutualStallIWin =
          other.speed < 24 &&
          v.speed < 24 &&
          !other.abandoned &&
          (other.crashedTimer ?? 0) <= 0 &&
          otherFwdToMe > 2 &&
          v.id < other.id;

        if (
          !mutualStallIWin &&
          other.speed < 24 &&
          fwd > 2 &&
          fwd < safeSep + 42 &&
          lat < stoppedLatCorridor
        ) {
          blocked = true;
          desiredSpeed = fwd < safeSep + 14 ? 0 : Math.min(desiredSpeed, 20);
        } else if (fwd > -18 && fwd < maxScanDist) {
          const safeSepSq = safeSep * safeSep;
          const myTestSpd = Math.max(v.speed, 68);
          const myVx = cos * myTestSpd;
          const myVy = sin * myTestSpd;
          const oVx = other.vx;
          const oVy = other.vy;
          let conflictT = -1;
          for (let step = 0; step <= 5; step++) {
            const t = step * 0.28; // 0.0s .. 1.40s ahead
            const px = (other.x + oVx * t) - (v.x + myVx * t);
            const py = (other.y + oVy * t) - (v.y + myVy * t);
            if (px * px + py * py < safeSepSq) {
              conflictT = t;
              break;
            }
          }
          if (conflictT >= 0) {
            // Deterministic priority so two crossing vehicles NEVER deadlock:
            // Yield if the other car is closer to the crossing / already moving faster inside junction,
            // or break ties by vehicle id!
            const otherHasRightOfWay =
              otherFwdToMe < fwd - 10 ||
              (Math.abs(otherFwdToMe - fwd) <= 10 &&
                (other.speed > v.speed + 12 || (Math.abs(other.speed - v.speed) <= 12 && v.id > other.id)));
            if (otherHasRightOfWay) {
              blocked = true;
              desiredSpeed = conflictT <= 0.65 || fwd < safeSep + 28 ? 0 : Math.min(desiredSpeed, 22);
              if (other.speed > 28 && desiredSpeed < 16) yieldingRightOfWay = true;
            }
          }
        }
      } else {
        // 3. Opposing vehicle unexpectedly intruding into our lane corridor -> brake & hug UK left kerb
        const latCorridor = (v.width + other.width) * 0.56 + 8;
        if (fwd > 4 && fwd < 165 && lat < latCorridor) {
          blocked = true;
          const shouldFullStop = fwd < 105 && (other.speed < 25 || v.id > other.id || fwd < 68);
          desiredSpeed = Math.min(desiredSpeed, shouldFullStop ? 0 : 28);
          v.x += nx * Math.min(14, 38 * dt);
          v.y += ny * Math.min(14, 38 * dt);
        }
      }
    }

    // C. Brake cleanly for player car / police / stationary event cars / crossing pedestrians directly ahead
    if (nearCamera) {
      const lookAhead = dynStopDist + 36;
      for (let k = 0; k < obstacles.length; k++) {
        const obs = obstacles[k];
        const odx = obs.x - v.x;
        const ody = obs.y - v.y;
        const maxCheck = lookAhead + obs.radius;
        if (Math.abs(odx) > maxCheck || Math.abs(ody) > maxCheck) continue;
        const fwd = odx * cos + ody * sin;
        const lat = Math.abs(-odx * sin + ody * cos);
        const latThreshold = obs.isPedestrian
          ? v.width * 0.55 + obs.radius + 8
          : v.width * 0.54 + obs.radius + 4;
        if (fwd > 6 && fwd < maxCheck && lat < latThreshold) {
          if (obs.isPedestrian) {
            desiredSpeed = Math.min(desiredSpeed, fwd < 56 ? 0 : 28);
            if (desiredSpeed < 12) yieldingRightOfWay = true;
          } else if (v.isRecklessMoped && fwd > 38) {
            desiredSpeed = Math.min(desiredSpeed, 145);
          } else if ((v.overtakeTimer ?? 0) > 0.15 && fwd > v.length * 0.5 + obs.radius + 18) {
            desiredSpeed = Math.min(desiredSpeed, 64);
          } else {
            blocked = true;
            desiredSpeed =
              fwd < v.length * 0.5 + obs.radius + 24
                ? 0
                : Math.min(desiredSpeed, (obs.speed ?? 0) * 0.88);
            if (desiredSpeed <= 0) break;
          }
        }
      }

      // Yield cleanly at zebra crossings when Devon is crossing on foot nearby!
      if (!blocked && devonOnFoot && (v.hitAndRunTimer ?? 0) <= 0) {
        for (let z = 0; z < map.zebras.length; z++) {
          const zb = map.zebras[z];
          const zcx = zb.x + zb.w * 0.5;
          const zcy = zb.y + zb.h * 0.5;
          if (Math.hypot(devonOnFoot.x - zcx, devonOnFoot.y - zcy) < 115) {
            const zdx = zcx - v.x;
            const zdy = zcy - v.y;
            const fwd = zdx * cos + zdy * sin;
            const lat = Math.abs(-zdx * sin + zdy * cos);
            if (fwd > 18 && fwd < lookAhead + 25 && lat < 95) {
              desiredSpeed = 0;
              yieldingRightOfWay = true;
              break;
            }
          }
        }
      }

      if (desiredSpeed < 10) {
        v.stoppedTimer += dt;
      } else {
        v.stoppedTimer = 0;
      }
    }

    v.waitingAtRedLight = yieldingRightOfWay;

    const accelRate = desiredSpeed < v.speed ? (isMoped ? 580 : 560) : isMoped ? 230 : 175;
    if (v.speed < desiredSpeed) {
      v.speed = Math.min(desiredSpeed, v.speed + accelRate * dt);
    } else {
      v.speed = Math.max(desiredSpeed, v.speed - accelRate * dt);
    }

    v.vx = cos * v.speed;
    v.vy = sin * v.speed;
    v.x += v.vx * dt;
    v.y += v.vy * dt;

    // Keep authentic UK left-hand lane alignment crisp on straightaways (skip while yielding, overtaking, or near roundabouts!)
    const segDx = toNode.x - fromNode.x;
    const segDy = toNode.y - fromNode.y;
    const segLen = Math.hypot(segDx, segDy);
    if (
      !yieldingForAmbulance &&
      (v.overtakeTimer ?? 0) <= 0 &&
      nearRoundaboutDist === null &&
      segLen > 1 &&
      Math.abs(angleDiff) < 0.35 &&
      distToNode > 95
    ) {
      const idealLaneX = fromNode.x + nx * (baseLaneOffset + mopedWeave);
      const idealLaneY = fromNode.y + ny * (baseLaneOffset + mopedWeave);
      const lateralErr = (v.x - idealLaneX) * nx + (v.y - idealLaneY) * ny;
      if (Math.abs(lateralErr) > 2 && Math.abs(lateralErr) < 68) {
        v.x -= nx * lateralErr * Math.min(1, 5.2 * dt);
        v.y -= ny * lateralErr * Math.min(1, 5.2 * dt);
      }
    }

    // SOLID BUILDING / WALL / PIER COLLISION ON EVERY AI TRAFFIC VEHICLE (zero wall clipping!)
    const preWallSpeed = v.speed;
    const wallRes = resolveVehicleWallCollision(v, map, viaductPiers);
    if (wallRes.hitWall) {
      v.speed = Math.hypot(v.vx, v.vy);
      if (wallRes.impactStrength > 0.2) {
        v.hitFlashTimer = 0.08;
        v.hp = Math.max(10, v.hp - Math.round(wallRes.impactStrength * 14));
        v.smashDamage = applyDirectionalSmashDamage(
          v.smashDamage,
          v.angle,
          wallRes.contactX - v.x,
          wallRes.contactY - v.y,
          wallRes.impactStrength,
          { isBike: isMoped, length: v.length, width: v.width }
        ).damage;
        if (isMoped && !v.riderEjected && preWallSpeed > 125 && wallRes.impactStrength > 0.28) {
          ejectTrafficMopedRider(
            v,
            wallRes.pushNx,
            wallRes.pushNy,
            preWallSpeed,
            wallRes.contactX,
            wallRes.contactY
          );
        }
      }
    }

    // 2. AUTOMATIC REVERSE-AND-TURN UNSTUCK RECOVERY (> 2.0s below 1.5 mph -> reverse -8 mph for 1.2s)
    //    Plus 2.5s anti-freeze fallback watchdog for off-screen or legacy stalls!
    if (Math.abs(v.speed) < AI_STUCK_SPEED_PX && !v.waitingAtRedLight) {
      v.stuckTimer = (v.stuckTimer ?? 0) + dt;
      v.stuckWatchdog = (v.stuckWatchdog ?? 0) + dt;
      if (v.stuckTimer >= AI_REVERSE_STUCK_THRESHOLD_SECONDS) {
        v.stuckTimer = 0;
        if (!nearCamera || isWithinBorderDespawnZone(v.x, v.y, map.worldSize)) {
          recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, false);
        } else {
          // Shift into reverse (-8 mph) and steer wheels away from the front obstacle for 1.2s!
          v.reverseRecoveryTimer = AI_REVERSE_RECOVERY_DURATION_SECONDS;
          v.reverseSteerDir = preferredUnstuckDir;
          v.speed = AI_REVERSE_RECOVERY_SPEED_PX * 0.5;
          v.stoppedTimer = 0;
        }
      } else if (v.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
        v.stuckWatchdog = 0;
        if (!nearCamera || isWithinBorderDespawnZone(v.x, v.y, map.worldSize)) {
          recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, false);
        } else {
          const seed = Math.floor(simTime * 19 + v.id * 43);
          const nextId = pickNextTrafficNode(toNode, v.fromNodeId, nodes, v.kind, seed);
          v.fromNodeId = toNode.id;
          v.toNodeId = nextId;
          v.nextNodeId = undefined;
          const nextN = nodes[nextId];
          if (nextN) {
            const unstickAng = Math.atan2(nextN.y - v.y, nextN.x - v.x);
            v.angle = unstickAng;
            v.speed = Math.max(95, v.maxSpeed * 0.55);
            v.vx = Math.cos(unstickAng) * v.speed;
            v.vy = Math.sin(unstickAng) * v.speed;
          }
          v.stoppedTimer = 0;
        }
      }
    } else if (v.speed < 12 && !v.waitingAtRedLight) {
      v.stuckWatchdog = (v.stuckWatchdog ?? 0) + dt;
      if (v.stuckWatchdog >= AI_STUCK_WATCHDOG_SECONDS) {
        v.stuckWatchdog = 0;
        if (!nearCamera || isWithinBorderDespawnZone(v.x, v.y, map.worldSize)) {
          recycleTrafficVehicleToInterior(v, traffic, map, camX, camY, simTime, false);
        } else {
          v.reverseRecoveryTimer = AI_REVERSE_RECOVERY_DURATION_SECONDS;
          v.reverseSteerDir = preferredUnstuckDir;
          v.stoppedTimer = 0;
        }
      }
    } else {
      v.stuckTimer = Math.max(0, (v.stuckTimer ?? 0) - dt * 2.0);
      v.stuckWatchdog = 0;
    }

    // World bounds safety clamp (never closer than 350px to edge, keeping cars well inside the playable road net)
    v.x = Math.max(AI_BORDER_DESPAWN_MARGIN, Math.min(map.worldSize - AI_BORDER_DESPAWN_MARGIN, v.x));
    v.y = Math.max(AI_BORDER_DESPAWN_MARGIN, Math.min(map.worldSize - AI_BORDER_DESPAWN_MARGIN, v.y));
  }

  // 3. PAIRWISE TRAFFIC-VS-TRAFFIC COLLISION & MOMENTUM KNOCKBACK (cars NEVER pass through each other!)
  if (simTime < lastTrafficStepSimTime || recentTrafficPairCrashTime.size > 128) {
    recentTrafficPairCrashTime.clear();
  }
  lastTrafficStepSimTime = simTime;

  for (let i = 0; i < traffic.length; i++) {
    const a = traffic[i];
    for (let j = i + 1; j < traffic.length; j++) {
      const b = traffic[j];
      const maxReach = (a.length + b.length) * 0.58 + 10;
      if (Math.abs(a.x - b.x) > maxReach || Math.abs(a.y - b.y) > maxReach) continue;

      const bodyA = {
        x: a.x,
        y: a.y,
        vx: a.vx,
        vy: a.vy,
        angle: a.angle,
        length: a.length,
        width: a.width,
        mass: getTrafficVehicleMass(a.kind),
        speed: a.speed,
      };
      const bodyB = {
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        angle: b.angle,
        length: b.length,
        width: b.width,
        mass: getTrafficVehicleMass(b.kind),
        speed: b.speed,
      };
      const impact = resolveVehiclePairCollision(bodyA, bodyB);
      if (!impact.hit) continue;

      a.x = bodyA.x;
      a.y = bodyA.y;
      a.vx = bodyA.vx;
      a.vy = bodyA.vy;
      a.speed = Math.hypot(a.vx, a.vy);

      b.x = bodyB.x;
      b.y = bodyB.y;
      b.vx = bodyB.vx;
      b.vy = bodyB.vy;
      b.speed = Math.hypot(b.vx, b.vy);

      // Re-clamp against nearby building walls so knockback never shoves a car into a wall!
      resolveVehicleWallCollision(a, map, viaductPiers);
      resolveVehicleWallCollision(b, map, viaductPiers);

      const pairKey = a.id < b.id ? `${a.id}_${b.id}` : `${b.id}_${a.id}`;
      const prevCrashTime = recentTrafficPairCrashTime.get(pairKey) ?? -999;
      if (impact.intensity >= 0.14 && simTime - prevCrashTime >= 0.55) {
        recentTrafficPairCrashTime.set(pairKey, simTime);
        if (impact.damageA > 0) {
          a.hp = Math.max(0, a.hp - impact.damageA);
          a.hitFlashTimer = 0.1;
        }
        if (impact.damageB > 0) {
          b.hp = Math.max(0, b.hp - impact.damageB);
          b.hitFlashTimer = 0.1;
        }
        if (a.hp <= 0) a.abandoned = true;
        if (b.hp <= 0) b.abandoned = true;

        // Localized directional smash damage on both colliding AI vehicles
        a.smashDamage = applyDirectionalSmashDamage(
          a.smashDamage,
          a.angle,
          impact.contactX - a.x,
          impact.contactY - a.y,
          impact.intensity,
          { isBike: a.kind === 'moped', length: a.length, width: a.width }
        ).damage;
        b.smashDamage = applyDirectionalSmashDamage(
          b.smashDamage,
          b.angle,
          impact.contactX - b.x,
          impact.contactY - b.y,
          impact.intensity,
          { isBike: b.kind === 'moped', length: b.length, width: b.width }
        ).damage;

        // If either AI vehicle is a moped, knock the rider flying off onto the tarmac!
        const impactClosing = Math.max(impact.closingSpeed, impact.intensity * 260);
        if (a.kind === 'moped' && !a.riderEjected && impactClosing >= 75) {
          ejectTrafficMopedRider(a, -impact.nx, -impact.ny, impactClosing, impact.contactX, impact.contactY);
        }
        if (b.kind === 'moped' && !b.riderEjected && impactClosing >= 75) {
          ejectTrafficMopedRider(b, impact.nx, impact.ny, impactClosing, impact.contactX, impact.contactY);
        }

        const playHorn = (a.hornCooldown ?? 0) <= 0 || (b.hornCooldown ?? 0) <= 0;
        if ((a.hornCooldown ?? 0) <= 0) {
          a.roadRageText = pickRoadRageLine(
            a.id + Math.floor(simTime * 3),
            a.kind === 'double_decker_bus' || a.kind === 'box_truck'
          );
          a.roadRageTimer = 2.6;
          a.hornCooldown = 4.5;
        }
        if ((b.hornCooldown ?? 0) <= 0 && impact.intensity > 0.28) {
          b.roadRageText = pickRoadRageLine(
            b.id + Math.floor(simTime * 5) + 1,
            b.kind === 'double_decker_bus' || b.kind === 'box_truck'
          );
          b.roadRageTimer = 2.4;
          b.hornCooldown = 4.5;
        }

        const relImpactSpeed = Math.max(
          Math.hypot(a.vx - b.vx, a.vy - b.vy),
          impact.intensity * 260
        );
        crashes.push({
          x: impact.contactX,
          y: impact.contactY,
          intensity: impact.intensity,
          roadRageHorn: playHorn,
          vehicleAId: a.id,
          vehicleBId: b.id,
          impactSpeed: relImpactSpeed,
        });
      }
    }
  }

  return crashes;
}
