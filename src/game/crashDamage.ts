import type { VehicleVisualClass } from './vehicleRenderer';

export type ImpactZone = 'front' | 'rear' | 'left' | 'right';

export interface VehicleSmashDamage {
  /** 0..1 directional deformation severity on each side of the chassis */
  front: number;
  rear: number;
  left: number;
  right: number;
  /** 0..1 front windscreen spiderweb crack progression */
  windshieldCrack: number;
  /** True once a severe frontal impact blows out the front windscreen */
  windshieldShattered: boolean;
  headlightLeftBroken: boolean;
  headlightRightBroken: boolean;
  taillightLeftBroken: boolean;
  taillightRightBroken: boolean;
  /** -1..1 hanging tilt for crooked smashed bumpers */
  bumperFrontSkew: number;
  bumperRearSkew: number;
  /** Two-wheelers knocked onto their side after a crash */
  tippedOnSide?: boolean;
  tippedSideDir?: -1 | 1;
}

export function createEmptySmashDamage(): VehicleSmashDamage {
  return {
    front: 0,
    rear: 0,
    left: 0,
    right: 0,
    windshieldCrack: 0,
    windshieldShattered: false,
    headlightLeftBroken: false,
    headlightRightBroken: false,
    taillightLeftBroken: false,
    taillightRightBroken: false,
    bumperFrontSkew: 0,
    bumperRearSkew: 0,
    tippedOnSide: false,
    tippedSideDir: 1,
  };
}

export function getOverallSmashLevel(dmg?: VehicleSmashDamage): number {
  if (!dmg) return 0;
  const maxZone = Math.max(dmg.front, dmg.rear, dmg.left, dmg.right);
  const avgZone = (dmg.front + dmg.rear + dmg.left + dmg.right) * 0.25;
  return Math.min(1, maxZone * 0.72 + avgZone * 0.28 + (dmg.windshieldShattered ? 0.14 : 0));
}

/**
 * Maps a world-space vector from vehicle center -> contact point into the exact
 * vehicle face ('front' | 'rear' | 'left' | 'right') accounting for chassis aspect ratio.
 */
export function classifyImpactZone(
  vehicleAngle: number,
  relX: number,
  relY: number,
  length = 58,
  width = 28
): ImpactZone {
  const cos = Math.cos(vehicleAngle);
  const sin = Math.sin(vehicleAngle);
  const fwdDot = relX * cos + relY * sin;
  const rightDot = -relX * sin + relY * cos;

  const halfL = Math.max(12, length * 0.5);
  const halfW = Math.max(8, width * 0.5);
  const normFwd = Math.abs(fwdDot) / halfL;
  const normLat = Math.abs(rightDot) / halfW;

  if (normFwd >= normLat * 0.85) {
    return fwdDot >= 0 ? 'front' : 'rear';
  }
  return rightDot >= 0 ? 'right' : 'left';
}

export interface SmashDamageResult {
  damage: VehicleSmashDamage;
  zone: ImpactZone;
  newlyShatteredWindshield: boolean;
  newlyRuined: boolean;
}

/**
 * Applies localized directional impact deformation to a car, van, cruiser, bus, or two-wheeler.
 * Mutates `existing` in place if provided (or creates a new record) and returns impact flags.
 */
export function applyDirectionalSmashDamage(
  existing: VehicleSmashDamage | undefined,
  vehicleAngle: number,
  contactRelX: number,
  contactRelY: number,
  intensity: number,
  options?: { isBike?: boolean; length?: number; width?: number }
): SmashDamageResult {
  const dmg = existing ?? createEmptySmashDamage();
  const prevOverall = getOverallSmashLevel(dmg);
  const prevShattered = dmg.windshieldShattered;

  const length = options?.length ?? (options?.isBike ? 28 : 58);
  const width = options?.width ?? (options?.isBike ? 12 : 28);
  const zone = classifyImpactZone(vehicleAngle, contactRelX, contactRelY, length, width);

  const cos = Math.cos(vehicleAngle);
  const sin = Math.sin(vehicleAngle);
  const rightDot = -contactRelX * sin + contactRelY * cos;
  const sideSign: -1 | 1 = rightDot >= 0 ? 1 : -1;

  const clampedIntensity = Math.max(0.06, Math.min(1.4, intensity));
  const delta = Math.max(0.08, Math.min(0.88, clampedIntensity * 0.72));

  // Primary impacted face gets full crumple
  dmg[zone] = Math.min(1, dmg[zone] + delta);

  // Oblique corner hits spill subtle crease damage onto the adjacent flank
  const absRight = Math.abs(rightDot);
  if ((zone === 'front' || zone === 'rear') && absRight > width * 0.16) {
    const flank: 'left' | 'right' = sideSign > 0 ? 'right' : 'left';
    dmg[flank] = Math.min(1, dmg[flank] + delta * 0.28);
  }

  if (zone === 'front') {
    if (dmg.front >= 0.22) {
      if (absRight < width * 0.15 && dmg.front >= 0.42) {
        dmg.headlightLeftBroken = true;
        dmg.headlightRightBroken = true;
      } else if (sideSign < 0) {
        dmg.headlightLeftBroken = true;
      } else {
        dmg.headlightRightBroken = true;
      }
    }
    if (dmg.front >= 0.62) {
      dmg.headlightLeftBroken = true;
      dmg.headlightRightBroken = true;
    }
    if (Math.abs(dmg.bumperFrontSkew) < 0.05) {
      dmg.bumperFrontSkew = sideSign * Math.min(1, dmg.front);
    } else {
      dmg.bumperFrontSkew =
        Math.sign(dmg.bumperFrontSkew) * Math.min(1, Math.abs(dmg.bumperFrontSkew) + delta * 0.55);
    }

    if (!options?.isBike) {
      if (clampedIntensity >= 0.3 || dmg.front >= 0.44) {
        dmg.windshieldCrack = Math.min(1, dmg.windshieldCrack + delta * 0.72);
      }
      if (clampedIntensity >= 0.66 || dmg.windshieldCrack >= 0.88) {
        dmg.windshieldCrack = 1;
        dmg.windshieldShattered = true;
      }
    }
  } else if (zone === 'rear') {
    if (dmg.rear >= 0.24) {
      if (absRight < width * 0.15 && dmg.rear >= 0.45) {
        dmg.taillightLeftBroken = true;
        dmg.taillightRightBroken = true;
      } else if (sideSign < 0) {
        dmg.taillightLeftBroken = true;
      } else {
        dmg.taillightRightBroken = true;
      }
    }
    if (dmg.rear >= 0.64) {
      dmg.taillightLeftBroken = true;
      dmg.taillightRightBroken = true;
    }
    if (Math.abs(dmg.bumperRearSkew) < 0.05) {
      dmg.bumperRearSkew = sideSign * Math.min(1, dmg.rear);
    } else {
      dmg.bumperRearSkew =
        Math.sign(dmg.bumperRearSkew) * Math.min(1, Math.abs(dmg.bumperRearSkew) + delta * 0.55);
    }
  } else if (!options?.isBike && clampedIntensity >= 0.65) {
    // Severe T-bone side crash also spiderwebs the windscreen
    dmg.windshieldCrack = Math.min(1, dmg.windshieldCrack + delta * 0.34);
  }

  if (options?.isBike && clampedIntensity >= 0.16) {
    dmg.tippedOnSide = true;
    dmg.tippedSideDir = sideSign;
  }

  const newOverall = getOverallSmashLevel(dmg);
  return {
    damage: dmg,
    zone,
    newlyShatteredWindshield: !prevShattered && dmg.windshieldShattered,
    newlyRuined: prevOverall < 0.65 && newOverall >= 0.65,
  };
}

export interface WindshieldEjectionParams {
  vehicleId: string;
  zone: ImpactZone;
  /** Pre-impact forward closing speed in px/s */
  frontalImpactSpeedPx: number;
  /** Normalized 0..1+ crash severity */
  impactStrength: number;
  carX: number;
  carY: number;
  carAngle: number;
  carLength: number;
  currentHp: number;
}

export interface WindshieldEjectionResult {
  eject: boolean;
  spawnX: number;
  spawnY: number;
  launchVx: number;
  launchVy: number;
  hpDamage: number;
  knockdownDuration: number;
}

/**
 * Determines whether a severe frontal car crash launches Devon out through the front windscreen.
 * Mopeds are excluded (they use bike crash fall-off instead).
 */
export function evaluateWindshieldEjection(
  params: WindshieldEjectionParams
): WindshieldEjectionResult {
  const noEject: WindshieldEjectionResult = {
    eject: false,
    spawnX: params.carX,
    spawnY: params.carY,
    launchVx: 0,
    launchVy: 0,
    hpDamage: 0,
    knockdownDuration: 0,
  };

  if (params.vehicleId === 'ai_moped') return noEject;
  if (params.zone !== 'front') return noEject;

  // 295 px/s ~= 47-55 MPH; triggers reliably on hard high-speed wall or head-on smashes
  const severeSpeedHit = params.frontalImpactSpeedPx >= 295 && params.impactStrength >= 0.52;
  const massiveImpact = params.frontalImpactSpeedPx >= 250 && params.impactStrength >= 0.72;
  if (!severeSpeedHit && !massiveImpact) return noEject;

  const cos = Math.cos(params.carAngle);
  const sin = Math.sin(params.carAngle);
  const bonnetClear = Math.max(30, params.carLength * 0.56 + 8);
  const launchSpeed = Math.max(225, Math.min(395, params.frontalImpactSpeedPx * 0.82));

  const rawDamage = Math.round(18 + Math.min(20, (params.frontalImpactSpeedPx - 240) * 0.08));
  // Keep dramatic playability: if Devon started above 24 HP, cap ejection damage so he survives with >= 14 HP
  const hpDamage =
    params.currentHp > 24 ? Math.min(rawDamage, Math.max(12, params.currentHp - 14)) : rawDamage;

  return {
    eject: true,
    spawnX: params.carX + cos * bonnetClear,
    spawnY: params.carY + sin * bonnetClear,
    launchVx: cos * launchSpeed,
    launchVy: sin * launchSpeed,
    hpDamage,
    knockdownDuration: 2.65,
  };
}

export interface BikeCrashFallOffParams {
  /** Speed of the bike before impact (px/s) */
  bikeSpeedPx: number;
  /** Relative closing speed of the collision (px/s) */
  closingSpeedPx: number;
  /** True when struck by a car, van, bus, police cruiser, or rival car */
  isStruckByCar?: boolean;
  riderAngle: number;
  riderVx: number;
  riderVy: number;
  /** Unit normal pointing FROM obstacle/car TOWARD the bike */
  pushNormalX: number;
  pushNormalY: number;
  currentHp?: number;
}

export interface BikeCrashFallOffResult {
  fallOff: boolean;
  launchVx: number;
  launchVy: number;
  bikeSkidVx: number;
  bikeSkidVy: number;
  bikeTipDir: -1 | 1;
  hpDamage: number;
  knockdownDuration: number;
}

/**
 * Determines whether a bike / e-bike / Lime scooter / moped / Sur-Ron crash throws the rider off
 * onto the tarmac while sending the bike skidding onto its side.
 */
export function evaluateBikeCrashFallOff(
  params: BikeCrashFallOffParams
): BikeCrashFallOffResult {
  const noFall: BikeCrashFallOffResult = {
    fallOff: false,
    launchVx: 0,
    launchVy: 0,
    bikeSkidVx: 0,
    bikeSkidVy: 0,
    bikeTipDir: 1,
    hpDamage: 0,
    knockdownDuration: 0,
  };

  const hitHardByCar = Boolean(params.isStruckByCar) && params.closingSpeedPx >= 72;
  const crashedAtSpeed = params.bikeSpeedPx >= 115 && params.closingSpeedPx >= 105;
  const suddenImpact = params.closingSpeedPx >= 135;

  if (!hitHardByCar && !crashedAtSpeed && !suddenImpact) return noFall;

  const cos = Math.cos(params.riderAngle);
  const sin = Math.sin(params.riderAngle);
  const nxLen = Math.hypot(params.pushNormalX, params.pushNormalY);
  const nx = nxLen > 0.01 ? params.pushNormalX / nxLen : -cos;
  const ny = nxLen > 0.01 ? params.pushNormalY / nxLen : -sin;

  // Rider keeps partial forward momentum + gets knocked along the collision push vector
  const launchMag = Math.max(155, Math.min(315, params.closingSpeedPx * 0.92 + 55));
  const blendX = nx * 0.72 + (params.riderVx / Math.max(90, params.bikeSpeedPx || 90)) * 0.38;
  const blendY = ny * 0.72 + (params.riderVy / Math.max(90, params.bikeSpeedPx || 90)) * 0.38;
  const bLen = Math.hypot(blendX, blendY) || 1;
  const launchVx = (blendX / bLen) * launchMag;
  const launchVy = (blendY / bLen) * launchMag;

  // Bike skids sideways/deflected so it visibly separates from the tumbled rider
  const sideDot = -nx * sin + ny * cos;
  const bikeTipDir: -1 | 1 = sideDot >= 0 ? 1 : -1;
  const perpX = -ny * bikeTipDir;
  const perpY = nx * bikeTipDir;
  const skidMag = Math.max(95, Math.min(220, launchMag * 0.62));
  const bikeSkidVx = (nx * 0.5 + perpX * 0.86) * skidMag;
  const bikeSkidVy = (ny * 0.5 + perpY * 0.86) * skidMag;

  const rawDamage = Math.round(
    10 + Math.min(22, Math.max(0, params.closingSpeedPx - 70) * 0.085)
  );
  const hpDamage =
    typeof params.currentHp === 'number' && params.currentHp > 20
      ? Math.min(rawDamage, Math.max(8, params.currentHp - 10))
      : rawDamage;

  return {
    fallOff: true,
    launchVx,
    launchVy,
    bikeSkidVx,
    bikeSkidVy,
    bikeTipDir,
    hpDamage,
    knockdownDuration: 2.15,
  };
}

/**
 * Renders directional crumpled-metal car smash damage, crooked bumpers, shattered headlights,
 * side scrape gouges, and cracked/blown-out windscreens dynamically in world space at 60fps.
 */
export function drawVehicleSmashDamageOverlay(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  dmg: VehicleSmashDamage,
  time: number,
  layer: 'chassis' | 'cabin'
): void {
  if (layer === 'chassis') {
    // 1. FRONT END CRUMPLE, BUCKLED BONNET & HANGING BUMPER
    if (dmg.front > 0.08) {
      const f = dmg.front;
      const dentDepth = 2.6 + f * (hw * 0.24);

      ctx.save();
      // Jagged crumpled dark recess eating into the front bumper/bonnet
      ctx.fillStyle = `rgba(12, 14, 18, ${0.42 + f * 0.45})`;
      ctx.beginPath();
      ctx.moveTo(hw + 1, -hh * 0.82);
      ctx.lineTo(hw - dentDepth * 0.65, -hh * 0.52);
      ctx.lineTo(hw - dentDepth * 1.05, -hh * 0.14);
      ctx.lineTo(hw - dentDepth * 0.72, hh * 0.22);
      ctx.lineTo(hw - dentDepth * 0.96, hh * 0.58);
      ctx.lineTo(hw + 1, hh * 0.82);
      ctx.closePath();
      ctx.fill();

      // Bare scraped silver metal ridge along the crumpled edge
      ctx.strokeStyle = `rgba(203, 213, 225, ${0.38 + f * 0.48})`;
      ctx.lineWidth = 1.1 + f * 0.7;
      ctx.beginPath();
      ctx.moveTo(hw - dentDepth * 0.5, -hh * 0.58);
      ctx.lineTo(hw - dentDepth * 1.05, -hh * 0.14);
      ctx.lineTo(hw - dentDepth * 0.68, hh * 0.22);
      ctx.lineTo(hw - dentDepth * 0.92, hh * 0.56);
      ctx.stroke();

      // Buckled V-crease folds across the bonnet
      if (f >= 0.28) {
        ctx.strokeStyle = `rgba(15, 23, 42, ${0.42 + f * 0.4})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(hw - dentDepth * 0.75, -hh * 0.35);
        ctx.lineTo(hw * 0.32, -hh * 0.08);
        ctx.lineTo(hw - dentDepth * 0.8, hh * 0.34);
        ctx.stroke();

        ctx.strokeStyle = `rgba(226, 232, 240, ${0.26 + f * 0.25})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(hw - dentDepth * 0.65, -hh * 0.3);
        ctx.lineTo(hw * 0.36, -hh * 0.05);
        ctx.stroke();
      }

      // Crooked / partially detached front bumper bar hanging off the nose!
      if (f >= 0.36) {
        const skew = (dmg.bumperFrontSkew || 0.7) * (0.18 + f * 0.32);
        const hangOut = 1.5 + f * 3.4;
        ctx.save();
        ctx.translate(hw + hangOut * 0.45, skew > 0 ? -hh * 0.42 : hh * 0.42);
        ctx.rotate(skew);
        ctx.fillStyle = '#18181b';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.roundRect(-2.1, skew > 0 ? -hh * 0.2 : -hh * 1.15, 3.6, hh * 1.35, 1.2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Smashed black headlight sockets
      if (dmg.headlightLeftBroken) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(hw - 4.4, -hh * 0.84, 4.4, hh * 0.34);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(hw - 4, -hh * 0.8);
        ctx.lineTo(hw - 0.5, -hh * 0.54);
        ctx.stroke();
      }
      if (dmg.headlightRightBroken) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(hw - 4.4, hh * 0.5, 4.4, hh * 0.34);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(hw - 4, hh * 0.54);
        ctx.lineTo(hw - 0.5, hh * 0.8);
        ctx.stroke();
      }

      // Radiator steam / dark smoke wisps rising from heavily wrecked front engine bay
      if (f >= 0.56) {
        const puffAlpha = 0.22 + (f - 0.56) * 0.45;
        for (let p = 0; p < 2; p++) {
          const phase = (time * 1.7 + p * 0.5) % 1;
          const sx = hw * 0.58 - phase * 10;
          const sy = (p === 0 ? -3.5 : 3.2) + Math.sin(time * 4 + p * 2.1) * 3;
          const r = 3.2 + phase * 6.5;
          ctx.fillStyle = f >= 0.82
            ? `rgba(38, 41, 48, ${puffAlpha * (1 - phase)})`
            : `rgba(203, 213, 225, ${puffAlpha * (1 - phase)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 2. REAR END CRUMPLE, CRUSHED BOOT & HANGING BUMPER
    if (dmg.rear > 0.08) {
      const r = dmg.rear;
      const dentDepth = 2.2 + r * (hw * 0.2);

      ctx.save();
      ctx.fillStyle = `rgba(12, 14, 18, ${0.4 + r * 0.44})`;
      ctx.beginPath();
      ctx.moveTo(-hw - 1, -hh * 0.8);
      ctx.lineTo(-hw + dentDepth * 0.72, -hh * 0.46);
      ctx.lineTo(-hw + dentDepth * 1.0, 0);
      ctx.lineTo(-hw + dentDepth * 0.68, hh * 0.5);
      ctx.lineTo(-hw - 1, hh * 0.8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(203, 213, 225, ${0.35 + r * 0.42})`;
      ctx.lineWidth = 1.0 + r * 0.6;
      ctx.beginPath();
      ctx.moveTo(-hw + dentDepth * 0.68, -hh * 0.48);
      ctx.lineTo(-hw + dentDepth * 0.96, 0);
      ctx.lineTo(-hw + dentDepth * 0.64, hh * 0.48);
      ctx.stroke();

      if (r >= 0.38) {
        const skew = (dmg.bumperRearSkew || -0.7) * (0.16 + r * 0.28);
        ctx.save();
        ctx.translate(-hw - 1.5, skew > 0 ? -hh * 0.35 : hh * 0.35);
        ctx.rotate(-skew);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-1.8, skew > 0 ? -hh * 0.25 : -hh * 1.0, 3.2, hh * 1.25);
        ctx.restore();
      }

      if (dmg.taillightLeftBroken) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-hw, -hh * 0.84, 3.8, hh * 0.32);
      }
      if (dmg.taillightRightBroken) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-hw, hh * 0.52, 3.8, hh * 0.32);
      }
      ctx.restore();
    }

    // 3. LEFT & RIGHT SIDE BASH DENTS & LONG METALLIC SCRAPE GOUGES
    const drawSideDamage = (side: -1 | 1, sev: number): void => {
      if (sev <= 0.08) return;
      const edgeY = side * hh;
      const inset = side * (2.2 + sev * (hh * 0.3));

      ctx.save();
      // Caved-in door panel dent shadow
      ctx.fillStyle = `rgba(10, 12, 16, ${0.36 + sev * 0.42})`;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.56, edgeY);
      ctx.lineTo(-hw * 0.28, edgeY - inset * 0.88);
      ctx.lineTo(hw * 0.08, edgeY - inset * 1.05);
      ctx.lineTo(hw * 0.46, edgeY - inset * 0.68);
      ctx.lineTo(hw * 0.62, edgeY);
      ctx.closePath();
      ctx.fill();

      // Long metallic silver & charcoal paint-scrape streaks along flank
      ctx.strokeStyle = `rgba(226, 232, 240, ${0.42 + sev * 0.45})`;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.52, edgeY - side * 1.5);
      ctx.lineTo(-hw * 0.12, edgeY - inset * 0.72);
      ctx.lineTo(hw * 0.34, edgeY - inset * 0.55);
      ctx.lineTo(hw * 0.56, edgeY - side * 1.8);
      ctx.stroke();

      if (sev >= 0.36) {
        ctx.strokeStyle = `rgba(30, 41, 59, ${0.55 + sev * 0.3})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-hw * 0.34, edgeY - inset * 0.52);
        ctx.lineTo(hw * 0.22, edgeY - inset * 0.86);
        ctx.stroke();
      }
      ctx.restore();
    };

    drawSideDamage(-1, dmg.left);
    drawSideDamage(1, dmg.right);
    return;
  }

  // CABIN LAYER: CRACKED OR BLOWN-OUT SHATTERED FRONT WINDSCREEN
  if (!dmg.windshieldShattered && dmg.windshieldCrack < 0.2) return;

  // Locate front windscreen rectangle cleanly across car / van / bus / ambulance proportions
  const isCabForward =
    vClass === 'double_decker_bus' || vClass === 'box_truck' || vClass === 'delivery_van';
  const wsFrontX = isCabForward ? hw * 0.82 : hw * 0.34;
  const wsBackX = isCabForward ? hw * 0.56 : hw * 0.08;
  const wsMidX = (wsFrontX + wsBackX) * 0.5;
  const wsHalfH = hh * (isCabForward ? 0.72 : 0.64);

  ctx.save();
  if (dmg.windshieldShattered) {
    // Dark blown-out windscreen cavity showing interior cabin void + shattered white glass teeth
    ctx.fillStyle = 'rgba(6, 9, 14, 0.88)';
    ctx.beginPath();
    ctx.moveTo(wsBackX, -wsHalfH * 0.92);
    ctx.lineTo(wsFrontX, -wsHalfH * 0.84);
    ctx.lineTo(wsFrontX, wsHalfH * 0.84);
    ctx.lineTo(wsBackX, wsHalfH * 0.92);
    ctx.closePath();
    ctx.fill();

    // Jagged white frosted safety-glass rim shards clinging to the frame
    ctx.fillStyle = 'rgba(224, 242, 254, 0.82)';
    ctx.beginPath();
    ctx.moveTo(wsFrontX, -wsHalfH * 0.86);
    ctx.lineTo(wsMidX + 1.5, -wsHalfH * 0.58);
    ctx.lineTo(wsFrontX - 1.2, -wsHalfH * 0.36);
    ctx.lineTo(wsFrontX, -wsHalfH * 0.86);
    ctx.moveTo(wsFrontX, wsHalfH * 0.86);
    ctx.lineTo(wsMidX + 0.8, wsHalfH * 0.52);
    ctx.lineTo(wsFrontX - 1.5, wsHalfH * 0.28);
    ctx.lineTo(wsFrontX, wsHalfH * 0.86);
    ctx.moveTo(wsBackX, -wsHalfH * 0.9);
    ctx.lineTo(wsMidX - 0.5, -wsHalfH * 0.65);
    ctx.lineTo(wsBackX + 1.8, -wsHalfH * 0.28);
    ctx.lineTo(wsBackX, -wsHalfH * 0.9);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.92)';
    ctx.lineWidth = 1.05;
    ctx.strokeRect(wsBackX, -wsHalfH * 0.88, wsFrontX - wsBackX, wsHalfH * 1.76);
  } else {
    // Crisp white/ice-blue spiderweb crack lines across intact glass
    const c = dmg.windshieldCrack;
    const impactY = (dmg.bumperFrontSkew || 0.25) * wsHalfH * 0.35;
    ctx.strokeStyle = `rgba(224, 242, 254, ${0.48 + c * 0.45})`;
    ctx.lineWidth = 0.85 + c * 0.35;
    const spokes = c >= 0.55 ? 7 : 4;
    for (let s = 0; s < spokes; s++) {
      const ang = (s / spokes) * Math.PI * 2 + 0.35;
      const rad = (wsFrontX - wsBackX) * (0.45 + c * 0.45);
      ctx.beginPath();
      ctx.moveTo(wsMidX, impactY);
      ctx.lineTo(
        Math.max(wsBackX, Math.min(wsFrontX, wsMidX + Math.cos(ang) * rad)),
        Math.max(-wsHalfH, Math.min(wsHalfH, impactY + Math.sin(ang) * wsHalfH * (0.55 + c * 0.4)))
      );
      ctx.stroke();
    }
    // Central white impact bullseye star
    ctx.fillStyle = 'rgba(240, 249, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(wsMidX, impactY, 1.4 + c * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws scraped metal gouges, twisted handlebars/wheel misalignment, and broken headlight
 * onto a smashed or tipped-over two-wheeler (bicycle, e-bike, Lime scooter, moped, or Sur-Ron).
 */
export function drawBikeSmashOverlay(
  ctx: CanvasRenderingContext2D,
  dmg: VehicleSmashDamage,
  halfLen = 14,
  halfWid = 6
): void {
  const sev = getOverallSmashLevel(dmg);
  if (sev <= 0.08 && !dmg.tippedOnSide) return;

  ctx.save();
  // Tarmac scrape gouges & debris marks beneath tipped/ruined frame
  if (dmg.tippedOnSide) {
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.52)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.85, -halfWid * 0.7);
    ctx.lineTo(halfLen * 0.65, halfWid * 0.35);
    ctx.moveTo(-halfLen * 0.4, halfWid * 0.65);
    ctx.lineTo(halfLen * 0.75, -halfWid * 0.25);
    ctx.stroke();
  }

  // Bent/twisted front fork & crooked handlebar accent
  if (sev >= 0.22) {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(halfLen * 0.48, -halfWid * 0.95);
    ctx.lineTo(halfLen * 0.78, halfWid * 0.75);
    ctx.stroke();
  }

  // Dark broken headlight & scuffed fairing dent
  if (dmg.front >= 0.2 || dmg.headlightLeftBroken || dmg.headlightRightBroken) {
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(halfLen * 0.88, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Metallic scuff lines along chassis
  if (sev >= 0.16) {
    ctx.strokeStyle = `rgba(241, 245, 249, ${0.42 + sev * 0.42})`;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.5, -halfWid * 0.3);
    ctx.lineTo(halfLen * 0.35, halfWid * 0.2);
    ctx.stroke();
  }
  ctx.restore();
}
