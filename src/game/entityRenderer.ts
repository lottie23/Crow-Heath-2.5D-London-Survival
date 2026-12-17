import {
  BulletTracer,
  CarState,
  CashPickup,
  DroppedMachete,
  FootEnemy,
  getDevonOutfitSpec,
  getVehicleSpec,
  GpsRoutePoint,
  GpsWaypoint,
  HelicopterState,
  MacheteId,
  MACHETES,
  MapData,
  NpcHeadwear,
  Pedestrian,
  PlayerFootState,
  PoliceUnit,
  RivalCar,
  Roadblock,
  TaserDart,
  TrafficVehicle,
} from './types';
import { getVisibleGridBounds } from './mapData';
import {
  GET_UP_DURATION_SEC,
  isInViewportFrustum,
  pickNpcHeadwear,
  VIEWPORT_CULL_MARGIN,
} from './physics';
import { ProceduralTextures } from './textures';
import {
  computeVehicleLocalRoofLift,
  drawSculptedVehicle25D,
  drawVehicleHeadlightBeams,
} from './vehicleRenderer';

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  fade: boolean;
}

/**
 * Draws pooled tire drift skidmarks on the wet asphalt.
 */
export function drawSkidMarks(
  ctx: CanvasRenderingContext2D,
  skids: SkidMark[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  ctx.save();
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < skids.length; i++) {
    const s = skids[i];
    if (s.alpha <= 0.01) continue;
    if (s.x1 < left || s.x1 > right || s.y1 < top || s.y1 > bottom) continue;
    ctx.strokeStyle = `rgba(8, 10, 12, ${s.alpha * 0.65})`;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws glowing £ cash bundles, high-value stashes, drop-offs, and KO rival drops.
 */
export function drawCashPickups(
  ctx: CanvasRenderingContext2D,
  pickups: CashPickup[],
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (p.collected) continue;
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;

    const bob = Math.sin(time * 4.5 + p.pulsePhase) * 2.5;
    const isHigh = p.type === 'stash' || p.type === 'dropoff';

    const ringR = (isHigh ? 24 : 18) + Math.sin(time * 5 + p.pulsePhase) * 3.5;
    const glowR = ringR + 14;
    ctx.drawImage(
      isHigh ? textures.amberGlow : textures.emeraldGlow,
      p.x - glowR,
      p.y - glowR,
      glowR * 2,
      glowR * 2
    );

    ctx.strokeStyle = isHigh ? '#facc15' : '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ringR * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(Math.sin(time * 2 + p.pulsePhase) * 0.12);

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-11, -5, 24, 14);

    ctx.fillStyle = p.type === 'dropoff' ? '#f59e0b' : '#10b981';
    ctx.fillRect(-12, -7, 24, 14);
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-12, -7, 24, 14);

    ctx.fillStyle = isHigh ? '#fef08a' : '#ecfdf5';
    ctx.fillRect(-4, -7, 8, 14);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('£', 0, 0.5);

    if (isHigh || p.type === 'enemy_drop') {
      ctx.fillStyle = isHigh ? '#fef08a' : '#6ee7b7';
      ctx.font = '700 10px ui-monospace, Menlo, monospace';
      ctx.fillText(`£${p.value}`, 0, -16);
    }

    ctx.restore();
  }
}

/**
 * Draws glowing dropped machetes left on the tarmac when armed rival crew enforcers are knocked out.
 */
export function drawDroppedMachetes(
  ctx: CanvasRenderingContext2D,
  drops: DroppedMachete[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    if (d.x < left || d.x > right || d.y < top || d.y > bottom) continue;
    const spec = MACHETES[d.macheteId];
    const pulse = 0.65 + 0.35 * Math.sin(time * 6 + d.pulsePhase);

    ctx.save();
    ctx.translate(d.x, d.y);

    // Pulsing red/silver ground pickup aura
    ctx.fillStyle = `rgba(239, 68, 68, ${(0.18 * pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(0, 0, 19 + pulse * 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(248, 250, 252, ${(0.85 * pulse).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating glinting steel machete icon
    ctx.save();
    ctx.rotate(d.angle + Math.sin(time * 3 + d.pulsePhase) * 0.22);
    ctx.fillStyle = '#292524';
    ctx.fillRect(-13, -2, 6, 4);
    ctx.fillStyle = spec.bladeColor;
    ctx.beginPath();
    ctx.moveTo(-7, -2.3);
    ctx.lineTo(12, -3.4);
    ctx.lineTo(16, 0.5);
    ctx.lineTo(11, 2.8);
    ctx.lineTo(-7, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = spec.edgeColor;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-6, -2.2);
    ctx.lineTo(12, -3.2);
    ctx.lineTo(15.5, 0.4);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fecaca';
    ctx.font = '800 8.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(spec.shortName, 0, -20);

    ctx.restore();
  }
}

function drawCrowbarInHand(
  ctx: CanvasRenderingContext2D,
  handX: number,
  handY: number,
  swingProgress: number,
  isSwinging: boolean,
  windupPull: number
): void {
  ctx.save();
  ctx.translate(handX, handY);
  const rot = isSwinging
    ? 1.1 - swingProgress * 2.35
    : windupPull > 0
    ? 0.35 + windupPull * 0.95
    : 0.32;
  ctx.rotate(rot);

  // Heavy forged dark-steel shaft
  ctx.fillStyle = '#334155';
  ctx.fillRect(-3, -1.8, 22, 3.6);
  // Crimson powder-coat grip band
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(2, -1.9, 10, 3.8);
  // Bright hooked pry-claw head
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.quadraticCurveTo(23.5, -1, 22.5, -5.8);
  ctx.stroke();
  ctx.restore();
}

function drawMacheteInHand(
  ctx: CanvasRenderingContext2D,
  macheteId: MacheteId,
  handX: number,
  handY: number,
  swingProgress: number,
  isSwinging: boolean,
  windupPull = 0
): void {
  const spec = MACHETES[macheteId];

  // === FIREARM 1: SAWN-OFF SHOTGUN (£20,000) ===
  if (macheteId === 'shotgun') {
    const recoil = isSwinging ? Math.sin(Math.min(1, swingProgress * 2.2) * Math.PI) * -5.5 : 0;
    ctx.save();
    ctx.translate(handX + recoil, handY - 3.5);
    // Sawed walnut stock
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-7, -2.6, 10, 5.2);
    // Twin dark steel side-by-side barrels
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(3, -3.1, 18, 2.7);
    ctx.fillRect(3, 0.4, 18, 2.7);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(5, -2.5, 14, 0.9);
    ctx.fillRect(5, 1.0, 14, 0.9);
    // Brass receiver band
    ctx.fillStyle = '#d97706';
    ctx.fillRect(2, -3.2, 3, 6.4);
    // Fiery buckshot muzzle blast
    if (isSwinging && swingProgress < 0.35) {
      const flashAlpha = 1 - swingProgress / 0.35;
      ctx.fillStyle = `rgba(251, 191, 36, ${(0.95 * flashAlpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(39, -11);
      ctx.lineTo(34, 0);
      ctx.lineTo(39, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * flashAlpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(24, 0, 5 * flashAlpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // === FIREARM 2: WW2 SERVICE PISTOL (£30,000) ===
  if (macheteId === 'ww2_pistol') {
    const recoil = isSwinging ? Math.sin(Math.min(1, swingProgress * 2.6) * Math.PI) * -3.5 : 0;
    ctx.save();
    ctx.translate(handX + recoil, handY - 2);
    // Vintage walnut grip + blued steel slide
    ctx.fillStyle = '#5c3416';
    ctx.fillRect(-3, -1.8, 5, 3.6);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(1, -2.3, 15, 4.4);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(3, -1.6, 11, 1.1);
    // Brass sight tip
    ctx.fillStyle = '#fde047';
    ctx.fillRect(14.5, -1.2, 2, 2.4);
    if (isSwinging && swingProgress < 0.32) {
      const flashAlpha = 1 - swingProgress / 0.32;
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.95 * flashAlpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(31, -5.5);
      ctx.lineTo(27, 0);
      ctx.lineTo(31, 5.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const bladeLen = macheteId === 'tactical' ? 24 : macheteId === 'serrated' ? 21 : 19;

  ctx.save();
  ctx.translate(handX, handY);
  // Coiled wind-up pullback before sweeping sharply across front arc on strike
  const rot = isSwinging
    ? 1.15 - swingProgress * 2.45
    : windupPull > 0
    ? 0.28 + windupPull * 1.05
    : 0.28;
  ctx.rotate(rot);

  // Wrapped grip handle
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(-3, -2, 6, 4);

  // Heavy steel machete blade
  ctx.fillStyle = spec.bladeColor;
  ctx.beginPath();
  ctx.moveTo(3, -2.2);
  ctx.lineTo(bladeLen - 3, -3.6);
  ctx.lineTo(bladeLen + 2, 0.4);
  ctx.lineTo(bladeLen - 4, 2.8);
  ctx.lineTo(3, 2.0);
  ctx.closePath();
  ctx.fill();

  // Bright glinting metallic edge highlight
  ctx.strokeStyle = spec.edgeColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(4, -2.1);
  ctx.lineTo(bladeLen - 3, -3.4);
  ctx.lineTo(bladeLen + 1.5, 0.3);
  ctx.stroke();

  // Serrated saw-back teeth for Jungle Machete
  if (macheteId === 'serrated') {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let sx = 6; sx < bladeLen - 5; sx += 3.5) {
      ctx.moveTo(sx, 2);
      ctx.lineTo(sx + 1.5, 3.6);
      ctx.lineTo(sx + 3, 2);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws glowing high-velocity bullet & shotgun buckshot tracer streaks.
 */
export function drawBulletTracers(
  ctx: CanvasRenderingContext2D,
  tracers: BulletTracer[]
): void {
  if (tracers.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < tracers.length; i++) {
    const t = tracers[i];
    if (t.life <= 0) continue;
    const alpha = Math.max(0, Math.min(1, t.life / t.maxLife));
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = t.color;
    ctx.lineWidth = t.width;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, t.width * 0.45);
    ctx.beginPath();
    ctx.moveTo(t.x1 + (t.x2 - t.x1) * 0.45, t.y1 + (t.y2 - t.y1) * 0.45);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws the player's car (running, parked while Devon is on foot, freshly delivered with
 * flashing amber hazards, or charred wrecked state) using the photorealistic metallic 2.5D shader.
 */
export function drawPlayerCar(
  ctx: CanvasRenderingContext2D,
  car: CarState,
  bustedProgress: number,
  isOccupied: boolean,
  canEnterHint: boolean,
  camX: number,
  camY: number,
  time: number,
  lightStrength = 0
): void {
  const spec = getVehicleSpec(car.vehicleId);
  const hw = spec.length * 0.5;
  const hh = spec.width * 0.5;
  const bodyColor = car.customBodyColor ?? spec.bodyColor;
  const roofColor = car.customRoofColor ?? spec.roofColor;
  const roofHeight =
    car.vehicleId === 'ai_double_decker_bus'
      ? 28
      : car.vehicleId === 'ai_box_truck'
      ? 22
      : car.vehicleId === 'gwagon' || car.vehicleId === 'svr' || car.vehicleId === 'ai_delivery_van'
      ? 16
      : 13;
  const { ldx, ldy } = computeVehicleLocalRoofLift(car.x, car.y, car.angle, roofHeight, camX, camY);

  if (isOccupied && !car.wrecked && lightStrength > 0.14) {
    drawVehicleHeadlightBeams(
      ctx,
      car.x,
      car.y,
      car.angle,
      spec.length,
      spec.width,
      lightStrength,
      car.speed < 110,
      false
    );
  }

  ctx.save();
  ctx.translate(car.x, car.y);

  // Glowing electric-blue pulsing ring on freshly delivered curbside WHIPZ car
  if (!isOccupied && !car.wrecked && car.hazardTimer > 0) {
    const pulse = 0.55 + 0.45 * Math.sin(time * 7);
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.9 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) + 12 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = `rgba(14, 165, 233, ${0.14 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) + 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp cyan-emerald delivery / in-place vehicle swap burst ring
  if (car.deliveryFlashTimer > 0) {
    const t = Math.min(1, car.deliveryFlashTimer / 0.75);
    const ringR = Math.max(hw, hh) + 8 + (1 - t) * 44;
    ctx.strokeStyle = `rgba(56, 189, 248, ${t * 0.95})`;
    ctx.lineWidth = 4 * t + 1;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle amber pulsing ring when Devon is standing close enough to hop back in
  if (!isOccupied && !car.wrecked && canEnterHint) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 6);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.82 * pulse})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Busted arrest progress ring (when pinned in car)
  if (isOccupied && bustedProgress > 0.02) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) + 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * bustedProgress);
    ctx.stroke();
  }

  ctx.restore();

  drawSculptedVehicle25D(ctx, {
    x: car.x,
    y: car.y,
    angle: car.angle,
    length: spec.length,
    width: spec.width,
    bodyColor,
    roofColor,
    accentColor: spec.accentColor,
    modelId: car.vehicleId,
    steerAngle: car.steerAngle ?? 0,
    ldx,
    ldy,
    lightsOn: isOccupied,
    braking: isOccupied && car.speed < 110,
    hazardsOn: car.hazardTimer > 0,
    hitFlash: car.hitFlashTimer > 0,
    wrecked: car.wrecked,
    underArch: car.underArch,
    busRoute: car.busRoute,
    time,
    leftDoorOpen: car.leftDoorOpen ?? 0,
    rightDoorOpen: car.rightDoorOpen ?? 0,
    rearLeftDoorOpen: car.rearLeftDoorOpen ?? 0,
    rearRightDoorOpen: car.rearRightDoorOpen ?? 0,
    smashDamage: car.smashDamage,
  });
}

/**
 * Draws a glowing electric-blue GPS marker arrow orbiting Devon pointing toward
 * a freshly curbside-delivered WHIPZ vehicle, plus a pulsing floating GPS chevron above the car.
 */
export function drawDeliveryGpsMarker(
  ctx: CanvasRenderingContext2D,
  devonX: number,
  devonY: number,
  car: CarState,
  time: number
): void {
  if (car.wrecked || car.hazardTimer <= 0) return;
  const dx = car.x - devonX;
  const dy = car.y - devonY;
  const dist = Math.hypot(dx, dy);
  const pulse = 0.65 + 0.35 * Math.sin(time * 7);

  ctx.save();

  // Floating blue GPS chevron above the delivered car
  const bob = Math.sin(time * 6) * 4;
  ctx.save();
  ctx.translate(car.x, car.y - 38 + bob);
  ctx.fillStyle = `rgba(56, 189, 248, ${0.26 * pulse})`;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.lineTo(-9, -6);
  ctx.lineTo(0, -2);
  ctx.lineTo(9, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Orbiting glowing blue GPS arrow around Devon when car is more than 55px away
  if (dist > 55) {
    const angle = Math.atan2(dy, dx);
    const orbitR = 34;
    const ax = devonX + Math.cos(angle) * orbitR;
    const ay = devonY + Math.sin(angle) * orbitR;

    ctx.translate(ax, ay);
    ctx.rotate(angle);

    ctx.fillStyle = `rgba(14, 165, 233, ${0.32 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws crisp, directional 2.5D headwear rotated cleanly in the character's local facing frame (+X = forward).
 */
export function drawDirectionalHeadwear(
  ctx: CanvasRenderingContext2D,
  headwear: NpcHeadwear,
  hx: number,
  hy: number,
  r: number,
  hoodColor = '#1f2937'
): void {
  if (headwear === 'none') return;

  ctx.save();
  ctx.translate(hx, hy);

  if (headwear === 'beanie') {
    // Black ribbed knit beanie with folded cuff rim & crown seam lines
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.arc(-0.4, 0, r * 1.04, 0, Math.PI * 2);
    ctx.fill();
    // Folded thick ribbed cuff around front/sides
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(0.3, 0, r * 0.92, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.stroke();
    // Subtle knit crown ribs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 0.8;
    for (let rib = -1; rib <= 1; rib++) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, rib * (r * 0.34));
      ctx.lineTo(r * 0.62, rib * (r * 0.26));
      ctx.stroke();
    }
  } else if (headwear === 'cap_forward') {
    // Dark baseball cap with crisp forward-projecting curved visor (+X)
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.ellipse(r * 0.85, 0, r * 0.68, r * 0.78, 0, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
    // Crown dome
    ctx.fillStyle = '#181c24';
    ctx.beginPath();
    ctx.arc(-0.3, 0, r * 1.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // Cap top button
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(-0.6, 0, 1.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (headwear === 'cap_backward') {
    // Backward baseball cap with rear-projecting peak (-X) and front snapback arch (+X)
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.ellipse(-r * 0.85, 0, r * 0.68, r * 0.78, 0, Math.PI * 0.52, Math.PI * 1.48);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0.2, 0, r * 1.0, 0, Math.PI * 2);
    ctx.fill();
    // Small front snapback cutout band
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(r * 0.52, -r * 0.36, r * 0.34, r * 0.72);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, 0, 1.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (headwear === 'bucket') {
    // Wide 360° street bucket hat with stitched brim & raised crown
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214, 211, 209, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else if (headwear === 'hood') {
    // Pulled-up heavyweight streetwear hoodie hood framing head & trailing back
    ctx.fillStyle = hoodColor;
    ctx.beginPath();
    ctx.ellipse(-1.4, 0, r * 1.32, r * 1.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Forward face opening shadow lip
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(r * 0.25, 0, r * 0.84, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
  } else if (headwear === 'skimask') {
    // B-Block matte-black drill balaclava / ski-mask with crisp forward eye-slit (+X)
    ctx.fillStyle = '#090a0f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    // Narrow forward eye-slit revealing skin/eyes facing forward (+X)
    ctx.fillStyle = '#7c4a28';
    ctx.beginPath();
    ctx.roundRect(r * 0.45, -r * 0.48, r * 0.46, r * 0.96, 1.4);
    ctx.fill();
    // Eyes inside slit
    ctx.fillStyle = '#09090b';
    ctx.fillRect(r * 0.68, -r * 0.32, 1.3, 1.4);
    ctx.fillRect(r * 0.68, r * 0.16, 1.3, 1.4);
  } else if (headwear === 'police_cap') {
    // Authentic UK Met Police peaked flat cap with black-and-white Sillitoe tartan chequered band
    // Glossy black forward visor/peak (+X)
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(r * 0.88, 0, r * 0.62, r * 0.82, 0, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    // Dark navy octagonal flat crown
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-0.3, 0, r * 1.08, 0, Math.PI * 2);
    ctx.fill();
    // Crisp alternating black-and-white Sillitoe chequered band
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([2.3, 2.3]);
    ctx.beginPath();
    ctx.arc(-0.2, 0, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Tiny silver Met cap badge at front center
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(r * 0.76, 0, 1.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (headwear === 'cycle_helmet') {
    // High-vis vented Met cycle helmet
    ctx.fillStyle = '#d9f99d';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-r * 0.55, -r * 0.42, r * 1.1, 1.3);
    ctx.fillRect(-r * 0.55, r * 0.25, r * 1.1, 1.3);
  }

  ctx.restore();
}

/**
 * Draws a character either sprawled flat on the tarmac ('knocked_down') or pushing themselves
 * back onto their feet ('getting_up' 0..1 push-up recovery animation).
 */
function drawKnockdownOrGetUpPose(
  ctx: CanvasRenderingContext2D,
  opts: {
    phase: 'knocked_down' | 'getting_up';
    getUpProgress: number;
    torsoColor: string;
    vestColor?: string;
    skinTone: string;
    headwear: NpcHeadwear;
    hoodColor?: string;
    time: number;
    isOfficer?: boolean;
    isSwat?: boolean;
    isDevon?: boolean;
    showDazeStars?: boolean;
    invulnShimmer?: boolean;
  }
): void {
  const p = opts.phase === 'getting_up' ? Math.max(0, Math.min(1, opts.getUpProgress)) : 0;
  // Interpolate from flat sprawled (p=0) -> push-up hands planted (p=0.45) -> crouched rising (p=1)
  const bodyLen = 24 - p * 9.5; // 24 -> 14.5
  const bodyW = 12 + p * 8.5; // 12 -> 20.5
  const headOffset = 11.5 - p * 9.5; // 11.5 -> 2.0
  const armPush = opts.phase === 'getting_up' ? Math.sin(p * Math.PI) * 5.5 : 0;

  if (opts.invulnShimmer) {
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(opts.time * 28);
  }

  // Ground shadow compresses cleanly as character climbs back onto their feet
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 2.5, 16 - p * 4.5, 8.5 + p * 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Splayed legs / trainers pulling back underneath during push-up
  ctx.fillStyle = opts.isOfficer || opts.isSwat ? '#090b0f' : '#f1f5f9';
  ctx.fillRect(-bodyLen * 0.65 - 3, -5.5 - p * 2.5, 7.5, 4);
  ctx.fillRect(-bodyLen * 0.65 - 3, 1.5 + p * 2.5, 7.5, 4);

  // Arms planted outward on tarmac pushing torso up during 'getting_up'
  ctx.fillStyle = opts.torsoColor;
  ctx.beginPath();
  ctx.roundRect(-2 + armPush * 0.5, -bodyW * 0.5 - 4.5 - armPush * 0.35, 10, 4.2, 2);
  ctx.roundRect(-2 + armPush * 0.5, bodyW * 0.5 + 0.3 + armPush * 0.35, 10, 4.2, 2);
  ctx.fill();

  // Hands bracing on the tarmac during push-up
  if (opts.phase === 'getting_up') {
    ctx.fillStyle = opts.skinTone;
    ctx.beginPath();
    ctx.arc(6 + armPush * 0.5, -bodyW * 0.5 - 2.5 - armPush * 0.35, 2.8, 0, Math.PI * 2);
    ctx.arc(6 + armPush * 0.5, bodyW * 0.5 + 2.5 + armPush * 0.35, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Torso
  ctx.fillStyle = opts.torsoColor;
  ctx.beginPath();
  ctx.roundRect(-bodyLen * 0.55, -bodyW * 0.5, bodyLen, bodyW, 5);
  ctx.fill();

  if (opts.vestColor) {
    ctx.fillStyle = opts.vestColor;
    ctx.fillRect(-bodyLen * 0.25, -bodyW * 0.42, bodyLen * 0.45, bodyW * 0.84);
  }

  // Head + directional headwear still visible on the tarmac / rising up
  ctx.fillStyle = opts.isSwat ? '#090b10' : opts.skinTone;
  ctx.beginPath();
  ctx.arc(headOffset, 0, 5.2, 0, Math.PI * 2);
  ctx.fill();
  if (opts.isDevon && opts.headwear === 'none') {
    ctx.fillStyle = '#0f1115';
    ctx.beginPath();
    ctx.arc(headOffset - 1.1, 0, 4.6, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
  } else if (!opts.isSwat) {
    drawDirectionalHeadwear(ctx, opts.headwear, headOffset, 0, 5.3, opts.hoodColor ?? opts.torsoColor);
  }

  // Orbiting daze stars only while flat on tarmac (clears as soon as they start pushing up)
  if (opts.phase === 'knocked_down' && opts.showDazeStars) {
    ctx.fillStyle = '#facc15';
    for (let s = 0; s < 3; s++) {
      const a = opts.time * 7 + (s * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(headOffset + Math.cos(a) * 8, Math.sin(a) * 8, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Draws Devon on foot in crisp 2.5D top-down view:
 * dark tracksuit/puffer jacket, directional headwear toggle, smooth walk/sprint stride,
 * floor knockdown & push-up recovery pose, punch/kick limb animations, and taser sparks.
 */
export function drawDevonOnFoot(
  ctx: CanvasRenderingContext2D,
  foot: PlayerFootState,
  bustedProgress: number,
  time: number
): void {
  const isStunned = foot.stunTimer > 0;
  const kdPhase = foot.knockdownState ?? 'standing';
  const jitterX = isStunned ? (Math.sin(time * 70) * 2.2) : 0;
  const jitterY = isStunned ? (Math.cos(time * 82) * 2.2) : 0;

  ctx.save();
  ctx.translate(foot.x + jitterX, foot.y + jitterY);

  // Busted arrest ring when cops are closing in on stunned/pinned Devon
  if (bustedProgress > 0.02) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * bustedProgress);
    ctx.stroke();
  }

  ctx.rotate(foot.angle);

  const devonHat: NpcHeadwear =
    foot.headwear === 'beanie' ? 'beanie' : foot.headwear === 'cap' ? 'cap_forward' : 'none';

  // Full floor knockdown & push-up recovery animation for Devon!
  if (kdPhase === 'knocked_down' || kdPhase === 'getting_up') {
    const getUpMax = Math.max(0.1, foot.getUpMax ?? GET_UP_DURATION_SEC);
    const getUpProg =
      kdPhase === 'getting_up' ? 1 - Math.max(0, foot.getUpTimer ?? 0) / getUpMax : 0;
    drawKnockdownOrGetUpPose(ctx, {
      phase: kdPhase,
      getUpProgress: getUpProg,
      torsoColor: foot.hitFlashTimer > 0 ? '#ffffff' : foot.armor > 0 ? '#172554' : '#151a24',
      vestColor: foot.armor > 0 ? '#38bdf8' : undefined,
      skinTone: '#7c4a21',
      headwear: devonHat,
      time,
      isDevon: true,
      showDazeStars: true,
      invulnShimmer: kdPhase === 'getting_up' && foot.invulnTimer > 0,
    });
    ctx.restore();
    return;
  }

  // Subtle translucent i-frame blink right after standing up so players feel the 0.7s protection window
  if (foot.invulnTimer > 0 && foot.hitFlashTimer <= 0) {
    ctx.globalAlpha = 0.72 + 0.28 * Math.sin(time * 28);
  }

  // Soft 2-layer ambient occlusion contact shadow under trainers
  ctx.fillStyle = 'rgba(3, 5, 9, 0.22)';
  ctx.beginPath();
  ctx.ellipse(2.5, 4.5, 14.5, 16.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(3, 5, 9, 0.42)';
  ctx.beginPath();
  ctx.ellipse(1, 2.5, 10.5, 12.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const outfit = getDevonOutfitSpec(foot.outfitId);
  const speed = Math.hypot(foot.vx, foot.vy);
  const strideAmp = Math.min(1, speed / 95);
  const stride =
    speed > 6 && !isStunned
      ? Math.sin(foot.walkCycle) * (foot.sprinting ? 7.6 : 5.4) * strideAmp
      : 0;
  const strideLiftL = speed > 6 && !isStunned ? Math.max(0, Math.cos(foot.walkCycle)) * 1.4 * strideAmp : 0;
  const strideLiftR = speed > 6 && !isStunned ? Math.max(0, -Math.cos(foot.walkCycle)) * 1.4 * strideAmp : 0;
  const armSwing =
    speed > 6 && !isStunned
      ? Math.sin(foot.walkCycle) * (foot.sprinting ? 5.6 : 3.6) * strideAmp
      : 0;
  const sprintLean = foot.sprinting && speed > 55 && !isStunned ? 2.1 : 0;
  const torsoTwist = speed > 6 && !isStunned ? Math.sin(foot.walkCycle) * (foot.sprinting ? 0.085 : 0.048) * strideAmp : 0;
  const breathScale = speed <= 8 && !isStunned ? 1 + Math.sin(time * 2.8 + (foot.idlePhase ?? 0)) * 0.026 : 1;
  const staggerShift = (foot.staggerTimer ?? 0) > 0 ? -Math.min(4.5, (foot.staggerTimer ?? 0) * 14) : 0;

  const attackProg =
    foot.attackTimer > 0 && foot.attackDuration > 0
      ? 1 - foot.attackTimer / foot.attackDuration
      : 0;
  const strikeExtend =
    foot.attackTimer > 0 ? Math.sin(Math.min(1, attackProg * 1.15) * Math.PI) : 0;
  const windupPull =
    foot.attackPhase === 'windup' && (foot.attackWindupMax ?? 0) > 0
      ? 1 - Math.max(0, foot.attackWindupTimer ?? 0) / (foot.attackWindupMax ?? 0.11)
      : 0;

  // Concealed weapon draw/sheathe state (0 = hidden inside jacket/waistband, 1 = fully drawn in hand)
  const hasEquippedTool = foot.equippedMachete !== null || Boolean(foot.hasCrowbarEquipped);
  const drawProg = hasEquippedTool
    ? foot.weaponDrawProgress !== undefined
      ? Math.max(0, Math.min(1, foot.weaponDrawProgress))
      : foot.weaponDrawn
      ? 1
      : 0
    : 0;
  const weaponVisible = hasEquippedTool && (Boolean(foot.weaponDrawn) || drawProg > 0.05);
  const drawingNow = hasEquippedTool && drawProg > 0.04 && drawProg < 0.96;
  const combatStanceTwist = weaponVisible && speed < 40 ? -0.14 : 0;

  // Subtle protagonist gold/cyan ground aura rim so Devon reads unmistakably in busy South London crowds
  ctx.strokeStyle = foot.armor > 0 ? 'rgba(56, 189, 248, 0.34)' : 'rgba(250, 204, 21, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 14.2, 0, Math.PI * 2);
  ctx.stroke();

  // 1. Legs & Detailed Trainers (outsole + upper + heel accent; kick extends right leg with kinetic sweep!)
  const kickExt = foot.attackType === 'kick' ? strikeExtend * 20 : 0;
  // Trouser ankles slightly visible during stride
  ctx.fillStyle = outfit.trouserColor;
  ctx.fillRect(-3.5 + stride * 0.5 + staggerShift * 0.5, -8.2, 6, 4);
  ctx.fillRect(-3.5 - stride * 0.5 + kickExt * 0.4 + staggerShift * 0.5, 4.2, 6, 4);
  // Left trainer (sole + upper)
  ctx.fillStyle = outfit.trainerSole;
  ctx.beginPath();
  ctx.roundRect(-2.5 + stride + staggerShift * 0.5, -9.4 - strideLiftL * 0.35, 10.2, 5.6, 2.2);
  ctx.fill();
  ctx.fillStyle = outfit.trainerColor;
  ctx.beginPath();
  ctx.roundRect(-1.8 + stride + staggerShift * 0.5, -9.0 - strideLiftL * 0.35, 8.6, 4.7, 2);
  ctx.fill();
  // Right trainer (extends on kick)
  ctx.fillStyle = outfit.trainerSole;
  ctx.beginPath();
  ctx.roundRect(-2.5 - stride + kickExt + staggerShift * 0.5, 3.8 + strideLiftR * 0.35, 10.8 + kickExt * 0.25, 5.6, 2.2);
  ctx.fill();
  ctx.fillStyle = outfit.trainerColor;
  ctx.beginPath();
  ctx.roundRect(-1.8 - stride + kickExt + staggerShift * 0.5, 4.2 + strideLiftR * 0.35, 9.2 + kickExt * 0.22, 4.7, 2);
  ctx.fill();

  // Kinetic Kick Sweep Arc
  if (foot.attackType === 'kick' && strikeExtend > 0.25) {
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * strikeExtend})`;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(6, 0, 29, -0.98, 0.98);
    ctx.stroke();
  }

  // 2. Arms & Hands (counter-swinging stride, layered sleeve cuffs, expressive combat stance & windup coil!)
  const leftJab =
    foot.attackType === 'punch' && foot.comboStep % 2 === 0
      ? strikeExtend * 17 - windupPull * 5.2
      : 0;
  const drawReachX = drawingNow ? (1 - drawProg) * -7.5 : 0;
  const drawReachY = drawingNow ? (1 - drawProg) * -5.2 : 0;
  const rightJab =
    foot.attackType === 'punch' && (foot.comboStep % 2 === 1 || foot.equippedMachete || foot.hasCrowbarEquipped)
      ? strikeExtend * 18 - windupPull * 6.8
      : 0;

  ctx.save();
  ctx.translate(sprintLean + staggerShift, 0);
  ctx.rotate(torsoTwist + combatStanceTwist);

  // Layered Sleeves matching equipped JD Tracksuit or Puffer
  ctx.fillStyle = outfit.sleeveColor;
  ctx.beginPath();
  ctx.roundRect(-3 - armSwing + leftJab * 0.55, -13.6, 12.5 + leftJab * 0.45, 5.6, 2.6);
  ctx.roundRect(-3 + armSwing + rightJab * 0.55 + drawReachX * 0.7, 8.0 + drawReachY * 0.55, 12.5 + rightJab * 0.45, 5.6, 2.6);
  ctx.fill();
  // Sleeve cuff taping / seam highlight
  ctx.fillStyle = outfit.accentColor;
  ctx.fillRect(6.5 - armSwing + leftJab * 0.9, -13.2, 2.2, 4.8);
  ctx.fillRect(6.5 + armSwing + rightJab * 0.9 + drawReachX * 0.7, 8.4 + drawReachY * 0.55, 2.2, 4.8);

  // Fists
  ctx.fillStyle = '#6e3f23';
  ctx.beginPath();
  ctx.arc(8.5 - armSwing + leftJab, -10.8, 3.6, 0, Math.PI * 2);
  ctx.arc(8.5 + armSwing + rightJab + drawReachX, 10.8 + drawReachY, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Equipped Machete or Crowbar stays completely CONCEALED inside jacket/waistband until drawn!
  const rightHandX = 8.5 + armSwing + rightJab + drawReachX;
  const rightHandY = 10.8 + drawReachY;
  const isWeaponSlash =
    weaponVisible &&
    foot.attackType === 'punch' &&
    (foot.equippedMachete !== null || Boolean(foot.hasCrowbarEquipped)) &&
    foot.attackTimer > 0;
  if (weaponVisible) {
    ctx.save();
    if (drawingNow) {
      ctx.translate(rightHandX, rightHandY);
      ctx.scale(0.35 + drawProg * 0.65, 0.35 + drawProg * 0.65);
      ctx.rotate((1 - drawProg) * -1.15);
      ctx.translate(-rightHandX, -rightHandY);
    }
    if (foot.equippedMachete) {
      drawMacheteInHand(
        ctx,
        foot.equippedMachete,
        rightHandX,
        rightHandY,
        attackProg,
        isWeaponSlash,
        windupPull
      );
    } else if (foot.hasCrowbarEquipped) {
      drawCrowbarInHand(ctx, rightHandX, rightHandY, attackProg, isWeaponSlash, windupPull);
    }
    ctx.restore();

    if (drawingNow) {
      ctx.save();
      ctx.strokeStyle = `rgba(241, 245, 249, ${(Math.sin(drawProg * Math.PI) * 0.92).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rightHandX - 4, rightHandY - 2);
      ctx.lineTo(rightHandX + 14 * drawProg, rightHandY + 4 * drawProg);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Razor-sharp multi-layered steel slash crescent in attack direction
  const hasSteelMelee =
    weaponVisible &&
    ((foot.equippedMachete !== null && !MACHETES[foot.equippedMachete].isFirearm) ||
      (!foot.equippedMachete && Boolean(foot.hasCrowbarEquipped)));
  if (foot.attackType === 'punch' && strikeExtend > 0.16) {
    if (hasSteelMelee) {
      const isHeavy = foot.equippedMachete === 'tactical' || !foot.equippedMachete;
      const arcR = foot.equippedMachete === 'tactical' ? 42 : foot.equippedMachete === 'serrated' ? 36 : 33;
      const halfArc = foot.equippedMachete === 'tactical' ? 1.36 : 1.08;
      const sweepLead = halfArc - attackProg * (halfArc * 2.15);
      const sweepTail = Math.min(halfArc, sweepLead + halfArc * 1.18);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(203, 213, 225, ${(0.86 * strikeExtend).toFixed(2)})`;
      ctx.lineWidth = isHeavy ? 6.0 : 4.6;
      ctx.beginPath();
      ctx.arc(8, 0, arcR, sweepLead, sweepTail);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.96 * strikeExtend).toFixed(2)})`;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(8, 0, arcR + 2.0, sweepLead, Math.min(sweepTail, sweepLead + halfArc * 0.76));
      ctx.stroke();

      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.42 * strikeExtend).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(8, 0, arcR - 3.6, sweepLead + 0.08, sweepTail);
      ctx.stroke();
      ctx.restore();
    } else if (!foot.equippedMachete && strikeExtend > 0.28) {
      const py = foot.comboStep % 2 === 0 ? -9 : 9;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * strikeExtend})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(15, py * 0.4, 15, -0.75, 0.75);
      ctx.stroke();
    }
  }

  // 3. Protagonist Torso (equipped JD Tracksuit or Quilted Puffer Jacket with layered seams & Kevlar option)
  ctx.save();
  ctx.scale(breathScale, breathScale);
  const torsoBase = foot.hitFlashTimer > 0 ? '#ffffff' : outfit.bodyColor;
  ctx.fillStyle = torsoBase;
  ctx.beginPath();
  ctx.roundRect(-8.5, -11.5, 17, 23, 6.4);
  ctx.fill();

  if (foot.hitFlashTimer <= 0) {
    if (outfit.isPuffer) {
      // Optional two-tone upper yoke
      if (outfit.twoToneTop) {
        ctx.fillStyle = outfit.twoToneTop;
        ctx.beginPath();
        ctx.roundRect(-8.5, -11.5, 8.5, 23, [6.4, 0, 0, 6.4]);
        ctx.fill();
      }
      // Puffer quilted horizontal baffles & glossy highlight strip
      ctx.strokeStyle = outfit.glossy ? 'rgba(255, 255, 255, 0.28)' : 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(-3.2, -10);
      ctx.lineTo(-3.2, 10);
      ctx.moveTo(2.8, -10);
      ctx.lineTo(2.8, 10);
      ctx.stroke();
      if (outfit.glossy) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.ellipse(2.5, -4.5, 4.5, 2.2, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Tech-Fleece / Tracksuit chevron seam & side stripes
      ctx.strokeStyle = outfit.accentColor;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-6, -9.8);
      ctx.lineTo(6, -9.8);
      ctx.moveTo(-6, 9.8);
      ctx.lineTo(6, 9.8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(1.5, -10.2);
      ctx.lineTo(5.8, 0);
      ctx.lineTo(1.5, 10.2);
      ctx.stroke();
    }
  }

  // Crisp outer jacket border (glowing blue Kevlar piping if armored)
  ctx.strokeStyle = foot.armor > 0 ? 'rgba(56, 189, 248, 0.9)' : 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = foot.armor > 0 ? 1.8 : 1.0;
  ctx.stroke();
  ctx.restore();

  // Layered Hood Collar at back of neck
  ctx.fillStyle = outfit.hoodColor;
  ctx.beginPath();
  ctx.ellipse(-5.2, 0, 4.6, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 4. Head (Crisp South London Skin-Fade with sharp temple hairline, or Beanie / Cap!)
  ctx.fillStyle = '#5c3520';
  ctx.beginPath();
  ctx.arc(1.8, 0, 6.4, 0, Math.PI * 2);
  ctx.fill();
  if (devonHat === 'none') {
    // Crisp dark top cut
    ctx.fillStyle = '#0c0e13';
    ctx.beginPath();
    ctx.arc(0.4, 0, 5.7, Math.PI * 0.4, Math.PI * 1.6);
    ctx.fill();
    // Subtle tapered fade line around back/sides
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0.7, 0, 5.8, Math.PI * 0.46, Math.PI * 1.54);
    ctx.stroke();
  } else {
    drawDirectionalHeadwear(ctx, devonHat, 1.8, 0, 6.4, outfit.bodyColor);
  }
  ctx.restore();

  // Subtle shadow tint when hiding under Viaduct Railway Arch
  if (foot.underArch) {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4.5. Visible Defensive Guard Stance & Perfect Parry Steel Spark Flash
  if (foot.blocking && !isStunned) {
    ctx.save();
    // Crisp angled defensive guard arc directly in front of Devon
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4, 0, 17, -0.82, 0.82);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(27, 94, 58, 0.72)';
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.arc(3, 0, 15.5, -0.74, 0.74);
    ctx.stroke();
    ctx.restore();
  }

  if ((foot.perfectParryFlashTimer ?? 0) > 0) {
    const pAlpha = Math.min(1, (foot.perfectParryFlashTimer ?? 0) / 0.25);
    ctx.save();
    ctx.translate(16, 0);
    ctx.strokeStyle = `rgba(254, 240, 138, ${pAlpha.toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + (1 - pAlpha) * 14, 0, Math.PI * 2);
    ctx.stroke();
    // Bright 4-point steel spark cross
    ctx.fillStyle = `rgba(255, 255, 255, ${pAlpha.toFixed(2)})`;
    for (let s = 0; s < 4; s++) {
      ctx.save();
      ctx.rotate((s * Math.PI) / 2 + 0.35);
      ctx.beginPath();
      ctx.moveTo(0, -2.2);
      ctx.lineTo(14 * pAlpha + 5, 0);
      ctx.lineTo(0, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 5. Electric Blue Taser Stun Sparks & Crackling Arcs!
  if (isStunned) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    for (let bolt = 0; bolt < 3; bolt++) {
      const a0 = time * 14 + bolt * 2.1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * 18, Math.sin(a0) * 18);
      ctx.lineTo(Math.cos(a0 + 0.5) * 9, Math.sin(a0 + 0.5) * 9);
      ctx.lineTo(Math.cos(a0 + 1.1) * 19, Math.sin(a0 + 1.1) * 19);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 16 + Math.sin(time * 35) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws Rival Street Crew enemies and Uniformed Met Police Foot Officers
 * (including the 0.8s glowing taser laser sightline telegraph!).
 */
export function drawFootEnemies(
  ctx: CanvasRenderingContext2D,
  enemies: FootEnemy[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number,
  lockedEnemyId: number | null = null
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.x < left || e.x > right || e.y < top || e.y > bottom) continue;

    // 1. Met Police Taser 0.8s Laser Sightline OR 5-Star Black SWAT Tactical Machine-Gun Laser Beam!
    if (e.kind === 'swat' && (e.laserAimTimer ?? 0) > 0 && e.knockdownTimer <= 0 && e.koTimer <= 0) {
      const lx = e.laserTargetX ?? e.x + Math.cos(e.angle) * 260;
      const ly = e.laserTargetY ?? e.y + Math.sin(e.angle) * 260;
      const firing = (e.burstRemaining ?? 0) > 0;
      const pulse = 0.72 + 0.28 * Math.sin(time * 36);
      const muzzleX = e.x + Math.cos(e.angle) * 18;
      const muzzleY = e.y + Math.sin(e.angle) * 18;

      ctx.save();
      // Soft crimson laser bloom beam
      ctx.strokeStyle = firing
        ? `rgba(255, 60, 60, ${0.95 * pulse})`
        : `rgba(239, 68, 68, ${0.42 * pulse})`;
      ctx.lineWidth = firing ? 5.2 : 4.2;
      ctx.beginPath();
      ctx.moveTo(muzzleX, muzzleY);
      ctx.lineTo(lx, ly);
      ctx.stroke();

      // Razor-thin hot red tactical laser core
      ctx.strokeStyle = firing ? '#fecaca' : '#ef4444';
      ctx.lineWidth = firing ? 1.8 : 1.5;
      ctx.beginPath();
      ctx.moveTo(muzzleX, muzzleY);
      ctx.lineTo(lx, ly);
      ctx.stroke();

      // Glowing red laser dot on target
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(lx, ly, firing ? 5.2 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lx, ly, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (e.kind === 'officer' && e.taserAimTimer > 0 && e.knockdownTimer <= 0 && e.koTimer <= 0) {
      const progress = Math.min(1, e.taserAimTimer / 0.8);
      const pulse = 0.65 + 0.35 * Math.sin(time * 28);
      ctx.save();
      ctx.strokeStyle =
        progress > 0.7
          ? `rgba(250, 204, 21, ${0.95 * pulse})`
          : `rgba(239, 68, 68, ${0.75 * pulse})`;
      ctx.lineWidth = 1.8 + progress * 1.4;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(e.angle) * 12, e.y + Math.sin(e.angle) * 12);
      ctx.lineTo(e.taserTargetX, e.taserTargetY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target reticle pulse at end of laser
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(e.taserTargetX, e.taserTargetY, 10 - progress * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);

    // KO fade-out / sprawled pose
    if (e.koTimer > 0) {
      ctx.globalAlpha = Math.max(0.15, Math.min(1, e.koTimer / 1.4));
    }

    ctx.rotate(e.angle);

    // Knocked down, pushing up off tarmac, or KO'd: elongated sprawled / push-up recovery silhouette
    const enemyHat: NpcHeadwear =
      e.headwear ??
      pickNpcHeadwear(
        e.kind === 'officer'
          ? 'officer'
          : e.kind === 'swat'
          ? 'swat'
          : e.kind === 'rival'
          ? 'rival'
          : e.kind === 'shopkeeper'
          ? 'shopkeeper'
          : 'fleeing_driver',
        e.id
      );
    const enemyKdPhase =
      e.koTimer > 0
        ? 'knocked_down'
        : e.knockdownState === 'getting_up' || (e.getUpTimer ?? 0) > 0
        ? 'getting_up'
        : e.knockdownState === 'knocked_down' || e.knockdownTimer > 0
        ? 'knocked_down'
        : 'standing';

    if (enemyKdPhase === 'knocked_down' || enemyKdPhase === 'getting_up') {
      const gMax = Math.max(0.1, e.getUpMax ?? GET_UP_DURATION_SEC);
      const gProg =
        enemyKdPhase === 'getting_up' ? 1 - Math.max(0, e.getUpTimer ?? 0) / gMax : 0;
      drawKnockdownOrGetUpPose(ctx, {
        phase: enemyKdPhase,
        getUpProgress: gProg,
        torsoColor:
          e.kind === 'swat' ? '#090b10' : e.kind === 'officer' ? '#1e3a8a' : e.outfitColor,
        vestColor:
          e.kind === 'officer' ? '#facc15' : e.kind === 'swat' ? '#1f2937' : undefined,
        skinTone: '#6b3e1f',
        headwear: enemyHat,
        hoodColor: e.outfitColor,
        time,
        isOfficer: e.kind === 'officer',
        isSwat: e.kind === 'swat',
        showDazeStars: e.koTimer <= 0 && enemyKdPhase === 'knocked_down',
      });
      ctx.restore();
      continue;
    }

    // Imposing taller/broader silhouette for Drez (Mission 10 Kingpin Boss)
    if (e.isStoryBoss) {
      ctx.scale(1.22, 1.22);
    }

    // Soft 2-layer AO contact shadow
    ctx.fillStyle = 'rgba(3, 5, 9, 0.22)';
    ctx.beginPath();
    ctx.ellipse(2.5, 4.5, 13.5, 15.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(3, 5, 9, 0.4)';
    ctx.beginPath();
    ctx.ellipse(1, 2.5, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const speed = Math.hypot(e.vx, e.vy);
    const eStrideAmp = Math.min(1, speed / 95);
    const stride = speed > 6 ? Math.sin(e.walkCycle) * 5.2 * eStrideAmp : 0;
    const armSwing = speed > 6 ? Math.sin(e.walkCycle) * 3.6 * eStrideAmp : 0;
    const eLean = speed > 135 ? 1.8 : 0;
    const eBreath = speed <= 8 ? 1 + Math.sin(time * 2.6 + (e.idlePhase ?? e.id * 0.7)) * 0.025 : 1;
    const eStagger = (e.staggerTimer ?? 0) > 0 || (e.clashVulnerableTimer ?? 0) > 0 ? -3.2 : 0;
    const strikeExt = e.attackTimer > 0 ? Math.sin((e.attackTimer / 0.24) * Math.PI) * 12 : 0;

    // Concealed weapon draw progress on armed rivals (blades hidden inside jacket until combat!)
    const enemyDrawProg =
      e.isStoryBoss
        ? 1
        : e.weaponDrawProgress !== undefined
        ? Math.max(0, Math.min(1, e.weaponDrawProgress))
        : e.weaponDrawn !== undefined
        ? e.weaponDrawn
          ? 1
          : 0
        : e.aggro || e.attackWindup > 0 || e.attackTimer > 0 || (e.guardTimer ?? 0) > 0
        ? 1
        : 0;
    const enemyBladeVisible = e.weapon !== 'fists' && (Boolean(e.weaponDrawn) || enemyDrawProg > 0.05);
    const enemyDrawingNow = e.weapon !== 'fists' && enemyDrawProg > 0.04 && enemyDrawProg < 0.96;

    // Trainers / Police & SWAT Tactical Boots with sole rim
    const bootSole = e.kind === 'officer' || e.kind === 'swat' || e.isStoryBoss ? '#18181b' : '#cbd5e1';
    const bootTop = e.kind === 'officer' || e.kind === 'swat' || e.isStoryBoss ? '#090b0f' : '#f1f5f9';
    ctx.fillStyle = bootSole;
    ctx.beginPath();
    ctx.roundRect(-2.5 + stride + eStagger * 0.4, -8.8, 9, 4.9, 1.8);
    ctx.roundRect(-2.5 - stride + (e.attackType === 'kick' ? strikeExt : 0) + eStagger * 0.4, 3.8, 9, 4.9, 1.8);
    ctx.fill();
    ctx.fillStyle = bootTop;
    ctx.fillRect(-1.8 + stride + eStagger * 0.4, -8.4, 7.6, 4.1);
    ctx.fillRect(-1.8 - stride + (e.attackType === 'kick' ? strikeExt : 0) + eStagger * 0.4, 4.2, 7.6, 4.1);

    // Arms + Weapon (counter-swinging stride, layered cuffs & waistband reach while drawing blade)
    const eDrawShiftX = enemyDrawingNow ? (1 - enemyDrawProg) * -6.5 : 0;
    const eDrawShiftY = enemyDrawingNow ? (1 - enemyDrawProg) * -4.2 : 0;
    ctx.fillStyle =
      e.isStoryBoss
        ? '#090b10'
        : e.kind === 'swat'
        ? '#0b0e14'
        : e.kind === 'officer'
        ? '#1e293b'
        : e.outfitColor;
    ctx.beginPath();
    ctx.roundRect(-2 - armSwing + eLean + eStagger, -12.4, 11.4, 5.2, 2.2);
    ctx.roundRect(
      -2 + armSwing + eLean + (e.attackType === 'punch' ? strikeExt * 0.7 : 0) + eDrawShiftX * 0.7 + eStagger,
      7.2 + eDrawShiftY * 0.5,
      11.4 + (e.taserAimTimer > 0 || e.kind === 'swat' || e.isGunman ? 5 : 0),
      5.2,
      2.2
    );
    ctx.fill();
    // Sleeve accent cuffs
    if (e.kind === 'rival' || e.isStoryBoss) {
      ctx.fillStyle = e.isStoryBoss ? '#dc2626' : e.accentColor;
      ctx.fillRect(6.8 - armSwing + eLean + eStagger, -12, 2, 4.4);
      ctx.fillRect(6.8 + armSwing + eLean + eDrawShiftX * 0.7 + eStagger, 7.6 + eDrawShiftY * 0.5, 2, 4.4);
    }

    if (e.kind === 'swat') {
      // === 5-STAR BLACK SWAT COMPACT MACHINE GUN / CARBINE WITH LASER MODULE ===
      const recoil = e.attackTimer > 0 ? -3.5 : 0;
      ctx.save();
      ctx.translate(10 + recoil, 2.5);
      // Matte-black receiver & stock
      ctx.fillStyle = '#090b0f';
      ctx.fillRect(-6, -2.2, 22, 4.6);
      // Extended curved magazine & barrel shroud
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, -1.5, 12, 3);
      // Red tactical laser module mounted on rail
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(10, -2.6, 3.5, 1.4);
      // Bright yellow-white automatic muzzle flash while firing
      if (e.attackTimer > 0) {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.95)';
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(31, -6.5);
        ctx.lineTo(27, 0);
        ctx.lineTo(31, 6.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (e.kind === 'officer') {
      if (e.taserAimTimer > 0) {
        // Yellow Met Police X2 Taser held out forward
        ctx.fillStyle = '#facc15';
        ctx.fillRect(10, 6.5, 8, 4.5);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(18, 8.7, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.attackTimer > 0) {
        // Black extendable Met baton swing
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(8, 9);
        ctx.lineTo(22, -2);
        ctx.stroke();
      }
    } else if (e.isGunman) {
      // === ARMED LATE-GAME RIVAL GUNMAN: HANDGUN / SHOTGUN + MUZZLE FLASH ===
      const recoil = e.attackTimer > 0 ? -2.8 : 0;
      ctx.save();
      ctx.translate(11 + recoil, 8.5);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-3, -2, e.weapon === 'shotgun' ? 18 : 13, 3.8);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(1, -1.4, e.weapon === 'shotgun' ? 12 : 8, 1.3);
      if (e.attackTimer > 0 || (e.muzzleFlashTimer ?? 0) > 0) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.beginPath();
        ctx.moveTo(e.weapon === 'shotgun' ? 15 : 10, 0);
        ctx.lineTo(e.weapon === 'shotgun' ? 28 : 22, -6);
        ctx.lineTo(e.weapon === 'shotgun' ? 23 : 18, 0);
        ctx.lineTo(e.weapon === 'shotgun' ? 28 : 22, 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Rival crew enforcer concealed knife/machete + readable 0.35s guard stance & clash opening!
      const windupMax = Math.max(0.1, e.attackWindupMax ?? (e.weapon !== 'fists' ? 0.46 : 0.36));
      const enemyWindupPull = e.attackWindup > 0 ? Math.min(1, 1 - e.attackWindup / windupMax) : 0;
      const inGuard = (e.guardTimer ?? 0) > 0 && (e.clashVulnerableTimer ?? 0) <= 0;
      const isClashOpen = (e.clashVulnerableTimer ?? 0) > 0;
      if (enemyBladeVisible && e.weapon !== 'fists') {
        const swingProg = e.attackTimer > 0 ? 1 - e.attackTimer / 0.22 : 0;
        const guardShift = inGuard ? -3.5 : isClashOpen ? -6.5 : 0;
        const handX = 8 + armSwing + (e.attackType === 'punch' ? strikeExt * 0.5 : -enemyWindupPull * 5.5) + guardShift + eDrawShiftX + eStagger;
        const handY = 9.5 - (inGuard ? 6.2 : 0) + (isClashOpen ? 4.5 : 0) + eDrawShiftY;
        ctx.save();
        if (enemyDrawingNow) {
          ctx.translate(handX, handY);
          ctx.scale(0.35 + enemyDrawProg * 0.65, 0.35 + enemyDrawProg * 0.65);
          ctx.rotate((1 - enemyDrawProg) * -1.1);
          ctx.translate(-handX, -handY);
        }
        drawMacheteInHand(
          ctx,
          e.weapon,
          handX,
          handY,
          swingProg,
          e.attackTimer > 0,
          enemyWindupPull
        );
        ctx.restore();

        if (enemyDrawingNow) {
          ctx.strokeStyle = `rgba(241, 245, 249, ${(Math.sin(enemyDrawProg * Math.PI) * 0.85).toFixed(2)})`;
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(handX - 3, handY - 2);
          ctx.lineTo(handX + 12 * enemyDrawProg, handY + 3 * enemyDrawProg);
          ctx.stroke();
        }
        if (e.attackTimer > 0) {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.86)';
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(8, 0, 27, -0.88, 0.88);
          ctx.stroke();
        }
      }
      // Crisp directional telegraph flash (weapon drawn back + forward warning chevron) so Devon can dodge & counter!
      if (e.attackWindup > 0) {
        const flashAlpha = 0.45 + 0.5 * enemyWindupPull;
        ctx.strokeStyle =
          e.weapon !== 'fists'
            ? `rgba(248, 113, 113, ${flashAlpha.toFixed(2)})`
            : `rgba(251, 191, 36, ${flashAlpha.toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(6, 0, 22 + enemyWindupPull * 5, -0.68, 0.68);
        ctx.stroke();
        if (enemyBladeVisible) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.55 + 0.45 * enemyWindupPull).toFixed(2)})`;
          ctx.lineWidth = 1.6;
          const gx = 4 - enemyWindupPull * 4;
          const gy = 17;
          ctx.beginPath();
          ctx.moveTo(gx - 4, gy);
          ctx.lineTo(gx + 4, gy);
          ctx.moveTo(gx, gy - 4);
          ctx.lineTo(gx, gy + 4);
          ctx.stroke();
        }
      } else if (inGuard && (enemyBladeVisible || e.weapon === 'fists')) {
        // Readable 0.35s cross-blade steel guard stance cue (player sees guard & can trigger/bait Blade Clash)
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.88)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(6, 0, 17, -0.72, 0.72);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(4, 0, 13.5, -0.58, 0.58);
        ctx.stroke();
      } else if (isClashOpen) {
        // Clear 0.35s broken-guard stagger ring signalling an unblockable follow-up slash window!
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (e.isStoryBoss) {
      // Glinting Gold Rambo Machete held ready in Drez's right hand!
      ctx.save();
      ctx.translate(9 + eLean, 10);
      ctx.rotate(e.attackTimer > 0 ? -0.9 : 0.2);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-3, -2, 6, 4);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(3, -4, 2, 8);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(5, -2.5);
      ctx.lineTo(22, -3.5);
      ctx.lineTo(26, 0);
      ctx.lineTo(21, 2.5);
      ctx.lineTo(5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(6, -1.5, 16, 1.2);
      ctx.restore();
    }

    // Torso (with subtle idle breathing scale, sprint lean & layered clothing seams)
    ctx.save();
    ctx.translate(eLean + eStagger, 0);
    ctx.scale(eBreath, eBreath);
    ctx.fillStyle =
      e.hitFlashTimer > 0
        ? '#ffffff'
        : e.isStoryBoss
        ? '#090b10'
        : e.kind === 'swat'
        ? '#0a0d12'
        : e.kind === 'officer'
        ? '#1e3a8a'
        : e.outfitColor;
    ctx.beginPath();
    ctx.roundRect(-7.8, -10.8, 15.6, 21.6, 5.8);
    ctx.fill();
    if (e.isStoryBoss && e.hitFlashTimer <= 0) {
      // Glossy designer puffer baffles + crimson piping
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-2.5, -9);
      ctx.lineTo(-2.5, 9);
      ctx.moveTo(2.5, -9);
      ctx.lineTo(2.5, 9);
      ctx.stroke();
    } else if (e.kind === 'rival' && e.hitFlashTimer <= 0) {
      // Layered jacket zipper seam & shoulder piping
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -9.5);
      ctx.lineTo(0, 9.5);
      ctx.stroke();
    }
    ctx.restore();

    if (e.kind === 'swat') {
      // Heavy Matte-Black Tactical Plate Carrier Vest with shoulder pads & silver SWAT patch
      ctx.fillStyle = e.hitFlashTimer > 0 ? '#ffffff' : '#181e29';
      ctx.fillRect(-5.5, -9, 11, 18);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-5.5, -9, 11, 18);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-4.2, -4.5, 2.2, 9);
    } else if (e.kind === 'officer') {
      // Authentic Hi-Vis Yellow Met Police Vest with blue battenburg bars
      ctx.fillStyle = e.hitFlashTimer > 0 ? '#ffffff' : '#facc15';
      ctx.fillRect(-5, -8.5, 10, 17);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-2, -8.5, 4, 4);
      ctx.fillRect(-2, 4.5, 4, 4);
    } else if (e.kind === 'shopkeeper') {
      // Pawn & Gold shopkeeper waistcoat with gold lapel stripe
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-4, -8.5, 9, 17);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-5, -7, 6, 14);
    } else if (e.kind === 'fleeing_driver') {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-4, -7.5, 8, 15);
    } else if (!e.isStoryBoss) {
      // Streetwear tracksuit stripe + back hood collar
      ctx.fillStyle = e.accentColor;
      ctx.fillRect(-4, -9.8, 8, 2.2);
      ctx.fillRect(-4, 7.6, 8, 2.2);
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.ellipse(-4.8 + eLean, 0, 3.6, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head / Helmet / Cap
    if (e.isStoryBoss) {
      // Drez dark ski-mask & sharp intimidating glare
      ctx.fillStyle = '#0c0d11';
      ctx.beginPath();
      ctx.arc(1.5 + eLean, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c4c2f';
      ctx.fillRect(3.4 + eLean, -3.2, 3.4, 6.4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(5.2 + eLean, -2.1, 1.3, 1.4);
      ctx.fillRect(5.2 + eLean, 0.7, 1.3, 1.4);
    } else if (e.kind === 'swat') {
      // Matte-black SWAT ballistic helmet with smoked tactical visor & comms headset
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.arc(1.2, 0, 6.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Dark tactical visor across front of helmet
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(4.2, 0, 3.6, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (e.kind === 'officer') {
      // Traditional UK Met Police peaked flat cap with crisp Sillitoe black-and-white chequered band
      ctx.fillStyle = '#c68642';
      ctx.beginPath();
      ctx.arc(1.5, 0, 5.6, 0, Math.PI * 2);
      ctx.fill();
      drawDirectionalHeadwear(ctx, 'police_cap', 1.4, 0, 6.0);
    } else {
      ctx.fillStyle = '#6b3e1f';
      ctx.beginPath();
      ctx.arc(1.5 + eLean, 0, 5.8, 0, Math.PI * 2);
      ctx.fill();
      if (enemyHat !== 'none') {
        drawDirectionalHeadwear(ctx, enemyHat, 1.5 + eLean, 0, 5.8, e.outfitColor);
      } else {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(0.1 + eLean, 0, 5.1, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
      }
    }

    ctx.restore();

    // Compact overhead target pointer (10px downward chevron floating ~26px above head) + thin HP bar.
    // Zero glowing rings over enemy bodies so character sprites & weapon swings stay 100% readable!
    if (e.koTimer <= 0 && e.hp > 0) {
      const isLocked = lockedEnemyId !== null && e.id === lockedEnemyId;
      const showChevron = isLocked || Boolean(e.isStoryBoss) || Boolean(e.storyTag);
      const showHpBar = showChevron || e.hp < e.maxHp;

      if (showHpBar) {
        const bw = e.isStoryBoss ? 40 : isLocked ? 28 : 24;
        const bh = e.isStoryBoss ? 4 : 3.2;
        const barY = e.isStoryBoss ? e.y - 25 : e.y - 21;
        const pct = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
        ctx.fillStyle = 'rgba(9, 11, 15, 0.86)';
        ctx.fillRect(e.x - bw * 0.5, barY, bw, bh);
        ctx.fillStyle = e.isStoryBoss
          ? '#dc2626'
          : isLocked
          ? '#ef4444'
          : e.storyTag
          ? '#facc15'
          : e.kind === 'swat'
          ? '#ef4444'
          : e.kind === 'officer'
          ? '#3b82f6'
          : '#f97316';
        ctx.fillRect(e.x - bw * 0.5, barY, bw * pct, bh);
      }

      if (showChevron) {
        const bob = Math.sin(time * 7.2) * 2;
        const tipY = e.y - (e.isStoryBoss ? 29 : 26) + bob;
        const halfW = 5; // 10px crisp downward chevron
        const chevH = 7;
        ctx.save();
        ctx.fillStyle = isLocked ? '#ef4444' : '#facc15';
        ctx.strokeStyle = '#090b0f';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(e.x, tipY);
        ctx.lineTo(e.x - halfW, tipY - chevH);
        ctx.lineTo(e.x + halfW, tipY - chevH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Overhead speech bubble when enemies spot Devon or chill together in estate groups!
    if (
      e.chatText &&
      (e.chatTimer ?? 0) > 0 &&
      e.koTimer <= 0 &&
      Math.hypot(e.x - camX, e.y - camY) < 520
    ) {
      const text = e.chatText;
      ctx.save();
      ctx.font = '800 9.5px system-ui, -apple-system, sans-serif';
      const tw = Math.min(230, Math.max(66, ctx.measureText(text).width + 16));
      const bh = 19;
      const bx = e.x - tw * 0.5;
      const by = e.y - (e.hp < e.maxHp ? 46 : 38);
      const borderCol =
        e.kind === 'officer' || e.kind === 'swat'
          ? 'rgba(56, 189, 248, 0.92)'
          : e.aggro
          ? 'rgba(239, 68, 68, 0.95)'
          : 'rgba(251, 191, 36, 0.85)';

      ctx.fillStyle = 'rgba(10, 13, 20, 0.92)';
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, bh, 5);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Little downward pointer tail
      ctx.fillStyle = 'rgba(10, 13, 20, 0.92)';
      ctx.beginPath();
      ctx.moveTo(e.x - 4, by + bh);
      ctx.lineTo(e.x + 4, by + bh);
      ctx.lineTo(e.x, by + bh + 4.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = e.aggro ? '#fef2f2' : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, e.x, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }
}

/**
 * Draws wandering Crow Heath pavement pedestrians:
 * - Calm walking stride with varied jackets, hats, and carrier bags
 * - Panicked hands-up sprint when running for their lives from shooting/danger
 * - Outstretched glowing smartphone + blinking red "REC" indicator when filming police or knife fights!
 */
export function drawPedestrians(
  ctx: CanvasRenderingContext2D,
  pedestrians: Pedestrian[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  let bubblesDrawn = 0;
  const drawnBubbleRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  for (let i = 0; i < pedestrians.length; i++) {
    const p = pedestrians[i];
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.koTimer > 0) {
      ctx.globalAlpha = Math.max(0.2, Math.min(1, p.koTimer / 1.5));
    }
    ctx.rotate(p.angle);

    const pedHat: NpcHeadwear = p.headwear ?? (p.hasHat ? pickNpcHeadwear('civilian', p.id) : 'none');
    const pedKdPhase =
      p.koTimer > 0
        ? 'knocked_down'
        : p.knockdownState === 'getting_up' || (p.getUpTimer ?? 0) > 0
        ? 'getting_up'
        : p.knockdownState === 'knocked_down' || (p.knockdownTimer ?? 0) > 0
        ? 'knocked_down'
        : 'standing';

    if (pedKdPhase === 'knocked_down' || pedKdPhase === 'getting_up') {
      const gMax = Math.max(0.1, p.getUpMax ?? GET_UP_DURATION_SEC);
      const gProg = pedKdPhase === 'getting_up' ? 1 - Math.max(0, p.getUpTimer ?? 0) / gMax : 0;
      drawKnockdownOrGetUpPose(ctx, {
        phase: pedKdPhase,
        getUpProgress: gProg,
        torsoColor: p.jacketColor,
        skinTone: p.skinTone,
        headwear: pedHat,
        hoodColor: p.jacketColor,
        time,
        showDazeStars: p.koTimer <= 0 && pedKdPhase === 'knocked_down',
      });
      ctx.restore();
      continue;
    }

    // Contact shadow
    ctx.fillStyle = 'rgba(3, 5, 9, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2.5, 9.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const speed = Math.hypot(p.vx, p.vy);
    const pedStrideAmp = Math.min(1, speed / 85);
    const stride = speed > 5 ? Math.sin(p.walkCycle) * (p.behavior === 'fleeing' ? 6.5 : 4.2) * pedStrideAmp : 0;
    const pedArmSwing = speed > 5 ? Math.sin(p.walkCycle) * (p.behavior === 'fleeing' ? 4.8 : 2.8) * pedStrideAmp : 0;
    const pedBreath = speed <= 6 ? 1 + Math.sin(time * 2.5 + p.id * 0.9) * 0.025 : 1;

    // Detailed trainers with sole rim
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(-2 + stride, -7.4, 7.6, 4.2, 1.6);
    ctx.roundRect(-2 - stride, 3.2, 7.6, 4.2, 1.6);
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(-1.3 + stride, -7, 6.2, 3.4);
    ctx.fillRect(-1.3 - stride, 3.6, 6.2, 3.4);

    // Arms (hands pumped when fleeing; filming with smartphone; animated hand gestures when chatting; natural counter-swing when walking!)
    const pedLean = p.behavior === 'fleeing' ? 1.6 : 0;
    ctx.fillStyle = p.jacketColor;
    if (p.behavior === 'calling_999') {
      // Holding smartphone up to ear while dialling 999
      ctx.beginPath();
      ctx.roundRect(1, -9.5, 9.5, 3.8, 1.8);
      ctx.roundRect(-1, 5.8, 8.5, 3.8, 1.8);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, -7.8, 3.4, 5.5);
      const pulse999 = Math.floor(time * 8 + p.id) % 2 === 0;
      ctx.fillStyle = pulse999 ? 'rgba(239, 68, 68, 0.42)' : 'rgba(56, 189, 248, 0.42)';
      ctx.beginPath();
      ctx.arc(8, -5, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.behavior === 'recording') {
      ctx.beginPath();
      ctx.roundRect(1, -9.5, 11, 3.8, 1.8);
      ctx.roundRect(1, 5.7, 11, 3.8, 1.8);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(11.5, -3.5, 3.4, 7);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(10.8, -2.7, 1.4, 5.4);

      ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
      ctx.beginPath();
      ctx.arc(12, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.behavior === 'fleeing') {
      ctx.beginPath();
      ctx.roundRect(-2 + pedLean + pedArmSwing, -11, 10.5, 4.2, 2);
      ctx.roundRect(-2 + pedLean - pedArmSwing, 6.8, 10.5, 4.2, 2);
      ctx.fill();
    } else if (p.behavior === 'chatting') {
      const gesture = Math.sin(time * (p.encounterKind === 'argument' ? 11 : 5.5) + p.id) * 3.2;
      const hailExtend = p.encounterKind === 'cab_hail' ? 5.5 : 0;
      ctx.beginPath();
      ctx.roundRect(-1 + gesture * 0.6, -10.5, 10 + hailExtend, 3.8, 1.8);
      ctx.roundRect(-1 - gesture * 0.6, 6.5, 9.5, 3.8, 1.8);
      ctx.fill();
      if (p.encounterKind === 'busker') {
        // Acoustic busker guitar silhouette
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(7, 2, 4.5, 3.2, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.roundRect(-2 - pedArmSwing, -10.2, 8.8, 4.1, 2);
      ctx.roundRect(-2 + pedArmSwing, 6.1, 8.8, 4.1, 2);
      ctx.fill();
      if (p.hasBag) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(1 + pedArmSwing * 0.4, 8.5, 5.5, 4.5);
      }
    }

    // Torso / Jacket with layered seam, collar detail & subtle idle breathing sway
    ctx.save();
    ctx.translate(pedLean, 0);
    ctx.scale(pedBreath, pedBreath);
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : p.jacketColor;
    ctx.beginPath();
    ctx.roundRect(-6.8, -9.4, 13.6, 18.8, 5);
    ctx.fill();
    if (p.hitFlashTimer <= 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0.5, -8.5);
      ctx.lineTo(0.5, 8.5);
      ctx.stroke();
    }
    ctx.restore();

    // Hood / jacket collar fold behind head
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-4.2 + pedLean, 0, 3.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head + crisp directional street headwear (black beanie, forward/backward cap, bucket hat, or pulled-up hood)
    ctx.fillStyle = p.skinTone;
    ctx.beginPath();
    ctx.arc(1.3 + pedLean, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    if (pedHat !== 'none') {
      drawDirectionalHeadwear(ctx, pedHat, 1.2 + pedLean, 0, 5.3, p.jacketColor);
    } else {
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0.2 + pedLean, 0, 4.6, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
    }

    ctx.restore();

    // Crisp 5-second "CALLING 999!" radial countdown ring & alert tag above civilian witnesses!
    if (p.behavior === 'calling_999' && p.koTimer <= 0) {
      const maxT = Math.max(0.1, p.call999Max ?? 5);
      const rem = Math.max(0, p.call999Timer ?? 0);
      const pct = Math.max(0, Math.min(1, 1 - rem / maxT));
      const blink = Math.floor(time * 8 + p.id) % 2 === 0;
      ctx.save();
      // Pulsing radial countdown ring around witness
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = blink ? '#ef4444' : '#facc15';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();

      // High-contrast "CALLING 999!" warning banner with live seconds remaining
      const label = `CALLING 999! ${rem.toFixed(1)}s`;
      ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
      const lw = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(28, 10, 14, 0.92)';
      ctx.fillRect(p.x - lw * 0.5, p.y - 35, lw, 15);
      ctx.strokeStyle = blink ? '#ef4444' : '#facc15';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(p.x - lw * 0.5, p.y - 35, lw, 15);
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, p.x, p.y - 27.3);
      ctx.restore();
    } else if (p.behavior === 'recording' && p.koTimer <= 0) {
      const blink = Math.floor(time * 4 + p.id) % 2 === 0;
      ctx.save();
      const cap = p.recordCaption || 'RECORDING THIS!';
      ctx.font = '800 8px ui-monospace, Menlo, monospace';
      const rw = Math.max(40, ctx.measureText(cap).width + 20);
      ctx.fillStyle = 'rgba(9, 11, 15, 0.88)';
      ctx.fillRect(p.x - rw * 0.5, p.y - 29, rw, 14);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - rw * 0.5, p.y - 29, rw, 14);
      ctx.fillStyle = blink ? '#ef4444' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(p.x - rw * 0.5 + 7, p.y - 22, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(cap, p.x - rw * 0.5 + 12.5, p.y - 21.8);
      ctx.restore();
    } else if (
      p.chatText &&
      (p.chatDelay ?? 0) <= 0 &&
      ((p.chatTimer ?? 0) > 0 || p.behavior === 'waiting_crossing') &&
      p.koTimer <= 0 &&
      bubblesDrawn < 6 &&
      Math.hypot(p.x - camX, p.y - camY) < 480
    ) {
      // Staggered two-way banter uses chatDelay (1.8s); only alternate legacy simultaneous pairs
      if (p.chatPartnerId !== undefined && p.chatDelay === undefined) {
        const turnA = Math.floor(time / 2.6) % 2 === 0;
        const isFirstSpeaker = p.id < p.chatPartnerId;
        if (turnA !== isFirstSpeaker) continue;
      }

      // Compact South London speech bubble for pavement chats & random street encounters
      const text = p.chatText;
      ctx.save();
      ctx.font = '700 9px system-ui, -apple-system, sans-serif';
      const tw = Math.min(240, Math.max(68, ctx.measureText(text).width + 16));
      const bh = 18;
      const bx = p.x - tw * 0.5;
      const by = p.y - 34;

      // Prevent overlapping speech bubbles when multiple pedestrians chat on the same pavement!
      let overlapsExisting = false;
      for (let bi = 0; bi < drawnBubbleRects.length; bi++) {
        const r = drawnBubbleRects[bi];
        if (bx - 6 < r.x2 && bx + tw + 6 > r.x1 && by - 4 < r.y2 && by + bh + 4 > r.y1) {
          overlapsExisting = true;
          break;
        }
      }
      if (overlapsExisting) {
        ctx.restore();
        continue;
      }
      drawnBubbleRects.push({ x1: bx, y1: by, x2: bx + tw, y2: by + bh });
      bubblesDrawn++;

      const borderCol =
        p.encounterKind === 'argument'
          ? 'rgba(248, 113, 113, 0.85)'
          : p.encounterKind === 'fruit_vendor'
          ? 'rgba(251, 191, 36, 0.85)'
          : p.encounterKind === 'tip_off'
          ? 'rgba(52, 211, 153, 0.9)'
          : p.behavior === 'waiting_crossing'
          ? 'rgba(74, 222, 128, 0.85)'
          : 'rgba(148, 163, 184, 0.65)';

      ctx.fillStyle = 'rgba(10, 13, 20, 0.88)';
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, bh, 5);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Little speech pointer tail
      ctx.fillStyle = 'rgba(10, 13, 20, 0.88)';
      ctx.beginPath();
      ctx.moveTo(p.x - 4, by + bh);
      ctx.lineTo(p.x, by + bh + 4.5);
      ctx.lineTo(p.x + 4, by + bh);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, p.x, by + bh * 0.5 + 0.5, tw - 12);

      // Subtle floating music note for buskers
      if (p.encounterKind === 'busker') {
        const noteY = by - 5 - ((time * 16 + p.id) % 10);
        ctx.fillStyle = '#fde047';
        ctx.font = '800 10px sans-serif';
        ctx.fillText('♪', p.x + tw * 0.42, noteY);
      }
      ctx.restore();
    }
  }
}

/**
 * Draws patrolling/pursuing tinted Rival Street Gang Cars (with crimson accents & drive-by flash).
 */
export function drawRivalCars(
  ctx: CanvasRenderingContext2D,
  rivalCars: RivalCar[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  for (let i = 0; i < rivalCars.length; i++) {
    const rc = rivalCars[i];
    if (
      !isInViewportFrustum(
        rc.x,
        rc.y,
        rc.length,
        rc.length,
        camX,
        camY,
        viewW,
        viewH,
        VIEWPORT_CULL_MARGIN
      )
    ) {
      continue;
    }

    const isDisabled = rc.disabledTimer > 0;
    const { ldx, ldy } = computeVehicleLocalRoofLift(rc.x, rc.y, rc.angle, 13, camX, camY);

    // Subtle crimson threat ring when rival gang car is actively hunting/shooting Devon
    if (rc.aggro && !isDisabled) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 8 + rc.id);
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.55 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(rc.x, rc.y, rc.length * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawSculptedVehicle25D(ctx, {
      x: rc.x,
      y: rc.y,
      angle: rc.angle,
      length: rc.length,
      width: rc.width,
      bodyColor: rc.bodyColor,
      roofColor: rc.roofColor,
      accentColor: rc.accentColor,
      modelId: 'rival_car',
      steerAngle: rc.steerAngle,
      ldx,
      ldy,
      lightsOn: !isDisabled,
      braking: !isDisabled && rc.speed < 75,
      hazardsOn: isDisabled || Boolean(rc.abandoned),
      hitFlash: rc.hitFlashTimer > 0,
      wrecked: isDisabled,
      time,
      leftDoorOpen: rc.leftDoorOpen ?? (rc.doorsOpen ? rc.doorOpenProgress ?? 1 : 0),
      rightDoorOpen: rc.rightDoorOpen ?? (rc.doorsOpen ? rc.doorOpenProgress ?? 1 : 0),
      rearLeftDoorOpen: rc.rearLeftDoorOpen ?? (rc.doorsOpen ? rc.doorOpenProgress ?? 1 : 0),
      rearRightDoorOpen: rc.rearRightDoorOpen ?? (rc.doorsOpen ? rc.doorOpenProgress ?? 1 : 0),
      smashDamage: rc.smashDamage,
    });

    // Side-window muzzle flash during drive-by gunfire!
    if (rc.muzzleFlashTimer > 0 && !isDisabled) {
      ctx.save();
      ctx.translate(rc.x, rc.y);
      ctx.rotate(rc.angle);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
      ctx.beginPath();
      ctx.arc(6, rc.width * 0.5 + 5, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, rc.width * 0.5 + 5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overhead drive-by spot callout bubble above rival gang car!
    if (rc.chatText && (rc.chatTimer ?? 0) > 0 && !isDisabled) {
      const text = rc.chatText;
      ctx.save();
      ctx.font = '800 9.5px system-ui, -apple-system, sans-serif';
      const tw = Math.min(230, Math.max(72, ctx.measureText(text).width + 16));
      const bh = 19;
      const bx = rc.x - tw * 0.5;
      const by = rc.y - 46;
      ctx.fillStyle = 'rgba(10, 13, 20, 0.92)';
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, bh, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.95)';
      ctx.lineWidth = 1.35;
      ctx.stroke();
      ctx.fillStyle = '#fef2f2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, rc.x, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }
}

/**
 * Draws flying yellow electric Met Police TASER darts with crackling trailing wires.
 */
export function drawTaserDarts(
  ctx: CanvasRenderingContext2D,
  darts: TaserDart[],
  time: number
): void {
  for (const d of darts) {
    if (!d.active) continue;
    ctx.save();

    // Trailing electric probe wire
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(d.startX, d.startY);
    const midX = (d.startX + d.x) * 0.5 + Math.sin(time * 55 + d.id) * 5;
    const midY = (d.startY + d.y) * 0.5 + Math.cos(time * 55 + d.id) * 5;
    ctx.quadraticCurveTo(midX, midY, d.x, d.y);
    ctx.stroke();

    // Glowing yellow/cyan dart head
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(d.x, d.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Draws UK Met Police vehicles with authentic reflective battenburg livery & flashing LED roof bloom.
 */
export function drawPoliceUnit(
  ctx: CanvasRenderingContext2D,
  cop: PoliceUnit,
  _textures: ProceduralTextures,
  camX: number,
  camY: number,
  time: number,
  lightStrength = 0
): void {
  const hw = cop.length * 0.5;
  const hh = cop.width * 0.5;
  const isDisabled = cop.disabledTimer > 0;
  const roofH =
    cop.archetype === 'carrier' || cop.archetype === 'swat_suv'
      ? 18
      : cop.archetype === 'tactical'
      ? 15
      : 13;
  const { ldx, ldy } = computeVehicleLocalRoofLift(cop.x, cop.y, cop.angle, roofH, camX, camY);

  if (!isDisabled && !cop.abandoned && lightStrength > 0.14) {
    drawVehicleHeadlightBeams(
      ctx,
      cop.x,
      cop.y,
      cop.angle,
      cop.length,
      cop.width,
      lightStrength,
      cop.speed < 80,
      true
    );
  }

  if ((cop.ramWindup > 0 || cop.tpacRole === 'pit_ram') && !isDisabled) {
    const pulse = 0.65 + 0.35 * Math.sin(time * 18);
    ctx.save();
    ctx.translate(cop.x, cop.y);
    ctx.rotate(cop.angle);
    ctx.strokeStyle =
      cop.ramWindup > 0
        ? `rgba(239, 68, 68, ${(0.92 * pulse).toFixed(2)})`
        : `rgba(245, 158, 11, ${(0.55 * pulse).toFixed(2)})`;
    ctx.lineWidth = cop.ramWindup > 0 ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(hw + 7, -hh * 0.88);
    ctx.lineTo(hw + (cop.ramWindup > 0 ? 28 : 19), 0);
    ctx.lineTo(hw + 7, hh * 0.88);
    ctx.stroke();
    ctx.restore();
  }

  let bodyColor = '#f1f5f9';
  let roofColor = '#f8fafc';
  if (cop.archetype === 'swat_suv') {
    bodyColor = '#090b10';
    roofColor = '#141820';
  } else if (cop.archetype === 'interceptor') {
    bodyColor = '#1e2430';
    roofColor = '#2b3344';
  } else if (cop.archetype === 'carrier') {
    bodyColor = '#e2e8f0';
    roofColor = '#cbd5e1';
  } else if (cop.archetype === 'tactical') {
    bodyColor = '#0f172a';
    roofColor = '#1e293b';
  }

  drawSculptedVehicle25D(ctx, {
    x: cop.x,
    y: cop.y,
    angle: cop.angle,
    length: cop.length,
    width: cop.width,
    bodyColor,
    roofColor,
    modelId: 'police',
    policeArchetype: cop.archetype,
    steerAngle: cop.steerAngle ?? 0,
    ldx,
    ldy,
    lightsOn: !isDisabled,
    braking: !isDisabled && cop.speed < 80,
    hazardsOn: Boolean(cop.abandoned) && !isDisabled,
    hitFlash: cop.hitFlashTimer > 0,
    wrecked: isDisabled,
    time,
    sirenPhase: cop.sirenPhase,
    leftDoorOpen: cop.leftDoorOpen ?? (cop.doorsOpen ? cop.doorOpenProgress ?? 1 : 0),
    rightDoorOpen: cop.rightDoorOpen ?? (cop.doorsOpen ? cop.doorOpenProgress ?? 1 : 0),
    rearLeftDoorOpen: cop.rearLeftDoorOpen ?? (cop.doorsOpen ? cop.doorOpenProgress ?? 1 : 0),
    rearRightDoorOpen: cop.rearRightDoorOpen ?? (cop.doorsOpen ? cop.doorOpenProgress ?? 1 : 0),
    smashDamage: cop.smashDamage,
  });
}

/**
 * Draws 3-Star Met Police roadblocks.
 */
export function drawRoadblocks(
  ctx: CanvasRenderingContext2D,
  roadblocks: Roadblock[],
  time: number
): void {
  const pulse = Math.floor(time * 6) % 2 === 0;
  for (const rb of roadblocks) {
    if (rb.smashed) continue;
    ctx.save();
    ctx.translate(rb.x, rb.y);
    ctx.rotate(rb.angle);

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-rb.width * 0.5 + 3, -rb.height * 0.5 + 4, rb.width, rb.height);

    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-rb.width * 0.5, -rb.height * 0.5, rb.width, rb.height);
    ctx.fillStyle = '#facc15';
    for (let sx = -rb.width * 0.5 + 4; sx < rb.width * 0.5 - 6; sx += 18) {
      ctx.fillRect(sx, -rb.height * 0.5, 9, rb.height);
    }
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-rb.width * 0.5, -rb.height * 0.5, rb.width, rb.height);

    ctx.fillStyle = pulse ? '#60a5fa' : '#1d4ed8';
    ctx.beginPath();
    ctx.arc(-rb.width * 0.5 + 6, 0, 4.5, 0, Math.PI * 2);
    ctx.arc(rb.width * 0.5 - 6, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

/**
 * Draws the 4-Star Met Police Overhead Helicopter searchlight beam & rotor shadow.
 */
export function drawPoliceHelicopter(
  ctx: CanvasRenderingContext2D,
  heli: HelicopterState,
  playerUnderArch: boolean
): void {
  if (!heli.active) return;

  ctx.save();

  if (!playerUnderArch) {
    const spotGrad = ctx.createRadialGradient(
      heli.spotX,
      heli.spotY,
      12,
      heli.spotX,
      heli.spotY,
      heli.searchRadius
    );
    spotGrad.addColorStop(0, 'rgba(241, 248, 255, 0.36)');
    spotGrad.addColorStop(0.65, 'rgba(186, 230, 253, 0.16)');
    spotGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = spotGrad;
    ctx.beginPath();
    ctx.arc(heli.spotX, heli.spotY, heli.searchRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = heli.lockedOn
      ? 'rgba(248, 113, 113, 0.45)'
      : 'rgba(186, 230, 253, 0.32)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(heli.spotX, heli.spotY, heli.searchRadius * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.translate(heli.x, heli.y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 16, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(heli.rotorAngle);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-64, 0);
  ctx.lineTo(64, 0);
  ctx.moveTo(0, -64);
  ctx.lineTo(0, 64);
  ctx.stroke();

  ctx.restore();
}

const HOT_GLOW_PARTICLE_COLORS = new Set([
  '#fde047',
  '#facc15',
  '#fef08a',
  '#f97316',
  '#fb923c',
  '#f59e0b',
  '#38bdf8',
  '#7dd3fc',
  '#ef4444',
  '#fbbf24',
]);

/**
 * Draws pooled zero-GC particle bursts with glowing hot inner cores on sparks, fire, and muzzle flashes.
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[]
): void {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const t = Math.max(0, p.life / p.maxLife);
    const radius = p.size * (0.4 + 0.6 * t);
    ctx.globalAlpha = p.fade ? t : 1;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();

    if (radius >= 2.2 && HOT_GLOW_PARTICLE_COLORS.has(p.color)) {
      ctx.globalAlpha = (p.fade ? t : 1) * 0.72;
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Draws the circular corner Crow Heath Mini-Map Radar using O(1) spatial grid culling
 * across the 24,000x24,000 map with crisp custom icons + edge clamping:
 *  - Green Spray-Can / Garage Icon (#22c55e) for all 10 Spray Lock-Ups
 *  - Cyan Car Icon (#38bdf8) for WHIPZ Showroom & Safe House
 *  - Amber Cash-Bag "£" Icon (#f59e0b, grey #64748b when shuttered) for all robbable shops
 */
export const RADAR_ICON_SCALE = 0.7; // Scaled down 30% so top-right radar stays super clean

export function drawMiniMapRadar(
  ctx: CanvasRenderingContext2D,
  size: number,
  map: MapData,
  centerX: number,
  centerY: number,
  centerAngle: number,
  parkedCar: CarState | null,
  police: PoliceUnit[],
  footEnemies: FootEnemy[],
  pickups: CashPickup[],
  time: number,
  traffic: TrafficVehicle[] = [],
  gpsWaypoint: GpsWaypoint | null = null,
  gpsRoute: GpsRoutePoint[] = [],
  ambulances: ReadonlyArray<{ x: number; y: number }> = [],
  storyMarker: { x: number; y: number } | null = null
): void {
  const half = size * 0.5;
  const viewRange = 2250;
  const scale = half / viewRange;
  const maxR = half - 8.5;
  const iconScale = RADAR_ICON_SCALE;

  ctx.save();
  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(half, half, half - 3, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#0c1016';
  ctx.fillRect(0, 0, size, size);

  const toMapX = (wx: number) => half + (wx - centerX) * scale;
  const toMapY = (wy: number) => half + (wy - centerY) * scale;

  const clampToRim = (rawX: number, rawY: number, rLimit = maxR) => {
    const dx = rawX - half;
    const dy = rawY - half;
    const d = Math.hypot(dx, dy);
    if (d <= rLimit) return { x: rawX, y: rawY, clamped: false, dist: d };
    return {
      x: half + (dx / (d || 1)) * rLimit,
      y: half + (dy / (d || 1)) * rLimit,
      clamped: true,
      dist: d,
    };
  };

  // O(1) spatial grid road rendering for the visible 24x24 cells inside radar range!
  const bounds = getVisibleGridBounds(centerX, centerY, viewRange * 2, viewRange * 2, 0);
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cell = gridRow[col];
      for (let i = 0; i < cell.roads.length; i++) {
        const r = cell.roads[i];
        ctx.fillStyle =
          r.kind === 'dirt'
            ? '#3b352c'
            : r.kind === 'courtyard'
            ? '#3c4352'
            : r.kind === 'highstreet' || r.kind === 'aroad'
            ? '#475266'
            : '#2d3442';
        ctx.fillRect(toMapX(r.x), toMapY(r.y), Math.max(1.5, r.w * scale), Math.max(1.5, r.h * scale));
      }
    }
  }

  // Roundabouts within radar range
  ctx.strokeStyle = '#64748b';
  for (const rb of map.roundabouts) {
    const rx = toMapX(rb.cx);
    const ry = toMapY(rb.cy);
    if (Math.hypot(rx - half, ry - half) > half + 20) continue;
    ctx.lineWidth = Math.max(2, (rb.outerRadius - rb.innerRadius) * scale);
    ctx.beginPath();
    ctx.arc(rx, ry, (rb.outerRadius + rb.innerRadius) * 0.5 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Elevated Red-Brick Railway Viaduct band + open drive-through arches
  const vdTop = toMapY(map.viaduct.y);
  const vdH = Math.max(2.5, map.viaduct.h * scale);
  if (vdTop + vdH >= 0 && vdTop <= size) {
    ctx.fillStyle = '#7c2d23';
    ctx.fillRect(toMapX(0), vdTop, map.worldSize * scale, vdH);
    ctx.fillStyle = '#94a3b8';
    for (const a of map.viaduct.arches) {
      if (!a.open) continue;
      const ax = toMapX(a.x);
      if (ax < -12 || ax > size + 12) continue;
      ctx.fillRect(ax, vdTop, Math.max(1.5, a.w * scale), vdH);
    }
  }

  // Subtle moving AI traffic pips (30% cleaner)
  ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
  for (const tv of traffic) {
    const mx = toMapX(tv.x);
    const my = toMapY(tv.y);
    if (Math.hypot(mx - half, my - half) > half - 5) continue;
    ctx.fillRect(mx - 1.0, my - 1.0, tv.kind === 'double_decker_bus' ? 2.8 : 2.0, 2.0);
  }

  // Rival KO cash drop dots
  for (const c of pickups) {
    if (c.collected) continue;
    const mx = toMapX(c.x);
    const my = toMapY(c.y);
    if (Math.hypot(mx - half, my - half) > half - 6) continue;
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(mx, my, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // === ICON 1: AMBER CASH-BAG "£" ICONS FOR ALL 36+ ROBBABLE SHOPS (SCALED -30%) ===
  const drawCashBagIcon = (ix: number, iy: number, shuttered: boolean) => {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = shuttered ? '#475569' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 0.6, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-3, -6.5, 6, 2.4);
    ctx.strokeStyle = shuttered ? '#1e293b' : '#451a03';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = shuttered ? '#cbd5e1' : '#1c1917';
    ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('£', 0, 1.2);
    ctx.restore();
  };

  let nearestActiveShop = null as (typeof map.shops)[number] | null;
  let nearestShopDist = Infinity;
  let drewShopInside = false;

  for (const shop of map.shops) {
    const rawX = toMapX(shop.doorX);
    const rawY = toMapY(shop.doorY);
    const d = Math.hypot(rawX - half, rawY - half);
    if (shop.shutterTimer <= 0 && d < nearestShopDist) {
      nearestShopDist = d;
      nearestActiveShop = shop;
    }
    if (d <= maxR) {
      drewShopInside = true;
      drawCashBagIcon(rawX, rawY, shop.shutterTimer > 0);
    }
  }
  if (!drewShopInside && nearestActiveShop) {
    const p = clampToRim(toMapX(nearestActiveShop.doorX), toMapY(nearestActiveShop.doorY));
    drawCashBagIcon(p.x, p.y, false);
  }

  // === ICON 2: CYAN CAR ICON (#38bdf8) FOR WHIPZ SHOWROOM (SCALED -30%) ===
  const drawShowroomCarIcon = (ix: number, iy: number) => {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#082f49';
    ctx.beginPath();
    ctx.roundRect(-4.6, -2.2, 9.2, 4.4, 1.4);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-2.4, -1.5, 4.8, 3);
    ctx.restore();
  };
  if (map.whipzShowroom) {
    const sp = clampToRim(toMapX(map.whipzShowroom.entryX), toMapY(map.whipzShowroom.entryY));
    drawShowroomCarIcon(sp.x, sp.y);
  }

  // === ICON 3: GREEN SPRAY-CAN ICON (#22c55e) FOR SPRAY LOCK-UPS (SCALED -30%) ===
  const drawSprayCanIcon = (gx: number, gy: number) => {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#f0fdf4';
    ctx.fillRect(-2.6, -1.2, 5.2, 5.4);
    ctx.fillRect(-1.4, -4.4, 2.8, 2.6);
    ctx.fillStyle = '#052e16';
    ctx.fillRect(-1.4, 0.8, 2.8, 1.6);
    ctx.restore();
  };

  let nearestSg = map.sprayGarages[0];
  let nearestSgDist = Infinity;
  let drawnAnySprayInside = false;

  for (const sg of map.sprayGarages) {
    const rawX = toMapX(sg.entryX);
    const rawY = toMapY(sg.entryY);
    const dist = Math.hypot(rawX - half, rawY - half);
    if (dist < nearestSgDist) {
      nearestSgDist = dist;
      nearestSg = sg;
    }
    if (dist <= maxR) {
      drawnAnySprayInside = true;
      drawSprayCanIcon(rawX, rawY);
    }
  }
  if (!drawnAnySprayInside && nearestSg) {
    const p = clampToRim(toMapX(nearestSg.entryX), toMapY(nearestSg.entryY));
    drawSprayCanIcon(p.x, p.y);
  }

  // === ICON 4: BLUE SHIELD ICON (#2563eb) FOR CROW HEATH POLICE STATION (SCALED -30%) ===
  if (map.policeStation) {
    const pp = clampToRim(
      toMapX(map.policeStation.custodyDoorX),
      toMapY(map.policeStation.custodyDoorY)
    );
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(0, -7.2);
    ctx.lineTo(6.2, -4.4);
    ctx.lineTo(5.2, 2.2);
    ctx.lineTo(0, 7.2);
    ctx.lineTo(-5.2, 2.2);
    ctx.lineTo(-6.2, -4.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dbeafe';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#eff6ff';
    ctx.beginPath();
    ctx.arc(0, -0.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // === ICON 4B: NHS HOSPITAL "+" BADGE FOR CROW HEATH GENERAL HOSPITAL (SCALED -30%) ===
  if (map.hospital) {
    const hp = clampToRim(toMapX(map.hospital.doorX), toMapY(map.hospital.doorY));
    ctx.save();
    ctx.translate(hp.x, hp.y);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#005eb8';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4.2, -1.5, 8.4, 3);
    ctx.fillRect(-1.5, -4.2, 3, 8.4);
    ctx.restore();
  }

  // === ICON 4C: PINK BARBERSHOP "✂" BADGES FOR HIGH STREET BARBERSHOPS (SCALED -30%) ===
  if (map.barbershops && map.barbershops.length > 0) {
    for (const barber of map.barbershops) {
      const rx = toMapX(barber.doorX);
      const ry = toMapY(barber.doorY);
      if (Math.hypot(rx - half, ry - half) > maxR) continue;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.scale(iconScale, iconScale);
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fdf2f8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 8.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✂', 0, 0.5);
      ctx.restore();
    }
  }

  // === ICON 5: RED/SILVER BLADE ICON FOR ARCHES BLADES & SURPLUS (SCALED -30%) ===
  if (map.bladeShop) {
    const bp = clampToRim(toMapX(map.bladeShop.doorX), toMapY(map.bladeShop.doorY));
    ctx.save();
    ctx.translate(bp.x, bp.y);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.rotate(-0.78);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-5.2, -1.2, 3, 2.4);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-2.2, -1.3);
    ctx.lineTo(4.6, -2.1);
    ctx.lineTo(5.8, 0.3);
    ctx.lineTo(3.8, 1.6);
    ctx.lineTo(-2.2, 1.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // === ICON 6: BLUE HOUSE ICON FOR DEVON'S SAFE HOUSE (SCALED -30%) ===
  if (map.safeHouse) {
    const shp = clampToRim(toMapX(map.safeHouse.doorX), toMapY(map.safeHouse.doorY));
    ctx.save();
    ctx.translate(shp.x, shp.y);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(0, 0, 7.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.moveTo(0, -4.6);
    ctx.lineTo(4.8, -0.4);
    ctx.lineTo(3.4, -0.4);
    ctx.lineTo(3.4, 4.1);
    ctx.lineTo(-3.4, 4.1);
    ctx.lineTo(-3.4, -0.4);
    ctx.lineTo(-4.8, -0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(-1.1, 1.1, 2.2, 3);
    ctx.restore();
  }

  // === ICON 7: BRIGHT GREEN LEAF ICON FOR SOUTHGATE CROP HOUSE (SCALED -30%) ===
  if (map.growHouse) {
    const ghp = clampToRim(toMapX(map.growHouse.doorX), toMapY(map.growHouse.doorY));
    ctx.save();
    ctx.translate(ghp.x, ghp.y);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#bbf7d0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.quadraticCurveTo(4.2, -1.2, 0, 4.4);
    ctx.quadraticCurveTo(-4.2, -1.2, 0, -5.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(0, 4.8);
    ctx.stroke();
    ctx.restore();
  }

  // === ICON 8: ORANGE SUPERMARKET "S" BADGE FOR SAINSBURIES SUPERSTORE (SCALED -30%) ===
  if (map.supermarket) {
    const smp = clampToRim(toMapX(map.supermarket.entryX), toMapY(map.supermarket.entryY));
    ctx.save();
    ctx.translate(smp.x, smp.y);
    ctx.scale(iconScale, iconScale);
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffedd5';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9.5px "DIN Condensed", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', 0, 0.8);
    ctx.restore();
  }

  // === ICON 9: WARM-AMBER "F" TAKEAWAY CHICKEN & BURGER SHOP PINS (SCALED -30%) ===
  if (map.foodShops && map.foodShops.length > 0) {
    const drawFoodIcon = (mx: number, my: number) => {
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(iconScale, iconScale);
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fff7ed';
      ctx.font = '900 8px "DIN Condensed", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('F', 0, 0.6);
      ctx.restore();
    };
    let nearestFood = map.foodShops[0];
    let nearestFoodDist = Infinity;
    let drawnFoodInside = false;
    for (const fs of map.foodShops) {
      const rx = toMapX(fs.doorX);
      const ry = toMapY(fs.doorY);
      const dist = Math.hypot(rx - half, ry - half);
      if (dist < nearestFoodDist) {
        nearestFoodDist = dist;
        nearestFood = fs;
      }
      if (dist <= maxR) {
        drawnFoodInside = true;
        drawFoodIcon(rx, ry);
      }
    }
    if (!drawnFoodInside && nearestFood) {
      const fp = clampToRim(toMapX(nearestFood.doorX), toMapY(nearestFood.doorY));
      drawFoodIcon(fp.x, fp.y);
    }
  }

  // Hidden Ironworks Underground Armourer container icon when nearby on minimap
  if (map.armourerContainer) {
    const ax = toMapX(map.armourerContainer.doorX);
    const ay = toMapY(map.armourerContainer.doorY);
    if (Math.hypot(ax - half, ay - half) <= half - 7) {
      ctx.save();
      ctx.translate(ax, ay);
      ctx.scale(iconScale, iconScale);
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-6, -5, 12, 10);
      ctx.strokeRect(-6, -5, 12, 10);
      ctx.fillStyle = '#fde68a';
      ctx.font = '900 7px "DIN Condensed", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('09', 0, 0.6);
      ctx.restore();
    }
  }

  // Parked / Curbside-Delivered car icon when Devon is on foot (scaled -30%)
  if (parkedCar && !parkedCar.wrecked) {
    const p = clampToRim(toMapX(parkedCar.x), toMapY(parkedCar.y), half - 7);
    if (parkedCar.hazardTimer > 0) {
      const bPulse = 0.6 + 0.4 * Math.sin(time * 8);
      ctx.fillStyle = `rgba(56, 189, 248, ${0.42 * bPulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(p.x - 2.8, p.y - 2.8, 5.6, 5.6);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - 2.8, p.y - 2.8, 5.6, 5.6);
    } else if (!p.clamped) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
  }

  const flash = Math.floor(time * 10) % 2 === 0;

  // Active London Ambulance Service (LAS) flashing yellow/green blips
  for (let i = 0; i < ambulances.length; i++) {
    const amb = ambulances[i];
    const mx = toMapX(amb.x);
    const my = toMapY(amb.y);
    if (Math.hypot(mx - half, my - half) > half - 5) continue;
    ctx.fillStyle = flash ? '#facc15' : '#22c55e';
    ctx.beginPath();
    ctx.arc(mx, my, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Foot enemies (scaled -30%)
  for (const e of footEnemies) {
    if (e.koTimer > 0 || e.kind === 'fleeing_driver') continue;
    const mx = toMapX(e.x);
    const my = toMapY(e.y);
    if (Math.hypot(mx - half, my - half) > half - 5) continue;
    ctx.fillStyle =
      e.kind === 'swat'
        ? flash
          ? '#ef4444'
          : '#f8fafc'
        : e.kind === 'officer'
        ? flash
          ? '#38bdf8'
          : '#ef4444'
        : e.kind === 'shopkeeper'
        ? '#facc15'
        : e.isGunman
        ? '#ef4444'
        : '#fb923c';
    ctx.beginPath();
    ctx.arc(mx, my, e.kind === 'swat' ? 2.2 : 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flashing Police & Armored SWAT SUV blips (scaled -30%)
  for (const cop of police) {
    if (cop.disabledTimer > 0) continue;
    const mx = toMapX(cop.x);
    const my = toMapY(cop.y);
    if (Math.hypot(mx - half, my - half) > half - 5) continue;
    ctx.fillStyle =
      cop.archetype === 'swat_suv'
        ? flash
          ? '#ef4444'
          : '#38bdf8'
        : flash
        ? '#3b82f6'
        : '#ef4444';
    ctx.beginPath();
    ctx.arc(
      mx,
      my,
      cop.archetype === 'swat_suv' ? 3.4 : cop.archetype === 'carrier' ? 2.8 : 2.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
    if (cop.archetype === 'swat_suv') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // === ACTIVE SAT-NAV GPS ROUTE & TARGET PIN ===
  if (gpsRoute.length >= 2) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let i = 0; i < gpsRoute.length; i++) {
      const gx = toMapX(gpsRoute[i].x);
      const gy = toMapY(gpsRoute[i].y);
      if (i === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let i = 0; i < gpsRoute.length; i++) {
      const gx = toMapX(gpsRoute[i].x);
      const gy = toMapY(gpsRoute[i].y);
      if (i === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (gpsWaypoint) {
    const gp = clampToRim(toMapX(gpsWaypoint.x), toMapY(gpsWaypoint.y), half - 7);
    const pulse = 0.65 + 0.35 * Math.sin(time * 7);
    const isPurple = gpsWaypoint.color?.toLowerCase() === '#a855f7';
    const dotColor = isPurple ? '#a855f7' : gpsWaypoint.color || '#22d3ee';
    ctx.save();
    ctx.translate(gp.x, gp.y);
    ctx.scale(iconScale, iconScale);
    ctx.strokeStyle = isPurple
      ? `rgba(192, 132, 252, ${0.78 * pulse})`
      : `rgba(34, 211, 238, ${0.7 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090c12';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // === STORY MODE PULSING GOLD STAR MARKER (clamped to radar rim) ===
  if (storyMarker) {
    const sp = clampToRim(toMapX(storyMarker.x), toMapY(storyMarker.y), half - 8);
    const pulse = 0.6 + 0.4 * Math.sin(time * 6.5);
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.fillStyle = `rgba(250, 204, 21, ${0.35 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 6.2 : 2.7;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Player directional chevron at center (scaled -30% for crisp balance)
  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(centerAngle);
  ctx.scale(0.82, 0.82);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -4.5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // Outer metallic radar bezel ring
  const isPurpleGps = gpsWaypoint?.color?.toLowerCase() === '#a855f7';
  ctx.strokeStyle = gpsWaypoint
    ? isPurpleGps
      ? 'rgba(168, 85, 247, 0.9)'
      : 'rgba(34, 211, 238, 0.85)'
    : 'rgba(245, 158, 11, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(half, half, half - 2.5, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Draws the live glowing sat-nav GPS ribbon along Crow Heath's asphalt roads
 * and a pulsing arrival beacon ring at the GPS destination.
 */
export function drawWorldGpsRoute(
  ctx: CanvasRenderingContext2D,
  route: GpsRoutePoint[],
  waypoint: GpsWaypoint | null,
  time: number
): void {
  if (!waypoint || route.length < 2) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const isPurple = waypoint.color?.toLowerCase() === '#a855f7';
  const underGlow = isPurple ? 'rgba(168, 85, 247, 0.28)' : 'rgba(34, 211, 238, 0.22)';
  const dashColor = isPurple ? 'rgba(216, 180, 254, 0.94)' : 'rgba(103, 232, 249, 0.88)';
  const ringBase = isPurple ? '168, 85, 247' : '34, 211, 238';

  // Soft wide under-glow ribbon along road centerline
  ctx.strokeStyle = underGlow;
  ctx.lineWidth = 18;
  ctx.beginPath();
  for (let i = 0; i < route.length; i++) {
    if (i === 0) ctx.moveTo(route[i].x, route[i].y);
    else ctx.lineTo(route[i].x, route[i].y);
  }
  ctx.stroke();

  // Crisp animated marching sat-nav dashes pointing toward destination
  ctx.strokeStyle = dashColor;
  ctx.lineWidth = 5;
  ctx.setLineDash([22, 18]);
  ctx.lineDashOffset = -(time * 85) % 40;
  ctx.beginPath();
  for (let i = 0; i < route.length; i++) {
    if (i === 0) ctx.moveTo(route[i].x, route[i].y);
    else ctx.lineTo(route[i].x, route[i].y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Pulsing ground target beacon ring at destination
  const pulse = 0.5 + 0.5 * Math.sin(time * 5.5);
  ctx.strokeStyle = `rgba(${ringBase}, ${0.58 + 0.38 * pulse})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(waypoint.x, waypoint.y, 26 + pulse * 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = `rgba(${ringBase}, 0.2)`;
  ctx.beginPath();
  ctx.arc(waypoint.x, waypoint.y, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

