import {
  ArmourerZone,
  BarbershopZone,
  BasketballCourt,
  BladeShopZone,
  Bollard,
  Building,
  CityBlockCell,
  CurvedRoad,
  DistrictId,
  ElevatedWalkway,
  EstateEntranceSign,
  EstateLawn,
  FoodShop,
  GraffitiMural,
  GrowHouseZone,
  HospitalZone,
  MacheteId,
  MapData,
  ParkedBus,
  ParkedCivilianCar,
  PoliceStationZone,
  RivalSpawn,
  RoadGritDecal,
  RoadRect,
  RobbableShop,
  RoundaboutData,
  SafeHouseZone,
  ShopCategory,
  SpeedBump,
  SprayGarageZone,
  StreetLight,
  StreetProp,
  SupermarketZone,
  TrafficNode,
  UndergroundStationZone,
  ViaductArch,
  ViaductData,
  WashingLine,
  WhipzShowroomZone,
  YellowBoxJunction,
  ZebraCrossing,
  ZoneBounds,
} from './types';

export const BLOCK_SIZE = 1000;
export const GRID_COLS = 24;
export const GRID_ROWS = 24;
export const WORLD_SIZE = BLOCK_SIZE * GRID_COLS; // 24,000 x 24,000

const ARTERIAL_ROAD_W = 196;
const SIDE_ROAD_W = 136;
const CURB_MARGIN = 32;

const VIADUCT_ROW = 7;
const VIADUCT_Y = VIADUCT_ROW * BLOCK_SIZE + 440; // 7440
const VIADUCT_H = 160; // 7440..7600

export interface GridBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

/**
 * Returns the inclusive [row, col] range of 1000x1000 cityGrid cells visible inside
 * the camera viewport (+ margin). Typically ~3x3 cells for locked 60fps mobile rendering.
 */
export function getVisibleGridBounds(
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  margin = 320
): GridBounds {
  const left = camX - viewW * 0.5 - margin;
  const right = camX + viewW * 0.5 + margin;
  const top = camY - viewH * 0.5 - margin;
  const bottom = camY + viewH * 0.5 + margin;

  return {
    minCol: Math.max(0, Math.min(GRID_COLS - 1, Math.floor(left / BLOCK_SIZE))),
    maxCol: Math.max(0, Math.min(GRID_COLS - 1, Math.floor(right / BLOCK_SIZE))),
    minRow: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(top / BLOCK_SIZE))),
    maxRow: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(bottom / BLOCK_SIZE))),
  };
}

/**
 * Deterministic fast hash for repeatable procedural block variation across all 576 blocks.
 */
function hash2D(row: number, col: number, salt = 0): number {
  let n = (row * 374761393 + col * 668265263 + salt * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}

function getRoadWidthForIndex(idx: number): number {
  return idx % 4 === 0 ? ARTERIAL_ROAD_W : SIDE_ROAD_W;
}

function getDistrictForCell(row: number, col: number): DistrictId {
  // 1. The Viaduct Arches & Market (cutting east-west across the city at row 7 + central market strip)
  if (row === VIADUCT_ROW || ((row === 6 || row === 8) && col >= 7 && col <= 16)) {
    return 'viaduct_market';
  }
  // 2. Crow Heath Central & High Street (busy commercial core & High Street spine)
  if (
    (row >= 10 && row <= 13 && col >= 8 && col <= 15) ||
    ((row === 11 || row === 12) && col >= 5 && col <= 18)
  ) {
    return 'central_highstreet';
  }
  // 3. Crow Heath Towers & Blackthorn Estate (North-East & Mid-East council tower / walk-up estates)
  if (
    (row >= 1 && row <= 6 && col >= 13 && col <= 22) ||
    (row >= 8 && row <= 11 && col >= 17 && col <= 22)
  ) {
    return 'towers_blackthorn';
  }
  // 4. Ashfield & Moorland Brick Estates (North-West & Mid-West interlocking brick council estates)
  if (
    (row >= 1 && row <= 6 && col >= 1 && col <= 11) ||
    (row >= 8 && row <= 14 && col >= 1 && col <= 6)
  ) {
    return 'ashfield_moorland';
  }
  // 5. Ironworks & Southgate Sidings (South-West industrial yards, containers, depots & Kestrel Court)
  if (
    (row >= 16 && row <= 23 && col >= 0 && col <= 10) ||
    (row === 15 && col <= 5) ||
    (row === 0 && col <= 10)
  ) {
    return 'ironworks_sidings';
  }
  // 6. Gorse, Alder & Finch Terraces (miles of Victorian brick terraced rows)
  return 'terraces';
}

interface ShopCatalogEntry {
  name: string;
  signText: string;
  subtext: string;
  badgeText: string;
  bgColor: string;
  textColor: string;
  glowColor: string;
  awningColor: string;
  category: ShopCategory;
  payout: number;
  wantedStarsDelta: number;
  keeperFightsBack: boolean;
}

const HIGHSTREET_SHOP_CATALOG: ShopCatalogEntry[] = [
  {
    name: 'Morleys Fried Chicken',
    signText: 'MORLEYS',
    subtext: 'TRIPLE M · WINGS & CHIPS',
    badgeText: 'WINGS',
    bgColor: '#b91c1c',
    textColor: '#fef08a',
    glowColor: '#ef4444',
    awningColor: '#dc2626',
    category: 'chicken_shop',
    payout: 300,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Crow Heath Halal Meats',
    signText: 'CROW HEATH MEATS',
    subtext: 'HALAL BUTCHERS · FRUIT & VEG',
    badgeText: 'HALAL',
    bgColor: '#991b1b',
    textColor: '#fef9c3',
    glowColor: '#ef4444',
    awningColor: '#b91c1c',
    category: 'meat_shop',
    payout: 480,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Mega Chicken',
    signText: 'MEGA CHICKEN',
    subtext: 'PERI PERI · LATE NIGHT',
    badgeText: 'PERI',
    bgColor: '#ea580c',
    textColor: '#ffffff',
    glowColor: '#f97316',
    awningColor: '#c2410c',
    category: 'chicken_shop',
    payout: 350,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Torres Off-Licence',
    signText: 'TORRES 24H',
    subtext: 'OFF-LICENCE · GROCER',
    badgeText: '24H',
    bgColor: '#1d4ed8',
    textColor: '#fde047',
    glowColor: '#3b82f6',
    awningColor: '#1e40af',
    category: 'off_licence',
    payout: 450,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Southgate Butchers & Poultry',
    signText: 'SOUTHGATE MEATS',
    subtext: 'FRESH LAMB · POULTRY · VEG',
    badgeText: 'FRESH',
    bgColor: '#7f1d1d',
    textColor: '#fde68a',
    glowColor: '#dc2626',
    awningColor: '#991b1b',
    category: 'meat_shop',
    payout: 520,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Black Swan Betting',
    signText: 'BLACK SWAN BET',
    subtext: 'TURF ACCOUNTANTS',
    badgeText: 'BET',
    bgColor: '#065f46',
    textColor: '#fef08a',
    glowColor: '#10b981',
    awningColor: '#047857',
    category: 'betting_shop',
    payout: 700,
    wantedStarsDelta: 2,
    keeperFightsBack: false,
  },
  {
    name: 'Kings Pawn & Gold',
    signText: 'KINGS PAWN & GOLD',
    subtext: 'CASH FOR WATCHES',
    badgeText: 'GOLD',
    bgColor: '#78350f',
    textColor: '#fde047',
    glowColor: '#f59e0b',
    awningColor: '#92400e',
    category: 'pawn_gold',
    payout: 1000,
    wantedStarsDelta: 2,
    keeperFightsBack: true,
  },
  {
    name: 'Fadez Hair & Barbers',
    signText: 'FADEZ BARBERS',
    subtext: 'SKIN FADES · LINE-UPS',
    badgeText: 'FADES',
    bgColor: '#1e293b',
    textColor: '#38bdf8',
    glowColor: '#0ea5e9',
    awningColor: '#334155',
    category: 'newsagent_barber',
    payout: 250,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Finch Quality Butchers',
    signText: 'FINCH BUTCHERS',
    subtext: 'QUALITY MEATS & PRODUCE',
    badgeText: 'MEAT',
    bgColor: '#881337',
    textColor: '#fef08a',
    glowColor: '#e11d48',
    awningColor: '#9f1239',
    category: 'meat_shop',
    payout: 540,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Starling Afro-Carib Grocer',
    signText: 'STARLING MARKET',
    subtext: 'FRESH PLANTAIN · SPICES',
    badgeText: 'FRESH',
    bgColor: '#15803d',
    textColor: '#fef08a',
    glowColor: '#22c55e',
    awningColor: '#166534',
    category: 'off_licence',
    payout: 490,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Crow News & Oyster',
    signText: 'CROW NEWS 24H',
    subtext: 'TOP-UP · LOTTO · DRINKS',
    badgeText: 'NEWS',
    bgColor: '#6d28d9',
    textColor: '#fef9c3',
    glowColor: '#8b5cf6',
    awningColor: '#5b21b6',
    category: 'newsagent_barber',
    payout: 340,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
  {
    name: 'Archway Gold Exchange',
    signText: 'ARCHWAY GOLD',
    subtext: 'JEWELLERY · PAWN',
    badgeText: 'PAWN',
    bgColor: '#451a03',
    textColor: '#facc15',
    glowColor: '#eab308',
    awningColor: '#713f12',
    category: 'pawn_gold',
    payout: 920,
    wantedStarsDelta: 2,
    keeperFightsBack: true,
  },
  {
    name: 'Southside Grill & Wings',
    signText: 'SOUTHSIDE GRILL',
    subtext: 'JERK CHICKEN · BURGERS',
    badgeText: 'JERK',
    bgColor: '#991b1b',
    textColor: '#fde68a',
    glowColor: '#dc2626',
    awningColor: '#7f1d1d',
    category: 'chicken_shop',
    payout: 460,
    wantedStarsDelta: 1,
    keeperFightsBack: false,
  },
];

const PARKED_CAR_PALETTE: Array<{ body: string; roof: string }> = [
  { body: '#94a3b8', roof: '#cbd5e1' },
  { body: '#334155', roof: '#475569' },
  { body: '#1e3a8a', roof: '#2563eb' },
  { body: '#991b1b', roof: '#dc2626' },
  { body: '#e2e8f0', roof: '#f8fafc' },
  { body: '#18181b', roof: '#27272a' },
  { body: '#065f46', roof: '#047857' },
  { body: '#78350f', roof: '#92400e' },
];

const LORRY_PALETTE: Array<{ body: string; roof: string }> = [
  { body: '#1e3a8a', roof: '#e2e8f0' },
  { body: '#991b1b', roof: '#f1f5f9' },
  { body: '#334155', roof: '#cbd5e1' },
  { body: '#065f46', roof: '#e5e7eb' },
];

const CONTAINER_COLORS = ['#b91c1c', '#1d4ed8', '#047857', '#b45309', '#4338ca', '#334155'];

const SPRAY_LOCKUP_SLOTS: Array<{ row: number; col: number; id: string; name: string }> = [
  { row: 12, col: 11, id: 'spray_central', name: 'Crow Heath Central Lock-Up' },
  { row: 8, col: 12, id: 'spray_market', name: 'Viaduct Market Lock-Up' },
  { row: 4, col: 16, id: 'spray_towers', name: 'Crow Heath Towers Lock-Up' },
  { row: 9, col: 19, id: 'spray_blackthorn', name: 'Blackthorn Estate Lock-Up' },
  { row: 4, col: 5, id: 'spray_ashfield', name: 'Ashfield Brick Lock-Up' },
  { row: 11, col: 3, id: 'spray_moorland', name: 'Moorland Walk-Ups Lock-Up' },
  { row: 16, col: 19, id: 'spray_gorse', name: 'Gorse Terraces Lock-Up' },
  { row: 20, col: 14, id: 'spray_alder', name: 'Alder Terraces Lock-Up' },
  { row: 19, col: 4, id: 'spray_ironworks', name: 'Ironworks Yard Lock-Up' },
  { row: 21, col: 8, id: 'spray_sidings', name: 'Southgate Sidings Lock-Up' },
];

const SHOWROOM_SLOT = { row: 11, col: 12 };
const POLICE_STATION_SLOT = { row: 12, col: 10 };
const HOSPITAL_SLOT = { row: 12, col: 14 }; // Crow Heath General Hospital (NHS A&E on High Street!)
const SAFE_HOUSE_SLOT = { row: 14, col: 12 }; // Crow Heath Estate — Heron House (Player Home Estate!)
const CROW_HEATH_KESTREL_SLOT = { row: 14, col: 13 }; // Crow Heath Estate — Kestrel House
const CEDAR_CLOSE_SLOT = { row: 11, col: 13 }; // Small Infill Estate 1 — Cedar Close (off High Street)
const MILLBROOK_COURT_SLOT = { row: 8, col: 13 }; // Small Infill Estate 2 — Millbrook Court (near Viaduct Arches)
const GROW_HOUSE_SLOT = { row: 16, col: 9 };
const SAINSBURIES_STORE_SLOT = { row: 13, col: 10 };
const SAINSBURIES_CARPARK_SLOT = { row: 13, col: 11 };

// Widely distributed robbable shops scattered across all 6 districts, side streets,
// estates, markets, terraces & industrial yards (NOT a straight line down High Street!)
const ROBBABLE_DISTRICT_SLOTS = new Set<string>([
  // Crow Heath Central (spaced across rows 10, 11, 12, 13 & varied columns)
  '10,9',
  '10,14',
  '11,8',
  '11,11',
  '11,15',
  '12,7',
  '12,13',
  '12,17',
  '13,8',
  '13,14',
  // Viaduct Market & Arch parades (north & south of railway)
  '6,9',
  '6,13',
  '6,16',
  '8,8',
  '8,11',
  '8,15',
  // Crow Heath Towers & Blackthorn Estate corner shops (spread across NE & East)
  '2,15',
  '3,20',
  '5,14',
  '5,18',
  '9,18',
  '10,21',
  // Ashfield & Moorland Brick Estate corner parades (spread across NW & West)
  '2,4',
  '3,9',
  '5,3',
  '6,6',
  '9,2',
  '10,5',
  '13,3',
  '14,6',
  // Gorse, Alder & Finch Terraces (scattered deep South & South-East)
  '15,12',
  '16,16',
  '17,20',
  '18,14',
  '19,17',
  '20,12',
  '21,19',
  // Ironworks & Southgate Sidings (South-West yards)
  '17,4',
  '19,7',
  '21,3',
]);

function createEmptyCell(row: number, col: number, district: DistrictId): CityBlockCell {
  return {
    row,
    col,
    district,
    roads: [],
    zebras: [],
    buildings: [],
    courts: [],
    bollards: [],
    props: [],
    gritDecals: [],
    parkedCars: [],
    speedBumps: [],
    yellowBoxes: [],
    streetLights: [],
    trees: [],
    sunkenCourtyards: [],
    elevatedWalkways: [],
    washingLines: [],
    graffiti: [],
    estateSigns: [],
    curvedRoads: [],
    estateLawns: [],
  };
}

/**
 * Generates the massive 24,000 x 24,000 (24x24 blocks, BLOCK_SIZE=1000) South London city
 * of "CROW HEATH" stored in a true 2D spatial array `cityGrid[row][col]` for 60fps culling.
 */
export function buildLondonMap(): MapData {
  const cityGrid: CityBlockCell[][] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    const rowArr: CityBlockCell[] = [];
    for (let col = 0; col < GRID_COLS; col++) {
      rowArr.push(createEmptyCell(row, col, getDistrictForCell(row, col)));
    }
    cityGrid.push(rowArr);
  }

  // Flat collections (for tests, radar, and compatibility)
  const roads: RoadRect[] = [];
  const zebras: ZebraCrossing[] = [];
  const buildings: Building[] = [];
  const skylineBuildings: Building[] = [];
  const courts: BasketballCourt[] = [];
  const bollards: Bollard[] = [];
  const buses: ParkedBus[] = [];
  const streetLights: StreetLight[] = [];
  const trees: Array<{ x: number; y: number; r: number }> = [];
  const rivalSpawns: RivalSpawn[] = [];
  const shops: RobbableShop[] = [];
  const foodShops: FoodShop[] = [];
  const curvedRoads: CurvedRoad[] = [];
  const estateLawns: EstateLawn[] = [];
  const props: StreetProp[] = [];
  const gritDecals: RoadGritDecal[] = [];
  const sunkenCourtyards: Array<{ x: number; y: number; w: number; h: number }> = [];
  const elevatedWalkways: ElevatedWalkway[] = [];
  const washingLines: WashingLine[] = [];
  const graffiti: GraffitiMural[] = [];
  const yellowBoxes: YellowBoxJunction[] = [];
  const speedBumps: SpeedBump[] = [];
  const estateSigns: EstateEntranceSign[] = [];
  const parkedCars: ParkedCivilianCar[] = [];
  const sprayGarages: SprayGarageZone[] = [];

  let propIdCounter = 1;
  let parkedCarIdCounter = 1;
  let shopIndexCounter = 0;

  // 1. ROUNDABOUTS AT 9 MAJOR ARTERIAL CROSSROADS (placed cleanly on col%4==0 & row%4==0 intersections)
  const roundaboutGridCoords: Array<[number, number]> = [
    [12, 12], // Primary Central Crow Heath Roundabout
    [12, 8],
    [12, 16],
    [12, 4],
    [12, 20],
    [8, 12],
    [16, 12],
    [16, 8],
    [16, 16],
  ];
  const roundabouts: RoundaboutData[] = roundaboutGridCoords.map(([r, c]) => ({
    cx: c * BLOCK_SIZE + ARTERIAL_ROAD_W * 0.5,
    cy: r * BLOCK_SIZE + ARTERIAL_ROAD_W * 0.5,
    outerRadius: 208,
    innerRadius: 78,
  }));
  const roundaboutKeySet = new Set(roundaboutGridCoords.map(([r, c]) => `${r},${c}`));

  // Helper to check if a candidate building rect would clip any roundabout outer ring
  const clipsRoundabout = (x: number, y: number, w: number, h: number): boolean => {
    for (let i = 0; i < roundabouts.length; i++) {
      const rb = roundabouts[i];
      const closestX = Math.max(x, Math.min(rb.cx, x + w));
      const closestY = Math.max(y, Math.min(rb.cy, y + h));
      const d = Math.hypot(rb.cx - closestX, rb.cy - closestY);
      if (d < rb.outerRadius + 24) return true;
    }
    return false;
  };

  // Dedicated community religious landmark plots (kept strictly clear of generic square boxes/shops)
  const reservedChurchPlots = [
    { x: 13554, y: 14210, w: 204, h: 144 }, // St. Jude's Parish Church (row 14, col 13, clean churchyard east of Kestrel House)
    { x: 13376, y: 11818, w: 248, h: 146 }, // Grace Tabernacle Church (row 11, col 13, High Street north)
    { x: 13398, y: 12230, w: 244, h: 130 }, // Crow Heath Central Mosque (row 12, col 13, High Street south forecourt)
  ];
  const clipsReservedChurchPlot = (x: number, y: number, w: number, h: number): boolean => {
    for (let i = 0; i < reservedChurchPlots.length; i++) {
      const p = reservedChurchPlots[i];
      if (x < p.x + p.w + 10 && x + w > p.x - 10 && y < p.y + p.h + 10 && y + h > p.y - 10) {
        return true;
      }
    }
    return false;
  };

  // Helpers to register objects cleanly into both cityGrid[row][col] and flat arrays
  const addRoad = (cell: CityBlockCell, r: RoadRect) => {
    cell.roads.push(r);
    roads.push(r);
  };
  const addZebra = (cell: CityBlockCell, z: ZebraCrossing) => {
    cell.zebras.push(z);
    zebras.push(z);
  };
  const addBuilding = (cell: CityBlockCell, b: Building) => {
    if (clipsRoundabout(b.x, b.y, b.w, b.h)) return false;
    if (
      b.style !== 'parish_church' &&
      b.style !== 'pentecostal_church' &&
      b.style !== 'central_mosque' &&
      clipsReservedChurchPlot(b.x, b.y, b.w, b.h)
    ) {
      return false;
    }
    cell.buildings.push(b);
    buildings.push(b);
    return true;
  };
  const addCourt = (cell: CityBlockCell, c: BasketballCourt) => {
    cell.courts.push(c);
    courts.push(c);
  };
  const addBollard = (cell: CityBlockCell, bl: Bollard) => {
    cell.bollards.push(bl);
    bollards.push(bl);
  };
  const addProp = (
    cell: CityBlockCell,
    p: Omit<StreetProp, 'id' | 'smashed' | 'vx' | 'vy' | 'rotVel' | 'respawnTimer' | 'origX' | 'origY' | 'origAngle'>
  ) => {
    if (clipsRoundabout(p.x - p.w * 0.5, p.y - p.h * 0.5, p.w, p.h)) return;
    const full: StreetProp = {
      ...p,
      id: propIdCounter++,
      smashed: false,
      vx: 0,
      vy: 0,
      rotVel: 0,
      respawnTimer: 0,
      origX: p.x,
      origY: p.y,
      origAngle: p.angle,
    };
    cell.props.push(full);
    props.push(full);
  };
  const addGrit = (cell: CityBlockCell, g: RoadGritDecal) => {
    cell.gritDecals.push(g);
    gritDecals.push(g);
  };
  const addParkedCar = (cell: CityBlockCell, pc: Omit<ParkedCivilianCar, 'id'>) => {
    const full: ParkedCivilianCar = { ...pc, id: parkedCarIdCounter++ };
    cell.parkedCars.push(full);
    parkedCars.push(full);
  };
  const addSpeedBump = (cell: CityBlockCell, sb: SpeedBump) => {
    cell.speedBumps.push(sb);
    speedBumps.push(sb);
  };
  const addYellowBox = (cell: CityBlockCell, yb: YellowBoxJunction) => {
    cell.yellowBoxes.push(yb);
    yellowBoxes.push(yb);
  };
  const addLight = (cell: CityBlockCell, sl: StreetLight) => {
    cell.streetLights.push(sl);
    streetLights.push(sl);
  };
  const addTree = (cell: CityBlockCell, x: number, y: number, r: number) => {
    const t = { x, y, r };
    cell.trees.push(t);
    trees.push(t);
  };
  const addSunken = (cell: CityBlockCell, s: { x: number; y: number; w: number; h: number }) => {
    cell.sunkenCourtyards.push(s);
    sunkenCourtyards.push(s);
  };
  const addWashing = (cell: CityBlockCell, wl: WashingLine) => {
    cell.washingLines.push(wl);
    washingLines.push(wl);
  };
  const addGraffiti = (cell: CityBlockCell, g: GraffitiMural) => {
    cell.graffiti.push(g);
    graffiti.push(g);
  };
  const addEstateSign = (cell: CityBlockCell, es: EstateEntranceSign) => {
    cell.estateSigns.push(es);
    estateSigns.push(es);
  };
  const addEstateLawn = (cell: CityBlockCell, lawn: EstateLawn) => {
    cell.estateLawns.push(lawn);
    estateLawns.push(lawn);
  };
  const attachFoodShop = (
    b: Building,
    name: string,
    subtitle: string,
    side: 'north' | 'south' | 'east' | 'west'
  ) => {
    let doorX = b.x + b.w * 0.5;
    let doorY = side === 'south' ? b.y + b.h + 20 : b.y - 20;
    if (side === 'east' || side === 'west') {
      doorX = side === 'east' ? b.x + b.w + 20 : b.x - 20;
      doorY = b.y + b.h * 0.5;
    }
    foodShops.push({
      id: `food_${foodShops.length + 1}_${b.id}`,
      name,
      subtitle,
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      doorX,
      doorY,
      doorRadius: 42,
    });
  };

  // Register a robbable shop attached cleanly to any building facade (north/south/east/west)
  const attachRobbableShop = (
    b: Building,
    catalog: ShopCatalogEntry,
    side: 'north' | 'south' | 'east' | 'west'
  ) => {
    let doorX = b.x + b.w * 0.5;
    let doorY = side === 'south' ? b.y + b.h + 18 : b.y - 18;
    let shutterW = Math.min(72, Math.max(46, b.w * 0.42));
    let shutterH = 10;
    let shutterX = doorX - shutterW * 0.5;
    let shutterY = side === 'south' ? b.y + b.h - 4 : b.y - 6;
    let clerkX = doorX;
    let clerkY = side === 'south' ? b.y + b.h + 4 : b.y - 4;

    if (side === 'east' || side === 'west') {
      doorX = side === 'east' ? b.x + b.w + 18 : b.x - 18;
      doorY = b.y + b.h * 0.5;
      shutterW = 10;
      shutterH = Math.min(78, Math.max(48, b.h * 0.28));
      shutterX = side === 'east' ? b.x + b.w - 4 : b.x - 6;
      shutterY = doorY - shutterH * 0.5;
      clerkX = side === 'east' ? b.x + b.w + 4 : b.x - 4;
      clerkY = doorY;
    }

    shops.push({
      id: `shop_${shops.length + 1}_${b.id}`,
      buildingId: b.id,
      name: catalog.name,
      category: catalog.category,
      payout: catalog.payout,
      wantedStarsDelta: catalog.wantedStarsDelta,
      keeperFightsBack: catalog.keeperFightsBack,
      doorX,
      doorY,
      side,
      shutterX,
      shutterY,
      shutterW,
      shutterH,
      clerkX,
      clerkY,
      robProgress: 0,
      shutterTimer: 0,
      alarmTimer: 0,
      keeperSpawned: false,
    });
  };

  // Spawn colorful fruit & veg stands outside Meat Shops & Grocers, plus authentic pavement junk/props
  const spawnShopfrontProduceAndProps = (
    cell: CityBlockCell,
    b: Building,
    catalog: ShopCatalogEntry,
    side: 'north' | 'south',
    seed: number
  ) => {
    const outY = side === 'south' ? b.y + b.h + 13 : b.y - 13;
    const isProduceShop =
      catalog.category === 'meat_shop' ||
      catalog.name.includes('Grocer') ||
      catalog.name.includes('Market');

    if (isProduceShop && b.w >= 150) {
      // Twin colorful fruit stands flanking the shopfront entrance (never blocking the center doorway!)
      const leftX = b.x + 36;
      const rightX = b.x + b.w - 36;
      addProp(cell, {
        kind: 'fruit_stand',
        x: leftX,
        y: outY,
        w: 42,
        h: 18,
        angle: side === 'south' ? 0 : Math.PI,
        smashable: true,
        solid: false,
        color: '#dc2626',
      });
      addProp(cell, {
        kind: 'fruit_stand',
        x: rightX,
        y: outY,
        w: 42,
        h: 18,
        angle: side === 'south' ? 0 : Math.PI,
        smashable: true,
        solid: false,
        color: '#16a34a',
      });
      addProp(cell, {
        kind: 'milk_crates',
        x: b.x + 74,
        y: outY + (side === 'south' ? 2 : -2),
        w: 16,
        h: 14,
        angle: 0.1,
        smashable: true,
        solid: false,
      });
    } else if (seed % 3 === 0) {
      addProp(cell, {
        kind: 'cardboard_boxes',
        x: b.x + 26,
        y: outY,
        w: 22,
        h: 15,
        angle: 0.08,
        smashable: true,
        solid: false,
      });
    } else if (seed % 3 === 1) {
      addProp(cell, {
        kind: 'bin_bags',
        x: b.x + b.w - 24,
        y: outY,
        w: 20,
        h: 14,
        angle: 0,
        smashable: true,
        solid: false,
      });
    }
  };

  const spraySlotMap = new Map<string, { id: string; name: string }>();
  for (const s of SPRAY_LOCKUP_SLOTS) {
    spraySlotMap.set(`${s.row},${s.col}`, { id: s.id, name: s.name });
  }

  let whipzShowroom: WhipzShowroomZone = {
    id: 'whipz_showroom',
    name: 'WHIPZ SHOWROOM',
    x: 12360,
    y: 11720,
    w: 220,
    h: 196,
    entryX: 12470,
    entryY: 11818,
  };

  let policeStation: PoliceStationZone = {
    id: 'crow_heath_police_station',
    name: 'CROW HEATH POLICE STATION',
    x: 10200,
    y: 12260,
    w: 720,
    h: 580,
    releaseX: 10560,
    releaseY: 12242,
    custodyDoorX: 10560,
    custodyDoorY: 12370,
  };

  let bladeShop: BladeShopZone = {
    id: 'arches_blades_surplus',
    name: 'ARCHES BLADES & SURPLUS',
    doorX: 12380,
    doorY: VIADUCT_Y + VIADUCT_H + 54,
    radius: 44,
    archLabel: 'ARCH 13',
  };

  let armourerContainer: ArmourerZone = {
    id: 'ironworks_underground_armourer',
    name: 'IRONWORKS UNDERGROUND ARMOURER',
    x: 9630,
    y: 19230,
    w: 168,
    h: 72,
    doorX: 9600,
    doorY: 19266,
    radius: 46,
    containerLabel: 'UNIT 09 · CONTAINER',
  };

  let safeHouse: SafeHouseZone = {
    id: 'devons_safe_house',
    name: "DEVON'S SAFE HOUSE",
    doorX: 13560,
    doorY: 10680,
    radius: 46,
    drivewayX: 13440,
    drivewayY: 10760,
    drivewayW: 220,
    drivewayH: 180,
  };

  let growHouse: GrowHouseZone = {
    id: 'southgate_crop_house',
    name: 'SOUTHGATE CROP HOUSE',
    buildingId: 'southgate_crop_house_bldg',
    x: 9220,
    y: 16210,
    w: 520,
    h: 340,
    doorX: 9480,
    doorY: 16600,
    radius: 48,
  };

  let supermarket: SupermarketZone = {
    id: 'sainsburies_superstore',
    name: 'SAINSBURIES SUPERSTORE',
    buildingId: 'sainsburies_superstore_bldg',
    x: 10182,
    y: 13186,
    w: 600,
    h: 560,
    entryX: 10802,
    entryY: 13466,
    carparkX: 11168,
    carparkY: 13168,
    carparkW: 800,
    carparkH: 800,
  };

  // Dirty South London Underground station entrance tucked cleanly on the wide open High Street paved plaza near the rail corridor
  const undergroundStation: UndergroundStationZone = {
    id: 'crow_heath_underground',
    name: 'CROW HEATH UNDERGROUND',
    x: 12340,
    y: 12218,
    w: 112,
    h: 46,
    entranceX: 12396,
    entranceY: 12242,
  };

  // Orange-and-maroon High Street SAINSBURY'S LOCAL pavement doorway for strict pavement rough sleepers
  const sainsburysLocalDoor = {
    x: 11640,
    y: 12214,
  };

  // Blue-and-black JD-style High Street streetwear store ("JD") with Cyan walkable doorway
  const jdStore = {
    id: 'jd_high_street',
    name: 'JD',
    x: 12870,
    y: 12082,
    w: 148,
    h: 118,
    doorX: 12944,
    doorY: 12214,
  };

  let hospital: HospitalZone = {
    id: 'crow_heath_general_hospital',
    name: 'CROW HEATH GENERAL HOSPITAL',
    x: 14200,
    y: 12370,
    w: 620,
    h: 490,
    doorX: 14510,
    doorY: 12352,
    bayX: 14510,
    bayY: 12266,
  };

  const barbershops: BarbershopZone[] = [
    {
      id: 'fadez_barbers_west',
      name: 'FADEZ BARBERS',
      doorX: 11260,
      doorY: 12214,
      radius: 36,
      trimCost: 20,
    },
    {
      id: 'crown_cutz_east',
      name: 'CROWN CUTZ SE25',
      doorX: 12720,
      doorY: 12214,
      radius: 36,
      trimCost: 20,
    },
  ];

  // 2. BUILD ALL 576 CITY BLOCKS (24x24 SPATIAL GRID)
  for (let row = 0; row < GRID_ROWS; row++) {
    const northRoadH = getRoadWidthForIndex(row);
    const isRowArterial = row % 4 === 0;
    const isHighStreetRow = row === 12;

    for (let col = 0; col < GRID_COLS; col++) {
      const cell = cityGrid[row][col];
      const cellX = col * BLOCK_SIZE;
      const cellY = row * BLOCK_SIZE;
      const westRoadW = getRoadWidthForIndex(col);
      const isColArterial = col % 4 === 0;
      const district = cell.district;
      const rnd = hash2D(row, col, 1);
      const rnd2 = hash2D(row, col, 2);

      // --- ROADS OWNED BY THIS CELL ---
      // North horizontal road strip
      addRoad(cell, {
        x: cellX,
        y: cellY,
        w: BLOCK_SIZE,
        h: northRoadH,
        kind: isHighStreetRow
          ? 'highstreet'
          : isRowArterial
          ? 'aroad'
          : district === 'ironworks_sidings'
          ? 'courtyard'
          : 'residential',
        hasBusLane: isHighStreetRow || row === 8 || row === 16,
      });

      // West vertical road strip
      addRoad(cell, {
        x: cellX,
        y: cellY,
        w: westRoadW,
        h: BLOCK_SIZE,
        kind: isColArterial
          ? 'aroad'
          : district === 'ironworks_sidings'
          ? 'courtyard'
          : 'residential',
        hasBusLane: col === 12 || col === 8 || col === 16,
      });

      // East & South Perimeter Ring Roads on outer edge cells
      const eastLimit = col === GRID_COLS - 1 ? WORLD_SIZE - ARTERIAL_ROAD_W : cellX + BLOCK_SIZE;
      const southLimit = row === GRID_ROWS - 1 ? WORLD_SIZE - ARTERIAL_ROAD_W : cellY + BLOCK_SIZE;

      if (col === GRID_COLS - 1) {
        addRoad(cell, {
          x: WORLD_SIZE - ARTERIAL_ROAD_W,
          y: cellY,
          w: ARTERIAL_ROAD_W,
          h: BLOCK_SIZE,
          kind: 'aroad',
        });
      }
      if (row === GRID_ROWS - 1) {
        addRoad(cell, {
          x: cellX,
          y: WORLD_SIZE - ARTERIAL_ROAD_W,
          w: BLOCK_SIZE,
          h: ARTERIAL_ROAD_W,
          kind: 'aroad',
        });
      }

      // Intersection markings (Yellow Box Junctions & Zebra Crossings)
      const isRb = roundaboutKeySet.has(`${row},${col}`);
      if (isRowArterial && isColArterial && !isRb) {
        addYellowBox(cell, {
          x: cellX + 12,
          y: cellY + 12,
          w: westRoadW - 24,
          h: northRoadH - 24,
        });
      }
      if (!isRb && (isRowArterial || isColArterial || (row + col) % 2 === 0)) {
        // Vertical traffic-light zebra across north road just east of intersection
        if (cellX + westRoadW + 46 < eastLimit - 30) {
          addZebra(cell, {
            x: cellX + westRoadW + 18,
            y: cellY + 10,
            w: 36,
            h: northRoadH - 20,
            orientation: 'vertical',
          });
        }
        // Horizontal traffic-light zebra across west road just south of intersection
        if (cellY + northRoadH + 46 < southLimit - 30) {
          addZebra(cell, {
            x: cellX + 10,
            y: cellY + northRoadH + 18,
            w: westRoadW - 20,
            h: 36,
            orientation: 'horizontal',
          });
        }
      }

      // Streetlights at every block corner (warm UK sodium glow)
      addLight(cell, {
        x: cellX + westRoadW + 14,
        y: cellY + northRoadH + 14,
        radius: 145,
        intensity: isHighStreetRow || isRowArterial ? 0.56 : 0.42,
      });
      if (isRowArterial || isHighStreetRow) {
        addLight(cell, {
          x: cellX + 580,
          y: cellY + northRoadH + 12,
          radius: 140,
          intensity: 0.48,
        });
      }

      // Road weather grit (puddles, oil stains & tar-sealed tarmac cracks cleanly on tarmac)
      if (rnd < 0.78) {
        addGrit(cell, {
          x: cellX + westRoadW + 180 + rnd2 * 380,
          y: cellY + northRoadH * 0.5 + (rnd - 0.35) * 32,
          rx: 24 + rnd2 * 22,
          ry: 10 + rnd * 10,
          angle: (rnd - 0.5) * 0.6,
          kind: rnd < 0.34 ? 'puddle' : rnd < 0.56 ? 'oil_stain' : 'crack',
          reflectColor: isHighStreetRow ? '#f97316' : '#fbbf24',
        });
      }

      // Yellow Gatso Speed Cameras on major A-roads every 4 blocks + 4 guaranteed main-avenue cameras
      const isFeaturedGatso =
        (row === 12 && col === 9) ||
        (row === 12 && col === 14) ||
        (row === 10 && col === 11) ||
        (row === 14 && col === 13);
      if ((isFeaturedGatso || (isRowArterial && !isColArterial && col % 4 === 2)) && !isRb) {
        addProp(cell, {
          kind: 'gatso_camera',
          x: cellX + 490,
          y: cellY + northRoadH + 16,
          w: 18,
          h: 18,
          angle: 0,
          smashable: false,
          solid: true,
          gatsoAxis: 'horizontal',
        });
      }

      // --- BUILDABLE INTERIOR FOOTPRINT (STRICT 32PX PAVEMENT CURBS ON ALL 4 SIDES) ---
      const ix0 = cellX + westRoadW + CURB_MARGIN;
      const iy0 = cellY + northRoadH + CURB_MARGIN;
      const ix1 = eastLimit - CURB_MARGIN;
      const iy1 = southLimit - CURB_MARGIN;
      const iw = ix1 - ix0;
      const ih = iy1 - iy0;

      // Special Slot A: 10 GREEN SPRAY LOCK-UPS across all 6 districts!
      const spraySlot = spraySlotMap.get(`${row},${col}`);
      if (spraySlot) {
        const bayW = 210;
        const bayH = 196;
        // Put the glowing drive-in Spray Lock-Up facing the north street right at the curb!
        const bayX = ix0 + Math.floor((iw - bayW) * 0.5);
        const bayY = iy0 + 4;
        const gZone: SprayGarageZone = {
          id: spraySlot.id,
          name: spraySlot.name,
          x: bayX,
          y: bayY,
          w: bayW,
          h: bayH,
          entryX: bayX + bayW * 0.5,
          entryY: bayY + bayH * 0.5,
        };
        sprayGarages.push(gZone);

        // Asphalt apron connecting north street cleanly into the drive-in bay
        addRoad(cell, {
          x: bayX + 12,
          y: cellY + northRoadH,
          w: bayW - 24,
          h: CURB_MARGIN + 22,
          kind: 'carpark',
        });

        // Solid green Spray Garage workshop building framing the rear of the bay + flanking shops/flats
        addBuilding(cell, {
          id: `${spraySlot.id}_bldg`,
          x: bayX - 18,
          y: bayY + bayH + 14,
          w: bayW + 36,
          h: 138,
          height: 70,
          style: 'spray_garage',
          wallColor: '#1f2937',
          roofColor: '#14532d',
          trimColor: '#22c55e',
          sign: {
            text: 'SPRAY SHOP',
            subtext: spraySlot.name.toUpperCase(),
            side: 'north',
            bgColor: '#064e3b',
            textColor: '#86efac',
            glowColor: '#22c55e',
          },
          hasVents: true,
        });

        // Flank left & right with dense terraced / commercial wings so zero blank grey gap exists!
        const sideW = Math.floor(bayX - ix0 - 24);
        if (sideW >= 140) {
          addBuilding(cell, {
            id: `${spraySlot.id}_west`,
            x: ix0,
            y: iy0,
            w: sideW,
            h: ih,
            height: 62,
            style: 'brick_terrace',
            wallColor: '#7c5338',
            roofColor: '#374151',
            roofType: 'pitched_v',
            terraceUnits: Math.max(4, Math.floor(ih / 82)),
            frontSide: 'west',
            brickTone: 'red_brick',
          });
        }
        const rightX = bayX + bayW + 24;
        const rightW = Math.floor(ix1 - rightX);
        if (rightW >= 140) {
          addBuilding(cell, {
            id: `${spraySlot.id}_east`,
            x: rightX,
            y: iy0,
            w: rightW,
            h: ih,
            height: 62,
            style: 'brick_terrace',
            wallColor: '#8f6b47',
            roofColor: '#334155',
            roofType: 'pitched_v',
            terraceUnits: Math.max(4, Math.floor(ih / 82)),
            frontSide: 'east',
            brickTone: 'yellow_stock',
          });
        }
        // Rear infill row behind the spray workshop
        const rearY = bayY + bayH + 168;
        if (iy1 - rearY >= 120) {
          addBuilding(cell, {
            id: `${spraySlot.id}_rear`,
            x: bayX - 18,
            y: rearY,
            w: bayW + 36,
            h: iy1 - rearY,
            height: 56,
            style: 'industrial_shed',
            wallColor: '#475569',
            roofColor: '#334155',
            hasSkylight: true,
          });
        }
        continue;
      }

      // Special Slot B: PHYSICAL WHIPZ SHOWROOM & SAFE HOUSE (row 11, col 12 — right on Crow Heath High Street!)
      if (row === SHOWROOM_SLOT.row && col === SHOWROOM_SLOT.col) {
        const bayW = 240;
        const bayH = 196;
        const bayX = ix0 + Math.floor((iw - bayW) * 0.5);
        const bayY = iy1 - bayH - 4;
        whipzShowroom = {
          id: 'whipz_showroom',
          name: 'WHIPZ SHOWROOM & SAFE HOUSE',
          x: bayX,
          y: bayY,
          w: bayW,
          h: bayH,
          entryX: bayX + bayW * 0.5,
          entryY: bayY + bayH * 0.5,
        };
        // Drive-in apron onto Crow Heath High Street (row 12)
        addRoad(cell, {
          x: bayX + 16,
          y: iy1 - 12,
          w: bayW - 32,
          h: CURB_MARGIN + 22,
          kind: 'carpark',
        });
        // Sleek dark-glass WHIPZ Showroom building behind the cyan forecourt bay
        addBuilding(cell, {
          id: 'whipz_showroom_bldg',
          x: ix0 + 40,
          y: iy0 + 18,
          w: iw - 80,
          h: bayY - iy0 - 38,
          height: 92,
          style: 'highstreet_shop',
          wallColor: '#1e293b',
          roofColor: '#0f172a',
          trimColor: '#38bdf8',
          frontSide: 'south',
          awningColor: '#0284c7',
          sign: {
            text: 'WHIPZ SHOWROOM',
            subtext: '10 SOUTH LONDON WHIPS · SAFE HOUSE',
            side: 'south',
            bgColor: '#0c4a6e',
            textColor: '#7dd3fc',
            glowColor: '#38bdf8',
          },
          hasSkylight: true,
          hasVents: true,
        });
        // Flanking showroom service wings
        const leftW = bayX - ix0 - 20;
        if (leftW >= 120) {
          addBuilding(cell, {
            id: 'whipz_west_wing',
            x: ix0,
            y: bayY,
            w: leftW,
            h: bayH,
            height: 68,
            style: 'highstreet_shop',
            wallColor: '#334155',
            roofColor: '#1e293b',
            frontSide: 'south',
            awningColor: '#0369a1',
          });
        }
        const rightX = bayX + bayW + 20;
        const rightW = ix1 - rightX;
        if (rightW >= 120) {
          addBuilding(cell, {
            id: 'whipz_east_wing',
            x: rightX,
            y: bayY,
            w: rightW,
            h: bayH,
            height: 68,
            style: 'highstreet_shop',
            wallColor: '#334155',
            roofColor: '#1e293b',
            frontSide: 'south',
            awningColor: '#0369a1',
          });
        }
        continue;
      }

      // Special Slot C: CROW HEATH POLICE STATION (row 12, col 10 — Met Custody Suite & Parked Carrier Vans!)
      if (row === POLICE_STATION_SLOT.row && col === POLICE_STATION_SLOT.col) {
        const yardH = 186;
        const stationY = iy0 + yardH + 14;
        const stationH = Math.max(220, iy1 - stationY - 12);
        const centerX = ix0 + Math.floor(iw * 0.5);

        policeStation = {
          id: 'crow_heath_police_station',
          name: 'CROW HEATH POLICE STATION',
          x: ix0 + 20,
          y: stationY,
          w: iw - 40,
          h: stationH,
          releaseX: centerX,
          releaseY: iy0 + 38,
          custodyDoorX: centerX,
          custodyDoorY: stationY - 18,
        };

        // Police custody yard apron facing Crow Heath High Street (zero overlap with station building!)
        addRoad(cell, {
          x: ix0 + 34,
          y: cellY + northRoadH,
          w: iw - 68,
          h: CURB_MARGIN + yardH - 12,
          kind: 'carpark',
        });

        // Main brick & slate Crow Heath Police Station block with Met blue signage
        addBuilding(cell, {
          id: 'crow_heath_police_station_bldg',
          x: ix0 + 20,
          y: stationY,
          w: iw - 40,
          h: stationH,
          height: 116,
          style: 'police_station',
          wallColor: '#334155',
          roofColor: '#1e293b',
          trimColor: '#2563eb',
          frontSide: 'north',
          sign: {
            text: 'CROW HEATH POLICE STATION',
            subtext: 'METROPOLITAN CUSTODY SUITE',
            side: 'north',
            bgColor: '#0f172a',
            textColor: '#93c5fd',
            glowColor: '#3b82f6',
          },
          hasCommsAntennas: true,
          hasVents: true,
        });

        // Two parked Met Police Carrier Vans flanking the custody forecourt (solid collisions!)
        addParkedCar(cell, {
          x: ix0 + 130,
          y: iy0 + 104,
          angle: -Math.PI * 0.5,
          width: 40,
          length: 84,
          collisionRadius: 24,
          bodyColor: '#f8fafc',
          roofColor: '#e2e8f0',
          isSaloon: false,
          isPoliceVan: true,
        });
        addParkedCar(cell, {
          x: ix1 - 130,
          y: iy0 + 104,
          angle: -Math.PI * 0.5,
          width: 40,
          length: 84,
          collisionRadius: 24,
          bodyColor: '#f8fafc',
          roofColor: '#e2e8f0',
          isSaloon: false,
          isPoliceVan: true,
        });
        continue;
      }

      // Special Slot C2: CROW HEATH GENERAL HOSPITAL (row 12, col 14 — NHS A&E & LAS Ambulance Bay!)
      if (row === HOSPITAL_SLOT.row && col === HOSPITAL_SLOT.col) {
        const bayH = 196;
        const hospY = iy0 + bayH + 14;
        const hospH = Math.max(240, iy1 - hospY - 12);
        const centerX = ix0 + Math.floor(iw * 0.5);

        hospital = {
          id: 'crow_heath_general_hospital',
          name: 'CROW HEATH GENERAL HOSPITAL',
          x: ix0 + 18,
          y: hospY,
          w: iw - 36,
          h: hospH,
          doorX: centerX,
          doorY: hospY - 16,
          bayX: centerX,
          bayY: iy0 + 96,
        };

        // Drive-in LAS Ambulance Bay forecourt facing Crow Heath High Street
        addRoad(cell, {
          x: ix0 + 26,
          y: cellY + northRoadH,
          w: iw - 52,
          h: CURB_MARGIN + bayH - 8,
          kind: 'carpark',
        });

        // Main NHS white & blue Crow Heath General Hospital building
        addBuilding(cell, {
          id: 'crow_heath_general_hospital_bldg',
          x: ix0 + 18,
          y: hospY,
          w: iw - 36,
          h: hospH,
          height: 146,
          style: 'hospital',
          wallColor: '#e2e8f0',
          roofColor: '#cbd5e1',
          trimColor: '#0284c7',
          frontSide: 'north',
          sign: {
            text: 'CROW HEATH GENERAL HOSPITAL',
            subtext: 'NHS ACCIDENT & EMERGENCY · A&E',
            side: 'north',
            bgColor: '#005eb8',
            textColor: '#ffffff',
            glowColor: '#38bdf8',
          },
          hasCommsAntennas: true,
          hasVents: true,
          hasWaterTanks: true,
        });

        // Concrete kerb bollards & benches flanking the A&E drop-off bay
        addProp(cell, {
          kind: 'street_bench',
          x: ix0 + 62,
          y: hospY - 22,
          w: 36,
          h: 12,
          angle: 0,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'london_bin',
          x: ix1 - 58,
          y: hospY - 22,
          w: 14,
          h: 14,
          angle: 0,
          smashable: true,
          solid: false,
        });
        continue;
      }

      // Special Slot D: MAJOR ESTATE 1A — CROW HEATH ESTATE: HERON HOUSE + DEVON'S SAFE HOUSE (row 14, col 12)
      if (row === SAFE_HOUSE_SLOT.row && col === SAFE_HOUSE_SLOT.col) {
        const towerW = Math.min(352, Math.floor(iw * 0.53));
        const towerH = 224;
        const towerX = ix0 + 8;
        const towerY = iy0 + 8;

        // Dedicated residents' parking bay / open lock-up bay directly outside Heron House
        const driveW = 244;
        const driveH = 196;
        const driveX = towerX + Math.floor((towerW - driveW) * 0.5);
        const driveY = iy1 - driveH - 6;

        safeHouse = {
          id: 'devons_safe_house',
          name: "DEVON'S SAFE HOUSE",
          doorX: towerX + towerW * 0.5,
          doorY: towerY + towerH + 28,
          radius: 48,
          drivewayX: driveX,
          drivewayY: driveY,
          drivewayW: driveW,
          drivewayH: driveH,
        };

        // Courtyard tarmac plaza between Heron House canopy and Devon's residents' bay
        addRoad(cell, {
          x: towerX + 12,
          y: towerY + towerH + 8,
          w: towerW - 24,
          h: driveY - (towerY + towerH + 8) + 8,
          kind: 'courtyard',
        });

        // Concrete driveway apron connecting south estate road cleanly into Devon's protected residents' bay
        addRoad(cell, {
          x: driveX,
          y: driveY,
          w: driveW,
          h: iy1 - driveY + CURB_MARGIN + 20,
          kind: 'carpark',
        });

        // Lush green grass lawn verge beside Heron House
        addEstateLawn(cell, {
          x: ix0 + 8,
          y: towerY + towerH + 18,
          w: Math.max(40, towerX - ix0 - 10),
          h: driveY - (towerY + towerH + 24),
          hasIronRailings: false,
        });

        // Heron House — 15-story warm ochre-brown brick point-block housing Devon's Safe House at ground-floor canopy
        addBuilding(cell, {
          id: 'devons_safe_house_bldg',
          x: towerX,
          y: towerY,
          w: towerW,
          h: towerH,
          height: 178,
          style: 'safe_house',
          estateVariant: 'brick_deck_plinth',
          blockName: 'HERON HOUSE',
          wallColor: '#8d6e4c',
          roofColor: '#475569',
          brickTone: 'yellow_stock',
          trimColor: '#38bdf8',
          frontSide: 'south',
          hasLiftHousing: true,
          hasCommsAntennas: true,
          hasGroundCanopy: true,
          hasWaterTanks: true,
          hasSatelliteDishes: true,
        });

        // Central green tarmac MUGA football cage right beside Heron House
        const eastX = towerX + towerW + 24;
        const eastW = Math.max(210, ix1 - eastX - 8);
        addCourt(cell, {
          x: eastX,
          y: iy0 + 16,
          w: eastW,
          h: 222,
          surface: 'football_green',
        });

        // Brick communal bin shed in mid-east courtyard
        addBuilding(cell, {
          id: 'crow_heath_bin_shed_w',
          x: eastX + 8,
          y: iy0 + 276,
          w: 112,
          h: 70,
          height: 36,
          style: 'bin_shed',
          wallColor: '#7c4a36',
          roofColor: '#475569',
          brickTone: 'red_brick',
          frontSide: 'west',
        });

        // Numbered corrugated metal lock-up garages-en-bloc in south-east corner
        addBuilding(cell, {
          id: 'crow_heath_garages_se',
          x: eastX,
          y: iy1 - 152,
          w: eastW,
          h: 142,
          height: 42,
          style: 'garages_en_bloc',
          wallColor: '#57534e',
          roofColor: '#44403c',
          terraceUnits: 6,
          frontSide: 'north',
        });

        // Concrete estate speed hump across Devon's residents' bay entrance
        addSpeedBump(cell, {
          x: driveX + 24,
          y: iy1 - 24,
          w: driveW - 48,
          h: 16,
          orientation: 'horizontal',
        });

        // Yellow-and-black anti-vehicle bollards (74px clear gap: foot/hatchbacks pass, Met vans blocked!)
        const cutY = iy0 + Math.floor(ih * 0.56);
        addBollard(cell, { x: ix1 - 14, y: cutY - 37, radius: 7 });
        addBollard(cell, { x: ix1 - 14, y: cutY + 37, radius: 7 });
        addBollard(cell, { x: ix0 + 28, y: driveY + 24, radius: 7 });
        addBollard(cell, { x: ix0 + 28, y: driveY + 98, radius: 7 });

        // Courtyard trees, graffiti, fly-tipped junk & London estate street furniture
        addTree(cell, eastX + eastW - 44, iy0 + 310, 22);
        addGraffiti(cell, {
          x: eastX + eastW * 0.5,
          y: iy1 - 196,
          w: 120,
          h: 22,
          text: 'CROW HEATH',
          primaryColor: '#38bdf8',
          accentColor: '#facc15',
          orientation: 'horizontal',
        });
        addGraffiti(cell, {
          x: eastX + 64,
          y: iy0 + 354,
          w: 84,
          h: 18,
          text: 'HERON 777',
          primaryColor: '#f97316',
          accentColor: '#f8fafc',
          orientation: 'horizontal',
        });
        addProp(cell, {
          kind: 'tipped_bin',
          x: eastX + 138,
          y: iy0 + 316,
          w: 24,
          h: 18,
          angle: 0.4,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'old_couch',
          x: eastX + 184,
          y: iy0 + 382,
          w: 36,
          h: 18,
          angle: -0.15,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'post_box',
          x: ix0 + 22,
          y: iy1 + 12,
          w: 16,
          h: 16,
          angle: 0,
          smashable: false,
          solid: true,
        });
        addEstateSign(cell, {
          x: ix0 + 134,
          y: iy1 + 10,
          title: 'CROW HEATH ESTATE',
          subtitle: "HERON HOUSE · DEVON'S BLOCK",
          orientation: 'horizontal',
        });
        continue;
      }

      // Special Slot D2: MAJOR ESTATE 1B — CROW HEATH ESTATE: KESTREL HOUSE (row 14, col 13)
      if (row === CROW_HEATH_KESTREL_SLOT.row && col === CROW_HEATH_KESTREL_SLOT.col) {
        const towerW = 328;
        const towerH = 224;
        // Central residents' parking court
        addRoad(cell, {
          x: ix0 + 18,
          y: iy0 + towerH + 34,
          w: iw - 210,
          h: ih - towerH - 214,
          kind: 'carpark',
        });

        // Lush green estate lawn around Kestrel House
        addEstateLawn(cell, {
          x: ix0 + towerW + 30,
          y: iy0 + 114,
          w: Math.max(96, ix1 - 178 - (ix0 + towerW + 30)),
          h: 118,
          hasPath: true,
        });

        // Kestrel House — Matching warm ochre-brown brick tower with cream ground plinth (cohesive with Heron House!)
        addBuilding(cell, {
          id: 'crow_heath_kestrel_tower',
          x: ix0 + 14,
          y: iy0 + 12,
          w: towerW,
          h: towerH,
          height: 172,
          style: 'brutalist_estate',
          estateVariant: 'brick_deck_plinth',
          blockName: 'KESTREL HOUSE',
          wallColor: '#8d6e4c',
          roofColor: '#475569',
          brickTone: 'yellow_stock',
          frontSide: 'south',
          hasLiftHousing: true,
          hasCommsAntennas: true,
          hasGroundCanopy: true,
          hasWaterTanks: true,
          hasSatelliteDishes: true,
        });

        // Surrounding 6-story warm ochre-brown brick deck-access slab with cream ground plinth (East)
        addBuilding(cell, {
          id: 'crow_heath_brick_east',
          x: ix1 - 166,
          y: iy0 + 12,
          w: 156,
          h: 418,
          height: 108,
          style: 'balcony_estate',
          estateVariant: 'brick_deck_plinth',
          wallColor: '#8a6b49',
          roofColor: '#475569',
          brickTone: 'yellow_stock',
          frontSide: 'west',
          hasStairwellTower: true,
          hasWaterTanks: true,
        });

        // Surrounding 6-story warm ochre-brown brick deck-access slab (South-West)
        addBuilding(cell, {
          id: 'crow_heath_brick_sw',
          x: ix0 + 14,
          y: iy1 - 156,
          w: 328,
          h: 146,
          height: 106,
          style: 'balcony_estate',
          estateVariant: 'brick_deck_plinth',
          wallColor: '#8d6e4c',
          roofColor: '#475569',
          brickTone: 'yellow_stock',
          frontSide: 'north',
          hasStairwellTower: true,
        });

        // Numbered corrugated metal lock-up garages-en-bloc (South-East)
        addBuilding(cell, {
          id: 'crow_heath_kestrel_garages',
          x: ix1 - 284,
          y: iy1 - 144,
          w: 274,
          h: 134,
          height: 40,
          style: 'garages_en_bloc',
          wallColor: '#52525b',
          roofColor: '#3f3f46',
          terraceUnits: 6,
          frontSide: 'north',
        });

        // Brick communal bin shed
        addBuilding(cell, {
          id: 'crow_heath_kestrel_bins',
          x: ix0 + towerW + 38,
          y: iy0 + 26,
          w: 112,
          h: 72,
          height: 36,
          style: 'bin_shed',
          wallColor: '#7c4a36',
          roofColor: '#475569',
          brickTone: 'red_brick',
          frontSide: 'south',
        });

        // Residents' parked cars in courtyard
        for (let p = 0; p < 4; p++) {
          const pal = PARKED_CAR_PALETTE[(p * 3 + 2) % PARKED_CAR_PALETTE.length];
          addParkedCar(cell, {
            x: ix0 + 78 + p * 98,
            y: iy0 + towerH + 108,
            angle: Math.PI / 2,
            width: 31,
            length: 58,
            collisionRadius: 17.2,
            bodyColor: pal.body,
            roofColor: pal.roof,
            isSaloon: p % 2 === 0,
          });
        }

        // Anti-vehicle bollards on west link to Heron House (74px clear gap)
        const cutY = iy0 + Math.floor(ih * 0.56);
        addBollard(cell, { x: ix0 + 14, y: cutY - 37, radius: 7 });
        addBollard(cell, { x: ix0 + 14, y: cutY + 37, radius: 7 });
        addSpeedBump(cell, {
          x: ix0 + towerW + 46,
          y: iy0 + 150,
          w: 100,
          h: 16,
          orientation: 'horizontal',
        });
        addTree(cell, ix0 + towerW + 96, iy0 + 196, 22);
        addGraffiti(cell, {
          x: ix1 - 148,
          y: iy1 - 152,
          w: 116,
          h: 22,
          text: 'KESTREL SE25',
          primaryColor: '#ef4444',
          accentColor: '#f8fafc',
          orientation: 'horizontal',
        });
        addProp(cell, {
          kind: 'old_mattress',
          x: ix0 + towerW + 152,
          y: iy0 + 76,
          w: 30,
          h: 18,
          angle: 0.25,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'skip',
          x: ix0 + 62,
          y: iy0 + towerH + 224,
          w: 44,
          h: 24,
          angle: 0,
          smashable: false,
          solid: true,
          color: '#eab308',
        });
        addEstateSign(cell, {
          x: ix0 + 140,
          y: iy0 - 10,
          title: 'CROW HEATH ESTATE',
          subtitle: 'KESTREL HOUSE · RESIDENTS ONLY',
          orientation: 'horizontal',
        });
        continue;
      }

      // Special Slot D3: SMALL INFILL ESTATE 1 — CEDAR CLOSE (row 11, col 13 — tucked directly off Crow Heath High Street!)
      if (row === CEDAR_CLOSE_SLOT.row && col === CEDAR_CLOSE_SLOT.col) {
        // Residents' parking court tucked cleanly north of Grace Tabernacle Church + east driveway apron to High Street
        addRoad(cell, {
          x: ix0 + 216,
          y: iy0 + 296,
          w: iw - 236,
          h: 334,
          kind: 'carpark',
        });
        addRoad(cell, {
          x: ix0 + 476,
          y: iy0 + 630,
          w: iw - 496,
          h: ih - 630 + CURB_MARGIN + 18,
          kind: 'carpark',
        });

        // Green grass front verge in Cedar Close
        addEstateLawn(cell, {
          x: ix0 + 216,
          y: iy0 + 196,
          w: iw - 352,
          h: 88,
          hasPath: true,
        });

        // Two cohesive 1970s crimson-red & dark-timber cladded council terrace rows with pitched roofs (IMG_1397!)
        addBuilding(cell, {
          id: 'cedar_close_north',
          x: ix0 + 12,
          y: iy0 + 12,
          w: iw - 24,
          h: 162,
          height: 62,
          style: 'brick_estate',
          estateVariant: 'cladded_terrace',
          roofType: 'pitched_h',
          terraceUnits: 6,
          wallColor: '#7f2424',
          roofColor: '#3b332d',
          brickTone: 'red_brick',
          frontSide: 'south',
        });
        addBuilding(cell, {
          id: 'cedar_close_west',
          x: ix0 + 12,
          y: iy0 + 212,
          w: 174,
          h: ih - 224,
          height: 62,
          style: 'brick_estate',
          estateVariant: 'cladded_terrace',
          roofType: 'pitched_v',
          terraceUnits: 5,
          wallColor: '#5c3422',
          roofColor: '#3b332d',
          brickTone: 'red_brick',
          frontSide: 'east',
        });

        // Small brick communal bin store in NE court corner
        addBuilding(cell, {
          id: 'cedar_close_bin_store',
          x: ix1 - 120,
          y: iy0 + 212,
          w: 108,
          h: 72,
          height: 34,
          style: 'bin_shed',
          wallColor: '#825c40',
          roofColor: '#475569',
          brickTone: 'yellow_stock',
          frontSide: 'west',
        });

        // Residents' parked cars in Cedar Close court
        for (let p = 0; p < 4; p++) {
          const pal = PARKED_CAR_PALETTE[(p * 2 + 5) % PARKED_CAR_PALETTE.length];
          addParkedCar(cell, {
            x: ix0 + 276 + p * 96,
            y: iy0 + 344,
            angle: Math.PI / 2,
            width: 31,
            length: 58,
            collisionRadius: 17.2,
            bodyColor: pal.body,
            roofColor: pal.roof,
            isSaloon: p % 2 === 1,
          });
        }

        // Anti-vehicle bollards along grass verge & entrance speed hump
        addBollard(cell, { x: ix0 + 216, y: iy1 - 24, radius: 7 });
        addBollard(cell, { x: ix0 + 290, y: iy1 - 24, radius: 7 });
        addSpeedBump(cell, {
          x: ix1 - 240,
          y: iy1 - 28,
          w: 112,
          h: 16,
          orientation: 'horizontal',
        });
        addTree(cell, ix1 - 68, iy0 + 356, 22);
        addTree(cell, ix0 + 240, iy0 + 248, 18);
        addProp(cell, {
          kind: 'phone_box',
          x: ix1 - 28,
          y: iy1 + 12,
          w: 18,
          h: 18,
          angle: 0,
          smashable: false,
          solid: true,
        });
        addProp(cell, {
          kind: 'tipped_bin',
          x: ix1 - 138,
          y: iy0 + 248,
          w: 24,
          h: 18,
          angle: 0.6,
          smashable: true,
          solid: false,
        });
        addGraffiti(cell, {
          x: ix0 + 194,
          y: iy0 + 388,
          w: 18,
          h: 96,
          text: 'CEDAR',
          primaryColor: '#22c55e',
          accentColor: '#f8fafc',
          orientation: 'vertical',
        });
        addEstateSign(cell, {
          x: ix0 + 160,
          y: iy1 + 10,
          title: 'CEDAR CLOSE',
          subtitle: 'INFILL ESTATE · RESIDENTS ONLY',
          orientation: 'horizontal',
        });
        continue;
      }

      // Special Slot D4: SMALL INFILL ESTATE 2 — MILLBROOK COURT (row 8, col 13 — right near The Viaduct Arches!)
      if (row === MILLBROOK_COURT_SLOT.row && col === MILLBROOK_COURT_SLOT.col) {
        // Green estate lawn at Millbrook Court
        addEstateLawn(cell, {
          x: ix0 + 20,
          y: iy0 + 256,
          w: 220,
          h: Math.max(96, ih - 420),
          hasPath: true,
        });

        // Single tall 18-story warm-brick & concrete point-block tower
        addBuilding(cell, {
          id: 'millbrook_court_tower',
          x: ix0 + 14,
          y: iy0 + 14,
          w: 334,
          h: 224,
          height: 176,
          style: 'brutalist_estate',
          estateVariant: 'brick_deck_plinth',
          blockName: 'MILLBROOK COURT',
          wallColor: '#8c6e4e',
          roofColor: '#4b5563',
          brickTone: 'yellow_stock',
          frontSide: 'south',
          hasLiftHousing: true,
          hasCommsAntennas: true,
          hasGroundCanopy: true,
          hasWaterTanks: true,
          hasSatelliteDishes: true,
        });

        // Compact green 5-a-side MUGA cage beside the tower
        addCourt(cell, {
          x: ix1 - 306,
          y: iy0 + 18,
          w: 292,
          h: 218,
          surface: 'football_green',
        });

        // 6 numbered corrugated lock-up garages-en-bloc
        addBuilding(cell, {
          id: 'millbrook_garages',
          x: ix0 + 14,
          y: iy1 - 148,
          w: 364,
          h: 136,
          height: 40,
          style: 'garages_en_bloc',
          wallColor: '#57534e',
          roofColor: '#44403c',
          terraceUnits: 6,
          frontSide: 'north',
        });

        // Brick communal bin shed
        addBuilding(cell, {
          id: 'millbrook_bin_shed',
          x: ix1 - 134,
          y: iy1 - 122,
          w: 118,
          h: 84,
          height: 36,
          style: 'bin_shed',
          wallColor: '#784836',
          roofColor: '#475569',
          brickTone: 'red_brick',
          frontSide: 'west',
        });

        // Anti-vehicle bollards (74px clear gap) & concrete speed hump
        const midX = ix0 + Math.floor(iw * 0.54);
        addBollard(cell, { x: midX - 37, y: iy1 - 24, radius: 7 });
        addBollard(cell, { x: midX + 37, y: iy1 - 24, radius: 7 });
        addSpeedBump(cell, {
          x: ix0 + 110,
          y: iy0 + 340,
          w: 120,
          h: 16,
          orientation: 'horizontal',
        });

        addTree(cell, ix1 - 210, iy0 + 356, 22);
        addGraffiti(cell, {
          x: ix0 + 196,
          y: iy1 - 156,
          w: 126,
          h: 22,
          text: 'MILLBROOK',
          primaryColor: '#a855f7',
          accentColor: '#facc15',
          orientation: 'horizontal',
        });
        addProp(cell, {
          kind: 'old_fridge',
          x: ix1 - 158,
          y: iy1 - 80,
          w: 20,
          h: 22,
          angle: 0.2,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'tipped_bin',
          x: ix1 - 188,
          y: iy1 - 66,
          w: 24,
          h: 18,
          angle: -0.45,
          smashable: true,
          solid: false,
        });
        addEstateSign(cell, {
          x: ix0 + 148,
          y: iy0 - 10,
          title: 'MILLBROOK COURT',
          subtitle: 'VIADUCT ARCHES · COUNCIL ESTATE',
          orientation: 'horizontal',
        });
        continue;
      }

      // Special Slot E: SOUTHGATE CROP HOUSE (row 16, col 9 — Safe Zero-Heat Indoor Grow House!)
      if (row === GROW_HOUSE_SLOT.row && col === GROW_HOUSE_SLOT.col) {
        const yardH = 186;
        const yardY = iy1 - yardH - 6;
        const bldgX = ix0 + 28;
        const bldgY = iy0 + 14;
        const bldgW = iw - 56;
        const bldgH = Math.max(210, yardY - bldgY - 38);
        const doorX = bldgX + bldgW * 0.5;
        const doorY = bldgY + bldgH + 30;

        growHouse = {
          id: 'southgate_crop_house',
          name: 'SOUTHGATE CROP HOUSE',
          buildingId: 'southgate_crop_house_bldg',
          x: bldgX,
          y: bldgY,
          w: bldgW,
          h: bldgH,
          doorX,
          doorY,
          radius: 48,
        };

        // Concrete yard apron strictly south of the building, cleanly between the two flanking containers
        addRoad(cell, {
          x: ix0 + 116,
          y: bldgY + bldgH + 6,
          w: iw - 232,
          h: iy1 - (bldgY + bldgH + 6) + CURB_MARGIN + 18,
          kind: 'carpark',
        });

        addBuilding(cell, {
          id: 'southgate_crop_house_bldg',
          x: bldgX,
          y: bldgY,
          w: bldgW,
          h: bldgH,
          height: 82,
          style: 'grow_house',
          wallColor: '#4a3d36',
          roofColor: '#2b323b',
          trimColor: '#22c55e',
          frontSide: 'south',
          brickTone: 'red_brick',
          hasVents: true,
          sign: {
            text: 'SOUTHGATE CROP HOUSE',
            subtext: 'SAFE INDOOR GROW & SELL · 0★ HEAT',
            side: 'south',
            bgColor: '#0b2116',
            textColor: '#86efac',
            glowColor: '#22c55e',
          },
        });

        // Industrial yard containers flanking the yard entrance
        addBuilding(cell, {
          id: 'growhouse_container_w',
          x: ix0 + 8,
          y: yardY + 12,
          w: 96,
          h: yardH - 22,
          height: 36,
          style: 'shipping_container',
          wallColor: '#065f46',
          roofColor: '#047857',
        });
        addBuilding(cell, {
          id: 'growhouse_container_e',
          x: ix1 - 104,
          y: yardY + 12,
          w: 96,
          h: yardH - 22,
          height: 36,
          style: 'shipping_container',
          wallColor: '#334155',
          roofColor: '#475569',
        });

        addEstateSign(cell, {
          x: ix0 + 135,
          y: iy1 + 10,
          title: 'SOUTHGATE SIDINGS',
          subtitle: 'UNIT 9B · EXTRACTOR LOCK-UP',
          orientation: 'horizontal',
        });
        continue;
      }

      // Special Slot F: MASSIVE "SAINSBURIES" SUPERSTORE (row 13, col 10)
      if (row === SAINSBURIES_STORE_SLOT.row && col === SAINSBURIES_STORE_SLOT.col) {
        const storeX = ix0 + 14;
        const storeY = iy0 + 18;
        const storeW = 584;
        const storeH = 548;

        supermarket = {
          ...supermarket,
          x: storeX,
          y: storeY,
          w: storeW,
          h: storeH,
          entryX: storeX + storeW + 22,
          entryY: storeY + storeH * 0.5,
        };

        // Rear HGV Delivery Bay apron (south of superstore)
        addRoad(cell, {
          x: storeX + 12,
          y: storeY + storeH + 10,
          w: storeW - 24,
          h: iy1 - (storeY + storeH + 10) + CURB_MARGIN + 8,
          kind: 'carpark',
        });

        // East Customer Forecourt Drop-Off & Trolley Plaza facing the Big Carpark across col=11
        addRoad(cell, {
          x: storeX + storeW + 26,
          y: iy0 + 14,
          w: ix1 - (storeX + storeW + 26) + CURB_MARGIN,
          h: storeH + 4,
          kind: 'courtyard',
        });

        const sainsburiesBldg: Building = {
          id: 'sainsburies_superstore_bldg',
          x: storeX,
          y: storeY,
          w: storeW,
          h: storeH,
          height: 112,
          style: 'supermarket',
          wallColor: '#374151',
          roofColor: '#272b33',
          trimColor: '#f97316',
          frontSide: 'east',
          awningColor: '#ea580c',
          hasVents: true,
          hasSkylight: true,
          sign: {
            text: 'SAINSBURIES',
            subtext: 'SUPERSTORE · FRESH FOOD · OPEN 24H',
            side: 'east',
            bgColor: '#ea580c',
            textColor: '#ffffff',
            glowColor: '#fb923c',
            category: 'supermarket',
            badgeText: '24H',
          },
        };
        if (addBuilding(cell, sainsburiesBldg)) {
          attachRobbableShop(
            sainsburiesBldg,
            {
              name: 'Sainsburies Cash Office',
              signText: 'SAINSBURIES',
              subtext: 'SUPERSTORE CASH OFFICE',
              badgeText: '24H',
              bgColor: '#ea580c',
              textColor: '#ffffff',
              glowColor: '#fb923c',
              awningColor: '#ea580c',
              category: 'supermarket',
              payout: 1000,
              wantedStarsDelta: 2,
              keeperFightsBack: false,
            },
            'east'
          );
        }

        // Outdoor fruit & produce stands + flower display along Sainsburies front plaza
        const plazaX = storeX + storeW + 44;
        for (let f = 0; f < 3; f++) {
          const fy = storeY + 62 + f * 74;
          addProp(cell, {
            kind: 'fruit_stand',
            x: plazaX,
            y: fy,
            w: 44,
            h: 20,
            angle: Math.PI * 0.5,
            smashable: true,
            solid: false,
            color: f % 2 === 0 ? '#ea580c' : '#16a34a',
          });
        }

        // Lined-up Sainsburies shopping trolley rows south of the main entrance doors
        for (let t = 0; t < 4; t++) {
          addProp(cell, {
            kind: 'trolley',
            x: plazaX + 18,
            y: storeY + storeH - 156 + t * 24,
            w: 20,
            h: 13,
            angle: 0,
            smashable: true,
            solid: false,
          });
          addProp(cell, {
            kind: 'trolley',
            x: plazaX + 46,
            y: storeY + storeH - 156 + t * 24,
            w: 20,
            h: 13,
            angle: 0,
            smashable: true,
            solid: false,
          });
        }

        // Street benches & litter outside entrance
        addProp(cell, {
          kind: 'street_bench',
          x: plazaX + 66,
          y: storeY + 94,
          w: 36,
          h: 12,
          angle: Math.PI * 0.5,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'street_litter',
          x: plazaX + 80,
          y: storeY + 190,
          w: 22,
          h: 14,
          angle: 0.3,
          smashable: false,
          solid: false,
        });

        // Rear delivery yard: orange-and-white Sainsburies HGV lorry + pallets + crates + skip
        addParkedCar(cell, {
          x: storeX + 180,
          y: storeY + storeH + 92,
          angle: 0,
          width: 46,
          length: 112,
          collisionRadius: 27,
          bodyColor: '#ea580c',
          roofColor: '#f8fafc',
          isSaloon: false,
          isLorry: true,
        });
        addProp(cell, {
          kind: 'pallet',
          x: storeX + 350,
          y: storeY + storeH + 74,
          w: 28,
          h: 24,
          angle: 0.05,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'cardboard_boxes',
          x: storeX + 392,
          y: storeY + storeH + 74,
          w: 26,
          h: 18,
          angle: -0.1,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'milk_crates',
          x: storeX + 430,
          y: storeY + storeH + 76,
          w: 18,
          h: 16,
          angle: 0.12,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'skip',
          x: storeX + 492,
          y: storeY + storeH + 84,
          w: 44,
          h: 24,
          angle: 0,
          smashable: false,
          solid: true,
          color: '#f97316',
        });

        // Extra carpark floodlights along the front plaza
        addLight(cell, { x: plazaX + 52, y: storeY + 80, radius: 185, intensity: 0.65 });
        addLight(cell, { x: plazaX + 52, y: storeY + storeH - 80, radius: 185, intensity: 0.65 });

        addEstateSign(cell, {
          x: storeX + 180,
          y: iy0 - 10,
          title: 'SAINSBURIES SUPERSTORE',
          subtitle: 'BIG CARPARK OPPOSITE · FREE 2H',
          orientation: 'horizontal',
        });
        continue;
      }

      // Special Slot G: MASSIVE "SAINSBURIES" BIG CARPARK (row 13, col 11)
      if (row === SAINSBURIES_CARPARK_SLOT.row && col === SAINSBURIES_CARPARK_SLOT.col) {
        supermarket = {
          ...supermarket,
          carparkX: ix0,
          carparkY: iy0,
          carparkW: iw,
          carparkH: ih,
        };

        // Massive full-block Sainsburies Big Carpark surface
        addRoad(cell, {
          x: ix0,
          y: iy0,
          w: iw,
          h: ih,
          kind: 'carpark',
          label: 'SAINSBURIES CARPARK',
        });

        // Wide drive-in entrance aprons connecting all 4 surrounding streets into the Big Carpark
        const entW = 148;
        const midX = ix0 + Math.floor(iw * 0.5);
        const midY = iy0 + Math.floor(ih * 0.5);
        // West entrance directly across from Sainsburies Superstore
        addRoad(cell, {
          x: cellX + westRoadW,
          y: midY - entW * 0.5,
          w: CURB_MARGIN + 18,
          h: entW,
          kind: 'carpark',
        });
        // North entrance (from Crow Heath High Street / Central Spray Lock-Up)
        addRoad(cell, {
          x: midX - entW * 0.5,
          y: cellY + northRoadH,
          w: entW,
          h: CURB_MARGIN + 18,
          kind: 'carpark',
        });
        // East entrance (from col=12 arterial)
        addRoad(cell, {
          x: ix1 - 12,
          y: midY - entW * 0.5,
          w: CURB_MARGIN + 22,
          h: entW,
          kind: 'carpark',
        });
        // South entrance
        addRoad(cell, {
          x: midX - entW * 0.5,
          y: iy1 - 12,
          w: entW,
          h: CURB_MARGIN + 22,
          kind: 'carpark',
        });

        // Traffic-light pedestrian crossing across col=11 linking Sainsburies Storefront <-> Big Carpark!
        addZebra(cell, {
          x: cellX + 10,
          y: midY - 18,
          w: westRoadW - 20,
          h: 36,
          orientation: 'horizontal',
        });

        // Carpark speed bumps at West & North entrances
        addSpeedBump(cell, {
          x: ix0 + 26,
          y: midY - 54,
          w: 16,
          h: 108,
          orientation: 'vertical',
        });
        addSpeedBump(cell, {
          x: midX - 54,
          y: iy0 + 26,
          w: 108,
          h: 16,
          orientation: 'horizontal',
        });

        // 4 neatly spaced rows of parked shopper cars with wide drivable aisles between them!
        const bayYs = [iy0 + 72, iy0 + 236, iy1 - 236, iy1 - 72];
        const bayXs = [
          ix0 + 112,
          ix0 + 178,
          ix0 + 244,
          ix0 + 310,
          ix1 - 310,
          ix1 - 244,
          ix1 - 178,
          ix1 - 112,
        ];
        let carSeed = 0;
        for (let rIdx = 0; rIdx < bayYs.length; rIdx++) {
          for (let cIdx = 0; cIdx < bayXs.length; cIdx++) {
            carSeed++;
            // Leave ~25% empty parking bays so players can park cleanly and it looks natural
            if ((rIdx * 5 + cIdx * 3) % 4 === 2) continue;
            const pal = PARKED_CAR_PALETTE[(carSeed * 3 + rIdx) % PARKED_CAR_PALETTE.length];
            addParkedCar(cell, {
              x: bayXs[cIdx],
              y: bayYs[rIdx],
              angle: rIdx % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
              width: 30,
              length: 56,
              collisionRadius: 16.5,
              bodyColor: pal.body,
              roofColor: pal.roof,
              isSaloon: carSeed % 2 === 0,
            });
          }
        }

        // Two central Sainsburies orange trolley return shelters with lined-up trolleys
        const corralCoords = [
          { x: midX - 180, y: midY },
          { x: midX + 180, y: midY },
        ];
        for (const cc of corralCoords) {
          for (let t = -1; t <= 1; t++) {
            addProp(cell, {
              kind: 'trolley',
              x: cc.x + t * 20,
              y: cc.y,
              w: 18,
              h: 12,
              angle: 0,
              smashable: true,
              solid: false,
            });
          }
        }

        // Carpark floodlights, perimeter trees & stray shopping junk
        addLight(cell, { x: ix0 + 200, y: iy0 + 200, radius: 200, intensity: 0.62 });
        addLight(cell, { x: ix1 - 200, y: iy0 + 200, radius: 200, intensity: 0.62 });
        addLight(cell, { x: ix0 + 200, y: iy1 - 200, radius: 200, intensity: 0.62 });
        addLight(cell, { x: ix1 - 200, y: iy1 - 200, radius: 200, intensity: 0.62 });

        addTree(cell, ix0 + 34, iy0 + 34, 22);
        addTree(cell, ix1 - 34, iy0 + 34, 22);
        addTree(cell, ix0 + 34, iy1 - 34, 22);
        addTree(cell, ix1 - 34, iy1 - 34, 22);

        addProp(cell, {
          kind: 'bin_bags',
          x: ix0 + 54,
          y: iy1 - 54,
          w: 22,
          h: 15,
          angle: 0,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'street_litter',
          x: midX + 42,
          y: midY + 48,
          w: 24,
          h: 14,
          angle: 0.4,
          smashable: false,
          solid: false,
        });

        addEstateSign(cell, {
          x: ix0 + 145,
          y: iy0 - 10,
          title: 'SAINSBURIES CARPARK',
          subtitle: 'CUSTOMER PARKING · 2H MAX STAY',
          orientation: 'horizontal',
        });
        continue;
      }

      // --- DISTRICT-SPECIFIC DENSE BLOCK GENERATORS ---

      // DISTRICT 1: THE VIADUCT ARCHES & MARKET
      if (row === VIADUCT_ROW) {
        // Split strictly North & South of the Railway Viaduct (7440..7600) so zero overlap occurs!
        const northTop = iy0;
        const northBot = VIADUCT_Y - 28;
        if (northBot - northTop >= 110) {
          const splitW = Math.floor((iw - 24) * 0.5);
          addBuilding(cell, {
            id: `viad_n1_${row}_${col}`,
            x: ix0,
            y: northTop,
            w: splitW,
            h: northBot - northTop,
            height: 68,
            style: 'brick_terrace',
            wallColor: '#7f4232',
            roofColor: '#334155',
            roofType: 'pitched_h',
            terraceUnits: Math.max(4, Math.floor(splitW / 66)),
            frontSide: 'north',
            brickTone: 'red_brick',
          });
          addBuilding(cell, {
            id: `viad_n2_${row}_${col}`,
            x: ix0 + splitW + 24,
            y: northTop,
            w: iw - splitW - 24,
            h: northBot - northTop,
            height: 64,
            style: 'industrial_shed',
            wallColor: '#6d3c2e',
            roofColor: '#292524',
            hasSkylight: true,
          });
        }
        const southTop = VIADUCT_Y + VIADUCT_H + 28;
        const southBot = iy1;
        if (southBot - southTop >= 110) {
          if (col === 12) {
            // HIDDEN BACK-ALLEY MACHETE SHOP ("ARCHES BLADES & SURPLUS") tucked into Viaduct Arch 13!
            const shopW = 248;
            const shopH = Math.min(118, southBot - southTop - 72);
            const shopX = ix0 + 48;
            const shopY = southTop + 56;
            bladeShop = {
              id: 'arches_blades_surplus',
              name: 'ARCHES BLADES & SURPLUS',
              doorX: shopX + shopW * 0.5,
              doorY: shopY - 22,
              radius: 48,
              archLabel: 'ARCH 13',
            };
            addBuilding(cell, {
              id: 'arches_blades_bldg',
              x: shopX,
              y: shopY,
              w: shopW,
              h: shopH,
              height: 54,
              style: 'highstreet_shop',
              wallColor: '#27272a',
              roofColor: '#18181b',
              trimColor: '#ef4444',
              frontSide: 'north',
              awningColor: '#991b1b',
              sign: {
                text: 'ARCHES BLADES & SURPLUS',
                subtext: 'BACK-ALLEY STEEL · CASH ONLY',
                side: 'north',
                bgColor: '#1c1012',
                textColor: '#fca5a5',
                glowColor: '#ef4444',
              },
            });
            // Flanking arch workshop shed east of the blade shop
            const eastX = shopX + shopW + 46;
            const eastW = ix1 - eastX - 10;
            if (eastW >= 120) {
              addBuilding(cell, {
                id: 'viad_blades_east_shed',
                x: eastX,
                y: southTop + 26,
                w: eastW,
                h: Math.min(130, southBot - southTop - 36),
                height: 48,
                style: 'industrial_shed',
                wallColor: '#44403c',
                roofColor: '#292524',
                hasSkylight: true,
              });
            }
            addGraffiti(cell, {
              x: shopX + 24,
              y: VIADUCT_Y + VIADUCT_H + 4,
              w: 196,
              h: 22,
              text: 'ARCHES BLADES',
              primaryColor: '#f87171',
              accentColor: '#e2e8f0',
            });
          } else {
            // Keep the Viaduct Arches south walkway clean & unobstructed (zero oversized bridge stalls!)
            // Vibrant wildstyle graffiti mural under the viaduct wall
            addGraffiti(cell, {
              x: ix0 + 40,
              y: VIADUCT_Y + VIADUCT_H + 4,
              w: 140,
              h: 22,
              text: col % 2 === 0 ? 'CROW HEATH' : 'ARCH WAYZ',
              primaryColor: col % 2 === 0 ? '#facc15' : '#38bdf8',
              accentColor: col % 2 === 0 ? '#ef4444' : '#ec4899',
            });
          }
        }
        continue;
      }

      if (district === 'viaduct_market') {
        // Dense South London shopfront rows & clean open paved pedestrian courtyard/service alley
        const shopH = 172;
        const isRobSlot = ROBBABLE_DISTRICT_SLOTS.has(`${row},${col}`);
        const cat = HIGHSTREET_SHOP_CATALOG[shopIndexCounter % HIGHSTREET_SHOP_CATALOG.length];
        const bNorth: Building = {
          id: `mkt_n_${row}_${col}`,
          x: ix0,
          y: iy0,
          w: iw,
          h: shopH,
          height: 82,
          style: 'highstreet_shop',
          wallColor: '#7c4734',
          roofColor: '#374151',
          frontSide: 'north',
          awningColor: cat.awningColor,
          sign: {
            text: cat.signText,
            subtext: cat.subtext,
            side: 'north',
            bgColor: cat.bgColor,
            textColor: cat.textColor,
            glowColor: cat.glowColor,
            category: cat.category,
            badgeText: cat.badgeText,
          },
          hasVents: true,
        };
        if (addBuilding(cell, bNorth)) {
          spawnShopfrontProduceAndProps(cell, bNorth, cat, 'north', row + col);
          if (isRobSlot) {
            attachRobbableShop(bNorth, cat, 'north');
          }
          shopIndexCounter++;
        }

        // Open paved courtyard & service alley between shop rows (oversized striped stall blocks removed)
        const midY = iy0 + shopH + 26;
        const midH = ih - shopH * 2 - 52;
        if (midH >= 96) {
          addProp(cell, {
            kind: 'cardboard_boxes',
            x: ix0 + 28,
            y: midY + 18,
            w: 22,
            h: 16,
            angle: 0.2,
            smashable: true,
            solid: false,
          });
          addProp(cell, {
            kind: 'milk_crates',
            x: ix1 - 28,
            y: midY + 24,
            w: 18,
            h: 15,
            angle: -0.15,
            smashable: true,
            solid: false,
          });
          const alleyY = midY + 42;
          const alleyH = iy1 - shopH - 12 - alleyY;
          if (alleyH >= 48) {
            addRoad(cell, {
              x: ix0 + 18,
              y: alleyY,
              w: iw - 36,
              h: alleyH,
              kind: 'alley',
            });
          }
        }

        // South brick parade (includes walk-in Viaduct takeaway chicken shops)
        const isViaductFood = col % 4 === 1;
        const viaductFoodNames = [
          'VIADUCT FRIED CHICKEN',
          'ARCHES WINGS & CHIPS',
          'MARKET BOSSMAN GRILL',
          'SOUTHGATE PERI PERI',
        ];
        const viaductFoodTitle = viaductFoodNames[Math.abs(row + col) % viaductFoodNames.length];
        const catS = isViaductFood
          ? {
              name: viaductFoodTitle,
              signText: viaductFoodTitle,
              subtext: 'WINGS £6 · CHIPS £8 · BURGER £10',
              badgeText: 'HALAL',
              bgColor: '#9a3412',
              textColor: '#fef3c7',
              glowColor: '#f97316',
              awningColor: '#ea580c',
              category: 'chicken_shop' as ShopCategory,
              payout: 300,
              wantedStarsDelta: 1,
              keeperFightsBack: false,
            }
          : HIGHSTREET_SHOP_CATALOG[(shopIndexCounter + 1) % HIGHSTREET_SHOP_CATALOG.length];
        const bSouth: Building = {
          id: `mkt_s_${row}_${col}`,
          x: ix0,
          y: iy1 - shopH,
          w: iw,
          h: shopH,
          height: 78,
          style: 'highstreet_shop',
          wallColor: '#8d6542',
          roofColor: '#334155',
          frontSide: 'south',
          awningColor: catS.awningColor,
          sign: {
            text: catS.signText,
            subtext: catS.subtext,
            side: 'south',
            bgColor: catS.bgColor,
            textColor: catS.textColor,
            glowColor: catS.glowColor,
            category: catS.category,
            badgeText: catS.badgeText,
          },
          hasVents: true,
        };
        if (addBuilding(cell, bSouth)) {
          spawnShopfrontProduceAndProps(cell, bSouth, catS, 'south', row + col + 2);
          if (isViaductFood) {
            attachFoodShop(
              bSouth,
              viaductFoodTitle,
              'WINGS · CHICKEN & CHIPS · BURGERS',
              'south'
            );
          }
        }
        continue;
      }

      // DISTRICT 2: CROW HEATH CENTRAL & HIGH STREET
      if (district === 'central_highstreet') {
        const isRobCell = ROBBABLE_DISTRICT_SLOTS.has(`${row},${col}`);
        const paradeH = 196;

        // Split block cleanly into North Victorian 3-story shop parade + Rear Service Alley + South Shop Parade
        const unitCount = 3;
        const gap = 10;
        const unitW = Math.floor((iw - gap * (unitCount - 1)) / unitCount);
        const chosenRobUnit = (row * 3 + col) % unitCount;
        const robOnNorth = row === 12 || (row !== 11 && (row + col) % 2 === 0);

        for (let u = 0; u < unitCount; u++) {
          const ux = ix0 + u * (unitW + gap);
          const catN = HIGHSTREET_SHOP_CATALOG[(shopIndexCounter + u) % HIGHSTREET_SHOP_CATALOG.length];
          const makeNorthRob = isRobCell && robOnNorth && u === chosenRobUnit;
          const bN: Building = {
            id: `hs_n_${row}_${col}_${u}`,
            x: ux,
            y: iy0,
            w: unitW,
            h: paradeH,
            height: 94 + (u % 2) * 14,
            style: 'highstreet_shop',
            wallColor: u % 2 === 0 ? '#8c553b' : '#9a7b4f',
            roofColor: '#2d3540',
            frontSide: 'north',
            brickTone: u % 2 === 0 ? 'red_brick' : 'yellow_stock',
            awningColor: catN.awningColor,
            sign: {
              text: catN.signText,
              subtext: catN.subtext,
              side: 'north',
              bgColor: catN.bgColor,
              textColor: catN.textColor,
              glowColor: catN.glowColor,
              category: catN.category,
              badgeText: catN.badgeText,
            },
            hasVents: true,
            hasSatelliteDishes: u === 1,
          };
          if (addBuilding(cell, bN)) {
            spawnShopfrontProduceAndProps(cell, bN, catN, 'north', row * 7 + col + u);
            if (makeNorthRob) {
              attachRobbableShop(bN, catN, 'north');
            } else if (catN.category === 'chicken_shop' && (row + col + u) % 2 === 0) {
              attachFoodShop(
                bN,
                catN.signText,
                'WINGS · CHICKEN & CHIPS · BURGERS',
                'north'
              );
            }
          }

          const isFeaturedTakeaway = row === 11 && col === 11 && u === 1;
          const catS = isFeaturedTakeaway
            ? {
                name: 'Crow Heath Fried Chicken',
                signText: 'CROW HEATH CHICKEN',
                subtext: 'WINGS £6 · CHIPS £8 · BURGER £10',
                badgeText: 'HALAL',
                bgColor: '#9a3412',
                textColor: '#fef3c7',
                glowColor: '#f97316',
                awningColor: '#ea580c',
                category: 'chicken_shop' as ShopCategory,
                payout: 300,
                wantedStarsDelta: 1,
                keeperFightsBack: false,
              }
            : HIGHSTREET_SHOP_CATALOG[(shopIndexCounter + u + 4) % HIGHSTREET_SHOP_CATALOG.length];
          const makeSouthRob = !isFeaturedTakeaway && isRobCell && !robOnNorth && u === chosenRobUnit;
          const bS: Building = {
            id: `hs_s_${row}_${col}_${u}`,
            x: ux,
            y: iy1 - paradeH,
            w: unitW,
            h: paradeH,
            height: 94 + ((u + 1) % 2) * 14,
            style: 'highstreet_shop',
            wallColor: u % 2 === 0 ? '#96744c' : '#854d37',
            roofColor: '#2f3742',
            frontSide: 'south',
            brickTone: u % 2 === 0 ? 'yellow_stock' : 'red_brick',
            awningColor: catS.awningColor,
            sign: {
              text: catS.signText,
              subtext: catS.subtext,
              side: 'south',
              bgColor: catS.bgColor,
              textColor: catS.textColor,
              glowColor: catS.glowColor,
              category: catS.category,
              badgeText: catS.badgeText,
            },
            hasVents: true,
          };
          if (addBuilding(cell, bS)) {
            spawnShopfrontProduceAndProps(cell, bS, catS, 'south', row * 5 + col + u + 1);
            if (makeSouthRob) {
              attachRobbableShop(bS, catS, 'south');
            } else if (isFeaturedTakeaway || catS.category === 'chicken_shop') {
              attachFoodShop(
                bS,
                catS.signText,
                'WINGS · CHICKEN & CHIPS · BURGERS',
                'south'
              );
            }
          }
        }
        shopIndexCounter += 2;

        // Fill middle core with brick rear courtyard flats / service yards so ZERO empty grey wasteland exists
        const midY = iy0 + paradeH + 42;
        const midH = iy1 - paradeH - 42 - midY;
        if (midH >= 130) {
          addRoad(cell, {
            x: ix0,
            y: iy0 + paradeH + 4,
            w: iw,
            h: 34,
            kind: 'alley',
          });
          // Back-alley urban junk (wheelie bins, cardboard boxes, bin bags)
          addProp(cell, {
            kind: 'cardboard_boxes',
            x: ix0 + 48,
            y: iy0 + paradeH + 18,
            w: 22,
            h: 15,
            angle: 0.14,
            smashable: true,
            solid: false,
          });
          addProp(cell, {
            kind: 'bin_bags',
            x: ix1 - 54,
            y: iy0 + paradeH + 20,
            w: 20,
            h: 14,
            angle: 0,
            smashable: true,
            solid: false,
          });
          addBuilding(cell, {
            id: `hs_core_w_${row}_${col}`,
            x: ix0 + 16,
            y: midY,
            w: Math.floor(iw * 0.44),
            h: midH,
            height: 72,
            style: 'brick_terrace',
            wallColor: '#7a523c',
            roofColor: '#374151',
            roofType: 'pitched_h',
            terraceUnits: 6,
            frontSide: 'north',
            brickTone: 'red_brick',
          });
          addBuilding(cell, {
            id: `hs_core_e_${row}_${col}`,
            x: ix0 + Math.floor(iw * 0.52),
            y: midY,
            w: Math.floor(iw * 0.45),
            h: midH,
            height: 76,
            style: 'brick_terrace',
            wallColor: '#8d6c48',
            roofColor: '#334155',
            roofType: 'pitched_h',
            terraceUnits: 6,
            frontSide: 'south',
            brickTone: 'yellow_stock',
          });
        }

        // Authentic High Street street furniture: K6 red phone boxes, bus shelters, benches, litter, railings
        addProp(cell, {
          kind: 'phone_box',
          x: ix0 + 26,
          y: cellY + northRoadH + 14,
          w: 16,
          h: 16,
          angle: 0,
          smashable: false,
          solid: true,
        });
        if (row === 12 && col % 2 === 0) {
          addProp(cell, {
            kind: 'bus_shelter',
            x: ix0 + iw * 0.5,
            y: cellY + northRoadH + 12,
            w: 56,
            h: 16,
            angle: 0,
            smashable: true,
            solid: false,
          });
        } else {
          addProp(cell, {
            kind: 'street_bench',
            x: ix0 + iw * 0.5,
            y: cellY + northRoadH + 11,
            w: 34,
            h: 11,
            angle: 0,
            smashable: true,
            solid: false,
          });
        }
        addProp(cell, {
          kind: 'street_litter',
          x: ix0 + 132,
          y: cellY + northRoadH + 6,
          w: 22,
          h: 12,
          angle: 0.25,
          smashable: false,
          solid: false,
        });
        // UK pedestrian safety curb guardrail & orange roadwork traffic cones
        addProp(cell, {
          kind: 'railing',
          x: ix1 - 76,
          y: cellY + northRoadH + 8,
          w: 52,
          h: 6,
          angle: 0,
          smashable: true,
          solid: false,
        });
        if (col % 2 === 1) {
          addProp(cell, {
            kind: 'traffic_cone',
            x: ix0 + 78,
            y: cellY + northRoadH + 6,
            w: 12,
            h: 12,
            angle: 0,
            smashable: true,
            solid: false,
          });
        }
        continue;
      }

      // DISTRICT 3: MAJOR ESTATE 2 — BLACKTHORN ESTATE & CROW HEATH TOWERS
      if (district === 'towers_blackthorn') {
        const isTowerBlock = (row + col) % 2 === 0;
        const towerNames = ['BLACKTHORN HOUSE', 'ROOKERY TOWER', 'SWALLOW BLOCK', 'LARKSPUR HOUSE'];

        if (isTowerBlock) {
          // Tall 2.5D Brutalist Council Tower Blocks (12-16 stories) connected by elevated sky-walkway!
          const tW = Math.floor(iw * 0.36);
          const tH = Math.floor(ih * 0.36);
          addBuilding(cell, {
            id: `tower_nw_${row}_${col}`,
            x: ix0 + 12,
            y: iy0 + 12,
            w: tW,
            h: tH,
            height: 170 + (col % 3) * 14,
            style: 'brutalist_estate',
            estateVariant: 'brutalist_dark',
            blockName: towerNames[(row + col) % towerNames.length],
            wallColor: '#6b7280',
            roofColor: '#4b5563',
            hasLiftHousing: true,
            hasCommsAntennas: true,
            hasGroundCanopy: true,
            hasWaterTanks: true,
            hasSatelliteDishes: true,
          });
          addBuilding(cell, {
            id: `tower_se_${row}_${col}`,
            x: ix1 - tW - 12,
            y: iy1 - tH - 12,
            w: tW,
            h: tH,
            height: 160 + (row % 3) * 14,
            style: 'brutalist_estate',
            estateVariant: 'brutalist_dark',
            blockName: towerNames[(row + col + 2) % towerNames.length],
            wallColor: '#71717a',
            roofColor: '#52525b',
            hasLiftHousing: true,
            hasCommsAntennas: true,
            hasGroundCanopy: true,
            hasSatelliteDishes: true,
          });

          // Open tarmac plaza between the two brutalist towers (no floating mid-air sky-walkway roof!)

          // Fenced red/green tarmac basketball / football MUGA cage in the North-East courtyard
          addCourt(cell, {
            x: ix1 - Math.floor(iw * 0.42) - 18,
            y: iy0 + 24,
            w: Math.floor(iw * 0.4),
            h: Math.floor(ih * 0.34),
            surface: (row + col) % 4 === 0 ? 'football_green' : 'basketball_red',
          });

          // Corrugated Council Lock-Up Garages en bloc in South-West corner
          addBuilding(cell, {
            id: `garages_sw_${row}_${col}`,
            x: ix0 + 16,
            y: iy1 - 150,
            w: Math.floor(iw * 0.42),
            h: 134,
            height: 40,
            style: 'garages_en_bloc',
            wallColor: '#57534e',
            roofColor: '#44403c',
            terraceUnits: 6,
            frontSide: 'north',
          });

          // Brick communal bin shed beside garage block
          addBuilding(cell, {
            id: `bins_blk_${row}_${col}`,
            x: ix0 + 18,
            y: iy1 - 242,
            w: 102,
            h: 64,
            height: 34,
            style: 'bin_shed',
            wallColor: '#784836',
            roofColor: '#475569',
            brickTone: 'red_brick',
            frontSide: 'east',
          });

          // Estate Bollard Shortcut (74px center-to-center -> hatchbacks fit, Police Carrier blocked!)
          const bBaseX = ix0 + Math.floor(iw * 0.48);
          const bBaseY = iy0 + 22;
          addBollard(cell, { x: bBaseX - 37, y: bBaseY, radius: 7 });
          addBollard(cell, { x: bBaseX + 37, y: bBaseY, radius: 7 });
          addBollard(cell, { x: bBaseX - 37, y: iy1 - 22, radius: 7 });
          addBollard(cell, { x: bBaseX + 37, y: iy1 - 22, radius: 7 });

          if (col % 3 === 1 && row % 3 === 1) {
            addEstateSign(cell, {
              x: ix0 + Math.floor(iw * 0.5),
              y: iy0 - 10,
              title: 'BLACKTHORN ESTATE',
              subtitle: 'SOUTH LONDON BOROUGH · RESIDENTS ONLY',
              orientation: 'horizontal',
            });
          }
        } else {
          // 100% COHESIVE GREY-ON-GREY BRUTALIST DECK-ACCESS SLABS (IMG_1385: weathered dark concrete,
          // olive-green glazed stairwell vertical shafts, concrete undercroft pillars, curved estate access road!)
          const wingH = 166;
          const isRobSlot = ROBBABLE_DISTRICT_SLOTS.has(`${row},${col}`);
          const cat = HIGHSTREET_SHOP_CATALOG[shopIndexCounter % HIGHSTREET_SHOP_CATALOG.length];
          const stairTint: 'olive' | 'blue' = 'olive';

          // Green grass verge strip along brutalist courtyard edge
          addEstateLawn(cell, {
            x: ix0 + Math.floor(iw * 0.47),
            y: iy0 + wingH + 22,
            w: Math.max(92, Math.floor(iw * 0.24)),
            h: 82,
          });

          const isBlkFood = !isRobSlot && (row + col * 2) % 3 === 0;
          const blkFoodNames = [
            'BLACKTHORN FRIED CHICKEN',
            'ROOKERY WINGS & GRILL',
            'SWALLOW BURGER BOX',
          ];
          const blkFoodTitle = blkFoodNames[(row + col) % blkFoodNames.length];

          const northWalkup: Building = {
            id: `blk_n_${row}_${col}`,
            x: ix0 + 10,
            y: iy0 + 10,
            w: iw - 20,
            h: wingH,
            height: 122,
            style: isRobSlot || isBlkFood ? 'highstreet_shop' : 'balcony_estate',
            estateVariant: 'brutalist_dark',
            wallColor: '#69645d',
            roofColor: '#3f3f46',
            frontSide: isRobSlot || isBlkFood ? 'north' : 'south',
            hasStairwellTower: !isRobSlot && !isBlkFood,
            hasUndercroft: !isRobSlot && !isBlkFood,
            stairwellTint: stairTint,
            hasSatelliteDishes: !isRobSlot && !isBlkFood,
            hasWaterTanks: true,
            awningColor: isBlkFood ? '#ea580c' : isRobSlot ? cat.awningColor : undefined,
            sign: isBlkFood
              ? {
                  text: blkFoodTitle,
                  subtext: 'WINGS £6 · CHIPS £8 · BURGER £10',
                  side: 'north',
                  bgColor: '#9a3412',
                  textColor: '#fef3c7',
                  glowColor: '#f97316',
                  category: 'chicken_shop',
                  badgeText: 'HALAL',
                }
              : isRobSlot
              ? {
                  text: cat.signText,
                  subtext: cat.subtext,
                  side: 'north',
                  bgColor: cat.bgColor,
                  textColor: cat.textColor,
                  glowColor: cat.glowColor,
                  category: cat.category,
                  badgeText: cat.badgeText,
                }
              : undefined,
          };
          if (addBuilding(cell, northWalkup)) {
            if (isRobSlot) {
              spawnShopfrontProduceAndProps(cell, northWalkup, cat, 'north', row + col);
              attachRobbableShop(northWalkup, cat, 'north');
              shopIndexCounter++;
            } else if (isBlkFood) {
              attachFoodShop(
                northWalkup,
                blkFoodTitle,
                'WINGS · CHICKEN & CHIPS · BURGERS',
                'north'
              );
            }
          }

          addBuilding(cell, {
            id: `blk_s_${row}_${col}`,
            x: ix0 + 10,
            y: iy1 - wingH - 10,
            w: iw - 20,
            h: wingH,
            height: 118,
            style: 'balcony_estate',
            estateVariant: 'brutalist_dark',
            wallColor: '#635f59',
            roofColor: '#3f3f46',
            frontSide: 'north',
            hasStairwellTower: true,
            hasUndercroft: true,
            stairwellTint: 'olive',
            hasSatelliteDishes: true,
            hasWaterTanks: true,
          });

          // Courtyard lock-up garages, brick bin shed & speed bump + estate bollards
          addBuilding(cell, {
            id: `blk_mid_${row}_${col}`,
            x: ix0 + 28,
            y: iy0 + wingH + 56,
            w: Math.floor(iw * 0.42),
            h: Math.max(96, ih - wingH * 2 - 112),
            height: 40,
            style: 'garages_en_bloc',
            wallColor: '#52525b',
            roofColor: '#3f3f46',
            terraceUnits: 5,
            frontSide: 'east',
          });
          addBuilding(cell, {
            id: `blk_bins_${row}_${col}`,
            x: ix1 - 140,
            y: iy0 + wingH + 62,
            w: 98,
            h: 64,
            height: 34,
            style: 'bin_shed',
            wallColor: '#6b655e',
            roofColor: '#475569',
            frontSide: 'west',
          });
          addSpeedBump(cell, {
            x: ix1 - 170,
            y: iy0 + Math.floor(ih * 0.5) + 46,
            w: 110,
            h: 18,
            orientation: 'horizontal',
          });
          // Bollards on east pedestrian cut-through (74px clear pair)
          const bx = ix1 - 12;
          const by = iy0 + Math.floor(ih * 0.5);
          addBollard(cell, { x: bx, y: by - 37, radius: 7 });
          addBollard(cell, { x: bx, y: by + 37, radius: 7 });

          if (col % 3 === 0 && row % 2 === 1) {
            addEstateSign(cell, {
              x: ix0 + 130,
              y: iy0 - 10,
              title: 'BLACKTHORN ESTATE',
              subtitle: 'SPEED LIMIT 10 MPH · NO BALL GAMES',
              orientation: 'horizontal',
            });
          }
        }

        // Council skips, overflowing bin bags, fly-tipped estate junk & courtyard trees
        addTree(cell, ix0 + iw * 0.5, iy0 + ih * 0.5, 22);
        addProp(cell, {
          kind: 'skip',
          x: ix0 + 62,
          y: iy0 + ih * 0.5,
          w: 44,
          h: 24,
          angle: 0,
          smashable: false,
          solid: true,
          color: '#eab308',
        });
        addProp(cell, {
          kind: 'bin_bags',
          x: ix0 + 104,
          y: iy0 + ih * 0.5 + 8,
          w: 22,
          h: 16,
          angle: 0,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: (row + col) % 3 === 0 ? 'old_couch' : (row + col) % 3 === 1 ? 'old_mattress' : 'tipped_bin',
          x: ix1 - 88,
          y: iy0 + ih * 0.5 + 16,
          w: (row + col) % 3 === 0 ? 34 : 26,
          h: 18,
          angle: 0.35,
          smashable: true,
          solid: false,
        });
        continue;
      }

      // DISTRICT 4: MAJOR ESTATE 3 — ASHFIELD BRICK ESTATE (row <= 7) & MAJOR ESTATE 4 — MOORLAND WALK-UPS (row > 7)
      if (district === 'ashfield_moorland') {
        const isMoorland = row > 7;
        const blockThick = isMoorland ? 160 : 152;
        const isRobSlot = ROBBABLE_DISTRICT_SLOTS.has(`${row},${col}`);
        const cat = HIGHSTREET_SHOP_CATALOG[shopIndexCounter % HIGHSTREET_SHOP_CATALOG.length];

        if (isMoorland) {
          // MAJOR ESTATE 4 — MOORLAND WALK-UPS: 100% COHESIVE WHITE-ON-WHITE Modernist Concrete slabs,
          // recessed balconies with subtle terracotta inner accents, elevated sky-walkways, lush estate lawns & curved roads!
          if (iw > 340 && ih > blockThick * 2 + 80) {
            addRoad(cell, {
              x: ix0 + 142,
              y: iy0 + blockThick + 22,
              w: iw - 178,
              h: ih - blockThick * 2 - 44,
              kind: 'courtyard',
            });
            addEstateLawn(cell, {
              x: ix0 + 158,
              y: iy0 + blockThick + 34,
              w: Math.max(120, Math.floor((iw - 210) * 0.45)),
              h: Math.max(90, ih - blockThick * 2 - 68),
              hasPath: true,
            });
          }
          const isMoorFood = !isRobSlot && (row + col) % 3 === 0;
          const moorFoodNames = [
            'MOORLAND BOSSMAN GRILL',
            'WESTSIDE PERI PERI',
            'MOORLAND CHICKEN & CHIPS',
          ];
          const moorFoodTitle = moorFoodNames[(row + col) % moorFoodNames.length];
          const bTop: Building = {
            id: `moor_n_${row}_${col}`,
            x: ix0 + 10,
            y: iy0 + 10,
            w: iw - 20,
            h: blockThick,
            height: 118,
            style: isRobSlot || isMoorFood ? 'highstreet_shop' : 'balcony_estate',
            estateVariant: 'modernist_white',
            wallColor: '#e2e8f0',
            roofColor: '#94a3b8',
            frontSide: isRobSlot || isMoorFood ? 'north' : 'south',
            hasStairwellTower: !isRobSlot && !isMoorFood,
            hasUndercroft: !isRobSlot && !isMoorFood,
            stairwellTint: 'blue',
            hasSatelliteDishes: !isRobSlot && !isMoorFood,
            hasWaterTanks: true,
            awningColor: isMoorFood ? '#ea580c' : isRobSlot ? cat.awningColor : undefined,
            sign: isMoorFood
              ? {
                  text: moorFoodTitle,
                  subtext: 'WINGS £6 · CHIPS £8 · BURGER £10',
                  side: 'north',
                  bgColor: '#9a3412',
                  textColor: '#fef3c7',
                  glowColor: '#f97316',
                  category: 'chicken_shop',
                  badgeText: 'GRILL',
                }
              : isRobSlot
              ? {
                  text: cat.signText,
                  subtext: cat.subtext,
                  side: 'north',
                  bgColor: cat.bgColor,
                  textColor: cat.textColor,
                  glowColor: cat.glowColor,
                  category: cat.category,
                  badgeText: cat.badgeText,
                }
              : undefined,
          };
          if (addBuilding(cell, bTop)) {
            if (isRobSlot) {
              spawnShopfrontProduceAndProps(cell, bTop, cat, 'north', row + col);
              attachRobbableShop(bTop, cat, 'north');
              shopIndexCounter++;
            } else if (isMoorFood) {
              attachFoodShop(
                bTop,
                moorFoodTitle,
                'WINGS · CHICKEN & CHIPS · BURGERS',
                'north'
              );
            }
          }

          addBuilding(cell, {
            id: `moor_s_${row}_${col}`,
            x: ix0 + 10,
            y: iy1 - blockThick - 10,
            w: iw - 20,
            h: blockThick,
            height: 114,
            style: 'balcony_estate',
            estateVariant: 'modernist_white',
            wallColor: '#dce4ee',
            roofColor: '#94a3b8',
            frontSide: 'north',
            hasStairwellTower: true,
            hasUndercroft: true,
            stairwellTint: 'blue',
            hasSatelliteDishes: true,
            hasWaterTanks: true,
          });

          // Tight service court concrete bin store
          addBuilding(cell, {
            id: `moor_bins_${row}_${col}`,
            x: ix0 + 26,
            y: iy0 + blockThick + 56,
            w: 102,
            h: 66,
            height: 34,
            style: 'bin_shed',
            wallColor: '#cbd5e1',
            roofColor: '#64748b',
            frontSide: 'east',
          });

          // Tight bollard-guarded service court entrances (74px clear gaps on west & east)
          const midY = iy0 + Math.floor(ih * 0.5);
          addBollard(cell, { x: ix0 + 14, y: midY - 37, radius: 7 });
          addBollard(cell, { x: ix0 + 14, y: midY + 37, radius: 7 });
          addBollard(cell, { x: ix1 - 14, y: midY - 37, radius: 7 });
          addBollard(cell, { x: ix1 - 14, y: midY + 37, radius: 7 });

          const pal = PARKED_CAR_PALETTE[(row * 5 + col) % PARKED_CAR_PALETTE.length];
          addParkedCar(cell, {
            x: ix1 - 122,
            y: midY - 12,
            angle: 0,
            width: 31,
            length: 58,
            collisionRadius: 17.2,
            bodyColor: pal.body,
            roofColor: pal.roof,
            isSaloon: true,
          });
          addProp(cell, {
            kind: (row + col) % 2 === 0 ? 'old_fridge' : 'tipped_bin',
            x: ix0 + 148,
            y: iy0 + blockThick + 86,
            w: 22,
            h: 20,
            angle: 0.2,
            smashable: true,
            solid: false,
          });
          if (col % 2 === 1 && row % 2 === 0) {
            addEstateSign(cell, {
              x: ix0 + 135,
              y: iy0 - 10,
              title: 'MOORLAND WALK-UPS',
              subtitle: 'ELEVATED DECKS · SERVICE COURT',
              orientation: 'horizontal',
            });
          }
          continue;
        }

        // MAJOR ESTATE 3 — ASHFIELD BRICK ESTATE: 100% COHESIVE 1930s LCC RED-BROWN BRICK MANSION COURTYARDS
        // (IMG_1393 / IMG_1395 / IMG_1396: deep red-brown brick on brick, pitched clay-tile roofs, brick chimneys,
        // recessed brick balconies with white fascia & black wrought-iron Juliet railings, lush green central lawns
        // with black iron perimeter railings, paved garden footpaths, mature trees & curved residential estate roads!)
        const wingY = iy0 + blockThick + 34;
        const wingH = ih - blockThick * 2 - 68;
        const ashHasBins = wingH >= 140 && (row + col) % 2 === 0;
        const ashHasGarages = wingH >= 140 && !ashHasBins && iw > 520;
        const ashStructH = ashHasGarages ? 84 : ashHasBins ? 64 : 0;
        const ashStructY = iy1 - blockThick - 22 - ashStructH;

        if (iw > 340 && ih > blockThick * 2 + 80) {
          const fullCourtH = ih - blockThick * 2 - 32;
          const courtH =
            ashStructH > 0
              ? Math.max(84, ashStructY - (iy0 + blockThick + 16) - 14)
              : fullCourtH;
          addRoad(cell, {
            x: ix0 + 162,
            y: iy0 + blockThick + 16,
            w: iw - 324,
            h: courtH,
            kind: 'courtyard',
          });
          // Lush central LCC estate grass lawn framed by black wrought-iron courtyard railings & stone footpath!
          addEstateLawn(cell, {
            x: ix0 + 186,
            y: iy0 + blockThick + 30,
            w: Math.max(120, iw - 372),
            h: Math.max(76, courtH - 28),
            hasIronRailings: true,
            hasPath: true,
          });
        }

        const isAshTakeaway =
          !isRobSlot &&
          ((row === 5 && col === 5) || (row === 4 && col === 7) || (row === 6 && col === 3));
        const ashFoodName =
          row === 5 && col === 5
            ? 'ASHFIELD WINGS & GRILL'
            : row === 4 && col === 7
            ? 'ASHFIELD BURGER BAR'
            : 'ASHFIELD PERI WINGS';
        const bTop: Building = {
          id: `ash_n_${row}_${col}`,
          x: ix0 + 8,
          y: iy0 + 8,
          w: iw - 16,
          h: blockThick,
          height: 88,
          style: isRobSlot || isAshTakeaway ? 'highstreet_shop' : 'brick_estate',
          estateVariant: 'lcc_brick',
          roofType: 'pitched_h',
          wallColor: '#7b3f30',
          roofColor: '#4e3529',
          frontSide: 'north',
          brickTone: 'red_brick',
          awningColor: isAshTakeaway ? '#ea580c' : isRobSlot ? cat.awningColor : undefined,
          sign: isAshTakeaway
            ? {
                text: ashFoodName,
                subtext: 'WINGS £6 · CHIPS £8 · BURGER £10',
                side: 'north',
                bgColor: '#9a3412',
                textColor: '#fef3c7',
                glowColor: '#f97316',
                category: 'chicken_shop',
                badgeText: 'HOT FOOD',
              }
            : isRobSlot
            ? {
                text: cat.signText,
                subtext: cat.subtext,
                side: 'north',
                bgColor: cat.bgColor,
                textColor: cat.textColor,
                glowColor: cat.glowColor,
                category: cat.category,
                badgeText: cat.badgeText,
              }
            : undefined,
          hasWaterTanks: false,
        };
        if (addBuilding(cell, bTop)) {
          if (isRobSlot) {
            spawnShopfrontProduceAndProps(cell, bTop, cat, 'north', row + col);
            attachRobbableShop(bTop, cat, 'north');
            shopIndexCounter++;
          } else if (isAshTakeaway) {
            attachFoodShop(
              bTop,
              ashFoodName,
              'WINGS · CHICKEN & CHIPS · BURGERS',
              'north'
            );
          }
        }

        // West & East cohesive LCC red-brown brick mansion wings with pitched tiled roofs & chimneys!
        if (wingH >= 140) {
          addBuilding(cell, {
            id: `ash_w_${row}_${col}`,
            x: ix0 + 8,
            y: wingY,
            w: 146,
            h: wingH,
            height: 86,
            style: 'brick_estate',
            estateVariant: 'lcc_brick',
            roofType: 'pitched_v',
            wallColor: '#753b2d',
            roofColor: '#4e3529',
            brickTone: 'red_brick',
            frontSide: 'east',
          });
          addBuilding(cell, {
            id: `ash_e_${row}_${col}`,
            x: ix1 - 154,
            y: wingY,
            w: 146,
            h: wingH,
            height: 86,
            style: 'brick_estate',
            estateVariant: 'lcc_brick',
            roofType: 'pitched_v',
            wallColor: '#7c4031',
            roofColor: '#4e3529',
            brickTone: 'red_brick',
            frontSide: 'west',
          });

          // Brick communal bin shed or numbered courtyard garages tucked cleanly south of the lawn court
          if (ashHasBins) {
            addBuilding(cell, {
              id: `ash_bins_${row}_${col}`,
              x: ix0 + Math.floor(iw * 0.5) - 52,
              y: ashStructY,
              w: 104,
              h: 64,
              height: 34,
              style: 'bin_shed',
              wallColor: '#783d2e',
              roofColor: '#4e3529',
              brickTone: 'red_brick',
              frontSide: 'north',
            });
          } else if (ashHasGarages) {
            addBuilding(cell, {
              id: `ash_garages_${row}_${col}`,
              x: ix0 + Math.floor(iw * 0.5) - 108,
              y: ashStructY,
              w: 216,
              h: 84,
              height: 38,
              style: 'garages_en_bloc',
              wallColor: '#57534e',
              roofColor: '#44403c',
              terraceUnits: 4,
              frontSide: 'north',
            });
          }

          // Fluttering courtyard washing lines strung between the brick mansion wings!
          addWashing(cell, {
            x1: ix0 + 160,
            y1: wingY + wingH * 0.24,
            x2: ix1 - 160,
            y2: wingY + wingH * 0.27,
            colors: ['#f8fafc', '#38bdf8', '#facc15', '#ef4444', '#a7f3d0'],
          });
          addWashing(cell, {
            x1: ix0 + 160,
            y1: wingY + wingH * 0.78,
            x2: ix1 - 160,
            y2: wingY + wingH * 0.74,
            colors: ['#cbd5e1', '#fb923c', '#f8fafc', '#60a5fa'],
          });
        }

        // South cohesive LCC red-brown brick mansion wings with pitched tiled roofs & bollard courtyard gateway
        const halfW = Math.floor((iw - 110) * 0.5);
        addBuilding(cell, {
          id: `ash_sw_${row}_${col}`,
          x: ix0 + 8,
          y: iy1 - blockThick - 8,
          w: halfW,
          h: blockThick,
          height: 86,
          style: 'brick_estate',
          estateVariant: 'lcc_brick',
          roofType: 'pitched_h',
          wallColor: '#7a3e2f',
          roofColor: '#4e3529',
          brickTone: 'red_brick',
          frontSide: 'north',
        });
        addBuilding(cell, {
          id: `ash_se_${row}_${col}`,
          x: ix1 - halfW - 8,
          y: iy1 - blockThick - 8,
          w: halfW,
          h: blockThick,
          height: 86,
          style: 'brick_estate',
          estateVariant: 'lcc_brick',
          roofType: 'pitched_h',
          wallColor: '#763c2d',
          roofColor: '#4e3529',
          brickTone: 'red_brick',
          frontSide: 'north',
        });
        // Bollard gap (74px) in the south walkway
        const midX = ix0 + Math.floor(iw * 0.5);
        addBollard(cell, { x: midX - 37, y: iy1 - 24, radius: 7 });
        addBollard(cell, { x: midX + 37, y: iy1 - 24, radius: 7 });

        // Lush mature estate trees & residents' parked cars
        addTree(cell, ix0 + iw * 0.28, iy0 + ih * 0.44, 24);
        addTree(cell, ix0 + iw * 0.72, iy0 + ih * 0.44, 24);
        addTree(cell, ix0 + iw * 0.5, iy0 + blockThick + 56, 20);
        const pal = PARKED_CAR_PALETTE[(row * 5 + col) % PARKED_CAR_PALETTE.length];
        addParkedCar(cell, {
          x: ix0 + iw * 0.5,
          y: iy0 + blockThick + 28,
          angle: 0,
          width: 31,
          length: 58,
          collisionRadius: 17.2,
          bodyColor: pal.body,
          roofColor: pal.roof,
          isSaloon: false,
        });
        if (col % 3 === 1 && row % 3 === 1) {
          addEstateSign(cell, {
            x: ix0 + 135,
            y: iy0 - 10,
            title: 'ASHFIELD BRICK ESTATE',
            subtitle: 'CROW HEATH HOUSING TRUST · EST. 1936',
            orientation: 'horizontal',
          });
        }
        continue;
      }

      // DISTRICT 5: IRONWORKS & SOUTHGATE SIDINGS (incl. Kestrel Court Sunken Courtyard)
      if (district === 'ironworks_sidings') {
        // Kestrel Court signature sunken concrete bollard courtyard at (row=18, col=8)
        if (row === 18 && col === 8) {
          addSunken(cell, {
            x: ix0 + 140,
            y: iy0 + 140,
            w: iw - 280,
            h: ih - 280,
          });
          addCourt(cell, {
            x: ix0 + 180,
            y: iy0 + 180,
            w: iw - 360,
            h: ih - 360,
          });
          addBuilding(cell, {
            id: 'kestrel_n',
            x: ix0 + 8,
            y: iy0 + 8,
            w: iw - 16,
            h: 112,
            height: 118,
            style: 'balcony_estate',
            wallColor: '#57534e',
            roofColor: '#3f3f46',
            frontSide: 'south',
            hasStairwellTower: true,
          });
          addBuilding(cell, {
            id: 'kestrel_s',
            x: ix0 + 8,
            y: iy1 - 120,
            w: iw - 16,
            h: 112,
            height: 118,
            style: 'balcony_estate',
            wallColor: '#57534e',
            roofColor: '#3f3f46',
            frontSide: 'north',
            hasStairwellTower: true,
          });
          addEstateSign(cell, {
            x: ix0 + iw * 0.5,
            y: iy0 - 10,
            title: 'KESTREL COURT',
            subtitle: 'SUNKEN COURTYARD · NO MOTOR VEHICLES',
            orientation: 'horizontal',
          });
          const midY = iy0 + ih * 0.5;
          addBollard(cell, { x: ix0 + 36, y: midY - 37, radius: 7 });
          addBollard(cell, { x: ix0 + 36, y: midY + 37, radius: 7 });
          addBollard(cell, { x: ix1 - 36, y: midY - 37, radius: 7 });
          addBollard(cell, { x: ix1 - 36, y: midY + 37, radius: 7 });
          continue;
        }

        // Industrial concrete yard + warehouses + shipping containers + parked 2.5D heavy freight lorries!
        const isRobSlot = ROBBABLE_DISTRICT_SLOTS.has(`${row},${col}`);
        const cat = HIGHSTREET_SHOP_CATALOG[shopIndexCounter % HIGHSTREET_SHOP_CATALOG.length];
        const whW = Math.floor(iw * 0.56);
        const whH = Math.floor(ih * 0.44);
        // Clean yard loading lane strictly between north warehouse and south depot shed (zero overlap)
        const yardLaneY = iy0 + whH + 22;
        const yardLaneH = iy1 - 164 - yardLaneY;
        if (yardLaneH >= 48) {
          addRoad(cell, {
            x: ix0 + 14,
            y: yardLaneY,
            w: whW,
            h: yardLaneH,
            kind: 'carpark',
          });
        }
        const mainWh: Building = {
          id: `ind_wh_${row}_${col}`,
          x: ix0 + 14,
          y: iy0 + 14,
          w: whW,
          h: whH,
          height: 82,
          style: isRobSlot ? 'highstreet_shop' : col % 2 === 0 ? 'industrial_shed' : 'rail_depot',
          wallColor: '#475569',
          roofColor: '#334155',
          frontSide: 'north',
          awningColor: isRobSlot ? cat.awningColor : undefined,
          sign: isRobSlot
            ? {
                text: cat.signText,
                subtext: cat.subtext,
                side: 'north',
                bgColor: cat.bgColor,
                textColor: cat.textColor,
                glowColor: cat.glowColor,
                category: cat.category,
                badgeText: cat.badgeText,
              }
            : undefined,
          hasSkylight: true,
          hasVents: true,
        };
        if (addBuilding(cell, mainWh) && isRobSlot) {
          spawnShopfrontProduceAndProps(cell, mainWh, cat, 'north', row + col);
          attachRobbableShop(mainWh, cat, 'north');
          shopIndexCounter++;
        }

        // Stacked colorful shipping containers along the east edge
        const cX = ix0 + whW + 46;
        const cW = Math.min(180, ix1 - cX - 16);
        if (cW >= 90) {
          for (let k = 0; k < 3; k++) {
            const isArmourerUnit = row === 19 && col === 9 && k === 1;
            const colr = isArmourerUnit
              ? '#1e241e'
              : CONTAINER_COLORS[(row + col + k) % CONTAINER_COLORS.length];
            const cY = iy0 + 24 + k * 96;
            addBuilding(cell, {
              id: isArmourerUnit ? 'ironworks_armourer_container_bldg' : `cont_${row}_${col}_${k}`,
              x: cX,
              y: cY,
              w: cW,
              h: 72,
              height: isArmourerUnit ? 56 : 46 + (k === 1 ? 26 : 0),
              style: 'shipping_container',
              wallColor: colr,
              roofColor: isArmourerUnit ? '#141914' : colr,
              trimColor: isArmourerUnit ? '#f59e0b' : undefined,
            });
            if (isArmourerUnit) {
              armourerContainer = {
                id: 'ironworks_underground_armourer',
                name: 'IRONWORKS UNDERGROUND ARMOURER',
                x: cX,
                y: cY,
                w: cW,
                h: 72,
                doorX: cX - 24,
                doorY: cY + 36,
                radius: 46,
                containerLabel: 'CONTAINER 09 · IRONWORKS',
              };
            }
          }
        }

        // South industrial depot shed
        addBuilding(cell, {
          id: `ind_s_${row}_${col}`,
          x: ix0 + 14,
          y: iy1 - 156,
          w: Math.floor(iw * 0.58),
          h: 142,
          height: 68,
          style: 'industrial_shed',
          wallColor: '#52525b',
          roofColor: '#27272a',
          hasSkylight: true,
        });

        // Parked 2.5D Heavy Freight Lorry inside the yard!
        const lPal = LORRY_PALETTE[(row + col) % LORRY_PALETTE.length];
        addParkedCar(cell, {
          x: ix0 + Math.floor(iw * 0.34),
          y: iy0 + whH + 92,
          angle: 0,
          width: 44,
          length: 108,
          collisionRadius: 27,
          bodyColor: lPal.body,
          roofColor: lPal.roof,
          isSaloon: false,
          isLorry: true,
        });

        // Wooden pallets & builder's skips
        addProp(cell, {
          kind: 'pallet',
          x: ix1 - 76,
          y: iy1 - 76,
          w: 28,
          h: 24,
          angle: 0.15,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'skip',
          x: ix1 - 134,
          y: iy1 - 78,
          w: 44,
          h: 24,
          angle: 0,
          smashable: false,
          solid: true,
          color: '#ca8a04',
        });
        addProp(cell, {
          kind: 'cardboard_boxes',
          x: ix1 - 186,
          y: iy1 - 72,
          w: 24,
          h: 16,
          angle: 0.18,
          smashable: true,
          solid: false,
        });
        addProp(cell, {
          kind: 'milk_crates',
          x: ix1 - 44,
          y: iy1 - 110,
          w: 18,
          h: 15,
          angle: -0.1,
          smashable: true,
          solid: false,
        });
        continue;
      }

      // DISTRICT 6: GORSE, ALDER & FINCH TERRACES (CONJOINED VICTORIAN BRICK TERRACED ROWS ON BOTH SIDES OF EVERY STREET!)
      const isRobCorner = ROBBABLE_DISTRICT_SLOTS.has(`${row},${col}`);
      const frontGarden = 22;
      const rearGarden = 38;
      const houseDepth = 114;
      const brickTone: 'yellow_stock' | 'red_brick' =
        (row + col) % 2 === 0 ? 'yellow_stock' : 'red_brick';
      const wallHex = brickTone === 'yellow_stock' ? '#92724c' : '#854634';

      // North-facing terraced row (houses line the south side of the north street!)
      const rowNTop = iy0 + frontGarden;
      const isTerraceFoodCorner =
        !isRobCorner &&
        row >= 2 &&
        row <= 21 &&
        col >= 2 &&
        col <= 21 &&
        row % 5 === 2 &&
        col % 5 === 2;
      if (isRobCorner || isTerraceFoodCorner) {
        // Corner parade shop or Bossman takeaway at west end + terraced row joining seamlessly to the east
        const terraceFoodNames = [
          'GORSE CORNER CHICKEN',
          'ALDER WINGS & CHIPS',
          'FINCH RD BOSSMAN GRILL',
          'SOUTHEND FRIED CHICKEN',
          'BROMLEY RD WINGS',
          'EASTGATE BURGER BAR',
          'NEWCROSS JERK & WINGS',
          'STATION PERI CHICKEN',
        ];
        const terFoodTitle = terraceFoodNames[(row * 3 + col) % terraceFoodNames.length];
        const cat = isTerraceFoodCorner
          ? {
              name: terFoodTitle,
              signText: terFoodTitle,
              subtext: 'WINGS £6 · CHIPS £8 · BURGER £10',
              badgeText: 'HALAL',
              bgColor: '#9a3412',
              textColor: '#fef3c7',
              glowColor: '#f97316',
              awningColor: '#ea580c',
              category: 'chicken_shop' as ShopCategory,
              payout: 300,
              wantedStarsDelta: 1,
              keeperFightsBack: false,
            }
          : HIGHSTREET_SHOP_CATALOG[shopIndexCounter % HIGHSTREET_SHOP_CATALOG.length];
        const cornerW = 196;
        const cornerShop: Building = {
          id: isTerraceFoodCorner ? `ter_food_${row}_${col}` : `ter_shop_${row}_${col}`,
          x: ix0,
          y: iy0,
          w: cornerW,
          h: houseDepth + frontGarden,
          height: 76,
          style: 'highstreet_shop',
          wallColor: wallHex,
          roofColor: '#374151',
          frontSide: 'north',
          brickTone,
          awningColor: cat.awningColor,
          sign: {
            text: cat.signText,
            subtext: cat.subtext,
            side: 'north',
            bgColor: cat.bgColor,
            textColor: cat.textColor,
            glowColor: cat.glowColor,
            category: cat.category,
            badgeText: cat.badgeText,
          },
        };
        if (addBuilding(cell, cornerShop)) {
          spawnShopfrontProduceAndProps(cell, cornerShop, cat, 'north', row + col);
          if (isTerraceFoodCorner) {
            attachFoodShop(
              cornerShop,
              terFoodTitle,
              'WINGS · CHICKEN & CHIPS · BURGERS',
              'north'
            );
          } else {
            attachRobbableShop(cornerShop, cat, 'north');
            shopIndexCounter++;
          }
        }
        const remW = iw - cornerW - 6;
        if (remW >= 180) {
          addBuilding(cell, {
            id: `ter_n_${row}_${col}`,
            x: ix0 + cornerW + 6,
            y: rowNTop,
            w: remW,
            h: houseDepth,
            height: 44,
            style: 'brick_terrace',
            wallColor: wallHex,
            roofColor: '#334155',
            roofType: 'pitched_h',
            terraceUnits: Math.max(6, Math.round(remW / 54)),
            frontSide: 'north',
            brickTone,
            frontGardenDepth: frontGarden,
            rearGardenDepth: rearGarden,
          });
        }
      } else {
        addBuilding(cell, {
          id: `ter_n_${row}_${col}`,
          x: ix0,
          y: rowNTop,
          w: iw,
          h: houseDepth,
          height: 44,
          style: 'brick_terrace',
          wallColor: wallHex,
          roofColor: '#334155',
          roofType: 'pitched_h',
          terraceUnits: Math.max(10, Math.round(iw / 56)),
          frontSide: 'north',
          brickTone,
          frontGardenDepth: frontGarden,
          rearGardenDepth: rearGarden,
        });
      }

      // South-facing terraced row (houses line the north side of the south street!)
      const rowSBot = iy1 - frontGarden;
      const rowSTop = rowSBot - houseDepth;
      addBuilding(cell, {
        id: `ter_s_${row}_${col}`,
        x: ix0,
        y: rowSTop,
        w: iw,
        h: houseDepth,
        height: 44,
        style: 'brick_terrace',
        wallColor: brickTone === 'yellow_stock' ? '#8c6b46' : '#7e4030',
        roofColor: '#2f3a47',
        roofType: 'pitched_h',
        terraceUnits: Math.max(10, Math.round(iw / 56)),
        frontSide: 'south',
        brickTone,
        frontGardenDepth: frontGarden,
        rearGardenDepth: rearGarden,
      });

      // Shared rear back-alleyway & mid-block infill terraced pair so ZERO empty grey gap exists in the block center!
      const midTop = rowNTop + houseDepth + rearGarden + 12;
      const midBot = rowSTop - rearGarden - 12;
      const midAvailH = midBot - midTop;
      if (midAvailH >= 140) {
        // Narrow shared cobbled back-alley strip running east-west through the rear gardens
        addRoad(cell, {
          x: ix0 + 8,
          y: Math.floor((midTop + midBot) * 0.5) - 18,
          w: iw - 16,
          h: 36,
          kind: 'alley',
        });
        // Two dense inner mews terraced rows framing the back alley
        const mewsH = Math.floor((midAvailH - 48) * 0.5);
        if (mewsH >= 64) {
          addBuilding(cell, {
            id: `ter_mews_n_${row}_${col}`,
            x: ix0 + 18,
            y: midTop,
            w: iw - 36,
            h: mewsH,
            height: 42,
            style: 'brick_terrace',
            wallColor: '#7f5b3f',
            roofColor: '#374151',
            roofType: 'pitched_h',
            terraceUnits: Math.max(8, Math.round((iw - 36) / 62)),
            frontSide: 'south',
            brickTone: 'yellow_stock',
          });
          addBuilding(cell, {
            id: `ter_mews_s_${row}_${col}`,
            x: ix0 + 18,
            y: midBot - mewsH,
            w: iw - 36,
            h: mewsH,
            height: 42,
            style: 'brick_terrace',
            wallColor: '#7a4736',
            roofColor: '#334155',
            roofType: 'pitched_h',
            terraceUnits: Math.max(8, Math.round((iw - 36) / 62)),
            frontSide: 'north',
            brickTone: 'red_brick',
          });
        }
      } else if (midAvailH >= 74) {
        addRoad(cell, {
          x: ix0 + 12,
          y: midTop + Math.floor(midAvailH * 0.5) - 18,
          w: iw - 24,
          h: 36,
          kind: 'alley',
        });
        addTree(cell, ix0 + iw * 0.25, midTop + 14, 16);
        addTree(cell, ix0 + iw * 0.75, midBot - 14, 16);
      }

      // Curb-parked civilian cars along BOTH sides of residential terrace streets (136px street -> 74px clear driving center!)
      if (!isRowArterial && !isRb) {
        const parkStartX = cellX + westRoadW + 104;
        const parkEndX = eastLimit - 104;
        let idxP = 0;
        for (let px = parkStartX; px <= parkEndX; px += 126) {
          if ((idxP + row + col) % 3 !== 2) {
            const pNorth = PARKED_CAR_PALETTE[(row * 7 + col * 3 + idxP) % PARKED_CAR_PALETTE.length];
            addParkedCar(cell, {
              x: px,
              y: cellY + 18,
              angle: Math.PI,
              width: 30,
              length: 56,
              collisionRadius: 16.5,
              bodyColor: pNorth.body,
              roofColor: pNorth.roof,
              isSaloon: idxP % 2 === 1,
            });
          }
          if ((idxP + row + col + 1) % 3 !== 2) {
            const pSouth = PARKED_CAR_PALETTE[(row * 5 + col * 11 + idxP) % PARKED_CAR_PALETTE.length];
            addParkedCar(cell, {
              x: px + 26,
              y: cellY + northRoadH - 18,
              angle: 0,
              width: 30,
              length: 56,
              collisionRadius: 16.5,
              bodyColor: pSouth.body,
              roofColor: pSouth.roof,
              isSaloon: idxP % 2 === 0,
            });
          }
          idxP++;
        }
        // Residential speed bump & wheelie bins
        addSpeedBump(cell, {
          x: cellX + 540,
          y: cellY + 34,
          w: 18,
          h: northRoadH - 68,
          orientation: 'vertical',
        });
      }

      // Wheelie bins, bin bags, litter & curb weeds along terraced pavements
      addProp(cell, {
        kind: 'wheelie_bin',
        x: ix0 + 38,
        y: cellY + northRoadH + 14,
        w: 13,
        h: 13,
        angle: 0,
        smashable: true,
        solid: false,
      });
      addProp(cell, {
        kind: 'curb_weeds',
        x: ix0 + 180,
        y: cellY + northRoadH + 4,
        w: 24,
        h: 8,
        angle: 0,
        smashable: false,
        solid: false,
      });
      if ((row + col) % 2 === 0) {
        addProp(cell, {
          kind: 'bin_bags',
          x: ix1 - 44,
          y: cellY + northRoadH + 14,
          w: 20,
          h: 14,
          angle: 0,
          smashable: true,
          solid: false,
        });
      }
      if ((row + col) % 3 === 1) {
        addProp(cell, {
          kind: 'street_litter',
          x: ix0 + 290,
          y: cellY + northRoadH + 7,
          w: 22,
          h: 12,
          angle: 0.3,
          smashable: false,
          solid: false,
        });
      }
    }
  }

  // 2B. GLOBAL SOUTH LONDON STREET FURNITURE, DENSE STREETLIGHTS, 60+ GRAFFITI MURALS & FLY-TIPPED JUNK PASS
  // Runs cleanly across all 576 cells (every district + all 6 council estates) on kerbside pavements with zero building overlap!
  const GRAFFITI_TAGS: Array<{ text: string; primary: string; accent: string }> = [
    { text: 'CROW', primary: '#f97316', accent: '#f8fafc' },
    { text: 'SE25', primary: '#38bdf8', accent: '#facc15' },
    { text: 'HEATH', primary: '#ef4444', accent: '#f8fafc' },
    { text: 'ENDZ', primary: '#a855f7', accent: '#fde047' },
    { text: 'BLKTHRN', primary: '#22c55e', accent: '#f8fafc' },
    { text: 'LDN 020', primary: '#eab308', accent: '#0f172a' },
    { text: 'CRW 777', primary: '#ec4899', accent: '#f8fafc' },
    { text: 'NO FDX', primary: '#f43f5e', accent: '#fef08a' },
    { text: 'SOUTH', primary: '#06b6d4', accent: '#f8fafc' },
    { text: 'ESTATE', primary: '#84cc16', accent: '#1e293b' },
  ];

  const isPointClearOfBuildings = (cell: CityBlockCell, px: number, py: number, pad = 12): boolean => {
    for (let i = 0; i < cell.buildings.length; i++) {
      const b = cell.buildings[i];
      if (px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad) {
        return false;
      }
    }
    return true;
  };

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const cell = cityGrid[row][col];
      const cellX = col * BLOCK_SIZE;
      const cellY = row * BLOCK_SIZE;
      const northRoadH = getRoadWidthForIndex(row);
      const westRoadW = getRoadWidthForIndex(col);
      const isBusRow = row === 12 || row === 8 || row === 16;
      const isBusCol = col === 12 || col === 8 || col === 16;
      const h = hash2D(row * 17 + 5, col * 31 + 11);

      const nKerbY = cellY + northRoadH + 13;
      const wKerbX = cellX + westRoadW + 13;
      const eKerbX = cellX + BLOCK_SIZE - 14;
      const sKerbY = cellY + BLOCK_SIZE - 14;

      // Dense kerbside lampposts along north & west pavements of every city block
      addLight(cell, {
        x: cellX + westRoadW + 265,
        y: nKerbY,
        radius: 155,
        intensity: isBusRow ? 0.62 : 0.48,
      });
      addLight(cell, {
        x: cellX + BLOCK_SIZE - 110,
        y: nKerbY,
        radius: 150,
        intensity: isBusRow ? 0.6 : 0.46,
      });
      addLight(cell, {
        x: wKerbX,
        y: cellY + northRoadH + 310,
        radius: 150,
        intensity: isBusCol ? 0.58 : 0.45,
      });
      if ((row + col) % 2 === 0) {
        addLight(cell, {
          x: wKerbX,
          y: cellY + BLOCK_SIZE - 120,
          radius: 145,
          intensity: 0.46,
        });
      }

      // Black-and-gold London borough litter bins along pavements
      if ((row + col) % 2 === 0 && isPointClearOfBuildings(cell, cellX + westRoadW + 190, nKerbY, 10)) {
        addProp(cell, {
          kind: 'london_bin',
          x: cellX + westRoadW + 190,
          y: nKerbY,
          w: 14,
          h: 14,
          angle: 0,
          smashable: true,
          solid: false,
        });
      }

      // Red London Bus Stop flags along bus routes
      if (isBusRow && col % 2 === 1 && isPointClearOfBuildings(cell, cellX + westRoadW + 340, nKerbY, 10)) {
        addProp(cell, {
          kind: 'bus_stop_pole',
          x: cellX + westRoadW + 340,
          y: nKerbY,
          w: 12,
          h: 12,
          angle: 0,
          smashable: true,
          solid: false,
        });
      }

      // Iconic Royal Mail Red Post Boxes on street corners & estate entrances (~60 across city)
      if ((row * 3 + col) % 9 === 2 && isPointClearOfBuildings(cell, eKerbX - 36, nKerbY + 2, 10)) {
        addProp(cell, {
          kind: 'post_box',
          x: eKerbX - 36,
          y: nKerbY + 2,
          w: 15,
          h: 15,
          angle: 0,
          smashable: false,
          solid: true,
        });
      }

      // Iconic Red K6 London Telephone Boxes on High Streets, markets & estate corners (~50 across city)
      if ((row * 5 + col * 2) % 11 === 4 && isPointClearOfBuildings(cell, wKerbX + 2, sKerbY - 42, 10)) {
        addProp(cell, {
          kind: 'phone_box',
          x: wKerbX + 2,
          y: sKerbY - 42,
          w: 18,
          h: 18,
          angle: 0,
          smashable: false,
          solid: true,
        });
      }

      // Fly-tipped South London junk: tipped wheelie bins, old couches, dumped mattresses & old fridges
      const junkX = wKerbX + 4;
      const junkY = cellY + northRoadH + 185;
      if (isPointClearOfBuildings(cell, junkX, junkY, 12)) {
        if ((row + col * 3) % 6 === 1) {
          addProp(cell, {
            kind: 'tipped_bin',
            x: junkX,
            y: junkY,
            w: 22,
            h: 16,
            angle: (h - 0.5) * 1.1,
            smashable: true,
            solid: false,
          });
        } else if ((row * 2 + col) % 11 === 3) {
          addProp(cell, {
            kind: 'old_couch',
            x: junkX + 4,
            y: junkY,
            w: 34,
            h: 17,
            angle: Math.PI * 0.5 + (h - 0.5) * 0.25,
            smashable: true,
            solid: false,
          });
        } else if ((row * 3 + col * 2) % 10 === 5) {
          addProp(cell, {
            kind: 'old_mattress',
            x: junkX + 3,
            y: junkY,
            w: 28,
            h: 17,
            angle: Math.PI * 0.5 + (h - 0.5) * 0.3,
            smashable: true,
            solid: false,
          });
        } else if ((row + col * 5) % 13 === 7) {
          addProp(cell, {
            kind: 'old_fridge',
            x: junkX + 3,
            y: junkY,
            w: 18,
            h: 20,
            angle: (h - 0.5) * 0.4,
            smashable: true,
            solid: false,
          });
        }
      }

      // Extra bin bags & street litter along estate kerbs & alleys
      if ((row + col) % 3 === 0 && isPointClearOfBuildings(cell, cellX + westRoadW + 460, nKerbY + 4, 10)) {
        addProp(cell, {
          kind: 'bin_bags',
          x: cellX + westRoadW + 460,
          y: nKerbY + 4,
          w: 20,
          h: 14,
          angle: 0,
          smashable: true,
          solid: false,
        });
      }

      // 60+ vibrant spray-paint graffiti throw-ups & tags across estate walls, garages, alleys & viaduct blocks
      const isEstateOrAlley =
        cell.district === 'towers_blackthorn' ||
        cell.district === 'ashfield_moorland' ||
        cell.district === 'viaduct_market' ||
        cell.district === 'ironworks_sidings' ||
        (row + col) % 5 === 0;
      if (isEstateOrAlley && (row * 7 + col * 3) % 5 === 1 && cell.buildings.length > 0) {
        const tag = GRAFFITI_TAGS[(row * 3 + col) % GRAFFITI_TAGS.length];
        const b = cell.buildings[0];
        if (b.w >= 140) {
          addGraffiti(cell, {
            x: b.x + b.w * 0.5,
            y: b.y + b.h + 7,
            w: Math.min(126, b.w * 0.58),
            h: 20,
            text: tag.text,
            primaryColor: tag.primary,
            accentColor: tag.accent,
            orientation: 'horizontal',
          });
        }
      }
    }
  }

  // 3. ELEVATED RED-BRICK RAILWAY VIADUCT (CUTTING FULL 24,000M WIDTH WITH 25 OPEN DRIVE-THROUGH ARCHES!)
  const viaductArches: ViaductArch[] = [];
  for (let col = 0; col < GRID_COLS; col++) {
    const rw = getRoadWidthForIndex(col);
    viaductArches.push({
      x: col * BLOCK_SIZE,
      w: rw,
      open: true,
      label: col % 4 === 0 ? `ARCH ${col + 1}` : undefined,
    });
  }
  // East Perimeter Ring Road Arch
  viaductArches.push({
    x: WORLD_SIZE - ARTERIAL_ROAD_W,
    w: ARTERIAL_ROAD_W,
    open: true,
    label: 'RING ARCH',
  });

  const viaduct: ViaductData = {
    y: VIADUCT_Y,
    h: VIADUCT_H,
    height: 116,
    arches: viaductArches,
  };

  // 4. INTERCONNECTED TRAFFIC NODE GRAPH WITH CONTINUOUS INNER PERIMETER RING ROAD (>= 932px INSIDE WORLD EDGE!)
  // Interior grid r=1..23, c=1..23 (x,y in [1068..23068]) forms a completely closed perimeter ring road
  // well over 500px inside the 24,000x24,000 map boundary so NO AI road lane ever dead-ends into a border wall!
  const NODE_ROWS = GRID_ROWS + 1;
  const NODE_COLS = GRID_COLS + 1;
  const trafficNodes: TrafficNode[] = [];

  const getNodeCenterX = (c: number): number =>
    c === GRID_COLS ? WORLD_SIZE - ARTERIAL_ROAD_W * 0.5 : c * BLOCK_SIZE + getRoadWidthForIndex(c) * 0.5;
  const getNodeCenterY = (r: number): number =>
    r === GRID_ROWS ? WORLD_SIZE - ARTERIAL_ROAD_W * 0.5 : r * BLOCK_SIZE + getRoadWidthForIndex(r) * 0.5;

  for (let r = 0; r < NODE_ROWS; r++) {
    for (let c = 0; c < NODE_COLS; c++) {
      const id = r * NODE_COLS + c;
      const isBorderEdge = r === 0 || r === GRID_ROWS || c === 0 || c === GRID_COLS;
      const isPerimeterRing =
        !isBorderEdge && (r === 1 || r === GRID_ROWS - 1 || c === 1 || c === GRID_COLS - 1);
      const neighbors: number[] = [];

      if (isBorderEdge) {
        // Outer wall-adjacent nodes connect along outer edge AND strictly inward toward the safe perimeter ring
        if (c > 0) neighbors.push(r * NODE_COLS + (c - 1));
        if (c < NODE_COLS - 1) neighbors.push(r * NODE_COLS + (c + 1));
        if (r > 0) neighbors.push((r - 1) * NODE_COLS + c);
        if (r < NODE_ROWS - 1) neighbors.push((r + 1) * NODE_COLS + c);
      } else {
        // Safe interior road graph (1..23): outer roads turn smoothly into the continuous Perimeter Ring Road
        // at 1068px / 23068px (>= 932px inside the 24,000x24,000 map edge) and NEVER route into border walls!
        if (c > 1) neighbors.push(r * NODE_COLS + (c - 1));
        if (c < GRID_COLS - 1) neighbors.push(r * NODE_COLS + (c + 1));
        if (r > 1) neighbors.push((r - 1) * NODE_COLS + c);
        if (r < GRID_ROWS - 1) neighbors.push((r + 1) * NODE_COLS + c);
      }

      const isBusRoute =
        isPerimeterRing ||
        r === 12 ||
        r === 8 ||
        r === 16 ||
        c === 12 ||
        c === 8 ||
        c === 16;

      trafficNodes.push({
        id,
        x: getNodeCenterX(c),
        y: getNodeCenterY(r),
        isBusRoute,
        isPerimeterRing,
        isBorderEdge,
        neighbors,
      });
    }
  }

  // 5. 1500PX DEEP OUTER VISUAL SKYLINE BUFFER (ZERO EMPTY VOID AT ALL 4 BORDERS & CORNERS!)
  const SKYLINE_BAND = 1500;
  const STEP_SPAN = 600;
  const buildSkylineStrip = (
    idPrefix: string,
    xStart: number,
    xEnd: number,
    yStart: number,
    yEnd: number,
    horizontal: boolean
  ) => {
    let idx = 0;
    for (let y = yStart; y < yEnd; y += horizontal ? 240 : STEP_SPAN) {
      for (let x = xStart; x < xEnd; x += horizontal ? STEP_SPAN : 240) {
        const w = Math.min(horizontal ? STEP_SPAN - 36 : 204, xEnd - x);
        const h = Math.min(horizontal ? 204 : STEP_SPAN - 36, yEnd - y);
        if (w < 80 || h < 80) continue;
        const industrial = idx % 4 === 0;
        skylineBuildings.push({
          id: `${idPrefix}_${idx++}`,
          x,
          y,
          w,
          h,
          height: industrial ? 72 : 52,
          style: industrial ? 'industrial_shed' : 'brick_terrace',
          wallColor: industrial ? '#475569' : idx % 2 === 0 ? '#7c533c' : '#8b6a48',
          roofColor: industrial ? '#27272a' : '#2d3748',
          roofType: industrial ? 'flat' : horizontal ? 'pitched_h' : 'pitched_v',
          terraceUnits: industrial ? undefined : 8,
          brickTone: idx % 2 === 0 ? 'red_brick' : 'yellow_stock',
          solid: false,
        });
      }
    }
  };
  // North (-1500..-76), South (24076..25500), West (-1500..-76), East (24076..25500)
  buildSkylineStrip('sky_n', -SKYLINE_BAND, WORLD_SIZE + SKYLINE_BAND, -SKYLINE_BAND, -76, true);
  buildSkylineStrip('sky_s', -SKYLINE_BAND, WORLD_SIZE + SKYLINE_BAND, WORLD_SIZE + 76, WORLD_SIZE + SKYLINE_BAND, true);
  buildSkylineStrip('sky_w', -SKYLINE_BAND, -76, 0, WORLD_SIZE, false);
  buildSkylineStrip('sky_e', WORLD_SIZE + 76, WORLD_SIZE + SKYLINE_BAND, 0, WORLD_SIZE, false);

  // 6. RIVAL STREET CREW TURF SPAWNS ACROSS THE CITY — CONCENTRATED KNIFE CREWS AROUND THE 6 COUNCIL ESTATES!
  // All coordinates sit cleanly on wide block perimeter pavements (offset +212 on arterial, +152 on local, or +984 kerb).
  const rivalPresets: Array<{
    x: number;
    y: number;
    zone: string;
    outfit: string;
    accent: string;
    weapon: 'fists' | MacheteId;
  }> = [
    // === MAJOR ESTATE 1: BLACKTHORN ESTATE & CROW HEATH TOWERS (9 knife/machete, 2 fists) ===
    { x: 18480, y: 9984, zone: 'Blackthorn Estate', outfit: '#18181b', accent: '#ef4444', weapon: 'serrated' },
    { x: 17480, y: 9984, zone: 'Blackthorn Estate', outfit: '#1f2937', accent: '#f97316', weapon: 'rusty' },
    { x: 19480, y: 9984, zone: 'Blackthorn Estate', outfit: '#111827', accent: '#dc2626', weapon: 'tactical' },
    { x: 18152, y: 8480, zone: 'Blackthorn Estate', outfit: '#27272a', accent: '#f59e0b', weapon: 'rusty' },
    { x: 19152, y: 6520, zone: 'Blackthorn Estate', outfit: '#18181b', accent: '#f97316', weapon: 'serrated' },
    { x: 16480, y: 4214, zone: 'Blackthorn Estate', outfit: '#18181b', accent: '#ef4444', weapon: 'tactical' },
    { x: 15152, y: 6520, zone: 'Blackthorn Estate', outfit: '#1f2937', accent: '#38bdf8', weapon: 'rusty' },
    { x: 14560, y: 9984, zone: 'Blackthorn Estate', outfit: '#111827', accent: '#38bdf8', weapon: 'serrated' },
    { x: 20480, y: 8214, zone: 'Blackthorn Estate', outfit: '#0f172a', accent: '#e11d48', weapon: 'rusty' },
    { x: 17520, y: 4214, zone: 'Blackthorn Estate', outfit: '#111827', accent: '#facc15', weapon: 'fists' },
    { x: 21480, y: 6152, zone: 'Blackthorn Estate', outfit: '#1f2937', accent: '#a855f7', weapon: 'fists' },

    // === MAJOR ESTATE 2: ASHFIELD BRICK ESTATE (7 knife/machete, 2 fists) ===
    { x: 5480, y: 4214, zone: 'Ashfield Brick Estate', outfit: '#18181b', accent: '#eab308', weapon: 'rusty' },
    { x: 6480, y: 5152, zone: 'Ashfield Brick Estate', outfit: '#1f2937', accent: '#ef4444', weapon: 'serrated' },
    { x: 7480, y: 6152, zone: 'Ashfield Brick Estate', outfit: '#27272a', accent: '#dc2626', weapon: 'rusty' },
    { x: 4214, y: 5520, zone: 'Ashfield Brick Estate', outfit: '#111827', accent: '#f97316', weapon: 'tactical' },
    { x: 8214, y: 4520, zone: 'Ashfield Brick Estate', outfit: '#18181b', accent: '#f43f5e', weapon: 'serrated' },
    { x: 9480, y: 5984, zone: 'Ashfield Brick Estate', outfit: '#0f172a', accent: '#ef4444', weapon: 'rusty' },
    { x: 3480, y: 6152, zone: 'Ashfield Brick Estate', outfit: '#1e1b4b', accent: '#fb923c', weapon: 'rusty' },
    { x: 6152, y: 3480, zone: 'Ashfield Brick Estate', outfit: '#1f2937', accent: '#eab308', weapon: 'fists' },
    { x: 10480, y: 4214, zone: 'Ashfield Brick Estate', outfit: '#111827', accent: '#38bdf8', weapon: 'fists' },

    // === MAJOR ESTATE 3: MOORLAND WALK-UPS (5 knife/machete, 1 fist) ===
    { x: 3480, y: 11152, zone: 'Moorland Walk-Ups', outfit: '#1e293b', accent: '#fb923c', weapon: 'tactical' },
    { x: 4480, y: 12214, zone: 'Moorland Walk-Ups', outfit: '#18181b', accent: '#ef4444', weapon: 'serrated' },
    { x: 5480, y: 10152, zone: 'Moorland Walk-Ups', outfit: '#27272a', accent: '#f59e0b', weapon: 'rusty' },
    { x: 2480, y: 9152, zone: 'Moorland Walk-Ups', outfit: '#111827', accent: '#dc2626', weapon: 'rusty' },
    { x: 6152, y: 13480, zone: 'Moorland Walk-Ups', outfit: '#1f2937', accent: '#f43f5e', weapon: 'serrated' },
    { x: 4214, y: 14480, zone: 'Moorland Walk-Ups', outfit: '#18181b', accent: '#a855f7', weapon: 'fists' },

    // === MAJOR ESTATE 4: CROW HEATH ESTATE & KESTREL COURT (5 knife/machete, 2 fists) ===
    // Placed on outer estate perimeter walkways away from Devon's Safe House doorstep
    { x: 12214, y: 14820, zone: 'Crow Heath Estate', outfit: '#18181b', accent: '#ef4444', weapon: 'rusty' },
    { x: 13984, y: 14560, zone: 'Crow Heath Estate', outfit: '#1f2937', accent: '#f97316', weapon: 'serrated' },
    { x: 12984, y: 14984, zone: 'Crow Heath Estate', outfit: '#27272a', accent: '#dc2626', weapon: 'rusty' },
    { x: 8214, y: 18480, zone: 'Kestrel Court', outfit: '#111827', accent: '#f43f5e', weapon: 'serrated' },
    { x: 8984, y: 18520, zone: 'Kestrel Court', outfit: '#18181b', accent: '#ef4444', weapon: 'tactical' },
    { x: 13480, y: 14984, zone: 'Crow Heath Estate', outfit: '#1f2937', accent: '#eab308', weapon: 'fists' },
    { x: 8480, y: 18984, zone: 'Kestrel Court', outfit: '#111827', accent: '#f43f5e', weapon: 'fists' },

    // === INFILL ESTATE 1: CEDAR CLOSE (2 knife/machete) ===
    { x: 13152, y: 11520, zone: 'Cedar Close', outfit: '#18181b', accent: '#ef4444', weapon: 'rusty' },
    { x: 13984, y: 11480, zone: 'Cedar Close', outfit: '#27272a', accent: '#f97316', weapon: 'serrated' },

    // === INFILL ESTATE 2: MILLBROOK COURT (2 knife/machete) ===
    { x: 13152, y: 8520, zone: 'Millbrook Court', outfit: '#1f2937', accent: '#dc2626', weapon: 'rusty' },
    { x: 13984, y: 8620, zone: 'Millbrook Court', outfit: '#111827', accent: '#f59e0b', weapon: 'serrated' },

    // === OUTER HIGH STREET, VIADUCT & TERRACES (kept calmer than estates: 3 knife, 4 fists) ===
    { x: 8680, y: 12214, zone: 'Crow Heath High Street', outfit: '#18181b', accent: '#ef4444', weapon: 'fists' },
    { x: 14740, y: 12214, zone: 'Crow Heath High Street', outfit: '#1f2937', accent: '#f97316', weapon: 'rusty' },
    { x: 15880, y: 12214, zone: 'Crow Heath High Street', outfit: '#111827', accent: '#eab308', weapon: 'fists' },
    { x: 7480, y: 12214, zone: 'Crow Heath High Street', outfit: '#18181b', accent: '#ef4444', weapon: 'serrated' },
    { x: 12280, y: 8214, zone: 'The Viaduct Arches', outfit: '#1e293b', accent: '#facc15', weapon: 'rusty' },
    { x: 10440, y: 8214, zone: 'Crow Heath Market', outfit: '#18181b', accent: '#22c55e', weapon: 'fists' },
    { x: 16480, y: 16214, zone: 'Gorse Terraces', outfit: '#1f2937', accent: '#a855f7', weapon: 'fists' },
  ];
  for (const rp of rivalPresets) {
    rivalSpawns.push({
      x: rp.x,
      y: rp.y,
      zone: rp.zone,
      outfitColor: rp.outfit,
      accentColor: rp.accent,
      weapon: rp.weapon,
    });
  }

  // 7. DISTRICT & COUNCIL ESTATE ZONE BANNERS (100% FICTIONAL CROW HEATH UNIVERSE — ZERO REAL LONDON NAMES!)
  // Specific council estates listed first so getZoneName shows the exact estate name immediately upon entry!
  const zones: ZoneBounds[] = [
    {
      name: 'CROW HEATH ESTATE',
      subtitle: "HERON HOUSE, KESTREL HOUSE & DEVON'S BLOCK",
      x: 12000,
      y: 14000,
      w: 2000,
      h: 1000,
    },
    {
      name: 'CEDAR CLOSE',
      subtitle: 'INFILL BRICK ESTATE · OFF HIGH STREET',
      x: 13000,
      y: 11000,
      w: 1000,
      h: 1000,
    },
    {
      name: 'MILLBROOK COURT',
      subtitle: 'VIADUCT TOWER BLOCK & 5-A-SIDE MUGA',
      x: 13000,
      y: 8000,
      w: 1000,
      h: 1000,
    },
    {
      name: 'MOORLAND WALK-UPS',
      subtitle: 'ELEVATED CONCRETE DECKS & SERVICE COURTS',
      x: 0,
      y: 8000,
      w: 7000,
      h: 7000,
    },
    {
      name: 'ASHFIELD BRICK ESTATE',
      subtitle: '1950S LONDON BRICK COURTYARDS & GARAGES',
      x: 0,
      y: 0,
      w: 13000,
      h: 8000,
    },
    {
      name: 'BLACKTHORN ESTATE',
      subtitle: 'BRUTALIST DECK-ACCESS BLOCKS & TOWERS',
      x: 13000,
      y: 0,
      w: 11000,
      h: 11000,
    },
    {
      name: 'CROW HEATH HIGH STREET',
      subtitle: 'CENTRAL PARADE & WHIPZ SHOWROOM',
      x: 5000,
      y: 10000,
      w: 14000,
      h: 4000,
    },
    {
      name: 'THE VIADUCT ARCHES',
      subtitle: 'CROW HEATH MARKET & ARCH WORKSHOPS',
      x: 0,
      y: 6000,
      w: 24000,
      h: 3000,
    },
    {
      name: 'IRONWORKS & SIDINGS',
      subtitle: 'SOUTHGATE YARDS & KESTREL COURT',
      x: 0,
      y: 15000,
      w: 11000,
      h: 9000,
    },
    {
      name: 'GORSE & ALDER TERRACES',
      subtitle: 'FINCH & HAWTHORN RESIDENTIAL ROWS',
      x: 11000,
      y: 14000,
      w: 13000,
      h: 10000,
    },
  ];

  // Player spawns right on Crow Heath High Street (row=12, eastbound UK left lane)
  // overlooking Morleys, Mega Chicken, Central Spray Lock-Up, WHIPZ Showroom & Central Roundabout!
  const spawn = {
    x: 11520,
    y: 12056,
    angle: 0,
  };

  // Extra High Road Destructible Street Market Stalls (fruit crates, clothes racks, striped tarps)
  const highRoadMarketStalls: Array<[number, number, string, 'market_stall_prop' | 'fruit_stand']> = [
    [10860, 12214, '#dc2626', 'market_stall_prop'],
    [10995, 12214, '#16a34a', 'fruit_stand'],
    [11460, 12214, '#2563eb', 'market_stall_prop'],
    [11870, 12214, '#ea580c', 'fruit_stand'],
    [12465, 12214, '#dc2626', 'market_stall_prop'],
    [12585, 12214, '#ca8a04', 'fruit_stand'],
    [13160, 12214, '#0284c7', 'market_stall_prop'],
    [13320, 11960, '#dc2626', 'market_stall_prop'],
    [13455, 11960, '#16a34a', 'fruit_stand'],
    [9555, 12214, '#9333ea', 'market_stall_prop'],
  ];
  for (let i = 0; i < highRoadMarketStalls.length; i++) {
    const [sx, sy, colHex, kind] = highRoadMarketStalls[i];
    const sRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(sy / BLOCK_SIZE)));
    const sCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(sx / BLOCK_SIZE)));
    addProp(cityGrid[sRow][sCol], {
      kind,
      x: sx,
      y: sy,
      w: kind === 'market_stall_prop' ? 54 : 44,
      h: kind === 'market_stall_prop' ? 24 : 20,
      angle: 0,
      color: colHex,
      smashable: true,
      solid: false,
    });
  }

  // Extra Colorful South London Spray Paint Graffiti Tags & Murals across Estates & Arches
  const extraStreetGraffiti: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    text: string;
    primary: string;
    accent: string;
    orientation: 'horizontal' | 'vertical';
  }> = [
    { x: 12260, y: 14195, w: 120, h: 24, text: 'SE25 KINGS', primary: '#facc15', accent: '#ef4444', orientation: 'horizontal' },
    { x: 13260, y: 14215, w: 118, h: 24, text: 'CROW HEATH', primary: '#38bdf8', accent: '#f472b6', orientation: 'horizontal' },
    { x: 11420, y: 7490, w: 130, h: 26, text: 'SOUTH LDN', primary: '#4ade80', accent: '#f97316', orientation: 'horizontal' },
    { x: 12620, y: 7490, w: 126, h: 26, text: 'NO FEDS', primary: '#f43f5e', accent: '#fde047', orientation: 'horizontal' },
    { x: 13440, y: 7490, w: 126, h: 26, text: 'ARCHES 99', primary: '#c084fc', accent: '#22d3ee', orientation: 'horizontal' },
    { x: 8280, y: 6190, w: 118, h: 24, text: 'ASHFIELD', primary: '#fb923c', accent: '#fef08a', orientation: 'horizontal' },
    { x: 15280, y: 6190, w: 124, h: 24, text: 'B-BLOCK', primary: '#ef4444', accent: '#f8fafc', orientation: 'horizontal' },
    { x: 5260, y: 11190, w: 118, h: 24, text: 'MOORLAND', primary: '#2dd4bf', accent: '#f43f5e', orientation: 'horizontal' },
  ];
  for (let i = 0; i < extraStreetGraffiti.length; i++) {
    const eg = extraStreetGraffiti[i];
    const gRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(eg.y / BLOCK_SIZE)));
    const gCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(eg.x / BLOCK_SIZE)));
    addGraffiti(cityGrid[gRow][gCol], {
      x: eg.x,
      y: eg.y,
      w: eg.w,
      h: eg.h,
      text: eg.text,
      primaryColor: eg.primary,
      accentColor: eg.accent,
      orientation: eg.orientation,
    });
  }

  // Dedicated 2.5D South London Churches (solid walls, soaring Gothic spires, stained glass, zero overlapping boxes!)
  const landmarkChurches: Building[] = [
    {
      id: 'st_judes_parish_church_bldg',
      x: 13554,
      y: 14210,
      w: 204,
      h: 144,
      height: 70,
      style: 'parish_church',
      wallColor: '#c9c2b2',
      roofColor: '#334155',
      trimColor: '#e7e2d5',
      frontSide: 'north',
      blockName: "ST. JUDE'S PARISH CHURCH",
      solid: true,
    },
    {
      id: 'grace_tabernacle_church_bldg',
      x: 13376,
      y: 11818,
      w: 248,
      h: 146,
      height: 68,
      style: 'pentecostal_church',
      wallColor: '#8c3b2f',
      roofColor: '#293548',
      trimColor: '#f1e7d0',
      frontSide: 'south',
      blockName: 'GRACE TABERNACLE CHURCH',
      solid: true,
    },
    {
      id: 'crow_heath_central_mosque_bldg',
      x: 13398,
      y: 12230,
      w: 244,
      h: 130,
      height: 68,
      style: 'central_mosque',
      wallColor: '#efe7d6',
      roofColor: '#065f46',
      trimColor: '#d4af37',
      frontSide: 'north',
      blockName: 'CROW HEATH CENTRAL MOSQUE',
      solid: true,
    },
  ];
  for (const ch of landmarkChurches) {
    const cRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((ch.y + ch.h * 0.5) / BLOCK_SIZE)));
    const cCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((ch.x + ch.w * 0.5) / BLOCK_SIZE)));
    addBuilding(cityGrid[cRow][cCol], ch);
  }

  // Blackthorn Estate stash house doorway right beside the Blackthorn MUGA cage for Mission 10 Stage 2-3 breach
  const blackthornMuga = courts.find(
    (c) => c.x + c.w * 0.5 >= 13000 && c.y + c.h * 0.5 <= 11500
  );
  const drezHideoutDoor = blackthornMuga
    ? {
        id: 'drez_hideout_blackthorn',
        name: "DREZ'S STASH HOUSE",
        x: Math.round(blackthornMuga.x - 108),
        y: Math.round(blackthornMuga.y + 42),
        doorX: Math.round(blackthornMuga.x - 52),
        doorY: Math.round(blackthornMuga.y + 42),
      }
    : {
        id: 'drez_hideout_blackthorn',
        name: "DREZ'S STASH HOUSE",
        x: 18380,
        y: 8520,
        doorX: 18428,
        doorY: 8520,
      };

  return {
    worldSize: WORLD_SIZE,
    blockSize: BLOCK_SIZE,
    gridCols: GRID_COLS,
    gridRows: GRID_ROWS,
    cityGrid,
    spawn,
    roundabout: roundabouts[0],
    roundabouts,
    viaduct,
    sprayGarage: sprayGarages[0],
    sprayGarages,
    whipzShowroom,
    policeStation,
    hospital,
    barbershops,
    bladeShop,
    armourerContainer,
    safeHouse,
    growHouse,
    supermarket,
    undergroundStation,
    sainsburysLocalDoor,
    jdStore,
    drezHideoutDoor,
    foodShops,
    curvedRoads,
    estateLawns,
    shops,
    trafficNodes,
    props,
    gritDecals,
    sunkenCourtyards,
    elevatedWalkways,
    washingLines,
    graffiti,
    yellowBoxes,
    speedBumps,
    estateSigns,
    parkedCars,
    roads,
    zebras,
    buildings,
    skylineBuildings,
    courts,
    bollards,
    buses,
    streetLights,
    cashSpawnTemplates: [],
    rivalSpawns,
    zones,
    trees,
  };
}
