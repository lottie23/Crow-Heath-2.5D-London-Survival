import {
  ArrestSummary,
  Bollard,
  Building,
  CarState,
  ControlMode,
  CUSTODY_BAIL_FEE,
  CUSTODY_DURATION,
  DEFAULT_TURF_FRONTS,
  FirearmId,
  FOOD_MENU,
  FoodItemId,
  FoodShop,
  FootEnemy,
  getVehicleSpec,
  InputState,
  KEVLAR_VEST_PRICE,
  KnockdownPhase,
  LAUNDERING_FEE_BASE,
  LAUNDERING_FEE_UPGRADED,
  LAUNDERING_UPGRADE_PRICE,
  MacheteId,
  MACHETES,
  MapData,
  MeleeAttackType,
  NpcHeadwear,
  ParkedBus,
  PISTOL_AMMO_PACK,
  PISTOL_AMMO_PRICE,
  PlayableVehicleId,
  PlayerFootState,
  RobbableShop,
  SaveData,
  SHOTGUN_AMMO_PACK,
  SHOTGUN_AMMO_PRICE,
  SprayGarageZone,
  TURF_FRONTS,
  TurfFrontId,
  UNDERGROUND_ARMS_MIN_MISSION,
  UNDERGROUND_ARMS_MIN_REP,
  VEHICLE_LIST,
  VEHICLE_MOD_PRICES,
  VEHICLES,
  VehicleId,
  VehicleModState,
  VehicleSpec,
  ViaductData,
} from './types';

export interface StepCarResult {
  impactStrength: number;
  hitWall: boolean;
  hitBollard: boolean;
}

export const VIEWPORT_CULL_MARGIN = 300;
export const SHOP_ROB_DURATION = 3.0;
export const SHOP_SHUTTER_COOLDOWN = 90.0;
export const SHOP_ROB_RADIUS = 48;
export const GATSO_SPEED_THRESHOLD = 237; // 45 mph (237 * 0.19 = 45.03 mph)
export const GATSO_SPEED_MPH_THRESHOLD = 45;
export const GATSO_FINE_AMOUNT = 10;

export const MELEE_STATS: Record<
  Exclude<MeleeAttackType, 'none'>,
  { damage: number; reach: number; arcCos: number; duration: number; cooldown: number; knockback: number; knockdown: number }
> = {
  punch: {
    damage: 38,
    reach: 48,
    arcCos: 0.15, // wide forward punch cone
    duration: 0.17,
    cooldown: 0.18,
    knockback: 185,
    knockdown: 0.36,
  },
  kick: {
    damage: 58,
    reach: 66,
    arcCos: -0.05, // sweeping roundhouse/front kick reach
    duration: 0.28,
    cooldown: 0.36,
    knockback: 340,
    knockdown: 1.55,
  },
};

export const TASER_STUN_DURATION = 2.0;
export const TASER_BREAKFREE_REDUCTION = 0.42;
export const AUTO_EJECT_FOOT_HP = 35;

/**
 * Viewport frustum culling helper (default 300px margin around camera viewport).
 * Ensures off-screen props, buildings, lights, and clutter are skipped for locked 60fps mobile perf.
 */
export function isInViewportFrustum(
  x: number,
  y: number,
  halfW: number,
  halfH: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  margin = VIEWPORT_CULL_MARGIN
): boolean {
  const limitX = viewW * 0.5 + margin + halfW;
  const limitY = viewH * 0.5 + margin + halfH;
  return Math.abs(x - camX) <= limitX && Math.abs(y - camY) <= limitY;
}

/**
 * Pure arcade 2.5D top-down driving + drift physics step (supports all 10 WHIPZ cars & hijacked AI vehicles).
 */
export function stepCarPhysics(
  car: CarState,
  input: InputState,
  dt: number,
  mods?: VehicleModState
): void {
  const spec = applyVehicleModsToSpec(getVehicleSpec(car.vehicleId), mods);
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);

  // Destroyed / 0 HP car: cut engine thrust immediately and apply strong handbrake friction to halt naturally
  if (car.wrecked || car.hp <= 0) {
    const brakeDecay = Math.exp(-6.4 * clampedDt);
    car.vx *= brakeDecay;
    car.vy *= brakeDecay;
    if (Math.hypot(car.vx, car.vy) < 8) {
      car.vx = 0;
      car.vy = 0;
    }
    car.x += car.vx * clampedDt;
    car.y += car.vy * clampedDt;
    car.angularVel = 0;
    car.steerAngle = (car.steerAngle ?? 0) * Math.exp(-10 * clampedDt);
    car.speed = Math.hypot(car.vx, car.vy);
    car.lateralSpeed = 0;
    car.drifting = false;
    return;
  }

  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);

  let forwardVel = car.vx * cos + car.vy * sin;
  let lateralVel = -car.vx * sin + car.vy * cos;

  if (input.gas) {
    forwardVel += spec.accel * clampedDt;
  } else if (input.brake) {
    if (forwardVel > 25) {
      forwardVel -= spec.brakeForce * clampedDt;
    } else {
      forwardVel -= spec.accel * 0.65 * clampedDt;
    }
  } else {
    const drag = Math.exp(-2.05 * clampedDt);
    forwardVel *= drag;
    if (Math.abs(forwardVel) < 4) forwardVel = 0;
  }

  if (forwardVel > spec.maxSpeed) forwardVel = spec.maxSpeed;
  if (forwardVel < -spec.reverseSpeed) forwardVel = -spec.reverseSpeed;

  // Responsive steering curve from pull-out through top speed (eliminates straight-line understeer)
  const absFwd = Math.abs(forwardVel);
  const speedRatio = absFwd < 4 ? 0 : Math.min(1, Math.pow(absFwd / 105, 0.72));
  const digitalSteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const analogSteer =
    typeof input.analogSteer === 'number' && Math.abs(input.analogSteer) > 0.04
      ? Math.max(-1, Math.min(1, input.analogSteer))
      : 0;
  const steerDir = digitalSteer !== 0 ? digitalSteer : analogSteer;
  const reverseFlip = forwardVel < -10 ? -1 : 1;

  // Deliberate handbrake drift or deep slide only (never force-drift sports/stolen cars into straight ploughs)
  const handbrakeDrift = input.handbrake && absFwd > 85;
  const deepSlide = steerDir !== 0 && absFwd > spec.maxSpeed * 0.64 && Math.abs(lateralVel) > 96;
  const wantDrift = handbrakeDrift || deepSlide;

  const turnBoost = handbrakeDrift ? 1.24 : 1.06;
  const highSpeedDamp = 1 - Math.min(0.22, (absFwd / Math.max(1, spec.maxSpeed)) * 0.2);
  const targetAngularVel =
    steerDir * spec.turnRate * speedRatio * turnBoost * highSpeedDamp * reverseFlip;
  const steerBlend = 1 - Math.exp(-18 * clampedDt);
  car.angularVel = car.angularVel + (targetAngularVel - car.angularVel) * steerBlend;
  car.angle += car.angularVel * clampedDt;

  // Smoothly articulate visible front wheels toward steering angle
  const targetSteer = steerDir * 0.44;
  const prevSteer = car.steerAngle ?? 0;
  car.steerAngle = prevSteer + (targetSteer - prevSteer) * (1 - Math.exp(-15 * clampedDt));

  if (input.handbrake && absFwd > 32) {
    forwardVel *= Math.exp(-2.1 * clampedDt);
  }

  // Strong velocity-aligned tyre grip when cornering normally; controlled rear slide on handbrake
  const grip = wantDrift ? Math.max(spec.driftGrip, 3.2) : Math.max(spec.normalGrip, 9.2);
  lateralVel *= Math.exp(-grip * clampedDt);

  if (handbrakeDrift && steerDir !== 0) {
    lateralVel -= steerDir * 28 * clampedDt;
  }

  const newCos = Math.cos(car.angle);
  const newSin = Math.sin(car.angle);
  car.vx = newCos * forwardVel - newSin * lateralVel;
  car.vy = newSin * forwardVel + newCos * lateralVel;

  car.x += car.vx * clampedDt;
  car.y += car.vy * clampedDt;

  car.speed = Math.hypot(car.vx, car.vy);
  car.lateralSpeed = Math.abs(lateralVel);
  car.drifting =
    (Math.abs(lateralVel) > 54 && car.speed > 130) ||
    (input.handbrake && car.speed > 105);
}

/**
 * Pure 2.5D top-down on-foot movement step for Devon.
 */
export function stepOnFootMovement(
  foot: PlayerFootState,
  moveX: number,
  moveY: number,
  sprint: boolean,
  dt: number
): void {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);

  if (foot.stunTimer > 0 || foot.knockdownState === 'knocked_down' || foot.knockdownState === 'getting_up') {
    if (foot.knockdownState !== 'knocked_down') {
      foot.vx *= Math.exp(-10 * clampedDt);
      foot.vy *= Math.exp(-10 * clampedDt);
    }
    foot.sprinting = false;
    return;
  }

  const mag = Math.hypot(moveX, moveY);
  if (mag > 0.01) {
    const nx = moveX / mag;
    const ny = moveY / mag;
    const analogScale = Math.min(1, Math.max(0.35, mag));
    const baseSpeed = (sprint ? 225 : 148) * analogScale;
    const swingPhase = foot.attackPhase ?? 'idle';
    const attackSlow =
      swingPhase === 'windup'
        ? 0.45
        : swingPhase === 'recovery'
        ? 0.56
        : foot.attackTimer > 0
        ? 0.72
        : 1.0;
    const targetVx = nx * baseSpeed * attackSlow;
    const targetVy = ny * baseSpeed * attackSlow;
    const accelLerp = 1 - Math.exp(-16 * clampedDt);
    foot.vx += (targetVx - foot.vx) * accelLerp;
    foot.vy += (targetVy - foot.vy) * accelLerp;

    const targetAngle = Math.atan2(ny, nx);
    let diff = targetAngle - foot.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    foot.angle += diff * Math.min(1, 15 * clampedDt);
    foot.sprinting = sprint;
  } else {
    const damp = Math.exp(-12 * clampedDt);
    foot.vx *= damp;
    foot.vy *= damp;
    if (Math.hypot(foot.vx, foot.vy) < 4) {
      foot.vx = 0;
      foot.vy = 0;
    }
    foot.sprinting = false;
  }

  foot.x += foot.vx * clampedDt;
  foot.y += foot.vy * clampedDt;
  const dist = Math.hypot(foot.vx, foot.vy) * clampedDt;
  foot.walkCycle += dist * 0.11;
}

/**
 * Checks whether a melee strike (punch/machete slash or kick) from attacker hits a target circle.
 * When armed with a machete, 'punch' becomes a metallic blade slash with extended reach and wider cleave arc.
 */
export function checkMeleeHit(
  attackerX: number,
  attackerY: number,
  attackerAngle: number,
  targetX: number,
  targetY: number,
  targetRadius: number,
  attackType: Exclude<MeleeAttackType, 'none'>,
  macheteId: MacheteId | null = null
): boolean {
  const stats = MELEE_STATS[attackType];
  let reach = stats.reach;
  let arcCos = stats.arcCos;
  if (attackType === 'punch' && macheteId) {
    const spec = MACHETES[macheteId];
    reach = stats.reach + spec.rangeBonus;
    arcCos = Math.cos(spec.cleaveHalfAngle);
  }
  const dx = targetX - attackerX;
  const dy = targetY - attackerY;
  const dist = Math.hypot(dx, dy);
  if (dist > reach + targetRadius) return false;
  if (dist < 0.001) return true;
  const fx = Math.cos(attackerAngle);
  const fy = Math.sin(attackerAngle);
  const dot = (dx / dist) * fx + (dy / dist) * fy;
  return dot >= arcCos;
}

/**
 * Reduces Devon's electric taser stun timer when rapidly tapping Punch or Kick.
 */
export function applyTaserBreakFreeTap(stunTimer: number): number {
  if (stunTimer <= 0) return 0;
  return Math.max(0, stunTimer - TASER_BREAKFREE_REDUCTION);
}

/**
 * Absorbs incoming on-foot damage into Kevlar Puffer Vest armor first before reducing HP.
 */
export function applyDevonFootDamage(
  hp: number,
  armor: number,
  damage: number
): { hp: number; armor: number; armorAbsorbed: number; hpDamage: number } {
  const dmg = Math.max(0, damage);
  const armorAbsorbed = Math.min(Math.max(0, armor), dmg);
  const nextArmor = Math.max(0, armor - armorAbsorbed);
  const hpDamage = dmg - armorAbsorbed;
  const nextHp = Math.max(0, hp - hpDamage);
  return {
    hp: nextHp,
    armor: nextArmor,
    armorAbsorbed,
    hpDamage,
  };
}

/**
 * Pure shop robbery progression step (3.0s circular timer, 90s shutter cooldown).
 * Strictly requires Devon to hold an equipped machete; Serrated Jungle Machete intimidates clerks 30% faster.
 */
export function stepShopRobbery(
  shop: RobbableShop,
  devonOnFoot: boolean,
  devonX: number,
  devonY: number,
  devonStunned: boolean,
  dt: number,
  equippedMachete: MacheteId | null = null
): { completed: boolean; started: boolean; active: boolean; missingMachete: boolean } {
  if (shop.alarmTimer > 0) {
    shop.alarmTimer = Math.max(0, shop.alarmTimer - dt);
  }
  if (shop.shutterTimer > 0) {
    shop.shutterTimer = Math.max(0, shop.shutterTimer - dt);
    shop.robProgress = 0;
    if (shop.shutterTimer <= 0) {
      shop.keeperSpawned = false;
    }
    return { completed: false, started: false, active: false, missingMachete: false };
  }

  const inZone =
    devonOnFoot &&
    !devonStunned &&
    Math.hypot(devonX - shop.doorX, devonY - shop.doorY) <= SHOP_ROB_RADIUS;

  if (!inZone) {
    shop.robProgress = Math.max(0, shop.robProgress - dt * 1.4);
    return { completed: false, started: false, active: false, missingMachete: false };
  }

  // Strict lock: shops can ONLY be robbed while carrying an equipped machete
  if (!equippedMachete) {
    shop.robProgress = 0;
    return { completed: false, started: false, active: false, missingMachete: true };
  }

  const wasZero = shop.robProgress <= 0.01;
  const speedMult = MACHETES[equippedMachete].robSpeedMultiplier;
  shop.robProgress += dt * speedMult;

  if (shop.robProgress >= SHOP_ROB_DURATION) {
    shop.robProgress = 0;
    shop.shutterTimer = SHOP_SHUTTER_COOLDOWN;
    shop.alarmTimer = 14;
    return { completed: true, started: wasZero, active: false, missingMachete: false };
  }

  return { completed: false, started: wasZero, active: true, missingMachete: false };
}

/**
 * Resolves a circle collider against an axis-aligned rectangle.
 */
export function resolveCircleRect(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { hit: boolean; nx: number; ny: number; overlap: number } {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) {
    return { hit: false, nx: 0, ny: 0, overlap: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    return {
      hit: true,
      nx: dx / dist,
      ny: dy / dist,
      overlap: radius - dist,
    };
  }

  const leftPen = cx - rx;
  const rightPen = rx + rw - cx;
  const topPen = cy - ry;
  const bottomPen = ry + rh - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

  if (minPen === leftPen) return { hit: true, nx: -1, ny: 0, overlap: leftPen + radius };
  if (minPen === rightPen) return { hit: true, nx: 1, ny: 0, overlap: rightPen + radius };
  if (minPen === topPen) return { hit: true, nx: 0, ny: -1, overlap: topPen + radius };
  return { hit: true, nx: 0, ny: 1, overlap: bottomPen + radius };
}

/**
 * Resolves circle vs circle collision.
 */
export function resolveCircleCircle(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number
): { hit: boolean; nx: number; ny: number; overlap: number } {
  const dx = ax - bx;
  const dy = ay - by;
  const minDist = ar + br;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) {
    return { hit: false, nx: 0, ny: 0, overlap: 0 };
  }
  const dist = Math.sqrt(distSq);
  if (dist < 0.0001) {
    return { hit: true, nx: 1, ny: 0, overlap: minDist };
  }
  return {
    hit: true,
    nx: dx / dist,
    ny: dy / dist,
    overlap: minDist - dist,
  };
}

/**
 * Axis-aligned rectangle overlap test (used by strict grid alignment unit tests).
 */
export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Checks whether a vehicle fits cleanly between two adjacent estate bollards.
 */
export function canVehiclePassBollards(
  vehicleCollisionRadius: number,
  gapCenterDist: number,
  bollardRadius: number
): boolean {
  const clearOpening = gapCenterDist - bollardRadius * 2;
  return vehicleCollisionRadius * 2 < clearOpening;
}

/**
 * Returns the solid pier rectangles of the Crow Heath Railway Viaduct.
 */
export function getViaductPierRects(
  viaduct: ViaductData,
  worldSize: number
): Array<{ x: number; y: number; w: number; h: number }> {
  const piers: Array<{ x: number; y: number; w: number; h: number }> = [];
  const sorted = [...viaduct.arches]
    .filter((a) => a.open)
    .sort((a, b) => a.x - b.x);

  let cursor = 0;
  for (const arch of sorted) {
    if (arch.x > cursor) {
      piers.push({ x: cursor, y: viaduct.y, w: arch.x - cursor, h: viaduct.h });
    }
    cursor = arch.x + arch.w;
  }
  if (cursor < worldSize) {
    piers.push({ x: cursor, y: viaduct.y, w: worldSize - cursor, h: viaduct.h });
  }
  return piers;
}

/**
 * Checks if a world point (car OR on-foot Devon) is sheltered underneath
 * an open brick Railway Viaduct Arch tunnel.
 */
export function isUnderRailwayArch(x: number, y: number, viaduct: ViaductData): boolean {
  if (y < viaduct.y || y > viaduct.y + viaduct.h) return false;
  for (const arch of viaduct.arches) {
    if (arch.open && x >= arch.x && x <= arch.x + arch.w) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves any vehicle or pedestrian body against all static world obstacles,
 * roundabouts, viaduct piers, bollards, and solid urban street props.
 */
export function resolveWorldCollisions(
  body: { x: number; y: number; vx: number; vy: number },
  radius: number,
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>,
  isPedestrian = false
): StepCarResult {
  let maxImpact = 0;
  let hitWall = false;
  let hitBollard = false;

  const applyBounce = (nx: number, ny: number, overlap: number, restitution = 0.25) => {
    body.x += nx * overlap;
    body.y += ny * overlap;
    const vn = body.vx * nx + body.vy * ny;
    if (vn < 0) {
      const impact = Math.min(1, Math.abs(vn) / 380);
      if (impact > maxImpact) maxImpact = impact;
      const bounce = isPedestrian ? 0 : restitution;
      body.vx -= (1 + bounce) * vn * nx;
      body.vy -= (1 + bounce) * vn * ny;
      if (!isPedestrian) {
        body.vx *= 0.94;
        body.vy *= 0.94;
      }
    }
  };

  const pad = 34 + radius;
  if (body.x < pad) {
    applyBounce(1, 0, pad - body.x, 0.2);
    hitWall = true;
  } else if (body.x > map.worldSize - pad) {
    applyBounce(-1, 0, body.x - (map.worldSize - pad), 0.2);
    hitWall = true;
  }
  if (body.y < pad) {
    applyBounce(0, 1, pad - body.y, 0.2);
    hitWall = true;
  } else if (body.y > map.worldSize - pad) {
    applyBounce(0, -1, body.y - (map.worldSize - pad), 0.2);
    hitWall = true;
  }

  // All Roundabout central islands
  for (let r = 0; r < map.roundabouts.length; r++) {
    const rb = map.roundabouts[r];
    if (Math.abs(body.x - rb.cx) > rb.innerRadius + radius + 6) continue;
    if (Math.abs(body.y - rb.cy) > rb.innerRadius + radius + 6) continue;
    const island = resolveCircleCircle(
      body.x,
      body.y,
      radius,
      rb.cx,
      rb.cy,
      rb.innerRadius - 6
    );
    if (island.hit) {
      applyBounce(island.nx, island.ny, island.overlap, 0.28);
      hitWall = true;
    }
  }

  // O(1) Spatial Grid Collision Query: inspect ONLY the local cells intersecting (body.x, body.y)
  const blockSize = map.blockSize || 1000;
  const queryMargin = radius + 90;
  const minCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor((body.x - queryMargin) / blockSize)));
  const maxCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor((body.x + queryMargin) / blockSize)));
  const minRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor((body.y - queryMargin) / blockSize)));
  const maxRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor((body.y + queryMargin) / blockSize)));

  for (let row = minRow; row <= maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = minCol; col <= maxCol; col++) {
      const cell = gridRow[col];

      // Buildings in this block
      const cBuildings = cell.buildings;
      for (let i = 0; i < cBuildings.length; i++) {
        const b: Building = cBuildings[i];
        if (b.solid === false) continue;
        if (
          body.x + radius < b.x ||
          body.x - radius > b.x + b.w ||
          body.y + radius < b.y ||
          body.y - radius > b.y + b.h
        ) {
          continue;
        }
        const res = resolveCircleRect(body.x, body.y, radius, b.x, b.y, b.w, b.h);
        if (res.hit) {
          applyBounce(res.nx, res.ny, res.overlap, 0.24);
          hitWall = true;
        }
      }

      // Estate concrete bollards in this block
      const cBollards = cell.bollards;
      for (let i = 0; i < cBollards.length; i++) {
        const bol: Bollard = cBollards[i];
        if (Math.abs(body.x - bol.x) > radius + bol.radius + 4) continue;
        if (Math.abs(body.y - bol.y) > radius + bol.radius + 4) continue;
        const res = resolveCircleCircle(body.x, body.y, radius, bol.x, bol.y, bol.radius);
        if (res.hit) {
          applyBounce(res.nx, res.ny, res.overlap, 0.35);
          hitBollard = true;
        }
      }

      // Solid urban props (skips, phone boxes, Gatso cameras, pedestrian railings)
      const cProps = cell.props;
      for (let i = 0; i < cProps.length; i++) {
        const prop = cProps[i];
        if (!prop.solid || prop.smashed) continue;
        const pw = Math.abs(Math.sin(prop.angle)) > 0.7 ? prop.h : prop.w;
        const ph = Math.abs(Math.sin(prop.angle)) > 0.7 ? prop.w : prop.h;
        const rx = prop.x - pw * 0.5;
        const ry = prop.y - ph * 0.5;
        if (
          body.x + radius < rx ||
          body.x - radius > rx + pw ||
          body.y + radius < ry ||
          body.y - radius > ry + ph
        ) {
          continue;
        }
        const res = resolveCircleRect(body.x, body.y, radius, rx, ry, pw, ph);
        if (res.hit) {
          applyBounce(res.nx, res.ny, res.overlap, 0.28);
          hitWall = true;
        }
      }

      // Curb-parked residential civilian hatchbacks, saloons & industrial lorries
      const cParked = cell.parkedCars;
      for (let i = 0; i < cParked.length; i++) {
        const pc = cParked[i];
        const vertical = Math.abs(Math.sin(pc.angle)) > 0.7;
        const pw = vertical ? pc.width : pc.length;
        const ph = vertical ? pc.length : pc.width;
        const rx = pc.x - pw * 0.5;
        const ry = pc.y - ph * 0.5;
        if (
          body.x + radius < rx ||
          body.x - radius > rx + pw ||
          body.y + radius < ry ||
          body.y - radius > ry + ph
        ) {
          continue;
        }
        const res = resolveCircleRect(body.x, body.y, radius, rx, ry, pw, ph);
        if (res.hit) {
          applyBounce(res.nx, res.ny, res.overlap, 0.3);
          hitWall = true;
        }
      }
    }
  }

  // Viaduct brick piers (only when vertically near the Railway Viaduct!)
  if (
    body.y + radius >= map.viaduct.y - 4 &&
    body.y - radius <= map.viaduct.y + map.viaduct.h + 4
  ) {
    for (let i = 0; i < viaductPiers.length; i++) {
      const p = viaductPiers[i];
      if (
        body.x + radius < p.x ||
        body.x - radius > p.x + p.w ||
        body.y + radius < p.y ||
        body.y - radius > p.y + p.h
      ) {
        continue;
      }
      const res = resolveCircleRect(body.x, body.y, radius, p.x, p.y, p.w, p.h);
      if (res.hit) {
        applyBounce(res.nx, res.ny, res.overlap, 0.25);
        hitWall = true;
      }
    }
  }

  for (let i = 0; i < map.buses.length; i++) {
    const bus: ParkedBus = map.buses[i];
    if (
      body.x + radius < bus.x ||
      body.x - radius > bus.x + bus.w ||
      body.y + radius < bus.y ||
      body.y - radius > bus.y + bus.h
    ) {
      continue;
    }
    const res = resolveCircleRect(body.x, body.y, radius, bus.x, bus.y, bus.w, bus.h);
    if (res.hit) {
      applyBounce(res.nx, res.ny, res.overlap, 0.3);
      hitWall = true;
    }
  }

  return {
    impactStrength: maxImpact,
    hitWall,
    hitBollard,
  };
}

/**
 * Checks whether a world coordinate is passing over an estate/residential speed bump (O(1) spatial grid).
 */
export function isOnSpeedBump(x: number, y: number, map: MapData): boolean {
  const bs = map.blockSize || 1000;
  const c = Math.max(0, Math.min(map.gridCols - 1, Math.floor(x / bs)));
  const r = Math.max(0, Math.min(map.gridRows - 1, Math.floor(y / bs)));
  for (let row = Math.max(0, r - 1); row <= Math.min(map.gridRows - 1, r + 1); row++) {
    const gridRow = map.cityGrid[row];
    for (let col = Math.max(0, c - 1); col <= Math.min(map.gridCols - 1, c + 1); col++) {
      const bumps = gridRow[col].speedBumps;
      for (let i = 0; i < bumps.length; i++) {
        const sb = bumps[i];
        if (x >= sb.x && x <= sb.x + sb.w && y >= sb.y && y <= sb.y + sb.h) {
          return true;
        }
      }
    }
  }
  return false;
}

export function calculateWantedStars(
  hotCash: number,
  extraHeatPoints = 0,
  hotCashBonusFactor = 1
): number {
  const effectiveCash = hotCashBonusFactor > 0 ? hotCash / hotCashBonusFactor : hotCash;
  const score = effectiveCash + extraHeatPoints;
  if (score >= 3800) return 5;
  if (score >= 2400) return 4;
  if (score >= 1400) return 3;
  if (score >= 600) return 2;
  if (score >= 100) return 1;
  return 0;
}

/**
 * Returns true if the player has enough Banked Cash to buy at least one unowned WHIPZ car.
 */
export function hasAffordableUnownedCar(
  bankedCash: number,
  unlockedVehicles: VehicleId[]
): boolean {
  for (const spec of VEHICLE_LIST) {
    if (!unlockedVehicles.includes(spec.id as VehicleId) && bankedCash >= spec.price) {
      return true;
    }
  }
  return false;
}

/**
 * Finds the nearest clear, collision-free curbside road spot next to Devon
 * for WHIPZ vehicle delivery (aligned with the road direction).
 */
export function findNearestCurbsideRoadSpot(
  devonX: number,
  devonY: number,
  map: MapData,
  viaductPiers: Array<{ x: number; y: number; w: number; h: number }>,
  carRadius: number
): { x: number; y: number; angle: number } {
  const testRadius = Math.max(carRadius + 4, 22);

  const isSpotClear = (x: number, y: number): boolean => {
    if (x < 90 || x > map.worldSize - 90 || y < 90 || y > map.worldSize - 90) return false;
    const probe = { x, y, vx: 0, vy: 0 };
    const col = resolveWorldCollisions(probe, testRadius, map, viaductPiers, false);
    return !col.hitWall && !col.hitBollard;
  };

  const preferredDist = 96;
  const bs = map.blockSize || 1000;
  const centerCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor(devonX / bs)));
  const centerRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor(devonY / bs)));

  const searchRadius = (
    cellRad: number
  ): { x: number; y: number; angle: number; score: number } | null => {
    let found: { x: number; y: number; angle: number; score: number } | null = null;
    const r0 = Math.max(0, centerRow - cellRad);
    const r1 = Math.min(map.gridRows - 1, centerRow + cellRad);
    const c0 = Math.max(0, centerCol - cellRad);
    const c1 = Math.min(map.gridCols - 1, centerCol + cellRad);

    for (let row = r0; row <= r1; row++) {
      const gridRow = map.cityGrid[row];
      for (let col = c0; col <= c1; col++) {
        const roads = gridRow[col].roads;
        for (let i = 0; i < roads.length; i++) {
          const road = roads[i];
          if (road.kind === 'courtyard' && Math.min(road.w, road.h) < 110 && carRadius > 14) {
            continue;
          }
          const margin = Math.min(36, Math.min(road.w, road.h) * 0.35);
          if (road.w < margin * 2 || road.h < margin * 2) continue;

          const clampedX = Math.max(road.x + margin, Math.min(devonX, road.x + road.w - margin));
          const clampedY = Math.max(road.y + margin, Math.min(devonY, road.y + road.h - margin));
          const horizontal = road.w >= road.h;
          const baseAngle = horizontal ? 0 : Math.PI / 2;

          const offsets = [0, 62, -62, 124, -124, 186, -186];
          for (const off of offsets) {
            const cx = horizontal
              ? Math.max(road.x + margin, Math.min(clampedX + off, road.x + road.w - margin))
              : clampedX;
            const cy = horizontal
              ? clampedY
              : Math.max(road.y + margin, Math.min(clampedY + off, road.y + road.h - margin));

            if (!isSpotClear(cx, cy)) continue;

            const d = Math.hypot(cx - devonX, cy - devonY);
            const tooClosePenalty = d < 58 ? (58 - d) * 8 : 0;
            const score = Math.abs(d - preferredDist) + d * 0.45 + tooClosePenalty;

            if (!found || score < found.score) {
              found = { x: cx, y: cy, angle: baseAngle, score };
            }
          }
        }
      }
    }
    return found;
  };

  const best = searchRadius(1) ?? searchRadius(2);
  if (best) {
    return { x: best.x, y: best.y, angle: best.angle };
  }

  return { x: map.spawn.x, y: map.spawn.y, angle: map.spawn.angle };
}

/**
 * Returns the active green Spray Lock-Up zone if point (x, y) is inside ANY of the 10 lock-ups.
 */
export function findActiveSprayGarage(
  x: number,
  y: number,
  map: MapData
): SprayGarageZone | null {
  for (let i = 0; i < map.sprayGarages.length; i++) {
    const g = map.sprayGarages[i];
    if (x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h) {
      return g;
    }
  }
  return null;
}

export function isInsideSprayGarage(x: number, y: number, map: MapData): boolean {
  return findActiveSprayGarage(x, y, map) !== null;
}

/**
 * Checks whether point (x, y) is inside the physical WHIPZ Showroom forecourt bay.
 */
export function isInsideWhipzShowroom(x: number, y: number, map: MapData): boolean {
  const sr = map.whipzShowroom;
  if (!sr) return false;
  return x >= sr.x && x <= sr.x + sr.w && y >= sr.y && y <= sr.y + sr.h;
}

/**
 * Heavy box trucks and London double-decker buses are too tall to enter green Spray Lock-Up bays.
 */
export function isVehicleTooBigForLockUp(vehicleId: PlayableVehicleId): boolean {
  return !!getVehicleSpec(vehicleId).tooBigForSpray;
}

export function computeSprayRepairFee(
  hp: number,
  maxHp: number,
  vehicleTier = 1
): number {
  const safeMax = Math.max(1, maxHp);
  const missingFrac = Math.max(0, Math.min(1, (safeMax - Math.max(0, hp)) / safeMax));
  if (missingFrac <= 0.01) return 0;
  const tierFactor = 1 + Math.max(0, vehicleTier - 1) * 0.14;
  return Math.max(60, Math.min(450, Math.round((85 + missingFrac * 185) * tierFactor)));
}

export function launderHotCash(
  bankedCash: number,
  hotCash: number,
  launderingUpgraded = false
): {
  bankedCash: number;
  hotCash: number;
  deposited: number;
  launderFee: number;
  feeRate: number;
} {
  const safeHot = Math.max(0, Math.floor(hotCash));
  const feeRate = launderingUpgraded ? LAUNDERING_FEE_UPGRADED : LAUNDERING_FEE_BASE;
  const launderFee = Math.round(safeHot * feeRate);
  const deposited = Math.max(0, safeHot - launderFee);
  return {
    bankedCash: Math.max(0, bankedCash) + deposited,
    hotCash: 0,
    deposited,
    launderFee,
    feeRate,
  };
}

export function applySprayLockUp(state: {
  bankedCash: number;
  hotCash: number;
  hp: number;
  maxHp: number;
  wantedStars: number;
  launderingUpgraded?: boolean;
  vehicleTier?: number;
}): {
  bankedCash: number;
  hotCash: number;
  hp: number;
  wantedStars: number;
  deposited: number;
  launderFee: number;
  repairFee: number;
  repaired: boolean;
  clearedHeat: boolean;
} {
  const laundered = launderHotCash(
    state.bankedCash,
    state.hotCash,
    Boolean(state.launderingUpgraded)
  );
  const repaired = state.hp < state.maxHp;
  const rawRepairFee = repaired
    ? computeSprayRepairFee(state.hp, state.maxHp, state.vehicleTier ?? 1)
    : 0;
  const repairFee = Math.min(rawRepairFee, laundered.bankedCash);
  const clearedHeat = state.wantedStars > 0;
  return {
    bankedCash: Math.max(0, laundered.bankedCash - repairFee),
    hotCash: 0,
    hp: state.maxHp,
    wantedStars: 0,
    deposited: laundered.deposited,
    launderFee: laundered.launderFee,
    repairFee,
    repaired,
    clearedHeat,
  };
}

export function purchaseLaunderingUpgrade(
  save: SaveData
): { ok: boolean; save: SaveData; error?: string } {
  if (save.launderingUpgraded) {
    return { ok: false, save, error: 'Laundering connections already upgraded (10% fee).' };
  }
  if (save.bankedCash < LAUNDERING_UPGRADE_PRICE) {
    return {
      ok: false,
      save,
      error: `Need £${LAUNDERING_UPGRADE_PRICE.toLocaleString()} Banked Cash for Laundering Upgrade.`,
    };
  }
  return {
    ok: true,
    save: {
      ...save,
      bankedCash: save.bankedCash - LAUNDERING_UPGRADE_PRICE,
      launderingUpgraded: true,
    },
  };
}

export function purchaseOrSelectVehicle(
  save: SaveData,
  vehicleId: VehicleId
): { ok: boolean; save: SaveData; purchased: boolean; error?: string } {
  const spec = VEHICLES[vehicleId];
  if (save.unlockedVehicles.includes(vehicleId)) {
    return {
      ok: true,
      purchased: false,
      save: {
        ...save,
        activeVehicleId: vehicleId,
      },
    };
  }
  if (save.bankedCash < spec.price) {
    return {
      ok: false,
      purchased: false,
      save,
      error: `Need £${(spec.price - save.bankedCash).toLocaleString()} more banked cash`,
    };
  }
  return {
    ok: true,
    purchased: true,
    save: {
      ...save,
      bankedCash: save.bankedCash - spec.price,
      unlockedVehicles: [...save.unlockedVehicles, vehicleId],
      activeVehicleId: vehicleId,
    },
  };
}

export function isInsideBladeShop(x: number, y: number, map: MapData): boolean {
  const bs = map.bladeShop;
  if (!bs) return false;
  return Math.hypot(x - bs.doorX, y - bs.doorY) <= bs.radius;
}

export function isInsideArmourerContainer(x: number, y: number, map: MapData): boolean {
  const ac = map.armourerContainer;
  if (!ac) return false;
  return Math.hypot(x - ac.doorX, y - ac.doorY) <= ac.radius;
}

export function isInsideSafeHouseDoor(x: number, y: number, map: MapData): boolean {
  const sh = map.safeHouse;
  if (!sh) return false;
  return Math.hypot(x - sh.doorX, y - sh.doorY) <= sh.radius;
}

export function isInsideSafeHouseDriveway(x: number, y: number, map: MapData): boolean {
  const sh = map.safeHouse;
  if (!sh) return false;
  return (
    x >= sh.drivewayX &&
    x <= sh.drivewayX + sh.drivewayW &&
    y >= sh.drivewayY &&
    y <= sh.drivewayY + sh.drivewayH
  );
}

/**
 * Pure Police Arrest / Crow Heath Custody Cell settlement:
 * - Seizes all unbanked Hot Cash
 * - Confiscates currently carried machete (stashed blades in Safe House remain safe!)
 * - Charges £150 custody bail fee from Banked Cash (or £0 if broke)
 * - Resets Wanted Stars to 0 and restores Devon to 75 HP
 */
export function applyPoliceArrest(state: {
  hotCash: number;
  bankedCash: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
}): {
  bankedCash: number;
  hotCash: number;
  equippedMachete: MacheteId | null;
  hp: number;
  wantedStars: number;
  summary: ArrestSummary;
} {
  const bailFeeCharged = Math.min(CUSTODY_BAIL_FEE, Math.max(0, state.bankedCash));
  const confiscatedName = state.equippedMachete ? MACHETES[state.equippedMachete].name : null;
  return {
    bankedCash: Math.max(0, state.bankedCash - bailFeeCharged),
    hotCash: 0,
    equippedMachete: null,
    hp: 75,
    wantedStars: 0,
    summary: {
      hotCashSeized: Math.max(0, state.hotCash),
      macheteConfiscated: confiscatedName,
      bailFeeCharged,
      remainingSeconds: CUSTODY_DURATION,
      stashedMachetesSafe: state.stashedMachetes.length,
    },
  };
}

/**
 * Purchases a machete from ARCHES BLADES & SURPLUS using Banked Cash.
 * If Devon is already carrying another machete, automatically stashes the old blade safely in his Safe House.
 */
/**
 * Hidden Ironworks Underground Armourer unlocks late-game firearms (Handgun £6,500 / Shotgun £11,000)
 * strictly after completing Chapter 3 (Mission 6+, missionIndex >= 5) AND earning 60+ Street Rep.
 */
export function isUndergroundArmsUnlocked(
  missionIndex: number,
  streetRep: number
): boolean {
  return missionIndex >= UNDERGROUND_ARMS_MIN_MISSION && streetRep >= UNDERGROUND_ARMS_MIN_REP;
}

/**
 * Purchases a weapon from ARCHES BLADES & SURPLUS (blades only) or the hidden Ironworks
 * Underground Armourer (firearms, requiring Mission 6+ AND 60+ Street Rep) using Banked Cash.
 */
export function purchaseMachete(
  save: SaveData,
  macheteId: MacheteId,
  access?: { missionIndex?: number; streetRep?: number }
): { ok: boolean; save: SaveData; purchased: boolean; error?: string } {
  const spec = MACHETES[macheteId];
  if (save.equippedMachete === macheteId) {
    return { ok: true, purchased: false, save };
  }
  if (save.stashedMachetes.includes(macheteId)) {
    const nextStash = save.stashedMachetes.filter((m) => m !== macheteId);
    if (save.equippedMachete && !nextStash.includes(save.equippedMachete)) {
      nextStash.push(save.equippedMachete);
    }
    return {
      ok: true,
      purchased: false,
      save: {
        ...save,
        equippedMachete: macheteId,
        stashedMachetes: nextStash,
      },
    };
  }
  if (spec.isFirearm && access) {
    const unlocked = isUndergroundArmsUnlocked(
      access.missionIndex ?? 0,
      access.streetRep ?? 0
    );
    if (!unlocked) {
      return {
        ok: false,
        purchased: false,
        save,
        error: `Ironworks Armourer locked — complete Chapter 3 (Mission ${UNDERGROUND_ARMS_MIN_MISSION + 1}+) AND earn ${UNDERGROUND_ARMS_MIN_REP}+ Rep first.`,
      };
    }
  }
  if (save.bankedCash < spec.price) {
    return {
      ok: false,
      purchased: false,
      save,
      error: `Need £${(spec.price - save.bankedCash).toLocaleString()} more banked cash`,
    };
  }
  const nextStash = [...save.stashedMachetes];
  if (save.equippedMachete && !nextStash.includes(save.equippedMachete)) {
    nextStash.push(save.equippedMachete);
  }
  const nextAmmo: Partial<Record<FirearmId, number>> = { ...(save.firearmAmmo ?? {}) };
  if (macheteId === 'ww2_pistol') {
    nextAmmo.ww2_pistol = Math.max(nextAmmo.ww2_pistol ?? 0, PISTOL_AMMO_PACK);
  } else if (macheteId === 'shotgun') {
    nextAmmo.shotgun = Math.max(nextAmmo.shotgun ?? 0, SHOTGUN_AMMO_PACK);
  }
  return {
    ok: true,
    purchased: true,
    save: {
      ...save,
      bankedCash: save.bankedCash - spec.price,
      equippedMachete: macheteId,
      stashedMachetes: nextStash,
      firearmAmmo: nextAmmo,
    },
  };
}

export function purchaseFirearmAmmo(
  save: SaveData,
  weaponId: FirearmId
): { ok: boolean; save: SaveData; added: number; price: number; error?: string } {
  const ownsWeapon =
    save.equippedMachete === weaponId || save.stashedMachetes.includes(weaponId);
  if (!ownsWeapon) {
    return { ok: false, save, added: 0, price: 0, error: 'Buy the firearm first.' };
  }
  const price = weaponId === 'shotgun' ? SHOTGUN_AMMO_PRICE : PISTOL_AMMO_PRICE;
  const pack = weaponId === 'shotgun' ? SHOTGUN_AMMO_PACK : PISTOL_AMMO_PACK;
  const maxCap = weaponId === 'shotgun' ? 30 : 60;
  const current = Math.max(0, Math.floor(save.firearmAmmo?.[weaponId] ?? 0));
  if (current >= maxCap) {
    return { ok: false, save, added: 0, price, error: 'Ammo pouch already full.' };
  }
  if (save.bankedCash < price) {
    return {
      ok: false,
      save,
      added: 0,
      price,
      error: `Need £${price.toLocaleString()} Banked Cash for ammo.`,
    };
  }
  const nextCount = Math.min(maxCap, current + pack);
  return {
    ok: true,
    added: nextCount - current,
    price,
    save: {
      ...save,
      bankedCash: save.bankedCash - price,
      firearmAmmo: {
        ...(save.firearmAmmo ?? {}),
        [weaponId]: nextCount,
      },
    },
  };
}

/**
 * Strips ALL equipped & stashed melee weapons, crowbar, and firearms/ammo when Devon is KO'd
 * during an active Story Mission or Side Mission, resetting him to bare fists on respawn.
 */
export function stripAllWeaponsOnMissionDeath(save: SaveData): {
  save: SaveData;
  lostWeapons: number;
} {
  const lostWeapons =
    (save.equippedMachete ? 1 : 0) +
    save.stashedMachetes.length +
    (save.hasCrowbar ? 1 : 0);
  return {
    lostWeapons,
    save: {
      ...save,
      equippedMachete: null,
      stashedMachetes: [],
      hasCrowbar: false,
      firearmAmmo: { ww2_pistol: 0, shotgun: 0 },
    },
  };
}

/**
 * Stores Devon's currently equipped machete safely in the Safe House Stash Locker (immune to arrest).
 */
export function stashEquippedMachete(save: SaveData): { ok: boolean; save: SaveData } {
  if (!save.equippedMachete) {
    return { ok: false, save };
  }
  const nextStash = save.stashedMachetes.includes(save.equippedMachete)
    ? [...save.stashedMachetes]
    : [...save.stashedMachetes, save.equippedMachete];
  return {
    ok: true,
    save: {
      ...save,
      equippedMachete: null,
      stashedMachetes: nextStash,
    },
  };
}

/**
 * Equips a machete stored in Devon's Safe House Stash Locker (swapping any carried blade into the locker).
 */
export function equipStashedMachete(
  save: SaveData,
  macheteId: MacheteId
): { ok: boolean; save: SaveData } {
  if (!save.stashedMachetes.includes(macheteId)) {
    return { ok: false, save };
  }
  const nextStash = save.stashedMachetes.filter((m) => m !== macheteId);
  if (save.equippedMachete && !nextStash.includes(save.equippedMachete)) {
    nextStash.push(save.equippedMachete);
  }
  return {
    ok: true,
    save: {
      ...save,
      equippedMachete: macheteId,
      stashedMachetes: nextStash,
    },
  };
}

/**
 * Purchases the £1,000 Kevlar Puffer Vest at Devon's Safe House (100-point blue Armor bar).
 */
export function purchaseKevlarVest(
  save: SaveData
): { ok: boolean; save: SaveData; error?: string } {
  if (save.armor >= 100) {
    return { ok: false, save, error: 'Kevlar Puffer Vest already at 100%' };
  }
  if (save.bankedCash < KEVLAR_VEST_PRICE) {
    return {
      ok: false,
      save,
      error: `Need £${(KEVLAR_VEST_PRICE - save.bankedCash).toLocaleString()} more banked cash`,
    };
  }
  return {
    ok: true,
    save: {
      ...save,
      bankedCash: save.bankedCash - KEVLAR_VEST_PRICE,
      armor: 100,
    },
  };
}

/**
 * Safe House Rest & Heal (Free): restores Devon to 100% HP and clears up to 2 Wanted Stars.
 */
export function applySafeHouseRest(
  wantedStars: number,
  maxHp = 100
): { hp: number; wantedStars: number } {
  return {
    hp: maxHp,
    wantedStars: Math.max(0, wantedStars - 2),
  };
}

export function getZoneName(x: number, y: number, map: MapData): string {
  for (const z of map.zones) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
      return z.name;
    }
  }
  return 'CROW HEATH';
}

/**
 * Pure Gatso Speed Camera penalty:
 * - ONLY triggers while driving (never when walking/running on foot!)
 * - Deducts a £10 speeding fine (Banked Cash first, falling back to Hot Cash if needed)
 * - NEVER adds Wanted Stars or police heat — police do not chase for speed camera flashes!
 */
export function applySpeedCameraFine(state: {
  mode: ControlMode;
  speed: number;
  bankedCash: number;
  hotCash: number;
}): {
  triggered: boolean;
  finePaid: number;
  bankedCash: number;
  hotCash: number;
  wantedDelta: 0;
  heatDelta: 0;
} {
  if (state.mode !== 'driving' || state.speed < GATSO_SPEED_THRESHOLD) {
    return {
      triggered: false,
      finePaid: 0,
      bankedCash: state.bankedCash,
      hotCash: state.hotCash,
      wantedDelta: 0,
      heatDelta: 0,
    };
  }
  let remaining = GATSO_FINE_AMOUNT;
  let banked = Math.max(0, state.bankedCash);
  let hot = Math.max(0, state.hotCash);
  const fromBanked = Math.min(remaining, banked);
  banked -= fromBanked;
  remaining -= fromBanked;
  const fromHot = Math.min(remaining, hot);
  hot -= fromHot;
  remaining -= fromHot;

  return {
    triggered: true,
    finePaid: fromBanked + fromHot,
    bankedCash: banked,
    hotCash: hot,
    wantedDelta: 0,
    heatDelta: 0,
  };
}

/**
 * Returns the Bossman Takeaway food shop if Devon is standing inside its glowing doorway zone.
 */
export function findActiveFoodShop(x: number, y: number, map: MapData): FoodShop | null {
  for (let i = 0; i < map.foodShops.length; i++) {
    const fs = map.foodShops[i];
    if (Math.hypot(x - fs.doorX, y - fs.doorY) <= fs.doorRadius) {
      return fs;
    }
  }
  return null;
}

/**
 * Purchases a box of Chicken Wings (£6), Chicken & Chips (£8), or Bossman Fillet Burger (£10).
 * Prefers Banked Cash, falling back to Hot Cash, and restores Devon's HP immediately.
 */
export function purchaseTakeawayFood(
  state: { bankedCash: number; hotCash: number; hp: number; maxHp: number },
  itemId: FoodItemId
): {
  ok: boolean;
  bankedCash: number;
  hotCash: number;
  hp: number;
  healed: number;
  error?: string;
} {
  const item = FOOD_MENU[itemId];
  const totalAvailable = Math.max(0, state.bankedCash) + Math.max(0, state.hotCash);
  if (totalAvailable < item.price) {
    return {
      ok: false,
      bankedCash: state.bankedCash,
      hotCash: state.hotCash,
      hp: state.hp,
      healed: 0,
      error: `Need £${item.price} for ${item.shortName}`,
    };
  }

  let banked = Math.max(0, state.bankedCash);
  let hot = Math.max(0, state.hotCash);
  const fromBanked = Math.min(item.price, banked);
  banked -= fromBanked;
  const fromHot = item.price - fromBanked;
  hot -= fromHot;

  const nextHp = Math.min(state.maxHp, state.hp + item.healAmount);
  return {
    ok: true,
    bankedCash: banked,
    hotCash: hot,
    hp: nextHp,
    healed: Math.max(0, Math.round(nextHp - state.hp)),
  };
}

// ============================================================================
// VEHICLE FIRE (< 15 HP -> 3.5s BURN COUNTDOWN -> CAR WRECKED EXPLOSION)
// ============================================================================

export const VEHICLE_FIRE_THRESHOLD_HP = 15;
export const VEHICLE_FIRE_DURATION_SEC = 3.5;

/**
 * Pure step for vehicle bonnet fire countdown:
 * - When car HP drops below 15 (and isn't already wrecked), starts a 3.5s burn timer.
 * - While burning, returns { onFire: true, ignited, exploded: false }.
 * - When timer reaches 0 (or HP hits <= 0 after burning), marks wrecked and returns exploded: true.
 * - If repaired back to >= 15 HP (e.g., Spray Lock-Up), extinguishes fire cleanly.
 */
export function stepVehicleFireState(
  car: CarState,
  dt: number
): { onFire: boolean; ignited: boolean; exploded: boolean; remaining: number } {
  if (car.wrecked) {
    car.fireTimer = 0;
    return { onFire: false, ignited: false, exploded: false, remaining: 0 };
  }
  if (car.hp >= VEHICLE_FIRE_THRESHOLD_HP) {
    car.fireTimer = 0;
    return { onFire: false, ignited: false, exploded: false, remaining: 0 };
  }

  let ignited = false;
  if (!car.fireTimer || car.fireTimer <= 0) {
    car.fireTimer = VEHICLE_FIRE_DURATION_SEC;
    ignited = true;
  }

  const clampedDt = Math.max(0, Math.min(dt, 0.25));
  car.fireTimer = Math.max(0, car.fireTimer - clampedDt);

  if (car.fireTimer <= 0) {
    car.hp = 0;
    car.wrecked = true;
    return { onFire: false, ignited, exploded: true, remaining: 0 };
  }

  return {
    onFire: true,
    ignited,
    exploded: false,
    remaining: car.fireTimer,
  };
}

// ============================================================================
// ENDGAME TURF FRONTS (BUYABLE & UPGRADABLE PASSIVE INCOME EVERY 60 SECONDS)
// ============================================================================

export function getTurfFrontSpec(id: TurfFrontId) {
  return TURF_FRONTS.find((f) => f.id === id) ?? TURF_FRONTS[0];
}

export function getTurfFrontLevel(save: SaveData, id: TurfFrontId): number {
  const levels = save.turfFronts ?? DEFAULT_TURF_FRONTS;
  return Math.max(0, Math.min(3, Math.floor(levels[id] ?? 0)));
}

/**
 * Returns the Banked Cash cost to buy (level 0 -> 1) or upgrade (level 1 -> 2, 2 -> 3) a Turf Front.
 * Returns 0 when already maxed at level 3.
 */
export function getTurfFrontNextCost(id: TurfFrontId, currentLevel: number): number {
  const spec = getTurfFrontSpec(id);
  if (currentLevel >= spec.maxLevel) return 0;
  if (currentLevel <= 0) return spec.buyPrice;
  return Math.round(spec.upgradeCostBase * currentLevel);
}

/**
 * Passive Banked Cash paid every 60 seconds by a single Turf Front at the given level.
 */
export function getTurfFrontIncomePerMin(id: TurfFrontId, level: number): number {
  if (level <= 0) return 0;
  const spec = getTurfFrontSpec(id);
  const mult = level === 1 ? 1.0 : level === 2 ? 1.65 : 2.4;
  return Math.round(spec.payoutPerMinuteBase * mult);
}

/**
 * Total passive Banked Cash generated every 60 seconds across all owned Turf Fronts.
 */
export function computeTotalTurfIncomePerMin(
  turfFronts?: Partial<Record<TurfFrontId, number>>
): number {
  if (!turfFronts) return 0;
  let total = 0;
  for (const spec of TURF_FRONTS) {
    const lv = Math.max(0, Math.min(spec.maxLevel, Math.floor(turfFronts[spec.id] ?? 0)));
    total += getTurfFrontIncomePerMin(spec.id, lv);
  }
  return total;
}

export function purchaseOrUpgradeTurfFront(
  save: SaveData,
  frontId: TurfFrontId
): { ok: boolean; save: SaveData; newLevel: number; costPaid: number; error?: string } {
  const spec = getTurfFrontSpec(frontId);
  const currentLevels: Record<TurfFrontId, number> = {
    ...DEFAULT_TURF_FRONTS,
    ...(save.turfFronts ?? {}),
  };
  const lv = Math.max(0, Math.min(spec.maxLevel, Math.floor(currentLevels[frontId] ?? 0)));
  if (lv >= spec.maxLevel) {
    return {
      ok: false,
      save,
      newLevel: lv,
      costPaid: 0,
      error: `${spec.name} is already maxed (Lv ${spec.maxLevel})`,
    };
  }
  const cost = getTurfFrontNextCost(frontId, lv);
  if (save.bankedCash < cost) {
    return {
      ok: false,
      save,
      newLevel: lv,
      costPaid: 0,
      error: `Need £${(cost - save.bankedCash).toLocaleString()} more banked cash`,
    };
  }
  const nextLevel = lv + 1;
  return {
    ok: true,
    newLevel: nextLevel,
    costPaid: cost,
    save: {
      ...save,
      bankedCash: save.bankedCash - cost,
      turfFronts: {
        ...currentLevels,
        [frontId]: nextLevel,
      },
    },
  };
}

// ============================================================================
// WHIPZ GARAGE MODS (CUSTOM RESPRAY, CHASSIS ARMOR, BULLETPROOF TYRES, STAGE-2 TURBO)
// ============================================================================

export type VehicleModAction = 'respray' | 'chassisArmor' | 'bulletproofTyres' | 'stage2Turbo';

/**
 * Applies installed WHIPZ garage upgrades to a vehicle spec without mutating the base spec.
 * - Reinforced Chassis Armor: +100 Car HP
 * - Stage-2 Turbo: +15% Top Speed & +15% Acceleration
 * - Custom Respray: overrides bodyColor & roofColor
 */
export function applyVehicleModsToSpec(
  spec: VehicleSpec,
  mods?: VehicleModState
): VehicleSpec {
  if (!mods) return spec;
  const hasArmor = !!mods.chassisArmor;
  const hasTurbo = !!mods.stage2Turbo;
  const hasPaint = !!mods.customBodyColor;
  if (!hasArmor && !hasTurbo && !hasPaint) return spec;

  return {
    ...spec,
    maxHp: spec.maxHp + (hasArmor ? 100 : 0),
    maxSpeed: hasTurbo ? Math.round(spec.maxSpeed * 1.15) : spec.maxSpeed,
    accel: hasTurbo ? Math.round(spec.accel * 1.15) : spec.accel,
    bodyColor: hasPaint && mods.customBodyColor ? mods.customBodyColor : spec.bodyColor,
    roofColor: hasPaint && mods.customRoofColor ? mods.customRoofColor : spec.roofColor,
  };
}

export function purchaseVehicleMod(
  save: SaveData,
  vehicleId: VehicleId,
  modType: VehicleModAction,
  respray?: { bodyColor: string; roofColor: string }
): { ok: boolean; save: SaveData; costPaid: number; error?: string } {
  if (!save.unlockedVehicles.includes(vehicleId)) {
    return { ok: false, save, costPaid: 0, error: 'Buy this vehicle in WHIPZ Showroom first' };
  }

  const allMods: Partial<Record<VehicleId, VehicleModState>> = {
    ...(save.vehicleMods ?? {}),
  };
  const current: VehicleModState = { ...(allMods[vehicleId] ?? {}) };

  if (modType === 'respray') {
    const bodyColor = respray?.bodyColor ?? '';
    const roofColor = respray?.roofColor ?? '';
    if (!bodyColor) {
      // Revert to factory stock for free
      delete current.customBodyColor;
      delete current.customRoofColor;
      return {
        ok: true,
        costPaid: 0,
        save: {
          ...save,
          vehicleMods: { ...allMods, [vehicleId]: current },
        },
      };
    }
    if (current.customBodyColor === bodyColor && current.customRoofColor === roofColor) {
      return { ok: false, save, costPaid: 0, error: 'Already sprayed in that colour' };
    }
    const price = VEHICLE_MOD_PRICES.respray;
    if (save.bankedCash < price) {
      return {
        ok: false,
        save,
        costPaid: 0,
        error: `Need £${(price - save.bankedCash).toLocaleString()} more banked cash`,
      };
    }
    current.customBodyColor = bodyColor;
    current.customRoofColor = roofColor || '#0f172a';
    return {
      ok: true,
      costPaid: price,
      save: {
        ...save,
        bankedCash: save.bankedCash - price,
        vehicleMods: { ...allMods, [vehicleId]: current },
      },
    };
  }

  if (current[modType]) {
    return { ok: false, save, costPaid: 0, error: 'Upgrade already installed' };
  }
  const price = VEHICLE_MOD_PRICES[modType];
  if (save.bankedCash < price) {
    return {
      ok: false,
      save,
      costPaid: 0,
      error: `Need £${(price - save.bankedCash).toLocaleString()} more banked cash`,
    };
  }
  current[modType] = true;
  return {
    ok: true,
    costPaid: price,
    save: {
      ...save,
      bankedCash: save.bankedCash - price,
      vehicleMods: { ...allMods, [vehicleId]: current },
    },
  };
}

// ============================================================================
// COMMITTED MELEE SWING TIMING (0.11s WIND-UP -> LUNGE STRIKE -> 0.22s RECOVERY)
// ============================================================================

export const MELEE_WINDUP_SEC = 0.11;
export const MELEE_STRIKE_SEC = 0.12;
export const MELEE_RECOVERY_SEC = 0.22;
export const MELEE_HITSTOP_SEC = 0.03;

export interface MeleeSwingStepResult {
  /** True on the exact frame wind-up finishes and the committed strike + lunge fires */
  executeStrike: boolean;
  strikeType: Exclude<MeleeAttackType, 'none'> | null;
  phase: 'idle' | 'windup' | 'strike' | 'recovery';
}

/**
 * Initiates a committed melee swing (knife/machete, crowbar, or kick/punch).
 * Rejects button-mashing while a previous swing is still winding up, striking, or recovering.
 */
export function startCommittedMeleeSwing(
  foot: PlayerFootState,
  type: Exclude<MeleeAttackType, 'none'>,
  hasWeaponOrCrowbar: boolean
): boolean {
  const curPhase = foot.attackPhase ?? 'idle';
  if (curPhase !== 'idle' || foot.attackCooldown > 0) {
    return false;
  }
  const windup =
    hasWeaponOrCrowbar || type === 'kick'
      ? MELEE_WINDUP_SEC
      : 0.075;
  foot.attackPhase = 'windup';
  foot.pendingAttackType = type;
  foot.attackType = type;
  foot.attackWindupTimer = windup;
  foot.attackWindupMax = windup;
  foot.attackTimer = 0;
  foot.attackDuration = MELEE_STRIKE_SEC;
  foot.attackRecoveryTimer = 0;
  foot.attackDidHit = false;
  return true;
}

/**
 * Advances Devon's committed melee swing state machine cleanly across windup -> strike -> recovery -> idle.
 */
export function stepCommittedMeleeSwing(
  foot: PlayerFootState,
  dt: number,
  recoverySec = MELEE_RECOVERY_SEC
): MeleeSwingStepResult {
  const clampedDt = Math.max(0, dt);
  if (foot.attackCooldown > 0) {
    foot.attackCooldown = Math.max(0, foot.attackCooldown - clampedDt);
  }

  const phase = foot.attackPhase ?? 'idle';

  if (phase === 'windup') {
    const nextW = (foot.attackWindupTimer ?? 0) - clampedDt;
    if (nextW <= 0) {
      const sType =
        foot.pendingAttackType && foot.pendingAttackType !== 'none'
          ? foot.pendingAttackType
          : 'punch';
      foot.attackPhase = 'strike';
      foot.attackWindupTimer = 0;
      foot.attackType = sType;
      foot.attackTimer = MELEE_STRIKE_SEC;
      foot.attackDuration = MELEE_STRIKE_SEC;
      foot.attackRecoveryTimer = recoverySec;
      return { executeStrike: true, strikeType: sType, phase: 'strike' };
    }
    foot.attackWindupTimer = nextW;
    return { executeStrike: false, strikeType: null, phase: 'windup' };
  }

  if (phase === 'strike') {
    foot.attackTimer = Math.max(0, foot.attackTimer - clampedDt);
    if (foot.attackTimer <= 0) {
      foot.attackPhase = 'recovery';
      foot.attackType = 'none';
      foot.attackCooldown = Math.max(foot.attackCooldown, foot.attackRecoveryTimer ?? recoverySec);
      return { executeStrike: false, strikeType: null, phase: 'recovery' };
    }
    return { executeStrike: false, strikeType: null, phase: 'strike' };
  }

  if (phase === 'recovery') {
    const nextR = (foot.attackRecoveryTimer ?? 0) - clampedDt;
    if (nextR <= 0) {
      foot.attackRecoveryTimer = 0;
      foot.attackPhase = 'idle';
      foot.pendingAttackType = 'none';
      foot.attackType = 'none';
      return { executeStrike: false, strikeType: null, phase: 'idle' };
    }
    foot.attackRecoveryTimer = nextR;
    return { executeStrike: false, strikeType: null, phase: 'recovery' };
  }

  // Legacy/firearm non-state-machine timer decay fallback
  if (foot.attackTimer > 0) {
    foot.attackTimer = Math.max(0, foot.attackTimer - clampedDt);
    if (foot.attackTimer === 0) {
      foot.attackType = 'none';
    }
  }
  return { executeStrike: false, strikeType: null, phase: 'idle' };
}

// ============================================================================
// REAL 2D SEGMENT-VS-BUILDING RAYCAST LINE OF SIGHT (`canSeePlayer`)
// ============================================================================

/**
 * Exact 2D slab-method intersection test between line segment (x1,y1)->(x2,y2) and AABB (rx,ry,rw,rh).
 * Zero allocations; returns true if the segment passes through or touches the solid box.
 */
export function segmentIntersectsAABB(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < rx || x1 > rx + rw) return false;
  } else {
    const invD = 1 / dx;
    let t1 = (rx - x1) * invD;
    let t2 = (rx + rw - x1) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < ry || y1 > ry + rh) return false;
  } else {
    const invD = 1 / dy;
    let t1 = (ry - y1) * invD;
    let t2 = (ry + rh - y1) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax >= 0 && tMin <= 1;
}

/**
 * Fast spatial-grid 2D raycast between two world points against solid buildings and Viaduct brick piers.
 * Returns true if the line-of-sight is completely unobstructed; false if any wall blocks it.
 */
export function hasClearLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  map: MapData,
  viaductPiers?: ReadonlyArray<{ x: number; y: number; w: number; h: number }>,
  minBuildingHeight = 0
): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);

  const bs = map.blockSize || 1000;
  const c0 = Math.max(0, Math.min(map.gridCols - 1, Math.floor(minX / bs) - 1));
  const c1 = Math.max(0, Math.min(map.gridCols - 1, Math.floor(maxX / bs) + 1));
  const r0 = Math.max(0, Math.min(map.gridRows - 1, Math.floor(minY / bs) - 1));
  const r1 = Math.max(0, Math.min(map.gridRows - 1, Math.floor(maxY / bs) + 1));

  for (let row = r0; row <= r1; row++) {
    const gridRow = map.cityGrid[row];
    if (!gridRow) continue;
    for (let col = c0; col <= c1; col++) {
      const cell = gridRow[col];
      if (!cell) continue;
      const buildings = cell.buildings;
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (b.solid === false) continue;
        if (minBuildingHeight > 0 && b.height < minBuildingHeight) continue;
        // Fast bounding-box rejection before exact slab test
        if (b.x > maxX || b.x + b.w < minX || b.y > maxY || b.y + b.h < minY) continue;
        if (segmentIntersectsAABB(x1, y1, x2, y2, b.x, b.y, b.w, b.h)) {
          return false;
        }
      }
    }
  }

  // Check solid brick piers along The Viaduct Arches when ray crosses viaduct Y band
  if (
    viaductPiers &&
    viaductPiers.length > 0 &&
    maxY >= map.viaduct.y - 4 &&
    minY <= map.viaduct.y + map.viaduct.h + 4
  ) {
    for (let i = 0; i < viaductPiers.length; i++) {
      const p = viaductPiers[i];
      if (p.x > maxX || p.x + p.w < minX || p.y > maxY || p.y + p.h < minY) continue;
      if (segmentIntersectsAABB(x1, y1, x2, y2, p.x, p.y, p.w, p.h)) {
        return false;
      }
    }
  }

  return true;
}

export interface PoliceObserver {
  x: number;
  y: number;
  angle?: number;
  maxRange?: number;
  isHelicopter?: boolean;
  /** Optional half-angle of forward vision cone in radians (360° within closeAwarenessDist) */
  visionHalfCone?: number;
  closeAwarenessDist?: number;
}

export interface LosTarget {
  x: number;
  y: number;
  underArch?: boolean;
}

/**
 * True building-raycast Line-of-Sight check for ALL Met officers, police cyclists, patrol cars,
 * and helicopters. Solid estate blocks, brick walls, and Viaduct Arches genuinely block vision.
 */
export function canSeePlayer(
  observer: PoliceObserver,
  target: LosTarget,
  map: MapData,
  viaductPiers?: ReadonlyArray<{ x: number; y: number; w: number; h: number }>
): boolean {
  const dx = target.x - observer.x;
  const dy = target.y - observer.y;
  const dist = Math.hypot(dx, dy);
  const maxRange = observer.maxRange ?? (observer.isHelicopter ? 620 : 540);
  if (dist > maxRange) return false;

  // The Viaduct Arches completely shield Devon from overhead helicopters and distant street units
  if (target.underArch) {
    if (observer.isHelicopter) return false;
    if (dist > 180) return false;
  }

  // Helicopter checks tall estate tower occlusion (tall blocks >= 26 shadow alleys & courtyards)
  if (observer.isHelicopter) {
    if (dist < 42) return true;
    return hasClearLineOfSight(observer.x, observer.y, target.x, target.y, map, viaductPiers, 26);
  }

  // Ground units: optional forward vision cone outside close 360° peripheral awareness
  if (
    observer.angle !== undefined &&
    observer.visionHalfCone !== undefined &&
    dist > (observer.closeAwarenessDist ?? 115)
  ) {
    const dirX = dx / Math.max(0.001, dist);
    const dirY = dy / Math.max(0.001, dist);
    const dot = Math.cos(observer.angle) * dirX + Math.sin(observer.angle) * dirY;
    if (dot < Math.cos(observer.visionHalfCone)) {
      return false;
    }
  }

  // Solid building & viaduct pier 2D segment raycast
  return hasClearLineOfSight(observer.x, observer.y, target.x, target.y, map, viaductPiers);
}

// ============================================================================
// FLOOR KNOCKDOWN & GET-UP RECOVERY STATE MACHINE (DEVON & ALL NPCS)
// ============================================================================

export const KNOCKDOWN_MIN_SEC = 2.2;
export const KNOCKDOWN_MAX_SEC = 3.0;
export const GET_UP_DURATION_SEC = 0.65;
export const DEVON_GET_UP_INVULN_SEC = 0.7;
export const NON_FATAL_CAR_BUMP_MAX_MPH = 22;

export function speedPxToMph(speedPxPerSec: number): number {
  return Math.max(0, speedPxPerSec * 0.19);
}

export interface KnockdownBody {
  vx: number;
  vy: number;
  knockdownState?: KnockdownPhase;
  knockdownTimer?: number;
  knockdownMax?: number;
  getUpTimer?: number;
  getUpMax?: number;
  invulnTimer?: number;
}

/**
 * Knocks Devon or any NPC flat onto the tarmac with an impact slide impulse and a 2.2-3.0s floored timer.
 * Respects active invulnerability frames (e.g., Devon's 0.7s get-up i-frames) to prevent infinite stunlocking.
 */
export function triggerKnockdown(
  body: KnockdownBody,
  impulseVx: number,
  impulseVy: number,
  durationSec = 2.5,
  respectInvuln = false
): boolean {
  if (respectInvuln && (body.invulnTimer ?? 0) > 0) {
    return false;
  }
  const dur = Math.max(KNOCKDOWN_MIN_SEC, Math.min(KNOCKDOWN_MAX_SEC, durationSec));
  body.knockdownState = 'knocked_down';
  body.knockdownTimer = dur;
  body.knockdownMax = dur;
  body.getUpTimer = 0;
  body.getUpMax = GET_UP_DURATION_SEC;
  body.vx = impulseVx;
  body.vy = impulseVy;
  return true;
}

export interface KnockdownStepResult {
  phase: KnockdownPhase;
  /** True on the frame the character finishes pushing up off the tarmac onto their feet */
  justStoodUp: boolean;
  /** 0..1 push-up recovery progress when phase === 'getting_up' */
  getUpProgress: number;
}

/**
 * Steps a knocked-down character through tarmac impact slide -> floored wait (2.2-3.0s) ->
 * push-up recovery animation (0.65s) -> standing (granting Devon 0.7s get-up i-frames).
 */
export function stepKnockdownRecovery(
  body: KnockdownBody,
  dt: number,
  isDevon = false
): KnockdownStepResult {
  const clampedDt = Math.max(0, Math.min(dt, 0.05));
  const state = body.knockdownState ?? ((body.knockdownTimer ?? 0) > 0 ? 'knocked_down' : 'standing');

  if (state === 'knocked_down') {
    // Brief tarmac impact slide deceleration
    const slideDrag = Math.exp(-5.6 * clampedDt);
    body.vx *= slideDrag;
    body.vy *= slideDrag;
    const rem = Math.max(0, (body.knockdownTimer ?? 0) - clampedDt);
    body.knockdownTimer = rem;

    if (rem <= 0) {
      body.knockdownState = 'getting_up';
      body.getUpTimer = GET_UP_DURATION_SEC;
      body.getUpMax = GET_UP_DURATION_SEC;
      body.vx = 0;
      body.vy = 0;
      if (isDevon) {
        body.invulnTimer = Math.max(body.invulnTimer ?? 0, DEVON_GET_UP_INVULN_SEC);
      }
      return { phase: 'getting_up', justStoodUp: false, getUpProgress: 0 };
    }
    return { phase: 'knocked_down', justStoodUp: false, getUpProgress: 0 };
  }

  if (state === 'getting_up') {
    body.vx *= Math.exp(-14 * clampedDt);
    body.vy *= Math.exp(-14 * clampedDt);
    const maxT = Math.max(0.1, body.getUpMax ?? GET_UP_DURATION_SEC);
    const rem = Math.max(0, (body.getUpTimer ?? 0) - clampedDt);
    body.getUpTimer = rem;
    if (isDevon) {
      body.invulnTimer = Math.max(body.invulnTimer ?? 0, DEVON_GET_UP_INVULN_SEC * 0.5);
    }
    if (rem <= 0) {
      body.knockdownState = 'standing';
      body.knockdownTimer = 0;
      body.getUpTimer = 0;
      if (isDevon) {
        // Ensure full 0.7s protection window from the start of stand-up / resuming combat
        body.invulnTimer = Math.max(body.invulnTimer ?? 0, DEVON_GET_UP_INVULN_SEC);
      }
      return { phase: 'standing', justStoodUp: true, getUpProgress: 1 };
    }
    return {
      phase: 'getting_up',
      justStoodUp: false,
      getUpProgress: Math.max(0, Math.min(1, 1 - rem / maxT)),
    };
  }

  return { phase: 'standing', justStoodUp: false, getUpProgress: 1 };
}

// ============================================================================
// DIRECTIONAL HEADWEAR ASSIGNMENT, VEHICLE BAIL-OUTS & EXTENDED RIVAL PURSUIT
// ============================================================================

const CIVILIAN_HEADWEAR_POOL: readonly NpcHeadwear[] = [
  'beanie',
  'cap_forward',
  'cap_backward',
  'bucket',
  'hood',
  'beanie',
  'cap_forward',
  'none',
  'none',
];

const RIVAL_HEADWEAR_POOL: readonly NpcHeadwear[] = [
  'skimask',
  'beanie',
  'cap_forward',
  'skimask',
  'cap_backward',
  'beanie',
];

export function pickNpcHeadwear(
  role: 'civilian' | 'rival' | 'officer' | 'swat' | 'cyclist' | 'shopkeeper' | 'fleeing_driver',
  seed: number
): NpcHeadwear {
  const s = Math.abs(Math.floor(seed));
  if (role === 'officer') return 'police_cap';
  if (role === 'cyclist') return 'cycle_helmet';
  if (role === 'swat') return 'none'; // SWAT wears ballistic helmet
  if (role === 'rival') return RIVAL_HEADWEAR_POOL[s % RIVAL_HEADWEAR_POOL.length];
  if (role === 'shopkeeper') return s % 2 === 0 ? 'cap_forward' : 'none';
  return CIVILIAN_HEADWEAR_POOL[s % CIVILIAN_HEADWEAR_POOL.length];
}

export const BAILOUT_TRIGGER_DIST_PX = 260;
export const BAILOUT_SLOW_MPH = 5;

export interface ChaseVehicleBailoutInput {
  activeChase: boolean;
  distToPlayer: number;
  speedPx: number;
  stuckTimer: number;
  occupantsRemaining: number;
  bailoutCooldown: number;
  hasVisual?: boolean;
}

/**
 * Determines whether a pursuing Met Police cruiser or B-Block gang car should swing its doors open
 * and bail out its driver & passengers onto the tarmac on foot.
 */
export function shouldChaseVehicleBailOut(input: ChaseVehicleBailoutInput): boolean {
  if (!input.activeChase || input.occupantsRemaining <= 0 || input.bailoutCooldown > 0) {
    return false;
  }
  const speedMph = speedPxToMph(input.speedPx);
  const closeEnough = input.distToPlayer <= BAILOUT_TRIGGER_DIST_PX;
  const blockedOrWedged = input.stuckTimer >= 0.55 && input.distToPlayer <= 620;
  const slowedDuringChase = speedMph < BAILOUT_SLOW_MPH && input.distToPlayer <= 420;
  if (input.hasVisual === false && !blockedOrWedged && input.distToPlayer > 180) {
    return false;
  }
  return closeEnough || blockedOrWedged || slowedDuringChase;
}

export const RIVAL_PURSUIT_LEASH_PX = 1650;
export const RIVAL_PURSUIT_DURATION_SEC = 20.0;

export const RIVAL_CHASE_CALLOUTS: readonly string[] = [
  "Don't run now!",
  'Box him in!',
  'Catch him!',
  'Run man down!',
  'Cut him off at the block!',
  "You ain't getting away!",
];

export function pickRivalChaseCallout(seed: number): string {
  return RIVAL_CHASE_CALLOUTS[Math.abs(Math.floor(seed)) % RIVAL_CHASE_CALLOUTS.length];
}

export interface RivalPursuitStepResult {
  stillChasing: boolean;
  chaseSpeed: number;
  isBurstSprinting: boolean;
}

/**
 * Advances a hostile B-Block gang member's 20-second, 1,650px extended foot pursuit & burst-sprint stamina.
 */
export function stepRivalFootPursuit(
  enemy: Pick<
    FootEnemy,
    'aggro' | 'pursuitTimer' | 'burstSprintTimer' | 'burstSprintCooldown' | 'guardTimer' | 'weapon'
  >,
  distToPlayer: number,
  dt: number
): RivalPursuitStepResult {
  const clampedDt = Math.max(0, Math.min(dt, 0.1));
  if (!enemy.aggro) {
    return { stillChasing: false, chaseSpeed: 0, isBurstSprinting: false };
  }

  // Sustain pursuit timer up to 20s; refresh partially if Devon stays close (< 360px) so brawls don't drop aggro
  let rem = enemy.pursuitTimer ?? RIVAL_PURSUIT_DURATION_SEC;
  if (distToPlayer <= 360) {
    rem = Math.max(rem, 12.0);
  }
  rem = Math.max(0, rem - clampedDt);
  enemy.pursuitTimer = rem;

  if (distToPlayer > RIVAL_PURSUIT_LEASH_PX || rem <= 0) {
    enemy.aggro = false;
    enemy.burstSprintTimer = 0;
    return { stillChasing: false, chaseSpeed: 0, isBurstSprinting: false };
  }

  // Periodic burst-sprint nearly matching Devon's sprint (225 px/s) when chasing across blocks (> 105px away)
  let burstT = Math.max(0, (enemy.burstSprintTimer ?? 0) - clampedDt);
  let burstCd = Math.max(0, (enemy.burstSprintCooldown ?? 0) - clampedDt);
  if (distToPlayer > 105 && burstT <= 0 && burstCd <= 0) {
    burstT = 3.2;
    burstCd = 5.2;
  }
  enemy.burstSprintTimer = burstT;
  enemy.burstSprintCooldown = burstCd;

  const isBurstSprinting = burstT > 0 && distToPlayer > 72;
  const guardSlow = (enemy.guardTimer ?? 0) > 0 && distToPlayer < 130 ? 0.65 : 1.0;
  const baseSpeed = enemy.weapon !== 'fists' ? 168 : 158;
  const chaseSpeed = (isBurstSprinting ? 214 : baseSpeed) * guardSlow;
  return { stillChasing: true, chaseSpeed, isBurstSprinting };
}

// ============================================================================
// CONCEALED BLADE DRAW/SHEATHE + FAIR SKILL-BASED BLADE CLASHING
// ============================================================================

export const WEAPON_DRAW_DURATION_SEC = 0.18;
export const WEAPON_AUTO_SHEATHE_SEC = 5.0;

export const BLADE_CLASH_GUARD_SEC = 0.55;
export const BLADE_CLASH_OPENING_SEC = 0.35;
export const BLADE_CLASH_RECOIL_PX = 25;
export const BLADE_CLASH_COOLDOWN_SEC = 1.15;

export const ENEMY_POISE_MAX_DEFAULT = 100;
export const ENEMY_POISE_MAX_HEAVY = 135;
export const ENEMY_POISE_REGEN_DELAY_SEC = 2.2;
export const ENEMY_POISE_REGEN_PER_SEC = 22;

export const RIVAL_BLADE_PARRY_CHANCE = 0.45;
export const BOSS_BLADE_PARRY_CHANCE = 0.7;
export const BLADE_PARRY_DAMAGE_MULTIPLIER = 0.2;
export const BLADE_PARRY_REBOUND_STAGGER_SEC = 0.25;
export const ENEMY_SHOTGUN_RELOAD_SEC = 1.4;
export const ENEMY_SHOTGUN_PELLETS = 5;

export interface ConcealedWeaponEntity {
  weaponDrawn?: boolean;
  weaponDrawTimer?: number;
  weaponDrawProgress?: number;
  combatSheatheTimer?: number;
}

/**
 * Triggers a snappy 0.18s weapon draw from inside jacket/waistband and refreshes the 5s combat timer.
 * Returns true if the weapon was previously concealed and just began drawing (play metallic *shing* SFX).
 */
export function triggerWeaponDraw(
  actor: ConcealedWeaponEntity,
  hasWeapon: boolean
): boolean {
  if (!hasWeapon) {
    actor.weaponDrawn = false;
    actor.weaponDrawTimer = 0;
    actor.weaponDrawProgress = 0;
    actor.combatSheatheTimer = 0;
    return false;
  }
  actor.combatSheatheTimer = WEAPON_AUTO_SHEATHE_SEC;
  if (!actor.weaponDrawn) {
    actor.weaponDrawn = true;
    actor.weaponDrawTimer = WEAPON_DRAW_DURATION_SEC;
    actor.weaponDrawProgress = 0.05;
    return true;
  }
  return false;
}

/**
 * Steps the 0.18s draw animation and 5.0s out-of-combat auto-sheathe transition.
 * Returns 'sheathed' on the frame the weapon tucks back into the jacket.
 */
export function stepWeaponDrawState(
  actor: ConcealedWeaponEntity,
  dt: number,
  hasWeapon: boolean,
  inActiveCombat: boolean
): 'concealed' | 'drawing' | 'drawn' | 'sheathed' {
  if (!hasWeapon) {
    actor.weaponDrawn = false;
    actor.weaponDrawTimer = 0;
    actor.weaponDrawProgress = 0;
    actor.combatSheatheTimer = 0;
    return 'concealed';
  }

  if (inActiveCombat && actor.weaponDrawn) {
    actor.combatSheatheTimer = WEAPON_AUTO_SHEATHE_SEC;
  }

  if (actor.weaponDrawn) {
    if ((actor.weaponDrawTimer ?? 0) > 0) {
      actor.weaponDrawTimer = Math.max(0, (actor.weaponDrawTimer ?? 0) - dt);
      actor.weaponDrawProgress = Math.min(
        1,
        1 - actor.weaponDrawTimer / WEAPON_DRAW_DURATION_SEC
      );
      return 'drawing';
    }
    actor.weaponDrawProgress = 1;

    if (!inActiveCombat) {
      actor.combatSheatheTimer = Math.max(0, (actor.combatSheatheTimer ?? 0) - dt);
      if (actor.combatSheatheTimer <= 0) {
        actor.weaponDrawn = false;
        actor.weaponDrawTimer = 0;
        actor.weaponDrawProgress = 0;
        return 'sheathed';
      }
    }
    return 'drawn';
  }

  actor.weaponDrawProgress = Math.max(0, (actor.weaponDrawProgress ?? 0) - dt * 6);
  return 'concealed';
}

export interface EnemyPoiseHitInput {
  currentPoise: number;
  maxPoise: number;
  hpAfterHit: number;
  maxHp: number;
  attackType: 'punch' | 'kick' | 'blade' | 'crowbar';
  isComboFinisher: boolean;
  isOpenCounter: boolean;
}

export interface EnemyPoiseHitResult {
  nextPoise: number;
  shouldKnockDown: boolean;
  staggerSec: number;
}

/**
 * Evaluates enemy poise / balance on melee impact so enemies NEVER collapse flat onto the floor
 * after a single open hit! Requires breaking their poise bar over multiple clean hits (or landing
 * a heavy finisher when already weakened below 35% HP) to send them crashing to the tarmac.
 */
export function evaluateEnemyHitPoise(input: EnemyPoiseHitInput): EnemyPoiseHitResult {
  const maxP = Math.max(60, input.maxPoise || ENEMY_POISE_MAX_DEFAULT);
  const curP = Math.max(0, Math.min(maxP, input.currentPoise));

  let poiseDamage = 24;
  if (input.attackType === 'kick') {
    poiseDamage = 44;
  } else if (input.attackType === 'crowbar') {
    poiseDamage = 42;
  } else if (input.attackType === 'blade') {
    poiseDamage = input.isComboFinisher ? 38 : 26;
  } else {
    poiseDamage = input.isComboFinisher ? 36 : 22;
  }
  if (input.isOpenCounter) {
    poiseDamage += 12;
  }

  const remainingPoise = curP - poiseDamage;
  const isHeavyBlow =
    input.attackType === 'kick' || input.attackType === 'crowbar' || input.isComboFinisher;
  const weakenedFinisher =
    isHeavyBlow && input.maxHp > 0 && input.hpAfterHit > 0 && input.hpAfterHit <= input.maxHp * 0.35;

  const shouldKnockDown = input.hpAfterHit > 0 && (remainingPoise <= 0 || weakenedFinisher);

  return {
    nextPoise: shouldKnockDown ? maxP : Math.max(0, remainingPoise),
    shouldKnockDown,
    staggerSec: shouldKnockDown ? 0.3 : isHeavyBlow ? 0.22 : 0.16,
  };
}

/**
 * Computes enemy incoming melee damage factoring in active defensive stance (guard mitigation)
 * and open counter-hit bonuses.
 */
export function computeEnemyIncomingDamage(
  baseDamage: number,
  isGuarding: boolean,
  isOpenCounter: boolean,
  wasWindingUp: boolean,
  isHeavyRival: boolean
): { finalDamage: number; blockedPartial: boolean } {
  if (isGuarding && !isOpenCounter) {
    const mult = isHeavyRival ? 0.45 : 0.55;
    return {
      finalDamage: Math.max(1, Math.round(baseDamage * mult)),
      blockedPartial: true,
    };
  }
  const bonus = isOpenCounter ? 1.2 : wasWindingUp ? 1.12 : 1.0;
  const armorScale = isHeavyRival ? 0.88 : 1.0;
  return {
    finalDamage: Math.max(1, Math.round(baseDamage * bonus * armorScale)),
    blockedPartial: false,
  };
}

/**
 * Rolls how many consecutive strikes a rival chains in one aggressive flurry (2 to 3 strikes).
 */
export function rollEnemyComboStrikes(
  hasBlade: boolean,
  isHeavyOrTactical: boolean,
  roll: number = Math.random()
): number {
  const r = Math.max(0, Math.min(0.999, roll));
  if (hasBlade) {
    if (isHeavyOrTactical) return r < 0.5 ? 3 : 2;
    return r < 0.35 ? 3 : 2;
  }
  return r < 0.28 ? 3 : 2;
}

export interface BladeClashInput {
  attackerHasBlade: boolean;
  defenderHasBlade: boolean;
  isKick: boolean;
  defenderGuarding: boolean;
  defenderSimultaneousSwing: boolean;
  defenderClashVulnerable: boolean;
  defenderClashCooldown: number;
  defenderKnockedDown: boolean;
}

export interface BladeClashResult {
  clashed: boolean;
  recoilPx: number;
  openingWindowSec: number;
  damageMultiplier: number;
  devonRecoilStaggerSec: number;
}

/**
 * Fair, readable skill-based Blade Clash evaluation (replaces annoying RNG auto-parry spam):
 * - Triggers ONLY when both fighters have blades and the armed rival is either visibly holding
 *   their 0.55s Guard Stance OR swinging simultaneously with Devon.
 * - NEVER triggers during the rival's 0.35s post-clash opening (`defenderClashVulnerable`),
 *   guaranteeing Devon's follow-up slash lands cleanly!
 * - Produces a crisp 25px recoil pushback on both fighters and opens a 0.35s counter window.
 */
export function evaluateBladeClash(input: BladeClashInput): BladeClashResult {
  if (
    !input.attackerHasBlade ||
    !input.defenderHasBlade ||
    input.isKick ||
    input.defenderKnockedDown ||
    input.defenderClashVulnerable ||
    input.defenderClashCooldown > 0
  ) {
    return {
      clashed: false,
      recoilPx: 0,
      openingWindowSec: 0,
      damageMultiplier: 1.0,
      devonRecoilStaggerSec: 0,
    };
  }

  if (input.defenderGuarding || input.defenderSimultaneousSwing) {
    return {
      clashed: true,
      recoilPx: BLADE_CLASH_RECOIL_PX,
      openingWindowSec: BLADE_CLASH_OPENING_SEC,
      damageMultiplier: 0.25,
      devonRecoilStaggerSec: 0.12,
    };
  }

  return {
    clashed: false,
    recoilPx: 0,
    openingWindowSec: 0,
    damageMultiplier: 1.0,
    devonRecoilStaggerSec: 0,
  };
}

export interface BladeParryResult {
  parried: boolean;
  damageMultiplier: number;
  devonReboundStaggerSec: number;
}

/**
 * Legacy helper retained for backward compatibility; combat now uses readable skill-based `evaluateBladeClash`.
 */
export function rollBladeParry(
  isBossOrEnforcer: boolean,
  roll: number = Math.random()
): BladeParryResult {
  const chance = isBossOrEnforcer ? BOSS_BLADE_PARRY_CHANCE : RIVAL_BLADE_PARRY_CHANCE;
  if (roll < chance) {
    return {
      parried: true,
      damageMultiplier: BLADE_PARRY_DAMAGE_MULTIPLIER,
      devonReboundStaggerSec: BLADE_PARRY_REBOUND_STAGGER_SEC,
    };
  }
  return {
    parried: false,
    damageMultiplier: 1.0,
    devonReboundStaggerSec: 0,
  };
}

export interface GunshotKnockbackResult {
  vx: number;
  vy: number;
  expectedSlidePx: number;
  knockdownDurationSec: number;
}

/**
 * Computes a massive backward launch velocity for any gunshot impact (especially shotguns at
 * close range) so the victim flies 180-300px back across the tarmac into the flat floored state.
 */
export function computeGunshotKnockbackImpulse(
  dirX: number,
  dirY: number,
  isShotgun: boolean,
  distPx = 120
): GunshotKnockbackResult {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const closeFactor = Math.max(0, Math.min(1, 1 - distPx / 320));
  const targetSlidePx = isShotgun
    ? 225 + closeFactor * 75
    : 185 + closeFactor * 45;
  const launchSpeed = targetSlidePx * 5.6;
  return {
    vx: nx * launchSpeed,
    vy: ny * launchSpeed,
    expectedSlidePx: Math.round(targetSlidePx),
    knockdownDurationSec: isShotgun ? 2.8 : 2.35,
  };
}

export const PED_SHOVE_LINES: readonly string[] = [
  'Watch it bruv!',
  'Mind out mate!',
  'Easy now!',
  'Careful bruv!',
  'Watch the shoulder!',
];

export interface PedestrianShoveResult {
  shoved: boolean;
  pushVx: number;
  pushVy: number;
  sepX: number;
  sepY: number;
  reactionLine: string;
}

/**
 * Smooth lateral crowd shoulder-shove when Devon walks or sprints into non-hostile pedestrians.
 * Glides them gently to the side of Devon's path without knocking them out or triggering 999 calls.
 */
export function computePedestrianShove(
  devonX: number,
  devonY: number,
  devonVx: number,
  devonVy: number,
  pedX: number,
  pedY: number,
  pedRadius: number,
  devonRadius: number,
  seed = 0
): PedestrianShoveResult {
  const dx = pedX - devonX;
  const dy = pedY - devonY;
  const dist = Math.hypot(dx, dy);
  const contactDist = pedRadius + devonRadius + 6;
  const devonSpeed = Math.hypot(devonVx, devonVy);

  if (dist >= contactDist || devonSpeed < 18) {
    return { shoved: false, pushVx: 0, pushVy: 0, sepX: 0, sepY: 0, reactionLine: '' };
  }

  const moveX = devonVx / devonSpeed;
  const moveY = devonVy / devonSpeed;
  const cross = moveX * dy - moveY * dx;
  const sideSign = cross >= 0 ? 1 : -1;
  const latX = -moveY * sideSign;
  const latY = moveX * sideSign;

  const awayX = dist > 0.01 ? dx / dist : latX;
  const awayY = dist > 0.01 ? dy / dist : latY;

  const dirX = latX * 0.75 + awayX * 0.25;
  const dirY = latY * 0.75 + awayY * 0.25;
  const dirLen = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / dirLen;
  const ny = dirY / dirLen;

  const overlap = Math.max(0, contactDist - dist);
  const shoveSpeed = Math.min(185, 115 + devonSpeed * 0.32);

  return {
    shoved: true,
    pushVx: nx * shoveSpeed,
    pushVy: ny * shoveSpeed,
    sepX: nx * (overlap + 3.5),
    sepY: ny * (overlap + 3.5),
    reactionLine: PED_SHOVE_LINES[Math.abs(Math.floor(seed)) % PED_SHOVE_LINES.length],
  };
}

// === ACTIVE BRITISH "SOUTHERN" 4-CAR COMMUTER TRAIN SCHEDULER (25-35s PASSES) ===

export const SOUTHERN_TRAIN_MIN_INTERVAL_SEC = 25;
export const SOUTHERN_TRAIN_MAX_INTERVAL_SEC = 35;
export const SOUTHERN_TRAIN_SPEED = 420;
export const SOUTHERN_TRAIN_SPAN = 1040;

export interface SouthernTrainState {
  active: boolean;
  x: number;
  dir: 1 | -1;
  waitTimer: number;
  passCount: number;
}

export function createInitialSouthernTrainState(
  startX = 7200,
  dir: 1 | -1 = 1
): SouthernTrainState {
  return {
    active: true,
    x: startX,
    dir,
    waitTimer: 0,
    passCount: 1,
  };
}

/**
 * Advances the elevated viaduct Southern commuter train.
 * Runs cleanly across the full 24,000px borough viaduct with zero road-traffic collision,
 * then pauses 25-35 seconds before dispatching the next 4-car service in the opposite direction.
 */
export function stepSouthernTrainSchedule(
  state: SouthernTrainState,
  dt: number,
  worldW = 24000,
  rand01: () => number = Math.random
): { state: SouthernTrainState; justDispatched: boolean } {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  if (state.active) {
    const nextX = state.x + state.dir * SOUTHERN_TRAIN_SPEED * safeDt;
    const exitedRight = state.dir === 1 && nextX > worldW + SOUTHERN_TRAIN_SPAN;
    const exitedLeft = state.dir === -1 && nextX < -SOUTHERN_TRAIN_SPAN;
    if (exitedRight || exitedLeft) {
      const r = Math.max(0, Math.min(1, rand01()));
      const wait =
        SOUTHERN_TRAIN_MIN_INTERVAL_SEC +
        r * (SOUTHERN_TRAIN_MAX_INTERVAL_SEC - SOUTHERN_TRAIN_MIN_INTERVAL_SEC);
      return {
        state: {
          active: false,
          x: nextX,
          dir: state.dir === 1 ? -1 : 1,
          waitTimer: wait,
          passCount: state.passCount,
        },
        justDispatched: false,
      };
    }
    return {
      state: { ...state, x: nextX },
      justDispatched: false,
    };
  }

  const nextWait = state.waitTimer - safeDt;
  if (nextWait <= 0) {
    const spawnX = state.dir === 1 ? -SOUTHERN_TRAIN_SPAN : worldW + SOUTHERN_TRAIN_SPAN;
    return {
      state: {
        active: true,
        x: spawnX,
        dir: state.dir,
        waitTimer: 0,
        passCount: state.passCount + 1,
      },
      justDispatched: true,
    };
  }
  return {
    state: { ...state, waitTimer: nextWait },
    justDispatched: false,
  };
}

// ============================================================================
// TIGHTER MELEE COMBAT (BLOCK, PERFECT PARRY, POUNCE LUNGES) & MET POLICE HELPERS
// ============================================================================

export const PERFECT_PARRY_WINDOW_SEC = 0.18;
export const PERFECT_PARRY_HITSTOP_SEC = 0.035;
export const PERFECT_PARRY_STUN_SEC = 0.6;
export const BLOCK_DAMAGE_MULTIPLIER = 0.25;
export const POUNCE_LUNGE_BURST_PX = 75;

export const STOP_SEARCH_COOLDOWN_SEC = 240;
export const STOP_SEARCH_DURATION_SEC = 3.5;
export const STOP_SEARCH_TRIGGER_DIST_PX = 130;

export const POLICE_DUAL_BAILOUT_DIST_PX = 170;
export const POLICE_DUAL_BAILOUT_SLOW_MPH = 10;

export interface PlayerBlockEvaluation {
  parried: boolean;
  blocked: boolean;
  finalDamage: number;
  hitstopSec: number;
  attackerStunSec: number;
  preventStagger: boolean;
}

/**
 * Evaluates Devon's active guard/parry timing against an incoming melee blow.
 * - Tapping BLOCK within 0.18s triggers a Perfect Parry (0 dmg, 35ms hit-stop, 0.6s attacker stun).
 * - Holding BLOCK cuts incoming melee damage by 75% and prevents stagger/knockdown.
 */
export function evaluatePlayerBlockOrParry(
  blocking: boolean,
  timeSinceBlockStart: number,
  incomingDamage: number
): PlayerBlockEvaluation {
  const safeDmg = Math.max(0, incomingDamage);
  if (!blocking) {
    return {
      parried: false,
      blocked: false,
      finalDamage: safeDmg,
      hitstopSec: 0,
      attackerStunSec: 0,
      preventStagger: false,
    };
  }
  if (timeSinceBlockStart >= 0 && timeSinceBlockStart <= PERFECT_PARRY_WINDOW_SEC) {
    return {
      parried: true,
      blocked: true,
      finalDamage: 0,
      hitstopSec: PERFECT_PARRY_HITSTOP_SEC,
      attackerStunSec: PERFECT_PARRY_STUN_SEC,
      preventStagger: true,
    };
  }
  return {
    parried: false,
    blocked: true,
    finalDamage: Math.max(1, Math.round(safeDmg * BLOCK_DAMAGE_MULTIPLIER)),
    hitstopSec: 0,
    attackerStunSec: 0,
    preventStagger: true,
  };
}

/**
 * Returns true when tapping ATTACK while sprinting or closing toward a locked-on opponent
 * should trigger a 75px Pounce / Lunge forward burst slash that breaks basic enemy blocks.
 */
export function shouldTriggerPounceLunge(
  sprinting: boolean,
  movingTowardTarget: boolean,
  distToTarget: number
): boolean {
  if (distToTarget < 46 || distToTarget > 165) return false;
  return sprinting || movingTowardTarget;
}

export interface PoliceDualBailoutInput {
  activeChase: boolean;
  playerOnFoot: boolean;
  distToPlayer: number;
  speedPx: number;
  occupantsRemaining: number;
}

/**
 * Returns true when a pursuing Met Police cruiser catches up within 170px of Devon on foot
 * OR slows below 10 mph beside him, triggering both front doors to swing open and both officers to hop out.
 */
export function shouldPoliceDualBailOut(input: PoliceDualBailoutInput): boolean {
  if (!input.activeChase || !input.playerOnFoot || input.occupantsRemaining <= 0) {
    return false;
  }
  const speedMph = speedPxToMph(input.speedPx);
  const closeCatchup = input.distToPlayer <= POLICE_DUAL_BAILOUT_DIST_PX;
  const slowBeside = speedMph < POLICE_DUAL_BAILOUT_SLOW_MPH && input.distToPlayer <= 280;
  return closeCatchup || slowBeside;
}





