import type { StoryHudSnapshot, StorySaveState } from './storyEngine';
import type { VehicleSmashDamage } from './crashDamage';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOverReason = 'wrecked' | 'busted' | 'knocked_out' | null;

export type ControlMode = 'driving' | 'onfoot';

export type VehicleId =
  | 'corsa'
  | 'fiesta_st'
  | 'blackcab'
  | 'transit_sport'
  | 'gti'
  | 'bmw1'
  | 'rs3'
  | 'a45'
  | 'c63'
  | 'm4'
  | 'svr'
  | 'e63'
  | 'urus'
  | 'gwagon'
  | 'huracan'
  | 'drez_coupe';

/**
 * Vehicle kinds Devon can drive via hijacking smart AI traffic (in addition to his 15 WHIPZ cars).
 */
export type TrafficVehicleKind =
  | 'moped'
  | 'hatchback'
  | 'saloon'
  | 'blackcab'
  | 'delivery_van'
  | 'box_truck'
  | 'double_decker_bus';

/**
 * Unified playable vehicle ID: either one of the 15 WHIPZ dealership cars or a hijacked street vehicle.
 */
export type PlayableVehicleId = VehicleId | `ai_${TrafficVehicleKind}`;

export const DEFAULT_VEHICLE_ID: VehicleId = 'corsa';
export const MUM_FUND_GOAL = 25000;
export const STARTING_BANKED_CASH = 300;

export const GROW_HOUSE_UNLOCK_PRICE = 200;
export const GROW_POT_UNLOCK_PRICES: readonly number[] = [0, 0, 600, 1400, 2800, 4800];
export const GROW_LED_LIGHTS_PRICE = 1400;
export const GROW_HYDRO_FEED_PRICE = 2600;
export const GROW_AUTO_TRIMMER_PRICE = 4500;
export const GROW_BASE_DURATION = 110;
export const GROW_HYDRO_DURATION = 70;
export const GROW_VIP_MIN_PACKS = 6;
export const PRY_GOLD_BONUS = 150;

export const CROP_BASE_GROW_SECONDS = 110;
export const CROP_MIN_GROW_SECONDS = 70;
export const CROP_WATER_THRESHOLD = 0.4;
export const CROP_MAX_TIER = 3;
export const CROP_LIGHT_UPGRADE_PRICES: readonly number[] = [0, 1200, 2600, 4800];
export const CROP_VENT_UPGRADE_PRICES: readonly number[] = [0, 1000, 2200, 4000];
export const CROP_SECURITY_UPGRADE_PRICES: readonly number[] = [0, 1100, 2400, 4200];

export interface GrowHouseSaveState {
  unlocked: boolean;
  unlockedPots: number;
  ledLights: boolean;
  hydroFeed: boolean;
  autoTrimmer: boolean;
  packs: number;
  lightLevel: number;
  ventLevel: number;
  securityLevel: number;
  growProgress: number;
  yieldMultiplier: number;
  watered: boolean;
  batchActive: boolean;
  raidHeat: number;
  thiefAlert: boolean;
  thiefTimer: number;
}

export const DEFAULT_GROW_HOUSE_STATE: GrowHouseSaveState = {
  unlocked: false,
  unlockedPots: 2,
  ledLights: false,
  hydroFeed: false,
  autoTrimmer: false,
  packs: 0,
  lightLevel: 0,
  ventLevel: 0,
  securityLevel: 0,
  growProgress: 0,
  yieldMultiplier: 1.0,
  watered: false,
  batchActive: false,
  raidHeat: 0,
  thiefAlert: false,
  thiefTimer: 0,
};

export type GrowBuyerId = 'local' | 'estate' | 'vip';

export interface GrowBuyerOffer {
  id: GrowBuyerId;
  name: string;
  subtitle: string;
  pricePerPack: number;
  minPacks: number;
}

export interface GrowHouseZone {
  id: string;
  name: string;
  buildingId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  radius: number;
}

export interface PryTillTarget {
  shopId: string;
  shopName: string;
  payout: number;
  macheteId: MacheteId;
}

export interface FearRobberyConfig {
  /** Fear % gained per INTIMIDATE tap (0..100 scale) */
  fearPerTap: number;
  /** Fear % lost per second as shopkeeper regains composure */
  fearDecayPerSec: number;
  /** Shopkeeper nerve buildup per second while player hesitates (at 100%, alarm +1★ trips) */
  nerveBuildPerSec: number;
  /** Nerve reduction on each INTIMIDATE tap */
  nerveDropOnTap: number;
  /** Bonus payout multiplier (e.g. 1.0x rusty -> 1.15x tactical -> 1.35x shotgun -> 1.6x ww2 pistol) */
  payoutMultiplier: number;
  /** Short badge displayed on the Fear Meter header */
  threatLabel: string;
}

export interface VehicleSpec {
  id: PlayableVehicleId;
  name: string;
  tier: number;
  price: number;
  tagline: string;
  perkLabel?: string;
  description: string;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakeForce: number;
  turnRate: number;
  driftGrip: number;
  normalGrip: number;
  maxHp: number;
  armorFactor: number;
  ramPower: number;
  width: number;
  length: number;
  collisionRadius: number;
  bodyColor: string;
  accentColor: string;
  roofColor: string;
  /** Special gameplay perks */
  taxiStealth?: boolean; // Black Cab: Met Police ignore at 1 Star unless provoked
  hotCashBonusFactor?: number; // C63 Estate: carry +25% more Hot Cash before stars rise
  instantWreckPolice?: boolean; // Armoured G-Wagon: wrecks pursuing police cars on impact
  /** Tall heavy vehicles (box trucks, double-decker buses) cannot enter green Spray Lock-Up bays */
  tooBigForSpray?: boolean;
  /** Optional 2.5D roof extrusion height for tall vehicles (buses & box trucks) */
  extrusionHeight?: number;
  stats: {
    speed: number;
    drift: number;
    armor: number;
  };
}

export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  corsa: {
    id: 'corsa',
    name: 'Street Corsa Hatch',
    tier: 1,
    price: 0,
    tagline: 'Starter Banger · Fits Estate Bollards',
    perkLabel: 'SQUEEZES ESTATE BOLLARDS',
    description:
      'Battered South London starter Corsa with a primer front wing, scuffed plastic bumpers, and faded paint—still squeezes straight through estate bollard cut-throughs.',
    maxSpeed: 465,
    reverseSpeed: 185,
    accel: 495,
    brakeForce: 560,
    turnRate: 3.5,
    driftGrip: 2.55,
    normalGrip: 7.4,
    maxHp: 100,
    armorFactor: 1.0,
    ramPower: 1.0,
    width: 31,
    length: 56,
    collisionRadius: 17.5,
    bodyColor: '#9c433a',
    accentColor: '#7c8594',
    roofColor: '#a8534b',
    stats: { speed: 52, drift: 68, armor: 42 },
  },
  fiesta_st: {
    id: 'fiesta_st',
    name: 'Ford Fiesta ST-3',
    tier: 2,
    price: 1200,
    tagline: 'Nitrous Cyan · Contrast Black Roof',
    perkLabel: 'AGILE BACKSTREET GRIP',
    description:
      'Compact South London boy-racer Fiesta ST-3 in nitrous cyan-teal with black contrast roof, lime aero pin-accents, and razor-tight estate chicane grip.',
    maxSpeed: 508,
    reverseSpeed: 195,
    accel: 548,
    brakeForce: 605,
    turnRate: 3.65,
    driftGrip: 2.35,
    normalGrip: 8.1,
    maxHp: 114,
    armorFactor: 0.9,
    ramPower: 1.12,
    width: 33,
    length: 59,
    collisionRadius: 18.2,
    bodyColor: '#06b6d4',
    accentColor: '#a3e635',
    roofColor: '#0b111c',
    stats: { speed: 64, drift: 78, armor: 48 },
  },
  blackcab: {
    id: 'blackcab',
    name: 'London Black Cab',
    tier: 3,
    price: 2000,
    tagline: 'Hackney Taxi · Low Profile',
    perkLabel: 'MET IGNORE AT 1★ UNLESS HIT',
    description:
      'Classic London Hackney cab with chrome grille, bulbous vintage wings, and glowing amber TAXI roof sign. Met Police ignore you at 1 Star unless you ram them.',
    maxSpeed: 475,
    reverseSpeed: 190,
    accel: 485,
    brakeForce: 580,
    turnRate: 3.75,
    driftGrip: 2.8,
    normalGrip: 7.7,
    maxHp: 145,
    armorFactor: 0.72,
    ramPower: 1.35,
    width: 36,
    length: 64,
    collisionRadius: 19.6,
    bodyColor: '#0b0f17',
    accentColor: '#fbbf24',
    roofColor: '#182030',
    taxiStealth: true,
    stats: { speed: 58, drift: 64, armor: 68 },
  },
  transit_sport: {
    id: 'transit_sport',
    name: 'Custom Transit Sport Van',
    tier: 4,
    price: 2600,
    tagline: 'Emerald Green · Twin White Stripes',
    perkLabel: '+20% HOT CASH STASH · HEAVY RAM',
    description:
      'Modded South London Transit MS-RT sport van in emerald green with twin white Le Mans stripes, black front splitter, and a massive stash bay in the back.',
    maxSpeed: 505,
    reverseSpeed: 185,
    accel: 515,
    brakeForce: 575,
    turnRate: 3.0,
    driftGrip: 2.7,
    normalGrip: 7.5,
    maxHp: 185,
    armorFactor: 0.56,
    ramPower: 1.95,
    width: 40,
    length: 76,
    collisionRadius: 21.8,
    bodyColor: '#059669',
    accentColor: '#f8fafc',
    roofColor: '#047857',
    hotCashBonusFactor: 1.2,
    stats: { speed: 62, drift: 58, armor: 82 },
  },
  gti: {
    id: 'gti',
    name: 'Twin-Pipe Golf GTI',
    tier: 5,
    price: 3200,
    tagline: 'Alpine White · Red GTI Trim',
    perkLabel: 'RAPID DRIFT RECOVERY',
    description:
      'Crisp Alpine-white hot hatch with iconic red grille bar, panoramic black sunroof, twin chrome exhausts, and instant drift exit grip.',
    maxSpeed: 545,
    reverseSpeed: 205,
    accel: 615,
    brakeForce: 645,
    turnRate: 3.45,
    driftGrip: 2.15,
    normalGrip: 7.6,
    maxHp: 125,
    armorFactor: 0.85,
    ramPower: 1.25,
    width: 36,
    length: 63,
    collisionRadius: 19.0,
    bodyColor: '#f1f5f9',
    accentColor: '#ef4444',
    roofColor: '#f8fafc',
    stats: { speed: 74, drift: 84, armor: 56 },
  },
  bmw1: {
    id: 'bmw1',
    name: 'Black 1-Series Shortback',
    tier: 6,
    price: 4500,
    tagline: 'RWD Drift · M-Sport Stripes',
    perkLabel: 'RWD DRIFT SETUP',
    description:
      'Long-bonnet rear-wheel-drive blacked-out shortback with M-Sport tricolour stripe, chrome twin-kidneys, and rapid estate getaway pace.',
    maxSpeed: 570,
    reverseSpeed: 210,
    accel: 625,
    brakeForce: 640,
    turnRate: 3.5,
    driftGrip: 1.88,
    normalGrip: 6.7,
    maxHp: 132,
    armorFactor: 0.82,
    ramPower: 1.3,
    width: 35,
    length: 66,
    collisionRadius: 19.2,
    bodyColor: '#14161d',
    accentColor: '#38bdf8',
    roofColor: '#1f232e',
    stats: { speed: 80, drift: 94, armor: 60 },
  },
  rs3: {
    id: 'rs3',
    name: 'Audi RS3 Quattro Saloon',
    tier: 7,
    price: 5500,
    tagline: 'Sunset Orange · 5-Cylinder Quattro',
    perkLabel: 'QUATTRO ALL-WEATHER LAUNCH',
    description:
      'Blazing sunset-orange RS3 Quattro with brushed-silver front lip, panoramic black roof, giant oval RS exhaust cannons, and brutal wet-road traction.',
    maxSpeed: 595,
    reverseSpeed: 215,
    accel: 685,
    brakeForce: 680,
    turnRate: 3.45,
    driftGrip: 2.25,
    normalGrip: 8.3,
    maxHp: 142,
    armorFactor: 0.78,
    ramPower: 1.4,
    width: 37,
    length: 69,
    collisionRadius: 19.8,
    bodyColor: '#ea580c',
    accentColor: '#f1f5f9',
    roofColor: '#090c12',
    stats: { speed: 87, drift: 82, armor: 65 },
  },
  a45: {
    id: 'a45',
    name: 'Pocket A45 Aero',
    tier: 8,
    price: 6500,
    tagline: 'Sunburst Yellow · Aero GT Wing',
    perkLabel: 'BLISTERING LAUNCH',
    description:
      'Widebody Sunburst-yellow AMG aero hyper-hatch with black carbon roof, protruding canards, and full-width motorsport rear wing.',
    maxSpeed: 608,
    reverseSpeed: 220,
    accel: 705,
    brakeForce: 690,
    turnRate: 3.55,
    driftGrip: 2.05,
    normalGrip: 7.4,
    maxHp: 138,
    armorFactor: 0.78,
    ramPower: 1.35,
    width: 36,
    length: 64,
    collisionRadius: 19.2,
    bodyColor: '#eab308',
    accentColor: '#090c12',
    roofColor: '#0b0f17',
    stats: { speed: 90, drift: 90, armor: 64 },
  },
  c63: {
    id: 'c63',
    name: 'C63 Performance Estate',
    tier: 9,
    price: 8500,
    tagline: 'Liquid Silver · Long-Roof Wagon',
    perkLabel: '+25% HOT CASH BEFORE HEAT',
    description:
      'Long-roof liquid-silver twin-turbo V8 estate with panoramic roof rails. Deep boot lets you stash +25% more Hot Cash before Wanted Stars rise.',
    maxSpeed: 615,
    reverseSpeed: 215,
    accel: 660,
    brakeForce: 660,
    turnRate: 3.2,
    driftGrip: 2.0,
    normalGrip: 7.2,
    maxHp: 165,
    armorFactor: 0.65,
    ramPower: 1.65,
    width: 38,
    length: 79,
    collisionRadius: 21.0,
    bodyColor: '#cbd5e1',
    accentColor: '#0f172a',
    roofColor: '#e2e8f0',
    hotCashBonusFactor: 1.25,
    stats: { speed: 91, drift: 86, armor: 76 },
  },
  m4: {
    id: 'm4',
    name: 'BMW M4 Competition',
    tier: 10,
    price: 9800,
    tagline: 'Acid Lime · Carbon Roof Coupe',
    perkLabel: 'WIDEBODY DRIFT KING',
    description:
      'Screaming acid-lime widebody M4 Competition with exposed carbon-fibre roof, sculpted bonnet vents, and effortless high-speed sideways control.',
    maxSpeed: 632,
    reverseSpeed: 222,
    accel: 710,
    brakeForce: 695,
    turnRate: 3.6,
    driftGrip: 1.82,
    normalGrip: 7.1,
    maxHp: 152,
    armorFactor: 0.72,
    ramPower: 1.5,
    width: 39,
    length: 72,
    collisionRadius: 20.4,
    bodyColor: '#84cc16',
    accentColor: '#090c12',
    roofColor: '#0b0e14',
    stats: { speed: 95, drift: 98, armor: 70 },
  },
  svr: {
    id: 'svr',
    name: 'Luxury 4x4 SVR',
    tier: 11,
    price: 11000,
    tagline: 'Cobalt Blue · Floating Black Roof',
    perkLabel: 'SMASHES ROADBLOCKS',
    description:
      'Supercharged cobalt-blue 4x4 SUV with two-tone piano-black floating roof. Smashes straight through Met Police cars and wooden roadblocks.',
    maxSpeed: 565,
    reverseSpeed: 205,
    accel: 600,
    brakeForce: 620,
    turnRate: 2.95,
    driftGrip: 2.65,
    normalGrip: 7.6,
    maxHp: 215,
    armorFactor: 0.44,
    ramPower: 2.2,
    width: 43,
    length: 76,
    collisionRadius: 22.8,
    bodyColor: '#2563eb',
    accentColor: '#60a5fa',
    roofColor: '#070b14',
    stats: { speed: 82, drift: 70, armor: 90 },
  },
  e63: {
    id: 'e63',
    name: 'Blacked-Out E63 Saloon',
    tier: 12,
    price: 14500,
    tagline: 'Stealth Executive · Chrome Trim',
    perkLabel: 'TOP-SPEED STEALTH CHASSIS',
    description:
      'Long 3-box twin-turbo executive saloon with gleaming chrome window surround, bonnet star, and reinforced steel chassis.',
    maxSpeed: 640,
    reverseSpeed: 225,
    accel: 690,
    brakeForce: 685,
    turnRate: 3.25,
    driftGrip: 1.95,
    normalGrip: 7.5,
    maxHp: 205,
    armorFactor: 0.48,
    ramPower: 1.9,
    width: 39,
    length: 77,
    collisionRadius: 21.8,
    bodyColor: '#0d121c',
    accentColor: '#e2e8f0',
    roofColor: '#161e2e',
    stats: { speed: 97, drift: 88, armor: 86 },
  },
  urus: {
    id: 'urus',
    name: 'Lamborghini Urus Mansory',
    tier: 13,
    price: 17500,
    tagline: 'Royal Purple · Forged Carbon & Gold',
    perkLabel: 'SUPER-SUV · SMASHES BLOCKS',
    description:
      'Satin royal-purple exotic Super-SUV with forged carbon bonnet, gold-bronze aero trim, and twin-turbo V8 pace that ploughs straight through Met cordons.',
    maxSpeed: 635,
    reverseSpeed: 220,
    accel: 715,
    brakeForce: 685,
    turnRate: 3.15,
    driftGrip: 2.35,
    normalGrip: 7.9,
    maxHp: 245,
    armorFactor: 0.36,
    ramPower: 2.6,
    width: 44,
    length: 78,
    collisionRadius: 23.2,
    bodyColor: '#7c3aed',
    accentColor: '#f59e0b',
    roofColor: '#0b0e16',
    stats: { speed: 96, drift: 80, armor: 94 },
  },
  gwagon: {
    id: 'gwagon',
    name: 'Armoured G-Wagon',
    tier: 14,
    price: 20000,
    tagline: 'Matte-Black 4x4 · Steel Bullbars',
    perkLabel: 'WRECKS MET UNITS ON IMPACT',
    description:
      'Squared-off matte-black armoured G-Wagon fitted with heavy steel bullbars, roof spotlights, and spare wheel pod. Wrecks pursuing Met Police on impact.',
    maxSpeed: 585,
    reverseSpeed: 210,
    accel: 615,
    brakeForce: 640,
    turnRate: 2.85,
    driftGrip: 2.75,
    normalGrip: 7.9,
    maxHp: 280,
    armorFactor: 0.25,
    ramPower: 3.2,
    width: 45,
    length: 80,
    collisionRadius: 24.0,
    bodyColor: '#141619',
    accentColor: '#d97706',
    roofColor: '#20242a',
    instantWreckPolice: true,
    stats: { speed: 86, drift: 66, armor: 100 },
  },
  huracan: {
    id: 'huracan',
    name: 'Lamborghini Huracán V10',
    tier: 15,
    price: 24000,
    tagline: 'Rosso Red · Mid-Engine V10 Wedge',
    perkLabel: 'FASTEST EXOTIC ON CROW HEATH',
    description:
      'Razor-low Rosso crimson Italian mid-engine V10 wedge supercar with exposed rear engine louver bay, massive carbon GT wing, and unmatched top speed.',
    maxSpeed: 675,
    reverseSpeed: 235,
    accel: 765,
    brakeForce: 735,
    turnRate: 3.7,
    driftGrip: 2.0,
    normalGrip: 8.2,
    maxHp: 175,
    armorFactor: 0.62,
    ramPower: 1.75,
    width: 40,
    length: 71,
    collisionRadius: 20.5,
    bodyColor: '#dc2626',
    accentColor: '#090c12',
    roofColor: '#0b0e15',
    stats: { speed: 100, drift: 95, armor: 74 },
  },
  drez_coupe: {
    id: 'drez_coupe',
    name: "Drez's Matte-Black Tuned Coupe",
    tier: 16,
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
  },
};

/**
 * Specs for hijacked street AI vehicles when Devon steals them.
 */
export const TRAFFIC_VEHICLE_SPECS: Record<TrafficVehicleKind, VehicleSpec> = {
  moped: {
    id: 'ai_moped',
    name: 'Street Moped',
    tier: 1,
    price: 0,
    tagline: 'Nimble 125cc Scooter · Lane Weaver',
    description: 'Fast South London street moped weaving cleanly through High Street traffic.',
    maxSpeed: 425,
    reverseSpeed: 95,
    accel: 520,
    brakeForce: 620,
    turnRate: 4.5,
    driftGrip: 2.8,
    normalGrip: 8.6,
    maxHp: 65,
    armorFactor: 1.35,
    ramPower: 0.45,
    width: 15,
    length: 34,
    collisionRadius: 11.2,
    bodyColor: '#0ea5e9',
    accentColor: '#0f172a',
    roofColor: '#38bdf8',
    stats: { speed: 52, drift: 74, armor: 22 },
  },
  hatchback: {
    id: 'ai_hatchback',
    name: 'Stolen Hatch',
    tier: 1,
    price: 0,
    tagline: 'Civilian Hatchback',
    description: 'Stolen South London compact hatchback.',
    maxSpeed: 445,
    reverseSpeed: 175,
    accel: 465,
    brakeForce: 540,
    turnRate: 3.45,
    driftGrip: 2.6,
    normalGrip: 7.4,
    maxHp: 95,
    armorFactor: 1.0,
    ramPower: 0.95,
    width: 31,
    length: 58,
    collisionRadius: 17.2,
    bodyColor: '#3b82f6',
    accentColor: '#1d4ed8',
    roofColor: '#60a5fa',
    stats: { speed: 48, drift: 62, armor: 40 },
  },
  saloon: {
    id: 'ai_saloon',
    name: 'Stolen Saloon',
    tier: 2,
    price: 0,
    tagline: 'Civilian Saloon',
    description: 'Mid-size South London saloon.',
    maxSpeed: 490,
    reverseSpeed: 185,
    accel: 500,
    brakeForce: 570,
    turnRate: 3.25,
    driftGrip: 2.45,
    normalGrip: 7.5,
    maxHp: 118,
    armorFactor: 0.88,
    ramPower: 1.15,
    width: 34,
    length: 67,
    collisionRadius: 19.0,
    bodyColor: '#64748b',
    accentColor: '#334155',
    roofColor: '#94a3b8',
    stats: { speed: 58, drift: 66, armor: 52 },
  },
  blackcab: {
    id: 'ai_blackcab',
    name: 'Hijacked Black Cab',
    tier: 3,
    price: 0,
    tagline: 'Hackney Carriage · Low Profile',
    perkLabel: 'MET IGNORE AT 1★ UNLESS HIT',
    description: 'Hijacked London Black Cab with amber TAXI light.',
    maxSpeed: 470,
    reverseSpeed: 185,
    accel: 475,
    brakeForce: 560,
    turnRate: 3.7,
    driftGrip: 2.75,
    normalGrip: 7.6,
    maxHp: 140,
    armorFactor: 0.74,
    ramPower: 1.35,
    width: 36,
    length: 65,
    collisionRadius: 19.6,
    bodyColor: '#111827',
    accentColor: '#f59e0b',
    roofColor: '#1f2937',
    taxiStealth: true,
    stats: { speed: 56, drift: 62, armor: 66 },
  },
  delivery_van: {
    id: 'ai_delivery_van',
    name: 'White Delivery Van',
    tier: 4,
    price: 0,
    tagline: 'Trade Van · Fits Spray Lock-Up',
    description: 'White South London builder & parcel van with decent ram weight.',
    maxSpeed: 440,
    reverseSpeed: 165,
    accel: 420,
    brakeForce: 510,
    turnRate: 2.85,
    driftGrip: 2.85,
    normalGrip: 7.6,
    maxHp: 175,
    armorFactor: 0.58,
    ramPower: 1.75,
    width: 39,
    length: 78,
    collisionRadius: 22.0,
    bodyColor: '#e2e8f0',
    accentColor: '#475569',
    roofColor: '#f8fafc',
    extrusionHeight: 17,
    stats: { speed: 46, drift: 50, armor: 76 },
  },
  box_truck: {
    id: 'ai_box_truck',
    name: 'Heavy Box Truck',
    tier: 6,
    price: 0,
    tagline: 'Heavy Freight · Too Tall for Lock-Up',
    perkLabel: 'HEAVY RAMMER · NO SPRAY BAY',
    description: 'Heavy commercial box truck. Crushes roadblocks and Met cars, too tall for Spray Lock-Ups.',
    maxSpeed: 390,
    reverseSpeed: 140,
    accel: 340,
    brakeForce: 470,
    turnRate: 2.2,
    driftGrip: 3.1,
    normalGrip: 8.0,
    maxHp: 280,
    armorFactor: 0.34,
    ramPower: 2.65,
    width: 47,
    length: 108,
    collisionRadius: 27.5,
    bodyColor: '#cbd5e1',
    accentColor: '#1e3a8a',
    roofColor: '#f1f5f9',
    tooBigForSpray: true,
    extrusionHeight: 28,
    stats: { speed: 38, drift: 34, armor: 94 },
  },
  double_decker_bus: {
    id: 'ai_double_decker_bus',
    name: 'London Double-Decker',
    tier: 7,
    price: 0,
    tagline: 'TfL Red Bus · Unstoppable Ram',
    perkLabel: 'MASSIVE RAM · NO SPRAY BAY',
    description: 'Tall red London double-decker bus. Smashes through everything on the road, too tall for Spray Lock-Ups.',
    maxSpeed: 365,
    reverseSpeed: 125,
    accel: 300,
    brakeForce: 450,
    turnRate: 1.85,
    driftGrip: 3.2,
    normalGrip: 8.2,
    maxHp: 340,
    armorFactor: 0.28,
    ramPower: 3.0,
    width: 50,
    length: 142,
    collisionRadius: 30.5,
    bodyColor: '#dc2626',
    accentColor: '#991b1b',
    roofColor: '#ef4444',
    tooBigForSpray: true,
    extrusionHeight: 34,
    stats: { speed: 34, drift: 26, armor: 100 },
  },
};

export function getVehicleSpec(id: PlayableVehicleId): VehicleSpec {
  if (id.startsWith('ai_')) {
    const kind = id.slice(3) as TrafficVehicleKind;
    return TRAFFIC_VEHICLE_SPECS[kind] ?? TRAFFIC_VEHICLE_SPECS.hatchback;
  }
  return VEHICLES[id as VehicleId] ?? VEHICLES.corsa;
}

export const VEHICLE_LIST: VehicleSpec[] = [
  VEHICLES.corsa,
  VEHICLES.fiesta_st,
  VEHICLES.blackcab,
  VEHICLES.transit_sport,
  VEHICLES.gti,
  VEHICLES.bmw1,
  VEHICLES.rs3,
  VEHICLES.a45,
  VEHICLES.c63,
  VEHICLES.m4,
  VEHICLES.svr,
  VEHICLES.e63,
  VEHICLES.urus,
  VEHICLES.gwagon,
  VEHICLES.huracan,
];

export interface InputState {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  sprint: boolean;
  /** Dedicated melee guard / perfect parry input (BLOCK button, Right-Click, or Shift) */
  block?: boolean;
  /** Optional smooth analog virtual joystick X (-1..1) */
  analogX?: number;
  /** Optional smooth analog virtual joystick Y (-1..1) */
  analogY?: number;
  /** Optional smooth analog steering (-1..1) for driving joystick */
  analogSteer?: number;
}

export interface CarState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  /** Articulated front-wheel steering angle in radians (-0.45..+0.45) */
  steerAngle?: number;
  speed: number;
  lateralSpeed: number;
  drifting: boolean;
  hp: number;
  maxHp: number;
  vehicleId: PlayableVehicleId;
  /** Optional custom paint override for hijacked civilian cars/buses */
  customBodyColor?: string;
  customRoofColor?: string;
  busRoute?: string;
  underArch: boolean;
  hitFlashTimer: number;
  invulnTimer: number;
  wrecked: boolean;
  /** Flashing amber hazards after curbside WHIPZ delivery (cleared when Devon enters) */
  hazardTimer: number;
  /** Crisp delivery / in-place swap flash ring timer */
  deliveryFlashTimer: number;
  /** Seconds remaining before a burning vehicle (< 15 HP) explodes into CAR WRECKED (3.5s countdown) */
  fireTimer?: number;
  /** Dynamic 0..1 hinged door openness (interpolated smoothly over 0.25s) */
  leftDoorOpen?: number;
  rightDoorOpen?: number;
  rearLeftDoorOpen?: number;
  rearRightDoorOpen?: number;
  /** Brief auto-shut timer after Devon exits or enters the car */
  leftDoorTarget?: number;
  rightDoorTarget?: number;
  doorAutoCloseTimer?: number;
  /** Localized 4-zone directional smash damage & windshield shatter state */
  smashDamage?: VehicleSmashDamage;
}

export type MacheteId = 'rusty' | 'serrated' | 'tactical' | 'shotgun' | 'ww2_pistol';

export interface MacheteSpec {
  id: MacheteId;
  name: string;
  shortName: string;
  price: number;
  damage: number;
  cooldown: number;
  rangeBonus: number;
  cleaveHalfAngle: number;
  knockback: number;
  multiTarget: boolean;
  /** Multiplier applied to shop robbery intimidation power */
  robSpeedMultiplier: number;
  /** True for black-market firearms (shotgun, WW2 pistol) */
  isFirearm?: boolean;
  /** Number of pellets/projectiles fired per shot (firearms only) */
  pellets?: number;
  /** Total spread angle in radians for pellet fan (firearms only) */
  spreadAngle?: number;
  /** Max effective ballistic range in world pixels (firearms only) */
  fireRange?: number;
  bladeColor: string;
  edgeColor: string;
  tagline: string;
  description: string;
}

export const MACHETES: Record<MacheteId, MacheteSpec> = {
  rusty: {
    id: 'rusty',
    name: 'Rusty Machete',
    shortName: 'RUSTY BLADE',
    price: 350,
    damage: 54,
    cooldown: 0.25,
    rangeBonus: 18,
    cleaveHalfAngle: 1.18,
    knockback: 195,
    multiTarget: true,
    robSpeedMultiplier: 1.0,
    bladeColor: '#78716c',
    edgeColor: '#d6d3d1',
    tagline: 'Unlocks Shop Robberies',
    description: 'Weathered steel street blade. Crisp slash speed and unlocks all Crow Heath shop robberies.',
  },
  serrated: {
    id: 'serrated',
    name: 'Serrated Jungle Machete',
    shortName: 'JUNGLE BLADE',
    price: 800,
    damage: 70,
    cooldown: 0.2,
    rangeBonus: 22,
    cleaveHalfAngle: 1.28,
    knockback: 230,
    multiTarget: true,
    robSpeedMultiplier: 1.35,
    bladeColor: '#94a3b8',
    edgeColor: '#f8fafc',
    tagline: 'Fast Combo · Faster Fear Meter',
    description: 'Saw-backed jungle steel with blistering slash combos that fills shopkeeper Fear Meter much faster.',
  },
  tactical: {
    id: 'tactical',
    name: 'Heavy Tactical Machete',
    shortName: 'TACTICAL CLEAVER',
    price: 1600,
    damage: 92,
    cooldown: 0.28,
    rangeBonus: 28,
    cleaveHalfAngle: 1.62,
    knockback: 320,
    multiTarget: true,
    robSpeedMultiplier: 1.85,
    bladeColor: '#334155',
    edgeColor: '#38bdf8',
    tagline: 'Top Blade · Heavy Fear Bonus',
    description: 'Carbon-coated heavy cleaver with a massive sweep arc and terrifying presence over shop counters.',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Sawn-Off Shotgun',
    shortName: 'SAWN-OFF SHOTTY',
    price: 11000,
    damage: 34,
    cooldown: 0.78,
    rangeBonus: 180,
    cleaveHalfAngle: 0.36,
    knockback: 380,
    multiTarget: true,
    robSpeedMultiplier: 2.8,
    isFirearm: true,
    pellets: 5,
    spreadAngle: 0.34,
    fireRange: 250,
    bladeColor: '#27272a',
    edgeColor: '#f59e0b',
    tagline: 'Ironworks Armourer · 5-Pellet Launch',
    description:
      'Double-barrel South London sawn-off from the hidden Ironworks Underground Armourer. Blasts 5 buckshot pellets that launch targets across the tarmac. Scarce £400 shell boxes sold separately.',
  },
  ww2_pistol: {
    id: 'ww2_pistol',
    name: 'Underground Service Handgun',
    shortName: 'HANDGUN',
    price: 6500,
    damage: 78,
    cooldown: 0.3,
    rangeBonus: 300,
    cleaveHalfAngle: 0.08,
    knockback: 290,
    multiTarget: false,
    robSpeedMultiplier: 3.4,
    isFirearm: true,
    pellets: 1,
    spreadAngle: 0.03,
    fireRange: 380,
    bladeColor: '#1e293b',
    edgeColor: '#fde047',
    tagline: 'Ironworks Armourer · Heavy Knockback',
    description:
      'Smuggled blued-steel 9mm sidearm locked inside the hidden Ironworks shipping container (Mission 6+ & 60+ Rep). High stopping power with scarce £400 ammo.',
  },
};

export const MELEE_BLADE_LIST: MacheteSpec[] = [
  MACHETES.rusty,
  MACHETES.serrated,
  MACHETES.tactical,
];

export const FIREARM_LIST: MacheteSpec[] = [
  MACHETES.ww2_pistol,
  MACHETES.shotgun,
];

export const MACHETE_LIST: MacheteSpec[] = [
  MACHETES.rusty,
  MACHETES.serrated,
  MACHETES.tactical,
  MACHETES.ww2_pistol,
  MACHETES.shotgun,
];

export type FirearmId = 'ww2_pistol' | 'shotgun';

export const UNDERGROUND_ARMS_MIN_MISSION = 5; // Mission 6+ (after completing Chapter 3, 0-indexed >= 5)
export const UNDERGROUND_ARMS_MIN_REP = 60;
export const PISTOL_AMMO_PRICE = 400;
export const PISTOL_AMMO_PACK = 12;
export const SHOTGUN_AMMO_PRICE = 400;
export const SHOTGUN_AMMO_PACK = 6;
export const LAUNDERING_UPGRADE_PRICE = 3500;
export const LAUNDERING_FEE_BASE = 0.2;
export const LAUNDERING_FEE_UPGRADED = 0.1;
export const HOSPITAL_BILL_FEE = 300;

export interface BulletTracer {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

export const KEVLAR_VEST_PRICE = 1000;
export const CROWBAR_PRICE = 150;
export const CUSTODY_BAIL_FEE = 350;
export const CUSTODY_DURATION = 3.5;

export type RadioStationId = 'drill_fm' | 'garage' | 'dub' | 'off';
export type ThrowableKind = 'brick' | 'bottle';

export interface PlayerCareerStats {
  totalCashEarned: number;
  chasesEscaped: number;
  carsBoosted: number;
  rivalsDefeated: number;
}

export const DEFAULT_CAREER_STATS: PlayerCareerStats = {
  totalCashEarned: 0,
  chasesEscaped: 0,
  carsBoosted: 0,
  rivalsDefeated: 0,
};

export interface DroppedMachete {
  id: number;
  macheteId: MacheteId;
  x: number;
  y: number;
  angle: number;
  pulsePhase: number;
  life: number;
}

export interface ArrestSummary {
  hotCashSeized: number;
  macheteConfiscated: string | null;
  bailFeeCharged: number;
  remainingSeconds: number;
  stashedMachetesSafe: number;
}

export type MeleeAttackType = 'none' | 'punch' | 'kick';
export type MeleeSwingPhase = 'idle' | 'windup' | 'strike' | 'recovery';
export type KnockdownPhase = 'standing' | 'knocked_down' | 'getting_up';
export type DevonHeadwear = 'none' | 'beanie' | 'cap';
export type DevonOutfitId =
  | 'default'
  | 'grey_tech_fleece'
  | 'triple_black_tracksuit'
  | 'navy_white_tracksuit'
  | 'red_black_tracksuit'
  | 'glossy_black_puffer'
  | 'olive_green_puffer'
  | 'two_tone_puffer'
  | 'crimson_puffer';

export type DevonOutfitCategory = 'tracksuit' | 'puffer';

export interface DevonOutfitSpec {
  id: DevonOutfitId;
  name: string;
  shortName: string;
  category: DevonOutfitCategory;
  price: number;
  bodyColor: string;
  sleeveColor: string;
  accentColor: string;
  hoodColor: string;
  trouserColor: string;
  trainerColor: string;
  trainerSole: string;
  isPuffer: boolean;
  glossy?: boolean;
  twoToneTop?: string;
}

export const DEVON_OUTFITS: Record<DevonOutfitId, DevonOutfitSpec> = {
  default: {
    id: 'default',
    name: 'Crow Heath Starter Jacket',
    shortName: 'Starter Fit',
    category: 'puffer',
    price: 0,
    bodyColor: '#171b24',
    sleeveColor: '#1f2533',
    accentColor: '#94a3b8',
    hoodColor: '#6b7280',
    trouserColor: '#111827',
    trainerColor: '#f1f5f9',
    trainerSole: '#e2e8f0',
    isPuffer: true,
    glossy: false,
  },
  grey_tech_fleece: {
    id: 'grey_tech_fleece',
    name: 'Grey Tech Fleece',
    shortName: 'Grey Tech',
    category: 'tracksuit',
    price: 120,
    bodyColor: '#9ca3af',
    sleeveColor: '#8b95a5',
    accentColor: '#111827',
    hoodColor: '#6b7280',
    trouserColor: '#6b7280',
    trainerColor: '#f8fafc',
    trainerSole: '#cbd5e1',
    isPuffer: false,
  },
  triple_black_tracksuit: {
    id: 'triple_black_tracksuit',
    name: 'Triple-Black Tracksuit',
    shortName: 'Triple-Black',
    category: 'tracksuit',
    price: 110,
    bodyColor: '#111318',
    sleeveColor: '#181c24',
    accentColor: '#3f3f46',
    hoodColor: '#090b0f',
    trouserColor: '#0b0d12',
    trainerColor: '#18181b',
    trainerSole: '#27272a',
    isPuffer: false,
  },
  navy_white_tracksuit: {
    id: 'navy_white_tracksuit',
    name: 'Navy/White Tracksuit',
    shortName: 'Navy/White',
    category: 'tracksuit',
    price: 115,
    bodyColor: '#1e3a5f',
    sleeveColor: '#172e4d',
    accentColor: '#f8fafc',
    hoodColor: '#1e3a8a',
    trouserColor: '#172554',
    trainerColor: '#f8fafc',
    trainerSole: '#93c5fd',
    isPuffer: false,
  },
  red_black_tracksuit: {
    id: 'red_black_tracksuit',
    name: 'Red/Black Tracksuit',
    shortName: 'Red/Black',
    category: 'tracksuit',
    price: 125,
    bodyColor: '#b91c1c',
    sleeveColor: '#14171f',
    accentColor: '#ef4444',
    hoodColor: '#18181b',
    trouserColor: '#111318',
    trainerColor: '#1f2937',
    trainerSole: '#ef4444',
    isPuffer: false,
  },
  glossy_black_puffer: {
    id: 'glossy_black_puffer',
    name: 'Glossy Black Puffer',
    shortName: 'Glossy Puffer',
    category: 'puffer',
    price: 160,
    bodyColor: '#0c0e14',
    sleeveColor: '#12151f',
    accentColor: '#64748b',
    hoodColor: '#1e293b',
    trouserColor: '#0f172a',
    trainerColor: '#f8fafc',
    trainerSole: '#38bdf8',
    isPuffer: true,
    glossy: true,
  },
  olive_green_puffer: {
    id: 'olive_green_puffer',
    name: 'Olive Green Puffer',
    shortName: 'Olive Puffer',
    category: 'puffer',
    price: 155,
    bodyColor: '#3f5228',
    sleeveColor: '#344421',
    accentColor: '#a3b18a',
    hoodColor: '#283618',
    trouserColor: '#18181b',
    trainerColor: '#e5e7eb',
    trainerSole: '#4d5d32',
    isPuffer: true,
    glossy: false,
  },
  two_tone_puffer: {
    id: 'two_tone_puffer',
    name: 'Two-Tone Grey/Black Puffer',
    shortName: 'Two-Tone Puffer',
    category: 'puffer',
    price: 165,
    bodyColor: '#64748b',
    sleeveColor: '#475569',
    accentColor: '#f8fafc',
    hoodColor: '#111827',
    trouserColor: '#111827',
    trainerColor: '#f1f5f9',
    trainerSole: '#94a3b8',
    isPuffer: true,
    glossy: true,
    twoToneTop: '#111318',
  },
  crimson_puffer: {
    id: 'crimson_puffer',
    name: 'Crimson Puffer',
    shortName: 'Crimson Puffer',
    category: 'puffer',
    price: 170,
    bodyColor: '#991b1b',
    sleeveColor: '#7f1d1d',
    accentColor: '#fca5a5',
    hoodColor: '#18181b',
    trouserColor: '#111318',
    trainerColor: '#f8fafc',
    trainerSole: '#dc2626',
    isPuffer: true,
    glossy: true,
  },
};

export const JD_TRACKSUIT_OUTFITS: DevonOutfitSpec[] = [
  DEVON_OUTFITS.grey_tech_fleece,
  DEVON_OUTFITS.triple_black_tracksuit,
  DEVON_OUTFITS.navy_white_tracksuit,
  DEVON_OUTFITS.red_black_tracksuit,
];

export const JD_PUFFER_OUTFITS: DevonOutfitSpec[] = [
  DEVON_OUTFITS.glossy_black_puffer,
  DEVON_OUTFITS.olive_green_puffer,
  DEVON_OUTFITS.two_tone_puffer,
  DEVON_OUTFITS.crimson_puffer,
];

export function getDevonOutfitSpec(id?: DevonOutfitId | null): DevonOutfitSpec {
  if (id && id in DEVON_OUTFITS) return DEVON_OUTFITS[id];
  return DEVON_OUTFITS.default;
}

export type NpcHeadwear =
  | 'none'
  | 'beanie'
  | 'cap_forward'
  | 'cap_backward'
  | 'bucket'
  | 'hood'
  | 'skimask'
  | 'police_cap'
  | 'cycle_helmet';

export interface PlayerFootState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  equippedMachete: MacheteId | null;
  radius: number;
  underArch: boolean;
  walkCycle: number;
  sprinting: boolean;
  attackType: MeleeAttackType;
  attackTimer: number;
  attackDuration: number;
  attackDidHit: boolean;
  comboStep: number;
  attackCooldown: number;
  /** Committed melee swing state machine (0.11s windup -> forward lunge strike -> 0.22s recovery) */
  attackPhase?: MeleeSwingPhase;
  attackWindupTimer?: number;
  attackWindupMax?: number;
  attackRecoveryTimer?: number;
  pendingAttackType?: MeleeAttackType;
  /** True when Devon owns the steel crowbar and uses it for heavy melee swings */
  hasCrowbarEquipped?: boolean;
  /** Safe House wardrobe headwear toggle (default sharp fade 'none', or 'beanie' / 'cap') */
  headwear?: DevonHeadwear;
  /** Currently equipped JD streetwear tracksuit or puffer jacket */
  outfitId?: DevonOutfitId;
  /** Full floor knockdown & push-up get-up recovery state machine */
  knockdownState?: KnockdownPhase;
  knockdownTimer?: number;
  knockdownMax?: number;
  getUpTimer?: number;
  getUpMax?: number;
  /** Brief 0.25s blade-clash recoil stagger */
  reboundStaggerTimer?: number;
  /** Concealed blade / weapon draw & auto-sheathe state (hidden in jacket during normal walking) */
  weaponDrawn?: boolean;
  /** 0.18s draw animation timer (>0 while sliding weapon out from waistband) */
  weaponDrawTimer?: number;
  /** 0 = concealed inside jacket/waistband, 1 = fully drawn in hand */
  weaponDrawProgress?: number;
  /** Counts down from 5.0s after combat ends before automatically sheathing the blade */
  combatSheatheTimer?: number;
  /** Subtle idle breathing sway accumulator & hit stagger flinch timer */
  idlePhase?: number;
  staggerTimer?: number;
  stunTimer: number;
  /** Brief 0.6s stumble timer when yanked out of a slow car by a ped, gang enemy, or officer */
  stumbleTimer?: number;
  /** Active guard stance (75% melee dmg reduction + 0.18s Perfect Parry window) */
  blocking?: boolean;
  /** Simulation timestamp (s) when Devon raised his guard for 0.18s Perfect Parry timing */
  blockStartTime?: number;
  /** Bright steel flash timer after triggering a Perfect Parry */
  perfectParryFlashTimer?: number;
  /** Forward burst lunge timer & flag for Pounce Lunge attacks that break basic enemy blocks */
  pounceLungeTimer?: number;
  isPounceAttack?: boolean;
  hitFlashTimer: number;
  invulnTimer: number;
}

export const MAX_WANTED_STARS = 5;

export type FootEnemyKind = 'rival' | 'officer' | 'swat' | 'shopkeeper' | 'fleeing_driver';

export interface FootEnemy {
  id: number;
  kind: FootEnemyKind;
  /** Rival crew enforcers mostly carry knives/machetes, some carry guns, a few brawl with fists */
  weapon: 'fists' | MacheteId;
  /** True for armed rival gunmen (handguns) and 5-star SWAT officers (laser machine guns) */
  isGunman?: boolean;
  /** True for heavy B-Block shotgun enforcers firing 5-pellet cone blasts + 1.4s pump reload */
  isShotgunner?: boolean;
  /** 1.4s shotgun pump-reload window where Devon can rush or take cover */
  shotgunReloadTimer?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  radius: number;
  homeX: number;
  homeY: number;
  aggro: boolean;
  walkCycle: number;
  outfitColor: string;
  accentColor: string;
  attackType: MeleeAttackType;
  attackTimer: number;
  attackWindup: number;
  attackWindupMax?: number;
  attackCooldown: number;
  /** Readable 0.35s guard stance held by armed B-Block rivals for skill-based Blade Clashes */
  guardTimer?: number;
  /** Brief 0.35s open window after a Blade Clash where Devon's follow-up slash lands cleanly */
  clashVulnerableTimer?: number;
  /** Cooldown before rival can raise guard or clash again */
  parryCooldown?: number;
  parryFlashTimer?: number;
  /** Concealed weapon state for armed enemies (hidden until aggro/combat) */
  weaponDrawn?: boolean;
  weaponDrawTimer?: number;
  weaponDrawProgress?: number;
  combatSheatheTimer?: number;
  /** Enemy poise / toughness bar so enemies never drop flat on a single open hit */
  poise?: number;
  maxPoise?: number;
  poiseRegenDelay?: number;
  /** Multi-strike melee combo counter for aggressive 2-3 hit enemy chains */
  comboStrikesLeft?: number;
  /** Subtle idle breathing sway & hit stagger flinch */
  idlePhase?: number;
  staggerTimer?: number;
  /** Backstep dodge & immediate counter-lunge timers during Devon's recovery frames */
  backstepTimer?: number;
  counterLungeTimer?: number;
  /** Directional 2.5D headwear (B-Block ski-masks/beanies/caps, Met Sillitoe peaked caps) */
  headwear?: NpcHeadwear;
  /** Full floor knockdown & push-up recovery state machine */
  knockdownState?: KnockdownPhase;
  knockdownTimer: number;
  knockdownMax?: number;
  getUpTimer?: number;
  getUpMax?: number;
  /** Sustained B-Block foot-chase timer (20s), burst-sprint stamina & aggressive callout cooldown */
  pursuitTimer?: number;
  burstSprintTimer?: number;
  burstSprintCooldown?: number;
  chaseCalloutCooldown?: number;
  hitFlashTimer: number;
  taserAimTimer: number;
  taserCooldown: number;
  taserTargetX: number;
  taserTargetY: number;
  /** Frozen Last Known Position (LKP) search coordinates for Met foot officers & SWAT */
  searchLkpX?: number;
  searchLkpY?: number;
  searchingLkp?: boolean;
  searchSweepTimer?: number;
  /** Ranged gun fire cooldown (rival gunmen & 5-star SWAT machine guns) */
  fireCooldown?: number;
  /** Remaining rounds in active automatic SWAT burst */
  burstRemaining?: number;
  /** Delay between individual automatic rounds in a SWAT burst */
  burstInterval?: number;
  /** Visible red tactical laser sight lock-on timer for 5-star Black SWAT officers */
  laserAimTimer?: number;
  laserTargetX?: number;
  laserTargetY?: number;
  /** Brief muzzle flash timer when enemy gunman or SWAT fires */
  muzzleFlashTimer?: number;
  /** Organic pavement wandering direction & timer for rivals */
  wanderAngle?: number;
  /** NPC police arrest sequence state (hands_up -> handcuffed -> escorted -> in_cruiser) */
  arrestState?: 'none' | 'hands_up' | 'handcuffed' | 'escorted' | 'in_cruiser';
  arrestingOfficerId?: number;
  resistingArrest?: boolean;
  wanderTimer?: number;
  /** Lateral flanking direction (+1 / -1) for harder rival combat */
  strafeDir?: number;
  /** True for dynamically streamed pavement-wandering rivals near camera */
  isAmbientRival?: boolean;
  koTimer: number;
  droppedCash: boolean;
  /** Lifetime for fleeing hijacked drivers before despawning off-screen */
  fleeTimer?: number;
  /** True for an angry road-rage civilian who pulled Devon out of his car */
  isRoadRage?: boolean;
  /** True when a B-Block rival who yanked Devon out is attempting to steal Devon's car */
  stealingCar?: boolean;
  /** Countdown while rival rushes around to the driver door to steal Devon's car */
  stealTimer?: number;
  /** Brief door-pullout cooldown so enemy doesn't re-trigger immediately */
  pulloutCooldown?: number;
  /** Overhead South London callout / idle hangout banter speech bubble */
  chatText?: string;
  /** Remaining display duration for chatText speech bubble */
  chatTimer?: number;
  /** Cooldown before shouting another spot callout when seeing Devon */
  spotShoutCooldown?: number;
  /** Optional ID linking rivals chilling together in a rare estate hangout group */
  hangoutGroupId?: number;
  /** Courtyard chill anchor when hanging out with crew on an estate */
  hangoutAnchorX?: number;
  hangoutAnchorY?: number;
  /** Story mission enemy tag (e.g., 'm1_runner', 'm10_drez_boss') */
  storyTag?: string;
  /** True for the Mission 10 Blackthorn MUGA Boss (Drez) */
  isStoryBoss?: boolean;
  /** True for peaceful 0-star patrolling Met Police foot officers who can trigger rare Stop & Search */
  isPatrolOfficer?: boolean;
  /** Marks officer so they don't immediately re-trigger Stop & Search after clearing Devon */
  stopSearchChecked?: boolean;
}

export type PedestrianBehavior =
  | 'walking'
  | 'fleeing'
  | 'recording'
  | 'chatting'
  | 'waiting_crossing'
  | 'crossing'
  | 'calling_999'
  | 'road_rage';

export type RandomEncounterKind =
  | 'street_chat'
  | 'fruit_vendor'
  | 'argument'
  | 'busker'
  | 'cab_hail'
  | 'tip_off'
  | 'hustler'
  | 'speakerphone';

export interface Pedestrian {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  walkCycle: number;
  walkSpeed: number;
  jacketColor: string;
  pantsColor: string;
  skinTone: string;
  hasHat: boolean;
  hasBag: boolean;
  behavior: PedestrianBehavior;
  behaviorTimer: number;
  /** 0..1 deterministic trait controlling whether bystander films on phone vs sprints on police/knife fights */
  phonePersonality: number;
  /** World point pedestrian faces when recording or runs away from when fleeing */
  focusX: number;
  focusY: number;
  wanderAngle: number;
  wanderTimer: number;
  koTimer: number;
  hitFlashTimer: number;
  /** Ambient South London street conversation & random encounter state */
  chatPartnerId?: number;
  chatText?: string;
  chatTimer?: number;
  chatDelay?: number;
  chatSpoken?: boolean;
  chatCooldown?: number;
  encounterKind?: RandomEncounterKind;
  /** Traffic-light crosswalk state (non-enemy pedestrians only cross on marked signals) */
  crossingAxis?: 'h' | 'v';
  crossingTargetX?: number;
  crossingTargetY?: number;
  crossingWaitTimer?: number;
  /** 4-second 999 witness phone call timer (Devon can intimidate or break LOS before it finishes!) */
  call999Timer?: number;
  call999Max?: number;
  /** Short caption shown above bystander recording on phone */
  recordCaption?: string;
  /** Road-rage pursuit timer when an angry civilian charges Devon's slow car door */
  roadRageTimer?: number;
  /** Directional 2.5D headwear (black beanie, forward/backward cap, bucket hat, pulled-up hood) */
  headwear?: NpcHeadwear;
  /** Non-fatal floor knockdown & push-up recovery state */
  knockdownState?: KnockdownPhase;
  knockdownTimer?: number;
  knockdownMax?: number;
  getUpTimer?: number;
  getUpMax?: number;
  /** Smooth crowd shoulder-shove cooldown & subtle lateral side-step animation timer */
  shoveCooldown?: number;
  shoveAnimTimer?: number;
  /** Health & injured state for AI vehicle / moped knockdown impacts */
  hp?: number;
  maxHp?: number;
  injuredTimer?: number;
  /** NPC police arrest sequence state */
  arrestState?: 'none' | 'hands_up' | 'handcuffed' | 'escorted' | 'in_cruiser';
  arrestingOfficerId?: number;
}

export interface RivalCar {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  steerAngle: number;
  speed: number;
  hp: number;
  maxHp: number;
  width: number;
  length: number;
  collisionRadius: number;
  bodyColor: string;
  roofColor: string;
  accentColor: string;
  fromNodeId: number;
  toNodeId: number;
  aggro: boolean;
  fireCooldown: number;
  crewRemaining: number;
  muzzleFlashTimer: number;
  hitFlashTimer: number;
  disabledTimer: number;
  /** 2.5s anti-freeze watchdog timer */
  stuckWatchdog?: number;
  /** Overhead drive-by callout bubble when rival car spots Devon */
  chatText?: string;
  chatTimer?: number;
  /** Swung-open doors & empty idling state after B-Block crew bails out on foot */
  doorsOpen?: boolean;
  doorOpenProgress?: number;
  leftDoorOpen?: number;
  rightDoorOpen?: number;
  rearLeftDoorOpen?: number;
  rearRightDoorOpen?: number;
  abandoned?: boolean;
  bailoutCooldown?: number;
  /** Localized 4-zone directional smash damage & windshield crack state */
  smashDamage?: VehicleSmashDamage;
}

export type StreetEventKind = 'gunfire' | 'knife_fight' | 'police_sirens';

export interface StreetEvent {
  x: number;
  y: number;
  kind: StreetEventKind;
  radius: number;
  ttl: number;
}

export interface TaserDart {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  life: number;
  active: boolean;
}

export type PoliceArchetype = 'panda' | 'interceptor' | 'carrier' | 'tactical' | 'swat_suv';

export type TpacRole = 'pit_ram' | 'lead_block' | 'flank_left' | 'flank_right' | 'tail_press';

export interface PoliceUnit {
  id: number;
  archetype: PoliceArchetype;
  tpacRole?: TpacRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  steerAngle?: number;
  speed: number;
  hp: number;
  maxHp: number;
  width: number;
  length: number;
  collisionRadius: number;
  maxSpeed: number;
  accel: number;
  turnRate: number;
  sirenPhase: number;
  hitFlashTimer: number;
  stuckTimer: number;
  /** 2.5s anti-freeze watchdog timer for off-screen / wedged police vehicles */
  stuckWatchdog?: number;
  ramWindup: number;
  ramCooldown: number;
  disabledTimer: number;
  patrolTargetX: number;
  patrolTargetY: number;
  officersDeployed: number;
  /** Active Met officers still inside the cruiser ready to bail out onto the tarmac */
  occupantsRemaining?: number;
  /** Swung-open doors & empty idling state once officers hop out on foot (hijackable mid-fight!) */
  doorsOpen?: boolean;
  doorOpenProgress?: number;
  leftDoorOpen?: number;
  rightDoorOpen?: number;
  rearLeftDoorOpen?: number;
  rearRightDoorOpen?: number;
  abandoned?: boolean;
  bailoutCooldown?: number;
  /** Frozen Last Known Position (LKP) junction searched when Met loses line of sight */
  searchLkpX?: number;
  searchLkpY?: number;
  searchingLkp?: boolean;
  searchOrbitDir?: number;
  /** Active alley/road sweep waypoint during extended 50-90s search phases */
  searchWaypointX?: number;
  searchWaypointY?: number;
  searchWaypointTimer?: number;
  /** Localized 4-zone directional smash damage & windshield crack state */
  smashDamage?: VehicleSmashDamage;
}

export interface Roadblock {
  id: number;
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
  hp: number;
  smashed: boolean;
}

export interface HelicopterState {
  active: boolean;
  x: number;
  y: number;
  spotX: number;
  spotY: number;
  rotorAngle: number;
  searchRadius: number;
  lockedOn: boolean;
}

export type CashType = 'bundle' | 'stash' | 'dropoff' | 'enemy_drop';

export interface CashPickup {
  id: number;
  x: number;
  y: number;
  value: number;
  type: CashType;
  zone: string;
  collected: boolean;
  respawnTimer: number;
  pulsePhase: number;
}

/**
 * Interactive robbable South London shopfront & counter state.
 */
export type ShopCategory =
  | 'newsagent_barber'
  | 'chicken_shop'
  | 'off_licence'
  | 'betting_shop'
  | 'pawn_gold'
  | 'meat_shop'
  | 'supermarket';

export interface RobbableShop {
  id: string;
  buildingId: string;
  name: string;
  category: ShopCategory;
  payout: number;
  wantedStarsDelta: number;
  keeperFightsBack: boolean;
  /** World coordinates of the glowing doorway/counter trigger zone on the pavement */
  doorX: number;
  doorY: number;
  /** Direction the shop faces ('north' | 'south' | 'east' | 'west') */
  side: 'north' | 'south' | 'east' | 'west';
  /** Counter & shutter bar geometry along the shopfront facade */
  shutterX: number;
  shutterY: number;
  shutterW: number;
  shutterH: number;
  /** Clerk position just behind the glowing counter */
  clerkX: number;
  clerkY: number;
  /** Runtime state */
  robProgress: number; // 0..3.0 seconds
  shutterTimer: number; // 90 seconds after completed robbery
  alarmTimer: number; // flashing red alarm duration
  keeperSpawned: boolean;
}

/**
 * Smart AI civilian vehicle following the left-hand UK road graph.
 */
export interface TrafficNode {
  id: number;
  x: number;
  y: number;
  isBusRoute?: boolean;
  /** True on the continuous inner perimeter ring road (>= 500px inside map boundaries) */
  isPerimeterRing?: boolean;
  /** True on outer wall-adjacent boundary nodes that AI traffic must never route onto */
  isBorderEdge?: boolean;
  /** Connected outgoing road segments (indices into TrafficNode[]) */
  neighbors: number[];
}

export interface TrafficVehicle {
  id: number;
  kind: TrafficVehicleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  steerAngle?: number;
  speed: number;
  targetSpeed: number;
  maxSpeed: number;
  width: number;
  length: number;
  collisionRadius: number;
  bodyColor: string;
  roofColor: string;
  busRoute?: string;
  /** True for iconic pillar-box red Royal Mail delivery vans cruising High Street & post-box roundabout */
  isRoyalMail?: boolean;
  fromNodeId: number;
  toNodeId: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  stoppedTimer: number;
  /** 2.5s anti-freeze watchdog timer (counts up when stalled & not waiting at a red light) */
  stuckWatchdog?: number;
  /** True while smoothly yielding for a red traffic signal / zebra pedestrian */
  waitingAtRedLight?: boolean;
  /** Remaining seconds this bus is legitimately paused at a London Bus Stop */
  busStopPauseTimer?: number;
  /** Briefly stunned/abandoned after heavy impact or hijacking */
  abandoned: boolean;
  /** Panicked swerve timer triggered by nearby gunfire */
  panicTimer?: number;
  /** Erratic steering bias (-1..+1) when panicked by gunfire */
  panicSteer?: number;
  /** Crashed / tire-blown spinout state (blinking hazards, smoke, stopped wreckage) */
  crashedTimer?: number;
  /** Rotational spin velocity during gunshot spinout or crash */
  spinVel?: number;
  /** Brief South London road-rage speech bubble triggered after a car-on-car crash */
  roadRageText?: string;
  roadRageTimer?: number;
  hornCooldown?: number;
  /** AI moped lane-weaving & reckless speeding traits */
  isRecklessMoped?: boolean;
  weavePhase?: number;
  /** Smooth overtaking lane shift around crashed or stopped vehicles */
  overtakeOffset?: number;
  overtakeTimer?: number;
  overtakeDir?: number;
  /** Vehicle temporarily locked while driver exited for post-crash details/brawl or ped check */
  incidentLockTimer?: number;
  /** Active hit-and-run panic escape timer after striking a pedestrian */
  hitAndRunTimer?: number;
  /** Active stop-and-check timer when driver steps out shocked after hitting a pedestrian */
  checkingPedTimer?: number;
  /** Dynamic 0..1 hinged door openness (interpolated smoothly over 0.25s) */
  leftDoorOpen?: number;
  rightDoorOpen?: number;
  rearLeftDoorOpen?: number;
  rearRightDoorOpen?: number;
  /** Localized 4-zone directional smash damage & windshield shatter state */
  smashDamage?: VehicleSmashDamage;
  /** AI traffic moped rider knocked off onto tarmac after a crash */
  riderEjected?: boolean;
  riderFallTimer?: number;
  riderFallX?: number;
  riderFallY?: number;
  riderFallVx?: number;
  riderFallVy?: number;
  riderFallAngle?: number;
  riderShoutText?: string;
  /** Pre-selected upcoming intersection node so AI smoothly brakes before 90° turns */
  nextNodeId?: number;
  /** Smooth angular velocity (rad/s) for natural cornering & roundabout arcs */
  angularVel?: number;
  /** Tracks seconds spent below 1.5 mph while trying to drive (triggers reverse recovery at 2.0s) */
  stuckTimer?: number;
  /** Active reverse-and-turn unstuck maneuver timer (1.2s at -8 mph away from front obstacle) */
  reverseRecoveryTimer?: number;
  /** Chosen wheel direction (-1 left / +1 right) during reverse-and-turn unstuck recovery */
  reverseSteerDir?: -1 | 0 | 1;
}

/**
 * Dense 2.5D South London street props — both smashable clutter & solid urban fixtures.
 */
export type PropKind =
  | 'market_stall_prop'
  | 'fruit_stand'
  | 'wheelie_bin'
  | 'tipped_bin'
  | 'bin_bags'
  | 'cardboard_boxes'
  | 'milk_crates'
  | 'street_litter'
  | 'street_bench'
  | 'old_couch'
  | 'old_mattress'
  | 'old_fridge'
  | 'london_bin'
  | 'post_box'
  | 'bus_stop_pole'
  | 'curb_weeds'
  | 'trolley'
  | 'traffic_cone'
  | 'pallet'
  | 'bus_shelter'
  | 'skip'
  | 'phone_box'
  | 'gatso_camera'
  | 'railing';

export interface RoadGritDecal {
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  kind: 'puddle' | 'oil_stain' | 'crack';
  /** Neon/sodium reflection tint for damp rain puddles */
  reflectColor?: string;
}

export interface StreetProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  smashable: boolean;
  solid: boolean;
  smashed: boolean;
  /** Scattered debris physics velocity after smashing */
  vx: number;
  vy: number;
  rotVel: number;
  respawnTimer: number;
  origX: number;
  origY: number;
  origAngle: number;
  /** Optional accent color (e.g. market stall canopy or skip color) */
  color?: string;
  /** Gatso speed camera state */
  gatsoCooldown?: number;
  gatsoFlashTimer?: number;
  gatsoAxis?: 'horizontal' | 'vertical';
}

export interface ElevatedWalkway {
  x: number;
  y: number;
  w: number;
  h: number;
  height: number;
}

export interface WashingLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colors: string[];
}

export interface GraffitiMural {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  primaryColor: string;
  accentColor: string;
  orientation?: 'horizontal' | 'vertical';
}

export type BuildingStyle =
  | 'brick_terrace'
  | 'highstreet_shop'
  | 'supermarket'
  | 'brutalist_estate'
  | 'brick_estate'
  | 'balcony_estate'
  | 'garages_en_bloc'
  | 'bin_shed'
  | 'industrial_shed'
  | 'shipping_container'
  | 'spray_garage'
  | 'police_station'
  | 'safe_house'
  | 'grow_house'
  | 'rail_depot'
  | 'market_stall'
  | 'hospital'
  | 'parish_church'
  | 'pentecostal_church'
  | 'central_mosque';

export interface ShopSign {
  text: string;
  subtext?: string;
  side: 'north' | 'south' | 'east' | 'west';
  bgColor: string;
  textColor: string;
  glowColor: string;
  borderColor?: string;
  category?: ShopCategory;
  badgeText?: string;
}

export interface Building {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  height: number;
  style: BuildingStyle;
  wallColor: string;
  roofColor: string;
  trimColor?: string;
  sign?: ShopSign;
  /** Pitched dark-grey slate roof orientation (with central ridge line & shaded slopes) */
  roofType?: 'flat' | 'pitched_h' | 'pitched_v';
  /** Number of conjoined Victorian/Edwardian terraced houses (10-16) or garage bays */
  terraceUnits?: number;
  /** Street-facing front direction for terraces (bay windows + hedged front gardens) & shops (awnings) */
  frontSide?: 'north' | 'south' | 'east' | 'west';
  /** Brick material variation for London yellow-stock vs weathered red brick */
  brickTone?: 'yellow_stock' | 'red_brick' | 'mixed';
  /** Terraced house front/rear garden strip depths (rendered on ground layer) */
  frontGardenDepth?: number;
  rearGardenDepth?: number;
  /** Victorian High Street shop awning color */
  awningColor?: string;
  /** Crow Heath Towers brutalist point-block details */
  hasLiftHousing?: boolean;
  hasCommsAntennas?: boolean;
  hasGroundCanopy?: boolean;
  /** 1960s/70s 4-story deck-access estate details (Blackthorn / Moorland) */
  hasStairwellTower?: boolean;
  hasWaterTanks?: boolean;
  hasVents?: boolean;
  hasSkylight?: boolean;
  hasSatelliteDishes?: boolean;
  /** Authentic cohesive South London estate architectural variant */
  estateVariant?:
    | 'brutalist_dark'
    | 'modernist_white'
    | 'brick_upvc'
    | 'lcc_brick'
    | 'brick_deck_plinth'
    | 'cladded_terrace';
  /** Ground-floor concrete undercroft arches / recessed lobby pillars */
  hasUndercroft?: boolean;
  /** Glazed stairwell shaft glass tint (olive-yellow vs blue-grey) */
  stairwellTint?: 'olive' | 'blue';
  /** Rooftop / entrance estate block plaque (e.g., "HERON HOUSE", "KESTREL HOUSE") */
  blockName?: string;
  solid?: boolean;
}

export interface CurvedRoad {
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  width: number;
  hasDoubleYellow?: boolean;
  hasDashedCenter?: boolean;
}

export interface EstateLawn {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Classic LCC black wrought-iron courtyard railings on low brick plinth */
  hasIronRailings?: boolean;
  /** Central stone paved footpath cutting across the lawn */
  hasPath?: boolean;
}

export type FoodItemId = 'wings' | 'chicken_chips' | 'burger';

export interface FoodMenuItem {
  id: FoodItemId;
  name: string;
  shortName: string;
  price: number;
  healAmount: number;
  tagline: string;
  accentColor: string;
}

export const FOOD_MENU_ORDER: FoodItemId[] = ['wings', 'chicken_chips', 'burger'];

export const FOOD_MENU: Record<FoodItemId, FoodMenuItem> = {
  wings: {
    id: 'wings',
    name: 'Box of Chicken Wings (6pc)',
    shortName: '6PC WINGS',
    price: 6,
    healAmount: 35,
    tagline: 'Crispy spicy wings straight out the fryer',
    accentColor: '#f97316',
  },
  chicken_chips: {
    id: 'chicken_chips',
    name: 'Chicken & Chips Box',
    shortName: 'CHICKEN & CHIPS',
    price: 8,
    healAmount: 55,
    tagline: '2pc fried chicken, salted chips & bossman sauce',
    accentColor: '#eab308',
  },
  burger: {
    id: 'burger',
    name: 'Bossman Fillet Burger Meal',
    shortName: 'FILLET BURGER',
    price: 10,
    healAmount: 85,
    tagline: 'Double fillet burger, chips & drink · heavy heal',
    accentColor: '#ef4444',
  },
};

export interface FoodShop {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  doorRadius: number;
}

export interface YellowBoxJunction {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpeedBump {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
}

export interface EstateEntranceSign {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  orientation: 'horizontal' | 'vertical';
}

export interface ParkedCivilianCar {
  id: number;
  x: number;
  y: number;
  angle: number;
  width: number;
  length: number;
  collisionRadius: number;
  bodyColor: string;
  roofColor: string;
  isSaloon: boolean;
  /** Optional heavy commercial HGV/lorry parked in industrial yards */
  isLorry?: boolean;
  /** Optional parked Met Police carrier van outside Crow Heath Police Station */
  isPoliceVan?: boolean;
  /** Resting physical collision & handbrake jolt state (unified solid vehicle pool) */
  vx?: number;
  vy?: number;
  angularVel?: number;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  smashDamage?: VehicleSmashDamage;
}

export interface BasketballCourt {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Green tarmac 5-a-side football MUGA cage vs red/slate basketball MUGA cage */
  surface?: 'football_green' | 'basketball_red';
}

export interface Bollard {
  x: number;
  y: number;
  radius: number;
}

export interface ParkedBus {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
  route: string;
}

export interface RoadRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'aroad' | 'highstreet' | 'dual' | 'residential' | 'alley' | 'carpark' | 'dirt' | 'courtyard';
  label?: string;
  /** Draws authentic red-tinted London BUS LANE strip & stencil text */
  hasBusLane?: boolean;
}

export interface ZebraCrossing {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
}

export interface StreetLight {
  x: number;
  y: number;
  radius: number;
  intensity: number;
}

export interface ViaductArch {
  x: number;
  w: number;
  open: boolean;
  label?: string;
}

export interface ViaductData {
  y: number;
  h: number;
  height: number;
  arches: ViaductArch[];
}

export interface SprayGarageZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  entryX: number;
  entryY: number;
}

export interface RoundaboutData {
  cx: number;
  cy: number;
  outerRadius: number;
  innerRadius: number;
}

export interface ZoneBounds {
  name: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RivalSpawn {
  x: number;
  y: number;
  zone: string;
  outfitColor: string;
  accentColor: string;
  /** 60% unarmed fists, 40% crew enforcers visibly carrying a machete */
  weapon: 'fists' | MacheteId;
}

export type DistrictId =
  | 'central_highstreet'
  | 'towers_blackthorn'
  | 'ashfield_moorland'
  | 'terraces'
  | 'viaduct_market'
  | 'ironworks_sidings';

export interface WhipzShowroomZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  entryX: number;
  entryY: number;
}

export interface PoliceStationZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Foot custody entrance & release point right outside Crow Heath Police Station */
  releaseX: number;
  releaseY: number;
  custodyDoorX: number;
  custodyDoorY: number;
}

export interface BladeShopZone {
  id: string;
  name: string;
  doorX: number;
  doorY: number;
  radius: number;
  archLabel: string;
}

export interface ArmourerZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  radius: number;
  containerLabel: string;
}

export interface UndergroundStationZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  entranceX: number;
  entranceY: number;
}

export interface SafeHouseZone {
  id: string;
  name: string;
  doorX: number;
  doorY: number;
  radius: number;
  /** Driveway bay outside Devon's Safe House that preserves the player's active car */
  drivewayX: number;
  drivewayY: number;
  drivewayW: number;
  drivewayH: number;
}

export interface CityBlockCell {
  row: number;
  col: number;
  district: DistrictId;
  roads: RoadRect[];
  zebras: ZebraCrossing[];
  buildings: Building[];
  courts: BasketballCourt[];
  bollards: Bollard[];
  props: StreetProp[];
  gritDecals: RoadGritDecal[];
  parkedCars: ParkedCivilianCar[];
  speedBumps: SpeedBump[];
  yellowBoxes: YellowBoxJunction[];
  streetLights: StreetLight[];
  trees: Array<{ x: number; y: number; r: number }>;
  sunkenCourtyards: Array<{ x: number; y: number; w: number; h: number }>;
  elevatedWalkways: ElevatedWalkway[];
  washingLines: WashingLine[];
  graffiti: GraffitiMural[];
  estateSigns: EstateEntranceSign[];
  curvedRoads: CurvedRoad[];
  estateLawns: EstateLawn[];
}

export interface SupermarketZone {
  id: string;
  name: string;
  buildingId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  entryX: number;
  entryY: number;
  carparkX: number;
  carparkY: number;
  carparkW: number;
  carparkH: number;
}

export interface HospitalZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  bayX: number;
  bayY: number;
  bayW?: number;
  bayH?: number;
}

export interface BarbershopZone {
  id: string;
  name: string;
  subtitle?: string;
  doorX: number;
  doorY: number;
  radius: number;
  trimCost: number;
}

export interface MapData {
  worldSize: number;
  blockSize: number;
  gridCols: number;
  gridRows: number;
  /** 24x24 spatial grid for O(1) 3x3 viewport rendering & collision culling at 60fps */
  cityGrid: CityBlockCell[][];
  spawn: { x: number; y: number; angle: number };
  /** Primary central Crow Heath roundabout (back-compat alias to roundabouts[0]) */
  roundabout: RoundaboutData;
  /** All roundabouts across the 24,000x24,000 city */
  roundabouts: RoundaboutData[];
  viaduct: ViaductData;
  /** Primary Crow Heath Central spray garage (back-compat alias to sprayGarages[0]) */
  sprayGarage: SprayGarageZone;
  /** All 10 working green Spray Lock-Ups across the 6 districts */
  sprayGarages: SprayGarageZone[];
  /** Physical WHIPZ Showroom in Crow Heath Central */
  whipzShowroom: WhipzShowroomZone;
  /** Crow Heath Police Station with custody entrance & parked Met carrier vans */
  policeStation: PoliceStationZone;
  /** Hidden "ARCHES BLADES & SURPLUS" machete shop inside The Viaduct Arches */
  bladeShop: BladeShopZone;
  /** Hidden Ironworks shipping container Underground Armourer (Mission 6+ & 60+ Rep) */
  armourerContainer: ArmourerZone;
  /** Devon's Safe House at the base of Crow Heath Towers with Weapon Stash Locker & car driveway */
  safeHouse: SafeHouseZone;
  /** Safe zero-heat indoor Southgate Crop House in Southgate Sidings / Ironworks Estate */
  growHouse: GrowHouseZone;
  /** Massive SAINSBURIES superstore & large customer carpark landmark */
  supermarket: SupermarketZone;
  /** Weathered Crow Heath London Underground station entrance near High Street / rail corridor */
  undergroundStation: UndergroundStationZone;
  /** High Street orange-and-maroon SAINSBURY'S LOCAL pavement doorway for strict pavement rough sleepers */
  sainsburysLocalDoor?: { x: number; y: number };
  /** High Street blue-and-black JD-style streetwear store with walkable interior */
  jdStore?: {
    id: string;
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    doorX: number;
    doorY: number;
  };
  /** Blackthorn Estate stash house doorway used in Mission 10 Stage 2–3 finale breach */
  drezHideoutDoor?: {
    id: string;
    name: string;
    x: number;
    y: number;
    doorX: number;
    doorY: number;
  };
  /** Crow Heath General Hospital (NHS A&E entrance & London Ambulance Service bay) */
  hospital: HospitalZone;
  /** High Street Barbershops (£20 fresh trim drops up to 2 Wanted Stars on foot) */
  barbershops: BarbershopZone[];
  /** Walk-in Bossman chicken & burger takeaway counters (Wings, Chicken & Chips, Burger) */
  foodShops: FoodShop[];
  /** Curved residential estate roads winding between blocks */
  curvedRoads: CurvedRoad[];
  /** Lush green estate courtyard lawns with iron railings & paths */
  estateLawns: EstateLawn[];
  /** 30+ interactive robbable shops */
  shops: RobbableShop[];
  /** Road intersection graph for smart left-hand UK AI traffic */
  trafficNodes: TrafficNode[];
  /** Dense South London street props (smashables, skips, bin bags, curb weeds, phone boxes, Gatso cameras, railings) */
  props: StreetProp[];
  /** Weathered road puddles, diesel/oil stains & tarmac crack decals */
  gritDecals: RoadGritDecal[];
  /** Sunken estate plazas (e.g., Kestrel Court sunken concrete courtyard) */
  sunkenCourtyards: Array<{ x: number; y: number; w: number; h: number }>;
  /** Elevated walkways connecting Crow Heath Towers */
  elevatedWalkways: ElevatedWalkway[];
  /** Courtyard washing lines in Ashfield & Moorland Brick Estates */
  washingLines: WashingLine[];
  /** Vibrant street graffiti murals inside Viaduct Arches & estate underpasses */
  graffiti: GraffitiMural[];
  /** Authentic UK yellow criss-cross box junctions at busy crossroads */
  yellowBoxes: YellowBoxJunction[];
  /** Estate courtyard & residential speed bumps */
  speedBumps: SpeedBump[];
  /** Named blue South London council estate entrance signs */
  estateSigns: EstateEntranceSign[];
  /** Parked civilian hatchbacks, saloons & industrial lorries lined up along curbs & yards */
  parkedCars: ParkedCivilianCar[];
  roads: RoadRect[];
  zebras: ZebraCrossing[];
  buildings: Building[];
  /** Visual-only 1500px deep outer perimeter skyline of terraced roofs & industrial yards */
  skylineBuildings: Building[];
  courts: BasketballCourt[];
  bollards: Bollard[];
  buses: ParkedBus[];
  streetLights: StreetLight[];
  /** Always empty — zero random road cash bundles! */
  cashSpawnTemplates: Array<{ x: number; y: number; value: number; type: CashType; zone: string }>;
  rivalSpawns: RivalSpawn[];
  zones: ZoneBounds[];
  trees: Array<{ x: number; y: number; r: number }>;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: ControlMode;
  bankedCash: number;
  totalBankedLifetime: number;
  mumFundGoal: number;
  hotCash: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
  growHouse: GrowHouseSaveState;
  pryTillTarget: PryTillTarget | null;
  arrestOverlay: ArrestSummary | null;
  carHp: number;
  carMaxHp: number;
  carWrecked: boolean;
  canEnterCar: boolean;
  /** Label of nearby hijackable traffic car if Devon can steal it */
  hijackTargetName: string | null;
  /** Active shop robbery progress (0..1) and shop name if currently robbing */
  robbingShopName: string | null;
  robbingProgress: number;
  deliveredCarBeacon: boolean;
  canAffordNewCar: boolean;
  stunned: boolean;
  stunRemaining: number;
  wantedStars: number;
  heatProgress: number;
  bustedProgress: number;
  speedMph: number;
  zoneName: string;
  underArch: boolean;
  inSprayBay: boolean;
  activeVehicleId: VehicleId;
  /** Current vehicle name (shows hijacked Bus / Box Truck / Van or WHIPZ car name) */
  currentVehicleName: string;
  unlockedVehicles: VehicleId[];
  muted: boolean;
  policeCount: number;
  officerCount: number;
  helicopterActive: boolean;
  toastText: string | null;
  toastTone: 'cash' | 'heat' | 'spray' | 'info';
  /** Dynamic South London Day/Night clock & weather cycle readout */
  clockText: string;
  weatherLabel: string;
  timePhase: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  carProtectedAtHome?: boolean;
  ridingEbike?: boolean;
  /** Label of currently mounted two-wheeler (e.g. 'TFL BIKE', 'LIME SCOOTER', 'DELIVERY MOPED', 'SUR-RON') */
  activeRideLabel?: string | null;
  /** Label of nearby mountable bike/scooter/moped/Sur-Ron for the ENTER / RIDE button */
  rideTargetLabel?: string | null;
  streetRep?: number;
  contextAction?: {
    id: string;
    label: string;
    accent: 'emerald' | 'amber' | 'sky' | 'red';
  } | null;
  gpsWaypoint: GpsWaypoint | null;
  gpsDistanceMeters: number;
  carOnFire?: boolean;
  carFireRemaining?: number;
  sideMission?: SideMissionHudState | null;
  turfFronts?: Record<TurfFrontId, number>;
  turfIncomePerMin?: number;
  turfNextPayoutSec?: number;
  vehicleMods?: Partial<Record<VehicleId, VehicleModState>>;
  story?: StoryHudSnapshot;
  evadingSearch?: boolean;
  evasionProgress?: number;
  radioStation?: RadioStationId;
  /** Live 0..1 procedural audio beat pulse for animated HUD equalizer bars */
  radioBeatLevel?: number;
  /** True when Devon's knife/machete/firearm is actively drawn (false = concealed inside jacket) */
  weaponDrawn?: boolean;
  throwableCount?: number;
  throwableKind?: ThrowableKind | null;
  hasCrowbar?: boolean;
  devonHeadwear?: DevonHeadwear;
  launderingUpgraded?: boolean;
  firearmAmmo?: Partial<Record<FirearmId, number>>;
  undergroundGunsUnlocked?: boolean;
  missionWeaponLossBanner?: string | null;
  careerStats?: PlayerCareerStats;
  /** Active rare Section 1 Met Police Stop & Search prompt (0 stars, 4-min cooldown) */
  stopSearchPrompt?: {
    officerId: number;
    remainingSec: number;
    maxSec: number;
    hasWeapon: boolean;
  } | null;
  /** True when Devon is actively holding BLOCK guard stance */
  playerBlocking?: boolean;
  /** Playable 2.5D interior state & nearby Cyan doorway enter prompt */
  activeInterior?:
    | 'chicken_shop'
    | 'supermarket'
    | 'safe_house'
    | 'jd_store'
    | 'drez_hideout'
    | 'police_station'
    | 'hospital'
    | null;
  equippedOutfit?: DevonOutfitId;
  nearbyInteriorDoor?: {
    kind:
      | 'chicken_shop'
      | 'supermarket'
      | 'safe_house'
      | 'jd_store'
      | 'drez_hideout'
      | 'police_station'
      | 'hospital';
    label: string;
    sublabel: string;
    shopId: string;
    shopName: string;
    doorX: number;
    doorY: number;
    shutteredSec?: number;
  } | null;
  interiorHud?: {
    kind:
      | 'chicken_shop'
      | 'supermarket'
      | 'safe_house'
      | 'jd_store'
      | 'drez_hideout'
      | 'police_station'
      | 'hospital';
    title: string;
    subtitle: string;
    zoneTitle: string | null;
    actions: Array<{
      id: string;
      label: string;
      sublabel?: string;
      price?: number;
      accent: 'cyan' | 'emerald' | 'amber' | 'red' | 'violet';
      hotkey: string;
      disabled?: boolean;
      disabledReason?: string;
    }>;
    alarmActive: boolean;
    policeCallTimer: number | null;
    policeCalled: boolean;
    tillRobbed: boolean;
    safeRobbed: boolean;
    lootCollected: number;
    mumPresent: boolean;
    statusNote: string | null;
    safePryProgress: number | null;
    custodyCellLocked?: boolean;
    custodyUnlockRemaining?: number | null;
    drezBoss?: {
      name: string;
      hpPct: number;
      phase: 1 | 2;
      defeated: boolean;
      bannerText: string | null;
      windupAlert?: boolean;
      heavyTelegraph?: boolean;
      riposteReady?: boolean;
      bossGuarding?: boolean;
    } | null;
  } | null;
  runStats: {
    bankedThisRun: number;
    hotCashLost: number;
    peakWanted: number;
    cashCollected: number;
    enemiesKo: number;
    timeSurvived: number;
    reason: GameOverReason;
  };
}

export type GpsPoiCategory =
  | 'mission'
  | 'safe_house'
  | 'grow_house'
  | 'food'
  | 'spray'
  | 'shop'
  | 'blade_shop'
  | 'armourer'
  | 'whipz'
  | 'police'
  | 'supermarket'
  | 'hospital'
  | 'barber'
  | 'custom';

export interface GpsWaypoint {
  id: string;
  label: string;
  subtitle?: string;
  category: GpsPoiCategory;
  x: number;
  y: number;
  color: string;
}

export interface GpsRoutePoint {
  x: number;
  y: number;
}

export type TurfFrontId =
  | 'crow_heath_chicken'
  | 'spray_lockup'
  | 'ironworks_chop_shop'
  | 'southgate_empire';

export interface TurfFrontSpec {
  id: TurfFrontId;
  name: string;
  district: string;
  buyPrice: number;
  upgradeCostBase: number;
  maxLevel: number;
  payoutPerMinuteBase: number;
  description: string;
}

export const TURF_PASSIVE_INTERVAL_SEC = 120;

export const TURF_FRONTS: readonly TurfFrontSpec[] = [
  {
    id: 'crow_heath_chicken',
    name: 'Crow Heath Chicken',
    district: 'Crow Heath High Street',
    buyPrice: 6750,
    upgradeCostBase: 4050,
    maxLevel: 3,
    payoutPerMinuteBase: 156,
    description: 'Late-night High Street bossman takeaway front laundering steady cash every 120s.',
  },
  {
    id: 'spray_lockup',
    name: 'Spray Lock-Up',
    district: 'Viaduct Arches',
    buyPrice: 10800,
    upgradeCostBase: 6075,
    maxLevel: 3,
    payoutPerMinuteBase: 264,
    description: 'Back-alley respray & plate-cloning arch paying clean banked cash every 120s.',
  },
  {
    id: 'ironworks_chop_shop',
    name: 'Ironworks Chop Shop',
    district: 'Ironworks Industrial Yard',
    buyPrice: 16200,
    upgradeCostBase: 8775,
    maxLevel: 3,
    payoutPerMinuteBase: 432,
    description: 'High-volume stripped parts & cloned-whip warehouse paying banked cash every 120s.',
  },
  {
    id: 'southgate_empire',
    name: 'Southgate Empire',
    district: 'Southgate Sidings',
    buyPrice: 24300,
    upgradeCostBase: 12825,
    maxLevel: 3,
    payoutPerMinuteBase: 720,
    description: 'Full borough distribution hub bankrolling South London operations every 120s.',
  },
];

export const DEFAULT_TURF_FRONTS: Record<TurfFrontId, number> = {
  crow_heath_chicken: 0,
  spray_lockup: 0,
  ironworks_chop_shop: 0,
  southgate_empire: 0,
};

export interface VehicleModState {
  customBodyColor?: string;
  customRoofColor?: string;
  chassisArmor?: boolean;
  bulletproofTyres?: boolean;
  stage2Turbo?: boolean;
}

export const VEHICLE_MOD_PRICES = {
  respray: 500,
  chassisArmor: 2500,
  bulletproofTyres: 2000,
  stage2Turbo: 3500,
} as const;

export const WHIPZ_RESPRAY_SWATCHES: ReadonlyArray<{
  id: string;
  label: string;
  bodyColor: string;
  roofColor: string;
}> = [
  { id: 'stock', label: 'Factory Stock', bodyColor: '', roofColor: '' },
  { id: 'midnight', label: 'Midnight Gloss', bodyColor: '#0f172a', roofColor: '#020617' },
  { id: 'crimson', label: 'Candy Crimson', bodyColor: '#dc2626', roofColor: '#111827' },
  { id: 'electric', label: 'Electric Cobalt', bodyColor: '#2563eb', roofColor: '#0f172a' },
  { id: 'emerald', label: 'British Emerald', bodyColor: '#059669', roofColor: '#064e3b' },
  { id: 'gold', label: 'Liquid Gold', bodyColor: '#eab308', roofColor: '#18181b' },
  { id: 'pearl', label: 'Pearl White', bodyColor: '#f8fafc', roofColor: '#0f172a' },
  { id: 'violet', label: 'Satin Violet', bodyColor: '#7c3aed', roofColor: '#1e1b4b' },
];

export type SideMissionId =
  | 'chop_shop_boost'
  | 'bblock_corner_sweep'
  | 'alley_pack_run'
  | 'muga_pit_fight';

export interface SideMissionHudState {
  id: SideMissionId;
  title: string;
  objectiveText: string;
  rewardCash: number;
  timerSeconds: number | null;
  progressLabel?: string;
}

export interface SaveData {
  bankedCash: number;
  totalBankedLifetime: number;
  unlockedVehicles: VehicleId[];
  activeVehicleId: VehicleId;
  bestBankedRun: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
  armor: number;
  growHouse: GrowHouseSaveState;
  story?: StorySaveState;
  turfFronts?: Record<TurfFrontId, number>;
  vehicleMods?: Partial<Record<VehicleId, VehicleModState>>;
  hasCrowbar?: boolean;
  devonHeadwear?: DevonHeadwear;
  ownedOutfits?: DevonOutfitId[];
  equippedOutfit?: DevonOutfitId;
  launderingUpgraded?: boolean;
  firearmAmmo?: Partial<Record<FirearmId, number>>;
  stats?: PlayerCareerStats;
}
