import { PlayableVehicleId, PoliceArchetype, VEHICLES } from './types';
import { drawVehicleSmashDamageOverlay, VehicleSmashDamage } from './crashDamage';

const ROOF_EXTRUSION_RADIAL = 0.00235;
const ROOF_EXTRUSION_TILT_Y = -0.66;
const ROOF_EXTRUSION_TILT_X = 0.11;

export type VehicleModelId =
  | PlayableVehicleId
  | 'parked_hatch'
  | 'parked_saloon'
  | 'parked_lorry'
  | 'police'
  | 'rival_car';

export type VehicleVisualClass =
  | 'hatchback'
  | 'fastback_coupe'
  | 'saloon'
  | 'estate'
  | 'luxury_suv'
  | 'armored_suv'
  | 'black_cab'
  | 'delivery_van'
  | 'box_truck'
  | 'double_decker_bus';

export interface SculptedVehicleDrawOptions {
  /** World center X (or canvas center X when rendering in UI preview) */
  x: number;
  /** World center Y */
  y: number;
  /** Heading in radians (0 = East) */
  angle: number;
  /** Vehicle length (nose to tail) */
  length: number;
  /** Vehicle width (flank to flank) */
  width: number;
  /** Primary metallic paint color */
  bodyColor: string;
  /** Roof paint color */
  roofColor: string;
  /** Accent trim color */
  accentColor?: string;
  /** Vehicle archetype ID (WHIPZ car, hijacked traffic, rival_car, or 'police') */
  modelId: VehicleModelId;
  /** Police archetype when modelId === 'police' */
  policeArchetype?: PoliceArchetype;
  /** Articulated front wheel steering angle in radians (-0.45..+0.45) */
  steerAngle?: number;
  /** Local roof lift offset (kept for API compatibility) */
  ldx: number;
  ldy: number;
  /** Whether engine/headlights are running */
  lightsOn?: boolean;
  /** Whether brake lights are bright red */
  braking?: boolean;
  /** Flashing amber curbside hazards */
  hazardsOn?: boolean;
  /** White impact hit-flash */
  hitFlash?: boolean;
  /** Charred wrecked visual state */
  wrecked?: boolean;
  /** Dimmed under railway viaduct arch */
  underArch?: boolean;
  /** Optional route number for London double-decker bus */
  busRoute?: string;
  /** Current simulation time in seconds */
  time: number;
  /** Optional siren phase offset for Met Police units */
  sirenPhase?: number;
  /** Disable headlight beam cone (e.g. inside compact UI dealership cards) */
  hideBeam?: boolean;
  /** Dynamic 0..1 hinged door openness (interpolated over 0.25s, rendered between chassis & roof) */
  leftDoorOpen?: number;
  rightDoorOpen?: number;
  rearLeftDoorOpen?: number;
  rearRightDoorOpen?: number;
  /** Localized 4-zone directional smash damage & cracked/shattered windscreen overlay */
  smashDamage?: VehicleSmashDamage;
}

/** Maximum outward door swing angle in radians (~55 degrees). */
export const DOOR_MAX_OPEN_RAD = 0.95;

/** Default door open/close transition duration in seconds. */
export const DOOR_TRANSITION_DURATION_SEC = 0.25;

/**
 * Smoothly interpolates a vehicle door openness value (0..1) toward its target over `durationSec` (0.25s).
 */
export function stepDoorOpenValue(
  current: number | undefined,
  target: number,
  dt: number,
  durationSec = DOOR_TRANSITION_DURATION_SEC
): number {
  const cur = Math.max(0, Math.min(1, current ?? 0));
  const tgt = Math.max(0, Math.min(1, target));
  const step = Math.max(0, dt) / Math.max(0.01, durationSec);
  if (cur < tgt) return Math.min(tgt, cur + step);
  if (cur > tgt) return Math.max(tgt, cur - step);
  return cur;
}

/**
 * Projects dual translucent volumetric headlight cones ahead of the vehicle and a soft
 * crimson taillight/brake glow pool onto the tarmac during dusk, night, rain, and fog.
 * Zero persistent allocations; caller culls vehicles to viewport.
 */
export function drawVehicleHeadlightBeams(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  strength: number,
  braking = false,
  isPolice = false
): void {
  if (strength <= 0.14) return;
  const intensity = Math.min(1, (strength - 0.14) / 0.86);
  const hw = length * 0.5;
  const hh = width * 0.5;
  const beamLen = (isPolice ? 158 : 138) * (0.72 + 0.28 * intensity);
  const spreadOuter = hh * 1.48 + 26;
  const lampOffset = hh * 0.62;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Dual overlapping warm-xenon headlight cones
  const beamAlpha = (isPolice ? 0.24 : 0.2) * intensity;
  const grad = ctx.createLinearGradient(hw - 2, 0, hw + beamLen, 0);
  if (isPolice) {
    grad.addColorStop(0, `rgba(224, 242, 254, ${(beamAlpha * 1.25).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(186, 230, 253, ${(beamAlpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
  } else {
    grad.addColorStop(0, `rgba(254, 249, 195, ${(beamAlpha * 1.2).toFixed(3)})`);
    grad.addColorStop(0.48, `rgba(254, 243, 199, ${(beamAlpha * 0.48).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(254, 243, 199, 0)');
  }

  ctx.fillStyle = grad;
  // Left headlight cone
  ctx.beginPath();
  ctx.moveTo(hw - 2, -lampOffset - 3);
  ctx.lineTo(hw + beamLen, -spreadOuter);
  ctx.lineTo(hw + beamLen, lampOffset * 0.45);
  ctx.lineTo(hw - 2, -lampOffset + 3.5);
  ctx.closePath();
  ctx.fill();

  // Right headlight cone
  ctx.beginPath();
  ctx.moveTo(hw - 2, lampOffset - 3.5);
  ctx.lineTo(hw + beamLen, -lampOffset * 0.45);
  ctx.lineTo(hw + beamLen, spreadOuter);
  ctx.lineTo(hw - 2, lampOffset + 3);
  ctx.closePath();
  ctx.fill();

  // Subtle crimson rear brake / taillight tarmac glow pool
  const tailAlpha = (braking ? 0.28 : 0.13) * intensity;
  const tailLen = braking ? 34 : 22;
  const tailGrad = ctx.createLinearGradient(-hw, 0, -hw - tailLen, 0);
  tailGrad.addColorStop(0, `rgba(239, 68, 68, ${tailAlpha.toFixed(3)})`);
  tailGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-hw + 1, -hh * 0.78);
  ctx.lineTo(-hw - tailLen, -hh * 1.15);
  ctx.lineTo(-hw - tailLen, hh * 1.15);
  ctx.lineTo(-hw + 1, hh * 0.78);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Renders crisp, world-space colour-matched hinged doors pivoting outward from each door's front-hinge
 * edge along the vehicle's flanks (between body chassis and elevated cabin/roof layer).
 */
export function drawDynamicHingedDoors(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  bodyColor: string,
  accentColor: string,
  doors: {
    leftDoorOpen?: number;
    rightDoorOpen?: number;
    rearLeftDoorOpen?: number;
    rearRightDoorOpen?: number;
  }
): void {
  // Buses use sliding doors, not outward-hinged passenger doors
  if (vClass === 'double_decker_bus') return;

  const fl = Math.max(0, Math.min(1, doors.leftDoorOpen ?? 0));
  const fr = Math.max(0, Math.min(1, doors.rightDoorOpen ?? 0));
  const rl = Math.max(0, Math.min(1, doors.rearLeftDoorOpen ?? 0));
  const rr = Math.max(0, Math.min(1, doors.rearRightDoorOpen ?? 0));
  if (fl <= 0.01 && fr <= 0.01 && rl <= 0.01 && rr <= 0.01) return;

  const isFourDoor =
    vClass === 'saloon' ||
    vClass === 'estate' ||
    vClass === 'luxury_suv' ||
    vClass === 'armored_suv' ||
    vClass === 'black_cab' ||
    vClass === 'hatchback' ||
    vClass === 'delivery_van';

  const frontHingeX = vClass === 'delivery_van' || vClass === 'box_truck' ? hw * 0.48 : hw * 0.28;
  const frontDoorLen =
    vClass === 'fastback_coupe'
      ? Math.max(15, hw * 0.62)
      : Math.max(13, hw * 0.48);

  const rearHingeX = -hw * 0.22;
  const rearDoorLen = Math.max(12, hw * 0.42);

  const drawSingleHingedDoor = (
    hingeX: number,
    side: -1 | 1,
    doorLen: number,
    openFrac: number,
    isRear: boolean
  ) => {
    if (openFrac <= 0.01) return;
    const swingRad = side * openFrac * DOOR_MAX_OPEN_RAD;
    const yEdge = side * (hh - 1.2);

    ctx.save();
    // 1. Subtle open doorway interior footwell cutout on the chassis edge
    ctx.fillStyle = 'rgba(8, 11, 18, 0.72)';
    ctx.fillRect(hingeX - doorLen + 1.5, side < 0 ? -hh + 0.5 : hh - 4.2, doorLen - 3, 3.7);

    // 2. Pivot cleanly around the door's front-hinge edge
    ctx.translate(hingeX, yEdge);
    ctx.rotate(swingRad);

    // Soft cast shadow beneath the swung-out door panel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.roundRect(-doorLen - 0.5, side > 0 ? 1.2 : -5.8, doorLen + 1, 4.6, 1.4);
    ctx.fill();

    // Outer colour-matched painted door skin
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-doorLen, -2.3, doorLen, 4.6, 1.3);
    ctx.fill();

    // Dark inner door trim card facing the cabin interior
    const innerY = side > 0 ? -2.0 : 0.4;
    ctx.fillStyle = '#111827';
    ctx.fillRect(-doorLen + 1.6, innerY, doorLen - 3.2, 1.6);

    // Crisp tinted side window glass strip inset along the upper door frame
    ctx.fillStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.fillRect(-doorLen + 2.6, side > 0 ? -1.4 : 0.3, doorLen - 5.2, 1.1);

    // Subtle colour accent / police trim line along the outer door skin
    ctx.fillStyle = accentColor;
    ctx.fillRect(-doorLen + 2.2, side > 0 ? 0.9 : -1.9, doorLen - 4.4, 0.95);

    // Crisp outer door bevel outline + front hinge pin
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.roundRect(-doorLen, -2.3, doorLen, 4.6, 1.3);
    ctx.stroke();

    // Tiny wing mirror nub on front doors only
    if (!isRear) {
      ctx.fillStyle = bodyColor;
      ctx.fillRect(-3.6, side > 0 ? 1.9 : -3.4, 2.8, 1.5);
    }

    ctx.restore();
  };

  drawSingleHingedDoor(frontHingeX, -1, frontDoorLen, fl, false);
  drawSingleHingedDoor(frontHingeX, 1, frontDoorLen, fr, false);
  if (isFourDoor) {
    drawSingleHingedDoor(rearHingeX, -1, rearDoorLen, rl, true);
    drawSingleHingedDoor(rearHingeX, 1, rearDoorLen, rr, true);
  }
}

/** 2x Retina DPI baking scale for razor-sharp mobile & desktop sprites at 60fps. */
export const VEHICLE_SPRITE_DPI = 2;
const SPRITE_PAD = 18;
const MAX_CACHED_SPRITES = 220;

interface BakedVehicleSprite {
  shadowCanvas: HTMLCanvasElement;
  chassisCanvas: HTMLCanvasElement;
  cabinCanvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
}

const spriteCache = new Map<string, BakedVehicleSprite>();

/** Maps every game vehicle ID / police archetype to its distinct UK automotive visual class. */
export function resolveVehicleVisualClass(
  modelId: VehicleModelId,
  policeArchetype?: PoliceArchetype
): VehicleVisualClass {
  if (modelId === 'police') {
    if (policeArchetype === 'swat_suv') return 'armored_suv';
    if (policeArchetype === 'carrier') return 'delivery_van';
    if (policeArchetype === 'interceptor' || policeArchetype === 'tactical') return 'saloon';
    return 'hatchback';
  }
  switch (modelId) {
    case 'corsa':
    case 'fiesta_st':
    case 'gti':
    case 'a45':
    case 'ai_moped':
    case 'ai_hatchback':
    case 'parked_hatch':
      return 'hatchback';
    case 'bmw1':
    case 'm4':
    case 'huracan':
    case 'drez_coupe':
    case 'rival_car':
      return 'fastback_coupe';
    case 'rs3':
    case 'e63':
    case 'ai_saloon':
    case 'parked_saloon':
      return 'saloon';
    case 'c63':
      return 'estate';
    case 'svr':
    case 'urus':
      return 'luxury_suv';
    case 'gwagon':
      return 'armored_suv';
    case 'blackcab':
    case 'ai_blackcab':
      return 'black_cab';
    case 'transit_sport':
    case 'ai_delivery_van':
      return 'delivery_van';
    case 'ai_box_truck':
    case 'parked_lorry':
      return 'box_truck';
    case 'ai_double_decker_bus':
      return 'double_decker_bus';
    default:
      return 'saloon';
  }
}

export interface VehicleVisualProfile {
  modelId: VehicleModelId;
  visualClass: VehicleVisualClass;
  paintFinish: 'beater_oxidized' | 'gloss_metallic' | 'satin_matte' | 'fleet_commercial';
  grilleStyle:
    | 'cheap_plastic'
    | 'fiesta_hex'
    | 'jdm_mesh'
    | 'gti_red_bar'
    | 'bmw_kidney'
    | 'm4_vertical_kidney'
    | 'audi_singleframe'
    | 'amg_panamericana'
    | 'amg_twin_bar'
    | 'exec_chrome_star'
    | 'svr_honeycomb'
    | 'lambo_hex'
    | 'cab_upright_chrome'
    | 'gwagon_armored'
    | 'commercial';
  headlightStyle:
    | 'beater_asymmetric'
    | 'jdm_amber_corner'
    | 'gti_dual_u'
    | 'bmw_angel_eye'
    | 'm4_csl_yellow'
    | 'audi_led_blade'
    | 'lambo_y_led'
    | 'amg_blade'
    | 'svr_matrix'
    | 'vintage_round'
    | 'gwagon_round_led'
    | 'demon_crimson'
    | 'standard';
  spoilerStyle:
    | 'none'
    | 'hatch_box'
    | 'fiesta_split_wing'
    | 'a45_aero_wing'
    | 'm4_ducktail'
    | 'huracan_gt_wing'
    | 'drez_gt_wing'
    | 'boot_lip'
    | 'estate_lip'
    | 'suv_split'
    | 'urus_twin_aero'
    | 'van_sport_wing';
  roofStyle:
    | 'beater_peeling_whip'
    | 'fiesta_contrast_black'
    | 'transit_sport_stripes'
    | 'gti_panoramic_sunroof'
    | 'bmw_moonroof_fin'
    | 'rs3_quattro_pano'
    | 'a45_full_pano'
    | 'c63_estate_rails'
    | 'm4_carbon_weave'
    | 'svr_floating_black'
    | 'e63_exec_chrome'
    | 'urus_double_bubble'
    | 'cab_taxi_beacon'
    | 'gwagon_expedition_rack'
    | 'huracan_v10_louver'
    | 'drez_crimson_stripes'
    | 'van_ladder_rack'
    | 'standard';
  exhaustStyle:
    | 'single_rusty_crooked'
    | 'dual_right_st'
    | 'dual_rs_oval'
    | 'dual_center_v10'
    | 'dual_wide_chrome'
    | 'dual_left_m'
    | 'quad_center_m4'
    | 'quad_square_amg'
    | 'quad_round_chrome'
    | 'quad_gold_urus'
    | 'side_exit_twin'
    | 'single_standard'
    | 'none';
  beaterWeathering: boolean;
  hasFrontSplitter: boolean;
  hasCarbonBonnet: boolean;
  hasMSportSlash: boolean;
  hasHoodVents: boolean;
  hasBullbar: boolean;
  hasSteelWheels: boolean;
}

/**
 * Returns the deterministic visual-identity profile for any vehicle model so every car
 * in Crow Heath has unmistakably distinct bodywork, roof hardware, grilles, and lighting.
 */
export function getVehicleVisualProfile(
  modelId: VehicleModelId,
  policeArchetype?: PoliceArchetype
): VehicleVisualProfile {
  const visualClass = resolveVehicleVisualClass(modelId, policeArchetype);
  const isSwat = modelId === 'police' && policeArchetype === 'swat_suv';

  switch (modelId) {
    case 'corsa':
      return {
        modelId,
        visualClass,
        paintFinish: 'beater_oxidized',
        grilleStyle: 'cheap_plastic',
        headlightStyle: 'beater_asymmetric',
        spoilerStyle: 'none',
        roofStyle: 'beater_peeling_whip',
        exhaustStyle: 'single_rusty_crooked',
        beaterWeathering: true,
        hasFrontSplitter: false,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: true,
      };
    case 'fiesta_st':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'fiesta_hex',
        headlightStyle: 'amg_blade',
        spoilerStyle: 'fiesta_split_wing',
        roofStyle: 'fiesta_contrast_black',
        exhaustStyle: 'dual_right_st',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'transit_sport':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'commercial',
        headlightStyle: 'standard',
        spoilerStyle: 'van_sport_wing',
        roofStyle: 'transit_sport_stripes',
        exhaustStyle: 'dual_wide_chrome',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'rs3':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'audi_singleframe',
        headlightStyle: 'audi_led_blade',
        spoilerStyle: 'boot_lip',
        roofStyle: 'rs3_quattro_pano',
        exhaustStyle: 'dual_rs_oval',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'm4':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'm4_vertical_kidney',
        headlightStyle: 'm4_csl_yellow',
        spoilerStyle: 'm4_ducktail',
        roofStyle: 'm4_carbon_weave',
        exhaustStyle: 'quad_center_m4',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'urus':
      return {
        modelId,
        visualClass,
        paintFinish: 'satin_matte',
        grilleStyle: 'lambo_hex',
        headlightStyle: 'lambo_y_led',
        spoilerStyle: 'urus_twin_aero',
        roofStyle: 'urus_double_bubble',
        exhaustStyle: 'quad_gold_urus',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: true,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'huracan':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'lambo_hex',
        headlightStyle: 'lambo_y_led',
        spoilerStyle: 'huracan_gt_wing',
        roofStyle: 'huracan_v10_louver',
        exhaustStyle: 'dual_center_v10',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'gti':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'gti_red_bar',
        headlightStyle: 'gti_dual_u',
        spoilerStyle: 'hatch_box',
        roofStyle: 'gti_panoramic_sunroof',
        exhaustStyle: 'dual_wide_chrome',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'bmw1':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'bmw_kidney',
        headlightStyle: 'bmw_angel_eye',
        spoilerStyle: 'boot_lip',
        roofStyle: 'bmw_moonroof_fin',
        exhaustStyle: 'dual_left_m',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: true,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'a45':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'amg_panamericana',
        headlightStyle: 'amg_blade',
        spoilerStyle: 'a45_aero_wing',
        roofStyle: 'a45_full_pano',
        exhaustStyle: 'quad_round_chrome',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'c63':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'amg_twin_bar',
        headlightStyle: 'amg_blade',
        spoilerStyle: 'estate_lip',
        roofStyle: 'c63_estate_rails',
        exhaustStyle: 'quad_square_amg',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'svr':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'svr_honeycomb',
        headlightStyle: 'svr_matrix',
        spoilerStyle: 'suv_split',
        roofStyle: 'svr_floating_black',
        exhaustStyle: 'quad_round_chrome',
        beaterWeathering: false,
        hasFrontSplitter: false,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'e63':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'exec_chrome_star',
        headlightStyle: 'amg_blade',
        spoilerStyle: 'boot_lip',
        roofStyle: 'e63_exec_chrome',
        exhaustStyle: 'quad_square_amg',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'blackcab':
    case 'ai_blackcab':
      return {
        modelId,
        visualClass,
        paintFinish: 'gloss_metallic',
        grilleStyle: 'cab_upright_chrome',
        headlightStyle: 'vintage_round',
        spoilerStyle: 'none',
        roofStyle: 'cab_taxi_beacon',
        exhaustStyle: 'single_standard',
        beaterWeathering: false,
        hasFrontSplitter: false,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'gwagon':
      return {
        modelId,
        visualClass,
        paintFinish: 'satin_matte',
        grilleStyle: 'gwagon_armored',
        headlightStyle: 'gwagon_round_led',
        spoilerStyle: 'none',
        roofStyle: 'gwagon_expedition_rack',
        exhaustStyle: 'side_exit_twin',
        beaterWeathering: false,
        hasFrontSplitter: false,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: true,
        hasSteelWheels: false,
      };
    case 'drez_coupe':
      return {
        modelId,
        visualClass,
        paintFinish: 'satin_matte',
        grilleStyle: 'jdm_mesh',
        headlightStyle: 'demon_crimson',
        spoilerStyle: 'drez_gt_wing',
        roofStyle: 'drez_crimson_stripes',
        exhaustStyle: 'quad_round_chrome',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'rival_car':
      return {
        modelId,
        visualClass,
        paintFinish: 'satin_matte',
        grilleStyle: 'jdm_mesh',
        headlightStyle: 'amg_blade',
        spoilerStyle: 'boot_lip',
        roofStyle: 'bmw_moonroof_fin',
        exhaustStyle: 'dual_wide_chrome',
        beaterWeathering: false,
        hasFrontSplitter: true,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: true,
        hasBullbar: false,
        hasSteelWheels: false,
      };
    case 'ai_delivery_van':
      return {
        modelId,
        visualClass,
        paintFinish: 'fleet_commercial',
        grilleStyle: 'commercial',
        headlightStyle: 'standard',
        spoilerStyle: 'none',
        roofStyle: 'van_ladder_rack',
        exhaustStyle: 'single_standard',
        beaterWeathering: false,
        hasFrontSplitter: false,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: false,
        hasSteelWheels: true,
      };
    default:
      return {
        modelId,
        visualClass,
        paintFinish:
          visualClass === 'box_truck' || visualClass === 'double_decker_bus' || visualClass === 'delivery_van'
            ? 'fleet_commercial'
            : isSwat
            ? 'satin_matte'
            : 'gloss_metallic',
        grilleStyle: isSwat
          ? 'gwagon_armored'
          : visualClass === 'box_truck' || visualClass === 'delivery_van' || visualClass === 'double_decker_bus'
          ? 'commercial'
          : 'cheap_plastic',
        headlightStyle: isSwat ? 'gwagon_round_led' : 'standard',
        spoilerStyle: 'none',
        roofStyle: isSwat ? 'gwagon_expedition_rack' : 'standard',
        exhaustStyle:
          visualClass === 'double_decker_bus' || visualClass === 'box_truck'
            ? 'none'
            : 'single_standard',
        beaterWeathering: false,
        hasFrontSplitter: false,
        hasCarbonBonnet: false,
        hasMSportSlash: false,
        hasHoodVents: false,
        hasBullbar: isSwat,
        hasSteelWheels: modelId === 'ai_hatchback' || modelId === 'parked_hatch',
      };
  }
}

/** Deterministic sprite cache key so repeated vehicles reuse pre-rendered 2x offscreen canvases. */
export function buildVehicleSpriteCacheKey(
  opts: Pick<
    SculptedVehicleDrawOptions,
    'modelId' | 'policeArchetype' | 'length' | 'width' | 'bodyColor' | 'roofColor' | 'accentColor' | 'wrecked'
  >
): string {
  const l = Math.round(opts.length);
  const w = Math.round(opts.width);
  return [
    opts.modelId,
    opts.policeArchetype ?? '',
    l,
    w,
    opts.bodyColor.toLowerCase(),
    opts.roofColor.toLowerCase(),
    (opts.accentColor ?? '').toLowerCase(),
    opts.wrecked ? '1' : '0',
  ].join('|');
}

export function getVehicleSpriteCacheSize(): number {
  return spriteCache.size;
}

export function clearVehicleSpriteCache(): void {
  spriteCache.clear();
}

/** Computes camera-parallax 2.5D roof lift offset transformed into vehicle-local coordinates. */
export function computeVehicleLocalRoofLift(
  wx: number,
  wy: number,
  angle: number,
  height: number,
  camX: number,
  camY: number
): { ldx: number; ldy: number } {
  const radial = height * ROOF_EXTRUSION_RADIAL;
  const dx = (wx - camX) * radial + height * ROOF_EXTRUSION_TILT_X;
  const dy = (wy - camY) * radial + height * ROOF_EXTRUSION_TILT_Y;
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  return {
    ldx: dx * c - dy * s,
    ldy: dx * s + dy * c,
  };
}

/** Parses hex color and shifts lightness for smooth multi-stop metallic clearcoat gradients. */
function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Traces a sculpted automotive body contour using `bezierCurveTo` — zero boxy rectangles!
 * Features tapered aerodynamic front bumper, flared front & rear wheel-arch haunches,
 * subtle waist pinch across the doors, and class-distinctive tail geometry.
 */
export function traceSculptedBodySilhouette(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  modelId?: VehicleModelId
): void {
  ctx.beginPath();

  if (vClass === 'double_decker_bus') {
    // Sleek modern London bus: curved aerodynamic nose, flush flanks, rounded tail corners
    const noseCurve = Math.min(5.5, hh * 0.25);
    const tailCurve = Math.min(3.5, hh * 0.16);
    ctx.moveTo(-hw + tailCurve, -hh);
    ctx.bezierCurveTo(-hw * 0.4, -hh - 0.5, hw * 0.55, -hh - 0.5, hw - noseCurve * 1.4, -hh);
    ctx.bezierCurveTo(hw - 1.2, -hh, hw + 1.4, -hh * 0.58, hw + 1.6, 0);
    ctx.bezierCurveTo(hw + 1.4, hh * 0.58, hw - 1.2, hh, hw - noseCurve * 1.4, hh);
    ctx.bezierCurveTo(hw * 0.55, hh + 0.5, -hw * 0.4, hh + 0.5, -hw + tailCurve, hh);
    ctx.bezierCurveTo(-hw - 0.8, hh - 0.4, -hw - 1.0, hh * 0.45, -hw - 1.0, 0);
    ctx.bezierCurveTo(-hw - 1.0, -hh * 0.45, -hw - 0.8, -hh + 0.4, -hw + tailCurve, -hh);
    ctx.closePath();
    return;
  }

  if (vClass === 'box_truck') {
    // Heavy commercial box truck: crisp corrugated rear box + tapered forward cab
    const cabStart = hw - 31;
    const cabHalfH = hh * 0.9;
    ctx.moveTo(-hw + 2.5, -hh);
    ctx.lineTo(cabStart - 2.5, -hh);
    ctx.bezierCurveTo(cabStart - 0.5, -hh, cabStart, -cabHalfH - 1.2, cabStart + 1.5, -cabHalfH);
    ctx.bezierCurveTo(hw - 12, -cabHalfH - 0.6, hw - 4.5, -cabHalfH + 1.2, hw - 1.2, -cabHalfH + 4.8);
    ctx.bezierCurveTo(hw + 1.4, -cabHalfH * 0.35, hw + 1.4, cabHalfH * 0.35, hw - 1.2, cabHalfH - 4.8);
    ctx.bezierCurveTo(hw - 4.5, cabHalfH - 1.2, hw - 12, cabHalfH + 0.6, cabStart + 1.5, cabHalfH);
    ctx.bezierCurveTo(cabStart, cabHalfH + 1.2, cabStart - 0.5, hh, cabStart - 2.5, hh);
    ctx.lineTo(-hw + 2.5, hh);
    ctx.bezierCurveTo(-hw - 0.6, hh, -hw - 0.8, hh * 0.5, -hw - 0.8, 0);
    ctx.bezierCurveTo(-hw - 0.8, -hh * 0.5, -hw - 0.6, -hh, -hw + 2.5, -hh);
    ctx.closePath();
    return;
  }

  if (vClass === 'delivery_van') {
    // Sculpted UK panel van: short sloped tapered cab nose, subtle wheel-arch flares, squared cargo tail
    const noseTaper = hh * 0.28;
    const archFlare = 1.15;
    ctx.moveTo(-hw + 3, -hh + 1.2);
    // Rear wheel arch flare -> cargo flank -> front wheel arch flare
    ctx.bezierCurveTo(-hw * 0.72, -hh - archFlare, -hw * 0.32, -hh - archFlare * 0.6, -hw * 0.05, -hh + 0.4);
    ctx.bezierCurveTo(hw * 0.24, -hh + 0.5, hw * 0.46, -hh - archFlare, hw * 0.72, -hh + 0.4);
    // Tapered commercial nose
    ctx.bezierCurveTo(hw * 0.88, -hh + noseTaper * 0.45, hw - 1.5, -hh + noseTaper, hw + 0.8, -hh * 0.42);
    ctx.bezierCurveTo(hw + 2.2, -hh * 0.14, hw + 2.2, hh * 0.14, hw + 0.8, hh * 0.42);
    ctx.bezierCurveTo(hw - 1.5, hh - noseTaper, hw * 0.88, hh - noseTaper * 0.45, hw * 0.72, hh - 0.4);
    ctx.bezierCurveTo(hw * 0.46, hh + archFlare, hw * 0.24, hh - 0.5, -hw * 0.05, hh - 0.4);
    ctx.bezierCurveTo(-hw * 0.32, hh + archFlare * 0.6, -hw * 0.72, hh + archFlare, -hw + 3, hh - 1.2);
    // Slightly curved rear twin doors
    ctx.bezierCurveTo(-hw - 0.8, hh * 0.55, -hw - 0.8, -hh * 0.55, -hw + 3, -hh + 1.2);
    ctx.closePath();
    return;
  }

  if (vClass === 'black_cab') {
    // Classic London TX4 Hackney Carriage: dramatic narrow chrome radiator nose jutting out between huge bulbous classic wings
    const nosePinch = hh * 0.48;
    const waistIn = 2.6;
    const archOut = 2.6;
    ctx.moveTo(-hw + 4.4, -hh + 3.0);
    // Bulbous classic rear mudguard -> deeply tucked door waist -> huge round front wing -> narrow upright radiator nose
    ctx.bezierCurveTo(-hw * 0.72, -hh - archOut, -hw * 0.34, -hh - archOut * 0.65, -hw * 0.04, -hh + waistIn);
    ctx.bezierCurveTo(hw * 0.22, -hh + waistIn, hw * 0.48, -hh - archOut * 1.25, hw * 0.74, -hh + 1.0);
    ctx.bezierCurveTo(hw * 0.88, -hh + nosePinch * 0.7, hw - 0.8, -hh + nosePinch, hw + 2.4, -hh * 0.24);
    ctx.bezierCurveTo(hw + 3.4, -hh * 0.08, hw + 3.4, hh * 0.08, hw + 2.4, hh * 0.24);
    ctx.bezierCurveTo(hw - 0.8, hh - nosePinch, hw * 0.88, hh - nosePinch * 0.7, hw * 0.74, hh - 1.0);
    ctx.bezierCurveTo(hw * 0.48, hh + archOut * 1.25, hw * 0.22, hh - waistIn, -hw * 0.04, hh - waistIn);
    ctx.bezierCurveTo(-hw * 0.34, hh + archOut * 0.65, -hw * 0.72, hh + archOut, -hw + 4.4, hh - 3.0);
    ctx.bezierCurveTo(-hw - 1.2, hh * 0.5, -hw - 1.2, -hh * 0.5, -hw + 4.4, -hh + 3.0);
    ctx.closePath();
    return;
  }

  if (vClass === 'armored_suv') {
    // Brutal squared-off G-Wagon / SWAT military brick: razor-flat square corners + giant bolt-on wheel-arch flares
    const archOut = 3.2;
    const waistIn = 1.4;
    ctx.moveTo(-hw + 1.4, -hh + 0.6);
    ctx.bezierCurveTo(-hw * 0.78, -hh - archOut, -hw * 0.34, -hh - archOut, -hw * 0.16, -hh + waistIn);
    ctx.bezierCurveTo(hw * 0.1, -hh + waistIn, hw * 0.22, -hh + waistIn, hw * 0.32, -hh - archOut);
    ctx.bezierCurveTo(hw * 0.62, -hh - archOut, hw * 0.86, -hh - 0.4, hw - 0.8, -hh + 1.6);
    ctx.bezierCurveTo(hw + 0.6, -hh * 0.55, hw + 0.6, hh * 0.55, hw - 0.8, hh - 1.6);
    ctx.bezierCurveTo(hw * 0.86, hh + 0.4, hw * 0.62, hh + archOut, hw * 0.32, hh + archOut);
    ctx.bezierCurveTo(hw * 0.22, hh - waistIn, hw * 0.1, hh - waistIn, -hw * 0.16, hh - waistIn);
    ctx.bezierCurveTo(-hw * 0.34, hh + archOut, -hw * 0.78, hh + archOut, -hw + 1.4, hh - 0.6);
    ctx.bezierCurveTo(-hw - 0.3, hh * 0.55, -hw - 0.3, -hh * 0.55, -hw + 1.4, -hh + 0.6);
    ctx.closePath();
    return;
  }

  if (modelId === 'corsa') {
    // Tiny plump egg-shaped Vauxhall Corsa bubble supermini: soft rounded belly, blunt stubby nose, flat vertical hatch back
    ctx.moveTo(-hw + 2.2, -hh + 3.0);
    ctx.bezierCurveTo(-hw * 0.62, -hh + 0.6, -hw * 0.18, -hh - 0.4, hw * 0.18, -hh - 0.3);
    ctx.bezierCurveTo(hw * 0.54, -hh - 0.2, hw * 0.82, -hh + 1.4, hw - 1.4, -hh + 4.4);
    ctx.bezierCurveTo(hw + 1.6, -hh * 0.46, hw + 1.8, -hh * 0.16, hw + 1.8, 0);
    ctx.bezierCurveTo(hw + 1.8, hh * 0.16, hw + 1.6, hh * 0.46, hw - 1.4, hh - 4.4);
    ctx.bezierCurveTo(hw * 0.82, hh - 1.4, hw * 0.54, hh + 0.2, hw * 0.18, hh + 0.3);
    ctx.bezierCurveTo(-hw * 0.18, hh + 0.4, -hw * 0.62, hh - 0.6, -hw + 2.2, hh - 3.0);
    ctx.bezierCurveTo(-hw - 0.5, hh * 0.55, -hw - 0.5, -hh * 0.55, -hw + 2.2, -hh + 3.0);
    ctx.closePath();
    return;
  }

  if (modelId === 'gti') {
    // Crisp boxy German Golf GTI hot-hatch: wide squared nose, crisp parallel flanks, sharp squared rear corners
    ctx.moveTo(-hw + 1.8, -hh + 1.6);
    ctx.bezierCurveTo(-hw * 0.68, -hh - 0.6, -hw * 0.25, -hh + 0.2, hw * 0.1, -hh + 0.3);
    ctx.bezierCurveTo(hw * 0.44, -hh - 0.6, hw * 0.76, -hh - 0.4, hw - 1.8, -hh + 2.4);
    ctx.bezierCurveTo(hw + 1.2, -hh * 0.56, hw + 1.4, -hh * 0.18, hw + 1.4, 0);
    ctx.bezierCurveTo(hw + 1.4, hh * 0.18, hw + 1.2, hh * 0.56, hw - 1.8, hh - 2.4);
    ctx.bezierCurveTo(hw * 0.76, hh + 0.4, hw * 0.44, hh + 0.6, hw * 0.1, hh - 0.3);
    ctx.bezierCurveTo(-hw * 0.25, hh - 0.2, -hw * 0.68, hh + 0.6, -hw + 1.8, hh - 1.6);
    ctx.bezierCurveTo(-hw - 0.4, hh * 0.56, -hw - 0.4, -hh * 0.56, -hw + 1.8, -hh + 1.6);
    ctx.closePath();
    return;
  }

  if (modelId === 'fiesta_st') {
    // Agile modern Ford Fiesta ST-3 hot-hatch: crisp sculpted nose, tight flared front arches, compact tucked tail
    ctx.moveTo(-hw + 2.4, -hh + 2.4);
    ctx.bezierCurveTo(-hw * 0.7, -hh - 1.1, -hw * 0.28, -hh + 0.4, hw * 0.08, -hh + 0.5);
    ctx.bezierCurveTo(hw * 0.42, -hh - 1.3, hw * 0.74, -hh + 0.6, hw - 1.2, -hh + 3.8);
    ctx.bezierCurveTo(hw + 2.2, -hh * 0.46, hw + 2.6, -hh * 0.14, hw + 2.6, 0);
    ctx.bezierCurveTo(hw + 2.6, hh * 0.14, hw + 2.2, hh * 0.46, hw - 1.2, hh - 3.8);
    ctx.bezierCurveTo(hw * 0.74, hh - 0.6, hw * 0.42, hh + 1.3, hw * 0.08, hh - 0.5);
    ctx.bezierCurveTo(-hw * 0.28, hh - 0.4, -hw * 0.7, hh + 1.1, -hw + 2.4, hh - 2.4);
    ctx.bezierCurveTo(-hw - 0.6, hh * 0.5, -hw - 0.6, -hh * 0.5, -hw + 2.4, -hh + 2.4);
    ctx.closePath();
    return;
  }

  if (modelId === 'huracan') {
    // TRUE MID-ENGINE ITALIAN WEDGE SUPERCAR: razor arrowhead nose, deep side-scoop waist pinch, ultra-wide rear V10 haunches!
    ctx.moveTo(-hw + 1.8, -hh + 2.2);
    ctx.bezierCurveTo(-hw * 0.76, -hh - 2.4, -hw * 0.34, -hh - 2.2, -hw * 0.04, -hh + 2.8);
    ctx.bezierCurveTo(hw * 0.22, -hh + 2.8, hw * 0.46, -hh - 1.2, hw * 0.7, -hh + 2.0);
    ctx.bezierCurveTo(hw * 0.88, -hh + hh * 0.36, hw + 1.6, -hh * 0.36, hw + 5.6, -hh * 0.14);
    ctx.bezierCurveTo(hw + 6.4, -hh * 0.04, hw + 6.4, hh * 0.04, hw + 5.6, hh * 0.14);
    ctx.bezierCurveTo(hw + 1.6, hh * 0.36, hw * 0.88, hh - hh * 0.36, hw * 0.7, hh - 2.0);
    ctx.bezierCurveTo(hw * 0.46, hh + 1.2, hw * 0.22, hh - 2.8, -hw * 0.04, hh - 2.8);
    ctx.bezierCurveTo(-hw * 0.34, hh + 2.2, -hw * 0.76, hh + 2.4, -hw + 1.8, hh - 2.2);
    ctx.bezierCurveTo(-hw - 0.4, hh * 0.58, -hw - 0.4, -hh * 0.58, -hw + 1.8, -hh + 2.2);
    ctx.closePath();
    return;
  }

  if (modelId === 'm4' || modelId === 'drez_coupe') {
    // Ultra-wide muscular 2-door widebody coupe: flared rear haunches, deep waist sculpt, aggressive pointed nose
    const archOut = modelId === 'm4' ? 2.6 : 2.8;
    const waistIn = 2.2;
    ctx.moveTo(-hw + 3.0, -hh + hh * 0.24);
    ctx.bezierCurveTo(-hw * 0.76, -hh - archOut * 1.15, -hw * 0.34, -hh - archOut * 0.9, -hw * 0.02, -hh + waistIn);
    ctx.bezierCurveTo(hw * 0.22, -hh + waistIn, hw * 0.46, -hh - archOut * 0.9, hw * 0.72, -hh + 1.0);
    ctx.bezierCurveTo(hw * 0.88, -hh + hh * 0.26, hw + 0.8, -hh * 0.48, hw + 4.0, -hh * 0.24);
    ctx.bezierCurveTo(hw + 4.8, -hh * 0.08, hw + 4.8, hh * 0.08, hw + 4.0, hh * 0.24);
    ctx.bezierCurveTo(hw + 0.8, hh * 0.48, hw * 0.88, hh - hh * 0.26, hw * 0.72, hh - 1.0);
    ctx.bezierCurveTo(hw * 0.46, hh + archOut * 0.9, hw * 0.22, hh - waistIn, -hw * 0.02, hh - waistIn);
    ctx.bezierCurveTo(-hw * 0.34, hh + archOut * 0.9, -hw * 0.76, hh + archOut * 1.15, -hw + 3.0, hh - hh * 0.24);
    ctx.bezierCurveTo(-hw - 0.8, hh * 0.46, -hw - 0.8, -hh * 0.46, -hw + 3.0, -hh + hh * 0.24);
    ctx.closePath();
    return;
  }

  if (modelId === 'rs3') {
    // Audi RS3 Quattro Saloon: pumped Quattro blister fenders + crisp angular German nose & tucked 3-box tail
    const archOut = 2.4;
    const waistIn = 1.4;
    ctx.moveTo(-hw + 2.8, -hh + hh * 0.2);
    ctx.bezierCurveTo(-hw * 0.76, -hh - archOut, -hw * 0.36, -hh - archOut * 0.8, -hw * 0.06, -hh + waistIn);
    ctx.bezierCurveTo(hw * 0.2, -hh + waistIn, hw * 0.44, -hh - archOut, hw * 0.74, -hh + 0.4);
    ctx.bezierCurveTo(hw * 0.92, -hh + hh * 0.2, hw, -hh + hh * 0.32, hw + 2.8, -hh * 0.38);
    ctx.bezierCurveTo(hw + 3.6, -hh * 0.12, hw + 3.6, hh * 0.12, hw + 2.8, hh * 0.38);
    ctx.bezierCurveTo(hw, hh - hh * 0.32, hw * 0.92, hh - hh * 0.2, hw * 0.74, hh - 0.4);
    ctx.bezierCurveTo(hw * 0.44, hh + archOut, hw * 0.2, hh - waistIn, -hw * 0.06, hh - waistIn);
    ctx.bezierCurveTo(-hw * 0.36, hh + archOut * 0.8, -hw * 0.76, hh + archOut, -hw + 2.8, hh - hh * 0.2);
    ctx.bezierCurveTo(-hw - 0.8, hh * 0.48, -hw - 0.8, -hh * 0.48, -hw + 2.8, -hh + hh * 0.2);
    ctx.closePath();
    return;
  }

  if (modelId === 'urus') {
    // Lamborghini Urus Mansory: sharp faceted angular wedge Super-SUV (pointed exotic nose + hexagonal wheel-arch haunches!)
    const archOut = 2.9;
    const waistIn = 1.8;
    ctx.moveTo(-hw + 3.2, -hh + 3.2);
    ctx.bezierCurveTo(-hw * 0.76, -hh - archOut, -hw * 0.36, -hh - archOut * 0.8, -hw * 0.06, -hh + waistIn);
    ctx.bezierCurveTo(hw * 0.2, -hh + waistIn, hw * 0.46, -hh - archOut, hw * 0.74, -hh + 1.2);
    ctx.bezierCurveTo(hw * 0.9, -hh + 4.4, hw + 0.8, -hh * 0.46, hw + 4.2, -hh * 0.24);
    ctx.bezierCurveTo(hw + 5.0, -hh * 0.08, hw + 5.0, hh * 0.08, hw + 4.2, hh * 0.24);
    ctx.bezierCurveTo(hw + 0.8, hh * 0.46, hw * 0.9, hh - 4.4, hw * 0.74, hh - 1.2);
    ctx.bezierCurveTo(hw * 0.46, hh + archOut, hw * 0.2, hh - waistIn, -hw * 0.06, hh - waistIn);
    ctx.bezierCurveTo(-hw * 0.36, hh + archOut * 0.8, -hw * 0.76, hh + archOut, -hw + 3.2, hh - 3.2);
    ctx.bezierCurveTo(-hw - 0.9, hh * 0.48, -hw - 0.9, -hh * 0.48, -hw + 3.2, -hh + 3.2);
    ctx.closePath();
    return;
  }

  if (modelId === 'a45') {
    // Widebody blister-fender A45 AMG hyper-hatch: bulging sculpted wheel-arch blisters front & rear + wide boxy jaw
    const archOut = 2.8;
    const waistIn = 1.9;
    ctx.moveTo(-hw + 2.4, -hh + 2.2);
    ctx.bezierCurveTo(-hw * 0.76, -hh - archOut, -hw * 0.36, -hh - archOut, -hw * 0.1, -hh + waistIn);
    ctx.bezierCurveTo(hw * 0.14, -hh + waistIn, hw * 0.36, -hh - archOut, hw * 0.72, -hh - 0.2);
    ctx.bezierCurveTo(hw * 0.9, -hh + 1.8, hw - 0.4, -hh + 3.4, hw + 2.4, -hh * 0.42);
    ctx.bezierCurveTo(hw + 3.2, -hh * 0.14, hw + 3.2, hh * 0.14, hw + 2.4, hh * 0.42);
    ctx.bezierCurveTo(hw - 0.4, hh - 3.4, hw * 0.9, hh - 1.8, hw * 0.72, hh + 0.2);
    ctx.bezierCurveTo(hw * 0.36, hh + archOut, hw * 0.14, hh - waistIn, -hw * 0.1, hh - waistIn);
    ctx.bezierCurveTo(-hw * 0.36, hh + archOut, -hw * 0.76, hh + archOut, -hw + 2.4, hh - 2.2);
    ctx.bezierCurveTo(-hw - 0.8, hh * 0.52, -hw - 0.8, -hh * 0.52, -hw + 2.4, -hh + 2.2);
    ctx.closePath();
    return;
  }

  if (vClass === 'estate') {
    // C63 Long-Roof Autobahn Estate Wagon: extra-long straight flanks extending all the way to squared muscular rear tail!
    const archOut = 1.8;
    ctx.moveTo(-hw + 1.8, -hh + 1.6);
    ctx.bezierCurveTo(-hw * 0.8, -hh - archOut * 0.9, -hw * 0.35, -hh - 0.6, -hw * 0.04, -hh + 0.6);
    ctx.bezierCurveTo(hw * 0.24, -hh + 0.6, hw * 0.46, -hh - archOut, hw * 0.76, -hh + 0.6);
    ctx.bezierCurveTo(hw * 0.92, -hh + hh * 0.18, hw - 0.4, -hh + hh * 0.3, hw + 2.6, -hh * 0.34);
    ctx.bezierCurveTo(hw + 3.6, -hh * 0.1, hw + 3.6, hh * 0.1, hw + 2.6, hh * 0.34);
    ctx.bezierCurveTo(hw - 0.4, hh - hh * 0.3, hw * 0.92, hh - hh * 0.18, hw * 0.76, hh - 0.6);
    ctx.bezierCurveTo(hw * 0.46, hh + archOut, hw * 0.24, hh - 0.6, -hw * 0.04, hh - 0.6);
    ctx.bezierCurveTo(-hw * 0.35, hh + 0.6, -hw * 0.8, hh + archOut * 0.9, -hw + 1.8, hh - 1.6);
    ctx.bezierCurveTo(-hw - 0.5, hh * 0.58, -hw - 0.5, -hh * 0.58, -hw + 1.8, -hh + 1.6);
    ctx.closePath();
    return;
  }

  if (vClass === 'luxury_suv') {
    // Range Rover SVR: broad, chunky, muscular modern luxury 4x4 with wide squared shoulders
    const archOut = 1.7;
    ctx.moveTo(-hw + 2.0, -hh + 1.6);
    ctx.bezierCurveTo(-hw * 0.74, -hh - archOut, -hw * 0.3, -hh - 0.5, 0, -hh + 0.5);
    ctx.bezierCurveTo(hw * 0.3, -hh + 0.5, hw * 0.56, -hh - archOut, hw * 0.8, -hh + 0.8);
    ctx.bezierCurveTo(hw * 0.94, -hh + 2.4, hw, -hh + 3.6, hw + 2.0, -hh * 0.48);
    ctx.bezierCurveTo(hw + 2.8, -hh * 0.16, hw + 2.8, hh * 0.16, hw + 2.0, hh * 0.48);
    ctx.bezierCurveTo(hw, hh - 3.6, hw * 0.94, hh - 2.4, hw * 0.8, hh - 0.8);
    ctx.bezierCurveTo(hw * 0.56, hh + archOut, hw * 0.3, hh - 0.5, 0, hh - 0.5);
    ctx.bezierCurveTo(-hw * 0.3, hh + 0.5, -hw * 0.74, hh + archOut, -hw + 2.0, hh - 1.6);
    ctx.bezierCurveTo(-hw - 0.6, hh * 0.6, -hw - 0.6, -hh * 0.6, -hw + 2.0, -hh + 1.6);
    ctx.closePath();
    return;
  }

  // Remaining sculpted saloons, fastbacks & traffic hatches (BMW 1-Series, E63 Executive, Police, Traffic)
  const isSporty = vClass === 'fastback_coupe' || vClass === 'saloon' || vClass === 'hatchback';
  const noseTaper =
    modelId === 'bmw1'
      ? hh * 0.38
      : vClass === 'fastback_coupe'
      ? hh * 0.36
      : vClass === 'saloon'
      ? hh * 0.28
      : hh * 0.29;
  const tailTaper = vClass === 'hatchback' ? hh * 0.16 : hh * 0.22;
  const archOut = isSporty ? 1.55 : 1.35;
  const waistIn = isSporty ? 1.25 : 0.8;
  const noseTipOut = modelId === 'bmw1' ? 3.2 : 2.8;

  // Start at rear-left corner
  ctx.moveTo(-hw + 3.5, -hh + tailTaper);
  ctx.bezierCurveTo(
    -hw * 0.76,
    -hh - archOut,
    -hw * 0.34,
    -hh - archOut * 0.75,
    -hw * 0.04,
    -hh + waistIn
  );
  ctx.bezierCurveTo(
    hw * 0.22,
    -hh + waistIn,
    hw * 0.44,
    -hh - archOut,
    hw * 0.74,
    -hh + 0.5
  );
  ctx.bezierCurveTo(
    hw * 0.9,
    -hh + noseTaper * 0.48,
    hw - 0.8,
    -hh + noseTaper,
    hw + noseTipOut * 0.55,
    -hh * 0.36
  );
  ctx.bezierCurveTo(hw + noseTipOut, -hh * 0.12, hw + noseTipOut, hh * 0.12, hw + noseTipOut * 0.55, hh * 0.36);
  ctx.bezierCurveTo(
    hw - 0.8,
    hh - noseTaper,
    hw * 0.9,
    hh - noseTaper * 0.48,
    hw * 0.74,
    hh - 0.5
  );
  ctx.bezierCurveTo(
    hw * 0.44,
    hh + archOut,
    hw * 0.22,
    hh - waistIn,
    -hw * 0.04,
    hh - waistIn
  );
  ctx.bezierCurveTo(
    -hw * 0.34,
    hh + archOut * 0.75,
    -hw * 0.76,
    hh + archOut,
    -hw + 3.5,
    hh - tailTaper
  );
  ctx.bezierCurveTo(-hw - 1.1, hh * 0.5, -hw - 1.1, -hh * 0.5, -hw + 3.5, -hh + tailTaper);
  ctx.closePath();
}

/** Traces a sculpted tapered greenhouse (sloped windshields + tumblehome side windows) via bezierCurveTo. */
function traceTaperedGreenhouse(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  halfH: number,
  frontPinch: number,
  rearPinch: number
): void {
  const midX = (x0 + x1) * 0.5;
  ctx.beginPath();
  ctx.moveTo(x0 + 2, -halfH + rearPinch);
  ctx.bezierCurveTo(x0 + (x1 - x0) * 0.25, -halfH, midX, -halfH, x1 - 2.5, -halfH + frontPinch);
  ctx.bezierCurveTo(x1 + 1.6, -halfH * 0.45, x1 + 1.6, halfH * 0.45, x1 - 2.5, halfH - frontPinch);
  ctx.bezierCurveTo(midX, halfH, x0 + (x1 - x0) * 0.25, halfH, x0 + 2, halfH - rearPinch);
  ctx.bezierCurveTo(x0 - 1.2, halfH * 0.45, x0 - 1.2, -halfH * 0.45, x0 + 2, -halfH + rearPinch);
  ctx.closePath();
}

/** Traces aerodynamic side wing mirrors on slender sculpted stalks. */
function drawAeroSideMirrors(
  ctx: CanvasRenderingContext2D,
  mirrorX: number,
  hh: number,
  paintColor: string,
  isHeavy: boolean
): void {
  const stalkLen = isHeavy ? 3.2 : 2.2;
  const capW = isHeavy ? 4.8 : 5.4;
  const capH = isHeavy ? 3.6 : 3.2;

  for (const side of [-1, 1]) {
    const baseY = side * (hh - 0.6);
    const tipY = side * (hh + stalkLen);
    ctx.save();
    // Dark mirror stalk
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mirrorX + 1.4, baseY);
    ctx.lineTo(mirrorX + 0.4, tipY);
    ctx.stroke();

    // Sculpted aerodynamic mirror housing
    ctx.fillStyle = shadeHex(paintColor, 18);
    ctx.beginPath();
    ctx.moveTo(mirrorX + capW * 0.55, tipY - side * 0.6);
    ctx.bezierCurveTo(
      mirrorX + capW * 0.7,
      tipY + side * capH * 0.8,
      mirrorX - capW * 0.3,
      tipY + side * capH * 0.95,
      mirrorX - capW * 0.5,
      tipY + side * 0.4
    );
    ctx.bezierCurveTo(
      mirrorX - capW * 0.3,
      tipY - side * 0.8,
      mirrorX + capW * 0.2,
      tipY - side * 0.9,
      mirrorX + capW * 0.55,
      tipY - side * 0.6
    );
    ctx.closePath();
    ctx.fill();

    // Crisp specular edge on mirror cap
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.restore();
  }
}

/** Draws smoked automotive glass with overcast-sky diagonal reflections & subtle specular streaks. */
function fillSmokedGlassPath(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  halfH: number,
  frontPinch: number,
  rearPinch: number,
  wrecked: boolean
): void {
  traceTaperedGreenhouse(ctx, x0, x1, halfH, frontPinch, rearPinch);
  const glassGrad = ctx.createLinearGradient(x0, -halfH, x1, halfH);
  if (wrecked) {
    glassGrad.addColorStop(0, '#18181b');
    glassGrad.addColorStop(1, '#09090b');
  } else {
    glassGrad.addColorStop(0, '#182436');
    glassGrad.addColorStop(0.28, '#0b1220');
    glassGrad.addColorStop(0.62, '#132033');
    glassGrad.addColorStop(1, '#080e18');
  }
  ctx.fillStyle = glassGrad;
  ctx.fill();

  // Blacked-out window rubber trim
  ctx.strokeStyle = 'rgba(5, 8, 14, 0.88)';
  ctx.lineWidth = 1.15;
  ctx.stroke();

  if (wrecked) return;

  // Clip inside greenhouse for diagonal sky reflections
  ctx.save();
  traceTaperedGreenhouse(ctx, x0, x1, halfH, frontPinch, rearPinch);
  ctx.clip();

  // Front windshield diagonal overcast sky sheen
  const sheenGrad = ctx.createLinearGradient(x1 - 14, -halfH, x1 + 2, halfH);
  sheenGrad.addColorStop(0, 'rgba(219, 234, 254, 0.34)');
  sheenGrad.addColorStop(0.45, 'rgba(186, 212, 240, 0.06)');
  sheenGrad.addColorStop(1, 'rgba(219, 234, 254, 0.22)');
  ctx.fillStyle = sheenGrad;
  ctx.beginPath();
  ctx.moveTo(x1 - 12, -halfH - 2);
  ctx.lineTo(x1 + 2, -halfH - 2);
  ctx.lineTo(x1 - 3, halfH + 2);
  ctx.lineTo(x1 - 15, halfH + 2);
  ctx.closePath();
  ctx.fill();

  // Sharp curved glass glare streaks on front windscreen
  ctx.strokeStyle = 'rgba(241, 248, 255, 0.44)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1 - 8.5, -halfH + 2.6);
  ctx.lineTo(x1 - 3.2, -halfH * 0.22);
  ctx.moveTo(x1 - 9, halfH * 0.18);
  ctx.lineTo(x1 - 4.2, halfH - 2.8);
  ctx.stroke();

  // Subtle rear screen sky glint
  ctx.strokeStyle = 'rgba(203, 218, 236, 0.26)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(x0 + 2.5, -halfH + 3.2);
  ctx.lineTo(x0 + 6.5, -halfH * 0.12);
  ctx.moveTo(x0 + 3, halfH * 0.25);
  ctx.lineTo(x0 + 6.8, halfH - 3.2);
  ctx.stroke();

  ctx.restore();
}

/** Draws authentic UK Met Police bonnet crest badge + blue-and-yellow reflective Battenburg side checks. */
function drawMetPoliceLivery(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  policeArchetype?: PoliceArchetype
): void {
  if (policeArchetype === 'interceptor' || policeArchetype === 'swat_suv') return;

  ctx.save();
  traceSculptedBodySilhouette(ctx, hw, hh, vClass);
  ctx.clip();

  // Crisp alternating fluorescent yellow & royal blue reflective Battenburg side checks
  const sqW = vClass === 'delivery_van' ? 8.2 : 6.8;
  const startX = -hw + 5;
  const endX = hw - 9;
  const stripH = 3.9;
  let idx = 0;
  for (let bx = startX; bx < endX; bx += sqW) {
    const wCell = Math.min(sqW, endX - bx);
    // Double-row micro Battenburg look along flank edges
    ctx.fillStyle = idx % 2 === 0 ? '#facc15' : '#1d4ed8';
    ctx.fillRect(bx, -hh - 1.2, wCell, stripH);
    ctx.fillStyle = idx % 2 === 0 ? '#1d4ed8' : '#facc15';
    ctx.fillRect(bx, hh - stripH + 1.2, wCell, stripH);
    idx++;
  }

  // Bonnet police blue stripe + authentic Met crest shield on hood
  const bonnetCenterX = vClass === 'delivery_van' ? hw - 9.5 : hw - 13.5;
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(bonnetCenterX - 3.5, -hh + 5.2, 5.2, hh * 2 - 10.4);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(bonnetCenterX + 1.7, -hh + 5.2, 2.2, hh * 2 - 10.4);

  // Tiny metallic silver-and-blue Met Police crest emblem centered on bonnet
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(bonnetCenterX - 0.8, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.arc(bonnetCenterX - 0.8, 0, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(bonnetCenterX - 0.8, 0, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Rear high-visibility red & fluorescent yellow chevrons
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-hw, -hh + 4.5, 4.2, hh * 2 - 9);
  ctx.fillStyle = '#dc2626';
  for (let cy = -hh + 5.5; cy < hh - 6; cy += 4.4) {
    ctx.fillRect(-hw, cy, 3.6, 2.1);
  }

  ctx.restore();
}

/** Draws the soft multi-layered ground shadow & contact ambient occlusion onto the shadow sprite. */
function renderShadowLayer(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  modelId?: VehicleModelId
): void {
  ctx.save();
  // Soft diffused outer ambient occlusion penumbra (layered expanded silhouettes for smooth mobile blur)
  const rings: Array<{ scaleX: number; scaleY: number; alpha: number }> = [
    { scaleX: 1.09, scaleY: 1.15, alpha: 0.14 },
    { scaleX: 1.05, scaleY: 1.09, alpha: 0.22 },
    { scaleX: 1.015, scaleY: 1.03, alpha: 0.36 },
    { scaleX: 0.985, scaleY: 0.99, alpha: 0.42 },
  ];
  for (const r of rings) {
    ctx.save();
    ctx.scale(r.scaleX, r.scaleY);
    traceSculptedBodySilhouette(ctx, hw, hh, vClass, modelId);
    ctx.fillStyle = `rgba(2, 4, 9, ${r.alpha})`;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Renders the lower sculpted chassis, metallic clearcoat, model-specific grilles, trim, mirrors & UK plates. */
function renderChassisLayer(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  opts: Pick<
    SculptedVehicleDrawOptions,
    'modelId' | 'policeArchetype' | 'bodyColor' | 'roofColor' | 'accentColor' | 'wrecked'
  >
): void {
  const { modelId, policeArchetype, bodyColor, accentColor = '#38bdf8', wrecked = false } = opts;
  const length = hw * 2;
  const width = hh * 2;
  const isSwatSuv = modelId === 'police' && policeArchetype === 'swat_suv';
  const profile = getVehicleVisualProfile(modelId, policeArchetype);

  // Heavy front tubular steel bullbars + bolt-on running boards + rear spare wheel pod for G-Wagon & SWAT SUV
  if (vClass === 'armored_suv') {
    // Tubular front bullbar frame
    ctx.fillStyle = wrecked ? '#3f3f46' : isSwatSuv ? '#334155' : '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(hw - 1.5, -hh + 0.8, isSwatSuv ? 7.6 : 6.8, width - 1.6, 2.2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(hw + 1.4, -hh + 4.4, 2.6, width - 8.8);
    // Horizontal bullbar twin crash rails
    ctx.fillStyle = isSwatSuv ? '#64748b' : '#f1f5f9';
    ctx.fillRect(hw + 3.6, -hh + 3.2, 1.4, width - 6.4);
    ctx.fillRect(hw + 0.6, -hh * 0.45, 4.4, 1.6);
    ctx.fillRect(hw + 0.6, hh * 0.45 - 1.6, 4.4, 1.6);

    // Side metallic running boards
    ctx.fillStyle = isSwatSuv ? '#1e293b' : '#334155';
    ctx.fillRect(-hw * 0.46, -hh - 2.0, hw * 0.92, 2.6);
    ctx.fillRect(-hw * 0.46, hh - 0.6, hw * 0.92, 2.6);
    if (!wrecked && profile.exhaustStyle === 'side_exit_twin') {
      // Iconic G-Wagon AMG twin chrome side-exit exhaust pipes peeking cleanly past running boards!
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(-hw * 0.36, -hh - 3.6, 3.0, 2.2);
      ctx.fillRect(-hw * 0.24, -hh - 3.6, 3.0, 2.2);
      ctx.fillRect(-hw * 0.36, hh + 1.4, 3.0, 2.2);
      ctx.fillRect(-hw * 0.24, hh + 1.4, 3.0, 2.2);
    }

    // Rear-mounted spare wheel pod with brushed chrome outer ring
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.roundRect(-hw - 6.2, -9.8, 6.6, 19.6, 2.8);
    ctx.fill();
    ctx.strokeStyle = isSwatSuv ? 'rgba(148, 163, 184, 0.45)' : 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (!isSwatSuv && !wrecked) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-hw - 4.4, -6.2, 3.0, 12.4);
    }
  }

  // Aggressive carbon front splitter & aero corner canards ONLY on genuine performance models (NEVER on beater Corsa!)
  if (!wrecked && profile.hasFrontSplitter) {
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.moveTo(hw - 1.5, -hh * 0.74);
    ctx.bezierCurveTo(hw + 4.4, -hh * 0.44, hw + 4.4, hh * 0.44, hw - 1.5, hh * 0.74);
    ctx.lineTo(hw - 4.8, hh * 0.62);
    ctx.lineTo(hw - 4.8, -hh * 0.62);
    ctx.closePath();
    ctx.fill();

    // Accent lip highlight per performance model
    if (
      modelId === 'gti' ||
      modelId === 'bmw1' ||
      modelId === 'fiesta_st' ||
      modelId === 'transit_sport' ||
      modelId === 'rs3' ||
      modelId === 'urus' ||
      modelId === 'drez_coupe'
    ) {
      ctx.strokeStyle =
        modelId === 'gti'
          ? '#ef4444'
          : modelId === 'bmw1'
          ? '#38bdf8'
          : modelId === 'fiesta_st'
          ? '#a3e635'
          : modelId === 'transit_sport' || modelId === 'rs3'
          ? '#f1f5f9'
          : modelId === 'urus'
          ? '#f59e0b'
          : '#dc2626';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(hw - 0.8, -hh * 0.66);
      ctx.bezierCurveTo(hw + 3.8, -hh * 0.38, hw + 3.8, hh * 0.38, hw - 0.8, hh * 0.66);
      ctx.stroke();
    }
  }

  // Huge protruding jet-black motorsport aero front canards & skirts on Sunburst Yellow A45 AMG!
  if (modelId === 'a45' && !wrecked) {
    ctx.fillStyle = '#090c12';
    ctx.fillRect(hw - 6.6, -hh - 3.0, 7.8, 3.6);
    ctx.fillRect(hw - 6.6, hh - 0.6, 7.8, 3.6);
    ctx.fillRect(-hw * 0.48, -hh - 1.8, hw * 0.96, 2.2);
    ctx.fillRect(-hw * 0.48, hh - 0.4, hw * 0.96, 2.2);
  }

  // Extended gloss-black aero side skirts on M4, Huracan & Drez Coupe (with gold accent blades on Urus!)
  if (!wrecked && (modelId === 'm4' || modelId === 'huracan' || modelId === 'drez_coupe' || modelId === 'urus')) {
    ctx.fillStyle = modelId === 'urus' ? '#f59e0b' : '#090c12';
    ctx.fillRect(-hw * 0.46, -hh - 1.6, hw * 0.92, 2.1);
    ctx.fillRect(-hw * 0.46, hh - 0.5, hw * 0.92, 2.1);
  }

  // Classic London Black Cab full-width gleaming chrome front & rear bumpers + chrome overriders
  if (!wrecked && vClass === 'black_cab') {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(hw - 1.0, -hh * 0.72, 3.8, hh * 1.44, 1.4);
    ctx.roundRect(-hw - 2.4, -hh * 0.76, 3.4, hh * 1.52, 1.4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(hw + 1.2, -hh * 0.42, 2.2, 2.4);
    ctx.fillRect(hw + 1.2, hh * 0.42 - 2.4, 2.2, 2.4);
  }

  // === MAIN SCULPTED BODY SHELL WITH FINISH-APPROPRIATE GRADIENT ===
  const basePaint = wrecked ? '#27272a' : bodyColor;
  const paintGrad = ctx.createLinearGradient(0, -hh - 1, 0, hh + 1);
  if (wrecked) {
    paintGrad.addColorStop(0, '#303036');
    paintGrad.addColorStop(0.5, '#222227');
    paintGrad.addColorStop(1, '#141418');
  } else if (profile.paintFinish === 'beater_oxidized') {
    // Dull chalky oxidized sun-faded paint on Devon's starter Corsa (flat, weathered, low gloss!)
    paintGrad.addColorStop(0, shadeHex(basePaint, 14));
    paintGrad.addColorStop(0.45, basePaint);
    paintGrad.addColorStop(1, shadeHex(basePaint, -24));
  } else if (profile.paintFinish === 'satin_matte') {
    // Stealth satin-matte automotive wrap (A45, G-Wagon, Drez Coupe, SWAT)
    paintGrad.addColorStop(0, shadeHex(basePaint, 16));
    paintGrad.addColorStop(0.4, basePaint);
    paintGrad.addColorStop(1, shadeHex(basePaint, -18));
  } else {
    // Rich automotive metallic clearcoat: bright sky shoulder highlight -> deep satin midtone -> grounded lower flank
    paintGrad.addColorStop(0, shadeHex(basePaint, 36));
    paintGrad.addColorStop(0.18, shadeHex(basePaint, 18));
    paintGrad.addColorStop(0.46, basePaint);
    paintGrad.addColorStop(0.74, shadeHex(basePaint, -18));
    paintGrad.addColorStop(1, shadeHex(basePaint, -40));
  }

  traceSculptedBodySilhouette(ctx, hw, hh, vClass, modelId);
  ctx.fillStyle = paintGrad;
  ctx.fill();

  // Clip all chassis trim & clear-coat specular ridges cleanly inside the sculpted body
  ctx.save();
  traceSculptedBodySilhouette(ctx, hw, hh, vClass, modelId);
  ctx.clip();

  if (!wrecked) {
    // Longitudinal nose-to-tail clearcoat sheen (muted on beater/matte cars, crisp on metallic cars)
    const sheenAlpha =
      profile.paintFinish === 'beater_oxidized'
        ? 0.03
        : profile.paintFinish === 'satin_matte'
        ? 0.06
        : 0.15;
    const sheenGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
    sheenGrad.addColorStop(0, 'rgba(0, 0, 0, 0.16)');
    sheenGrad.addColorStop(0.32, `rgba(255, 255, 255, ${(sheenAlpha * 0.3).toFixed(2)})`);
    sheenGrad.addColorStop(0.72, `rgba(255, 255, 255, ${sheenAlpha.toFixed(2)})`);
    sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(-hw - 4, -hh - 4, length + 8, width + 8);

    // Sculpted automotive shoulder crease lines catching overhead skylight along both flanks
    if (!profile.beaterWeathering) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -hh + 3.1);
      ctx.bezierCurveTo(-hw * 0.2, -hh + 2.4, hw * 0.35, -hh + 2.4, hw - 7, -hh + 3.6);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, hh - 3.1);
      ctx.bezierCurveTo(-hw * 0.2, hh - 2.4, hw * 0.35, hh - 2.4, hw - 7, hh - 3.6);
      ctx.stroke();
    }

    // Subtle wheel-arch fender crease accents
    ctx.strokeStyle = profile.beaterWeathering ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.9;
    const fArchX = hw - Math.max(12, hw * 0.34);
    const rArchX = -hw + Math.max(12, hw * 0.34);
    for (const ax of [fArchX, rArchX]) {
      ctx.beginPath();
      ctx.arc(ax, -hh - 3.2, 8.2, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ax, hh + 3.2, 8.2, 1.22 * Math.PI, 1.78 * Math.PI);
      ctx.stroke();
    }
  }

  // === CLASS-SPECIFIC BODYWORK DETAILS ===
  if (vClass === 'box_truck') {
    const cabStart = hw - 31;
    if (!wrecked) {
      const cabPaint = modelId === 'parked_lorry' ? bodyColor : '#1e3a8a';
      const cabGrad = ctx.createLinearGradient(0, -hh, 0, hh);
      cabGrad.addColorStop(0, shadeHex(cabPaint, 24));
      cabGrad.addColorStop(0.5, cabPaint);
      cabGrad.addColorStop(1, shadeHex(cabPaint, -28));
      ctx.fillStyle = cabGrad;
      ctx.fillRect(cabStart, -hh - 2, 34, width + 4);
    }
    ctx.fillStyle = '#090c12';
    ctx.fillRect(cabStart - 2.4, -hh - 1, 3.2, width + 2);
    ctx.fillStyle = '#0b0f17';
    ctx.beginPath();
    ctx.roundRect(hw - 4.2, -hh * 0.56, 3.8, hh * 1.12, 1.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
    ctx.lineWidth = 0.8;
    for (let gy = -hh * 0.42; gy <= hh * 0.42; gy += 3.2) {
      ctx.beginPath();
      ctx.moveTo(hw - 3.6, gy);
      ctx.lineTo(hw - 1.2, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    for (let rx = -hw + 8; rx < cabStart - 6; rx += 9) {
      ctx.fillRect(rx, -hh, 2.2, 3.4);
      ctx.fillRect(rx, hh - 3.4, 2.2, 3.4);
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-hw, -hh + 3.2, 4.2, width - 6.4);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.lineWidth = 0.85;
    for (let sy = -hh + 5; sy < hh - 4; sy += 2.6) {
      ctx.beginPath();
      ctx.moveTo(-hw, sy);
      ctx.lineTo(-hw + 3.8, sy);
      ctx.stroke();
    }
  } else if (vClass === 'delivery_van') {
    ctx.fillStyle = '#0b0f17';
    ctx.beginPath();
    ctx.roundRect(hw - 4.4, -hh * 0.52, 4.0, hh * 1.04, 1.4);
    ctx.fill();
    ctx.fillStyle = modelId === 'transit_sport' ? '#f8fafc' : 'rgba(203, 213, 225, 0.35)';
    ctx.fillRect(hw - 3.2, -hh * 0.36, 1.3, hh * 0.72);
    if (modelId === 'transit_sport' && !wrecked) {
      // Custom Transit Sport Van: bold twin crisp white Le Mans racing stripes down the emerald bonnet & nose + black sport sills!
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hw - 20, -4.6, 22, 3.0);
      ctx.fillRect(hw - 20, 1.6, 22, 3.0);
      ctx.fillStyle = '#090c12';
      ctx.fillRect(-hw + 5, -hh + 0.6, length - 14, 2.4);
      ctx.fillRect(-hw + 5, hh - 3.0, length - 14, 2.4);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-hw + 6, -hh + 2.8, length - 16, 1.2);
      ctx.fillRect(-hw + 6, hh - 4.0, length - 16, 1.2);
    } else {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -hh + 2.2);
      ctx.lineTo(hw - 20, -hh + 2.2);
      ctx.moveTo(-hw + 5, hh - 2.2);
      ctx.lineTo(hw - 20, hh - 2.2);
      ctx.stroke();
      for (let vx = -hw + 16; vx < hw - 20; vx += 14) {
        ctx.beginPath();
        ctx.moveTo(vx, -hh + 0.5);
        ctx.lineTo(vx, -hh + 4.5);
        ctx.moveTo(vx, hh - 4.5);
        ctx.lineTo(vx, hh - 0.5);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-hw, -hh + 3.5, 2.8, width - 7);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(-hw + 4.5, 0);
    ctx.stroke();
  } else if (vClass === 'double_decker_bus') {
    ctx.fillStyle = '#111827';
    ctx.fillRect(hw - 3.6, -hh + 4, 4.5, width - 8);
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(-hw, -hh + 6, 3.6, width - 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.85;
    for (let vy = -hh + 8; vy < hh - 6; vy += 3.2) {
      ctx.beginPath();
      ctx.moveTo(-hw, vy);
      ctx.lineTo(-hw + 3.4, vy);
      ctx.stroke();
    }
  } else if (!wrecked) {
    // === PASSENGER CAR MODEL-SPECIFIC BODYWORK, BONNETS, GRILLES & TRIM ===
    const bonnetEnd =
      modelId === 'bmw1'
        ? hw * 0.2
        : vClass === 'saloon' || vClass === 'fastback_coupe' || vClass === 'estate'
        ? hw * 0.28
        : hw * 0.38;

    // 1. STARTER CORSA PROPERLY TRASHED £400 BANGER WEATHERING (mismatched blue door, grey primer wing, rust, peel & duct tape!)
    if (profile.beaterWeathering) {
      // Mismatched scrapyard matte-grey primer front-left wing/fender following the bonnet shut-line
      ctx.fillStyle = '#9ca3af';
      ctx.beginPath();
      ctx.moveTo(hw * 0.22, -hh - 2);
      ctx.lineTo(hw - 4.4, -hh - 2);
      ctx.lineTo(hw - 4.4, -hh * 0.28);
      ctx.bezierCurveTo(hw * 0.62, -hh * 0.36, hw * 0.42, -hh * 0.42, hw * 0.22, -hh * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.lineWidth = 0.95;
      ctx.stroke();

      // Mismatched scrapyard faded dark-blue replacement right passenger door!
      ctx.fillStyle = '#3b5578';
      ctx.fillRect(-hw * 0.26, hh - 6.6, hw * 0.56, 8.6);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(-hw * 0.26, hh - 6.6, hw * 0.56, 8.6);

      // Cheap unpainted dark-grey/black plastic front & rear bumpers with pale curb-scrape scuffs
      ctx.fillStyle = '#1f2329';
      ctx.fillRect(hw - 5.6, -hh - 2, 9.5, width + 4);
      ctx.fillRect(-hw - 2, -hh - 2, 6.4, width + 4);
      // Big silver duct-tape X holding the cracked front-right bumper corner together!
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(hw - 6.8, hh - 5.2);
      ctx.lineTo(hw - 2.0, hh - 1.2);
      ctx.moveTo(hw - 6.8, hh - 1.4);
      ctx.lineTo(hw - 2.0, hh - 5.0);
      ctx.stroke();

      // Sun-bleached chalky pink-white oxidized lacquer peel across the bonnet
      ctx.fillStyle = 'rgba(241, 200, 198, 0.36)';
      ctx.beginPath();
      ctx.ellipse(hw * 0.64, 1.4, 6.2, 5.4, 0.22, 0, Math.PI * 2);
      ctx.fill();

      // Bold blistering orange-brown rust patches along rear-right arch, bonnet lip & primer wing seam
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.ellipse(-hw * 0.54, hh - 2.0, 5.2, 2.3, -0.15, 0, Math.PI * 2);
      ctx.ellipse(-hw + 5.2, -hh * 0.24, 2.2, 4.2, 0.1, 0, Math.PI * 2);
      ctx.ellipse(hw - 6.6, hh * 0.2, 2.3, 3.4, -0.2, 0, Math.PI * 2);
      ctx.ellipse(hw * 0.46, -hh * 0.42, 2.6, 1.3, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.ellipse(-hw * 0.52, hh - 2.0, 2.8, 1.2, -0.15, 0, Math.PI * 2);
      ctx.ellipse(-hw + 5.1, -hh * 0.22, 1.2, 2.2, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Pale metal key-scratch streak & unpainted black plastic rub-strips
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.62)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.4, -hh + 2.6);
      ctx.lineTo(hw * 0.12, -hh + 3.8);
      ctx.stroke();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-hw * 0.44, -hh + 1.0, hw * 0.74, 1.6);
      ctx.fillRect(-hw * 0.44, hh - 2.6, hw * 0.74, 1.6);
    }

    // 2. CIVIC FULL MATTE CARBON-WEAVE BONNET + TWIN JDM NACA SCOOPS
    if (profile.hasCarbonBonnet) {
      const carbonGrad = ctx.createLinearGradient(bonnetEnd, -hh * 0.72, hw - 2, hh * 0.72);
      carbonGrad.addColorStop(0, '#181c24');
      carbonGrad.addColorStop(0.5, '#0b0e14');
      carbonGrad.addColorStop(1, '#1e2532');
      ctx.fillStyle = carbonGrad;
      ctx.beginPath();
      ctx.moveTo(bonnetEnd - 1.5, -hh * 0.72);
      ctx.lineTo(hw - 2.6, -hh * 0.56);
      ctx.bezierCurveTo(hw + 1.2, -hh * 0.24, hw + 1.2, hh * 0.24, hw - 2.6, hh * 0.56);
      ctx.lineTo(bonnetEnd - 1.5, hh * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 0.75;
      for (let cx = bonnetEnd; cx < hw - 3; cx += 3.4) {
        ctx.beginPath();
        ctx.moveTo(cx, -hh * 0.6);
        ctx.lineTo(cx + 3.2, hh * 0.6);
        ctx.stroke();
      }
      ctx.fillStyle = '#030508';
      ctx.fillRect(hw - 17.5, -hh * 0.44, 7.2, 3.0);
      ctx.fillRect(hw - 17.5, hh * 0.44 - 3.0, 7.2, 3.0);
    }

    // 3. BMW 1-SERIES BOLD FULL-LENGTH OFFSET M-SPORT TRICOLOUR RACING STRIPE DOWN THE LONG BONNET!
    if (profile.hasMSportSlash) {
      const sy = -hh * 0.44;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bonnetEnd - 4, sy, hw - bonnetEnd + 7, 2.2);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(bonnetEnd - 4, sy + 2.2, hw - bonnetEnd + 7, 2.2);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bonnetEnd - 4, sy + 4.4, hw - bonnetEnd + 7, 2.2);
    }

    // 4. DREZ MATTE-BLACK COUPE TWIN CRIMSON B-BLOCK RACING STRIPES
    if (modelId === 'drez_coupe') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-hw + 1, -4.6, length - 3, 2.8);
      ctx.fillRect(-hw + 1, 1.8, length - 3, 2.8);
      ctx.fillRect(-hw + 8, -hh + 1.1, length - 16, 1.9);
      ctx.fillRect(-hw + 8, hh - 3.0, length - 16, 1.9);
    }

    // 5. G-WAGON CHUNKY MATTE-BLACK BOLT-ON OVERFENDER ARCHES
    if (vClass === 'armored_suv') {
      ctx.fillStyle = '#07090d';
      const archPositions = [-hw * 0.56, hw * 0.48];
      for (const ax of archPositions) {
        ctx.fillRect(ax - 9.0, -hh - 3.2, 18, 5.2);
        ctx.fillRect(ax - 9.0, hh - 2.0, 18, 5.2);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.15;
      ctx.strokeRect(hw * 0.4, -hh * 0.5, hw * 0.46, hh * 1.0);
    }

    // 6. MODEL-SPECIFIC FRONT GRILLES
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.moveTo(hw - 4.4, -hh * 0.48);
    ctx.bezierCurveTo(hw + 0.5, -hh * 0.38, hw + 0.5, hh * 0.38, hw - 4.4, hh * 0.48);
    ctx.closePath();
    ctx.fill();

    if (profile.grilleStyle === 'bmw_kidney') {
      // Iconic bold chrome-ringed twin kidney grilles
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(hw - 3.8, -hh * 0.44, 3.0, hh * 0.37, 1.2);
      ctx.roundRect(hw - 3.8, hh * 0.07, 3.0, hh * 0.37, 1.2);
      ctx.stroke();
    } else if (profile.grilleStyle === 'm4_vertical_kidney') {
      // Bold aggressive gloss-black M4 Competition tall twin kidney grilles with lime-bordered dark mesh
      ctx.fillStyle = '#05070b';
      ctx.beginPath();
      ctx.roundRect(hw - 4.6, -hh * 0.38, 4.4, hh * 0.32, 1.2);
      ctx.roundRect(hw - 4.6, hh * 0.06, 4.4, hh * 0.32, 1.2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.95;
      ctx.stroke();
    } else if (profile.grilleStyle === 'audi_singleframe') {
      // Iconic Audi RS3 wide matte-black Singleframe honeycomb grille + gleaming 4-ring silver badge
      ctx.fillStyle = '#05070b';
      ctx.beginPath();
      ctx.roundRect(hw - 4.2, -hh * 0.52, 3.6, hh * 1.04, 1.4);
      ctx.fill();
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hw - 3.0, -3.6, 1.2, 7.2);
    } else if (profile.grilleStyle === 'fiesta_hex') {
      // Ford Fiesta ST wide black Aston-style hexagonal sports grille with acid-lime lower accent bar
      ctx.fillStyle = '#05070b';
      ctx.beginPath();
      ctx.roundRect(hw - 4.0, -hh * 0.54, 3.4, hh * 1.08, 1.5);
      ctx.fill();
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(hw - 1.6, -hh * 0.44, 1.2, hh * 0.88);
    } else if (profile.grilleStyle === 'lambo_hex') {
      // Lamborghini Urus / Huracan deep angular black front air intakes with gold/red badge tip
      ctx.fillStyle = '#05070b';
      ctx.fillRect(hw - 4.4, -hh * 0.56, 3.6, hh * 1.12);
      ctx.fillStyle = modelId === 'urus' ? '#f59e0b' : '#facc15';
      ctx.beginPath();
      ctx.arc(hw - 5.2, 0, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (profile.grilleStyle === 'cab_upright_chrome') {
      // Iconic tall upright gleaming chrome London Hackney radiator grille
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hw - 3.4, -hh * 0.36, 4.2, hh * 0.72);
      ctx.fillStyle = '#1e293b';
      for (let cy = -hh * 0.28; cy < hh * 0.28; cy += 2.0) {
        ctx.fillRect(hw - 2.8, cy, 2.8, 0.9);
      }
    } else if (profile.grilleStyle === 'gti_red_bar') {
      // Unmistakable bold thick red Golf GTI grille stripe extending full width into headlights!
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(hw - 4.4, -hh * 0.68, 3.2, hh * 1.36);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(hw - 2.8, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (profile.grilleStyle === 'amg_panamericana') {
      // Mercedes A45 AMG vertical-tooth chrome Panamericana grille
      ctx.fillStyle = '#f1f5f9';
      for (let gy = -hh * 0.4; gy <= hh * 0.4; gy += 2.1) {
        ctx.fillRect(hw - 3.8, gy - 0.45, 2.8, 0.95);
      }
    } else if (profile.grilleStyle === 'amg_twin_bar') {
      // C63 AMG wide chrome twin-bar grille + central star badge
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hw - 3.6, -hh * 0.44, 1.3, hh * 0.88);
      ctx.fillRect(hw - 1.9, -hh * 0.4, 1.1, hh * 0.8);
      ctx.beginPath();
      ctx.arc(hw - 2.5, 0, 2.0, 0, Math.PI * 2);
      ctx.fill();
    } else if (profile.grilleStyle === 'exec_chrome_star') {
      // E63 Executive wide gleaming chrome slatted grille + prominent silver 3-pointed bonnet emblem
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(hw - 4.0, -hh * 0.48, 1.5, hh * 0.96);
      ctx.fillRect(hw - 2.0, -hh * 0.44, 1.2, hh * 0.88);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hw - 7.4, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.65;
      ctx.stroke();
    } else if (profile.grilleStyle === 'svr_honeycomb') {
      // Range Rover SVR bold black honeycomb grille with crisp silver frame
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.62)';
      ctx.lineWidth = 1.05;
      ctx.strokeRect(hw - 4.2, -hh * 0.52, 3.4, hh * 1.04);
    } else if (profile.grilleStyle === 'cheap_plastic' && modelId === 'corsa') {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(hw - 3.6, -hh * 0.38, 2.6, hh * 0.76);
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(hw - 2.5, -hh * 0.28, 0.9, hh * 0.56);
    } else {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.36)';
      ctx.fillRect(hw - 2.8, -hh * 0.32, 1.1, hh * 0.64);
    }

    // 7. MODEL-SPECIFIC BONNET SCULPTING, POWER DOMES, GRAPHICS & HOOD VENTS
    if (!profile.beaterWeathering) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(hw - 5.2, -hh * 0.32);
      ctx.bezierCurveTo(hw * 0.65, -hh * 0.42, hw * 0.45, -hh * 0.48, bonnetEnd, -hh * 0.54);
      ctx.moveTo(hw - 5.2, hh * 0.32);
      ctx.bezierCurveTo(hw * 0.65, hh * 0.42, hw * 0.45, hh * 0.48, bonnetEnd, hh * 0.54);
      ctx.stroke();
    }

    // C63 AMG prominent dark-charcoal V8 Biturbo power-dome stripes on bright Liquid Silver bonnet!
    if (modelId === 'c63') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.fillRect(bonnetEnd + 1, -hh * 0.28, hw - bonnetEnd - 6, 2.2);
      ctx.fillRect(bonnetEnd + 1, hh * 0.28 - 2.2, hw - bonnetEnd - 6, 2.2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(hw - 6, -hh * 0.22);
      ctx.lineTo(bonnetEnd + 1.5, -hh * 0.28);
      ctx.moveTo(hw - 6, hh * 0.22);
      ctx.lineTo(bonnetEnd + 1.5, hh * 0.28);
      ctx.stroke();
    } else if (modelId === 'svr') {
      // Range Rover SVR bold jet-black center carbon power-dome stripe contrasting on Royal Cobalt Blue!
      ctx.fillStyle = '#090d16';
      ctx.fillRect(bonnetEnd - 1, -5.2, hw - bonnetEnd - 2.5, 10.4);
    } else if (modelId === 'huracan') {
      // Lamborghini Huracan V10: huge matte-black carbon side air-intake scoops behind the doors + sharp nose creases!
      ctx.fillStyle = '#070a10';
      ctx.beginPath();
      ctx.roundRect(-hw * 0.44, -hh + 0.6, hw * 0.42, 4.4, 1.2);
      ctx.roundRect(-hw * 0.44, hh - 5.0, hw * 0.42, 4.4, 1.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(hw - 3, -hh * 0.22);
      ctx.lineTo(hw * 0.54, -hh * 0.44);
      ctx.moveTo(hw - 3, hh * 0.22);
      ctx.lineTo(hw * 0.54, hh * 0.44);
      ctx.stroke();
    } else if (modelId === 'm4') {
      // BMW M4 Competition: bold twin black power-dome bonnet channels
      ctx.fillStyle = 'rgba(7, 10, 16, 0.55)';
      ctx.fillRect(bonnetEnd + 1, -hh * 0.26, hw - bonnetEnd - 7, 2.0);
      ctx.fillRect(bonnetEnd + 1, hh * 0.26 - 2.0, hw - bonnetEnd - 7, 2.0);
    } else if (vClass === 'saloon' || vClass === 'fastback_coupe') {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(hw - 6, -hh * 0.16);
      ctx.lineTo(bonnetEnd + 1, -hh * 0.24);
      ctx.moveTo(hw - 6, hh * 0.16);
      ctx.lineTo(bonnetEnd + 1, hh * 0.24);
      ctx.stroke();
    }

    // Bonnet extraction hood vents on SVR / C63 / M4 / Fiesta ST / Huracan / Drez Coupe / Rival Coupe
    if (profile.hasHoodVents && !profile.hasCarbonBonnet) {
      ctx.fillStyle = '#05080f';
      const ventW = modelId === 'svr' ? 11.8 : modelId === 'c63' || modelId === 'm4' ? 10.2 : modelId === 'fiesta_st' ? 6.4 : 8.5;
      const ventH = modelId === 'svr' ? 4.8 : modelId === 'c63' || modelId === 'm4' ? 4.0 : modelId === 'fiesta_st' ? 2.8 : 3.6;
      const ventX = modelId === 'svr' ? hw - 22 : modelId === 'fiesta_st' ? hw - 13.5 : modelId === 'huracan' ? hw - 12 : hw - 20;
      ctx.beginPath();
      ctx.roundRect(ventX, -hh * 0.62, ventW, ventH, 1.2);
      ctx.roundRect(ventX, hh * 0.62 - ventH, ventW, ventH, 1.2);
      ctx.fill();
      if (modelId === 'drez_coupe') {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else if (modelId === 'svr') {
        // Signature Range Rover SVR black front-fender side gills
        ctx.fillStyle = '#070a10';
        ctx.fillRect(hw * 0.16, -hh + 0.5, 6.2, 2.8);
        ctx.fillRect(hw * 0.16, hh - 3.3, 6.2, 2.8);
      }
    }

    // G-Wagon iconic bright amber bonnet-top corner indicator pods
    if (modelId === 'gwagon') {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(hw - 11.0, -hh + 2.4, 5.4, 3.0);
      ctx.fillRect(hw - 11.0, hh - 5.4, 5.4, 3.0);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(hw - 9.0, -hh + 3.0, 2.2, 1.8);
      ctx.fillRect(hw - 9.0, hh - 4.8, 2.2, 1.8);
    }

    // Crisp bonnet & boot panel shut-lines
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(bonnetEnd, -hh + 2.2);
    ctx.lineTo(bonnetEnd, hh - 2.2);
    if (vClass === 'saloon' || vClass === 'fastback_coupe') {
      ctx.moveTo(-hw * 0.64, -hh + 3);
      ctx.lineTo(-hw * 0.64, hh - 3);
    }
    ctx.stroke();

    // High-contrast side stripes, racing stripes & chrome beltline trim per model
    if (modelId === 'a45') {
      // Sunburst Yellow A45 AMG: bold jet-black center racing stripe down the bonnet + thick black side skirts!
      ctx.fillStyle = '#090c12';
      ctx.fillRect(bonnetEnd - 2, -4.6, hw - bonnetEnd + 1, 9.2);
      ctx.fillRect(-hw + 4, -hh + 0.8, length - 10, 2.6);
      ctx.fillRect(-hw + 4, hh - 3.4, length - 10, 2.6);
    } else if (modelId === 'fiesta_st') {
      // Nitrous Cyan Fiesta ST-3: bold acid-lime side-skirt pin-stripes + thin black ST rally bonnet twin stripes
      ctx.fillStyle = '#090c12';
      ctx.fillRect(bonnetEnd + 1, -3.4, hw - bonnetEnd - 5, 1.6);
      ctx.fillRect(bonnetEnd + 1, 1.8, hw - bonnetEnd - 5, 1.6);
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(-hw + 6, -hh + 1.0, length - 14, 1.8);
      ctx.fillRect(-hw + 6, hh - 2.8, length - 14, 1.8);
    } else if (modelId === 'rs3') {
      // Sunset Orange Audi RS3: crisp matte-black Quattro side blades
      ctx.fillStyle = '#090c12';
      ctx.fillRect(-hw + 7, -hh + 0.9, length - 16, 2.3);
      ctx.fillRect(-hw + 7, hh - 3.2, length - 16, 2.3);
    } else if (modelId === 'm4') {
      // Acid Lime BMW M4: deep gloss-black carbon rocker blades + side-vent gill ticks
      ctx.fillStyle = '#090c12';
      ctx.fillRect(-hw + 6, -hh + 0.8, length - 14, 2.4);
      ctx.fillRect(-hw + 6, hh - 3.2, length - 14, 2.4);
      ctx.fillRect(hw * 0.24, -hh + 2.4, 5.2, 2.0);
      ctx.fillRect(hw * 0.24, hh - 4.4, 5.2, 2.0);
    } else if (modelId === 'urus') {
      // Royal Purple Lamborghini Urus: gleaming gold-bronze lower side accents + gold hood trim border
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-hw + 8, -hh + 1.2, length - 18, 2.1);
      ctx.fillRect(-hw + 8, hh - 3.3, length - 18, 2.1);
    } else if (modelId === 'gti') {
      // Alpine White Golf GTI: crisp red-and-black side rocker stripes along both flanks!
      ctx.fillStyle = '#111827';
      ctx.fillRect(-hw + 8, -hh + 0.8, length - 16, 2.2);
      ctx.fillRect(-hw + 8, hh - 3.0, length - 16, 2.2);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-hw + 8, -hh + 2.6, length - 16, 1.6);
      ctx.fillRect(-hw + 8, hh - 4.2, length - 16, 1.6);
    } else if (modelId === 'e63') {
      // Obsidian Black E63 Executive Saloon: gleaming bright silver-chrome side beltline strips along both flanks!
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-hw + 8, -hh + 1.4, length - 18, 1.8);
      ctx.fillRect(-hw + 8, hh - 3.2, length - 18, 1.8);
    } else if (modelId === 'rival_car') {
      ctx.fillStyle = accentColor;
      ctx.fillRect(-hw + 8, -hh + 1.4, length - 18, 2.0);
      ctx.fillRect(-hw + 8, hh - 3.4, length - 18, 2.0);
    }

    // Recessed dark rear diffuser valance (with vertical strakes on A45 / C63 / SVR)
    if (!profile.beaterWeathering) {
      ctx.fillStyle = 'rgba(8, 11, 17, 0.72)';
      ctx.fillRect(-hw, -hh * 0.7, 3.6, hh * 1.4);
      if (modelId === 'a45' || modelId === 'c63' || modelId === 'svr') {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        for (const fy of [-6, -2, 2, 6]) {
          ctx.fillRect(-hw, fy, 3.2, 0.9);
        }
      }
    }

    // Subtle carbon boot-lid lip spoiler on E63 / BMW1 / Rival Car (Civic & Drez get full raised GT wings on cabin layer!)
    if (profile.spoilerStyle === 'boot_lip') {
      ctx.fillStyle = '#090d14';
      ctx.beginPath();
      ctx.roundRect(-hw + 1.6, -hh * 0.74, 3.4, hh * 1.48, 1.1);
      ctx.fill();
      if (modelId === 'e63') {
        // Gleaming bright silver-chrome executive boot-lid trim bar across the wide rear deck
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(-hw + 6.2, -hh * 0.62, 1.9, hh * 1.24);
      }
    }

    // White Hackney Carriage licence plate badge beside rear yellow plate on London Black Cab
    if (vClass === 'black_cab') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-hw - 0.6, 5.4, 1.8, 3.4);
    }
  }

  // Met Police Battenburg & Bonnet Crest Livery
  if (modelId === 'police' && !wrecked) {
    drawMetPoliceLivery(ctx, hw, hh, vClass, policeArchetype);
  }

  ctx.restore(); // end body clip

  // Subtle metallic clearcoat outer bevel highlight (zero thick black cartoon outlines!)
  traceSculptedBodySilhouette(ctx, hw, hh, vClass, modelId);
  ctx.strokeStyle = wrecked
    ? 'rgba(255,255,255,0.06)'
    : profile.beaterWeathering
    ? 'rgba(0, 0, 0, 0.35)'
    : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // === MODEL-DISTINCT REAR EXHAUST CONFIGURATIONS ===
  if (!wrecked && profile.exhaustStyle !== 'none' && profile.exhaustStyle !== 'side_exit_twin') {
    if (profile.exhaustStyle === 'single_rusty_crooked') {
      // Corsa: slightly crooked rusty bean-can single exhaust on rear-right
      ctx.save();
      ctx.translate(-hw - 1.2, hh - 7.8);
      ctx.rotate(0.14);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.4, -1.3, 3.2, 2.6);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-1.4, -0.7, 0.9, 1.4);
      ctx.restore();
    } else if (profile.exhaustStyle === 'dual_right_st') {
      // Ford Fiesta ST-3: twin close-set right-side chrome ST pipes
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-hw - 1.8, hh - 8.2, 2.4, 2.0);
      ctx.fillRect(-hw - 1.8, hh - 5.6, 2.4, 2.0);
    } else if (profile.exhaustStyle === 'dual_rs_oval') {
      // Audi RS3 Quattro: signature HUGE twin oval chrome RS exhaust cannons!
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.roundRect(-hw - 2.4, -hh + 4.4, 3.4, 4.4, 1.6);
      ctx.roundRect(-hw - 2.4, hh - 8.8, 3.4, 4.4, 1.6);
      ctx.fill();
      ctx.fillStyle = '#090c12';
      ctx.fillRect(-hw - 2.0, -hh + 5.2, 1.5, 2.8);
      ctx.fillRect(-hw - 2.0, hh - 8.0, 1.5, 2.8);
    } else if (profile.exhaustStyle === 'dual_center_v10') {
      // Lamborghini Huracan V10: high-mounted central twin titanium supercar cannons!
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(-hw - 2.2, -5.0, 3.2, 3.6, 1.4);
      ctx.roundRect(-hw - 2.2, 1.4, 3.2, 3.6, 1.4);
      ctx.fill();
    } else if (profile.exhaustStyle === 'quad_center_m4') {
      // BMW M4 Competition: signature clustered quad center-set black-chrome pipes
      ctx.fillStyle = '#cbd5e1';
      for (const ey of [-6.0, -3.0, 1.2, 4.2]) {
        ctx.fillRect(-hw - 2.0, ey, 2.6, 2.0);
      }
    } else if (profile.exhaustStyle === 'quad_gold_urus') {
      // Lamborghini Urus Mansory: gleaming gold-bronze quad exhaust tips!
      ctx.fillStyle = '#f59e0b';
      for (const ey of [-hh + 5.0, -hh + 8.0, hh - 8.0, hh - 5.0]) {
        ctx.beginPath();
        ctx.roundRect(-hw - 2.0, ey - 1.2, 2.8, 2.4, 1.0);
        ctx.fill();
      }
    } else if (profile.exhaustStyle === 'quad_square_amg') {
      // C63 / E63 AMG: wide quad square chrome AMG exhaust tips
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-hw - 2.0, -hh + 4.4, 2.8, 2.4);
      ctx.fillRect(-hw - 2.0, -hh + 7.4, 2.8, 2.4);
      ctx.fillRect(-hw - 2.0, hh - 9.8, 2.8, 2.4);
      ctx.fillRect(-hw - 2.0, hh - 6.8, 2.8, 2.4);
    } else if (profile.exhaustStyle === 'quad_round_chrome') {
      // SVR / A45 / Drez: quad round performance exhausts
      ctx.fillStyle = modelId === 'drez_coupe' ? '#64748b' : '#cbd5e1';
      for (const ey of [-hh + 5.4, -hh + 8.1, hh - 8.1, hh - 5.4]) {
        ctx.beginPath();
        ctx.roundRect(-hw - 1.8, ey - 1.1, 2.6, 2.2, 1.0);
        ctx.fill();
      }
    } else if (profile.exhaustStyle === 'dual_left_m') {
      // BMW 1-Series: classic twin close-set left-side M-Sport pipes
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-hw - 1.8, -hh + 5.4, 2.5, 2.0);
      ctx.fillRect(-hw - 1.8, -hh + 8.0, 2.5, 2.0);
    } else if (profile.exhaustStyle === 'dual_wide_chrome') {
      // Golf GTI / Transit Sport / Rival: widely spaced dual bright chrome tips
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-hw - 1.8, -hh + 5.6, 2.6, 2.6);
      ctx.fillRect(-hw - 1.8, hh - 8.2, 2.6, 2.6);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-hw - 1.4, hh - 8.4, 2.2, 2.4);
    }
  }

  // Aerodynamic side wing mirrors (not on buses; Corsa gets mismatched cheap black plastic + duct tape!)
  if (vClass !== 'double_decker_bus') {
    const mirrorX =
      vClass === 'box_truck'
        ? hw - 10
        : vClass === 'delivery_van'
        ? hw - 17
        : modelId === 'huracan'
        ? hw * 0.36
        : modelId === 'bmw1'
        ? hw * 0.14
        : vClass === 'saloon' || vClass === 'fastback_coupe' || vClass === 'estate'
        ? hw * 0.22
        : hw * 0.28;
    const mirrorColor =
      modelId === 'gti'
        ? '#ef4444'
        : modelId === 'bmw1'
        ? '#38bdf8'
        : modelId === 'urus'
        ? '#f59e0b'
        : modelId === 'transit_sport'
        ? '#f8fafc'
        : modelId === 'rs3' || modelId === 'e63' || vClass === 'black_cab'
        ? '#e2e8f0'
        : profile.beaterWeathering ||
          modelId === 'fiesta_st' ||
          modelId === 'a45' ||
          modelId === 'm4' ||
          modelId === 'svr' ||
          modelId === 'huracan' ||
          isSwatSuv
        ? '#0b0f17'
        : basePaint;
    drawAeroSideMirrors(
      ctx,
      mirrorX,
      vClass === 'box_truck' ? hh * 0.88 : hh,
      mirrorColor,
      vClass === 'box_truck' || vClass === 'delivery_van'
    );
    // Silver duct-tape wrap holding the Corsa's right wing mirror together!
    if (profile.beaterWeathering && !wrecked) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(mirrorX - 0.8, hh + 1.4, 2.4, 3.2);
    }
  }

  // Tiny authentic UK white front & yellow rear number plates + model-shaped headlight/taillight housings
  if (!wrecked) {
    const hlY = vClass === 'box_truck' ? hh * 0.64 : hh * 0.62;
    if (profile.headlightStyle === 'vintage_round' || profile.headlightStyle === 'gwagon_round_led') {
      // Round vintage Black Cab or G-Wagon circular headlight pods
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hw - 2.4, side * hlY, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
        ctx.beginPath();
        ctx.arc(hw - 2.0, side * hlY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (profile.headlightStyle === 'beater_asymmetric') {
      // Corsa: normal halogen left lens, cloudy oxidized yellowed right lens with silver duct-tape strip!
      ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
      ctx.beginPath();
      ctx.roundRect(hw - 4.4, -hlY - 2.2, 3.8, 4.6, 1.4);
      ctx.fill();
      // Right headlight cloudy yellowed plastic + diagonal duct tape
      ctx.fillStyle = 'rgba(180, 165, 115, 0.62)';
      ctx.beginPath();
      ctx.roundRect(hw - 4.4, hlY - 2.4, 3.8, 4.6, 1.4);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(hw - 4.2, hlY - 2.0);
      ctx.lineTo(hw - 1.0, hlY + 1.8);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(203, 218, 236, 0.58)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hw - 4.8, side * (hlY - 2.6));
        ctx.bezierCurveTo(hw - 1.2, side * (hlY - 2.4), hw + 0.4, side * (hlY + 1.4), hw - 2.4, side * (hlY + 2.8));
        ctx.lineTo(hw - 5.2, side * (hlY + 1.6));
        ctx.closePath();
        ctx.fill();
      }
      // JDM Amber corner marker blocks on Civic
      if (profile.headlightStyle === 'jdm_amber_corner') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(hw - 5.6, -hh + 1.8, 3.2, 2.2);
        ctx.fillRect(hw - 5.6, hh - 4.0, 3.2, 2.2);
      }
    }

    // Sleek recessed rear LED tail light bar housings
    const tlY = hh * 0.64;
    ctx.fillStyle = '#5c0c12';
    ctx.beginPath();
    ctx.roundRect(-hw + 0.1, -tlY - 2.8, 2.8, 6.2, 1.0);
    ctx.roundRect(-hw + 0.1, tlY - 3.4, 2.8, 6.2, 1.0);
    ctx.fill();

    // UK Front White Number Plate + micro lettering line (slightly crooked on starter Corsa!)
    ctx.save();
    if (profile.beaterWeathering) {
      ctx.translate(hw + 0.2, 0);
      ctx.rotate(0.09);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(-0.7, -4.4, 1.8, 8.8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-0.1, -3.1, 0.7, 6.2);
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hw - 0.5, -4.4, 1.8, 8.8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(hw + 0.1, -3.1, 0.7, 6.2);
    }
    ctx.restore();

    // UK Rear Yellow Number Plate + micro lettering line
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-hw - 1.1, -4.4, 1.8, 8.8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-hw - 0.6, -3.1, 0.7, 6.2);
  }
}

/**
 * Renders the elevated 2.5D cabin, sloped smoked-glass windshields, dark A/B/C pillars,
 * metallic clear-coat roof, roof spoilers, amber TAXI sign, bus HVAC pods & lightbar housing.
 */
function renderCabinLayer(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  vClass: VehicleVisualClass,
  opts: Pick<
    SculptedVehicleDrawOptions,
    'modelId' | 'policeArchetype' | 'bodyColor' | 'roofColor' | 'accentColor' | 'wrecked'
  >
): void {
  const { modelId, policeArchetype, roofColor, wrecked = false } = opts;
  const length = hw * 2;
  const width = hh * 2;
  const isSwatSuv = modelId === 'police' && policeArchetype === 'swat_suv';

  // === 1. RED LONDON DOUBLE-DECKER BUS UPPER DECK & ROOF HVAC ===
  if (vClass === 'double_decker_bus') {
    if (wrecked) {
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -hh + 2, length - 4, width - 4, 4);
      ctx.fill();
      return;
    }

    // Upper deck body side shell showing illuminated warm passenger window rows along both flanks
    ctx.fillStyle = '#991b1b';
    traceSculptedBodySilhouette(ctx, hw - 0.6, hh - 0.6, 'double_decker_bus');
    ctx.fill();

    // Upper-deck window rows along both sides (clean dark frames + subtle warm interior glass)
    for (const side of [-1, 1]) {
      const wy = side < 0 ? -hh + 1.2 : hh - 4.2;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-hw + 9, wy, length - 19, 3.0);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
      for (let wx = -hw + 11; wx < hw - 14; wx += 11.5) {
        ctx.fillRect(wx, wy + 0.5, 8.2, 2.0);
      }
    }

    // Wrap-around smoked upper front windscreen
    fillSmokedGlassPath(ctx, hw - 12, hw - 2.2, hh - 3.6, 2.6, 0.8, false);

    // Metallic red upper roof cap
    const roofGrad = ctx.createLinearGradient(0, -hh + 3.5, 0, hh - 3.5);
    roofGrad.addColorStop(0, '#f87171');
    roofGrad.addColorStop(0.24, '#ef4444');
    roofGrad.addColorStop(0.65, '#dc2626');
    roofGrad.addColorStop(1, '#991b1b');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.roundRect(-hw + 3.5, -hh + 3.8, length - 14, width - 7.6, 4.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Twin roof HVAC air-conditioning units + emergency escape hatches
    for (const podX of [-hw + 18, hw - 44]) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.roundRect(podX + 1.5, -hh + 8.5, 20, width - 16, 2.5);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(podX, -hh + 7.5, 19.5, width - 15, 2.5);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(podX + 3, -hh + 10, 13.5, width - 20);
      // HVAC louver slats
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.85;
      for (let lx = podX + 5; lx < podX + 16; lx += 2.6) {
        ctx.beginPath();
        ctx.moveTo(lx, -hh + 10.5);
        ctx.lineTo(lx, hh - 10.5);
        ctx.stroke();
      }
    }

    // Illuminated amber front route destination blind
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.roundRect(hw - 6.8, -hh + 7.5, 4.4, width - 15, 1.4);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(hw - 5.6, -hh + 9, 2.2, width - 18);
    return;
  }

  // === 2. HEAVY BOX TRUCK (SEPARATE CAB WINDSHIELD + CORRUGATED CARGO ROOF) ===
  if (vClass === 'box_truck') {
    const cabStart = hw - 31;
    // Detailed panoramic cab windshield
    fillSmokedGlassPath(ctx, hw - 16.5, hw - 4.2, hh * 0.78, 3.2, 1.2, wrecked);

    // Cab metallic roof panel
    const cabRoofGrad = ctx.createLinearGradient(0, -hh * 0.72, 0, hh * 0.72);
    cabRoofGrad.addColorStop(0, wrecked ? '#3f3f46' : '#3b82f6');
    cabRoofGrad.addColorStop(1, wrecked ? '#27272a' : '#1e3a8a');
    ctx.fillStyle = modelId === 'parked_lorry' && !wrecked ? shadeHex(roofColor, 8) : cabRoofGrad;
    ctx.beginPath();
    ctx.roundRect(cabStart + 1.5, -hh * 0.74, 15.5, hh * 1.48, 2.8);
    ctx.fill();

    // Tall corrugated cargo box roof with metallic corner rails & structural ribs
    const boxLen = length - 35;
    const boxGrad = ctx.createLinearGradient(0, -hh + 2, 0, hh - 2);
    boxGrad.addColorStop(0, wrecked ? '#3f3f46' : shadeHex(roofColor, 20));
    boxGrad.addColorStop(0.5, wrecked ? '#27272a' : roofColor);
    boxGrad.addColorStop(1, wrecked ? '#18181b' : shadeHex(roofColor, -22));
    ctx.fillStyle = boxGrad;
    ctx.beginPath();
    ctx.roundRect(-hw + 1.8, -hh + 2.2, boxLen, width - 4.4, 2.2);
    ctx.fill();

    // Corrugated roof cross-ribs + translucent daylight skylight strip
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1.05;
    for (let rx = -hw + 10; rx < -hw + boxLen - 4; rx += 10.5) {
      ctx.beginPath();
      ctx.moveTo(rx, -hh + 3.2);
      ctx.lineTo(rx, hh - 3.2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-hw + 2.8, -hh + 3.2, boxLen - 2, width - 6.4);
    return;
  }

  // === 3. WHITE DELIVERY VAN & MET POLICE CARRIER VAN ===
  if (vClass === 'delivery_van') {
    // Detailed wrap-around cab windshield
    fillSmokedGlassPath(ctx, hw - 23.5, hw - 7.5, hh - 3.2, 4.2, 1.4, wrecked);

    // Dark A-pillars framing the windshield
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hw - 19, -hh + 4.4);
    ctx.lineTo(hw - 9.2, -hh + 6.8);
    ctx.moveTo(hw - 19, hh - 4.4);
    ctx.lineTo(hw - 9.2, hh - 6.8);
    ctx.stroke();

    // Raised corrugated van roof panel
    const rPaint = wrecked ? '#3f3f46' : roofColor;
    const roofGrad = ctx.createLinearGradient(0, -hh + 4, 0, hh - 4);
    roofGrad.addColorStop(0, shadeHex(rPaint, 22));
    roofGrad.addColorStop(0.45, rPaint);
    roofGrad.addColorStop(1, shadeHex(rPaint, -20));
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.roundRect(-hw + 3.2, -hh + 4.2, length - 23.5, width - 8.4, 3.2);
    ctx.fill();

    // Stamped longitudinal & transverse van roof stiffening ribs
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
    ctx.lineWidth = 0.95;
    for (let rx = -hw + 12; rx < hw - 24; rx += 10.5) {
      ctx.beginPath();
      ctx.moveTo(rx, -hh + 6);
      ctx.lineTo(rx, hh - 6);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Met Police Carrier roof ID stripe + LED lightbar OR Custom Transit Sport stripes & rear wing OR Builder's Ladder Rack
    if (modelId === 'police' && !wrecked) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-hw + 10, -hh + 7.5, 16, width - 15);
      drawPoliceLightbarHousing(ctx, hw - 24, 0, Math.min(width - 12, 24));
    } else if (modelId === 'transit_sport' && !wrecked) {
      // Custom Transit Sport Van: bold twin crisp white Le Mans racing stripes down the emerald van roof + black sport roof wing!
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-hw + 4.4, -4.6, length - 25.5, 3.0);
      ctx.fillRect(-hw + 4.4, 1.6, length - 25.5, 3.0);
      // Matte-black twin-bar sport roof cross-rails
      ctx.strokeStyle = '#090c12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-hw + 12, -hh + 4.8);
      ctx.lineTo(hw - 24, -hh + 4.8);
      ctx.moveTo(-hw + 12, hh - 4.8);
      ctx.lineTo(hw - 24, hh - 4.8);
      ctx.stroke();
      // Chunky matte-black MS-RT rear roof sport spoiler
      ctx.fillStyle = '#090c12';
      ctx.beginPath();
      ctx.roundRect(-hw + 0.6, -hh + 2.6, 5.2, width - 5.2, 1.4);
      ctx.fill();
    } else if (modelId === 'ai_delivery_van' && !wrecked) {
      const rc = roofColor.toLowerCase();
      if (rc === '#b91c1c' || rc === '#dc2626') {
        // Iconic Pillar-Box Red Royal Mail Van: yellow crest strip & bold ROYAL MAIL roof lettering
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-hw + 6, -hh + 4.2, length - 28, 2.2);
        ctx.fillRect(-hw + 6, hh - 6.4, length - 28, 2.2);
        ctx.save();
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 6.5px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ROYAL MAIL', -4, 0.4);
        ctx.restore();
      } else {
        // Classic UK white builder's Transit van aluminum roof bars & strapped ladder!
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        for (const barX of [-hw + 10, -hw * 0.25, hw - 26]) {
          ctx.beginPath();
          ctx.moveTo(barX, -hh + 5.0);
          ctx.lineTo(barX, hh - 5.0);
          ctx.stroke();
        }
        // Aluminum ladder rails strapped on left roof side
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-hw + 6, -hh + 7.2);
        ctx.lineTo(hw - 22, -hh + 7.2);
        ctx.moveTo(-hw + 6, -hh + 12.0);
        ctx.lineTo(hw - 22, -hh + 12.0);
        for (let rx = -hw + 9; rx < hw - 23; rx += 5.5) {
          ctx.moveTo(rx, -hh + 7.2);
          ctx.lineTo(rx, -hh + 12.0);
        }
        ctx.stroke();
      }
    }
    return;
  }

  // === 4. PASSENGER CARS: HATCHBACK, FASTBACK COUPE, SALOON, ESTATE, SUV, BLACK CAB ===
  const profile = getVehicleVisualProfile(modelId, policeArchetype);
  let gStart: number;
  let gEnd: number;
  let roofStart: number;
  let roofEnd: number;
  let roofHalfH: number;
  let frontGlassPinch = 3.2;
  let rearGlassPinch = 2.6;

  if (vClass === 'hatchback') {
    if (modelId === 'corsa') {
      // Tiny plump economy supermini greenhouse: stubby short bonnet, bubble cabin
      gStart = -hw + 4.4;
      gEnd = hw * 0.5;
      roofStart = -hw + 9.2;
      roofEnd = hw * 0.24;
      roofHalfH = hh - 5.0;
      frontGlassPinch = 3.2;
      rearGlassPinch = 2.4;
    } else if (modelId === 'gti') {
      // Crisp squared Alpine White hot-hatch greenhouse
      gStart = -hw + 5.2;
      gEnd = hw * 0.42;
      roofStart = -hw + 9.8;
      roofEnd = hw * 0.16;
      roofHalfH = hh - 4.8;
      frontGlassPinch = 2.8;
      rearGlassPinch = 2.0;
    } else {
      gStart = -hw + 6.2;
      gEnd = hw * 0.42;
      roofStart = -hw + 11.0;
      roofEnd = hw * 0.14;
      roofHalfH = hh - 5.4;
      frontGlassPinch = 3.4;
      rearGlassPinch = 2.6;
    }
  } else if (vClass === 'fastback_coupe') {
    if (modelId === 'bmw1') {
      // Dramatic cab-backward RWD BMW 1-Series shooting-brake / shortback with unmistakably long bonnet!
      gStart = -hw + 6.4;
      gEnd = hw * 0.16;
      roofStart = -hw + 12.2;
      roofEnd = -hw * 0.06;
      roofHalfH = hh - 5.4;
      frontGlassPinch = 3.4;
      rearGlassPinch = 2.6;
    } else if (modelId === 'huracan') {
      // TRUE CAB-FORWARD MID-ENGINE LAMBORGHINI HURACAN V10: forward cockpit leaving huge rear V10 engine bay!
      gStart = -hw * 0.14;
      gEnd = hw * 0.56;
      roofStart = -hw * 0.04;
      roofEnd = hw * 0.24;
      roofHalfH = hh - 6.4;
      frontGlassPinch = 4.6;
      rearGlassPinch = 2.4;
    } else {
      // Sleek widebody M4 / Drez fastback coupe
      gStart = -hw + 12.0;
      gEnd = hw * 0.32;
      roofStart = -hw + 19.6;
      roofEnd = hw * 0.06;
      roofHalfH = hh - 5.9;
      frontGlassPinch = 4.2;
      rearGlassPinch = 3.6;
    }
  } else if (vClass === 'saloon') {
    if (modelId === 'rs3') {
      // Audi RS3 compact muscular Quattro saloon
      gStart = -hw + 13.5;
      gEnd = hw * 0.34;
      roofStart = -hw + 20.0;
      roofEnd = hw * 0.1;
      roofHalfH = hh - 5.4;
      frontGlassPinch = 3.4;
      rearGlassPinch = 2.8;
    } else {
      // Executive 3-box notchback saloon (massive unmistakable flat rear boot deck behind rear glass!)
      gStart = -hw + 17.5;
      gEnd = hw * 0.34;
      roofStart = -hw + 24.5;
      roofEnd = hw * 0.1;
      roofHalfH = hh - 5.6;
      frontGlassPinch = 3.6;
      rearGlassPinch = 3.0;
    }
  } else if (vClass === 'estate') {
    // C63 Extra-Long Autobahn Estate Wagon: full-length greenhouse stretching right to the rear bumper!
    gStart = -hw + 3.5;
    gEnd = hw * 0.32;
    roofStart = -hw + 6.5;
    roofEnd = hw * 0.1;
    roofHalfH = hh - 4.8;
    frontGlassPinch = 3.2;
    rearGlassPinch = 1.8;
  } else if (vClass === 'luxury_suv') {
    if (modelId === 'urus') {
      // Lamborghini Urus coupe-sloped exotic Super-SUV greenhouse
      gStart = -hw + 8.6;
      gEnd = hw * 0.3;
      roofStart = -hw + 13.8;
      roofEnd = hw * 0.08;
      roofHalfH = hh - 6.0;
      frontGlassPinch = 3.8;
      rearGlassPinch = 3.2;
    } else {
      // Range Rover SVR: commanding full-length floating piano-black upper deck
      gStart = -hw + 5.0;
      gEnd = hw * 0.34;
      roofStart = -hw + 8.6;
      roofEnd = hw * 0.12;
      roofHalfH = hh - 5.0;
      frontGlassPinch = 3.0;
      rearGlassPinch = 2.0;
    }
  } else if (vClass === 'black_cab') {
    // Tall upright vintage Hackney cab roof
    gStart = -hw + 7.8;
    gEnd = hw * 0.4;
    roofStart = -hw + 11.4;
    roofEnd = hw * 0.24;
    roofHalfH = hh - 4.8;
    frontGlassPinch = 2.6;
    rearGlassPinch = 2.2;
  } else {
    // armored_suv (G-Wagon & 5★ SWAT SUV): huge square military cabin
    gStart = -hw + 4.8;
    gEnd = hw * 0.38;
    roofStart = -hw + 7.6;
    roofEnd = hw * 0.22;
    roofHalfH = hh - 4.4;
    frontGlassPinch = 1.4;
    rearGlassPinch = 1.2;
  }

  const gHalfH = hh - 3.6;

  // Smoked-glass greenhouse (sloped front windscreen, side windows, sloping rear glass)
  fillSmokedGlassPath(ctx, gStart, gEnd, gHalfH, frontGlassPinch, rearGlassPinch, wrecked);

  // Gleaming bright silver-chrome window-frame surround on E63 Executive & Black Cab!
  if ((profile.roofStyle === 'e63_exec_chrome' || vClass === 'black_cab') && !wrecked) {
    traceTaperedGreenhouse(ctx, gStart, gEnd, gHalfH, frontGlassPinch, rearGlassPinch);
    ctx.strokeStyle = profile.roofStyle === 'e63_exec_chrome' ? 'rgba(241, 245, 249, 0.92)' : 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = profile.roofStyle === 'e63_exec_chrome' ? 1.55 : 1.15;
    ctx.stroke();
  }

  // Diagonal white spiderweb windscreen crack on Devon's trashed starter Corsa!
  if (profile.beaterWeathering && !wrecked) {
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(gEnd - 1.2, 2.2);
    ctx.lineTo(roofEnd + 1.0, 5.4);
    ctx.moveTo(gEnd - 2.6, 3.8);
    ctx.lineTo(roofEnd + 2.4, 1.4);
    ctx.moveTo(gEnd - 3.2, 3.2);
    ctx.lineTo(gEnd - 5.2, 6.2);
    ctx.stroke();
  }

  // Crisp A / B / C roof pillars connecting beltline cleanly to elevated roof crown
  const pillarColor =
    vClass === 'luxury_suv' ||
    modelId === 'fiesta_st' ||
    modelId === 'a45' ||
    modelId === 'gti' ||
    modelId === 'rs3' ||
    modelId === 'm4' ||
    modelId === 'huracan' ||
    isSwatSuv
      ? '#070a10'
      : shadeHex(roofColor, -34);
  ctx.strokeStyle = wrecked ? '#18181b' : pillarColor;
  ctx.lineWidth = vClass === 'luxury_suv' ? 2.6 : 2.0;
  ctx.lineCap = 'round';
  const midPillarX = (roofStart + roofEnd) * 0.52;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(gEnd - 1.5, side * (gHalfH - frontGlassPinch * 0.55));
    ctx.lineTo(roofEnd - 1.5, side * (roofHalfH - 1.4));
    ctx.moveTo(midPillarX, side * (gHalfH - 0.5));
    ctx.lineTo(midPillarX, side * (roofHalfH - 0.5));
    ctx.moveTo(gStart + 1.8, side * (gHalfH - rearGlassPinch * 0.55));
    ctx.lineTo(roofStart + 1.5, side * (roofHalfH - 1.2));
    ctx.stroke();
  }

  // Sculpted roof panel (contrast black/carbon roofs on SVR, Fiesta ST, RS3, A45, M4, Urus, Huracan)
  const rPaint = wrecked
    ? '#3f3f46'
    : profile.roofStyle === 'svr_floating_black' ||
      modelId === 'fiesta_st' ||
      modelId === 'rs3' ||
      modelId === 'a45' ||
      modelId === 'm4' ||
      modelId === 'urus' ||
      modelId === 'huracan'
    ? '#080c14'
    : roofColor;
  const roofGrad = ctx.createLinearGradient(0, -roofHalfH, 0, roofHalfH);
  if (wrecked) {
    roofGrad.addColorStop(0, '#3f3f46');
    roofGrad.addColorStop(1, '#27272a');
  } else if (profile.paintFinish === 'beater_oxidized') {
    roofGrad.addColorStop(0, shadeHex(rPaint, 14));
    roofGrad.addColorStop(0.55, rPaint);
    roofGrad.addColorStop(1, shadeHex(rPaint, -18));
  } else {
    roofGrad.addColorStop(0, shadeHex(rPaint, 32));
    roofGrad.addColorStop(0.32, shadeHex(rPaint, 10));
    roofGrad.addColorStop(0.68, rPaint);
    roofGrad.addColorStop(1, shadeHex(rPaint, -26));
  }

  traceTaperedGreenhouse(
    ctx,
    roofStart,
    roofEnd,
    roofHalfH,
    vClass === 'armored_suv' ? 0.8 : 2.0,
    vClass === 'armored_suv' ? 0.8 : 1.8
  );
  ctx.fillStyle = roofGrad;
  ctx.fill();
  ctx.strokeStyle = wrecked ? 'rgba(255,255,255,0.06)' : 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  if (wrecked) return;

  // === MODEL-SPECIFIC ROOF HARDWARE, SUNROOFS, WEATHERING & SPOILERS ===
  const roofLen = roofEnd - roofStart;

  if (profile.roofStyle === 'beater_peeling_whip') {
    // Starter Corsa: HUGE chalky sun-peeled clearcoat patches covering half the roof + crooked rear wiper + crooked whip aerial!
    ctx.fillStyle = 'rgba(241, 212, 210, 0.56)';
    ctx.beginPath();
    ctx.ellipse(roofStart + roofLen * 0.45, -1.8, 7.0, 4.4, 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(226, 220, 220, 0.42)';
    ctx.beginPath();
    ctx.ellipse(roofStart + roofLen * 0.68, 2.8, 4.6, 2.8, -0.35, 0, Math.PI * 2);
    ctx.fill();
    // Crooked black rear window wiper resting askew on the hatch glass
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(gStart + 1.0, 0.4);
    ctx.lineTo(gStart + 4.4, -5.2);
    ctx.stroke();
    // Long crooked black rubber roof whip aerial sticking diagonally back
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(roofEnd - 2.6, 0);
    ctx.lineTo(roofEnd - 13.0, -2.0);
    ctx.stroke();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(roofEnd - 2.6, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.roofStyle === 'fiesta_contrast_black') {
    // Ford Fiesta ST-3: gloss-black contrast roof with acid-lime edge pinstripes + chunky black ST split rear wing!
    ctx.fillStyle = '#a3e635';
    ctx.fillRect(roofStart + 1.4, -roofHalfH + 1.2, roofLen - 2.8, 1.2);
    ctx.fillRect(roofStart + 1.4, roofHalfH - 2.4, roofLen - 2.8, 1.2);
    ctx.fillStyle = '#070a10';
    ctx.beginPath();
    ctx.roundRect(roofStart - 4.4, -roofHalfH - 1.6, 5.2, roofHalfH * 2 + 3.2, 1.4);
    ctx.fill();
    ctx.fillStyle = '#a3e635';
    ctx.fillRect(roofStart - 4.4, -roofHalfH - 1.6, 5.2, 1.5);
    ctx.fillRect(roofStart - 4.4, roofHalfH + 0.1, 5.2, 1.5);
  } else if (profile.roofStyle === 'gti_panoramic_sunroof') {
    // Alpine White Golf GTI: massive jet-black panoramic sunroof contrasting against crisp white roof + chunky red-tipped spoiler!
    ctx.fillStyle = '#060a12';
    ctx.beginPath();
    ctx.roundRect(roofStart + roofLen * 0.18, -roofHalfH + 1.2, roofLen * 0.68, roofHalfH * 2 - 2.4, 2.0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // Boxy black hot-hatch rear spoiler with bright red side end-caps
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.roundRect(roofStart - 4.4, -roofHalfH - 1.8, 5.4, roofHalfH * 2 + 3.6, 1.4);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(roofStart - 4.4, -roofHalfH - 1.8, 5.4, 1.8);
    ctx.fillRect(roofStart - 4.4, roofHalfH, 5.4, 1.8);
  } else if (profile.roofStyle === 'rs3_quattro_pano') {
    // Sunset Orange Audi RS3 Quattro: sleek black panoramic glass roof + brushed-silver rim + sharp shark-fin!
    ctx.fillStyle = '#050810';
    ctx.beginPath();
    ctx.roundRect(roofStart + 1.6, -roofHalfH + 1.2, roofLen - 3.2, roofHalfH * 2 - 2.4, 2.0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(roofStart + 2.4, 0);
    ctx.lineTo(roofStart + 7.2, -1.5);
    ctx.lineTo(roofStart + 7.2, 1.5);
    ctx.closePath();
    ctx.fill();
  } else if (profile.roofStyle === 'm4_carbon_weave') {
    // Acid Lime BMW M4 Competition: exposed diagonal carbon-weave roof + twin carbon strakes + M-Performance ducktail!
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 0.75;
    for (let cx = roofStart + 2; cx < roofEnd - 2; cx += 3.0) {
      ctx.beginPath();
      ctx.moveTo(cx, -roofHalfH + 1.5);
      ctx.lineTo(cx + 2.6, roofHalfH - 1.5);
      ctx.stroke();
    }
    // Signature BMW M4 double-channel carbon roof strakes
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(roofStart + 2.0, -roofHalfH * 0.45, roofLen - 4.0, 1.2);
    ctx.fillRect(roofStart + 2.0, roofHalfH * 0.45 - 1.2, roofLen - 4.0, 1.2);
    // Bold gloss-black M-Performance rear ducktail spoiler
    ctx.fillStyle = '#070a10';
    ctx.beginPath();
    ctx.roundRect(-hw + 1.0, -hh * 0.82, 4.4, hh * 1.64, 1.2);
    ctx.fill();
  } else if (profile.roofStyle === 'urus_double_bubble') {
    // Royal Purple Lamborghini Urus Mansory: sleek glossy black coupe-SUV roof with gold edge pinstripe + twin-tier aero wings!
    ctx.fillStyle = '#050810';
    ctx.beginPath();
    ctx.roundRect(roofStart + 2.0, -roofHalfH + 1.4, roofLen - 4.0, roofHalfH * 2 - 2.8, 2.0);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.05;
    ctx.stroke();
    // Upper roof aero spoiler + lower rear-deck carbon wing with gold tips
    ctx.fillStyle = '#070a10';
    ctx.beginPath();
    ctx.roundRect(roofStart - 4.2, -roofHalfH - 1.2, 4.8, roofHalfH * 2 + 2.4, 1.2);
    ctx.roundRect(-hw + 1.2, -hh * 0.78, 3.8, hh * 1.56, 1.1);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(roofStart - 4.2, -roofHalfH - 1.2, 4.8, 1.6);
    ctx.fillRect(roofStart - 4.2, roofHalfH - 0.4, 4.8, 1.6);
  } else if (profile.roofStyle === 'huracan_v10_louver') {
    // LAMBORGHINI HURACAN V10: UNMISTAKABLE EXPOSED BLACK SLATTED REAR V10 ENGINE BAY + MASSIVE CARBON GT WING!
    // Dark tapered engine-bay deck directly behind the cab-forward cockpit
    ctx.fillStyle = '#070a10';
    ctx.beginPath();
    ctx.moveTo(gStart + 1.0, -hh * 0.56);
    ctx.lineTo(-hw + 5.8, -hh * 0.42);
    ctx.lineTo(-hw + 5.8, hh * 0.42);
    ctx.lineTo(gStart + 1.0, hh * 0.56);
    ctx.closePath();
    ctx.fill();
    // Gleaming twin silver-titanium V10 intake plenum rails peeking inside the rear engine bay!
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-hw + 9.2, -5.0, gStart - (-hw + 11.4), 2.8);
    ctx.fillRect(-hw + 9.2, 2.2, gStart - (-hw + 11.4), 2.8);
    // Horizontal matte-black Lamborghini hex louvers across the glass engine deck
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    for (let lx = -hw + 8.5; lx < gStart - 1.0; lx += 3.8) {
      ctx.beginPath();
      ctx.moveTo(lx, -hh * 0.46);
      ctx.lineTo(lx, hh * 0.46);
      ctx.stroke();
    }
    // Massive full-width carbon motorsport GT wing with Rosso red endplates!
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-hw + 2.4, -hh * 0.42, 4.8, 2.0);
    ctx.fillRect(-hw + 2.4, hh * 0.42 - 2.0, 4.8, 2.0);
    ctx.fillStyle = '#070a10';
    ctx.beginPath();
    ctx.roundRect(-hw - 1.8, -hh - 0.6, 6.2, width + 1.2, 1.4);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-hw - 1.8, -hh - 0.6, 6.2, 2.8);
    ctx.fillRect(-hw - 1.8, hh - 2.2, 6.2, 2.8);
  } else if (profile.roofStyle === 'a45_full_pano') {
    // Sunburst Yellow Mercedes A45 AMG: full jet-black glass roof + massive full-width black motorsport GT wing with bright yellow endplates!
    ctx.fillStyle = '#05080f';
    ctx.beginPath();
    ctx.roundRect(roofStart + 1.4, -roofHalfH + 1.0, roofLen - 2.8, roofHalfH * 2 - 2.0, 2.0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    // Massive wide carbon motorsport rear wing + twin pylon brackets + bright yellow endplates
    ctx.fillStyle = '#090c12';
    ctx.fillRect(roofStart - 4.8, -roofHalfH * 0.56, 5.4, 1.9);
    ctx.fillRect(roofStart - 4.8, roofHalfH * 0.56 - 1.9, 5.4, 1.9);
    ctx.beginPath();
    ctx.roundRect(-hw - 1.6, -hh - 0.6, 6.4, width + 1.2, 1.4);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-hw - 1.6, -hh - 0.6, 6.4, 2.8);
    ctx.fillRect(-hw - 1.6, hh - 2.2, 6.4, 2.8);
  } else if (profile.roofStyle === 'bmw_moonroof_fin') {
    // BMW 1-Series / Rival: dark tinted moonroof + continuing offset M-Sport tricolour stripe across roof + sharp shark-fin!
    ctx.fillStyle = '#09101c';
    ctx.beginPath();
    ctx.roundRect(roofStart + roofLen * 0.24, -roofHalfH + 2.0, roofLen * 0.54, roofHalfH * 2 - 4.0, 2.0);
    ctx.fill();
    if (modelId === 'bmw1') {
      const rsy = -roofHalfH + 1.2;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(roofStart + 1.0, rsy, roofLen - 2.0, 1.7);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(roofStart + 1.0, rsy + 1.7, roofLen - 2.0, 1.7);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(roofStart + 1.0, rsy + 3.4, roofLen - 2.0, 1.7);
    }
    ctx.fillStyle = '#0b0f17';
    ctx.beginPath();
    ctx.moveTo(roofStart + 2.2, 0);
    ctx.lineTo(roofStart + 7.4, -1.5);
    ctx.lineTo(roofStart + 7.4, 1.5);
    ctx.closePath();
    ctx.fill();
  } else if (profile.roofStyle === 'e63_exec_chrome') {
    // E63 Executive Saloon: smoked executive panoramic sunroof with bright silver chrome frame + shark-fin
    ctx.fillStyle = '#060c18';
    ctx.beginPath();
    ctx.roundRect(roofStart + roofLen * 0.18, -roofHalfH + 1.6, roofLen * 0.64, roofHalfH * 2 - 3.2, 2.0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.56)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(roofStart + 2.0, 0);
    ctx.lineTo(roofStart + 6.8, -1.4);
    ctx.lineTo(roofStart + 6.8, 1.4);
    ctx.closePath();
    ctx.fill();
  } else if (profile.roofStyle === 'c63_estate_rails') {
    // Liquid Silver C63 Extra-Long Estate: huge split dual-panel black panoramic roof + thick gleaming brushed-silver roof rails!
    ctx.fillStyle = '#060c17';
    ctx.beginPath();
    ctx.roundRect(roofStart + 3.2, -roofHalfH + 2.0, roofLen * 0.45, roofHalfH * 2 - 4.0, 1.8);
    ctx.roundRect(roofStart + roofLen * 0.52, -roofHalfH + 2.0, roofLen * 0.4, roofHalfH * 2 - 4.0, 1.8);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(roofStart + 1.2, -roofHalfH + 0.6);
    ctx.lineTo(roofEnd - 1.2, -roofHalfH + 0.6);
    ctx.moveTo(roofStart + 1.2, roofHalfH - 0.6);
    ctx.lineTo(roofEnd - 1.2, roofHalfH - 0.6);
    ctx.stroke();
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.roundRect(roofStart - 3.6, -roofHalfH - 0.8, 4.4, roofHalfH * 2 + 1.6, 1.2);
    ctx.fill();
  } else if (profile.roofStyle === 'svr_floating_black') {
    // Royal Cobalt-Blue Range Rover Sport SVR: full piano-black floating contrast roof with crisp sky-blue glass rim!
    ctx.fillStyle = '#050810';
    ctx.beginPath();
    ctx.roundRect(roofStart + 2.0, -roofHalfH + 1.0, roofLen - 4.0, roofHalfH * 2 - 2.0, 2.0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.45)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.roundRect(roofStart - 4.0, -roofHalfH - 0.8, 4.8, roofHalfH * 2 + 1.6, 1.2);
    ctx.fill();
  } else if (profile.roofStyle === 'cab_taxi_beacon') {
    // Classic London Black Cab: BIG prominent illuminated golden-amber "TAXI" roof dome beacon at front brow!
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(roofEnd - 6.4, -9.8, 8.2, 19.6, 2.4);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(roofEnd - 5.2, -8.4, 5.8, 16.8, 1.8);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(roofEnd - 3.6, -6.6, 2.4, 13.2);
    // Stylized dark "TAXI" letter ticks across the amber beacon
    ctx.fillStyle = '#1e293b';
    for (const ty of [-4.6, -1.8, 1.0, 3.8]) {
      ctx.fillRect(roofEnd - 3.1, ty, 1.4, 1.5);
    }
  } else if (profile.roofStyle === 'gwagon_expedition_rack') {
    // G-Wagon / SWAT: heavy gleaming tubular expedition roof rack + 4 bright white LED off-road spotlight pods + tactical cargo box!
    ctx.strokeStyle = isSwatSuv ? '#64748b' : '#cbd5e1';
    ctx.lineWidth = isSwatSuv ? 2.0 : 2.1;
    ctx.strokeRect(roofStart + 1.8, -roofHalfH + 1.2, roofLen - 3.6, roofHalfH * 2 - 2.4);
    ctx.beginPath();
    ctx.moveTo(roofStart + roofLen * 0.34, -roofHalfH + 1.2);
    ctx.lineTo(roofStart + roofLen * 0.34, roofHalfH - 1.2);
    ctx.moveTo(roofStart + roofLen * 0.68, -roofHalfH + 1.2);
    ctx.lineTo(roofStart + roofLen * 0.68, roofHalfH - 1.2);
    ctx.stroke();
    if (!isSwatSuv) {
      // Tactical matte-olive expedition roof cargo box on rear-left of rack
      ctx.fillStyle = '#365314';
      ctx.beginPath();
      ctx.roundRect(roofStart + 3.6, -roofHalfH + 3.0, roofLen * 0.44, roofHalfH * 0.78, 1.6);
      ctx.fill();
      ctx.strokeStyle = '#1a2e05';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // 4 bright white forward-facing roof LED off-road spotlight pods
      for (const py of [-8.8, -3.0, 3.0, 8.8]) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(roofEnd - 2.2, py - 1.8, 3.4, 3.6);
        ctx.fillStyle = '#f0f9ff';
        ctx.fillRect(roofEnd + 0.4, py - 1.3, 1.4, 2.6);
      }
    }
  } else if (profile.roofStyle === 'drez_crimson_stripes') {
    // Drez's Matte-Black Boss Coupe: twin crimson stripes over the roof + wide carbon GT wing with crimson endplates!
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(roofStart + 0.8, -3.8, roofLen - 1.6, 2.4);
    ctx.fillRect(roofStart + 0.8, 1.4, roofLen - 1.6, 2.4);
    ctx.fillStyle = '#090c12';
    ctx.beginPath();
    ctx.roundRect(-hw - 1.2, -hh - 0.2, 5.8, width + 0.4, 1.4);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-hw - 1.2, -hh - 0.2, 5.8, 2.4);
    ctx.fillRect(-hw - 1.2, hh - 2.2, 5.8, 2.4);
  }

  // Met Police & SWAT aerodynamic roof LED lightbar housing (unmarked interceptor uses stealth dash lights)
  if (modelId === 'police' && policeArchetype !== 'interceptor') {
    const barX = isSwatSuv ? roofEnd - 4.5 : (roofStart + roofEnd) * 0.52;
    drawPoliceLightbarHousing(ctx, barX, 0, Math.min(roofHalfH * 1.9, 22));
  }
}

/** Draws the low-profile aerodynamic Met Police LED lightbar housing on the roof sprite. */
function drawPoliceLightbarHousing(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  barH: number
): void {
  ctx.fillStyle = '#090d14';
  ctx.beginPath();
  ctx.roundRect(bx - 3.4, by - barH * 0.5, 6.8, barH, 2.2);
  ctx.fill();
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(bx - 2.3, by - barH * 0.5 + 1.3, 4.6, barH * 0.42);
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(bx - 2.3, by + 0.9, 4.6, barH * 0.42);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(bx - 1.6, by - 1.2, 3.2, 2.4);
}

/** Creates and bakes a 2x-DPI multi-layer offscreen sprite set for a vehicle configuration. */
function getOrBakeVehicleSprite(
  opts: Pick<
    SculptedVehicleDrawOptions,
    'modelId' | 'policeArchetype' | 'length' | 'width' | 'bodyColor' | 'roofColor' | 'accentColor' | 'wrecked'
  >,
  vClass: VehicleVisualClass
): BakedVehicleSprite | null {
  if (typeof document === 'undefined') return null;

  const key = buildVehicleSpriteCacheKey(opts);
  const cached = spriteCache.get(key);
  if (cached) return cached;

  if (spriteCache.size >= MAX_CACHED_SPRITES) {
    const firstKey = spriteCache.keys().next().value;
    if (firstKey !== undefined) spriteCache.delete(firstKey);
  }

  const logicalW = Math.ceil(opts.length + SPRITE_PAD * 2);
  const logicalH = Math.ceil(opts.width + SPRITE_PAD * 2);
  const pixelW = logicalW * VEHICLE_SPRITE_DPI;
  const pixelH = logicalH * VEHICLE_SPRITE_DPI;
  const hw = opts.length * 0.5;
  const hh = opts.width * 0.5;

  const makeLayer = (drawFn: (lctx: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = pixelW;
    canvas.height = pixelH;
    const lctx = canvas.getContext('2d');
    if (lctx) {
      lctx.scale(VEHICLE_SPRITE_DPI, VEHICLE_SPRITE_DPI);
      lctx.translate(logicalW * 0.5, logicalH * 0.5);
      drawFn(lctx);
    }
    return canvas;
  };

  const baked: BakedVehicleSprite = {
    shadowCanvas: makeLayer((lctx) => renderShadowLayer(lctx, hw, hh, vClass, opts.modelId)),
    chassisCanvas: makeLayer((lctx) => renderChassisLayer(lctx, hw, hh, vClass, opts)),
    cabinCanvas: makeLayer((lctx) => renderCabinLayer(lctx, hw, hh, vClass, opts)),
    logicalW,
    logicalH,
  };

  spriteCache.set(key, baked);
  return baked;
}

/**
 * Pre-renders high-DPI 2x vector sprites at game startup for all 10 WHIPZ player cars,
 * all Met Police / SWAT units, and the common South London traffic & parked vehicle fleet
 * so gameplay runs at a locked 60fps via `ctx.drawImage`.
 */
export function prewarmVehicleSprites(): number {
  if (typeof document === 'undefined') return 0;

  // 1. All 10 WHIPZ Dealership vehicles
  for (const spec of Object.values(VEHICLES)) {
    const vClass = resolveVehicleVisualClass(spec.id);
    getOrBakeVehicleSprite(
      {
        modelId: spec.id,
        length: spec.length,
        width: spec.width,
        bodyColor: spec.bodyColor,
        roofColor: spec.roofColor,
        accentColor: spec.accentColor,
        wrecked: false,
      },
      vClass
    );
  }

  // 2. All 5 Met Police & 5★ Armored SWAT SUV archetypes
  const policeConfigs: Array<{
    archetype: PoliceArchetype;
    length: number;
    width: number;
    bodyColor: string;
    roofColor: string;
  }> = [
    { archetype: 'panda', length: 62, width: 34, bodyColor: '#e2e8f0', roofColor: '#f8fafc' },
    { archetype: 'interceptor', length: 66, width: 36, bodyColor: '#1e293b', roofColor: '#0f172a' },
    { archetype: 'carrier', length: 84, width: 46, bodyColor: '#e2e8f0', roofColor: '#f8fafc' },
    { archetype: 'tactical', length: 73, width: 41, bodyColor: '#cbd5e1', roofColor: '#e2e8f0' },
    { archetype: 'swat_suv', length: 84, width: 46, bodyColor: '#0f1218', roofColor: '#0a0d12' },
  ];
  for (const pc of policeConfigs) {
    getOrBakeVehicleSprite(
      {
        modelId: 'police',
        policeArchetype: pc.archetype,
        length: pc.length,
        width: pc.width,
        bodyColor: pc.bodyColor,
        roofColor: pc.roofColor,
        accentColor: '#38bdf8',
        wrecked: false,
      },
      resolveVehicleVisualClass('police', pc.archetype)
    );
  }

  // 3. Common civilian traffic classes (hatchbacks, saloons, black cab, delivery van, box truck, London bus)
  const commonTraffic: Array<{
    modelId: VehicleModelId;
    length: number;
    width: number;
    bodyColor: string;
    roofColor: string;
  }> = [
    { modelId: 'ai_hatchback', length: 58, width: 32, bodyColor: '#64748b', roofColor: '#94a3b8' },
    { modelId: 'ai_hatchback', length: 58, width: 32, bodyColor: '#dc2626', roofColor: '#ef4444' },
    { modelId: 'ai_saloon', length: 66, width: 35, bodyColor: '#334155', roofColor: '#475569' },
    { modelId: 'ai_blackcab', length: 64, width: 35, bodyColor: '#111827', roofColor: '#1f2937' },
    { modelId: 'ai_delivery_van', length: 74, width: 38, bodyColor: '#e2e8f0', roofColor: '#f8fafc' },
    { modelId: 'ai_box_truck', length: 94, width: 44, bodyColor: '#cbd5e1', roofColor: '#f1f5f9' },
    { modelId: 'ai_double_decker_bus', length: 106, width: 42, bodyColor: '#dc2626', roofColor: '#ef4444' },
    { modelId: 'rival_car', length: 66, width: 35, bodyColor: '#111318', roofColor: '#1f232c' },
  ];
  for (const ct of commonTraffic) {
    getOrBakeVehicleSprite(
      {
        ...ct,
        accentColor: ct.modelId === 'rival_car' ? '#dc2626' : '#38bdf8',
        wrecked: false,
      },
      resolveVehicleVisualClass(ct.modelId)
    );
  }

  return spriteCache.size;
}

/** Draws 4 realistic rubber tires inside dark wheel arches with alloy rim glint & live steering front wheels. */
function drawArticulatedWheels(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  steerAngle: number,
  isHeavy: boolean,
  hasSteelWheels = false
): void {
  const wheelLen = isHeavy ? Math.min(18, hw * 0.28) : Math.max(10.5, Math.min(15.5, hw * 0.36));
  const wheelThick = isHeavy ? 4.8 : 4.2;
  const frontX = hw - wheelLen * 0.5 - Math.max(6.8, hw * 0.2);
  const rearX = -hw + wheelLen * 0.5 + Math.max(6.8, hw * 0.2);

  const drawSingleWheel = (cx: number, cy: number, steer: number, topSide: boolean) => {
    ctx.save();
    ctx.translate(cx, cy);
    if (steer !== 0) {
      ctx.rotate(steer);
    }
    ctx.fillStyle = 'rgba(4, 6, 10, 0.72)';
    ctx.beginPath();
    ctx.roundRect(-wheelLen * 0.55, -wheelThick * 0.65, wheelLen * 1.1, wheelThick * 1.3, 2);
    ctx.fill();

    ctx.fillStyle = '#111419';
    ctx.beginPath();
    ctx.roundRect(-wheelLen * 0.5, -wheelThick * 0.5, wheelLen, wheelThick, 1.8);
    ctx.fill();

    // Steelie dull dark hubs on starter Corsa/commuters vs bright alloy glint on upgraded WHIPZ cars
    ctx.fillStyle = hasSteelWheels ? 'rgba(90, 98, 110, 0.42)' : 'rgba(206, 218, 234, 0.65)';
    ctx.fillRect(
      -wheelLen * 0.28,
      topSide ? -wheelThick * 0.5 : wheelThick * 0.5 - 1.1,
      wheelLen * 0.56,
      1.1
    );
    ctx.restore();
  };

  drawSingleWheel(rearX, -hh - 0.5, 0, true);
  drawSingleWheel(rearX, hh + 0.5, 0, false);

  if (isHeavy && hw > 44) {
    drawSingleWheel(-hw * 0.12, -hh - 0.5, 0, true);
    drawSingleWheel(-hw * 0.12, hh + 0.5, 0, false);
  }

  const clampedSteer = Math.max(-0.46, Math.min(0.46, steerAngle));
  drawSingleWheel(frontX, -hh - 0.5, clampedSteer, true);
  drawSingleWheel(frontX, hh + 0.5, clampedSteer, false);
}

/**
 * High-DPI 2.5D vehicle renderer:
 * - Draws pre-baked 2x-DPI sculpted `bezierCurveTo` shadow, chassis & elevated cabin (`+3px` screen Y offset)
 *   via ultra-fast `ctx.drawImage`
 * - Layers live turning front wheels, crisp white/ice-blue LED projector headlights, glowing red LED tail/brake
 *   light bars, blinking amber hazards, glowing TAXI roof sign, and flashing Met Police LED lightbars on top!
 */
export function drawSculptedVehicle25D(
  ctx: CanvasRenderingContext2D,
  opts: SculptedVehicleDrawOptions
): void {
  const {
    x,
    y,
    angle,
    length,
    width,
    bodyColor,
    roofColor,
    accentColor = '#38bdf8',
    modelId,
    policeArchetype,
    steerAngle = 0,
    lightsOn = false,
    braking = false,
    hazardsOn = false,
    hitFlash = false,
    wrecked = false,
    underArch = false,
    busRoute = '12',
    time,
    sirenPhase = 0,
    hideBeam = false,
  } = opts;

  const hw = length * 0.5;
  const hh = width * 0.5;
  const vClass = resolveVehicleVisualClass(modelId, policeArchetype);
  const isHeavy = vClass === 'double_decker_bus' || vClass === 'box_truck';
  const isSwatSuv = modelId === 'police' && policeArchetype === 'swat_suv';

  // Screen-space 2.5D cabin elevation offset (+3px standard cars, slightly taller for vans/SUVs & buses/trucks)
  const cabinScreenOffsetY =
    vClass === 'double_decker_bus' || vClass === 'box_truck'
      ? 5.0
      : vClass === 'delivery_van' || vClass === 'armored_suv' || vClass === 'luxury_suv'
      ? 3.8
      : 3.0;

  const sprite = getOrBakeVehicleSprite(
    {
      modelId,
      policeArchetype,
      length,
      width,
      bodyColor,
      roofColor,
      accentColor,
      wrecked,
    },
    vClass
  );

  // === 1. MULTI-LAYERED GROUND SHADOW (DIRECTIONAL DROP SHADOW + CONTACT AMBIENT OCCLUSION) ===
  if (sprite) {
    // Directional drop shadow shifted slightly down-right on tarmac
    ctx.save();
    ctx.translate(x + 3.8, y + 5.2);
    ctx.rotate(angle);
    ctx.globalAlpha = 0.62;
    ctx.drawImage(
      sprite.shadowCanvas,
      -sprite.logicalW * 0.5,
      -sprite.logicalH * 0.5,
      sprite.logicalW,
      sprite.logicalH
    );
    ctx.restore();

    // Tight contact AO directly beneath chassis sills
    ctx.save();
    ctx.translate(x, y + 1.0);
    ctx.rotate(angle);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(
      sprite.shadowCanvas,
      -sprite.logicalW * 0.5,
      -sprite.logicalH * 0.5,
      sprite.logicalW,
      sprite.logicalH
    );
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(x + 2.5, y + 4.0);
    ctx.rotate(angle);
    renderShadowLayer(ctx, hw, hh, vClass);
    ctx.restore();
  }

  // === 2. LIVE HEADLIGHT BEAMS + ARTICULATED TURNING WHEELS + BAKED 2x SCULPTED CHASSIS ===
  const profile = getVehicleVisualProfile(modelId, policeArchetype);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Model-distinct headlight beam cones on wet tarmac (warm halogen / asymmetric dim right on Corsa, crisp LED on upgrades!)
  if (lightsOn && !wrecked && !hideBeam) {
    const baseBeamLen = modelId === 'police' ? 168 : isHeavy ? 132 : modelId === 'corsa' ? 124 : 150;
    const hlY = vClass === 'box_truck' ? hh * 0.64 : hh * 0.62;
    const isWarmHalogen = profile.headlightStyle === 'beater_asymmetric' || profile.headlightStyle === 'vintage_round';

    for (const side of [-1, 1]) {
      // Corsa's right headlight is cloudy/taped so its right beam is noticeably dimmer & shorter!
      const isDimRightCorsa = profile.headlightStyle === 'beater_asymmetric' && side === 1;
      const beamLen = isDimRightCorsa ? baseBeamLen * 0.56 : baseBeamLen;
      const beamGrad = ctx.createLinearGradient(hw - 1, 0, hw + beamLen, 0);
      if (isWarmHalogen) {
        const a0 = isDimRightCorsa ? 0.16 : 0.36;
        const a1 = isDimRightCorsa ? 0.06 : 0.14;
        beamGrad.addColorStop(0, `rgba(254, 240, 180, ${a0})`);
        beamGrad.addColorStop(0.38, `rgba(253, 224, 140, ${a1})`);
        beamGrad.addColorStop(1, 'rgba(253, 224, 140, 0)');
      } else {
        beamGrad.addColorStop(0, 'rgba(224, 244, 255, 0.44)');
        beamGrad.addColorStop(0.38, 'rgba(226, 242, 255, 0.17)');
        beamGrad.addColorStop(1, 'rgba(226, 242, 255, 0)');
      }
      ctx.fillStyle = beamGrad;
      const ly = side * hlY;
      ctx.beginPath();
      ctx.moveTo(hw - 1, ly - 2.6);
      ctx.lineTo(hw + beamLen, ly + side * 24 - 13);
      ctx.lineTo(hw + beamLen, ly + side * 24 + 13);
      ctx.lineTo(hw - 1, ly + 2.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Live steerable front rubber tires + rear wheels (steelies on starter Corsa, bright alloys on upgrades)
  drawArticulatedWheels(ctx, hw, hh, steerAngle, isHeavy, profile.hasSteelWheels);

  // Pre-rendered 2x-DPI sculpted automotive lower chassis
  if (sprite) {
    ctx.drawImage(
      sprite.chassisCanvas,
      -sprite.logicalW * 0.5,
      -sprite.logicalH * 0.5,
      sprite.logicalW,
      sprite.logicalH
    );
  } else {
    renderChassisLayer(ctx, hw, hh, vClass, {
      modelId,
      policeArchetype,
      bodyColor,
      roofColor,
      accentColor,
      wrecked,
    });
  }

  // Model-distinct live headlights, DRL signatures, rear LED tail/brake light bars & hazards
  if (!wrecked) {
    const hlY = vClass === 'box_truck' ? hh * 0.64 : hh * 0.62;
    if (profile.headlightStyle === 'beater_asymmetric') {
      // Corsa: working warm halogen left headlight vs dim cloudy amber right lamp
      if (lightsOn) {
        ctx.fillStyle = 'rgba(254, 240, 160, 0.36)';
        ctx.beginPath();
        ctx.arc(hw - 0.8, -hlY, 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(217, 165, 60, 0.18)';
        ctx.beginPath();
        ctx.arc(hw - 0.8, hlY, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lightsOn ? '#fef08a' : 'rgba(226, 232, 240, 0.6)';
      ctx.beginPath();
      ctx.ellipse(hw - 2.1, -hlY, 2.2, 1.5, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lightsOn ? '#ca8a04' : 'rgba(161, 161, 170, 0.45)';
      ctx.beginPath();
      ctx.ellipse(hw - 2.1, hlY, 1.8, 1.2, 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else if (profile.headlightStyle === 'demon_crimson') {
      // Drez's Matte-Black Boss Coupe: menacing crimson demon-eye DRLs!
      if (lightsOn) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
        ctx.beginPath();
        ctx.arc(hw - 0.8, -hlY, 6.2, 0, Math.PI * 2);
        ctx.arc(hw - 0.8, hlY, 6.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lightsOn ? '#fca5a5' : '#dc2626';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(hw - 2.2, side * hlY, 2.5, 1.4, side * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (profile.headlightStyle === 'vintage_round' || profile.headlightStyle === 'gwagon_round_led') {
      const isWarm = profile.headlightStyle === 'vintage_round';
      if (lightsOn) {
        ctx.fillStyle = isWarm ? 'rgba(254, 240, 160, 0.36)' : 'rgba(210, 242, 255, 0.44)';
        ctx.beginPath();
        ctx.arc(hw - 1.2, -hlY, 5.6, 0, Math.PI * 2);
        ctx.arc(hw - 1.2, hlY, 5.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lightsOn ? (isWarm ? '#fef08a' : '#f0f9ff') : 'rgba(226, 232, 240, 0.72)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(hw - 2.0, side * hlY, 1.85, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (profile.headlightStyle === 'bmw_angel_eye') {
      // Crisp electric ice-blue/white quad angel-eye LED headlamps
      if (lightsOn) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.beginPath();
        ctx.arc(hw - 0.8, -hlY, 6.2, 0, Math.PI * 2);
        ctx.arc(hw - 0.8, hlY, 6.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lightsOn ? '#e0f2fe' : '#bae6fd';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(hw - 2.2, side * (hlY - 1.4), 1.35, 0, Math.PI * 2);
        ctx.arc(hw - 1.7, side * (hlY + 1.4), 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (profile.headlightStyle === 'm4_csl_yellow') {
      // BMW M4 Competition: motorsport CSL amber-yellow laser angel-eye DRLs!
      if (lightsOn) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.44)';
        ctx.beginPath();
        ctx.arc(hw - 0.8, -hlY, 6.2, 0, Math.PI * 2);
        ctx.arc(hw - 0.8, hlY, 6.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fde047';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(hw - 2.2, side * hlY, 2.6, 1.45, side * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (profile.headlightStyle === 'lambo_y_led') {
      // Lamborghini Urus / Huracan: sharp razor angular Y-LED DRL blades!
      if (lightsOn) {
        ctx.fillStyle = 'rgba(240, 249, 255, 0.44)';
        ctx.beginPath();
        ctx.arc(hw - 0.6, -hlY, 6.2, 0, Math.PI * 2);
        ctx.arc(hw - 0.6, hlY, 6.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.6;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hw - 4.4, side * (hlY - 1.2));
        ctx.lineTo(hw - 1.4, side * hlY);
        ctx.lineTo(hw - 0.2, side * (hlY + 1.8));
        ctx.stroke();
      }
    } else {
      if (lightsOn) {
        ctx.fillStyle = 'rgba(210, 242, 255, 0.38)';
        ctx.beginPath();
        ctx.arc(hw - 0.8, -hlY, 5.8, 0, Math.PI * 2);
        ctx.arc(hw - 0.8, hlY, 5.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lightsOn ? '#f0f9ff' : 'rgba(226, 232, 240, 0.68)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(hw - 2.2, side * hlY, 2.3, 1.5, side * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Glowing red LED tail light bars + intensified brake light glow
    const tlY = hh * 0.64;
    if (lightsOn || braking) {
      ctx.fillStyle = braking ? 'rgba(255, 36, 36, 0.42)' : 'rgba(239, 68, 68, 0.22)';
      ctx.beginPath();
      ctx.ellipse(-hw - 0.6, -tlY, braking ? 4.8 : 3.2, braking ? 4.0 : 2.8, 0, 0, Math.PI * 2);
      ctx.ellipse(-hw - 0.6, tlY, braking ? 4.8 : 3.2, braking ? 4.0 : 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = braking ? '#ff3b3b' : lightsOn ? '#ef4444' : '#7f1d1d';
    if (modelId === 'e63') {
      // Unmistakable continuous full-width executive red LED light-bar spanning the entire rear trunk!
      ctx.beginPath();
      ctx.roundRect(-hw + 0.1, -tlY - 3.6, 2.6, (tlY + 3.6) * 2, 0.9);
      ctx.fill();
    } else if (modelId === 'c63' || modelId === 'svr') {
      // Sleek wide estate / SVR horizontal LED wrap tail lamps
      ctx.beginPath();
      ctx.roundRect(-hw + 0.1, -tlY - 3.6, 2.6, 7.6, 0.9);
      ctx.roundRect(-hw + 0.1, tlY - 4.0, 2.6, 7.6, 0.9);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(-hw + 0.1, -tlY - 2.6, 2.6, 5.8, 0.9);
      ctx.roundRect(-hw + 0.1, tlY - 3.2, 2.6, 5.8, 0.9);
      ctx.fill();
    }

    // Flashing amber curbside / crash hazard lights
    if (hazardsOn && Math.floor(time * 5.5) % 2 === 0) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.44)';
      for (const [hx, hy] of [
        [hw - 1.5, -hh + 3.2],
        [hw - 1.5, hh - 3.2],
        [-hw + 1.5, -hh + 3.2],
        [-hw + 1.5, hh - 3.2],
      ]) {
        ctx.beginPath();
        ctx.arc(hx, hy, 8.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(hw - 3.6, -hh + 1.8, 3.4, 3.2);
      ctx.fillRect(hw - 3.6, hh - 5.0, 3.4, 3.2);
      ctx.fillRect(-hw, -hh + 1.8, 3.4, 3.2);
      ctx.fillRect(-hw, hh - 5.0, 3.4, 3.2);
    }
  }

  // Subtle white impact flash overlay on chassis
  if (hitFlash && !wrecked) {
    traceSculptedBodySilhouette(ctx, hw, hh, vClass, modelId);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();
  }

  // Directional crumpled-metal chassis smash damage, crooked bumpers, broken headlights & side gouges
  if (opts.smashDamage) {
    drawVehicleSmashDamageOverlay(ctx, hw, hh, vClass, opts.smashDamage, time, 'chassis');
  }

  // Dynamic hinged doors rendered in world space ON TOP OF chassis and STRICTLY UNDER roof/cabin!
  drawDynamicHingedDoors(
    ctx,
    hw,
    hh,
    vClass,
    wrecked ? '#27272a' : bodyColor,
    modelId === 'police'
      ? policeArchetype === 'swat_suv'
        ? '#334155'
        : '#facc15'
      : accentColor,
    {
      leftDoorOpen: opts.leftDoorOpen,
      rightDoorOpen: opts.rightDoorOpen,
      rearLeftDoorOpen: opts.rearLeftDoorOpen,
      rearRightDoorOpen: opts.rearRightDoorOpen,
    }
  );

  ctx.restore();

  // === 3. TRUE 2.5D ELEVATED CABIN / ROOF (+3px SCREEN-SPACE Y OFFSET!) + LIVE ROOF SIGNALS ===
  ctx.save();
  ctx.translate(x, y + cabinScreenOffsetY);
  ctx.rotate(angle);

  if (sprite) {
    ctx.drawImage(
      sprite.cabinCanvas,
      -sprite.logicalW * 0.5,
      -sprite.logicalH * 0.5,
      sprite.logicalW,
      sprite.logicalH
    );
  } else {
    renderCabinLayer(ctx, hw, hh, vClass, {
      modelId,
      policeArchetype,
      bodyColor,
      roofColor,
      accentColor,
      wrecked,
    });
  }

  // Cracked or blown-out shattered front windscreen overlay on cabin glass
  if (opts.smashDamage) {
    drawVehicleSmashDamageOverlay(ctx, hw, hh, vClass, opts.smashDamage, time, 'cabin');
  }

  // Live glowing amber "TAXI" sign aura on London Black Cabs
  if (!wrecked && vClass === 'black_cab') {
    const glow = 0.78 + 0.22 * Math.sin(time * 5);
    const signX = hw * 0.24 - 2.1;
    ctx.fillStyle = `rgba(251, 191, 36, ${(0.36 * glow).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(signX, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp readable route number on Red London Double-Decker Bus roof (always right-side-up)
  if (!wrecked && vClass === 'double_decker_bus') {
    ctx.save();
    if (Math.cos(angle) < -0.25) ctx.rotate(Math.PI);
    ctx.fillStyle = 'rgba(254, 242, 242, 0.94)';
    ctx.font = '800 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(busRoute, 0, 0);
    ctx.restore();
  }

  // Crisp readable white "SWAT" roof stencil on 5★ Matte-Black Armored SWAT SUV (always right-side-up)
  if (!wrecked && isSwatSuv) {
    ctx.save();
    const roofCenterX = (-hw + 9.2 + hw * 0.22) * 0.48;
    ctx.translate(roofCenterX, 0);
    if (Math.cos(angle) < -0.25) ctx.rotate(Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 10.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SWAT', 0, 0.5);
    ctx.restore();
  }

  // Live flashing blue/red Met Police & 5★ SWAT roof LED lightbars + tarmac glow bloom
  if (modelId === 'police' && !wrecked) {
    const isUnmarked = policeArchetype === 'interceptor';
    const barX = isUnmarked
      ? hw * 0.26
      : vClass === 'delivery_van'
      ? hw - 24
      : isSwatSuv
      ? hw * 0.22 - 4.5
      : 0;
    const barH = isUnmarked ? 14 : Math.min(width - 14, 22);
    const blueActive = Math.floor((time + sirenPhase) * 9.5) % 2 === 0;

    ctx.fillStyle = blueActive ? '#38bdf8' : '#1e3a8a';
    ctx.fillRect(barX - 2.2, -barH * 0.5 + 1.2, 4.4, barH * 0.42);
    ctx.fillStyle = blueActive ? '#7f1d1d' : '#ef4444';
    ctx.fillRect(barX - 2.2, 0.8, 4.4, barH * 0.42);

    const bloomY = blueActive ? -barH * 0.25 : barH * 0.25;
    const bloomGrad = ctx.createRadialGradient(barX, bloomY, 2, barX, bloomY, 42);
    if (blueActive) {
      bloomGrad.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
      bloomGrad.addColorStop(0.42, 'rgba(37, 99, 235, 0.28)');
      bloomGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
    } else {
      bloomGrad.addColorStop(0, 'rgba(248, 113, 113, 0.72)');
      bloomGrad.addColorStop(0.42, 'rgba(220, 38, 38, 0.28)');
      bloomGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    }
    ctx.fillStyle = bloomGrad;
    ctx.beginPath();
    ctx.arc(barX, bloomY, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  if (wrecked) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8, -5);
    ctx.lineTo(8, 5);
    ctx.moveTo(8, -5);
    ctx.lineTo(-8, 5);
    ctx.stroke();
  }

  ctx.restore();

  // Dimming veil when driving under railway viaduct arches
  if (underArch) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.36)';
    traceSculptedBodySilhouette(ctx, hw, hh, vClass, modelId);
    ctx.fill();
    ctx.restore();
  }
}
