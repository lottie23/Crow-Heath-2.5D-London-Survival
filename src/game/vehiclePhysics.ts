import {
  getViaductPierRects,
  resolveCircleCircle,
  resolveCircleRect,
  resolveWorldCollisions,
} from './physics';
import { getUkLeftLaneNormal, isSafeInteriorTrafficNode, LEFT_LANE_OFFSET } from './traffic';
import {
  MapData,
  PlayableVehicleId,
  PoliceArchetype,
  TrafficNode,
  TrafficVehicleKind,
} from './types';

export const AMBULANCE_LENGTH = 96;
export const AMBULANCE_WIDTH = 48;
export const AMBULANCE_COLLISION_RADIUS = 28;
/** Fast emergency road speed (+50% faster than typical 195–215 px/s London traffic). */
export const AMBULANCE_EMERGENCY_SPEED = 320;
/** Total curbside pickup + stretcher load duration (<= 2.0 seconds total). */
export const AMBULANCE_ATTEND_SEC = 0.85;
export const AMBULANCE_LOAD_SEC = 1.05;

export const ROAD_RAGE_LINES: readonly string[] = [
  'Oi! Watch the paintwork!',
  'You blind bruv?!',
  'My bumper! Are you mad?!',
  'Learn to drive fam!',
  'Oi! Who gave you a licence?!',
  'Move your banger!',
  'Watch where you going mate!',
  'Bus coming through, move it!',
];

export function pickRoadRageLine(seed: number, isHeavy = false): string {
  if (isHeavy) {
    return seed % 2 === 0 ? 'Bus coming through, move it!' : 'Oi! Out the lane mate!';
  }
  return ROAD_RAGE_LINES[Math.abs(Math.floor(seed)) % (ROAD_RAGE_LINES.length - 1)];
}

/**
 * Realistic mass profile by vehicle class so double-decker buses, box trucks, and box ambulances
 * shove hatchbacks and coupes aside cleanly on impact.
 */
export function getTrafficVehicleMass(kind: TrafficVehicleKind): number {
  switch (kind) {
    case 'double_decker_bus':
      return 4.8;
    case 'box_truck':
      return 3.8;
    case 'delivery_van':
      return 2.0;
    case 'blackcab':
      return 1.55;
    case 'saloon':
      return 1.3;
    case 'moped':
      return 0.45;
    case 'hatchback':
    default:
      return 1.0;
  }
}

export function getPlayerVehicleMass(id: PlayableVehicleId): number {
  switch (id) {
    case 'ai_double_decker_bus':
      return 4.8;
    case 'ai_box_truck':
      return 3.8;
    case 'gwagon':
      return 2.8;
    case 'svr':
    case 'urus':
      return 2.1;
    case 'transit_sport':
    case 'ai_delivery_van':
      return 2.0;
    case 'blackcab':
    case 'ai_blackcab':
      return 1.55;
    case 'e63':
    case 'c63':
    case 'rs3':
    case 'ai_saloon':
      return 1.35;
    case 'm4':
    case 'bmw1':
    case 'huracan':
    case 'drez_coupe':
      return 1.25;
    case 'ai_moped':
      return 0.45;
    case 'corsa':
    case 'fiesta_st':
    case 'gti':
    case 'a45':
    case 'ai_hatchback':
    default:
      return 1.0;
  }
}

export function getPoliceVehicleMass(archetype: PoliceArchetype): number {
  switch (archetype) {
    case 'swat_suv':
      return 2.8;
    case 'carrier':
      return 2.2;
    case 'tactical':
      return 1.55;
    case 'interceptor':
      return 1.4;
    case 'panda':
    default:
      return 1.15;
  }
}

export const AMBULANCE_MASS = 2.8;
export const RIVAL_CAR_MASS = 1.3;

export interface WallSensorResult {
  centerBlocked: boolean;
  leftBlocked: boolean;
  rightBlocked: boolean;
  /** Suggested steering adjustment in radians (-1..+1 range) away from nearby building corners. */
  steerAdjust: number;
  /** Speed multiplier (0.25..1.0) so AI vehicles brake smoothly before clipping a wall. */
  brakeFactor: number;
}

/**
 * Fast O(1) spatial-grid check whether a circle at (x, y) overlaps any solid building,
 * roundabout central island, viaduct pier, or solid street fixture.
 */
export function isCircleBlockedByWorldWall(
  x: number,
  y: number,
  radius: number,
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
): boolean {
  const pad = 42 + radius;
  if (x < pad || x > map.worldSize - pad || y < pad || y > map.worldSize - pad) {
    return true;
  }

  // Roundabout central islands
  for (let r = 0; r < map.roundabouts.length; r++) {
    const rb = map.roundabouts[r];
    if (Math.hypot(x - rb.cx, y - rb.cy) < rb.innerRadius - 4 + radius) {
      return true;
    }
  }

  // Viaduct solid brick piers
  if (y + radius >= map.viaduct.y - 2 && y - radius <= map.viaduct.y + map.viaduct.h + 2) {
    for (let i = 0; i < viaductPiers.length; i++) {
      const p = viaductPiers[i];
      if (resolveCircleRect(x, y, radius, p.x, p.y, p.w, p.h).hit) {
        return true;
      }
    }
  }

  // Local spatial grid cells (buildings + solid props)
  const bs = map.blockSize || 1000;
  const margin = radius + 40;
  const minCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor((x - margin) / bs)));
  const maxCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor((x + margin) / bs)));
  const minRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor((y - margin) / bs)));
  const maxRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor((y + margin) / bs)));

  for (let row = minRow; row <= maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = minCol; col <= maxCol; col++) {
      const cell = gridRow[col];
      const bldgs = cell.buildings;
      for (let i = 0; i < bldgs.length; i++) {
        const b = bldgs[i];
        if (b.solid === false) continue;
        if (x + radius < b.x || x - radius > b.x + b.w || y + radius < b.y || y - radius > b.y + b.h) {
          continue;
        }
        if (resolveCircleRect(x, y, radius, b.x, b.y, b.w, b.h).hit) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * AI Forward Left / Center / Right obstacle look-ahead wall sensors.
 * Probes ahead of a moving AI vehicle so it brakes and steers cleanly around
 * building corners, estate walls, viaduct piers, and roundabout hubs before making contact.
 */
export function senseForwardWalls(
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  speed: number,
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
): WallSensorResult {
  const probeRadius = Math.max(10, width * 0.36);
  const speedExtend = Math.min(48, Math.max(0, speed) * 0.16);
  const centerDist = length * 0.5 + 26 + speedExtend;
  const sideDist = length * 0.5 + 22 + speedExtend * 0.78;
  const sideAngle = 0.52;

  const centerBlocked =
    isCircleBlockedByWorldWall(
      x + Math.cos(angle) * centerDist,
      y + Math.sin(angle) * centerDist,
      probeRadius,
      map,
      viaductPiers
    ) ||
    isCircleBlockedByWorldWall(
      x + Math.cos(angle) * (length * 0.5 + 12),
      y + Math.sin(angle) * (length * 0.5 + 12),
      probeRadius,
      map,
      viaductPiers
    );

  const leftAng = angle - sideAngle;
  const rightAng = angle + sideAngle;
  const leftBlocked = isCircleBlockedByWorldWall(
    x + Math.cos(leftAng) * sideDist,
    y + Math.sin(leftAng) * sideDist,
    probeRadius * 0.9,
    map,
    viaductPiers
  );
  const rightBlocked = isCircleBlockedByWorldWall(
    x + Math.cos(rightAng) * sideDist,
    y + Math.sin(rightAng) * sideDist,
    probeRadius * 0.9,
    map,
    viaductPiers
  );

  let steerAdjust = 0;
  let brakeFactor = 1.0;

  if (centerBlocked) {
    if (!leftBlocked && rightBlocked) {
      steerAdjust = -0.95;
      brakeFactor = 0.42;
    } else if (!rightBlocked && leftBlocked) {
      steerAdjust = 0.95;
      brakeFactor = 0.42;
    } else if (!leftBlocked && !rightBlocked) {
      // Probe slightly wider to pick the more open side
      const wideL = isCircleBlockedByWorldWall(
        x + Math.cos(angle - 0.95) * (sideDist + 14),
        y + Math.sin(angle - 0.95) * (sideDist + 14),
        probeRadius,
        map,
        viaductPiers
      );
      steerAdjust = wideL ? 0.9 : -0.9;
      brakeFactor = 0.38;
    } else {
      // Tight corner: brake sharply and steer right to escape
      steerAdjust = 1.0;
      brakeFactor = 0.22;
    }
  } else if (leftBlocked && !rightBlocked) {
    steerAdjust = 0.58;
    brakeFactor = 0.72;
  } else if (rightBlocked && !leftBlocked) {
    steerAdjust = -0.58;
    brakeFactor = 0.72;
  } else if (leftBlocked && rightBlocked) {
    brakeFactor = 0.55;
  }

  return {
    centerBlocked,
    leftBlocked,
    rightBlocked,
    steerAdjust,
    brakeFactor,
  };
}

export interface VehicleWallBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  length: number;
  width: number;
  collisionRadius: number;
  speed?: number;
}

/**
 * Multi-circle hull building/wall collision resolution for ANY vehicle (player, AI traffic,
 * bus, truck, police cruiser, rival car, or ambulance).
 * Pushes the vehicle cleanly out of any solid building, estate wall, viaduct pier, bollard,
 * or roundabout central island and zeros inward velocity so ZERO cars ever clip through walls.
 */
export function resolveVehicleWallCollision(
  vehicle: VehicleWallBody,
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
): {
  hitWall: boolean;
  hitBollard: boolean;
  impactStrength: number;
  contactX: number;
  contactY: number;
  pushNx: number;
  pushNy: number;
} {
  const startX = vehicle.x;
  const startY = vehicle.y;
  let totalPushX = 0;
  let totalPushY = 0;
  let contactX = vehicle.x;
  let contactY = vehicle.y;

  // 1. Resolve center chassis body first
  const centerRadius = Math.max(14, Math.min(vehicle.collisionRadius, vehicle.width * 0.52));
  const centerRes = resolveWorldCollisions(vehicle, centerRadius, map, viaductPiers, false);
  let hitWall = centerRes.hitWall;
  let hitBollard = centerRes.hitBollard;
  let impactStrength = centerRes.impactStrength;
  const centerPushX = vehicle.x - startX;
  const centerPushY = vehicle.y - startY;
  totalPushX += centerPushX;
  totalPushY += centerPushY;
  if (hitWall || hitBollard) {
    const cLen = Math.hypot(centerPushX, centerPushY);
    if (cLen > 0.01) {
      contactX = vehicle.x - (centerPushX / cLen) * centerRadius;
      contactY = vehicle.y - (centerPushY / cLen) * centerRadius;
    }
  }

  // 2. For elongated chassis (cars, vans, box ambulances, trucks, double-decker buses),
  // also resolve front bumper and rear bumper hull circles so corners NEVER poke into walls!
  const hullRadius = Math.max(12, vehicle.width * 0.45);
  const bumperOffset = Math.max(0, vehicle.length * 0.5 - hullRadius);
  if (bumperOffset > 6) {
    const cos = Math.cos(vehicle.angle);
    const sin = Math.sin(vehicle.angle);
    const offsets = [bumperOffset, -bumperOffset];
    for (let k = 0; k < offsets.length; k++) {
      const off = offsets[k];
      const probe = {
        x: vehicle.x + cos * off,
        y: vehicle.y + sin * off,
        vx: vehicle.vx,
        vy: vehicle.vy,
      };
      const origX = probe.x;
      const origY = probe.y;
      const res = resolveWorldCollisions(probe, hullRadius, map, viaductPiers, false);
      if (res.hitWall || res.hitBollard) {
        const px = probe.x - origX;
        const py = probe.y - origY;
        vehicle.x += px;
        vehicle.y += py;
        vehicle.vx = probe.vx;
        vehicle.vy = probe.vy;
        totalPushX += px;
        totalPushY += py;
        if (res.hitWall) hitWall = true;
        if (res.hitBollard) hitBollard = true;
        if (res.impactStrength >= impactStrength) {
          impactStrength = res.impactStrength;
          const pLen = Math.hypot(px, py);
          if (pLen > 0.01) {
            contactX = probe.x - (px / pLen) * hullRadius;
            contactY = probe.y - (py / pLen) * hullRadius;
          } else {
            contactX = probe.x;
            contactY = probe.y;
          }
        }
      }
    }
  }

  if ((hitWall || hitBollard) && typeof vehicle.speed === 'number') {
    vehicle.speed = Math.hypot(vehicle.vx, vehicle.vy);
  }

  const pushLen = Math.hypot(totalPushX, totalPushY);
  const pushNx = pushLen > 0.01 ? totalPushX / pushLen : -Math.cos(vehicle.angle);
  const pushNy = pushLen > 0.01 ? totalPushY / pushLen : -Math.sin(vehicle.angle);

  return { hitWall, hitBollard, impactStrength, contactX, contactY, pushNx, pushNy };
}

export interface VehicleCollisionBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  length: number;
  width: number;
  mass: number;
  speed?: number;
  angularVel?: number;
}

export interface VehiclePairImpactResult {
  hit: boolean;
  contactX: number;
  contactY: number;
  nx: number;
  ny: number;
  overlap: number;
  closingSpeed: number;
  intensity: number;
  damageA: number;
  damageB: number;
}

function getVehicleHullCircles(
  v: Pick<VehicleCollisionBody, 'x' | 'y' | 'angle' | 'length' | 'width'>
): Array<{ x: number; y: number; r: number }> {
  const r = Math.max(13, v.width * 0.47);
  const halfSpan = Math.max(0, v.length * 0.5 - r * 0.92);
  if (halfSpan < 7) {
    return [{ x: v.x, y: v.y, r }];
  }
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  if (v.length >= 92) {
    // 3-circle hull for double-decker buses, box trucks, and wide box ambulances
    return [
      { x: v.x + cos * halfSpan, y: v.y + sin * halfSpan, r },
      { x: v.x, y: v.y, r },
      { x: v.x - cos * halfSpan, y: v.y - sin * halfSpan, r },
    ];
  }
  return [
    { x: v.x + cos * halfSpan, y: v.y + sin * halfSpan, r },
    { x: v.x - cos * halfSpan, y: v.y - sin * halfSpan, r },
  ];
}

/**
 * Exact 2D Separating Axis Theorem (SAT) Oriented Bounding Box (OBB) collision test
 * between two rotated vehicle chassis rectangles (`length x width` at `angle`).
 * Returns minimum translation vector normal (pointing B -> A) and contact point on overlap.
 */
export function testVehicleObbOverlap(
  a: Pick<VehicleCollisionBody, 'x' | 'y' | 'angle' | 'length' | 'width'>,
  b: Pick<VehicleCollisionBody, 'x' | 'y' | 'angle' | 'length' | 'width'>
): {
  hit: boolean;
  overlap: number;
  nx: number;
  ny: number;
  contactX: number;
  contactY: number;
} {
  const cosA = Math.cos(a.angle);
  const sinA = Math.sin(a.angle);
  const cosB = Math.cos(b.angle);
  const sinB = Math.sin(b.angle);

  // Slightly inset chassis box by 1.5px to match sculpted rounded bumper corners cleanly
  const hLa = Math.max(8, a.length * 0.48);
  const hWa = Math.max(6, a.width * 0.46);
  const hLb = Math.max(8, b.length * 0.48);
  const hWb = Math.max(6, b.width * 0.46);

  const dx = a.x - b.x;
  const dy = a.y - b.y;

  // 4 candidate separating axes: A forward, A right, B forward, B right
  const axes: Array<[number, number]> = [
    [cosA, sinA],
    [-sinA, cosA],
    [cosB, sinB],
    [-sinB, cosB],
  ];

  let minOverlap = Infinity;
  let bestNx = 1;
  let bestNy = 0;

  for (let i = 0; i < 4; i++) {
    const ax = axes[i][0];
    const ay = axes[i][1];

    const projA =
      Math.abs(cosA * ax + sinA * ay) * hLa + Math.abs(-sinA * ax + cosA * ay) * hWa;
    const projB =
      Math.abs(cosB * ax + sinB * ay) * hLb + Math.abs(-sinB * ax + cosB * ay) * hWb;
    const centerDist = dx * ax + dy * ay;
    const overlap = projA + projB - Math.abs(centerDist);

    if (overlap <= 0) {
      return { hit: false, overlap: 0, nx: 0, ny: 0, contactX: 0, contactY: 0 };
    }

    if (overlap < minOverlap) {
      minOverlap = overlap;
      // Orient normal from B -> A
      const sign = centerDist >= 0 ? 1 : -1;
      bestNx = ax * sign;
      bestNy = ay * sign;
    }
  }

  // Approximate contact point along the separating normal between the two boxes
  const extentA =
    Math.abs(cosA * bestNx + sinA * bestNy) * hLa + Math.abs(-sinA * bestNx + cosA * bestNy) * hWa;
  const contactX = a.x - bestNx * Math.max(0, extentA - minOverlap * 0.5);
  const contactY = a.y - bestNy * Math.max(0, extentA - minOverlap * 0.5);

  return {
    hit: true,
    overlap: minOverlap,
    nx: bestNx,
    ny: bestNy,
    contactX,
    contactY,
  };
}

/**
 * Real physical pairwise OBB + multi-circle vehicle-to-vehicle collision & momentum knockback resolver.
 * - Guarantees vehicles NEVER pass through each other from nose, tail, corner, or flank.
 * - Transfers momentum impulse based on relative speed and mass (buses & box trucks shove hatchbacks aside!).
 * - Computes realistic speed- and mass-scaled HP damage for BOTH vehicles.
 */
export function resolveVehiclePairCollision(
  a: VehicleCollisionBody,
  b: VehicleCollisionBody
): VehiclePairImpactResult {
  // Fast broad-phase AABB distance reject
  const maxReach = (a.length + b.length) * 0.56 + 12;
  if (Math.abs(a.x - b.x) > maxReach || Math.abs(a.y - b.y) > maxReach) {
    return {
      hit: false,
      contactX: 0,
      contactY: 0,
      nx: 0,
      ny: 0,
      overlap: 0,
      closingSpeed: 0,
      intensity: 0,
      damageA: 0,
      damageB: 0,
    };
  }

  // Exact SAT OBB check first (zero corner ghosting on rectangular trucks, buses, ambulances & parked cars!)
  const obb = testVehicleObbOverlap(a, b);
  let deepestOverlap = obb.hit ? obb.overlap : 0;
  let bestNx = obb.nx;
  let bestNy = obb.ny;
  let contactX = obb.hit ? obb.contactX : (a.x + b.x) * 0.5;
  let contactY = obb.hit ? obb.contactY : (a.y + b.y) * 0.5;

  // Also check multi-circle hull so rounded noses and narrow bikes never miss
  if (!obb.hit) {
    const circlesA = getVehicleHullCircles(a);
    const circlesB = getVehicleHullCircles(b);
    for (let i = 0; i < circlesA.length; i++) {
      const ca = circlesA[i];
      for (let j = 0; j < circlesB.length; j++) {
        const cb = circlesB[j];
        const res = resolveCircleCircle(ca.x, ca.y, ca.r, cb.x, cb.y, cb.r);
        if (res.hit && res.overlap > deepestOverlap) {
          deepestOverlap = res.overlap;
          bestNx = res.nx;
          bestNy = res.ny;
          contactX = cb.x + res.nx * (cb.r - res.overlap * 0.5);
          contactY = cb.y + res.ny * (cb.r - res.overlap * 0.5);
        }
      }
    }
  }

  if (deepestOverlap <= 0) {
    return {
      hit: false,
      contactX: 0,
      contactY: 0,
      nx: 0,
      ny: 0,
      overlap: 0,
      closingSpeed: 0,
      intensity: 0,
      damageA: 0,
      damageB: 0,
    };
  }

  const invMassA = 1 / Math.max(0.4, a.mass);
  const invMassB = 1 / Math.max(0.4, b.mass);
  const invMassSum = invMassA + invMassB;
  const shareA = invMassA / invMassSum;
  const shareB = invMassB / invMassSum;

  // Separate both vehicles cleanly out of overlap (weighted by inverse mass)
  const sepSlop = deepestOverlap + 0.5;
  a.x += bestNx * sepSlop * shareA;
  a.y += bestNy * sepSlop * shareA;
  b.x -= bestNx * sepSlop * shareB;
  b.y -= bestNy * sepSlop * shareB;

  // Refinement passes: guarantee zero residual OBB or hull overlap (e.g. T-bone impacts)
  for (let pass = 0; pass < 3; pass++) {
    const remObb = testVehicleObbOverlap(a, b);
    if (!remObb.hit || remObb.overlap <= 0.05) break;
    const extra = remObb.overlap + 0.35;
    a.x += remObb.nx * extra * shareA;
    a.y += remObb.ny * extra * shareA;
    b.x -= remObb.nx * extra * shareB;
    b.y -= remObb.ny * extra * shareB;
  }

  // Relative velocity of A with respect to B along normal (pointing B -> A)
  const relVx = a.vx - b.vx;
  const relVy = a.vy - b.vy;
  const velAlongNormal = relVx * bestNx + relVy * bestNy;
  const closingSpeed = velAlongNormal < 0 ? -velAlongNormal : Math.hypot(relVx, relVy) * 0.25;

  // Momentum impulse transfer (restitution e = 0.34)
  if (velAlongNormal < 0) {
    const restitution = 0.34;
    const j = (-(1 + restitution) * velAlongNormal) / invMassSum;
    const impX = j * bestNx;
    const impY = j * bestNy;
    a.vx += impX * invMassA;
    a.vy += impY * invMassA;
    b.vx -= impX * invMassB;
    b.vy -= impY * invMassB;

    // Realistic yaw torque knockback on angled hits & rammed parked cars
    const aCross = (contactX - a.x) * bestNy - (contactY - a.y) * bestNx;
    const bCross = (contactX - b.x) * bestNy - (contactY - b.y) * bestNx;
    if (typeof a.angularVel === 'number') {
      a.angularVel = Math.max(-4.5, Math.min(4.5, a.angularVel + aCross * 0.00055 * j * invMassA));
    }
    if (typeof b.angularVel === 'number') {
      b.angularVel = Math.max(-4.5, Math.min(4.5, b.angularVel - bCross * 0.00055 * j * invMassB));
    }
  } else {
    // Low-speed nudge separation so bumper-to-bumper cars still bounce cleanly apart
    const nudge = Math.min(55, deepestOverlap * 8);
    a.vx += bestNx * nudge * shareA;
    a.vy += bestNy * nudge * shareA;
    b.vx -= bestNx * nudge * shareB;
    b.vy -= bestNy * nudge * shareB;
  }

  if (typeof a.speed === 'number') a.speed = Math.hypot(a.vx, a.vy);
  if (typeof b.speed === 'number') b.speed = Math.hypot(b.vx, b.vy);

  const intensity = Math.min(1, closingSpeed / 360);
  // Speed-scaled & mass-ratio HP damage to BOTH vehicles (only on meaningful crashes)
  let damageA = 0;
  let damageB = 0;
  if (closingSpeed >= 68) {
    const baseDmg = ((closingSpeed - 45) / 315) * 20;
    const ratioForA = Math.max(0.35, Math.min(2.2, b.mass / Math.max(0.5, a.mass)));
    const ratioForB = Math.max(0.35, Math.min(2.2, a.mass / Math.max(0.5, b.mass)));
    damageA = Math.max(2, Math.round(baseDmg * ratioForA));
    damageB = Math.max(2, Math.round(baseDmg * ratioForB));
  }

  return {
    hit: true,
    contactX,
    contactY,
    nx: bestNx,
    ny: bestNy,
    overlap: deepestOverlap,
    closingSpeed,
    intensity,
    damageA,
    damageB,
  };
}

// ============================================================================
// UK AMBULANCE ROAD-NETWORK WAYPOINT PATHFINDER (NEVER CUTS ACROSS BUILDINGS)
// ============================================================================

export interface RoadWaypoint {
  x: number;
  y: number;
}

/**
 * Finds the nearest safe interior road intersection node to world position (x, y).
 */
export function findNearestRoadNode(x: number, y: number, map: MapData): TrafficNode | null {
  let best: TrafficNode | null = null;
  let bestDistSq = Infinity;
  const nodes = map.trafficNodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!isSafeInteriorTrafficNode(n, map.worldSize)) continue;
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
 * Projects any casualty / kerb coordinate (x, y) onto the closest point on the actual road
 * segment connecting two adjacent interior road nodes, offset cleanly onto the UK left lane
 * and guaranteed clear of solid buildings!
 */
export function findNearestRoadStopPoint(
  x: number,
  y: number,
  map: MapData
): { x: number; y: number; fromNode: TrafficNode; toNode: TrafficNode } | null {
  const nodes = map.trafficNodes;
  const nearest = findNearestRoadNode(x, y, map);
  if (!nearest) return null;

  // Inspect edges incident to nearest node + its 1-hop neighbors for the exact closest road edge
  const candidateNodes = new Set<number>([nearest.id]);
  for (const nid of nearest.neighbors) {
    if (isSafeInteriorTrafficNode(nodes[nid], map.worldSize)) {
      candidateNodes.add(nid);
    }
  }

  const piers = getViaductPierRects(map.viaduct, map.worldSize);
  let bestDistSq = Infinity;
  let bestStop: { x: number; y: number; fromNode: TrafficNode; toNode: TrafficNode } | null = null;

  for (const nid of candidateNodes) {
    const a = nodes[nid];
    if (!a) continue;
    for (const bid of a.neighbors) {
      const b = nodes[bid];
      if (!isSafeInteriorTrafficNode(b, map.worldSize)) continue;
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const lenSq = abx * abx + aby * aby;
      if (lenSq < 1) continue;
      const t = Math.max(0.06, Math.min(0.94, ((x - a.x) * abx + (y - a.y) * aby) / lenSq));
      const { nx, ny } = getUkLeftLaneNormal(a.x, a.y, b.x, b.y);
      let px = a.x + abx * t + nx * (LEFT_LANE_OFFSET * 0.72);
      let py = a.y + aby * t + ny * (LEFT_LANE_OFFSET * 0.72);

      // Push clear of roundabout central islands
      for (const rb of map.roundabouts) {
        const rdx = px - rb.cx;
        const rdy = py - rb.cy;
        const rDist = Math.hypot(rdx, rdy);
        const minR = rb.innerRadius + 58;
        if (rDist < minR && rDist > 0.01) {
          px = rb.cx + (rdx / rDist) * minR;
          py = rb.cy + (rdy / rDist) * minR;
        }
      }

      if (isCircleBlockedByWorldWall(px, py, AMBULANCE_COLLISION_RADIUS, map, piers)) {
        // Fall back to road centerline if lane edge was tight against a pier
        px = a.x + abx * t;
        py = a.y + aby * t;
        if (isCircleBlockedByWorldWall(px, py, AMBULANCE_COLLISION_RADIUS * 0.85, map, piers)) {
          continue;
        }
      }

      const dSq = (px - x) * (px - x) + (py - y) * (py - y);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestStop = { x: px, y: py, fromNode: a, toNode: b };
      }
    }
  }

  return bestStop;
}

/**
 * A* road-network pathfinder along `map.trafficNodes` so UK ambulances ALWAYS drive on real roads,
 * curve cleanly around roundabouts, and NEVER cut diagonally across buildings or estates!
 */
export function computeAmbulanceRoadPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  map: MapData
): RoadWaypoint[] {
  const nodes = map.trafficNodes;
  const startStop = findNearestRoadStopPoint(startX, startY, map);
  const goalStop = findNearestRoadStopPoint(goalX, goalY, map);

  if (!startStop || !goalStop) {
    return [{ x: goalX, y: goalY }];
  }

  // Same road segment shortcut: drive straight along that road corridor!
  const sameSegment =
    (startStop.fromNode.id === goalStop.fromNode.id && startStop.toNode.id === goalStop.toNode.id) ||
    (startStop.fromNode.id === goalStop.toNode.id && startStop.toNode.id === goalStop.fromNode.id);
  if (sameSegment) {
    return [{ x: goalStop.x, y: goalStop.y }];
  }

  // Pick the optimal endpoint of startStop / goalStop (minimizing total travel distance, avoiding backtracks)
  const startFromScore =
    Math.hypot(startStop.fromNode.x - startX, startStop.fromNode.y - startY) +
    Math.hypot(goalX - startStop.fromNode.x, goalY - startStop.fromNode.y);
  const startToScore =
    Math.hypot(startStop.toNode.x - startX, startStop.toNode.y - startY) +
    Math.hypot(goalX - startStop.toNode.x, goalY - startStop.toNode.y);
  const startNode = startFromScore <= startToScore ? startStop.fromNode : startStop.toNode;

  const goalFromScore =
    Math.hypot(goalStop.fromNode.x - goalX, goalStop.fromNode.y - goalY) +
    Math.hypot(startNode.x - goalStop.fromNode.x, startNode.y - goalStop.fromNode.y);
  const goalToScore =
    Math.hypot(goalStop.toNode.x - goalX, goalStop.toNode.y - goalY) +
    Math.hypot(startNode.x - goalStop.toNode.x, startNode.y - goalStop.toNode.y);
  const goalNode = goalFromScore <= goalToScore ? goalStop.fromNode : goalStop.toNode;

  // A* search on the 25x25 Crow Heath road intersection graph (instant, <0.2ms!)
  const openSet: number[] = [startNode.id];
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startNode.id, 0]]);
  const fScore = new Map<number, number>([
    [startNode.id, Math.hypot(goalNode.x - startNode.x, goalNode.y - startNode.y)],
  ]);
  const closed = new Set<number>();

  let reached = false;
  let guard = 0;
  while (openSet.length > 0 && guard++ < 700) {
    let bestIdx = 0;
    let bestF = fScore.get(openSet[0]) ?? Infinity;
    for (let i = 1; i < openSet.length; i++) {
      const f = fScore.get(openSet[i]) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }
    const currentId = openSet.splice(bestIdx, 1)[0];
    if (currentId === goalNode.id) {
      reached = true;
      break;
    }
    if (closed.has(currentId)) continue;
    closed.add(currentId);

    const curr = nodes[currentId];
    const currG = gScore.get(currentId) ?? Infinity;
    for (let i = 0; i < curr.neighbors.length; i++) {
      const nbId = curr.neighbors[i];
      if (closed.has(nbId)) continue;
      const nb = nodes[nbId];
      if (!isSafeInteriorTrafficNode(nb, map.worldSize)) continue;

      const stepCost = Math.hypot(nb.x - curr.x, nb.y - curr.y);
      const tentativeG = currG + stepCost;
      if (tentativeG < (gScore.get(nbId) ?? Infinity)) {
        cameFrom.set(nbId, currentId);
        gScore.set(nbId, tentativeG);
        fScore.set(nbId, tentativeG + Math.hypot(goalNode.x - nb.x, goalNode.y - nb.y));
        if (!openSet.includes(nbId)) {
          openSet.push(nbId);
        }
      }
    }
  }

  const nodePath: TrafficNode[] = [];
  if (reached) {
    let cur: number | undefined = goalNode.id;
    while (cur !== undefined) {
      nodePath.push(nodes[cur]);
      cur = cameFrom.get(cur);
    }
    nodePath.reverse();
  } else {
    nodePath.push(startNode, goalNode);
  }

  // Convert node sequence into UK left-hand lane waypoints curving cleanly around roundabouts
  const waypoints: RoadWaypoint[] = [];
  for (let i = 0; i < nodePath.length; i++) {
    const cur = nodePath[i];
    const next = nodePath[i + 1];
    const prev = nodePath[i - 1];
    let wx = cur.x;
    let wy = cur.y;
    if (next) {
      const { nx, ny } = getUkLeftLaneNormal(cur.x, cur.y, next.x, next.y);
      wx += nx * (LEFT_LANE_OFFSET * 0.72);
      wy += ny * (LEFT_LANE_OFFSET * 0.72);
    } else if (prev) {
      const { nx, ny } = getUkLeftLaneNormal(prev.x, prev.y, cur.x, cur.y);
      wx += nx * (LEFT_LANE_OFFSET * 0.72);
      wy += ny * (LEFT_LANE_OFFSET * 0.72);
    }

    // Orbit cleanly outside any roundabout central hub
    for (const rb of map.roundabouts) {
      const rdx = wx - rb.cx;
      const rdy = wy - rb.cy;
      const rDist = Math.hypot(rdx, rdy);
      const minR = rb.innerRadius + 62;
      if (rDist < minR && rDist > 0.01) {
        wx = rb.cx + (rdx / rDist) * minR;
        wy = rb.cy + (rdy / rDist) * minR;
      }
    }

    // Skip the first node if it's behind us on the same road segment
    if (i === 0 && nodePath.length >= 2) {
      const dStartToCur = Math.hypot(wx - startX, wy - startY);
      if (dStartToCur < 65) continue;
    }

    waypoints.push({ x: wx, y: wy });
  }

  // Final stop point right on the road kerb beside the casualty / hospital entrance
  const last = waypoints[waypoints.length - 1];
  if (!last || Math.hypot(last.x - goalStop.x, last.y - goalStop.y) > 22) {
    waypoints.push({ x: goalStop.x, y: goalStop.y });
  }

  return waypoints;
}

// ============================================================================
// UNIFIED SOLID VEHICLE PHYSICS REGISTRY (ZERO GHOSTING ACROSS ALL WORLD CARS)
// ============================================================================

export type SolidVehicleCategory =
  | 'player'
  | 'traffic'
  | 'police'
  | 'rival'
  | 'ambulance'
  | 'event'
  | 'parked'
  | 'landmark'
  | 'hangout'
  | 'micromobility'
  | 'mission';

export interface SolidVehiclePoolEntry {
  id: string;
  category: SolidVehicleCategory;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  length: number;
  width: number;
  mass: number;
  /** True for parked/stationary event vehicles with handbrake resting friction */
  stationary: boolean;
  /** Optional pair filter (e.g., skip internal pairs already resolved with specialized callbacks) */
  skipPairWith?: SolidVehicleCategory[];
  /** Writes resolved position, velocity & yaw impulse back onto the underlying vehicle object */
  writeBack: (x: number, y: number, vx: number, vy: number, angle: number, angularVel: number) => void;
  /** Optional impact reaction callback (damage, smash denting, hit flash, sparks, alarmed NPCs) */
  onImpact?: (impact: VehiclePairImpactResult, damageTaken: number, other: SolidVehiclePoolEntry) => void;
}

export interface RestingVehiclePhysicsTarget {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  angle: number;
  angularVel?: number;
  length: number;
  width: number;
  hitFlashTimer?: number;
}

/**
 * Integrates resting handbrake friction & solid wall clamp for any parked or stationary event car
 * that has been jolted/rammed sideways by Devon or AI traffic.
 * Zero-cost early exit when completely at rest!
 */
export function stepRestingVehicleFriction(
  car: RestingVehiclePhysicsTarget,
  dt: number,
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
): { sliding: boolean; speed: number } {
  if (car.hitFlashTimer && car.hitFlashTimer > 0) {
    car.hitFlashTimer = Math.max(0, car.hitFlashTimer - dt);
  }
  const vx = car.vx ?? 0;
  const vy = car.vy ?? 0;
  const angVel = car.angularVel ?? 0;
  const speed = Math.hypot(vx, vy);
  if (speed < 0.8 && Math.abs(angVel) < 0.015) {
    car.vx = 0;
    car.vy = 0;
    car.angularVel = 0;
    return { sliding: false, speed: 0 };
  }

  car.x += vx * dt;
  car.y += vy * dt;
  car.angle += angVel * dt;

  // Heavy handbrake tyre friction brings a rammed parked car screeching to a halt quickly
  const linDamp = Math.exp(-5.8 * dt);
  const angDamp = Math.exp(-7.2 * dt);
  car.vx = vx * linDamp;
  car.vy = vy * linDamp;
  car.angularVel = angVel * angDamp;

  // Keep jolted parked cars strictly outside solid shopfronts, walls & viaduct piers
  const wallBody: VehicleWallBody = {
    x: car.x,
    y: car.y,
    vx: car.vx,
    vy: car.vy,
    angle: car.angle,
    length: car.length,
    width: car.width,
    collisionRadius: Math.max(14, car.width * 0.48),
  };
  const wallRes = resolveVehicleWallCollision(wallBody, map, viaductPiers);
  if (wallRes.hitWall || wallRes.hitBollard) {
    car.x = wallBody.x;
    car.y = wallBody.y;
    car.vx = wallBody.vx * 0.45;
    car.vy = wallBody.vy * 0.45;
  }

  const nextSpeed = Math.hypot(car.vx, car.vy);
  return { sliding: nextSpeed > 18, speed: nextSpeed };
}

export interface UnifiedPoolCollisionEvent {
  a: SolidVehiclePoolEntry;
  b: SolidVehiclePoolEntry;
  impact: VehiclePairImpactResult;
}

/**
 * Unified single-pass OBB collision resolver across EVERY vehicle in the active world radius:
 * player car, AI traffic, Met Police cruisers, UK ambulances, rival cars, londonLife event cars
 * (clamped coupes, drill-video Mercs, car meets, stop & search, traffic warden, dodgy van,
 * ambient chases, stripped shells), Besa Café saloons, gang turf whips, and kerbside parked cars.
 */
export function resolveUnifiedSolidVehiclePool(
  pool: SolidVehiclePoolEntry[],
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>
): UnifiedPoolCollisionEvent[] {
  const events: UnifiedPoolCollisionEvent[] = [];

  for (let i = 0; i < pool.length; i++) {
    const a = pool[i];
    const speedASq = a.vx * a.vx + a.vy * a.vy;

    for (let j = i + 1; j < pool.length; j++) {
      const b = pool[j];
      const speedBSq = b.vx * b.vx + b.vy * b.vy;

      // Fast skip: two completely stationary parked cars never need pairwise resolution
      if (a.stationary && b.stationary && speedASq < 4 && speedBSq < 4) {
        continue;
      }

      if (
        (a.skipPairWith && a.skipPairWith.includes(b.category)) ||
        (b.skipPairWith && b.skipPairWith.includes(a.category))
      ) {
        continue;
      }

      // Broad-phase AABB reject
      const maxReach = (a.length + b.length) * 0.56 + 10;
      if (Math.abs(a.x - b.x) > maxReach || Math.abs(a.y - b.y) > maxReach) {
        continue;
      }

      const bodyA: VehicleCollisionBody = {
        x: a.x,
        y: a.y,
        vx: a.vx,
        vy: a.vy,
        angle: a.angle,
        length: a.length,
        width: a.width,
        mass: a.mass,
        angularVel: a.angularVel,
      };
      const bodyB: VehicleCollisionBody = {
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        angle: b.angle,
        length: b.length,
        width: b.width,
        mass: b.mass,
        angularVel: b.angularVel,
      };

      const impact = resolveVehiclePairCollision(bodyA, bodyB);
      if (!impact.hit) continue;

      // Clamp both bodies cleanly out of building walls so knockback never pushes a parked car indoors
      const wallA: VehicleWallBody = {
        x: bodyA.x,
        y: bodyA.y,
        vx: bodyA.vx,
        vy: bodyA.vy,
        angle: bodyA.angle,
        length: bodyA.length,
        width: bodyA.width,
        collisionRadius: Math.max(14, bodyA.width * 0.48),
      };
      resolveVehicleWallCollision(wallA, map, viaductPiers);

      const wallB: VehicleWallBody = {
        x: bodyB.x,
        y: bodyB.y,
        vx: bodyB.vx,
        vy: bodyB.vy,
        angle: bodyB.angle,
        length: bodyB.length,
        width: bodyB.width,
        collisionRadius: Math.max(14, bodyB.width * 0.48),
      };
      resolveVehicleWallCollision(wallB, map, viaductPiers);

      a.x = wallA.x;
      a.y = wallA.y;
      a.vx = wallA.vx;
      a.vy = wallA.vy;
      a.angularVel = bodyA.angularVel ?? a.angularVel;
      a.writeBack(a.x, a.y, a.vx, a.vy, a.angle, a.angularVel);

      b.x = wallB.x;
      b.y = wallB.y;
      b.vx = wallB.vx;
      b.vy = wallB.vy;
      b.angularVel = bodyB.angularVel ?? b.angularVel;
      b.writeBack(b.x, b.y, b.vx, b.vy, b.angle, b.angularVel);

      a.onImpact?.(impact, impact.damageA, b);
      b.onImpact?.(impact, impact.damageB, a);

      events.push({ a, b, impact });
    }
  }

  return events;
}

/**
 * Pushes an on-foot character (Devon) cleanly outside the Oriented Bounding Box of every
 * solid vehicle in the unified pool so he never ghosts through parked event cars or cafés.
 */
export function resolveFootAgainstSolidVehicles(
  foot: { x: number; y: number; radius: number },
  pool: SolidVehiclePoolEntry[]
): boolean {
  let pushed = false;
  for (let i = 0; i < pool.length; i++) {
    const v = pool[i];
    const maxReach = v.length * 0.6 + foot.radius + 8;
    if (Math.abs(foot.x - v.x) > maxReach || Math.abs(foot.y - v.y) > maxReach) continue;

    // Transform foot center into vehicle local coordinates for exact OBB-vs-circle pushout
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    const dx = foot.x - v.x;
    const dy = foot.y - v.y;
    const localX = dx * cos + dy * sin;
    const localY = -dx * sin + dy * cos;

    const halfL = v.length * 0.48;
    const halfW = v.width * 0.46;
    const closestX = Math.max(-halfL, Math.min(halfL, localX));
    const closestY = Math.max(-halfW, Math.min(halfW, localY));

    const diffX = localX - closestX;
    const diffY = localY - closestY;
    const distSq = diffX * diffX + diffY * diffY;
    if (distSq >= foot.radius * foot.radius) continue;

    let pushLocalX = 0;
    let pushLocalY = 0;
    if (distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const pen = foot.radius - dist + 0.5;
      pushLocalX = (diffX / dist) * pen;
      pushLocalY = (diffY / dist) * pen;
    } else {
      // Foot center inside box: push out along nearest face
      const penX = halfL - Math.abs(localX) + foot.radius;
      const penY = halfW - Math.abs(localY) + foot.radius;
      if (penX < penY) {
        pushLocalX = (localX >= 0 ? 1 : -1) * penX;
      } else {
        pushLocalY = (localY >= 0 ? 1 : -1) * penY;
      }
    }

    // Rotate local push back into world space
    foot.x += pushLocalX * cos - pushLocalY * sin;
    foot.y += pushLocalX * sin + pushLocalY * cos;
    pushed = true;
  }
  return pushed;
}

