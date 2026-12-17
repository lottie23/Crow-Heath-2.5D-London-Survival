import {
  DEVON_OUTFITS,
  DevonHeadwear,
  DevonOutfitId,
  getDevonOutfitSpec,
  JD_PUFFER_OUTFITS,
  JD_TRACKSUIT_OUTFITS,
  MacheteId,
  MACHETES,
  MapData,
} from './types';
import { evaluatePlayerBlockOrParry, resolveWorldCollisions } from './physics';

// ============================================================================
// PLAYABLE 2.5D INTERIORS & MISSION-DOORWAY CLEARANCE SYSTEM
// Close-up dynamic follow-camera, rich 2.5D South London architectural depth,
// warm lighting, and self-contained room simulation so outdoor 60fps stays crisp.
// ============================================================================

export type InteriorKind =
  | 'chicken_shop'
  | 'supermarket'
  | 'safe_house'
  | 'jd_store'
  | 'drez_hideout'
  | 'police_station'
  | 'hospital';

/** Canonical supermarket interior title so neighbouring shop names (e.g. Fadez Barbers) never appear inside. */
export const SUPERMARKET_INTERIOR_TITLE = 'SUPERMARKET — 24H CCTV RECORDING';

export interface InteriorStaffMember {
  id: string;
  role: string;
  label: string;
  x: number;
  y: number;
}

/** Staff roster stationed inside Crow Heath Met Police Station Custody Suite. */
export const POLICE_STATION_STAFF: readonly InteriorStaffMember[] = [
  { id: 'custody_sergeant', role: 'sergeant', label: 'Custody Sergeant', x: 646, y: 326 },
  { id: 'booking_pc', role: 'officer', label: 'Met Police Officer', x: 572, y: 422 },
  { id: 'door_pc', role: 'officer', label: 'Met Police Officer', x: 268, y: 422 },
  { id: 'patrol_pc', role: 'officer', label: 'Met Police Patrol Officer', x: 410, y: 296 },
];

/** NHS clinical staff roster stationed inside Crow Heath General Hospital A&E. */
export const HOSPITAL_STAFF: readonly InteriorStaffMember[] = [
  { id: 'nhs_doctor_bay1', role: 'doctor', label: 'NHS Doctor', x: 152, y: 204 },
  { id: 'nhs_doctor_bay2', role: 'doctor', label: 'NHS Doctor', x: 632, y: 194 },
  { id: 'nhs_triage_nurse', role: 'nurse', label: 'NHS Triage Nurse', x: 650, y: 310 },
  { id: 'nhs_ward_nurse', role: 'nurse', label: 'NHS Ward Nurse', x: 420, y: 272 },
  { id: 'nhs_paramedic_1', role: 'paramedic', label: 'NHS Paramedic', x: 364, y: 132 },
  { id: 'nhs_paramedic_2', role: 'paramedic', label: 'NHS Paramedic', x: 496, y: 132 },
];

export interface OutdoorReturnPos {
  x: number;
  y: number;
  angle: number;
}

export interface NearbyInteriorDoor {
  kind: InteriorKind;
  label: string;
  sublabel: string;
  shopId: string;
  shopName: string;
  doorX: number;
  doorY: number;
  shutteredSec?: number;
}

export interface InteriorZoneAction {
  id: string;
  label: string;
  sublabel?: string;
  price?: number;
  accent: 'cyan' | 'emerald' | 'amber' | 'red' | 'violet';
  hotkey: string;
  disabled?: boolean;
  disabledReason?: string;
}

export interface InteriorHudSnapshot {
  kind: InteriorKind;
  title: string;
  subtitle: string;
  zoneTitle: string | null;
  actions: InteriorZoneAction[];
  alarmActive: boolean;
  policeCallTimer: number | null;
  policeCalled: boolean;
  tillRobbed: boolean;
  safeRobbed: boolean;
  lootCollected: number;
  mumPresent: boolean;
  statusNote: string | null;
  safePryProgress: number | null;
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
  custodyCellLocked?: boolean;
  custodyUnlockRemaining?: number | null;
}

export interface InteriorPlayerInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  attackPressed: boolean;
  block?: boolean;
}

export interface InteriorPlayerContext {
  hp: number;
  maxHp: number;
  bankedCash: number;
  hotCash: number;
  sprintStamina: number;
  equippedMachete: MacheteId | null;
  stashedMachetes: MacheteId[];
  headwear: DevonHeadwear;
  outfitId?: DevonOutfitId;
  ownedOutfits?: DevonOutfitId[];
  weaponDrawn: boolean;
  storyCompleted: boolean;
}

export interface InteriorCallbacks {
  onSpendCash: (amount: number) => boolean;
  onHealPlayer: (amount: number, full?: boolean) => void;
  onRestoreSprintStamina: () => void;
  onGrantHotCash: (amount: number, label: string) => void;
  onTriggerPoliceCall999: (shopName: string) => void;
  onShopRobbedExit: (shopId: string, lootTotal: number, policeCalled: boolean) => void;
  onRestAndHeal: () => void;
  onCycleHeadwear: () => DevonHeadwear;
  onStashOrEquipLocker: () => void;
  onLaunderHotCash: () => void;
  onDrawWeaponInside: () => void;
  onToast: (text: string, tone: 'cash' | 'heat' | 'spray' | 'info') => void;
  onPlayCashSfx: () => void;
  onPlayAlarmSfx: () => void;
  onPlayImpactSfx: () => void;
  /** JD streetwear outfit buy/equip callback */
  onBuyOrEquipOutfit?: (outfitId: DevonOutfitId) => { ok: boolean; bought: boolean; reason?: string };
  /** Mission 10 indoor Drez sword fight callbacks */
  onDamagePlayerInside?: (amount: number) => void;
  onPlayerDefeatedInside?: (reason: string) => void;
  onDrezDefeated?: () => void;
  onDrezDefeatedExit?: () => void;
  onPlayBladeSlashSfx?: () => void;
  onPlayBladeClashSfx?: () => void;
  onPlayDoorBreachSfx?: () => void;
  onDrezVoiceLine?: (text: string) => void;
}

export interface ShopDoorwayPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  isBladeShop: boolean;
}

export interface Rect2D {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const INTERIOR_ROOM_W = 860;
export const INTERIOR_ROOM_H = 540;
export const INTERIOR_EXIT_MAT: Rect2D = { x: 365, y: 486, w: 130, h: 46 };
export const SUPERMARKET_POLICE_CALL_SEC = 5.0;
export const SUPERMARKET_SAFE_BONUS = 350;
export const MIN_MISSION_DOORWAY_CLEARANCE = 250;
export const MIN_BLADE_SHOP_CLEARANCE = 350;

/**
 * Computes the responsive close-up interior camera zoom so the room fills the viewport
 * warmly and characters/counters look big and grounded instead of zoomed way out.
 */
export function computeInteriorCameraZoom(viewW: number, viewH: number): number {
  const safeW = Math.max(320, viewW);
  const safeH = Math.max(320, viewH);
  // Cinematic close-up zoom (~1.86x desktop, ~1.45x mobile): fills the viewport with zero void
  // while keeping Devon big and showcasing the 2.5D north wall signage, lighting & furniture.
  const raw = Math.min(safeW / 640, safeH / 440);
  return Math.max(1.45, Math.min(1.86, raw));
}

/**
 * Collects every shop, garage, and interior doorway on the 24,000x24,000 map
 * so mission start rings can strictly enforce the 250px / 350px clearance rule.
 */
export function getAllShopDoorwayPoints(map: MapData): ShopDoorwayPoint[] {
  const pts: ShopDoorwayPoint[] = [];
  if (map.bladeShop) {
    pts.push({
      id: 'blade_shop',
      label: 'Viaduct Blades',
      x: map.bladeShop.doorX,
      y: map.bladeShop.doorY,
      isBladeShop: true,
    });
  }
  if (map.safeHouse) {
    pts.push({
      id: 'safe_house',
      label: "Devon's Safe House",
      x: map.safeHouse.doorX,
      y: map.safeHouse.doorY,
      isBladeShop: false,
    });
  }
  if (map.growHouse) {
    pts.push({
      id: 'grow_house',
      label: 'Southgate Crop House',
      x: map.growHouse.doorX,
      y: map.growHouse.doorY,
      isBladeShop: false,
    });
  }
  if (map.armourerContainer) {
    pts.push({
      id: 'armourer',
      label: 'Underground Armourer',
      x: map.armourerContainer.doorX,
      y: map.armourerContainer.doorY,
      isBladeShop: false,
    });
  }
  if (map.whipzShowroom) {
    pts.push({
      id: 'whipz_showroom',
      label: 'WHIPZ Showroom',
      x: map.whipzShowroom.entryX,
      y: map.whipzShowroom.entryY,
      isBladeShop: false,
    });
  }
  if (map.sainsburysLocalDoor) {
    pts.push({
      id: 'sainsburys_local',
      label: "Sainsbury's Local",
      x: map.sainsburysLocalDoor.x,
      y: map.sainsburysLocalDoor.y,
      isBladeShop: false,
    });
  }
  if (map.jdStore) {
    pts.push({
      id: map.jdStore.id,
      label: map.jdStore.name,
      x: map.jdStore.doorX,
      y: map.jdStore.doorY,
      isBladeShop: false,
    });
  }
  for (let i = 0; i < map.foodShops.length; i++) {
    const fs = map.foodShops[i];
    pts.push({
      id: fs.id,
      label: fs.name,
      x: fs.doorX,
      y: fs.doorY,
      isBladeShop: false,
    });
  }
  for (let i = 0; i < map.shops.length; i++) {
    const rs = map.shops[i];
    pts.push({
      id: rs.id,
      label: rs.name,
      x: rs.doorX,
      y: rs.doorY,
      isBladeShop: false,
    });
  }
  for (let i = 0; i < map.sprayGarages.length; i++) {
    const sg = map.sprayGarages[i];
    pts.push({
      id: sg.id,
      label: sg.name,
      x: sg.entryX,
      y: sg.entryY,
      isBladeShop: false,
    });
  }
  if (map.barbershops) {
    for (let i = 0; i < map.barbershops.length; i++) {
      const b = map.barbershops[i];
      pts.push({
        id: b.id,
        label: b.name,
        x: b.doorX,
        y: b.doorY,
        isBladeShop: false,
      });
    }
  }
  return pts;
}

export function getMinDistanceToShopDoorways(
  x: number,
  y: number,
  map: MapData
): { minAnyDist: number; minBladeDist: number; nearestDoorway: ShopDoorwayPoint | null } {
  const doorways = getAllShopDoorwayPoints(map);
  let minAnyDist = Infinity;
  let minBladeDist = Infinity;
  let nearestDoorway: ShopDoorwayPoint | null = null;
  for (let i = 0; i < doorways.length; i++) {
    const d = Math.hypot(x - doorways[i].x, y - doorways[i].y);
    if (d < minAnyDist) {
      minAnyDist = d;
      nearestDoorway = doorways[i];
    }
    if (doorways[i].isBladeShop && d < minBladeDist) {
      minBladeDist = d;
    }
  }
  return { minAnyDist, minBladeDist, nearestDoorway };
}

/**
 * Guarantees that any Story Mission or Side Mission start coordinate stays
 * at least `minBladeShopClearance` (350px) away from Viaduct Blades AND
 * at least `minShopClearance` (250px) away from EVERY shop/interior doorway
 * while remaining on walkable non-colliding terrain.
 */
export function enforceMissionDoorwayClearance(
  x: number,
  y: number,
  map: MapData,
  minShopClearance = MIN_MISSION_DOORWAY_CLEARANCE,
  minBladeShopClearance = MIN_BLADE_SHOP_CLEARANCE
): { x: number; y: number } {
  const doorways = getAllShopDoorwayPoints(map);
  const isPointValid = (tx: number, ty: number): boolean => {
    if (tx < 260 || ty < 260 || tx > map.worldSize - 260 || ty > map.worldSize - 260) {
      return false;
    }
    for (let i = 0; i < doorways.length; i++) {
      const dw = doorways[i];
      const req = dw.isBladeShop ? minBladeShopClearance : minShopClearance;
      if (Math.hypot(tx - dw.x, ty - dw.y) < req) {
        return false;
      }
    }
    const probe = { x: tx, y: ty, vx: 0, vy: 0 };
    const col = resolveWorldCollisions(probe, 26, map, [], true);
    return !col.hitWall && !col.hitBollard;
  };

  if (isPointValid(x, y)) {
    return { x, y };
  }

  for (let r = 80; r <= 1450; r += 55) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const tx = Math.round(x + Math.cos(a) * r);
      const ty = Math.round(y + Math.sin(a) * r);
      if (isPointValid(tx, ty)) {
        return { x: tx, y: ty };
      }
    }
  }
  return { x, y };
}

/**
 * Finds the nearest enterable Cyan interior doorway when Devon is on foot.
 */
export function findNearbyInteriorDoor(
  x: number,
  y: number,
  map: MapData,
  sainsburysShutterTimer = 0
): NearbyInteriorDoor | null {
  let best: NearbyInteriorDoor | null = null;
  let bestDist = 74;

  // 1. Devon's Safe House
  const sh = map.safeHouse;
  if (sh) {
    const d = Math.hypot(x - sh.doorX, y - sh.doorY);
    if (d <= Math.max(sh.radius + 20, 74) && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'safe_house',
        label: 'SAFE HOUSE — ENTER',
        sublabel: 'Flat 4B · Front Room, Bed, Wardrobe & Stash',
        shopId: 'safe_house',
        shopName: "DEVON'S SAFE HOUSE (FLAT 4B)",
        doorX: sh.doorX,
        doorY: sh.doorY,
      };
    }
  }

  // 2. High Street Sainsbury's Local Supermarket
  const sl = map.sainsburysLocalDoor;
  if (sl) {
    const d = Math.hypot(x - sl.x, y - sl.y);
    if (d <= 74 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'supermarket',
        label: 'SUPERMARKET — ENTER / ROB',
        sublabel: "Sainsbury's Local · Aisles, Till & Back Safe",
        shopId: 'sainsburys_local',
        shopName: "SAINSBURY'S LOCAL",
        doorX: sl.x,
        doorY: sl.y,
        shutteredSec: sainsburysShutterTimer > 0 ? Math.ceil(sainsburysShutterTimer) : 0,
      };
    }
  }

  // 2b. High Street JD Streetwear Store (Tracksuits & Puffer Jackets)
  const jd = map.jdStore;
  if (jd) {
    const d = Math.hypot(x - jd.doorX, y - jd.doorY);
    if (d <= 74 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'jd_store',
        label: 'JD STREETWEAR — ENTER',
        sublabel: 'Tracksuits (£110–£125) · Puffer Jackets (£155–£170)',
        shopId: jd.id,
        shopName: 'JD STREETWEAR',
        doorX: jd.doorX,
        doorY: jd.doorY,
      };
    }
  }

  // 3. Chicken & Wings Takeaway Shops
  for (let i = 0; i < map.foodShops.length; i++) {
    const fs = map.foodShops[i];
    const d = Math.hypot(x - fs.doorX, y - fs.doorY);
    if (d <= 74 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'chicken_shop',
        label: 'CHICKEN & WINGS — ENTER',
        sublabel: `${fs.name} · Wings £8 · Boss Box £14 · Energy £4`,
        shopId: fs.id,
        shopName: fs.name,
        doorX: fs.doorX,
        doorY: fs.doorY,
      };
    }
  }

  // 4. Robbable Corner Shops / Supermarkets
  for (let i = 0; i < map.shops.length; i++) {
    const rs = map.shops[i];
    const d = Math.hypot(x - rs.doorX, y - rs.doorY);
    if (d <= 74 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'supermarket',
        label: 'SUPERMARKET — ENTER / ROB',
        sublabel: '24H Corner Shop · Aisles, Till & Back Safe',
        shopId: rs.id,
        shopName: SUPERMARKET_INTERIOR_TITLE,
        doorX: rs.doorX,
        doorY: rs.doorY,
        shutteredSec: rs.shutterTimer > 0 ? Math.ceil(rs.shutterTimer) : 0,
      };
    }
  }

  // 5. Crow Heath Met Police Station Custody Suite
  const ps = map.policeStation;
  if (ps) {
    const d = Math.hypot(x - ps.custodyDoorX, y - ps.custodyDoorY);
    if (d <= 78 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'police_station',
        label: 'MET POLICE STATION — ENTER',
        sublabel: 'Crow Heath Custody Suite · Reception & Cells',
        shopId: 'police_station',
        shopName: 'CROW HEATH POLICE STATION',
        doorX: ps.custodyDoorX,
        doorY: ps.custodyDoorY,
      };
    }
  }

  // 6. Crow Heath General NHS Hospital A&E
  const hosp = map.hospital;
  if (hosp) {
    const d = Math.hypot(x - hosp.doorX, y - hosp.doorY);
    if (d <= 78 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'hospital',
        label: 'NHS HOSPITAL A&E — ENTER',
        sublabel: 'Crow Heath General · Emergency Dept & Triage',
        shopId: 'hospital',
        shopName: 'CROW HEATH GENERAL A&E',
        doorX: hosp.doorX,
        doorY: hosp.doorY,
      };
    }
  }

  return best;
}

// ============================================================================
// ROOM GEOMETRY & COLLIDERS (WITH 2.5D NORTH WALL FACADE DEPTH)
// ============================================================================

const ROOM_WALL_THICKNESS = 28;
const BACK_WALL_FACADE_H = 62;

const CHICKEN_SHOP_OBSTACLES: readonly Rect2D[] = [
  // Main front service counter
  { x: 180, y: 158, w: 500, h: 52 },
  // Left dining booths (2 tables)
  { x: 48, y: 274, w: 118, h: 68 },
  { x: 48, y: 378, w: 118, h: 68 },
  // Right chilled drinks fridge
  { x: 744, y: 244, w: 78, h: 182 },
];

const SUPERMARKET_OBSTACLES: readonly Rect2D[] = [
  // Back-room office dividing wall (leaves doorway at x = 232..300)
  { x: 28, y: 196, w: 198, h: 18 },
  { x: 300, y: 28, w: 18, h: 186 },
  // Back-room safe & desk
  { x: 48, y: 66, w: 74, h: 52 },
  // Front checkout counter (top-right)
  { x: 468, y: 132, w: 234, h: 48 },
  // 4 stocked central grocery aisles
  { x: 242, y: 268, w: 160, h: 48 },
  { x: 464, y: 268, w: 160, h: 48 },
  { x: 242, y: 370, w: 160, h: 46 },
  { x: 464, y: 370, w: 160, h: 46 },
  // Right-wall glowing chilled drinks fridges
  { x: 758, y: 132, w: 70, h: 314 },
];

const SAFE_HOUSE_OBSTACLES: readonly Rect2D[] = [
  // Dividing wall between Front Room (left) & Bedroom (right), leaving open entry foyer clear of EXIT mat
  { x: 422, y: 28, w: 16, h: 254 },
  // Front Room: Sofa (where Mum sits until missions end)
  { x: 80, y: 122, w: 190, h: 66 },
  // Front Room: Coffee Table
  { x: 114, y: 218, w: 122, h: 44 },
  // Front Room: TV Unit against bottom-left wall
  { x: 104, y: 328, w: 142, h: 38 },
  // Bedroom: Bed (top-right)
  { x: 646, y: 74, w: 158, h: 110 },
  // Bedroom: Wardrobe (middle-right wall)
  { x: 740, y: 224, w: 82, h: 98 },
  // Bedroom: Stash Locker (top-middle of bedroom)
  { x: 464, y: 66, w: 98, h: 48 },
  // Bedroom: Cash Laundering Table (bottom-right)
  { x: 618, y: 376, w: 166, h: 68 },
];

const JD_STORE_OBSTACLES: readonly Rect2D[] = [
  // North checkout counter & backlit JD sneaker wall plinth
  { x: 280, y: 92, w: 300, h: 62 },
  // Left Tracksuit clothing rack island
  { x: 96, y: 204, w: 158, h: 112 },
  // Right Puffer Jacket clothing rack island
  { x: 606, y: 204, w: 158, h: 112 },
  // Center sneaker display plinth (leaves wide circular walkway around store)
  { x: 378, y: 266, w: 104, h: 52 },
];

const DREZ_HIDEOUT_OBSTACLES: readonly Rect2D[] = [
  // Back stash sofa against north wall
  { x: 315, y: 82, w: 230, h: 56 },
  // Left metal cash crates
  { x: 62, y: 120, w: 72, h: 98 },
  // Right stereo & weapon table
  { x: 726, y: 120, w: 72, h: 98 },
  // Low concrete pillar corners for indoor tactical spacing
  { x: 144, y: 332, w: 54, h: 54 },
  { x: 662, y: 332, w: 54, h: 54 },
];

const POLICE_STATION_BASE_OBSTACLES: readonly Rect2D[] = [
  // Three Custody Cells along north tiled corridor (Cell 01 left, Cell 02 center = Devon's cell, Cell 03 right)
  // Cell 01 (left, closed): x=28..294, y=62..266
  { x: 28, y: 248, w: 278, h: 18 },
  { x: 294, y: 62, w: 16, h: 204 },
  // Cell 02 (middle, Devon's arrest cell): door opening at x=388..476, y=248
  { x: 310, y: 248, w: 78, h: 18 },
  { x: 476, y: 248, w: 80, h: 18 },
  { x: 550, y: 62, w: 16, h: 204 },
  // Cell 02 bolted steel bench & stainless sink/WC
  { x: 326, y: 92, w: 112, h: 34 },
  { x: 486, y: 88, w: 46, h: 36 },
  // Cell 03 (right, closed): x=566..832, y=62..266
  { x: 566, y: 248, w: 266, h: 18 },
  // Raised Custody Booking Desk (sergeant behind counter, right side)
  { x: 512, y: 344, w: 268, h: 52 },
  // Waiting / Processing bench opposite booking desk
  { x: 60, y: 374, w: 146, h: 36 },
];

const POLICE_CELL_DOOR_COLLIDER: Rect2D = { x: 388, y: 248, w: 88, h: 18 };

const HOSPITAL_OBSTACLES: readonly Rect2D[] = [
  // Curtained A&E Treatment Bay 1 (Devon's respawn bay, top-left)
  { x: 312, y: 62, w: 14, h: 192 },
  { x: 78, y: 106, w: 112, h: 66 },
  { x: 208, y: 98, w: 42, h: 38 },
  // Central Paramedic Stretcher Transfer Bay
  { x: 388, y: 110, w: 84, h: 42 },
  // Curtained A&E Treatment Bay 2 (top-right)
  { x: 548, y: 62, w: 14, h: 192 },
  { x: 662, y: 106, w: 112, h: 66 },
  // NHS A&E Reception Desk (mid-right)
  { x: 536, y: 328, w: 242, h: 48 },
  // Blue Waiting Area Chair Rows (mid-left)
  { x: 74, y: 332, w: 162, h: 34 },
  { x: 74, y: 396, w: 162, h: 34 },
];

interface DrezInteriorBossState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  state: 'guard' | 'sidestep' | 'windup' | 'slash' | 'feint' | 'recover' | 'phase_clash' | 'defeated';
  stateTimer: number;
  attackCooldown: number;
  parryWindow: number;
  guardBlocksLeft: number;
  heavyAttack: boolean;
  parryStaggered: boolean;
  lastStandTriggered: boolean;
  flurryLeft: number;
  orbitSign: number;
  walkCycle: number;
  hitFlashTimer: number;
  slashAnimTimer: number;
  didHitThisSwing: boolean;
  bannerText: string | null;
  bannerTimer: number;
  defeatedNotified: boolean;
}

interface InteriorSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface InteriorClashCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

function pointInRect(x: number, y: number, r: Rect2D, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

function resolveCircleVsRect(
  pos: { x: number; y: number },
  radius: number,
  rect: Rect2D
): void {
  const nearestX = Math.max(rect.x, Math.min(pos.x, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(pos.y, rect.y + rect.h));
  const dx = pos.x - nearestX;
  const dy = pos.y - nearestY;
  const distSq = dx * dx + dy * dy;
  if (distSq < radius * radius) {
    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      const push = radius - dist;
      pos.x += (dx / dist) * push;
      pos.y += (dy / dist) * push;
    } else {
      const leftPen = pos.x - rect.x;
      const rightPen = rect.x + rect.w - pos.x;
      const topPen = pos.y - rect.y;
      const botPen = rect.y + rect.h - pos.y;
      const m = Math.min(leftPen, rightPen, topPen, botPen);
      if (m === leftPen) pos.x = rect.x - radius;
      else if (m === rightPen) pos.x = rect.x + rect.w + radius;
      else if (m === topPen) pos.y = rect.y - radius;
      else pos.y = rect.y + rect.h + radius;
    }
  }
}

export interface InteriorExitSummary {
  kind: InteriorKind;
  shopId: string;
  returnPos: OutdoorReturnPos;
  robbed: boolean;
  lootCollected: number;
  policeCalled: boolean;
}

export class InteriorManager {
  public activeInterior: InteriorKind | null = null;
  public outdoorReturnPos: OutdoorReturnPos | null = null;
  public shopId = '';
  public shopTitle = '';

  // Room-local player position (inside 860x540 interior coordinate space)
  public px = 430;
  public py = 446;
  public angle = -Math.PI / 2;
  public walkCycle = 0;
  public entryGraceTimer = 0;

  // Smooth close-up interior camera position (tracks Devon closely!)
  public camX = 430;
  public camY = 390;

  // Supermarket robbery state
  public alarmActive = false;
  public cashierHandsUp = false;
  public policeCallTimer: number | null = null;
  public policeCalled = false;
  public tillRobbed = false;
  public safeRobbed = false;
  public lootCollected = 0;
  public safePryTimer = 0;
  public pryingSafe = false;
  private alarmBeepAccum = 0;

  // Ambient speech bubble state
  public npcSpeechText: string | null = null;
  public npcSpeechTimer = 0;
  public statusNote: string | null = null;
  public statusNoteTimer = 0;

  // Cached interactive zone state for HUD
  private activeZoneTitle: string | null = null;
  private activeActions: InteriorZoneAction[] = [];

  // Mission 10 Stage 3: Blackthorn Stash House door-breach + two-phase Drez boss fight
  public drezBoss: DrezInteriorBossState | null = null;
  public doorBreachTimer = 0;
  public devonSlashTimer = 0;
  public devonSlashCooldown = 0;
  public devonHitFlashTimer = 0;
  public devonRecoilTimer = 0;
  public devonBlocking = false;
  public devonBlockHoldSec = 0;
  public devonParryFlashTimer = 0;
  public devonCounterWindow = 0;
  public devonRiposteReady = false;
  public hitstopTimer = 0;
  public duelShake = 0;
  public clashFlashTimer = 0;
  private sparks: InteriorSpark[] = [];
  private clashCallouts: InteriorClashCallout[] = [];

  // UK Police Station Custody Cell state
  public custodyCellLocked = false;
  public custodyUnlockTimer = 0;
  public cellDoorOpenProgress = 1;

  public isActive(): boolean {
    return this.activeInterior !== null;
  }

  public enter(
    kind: InteriorKind,
    returnPos: OutdoorReturnPos,
    opts: {
      shopId: string;
      shopName: string;
      storyCompleted?: boolean;
      alreadyShuttered?: boolean;
      withDoorBreach?: boolean;
      arrestMode?: boolean;
      arrestBanner?: string;
      hospitalRespawnMode?: boolean;
      hospitalBanner?: string;
    }
  ): void {
    this.activeInterior = kind;
    this.outdoorReturnPos = { ...returnPos };
    this.shopId = opts.shopId;
    // Always enforce canonical Supermarket title so adjacent shop signs (e.g. Fadez Barbers) never leak inside
    this.shopTitle = kind === 'supermarket' ? SUPERMARKET_INTERIOR_TITLE : opts.shopName;

    this.px = 430;
    this.py = 436;
    this.camX = 430;
    this.camY = 365;
    this.angle = -Math.PI / 2;
    this.walkCycle = 0;
    this.entryGraceTimer = 0.45;

    this.alarmActive = false;
    this.cashierHandsUp = false;
    this.policeCallTimer = null;
    this.policeCalled = false;
    this.tillRobbed = Boolean(opts.alreadyShuttered);
    this.safeRobbed = Boolean(opts.alreadyShuttered);
    this.lootCollected = 0;
    this.safePryTimer = 0;
    this.pryingSafe = false;
    this.alarmBeepAccum = 0;
    this.statusNote = null;
    this.statusNoteTimer = 0;
    this.drezBoss = null;
    this.doorBreachTimer = 0;
    this.devonSlashTimer = 0;
    this.devonSlashCooldown = 0;
    this.devonHitFlashTimer = 0;
    this.devonRecoilTimer = 0;
    this.devonBlocking = false;
    this.devonBlockHoldSec = 0;
    this.devonParryFlashTimer = 0;
    this.devonCounterWindow = 0;
    this.devonRiposteReady = false;
    this.hitstopTimer = 0;
    this.duelShake = 0;
    this.clashFlashTimer = 0;
    this.clashCallouts = [];
    this.devonBlocking = false;
    this.devonBlockHoldSec = 0;
    this.devonParryFlashTimer = 0;
    this.sparks = [];
    this.custodyCellLocked = false;
    this.custodyUnlockTimer = 0;
    this.cellDoorOpenProgress = 1;

    if (kind === 'chicken_shop') {
      this.npcSpeechText = 'Bossman fresh wings & chips! Step up to the counter.';
      this.npcSpeechTimer = 5.0;
    } else if (kind === 'supermarket') {
      this.npcSpeechText = opts.alreadyShuttered
        ? 'Till is empty bruv — police already took statements!'
        : 'Evening mate, drinks are in the chiller.';
      this.npcSpeechTimer = 5.0;
    } else if (kind === 'jd_store') {
      this.npcSpeechText = 'Fresh Tech Fleece on the left, puffers on the right bruv!';
      this.npcSpeechTimer = 5.5;
    } else if (kind === 'police_station') {
      if (opts.arrestMode) {
        // Spawn Devon locked inside green-stripe UK custody Cell 2 for 1.5s, then sergeant buzzes steel door open!
        this.px = 430;
        this.py = 186;
        this.camX = 430;
        this.camY = 215;
        this.angle = Math.PI / 2;
        this.custodyCellLocked = true;
        this.custodyUnlockTimer = 1.5;
        this.cellDoorOpenProgress = 0;
        this.statusNote = opts.arrestBanner ?? 'PROCESSED & BAILED — ILLEGAL WEAPONS CONFISCATED';
        this.statusNoteTimer = 7.5;
        this.npcSpeechText = 'Bail papers signed — buzzing Cell 2 open now. Clear out.';
        this.npcSpeechTimer = 6.5;
      } else {
        this.px = 430;
        this.py = 442;
        this.camX = 430;
        this.camY = 365;
        this.angle = -Math.PI / 2;
        this.custodyCellLocked = false;
        this.custodyUnlockTimer = 0;
        this.cellDoorOpenProgress = 1;
        this.npcSpeechText = 'Crow Heath Custody Desk — reporting something or just visiting?';
        this.npcSpeechTimer = 5.0;
      }
    } else if (kind === 'hospital') {
      if (opts.hospitalRespawnMode) {
        // Spawn Devon standing beside his curtained A&E hospital bed to walk past reception & exit
        this.px = 236;
        this.py = 205;
        this.camX = 265;
        this.camY = 225;
        this.angle = Math.PI / 2;
        this.statusNote = opts.hospitalBanner ?? 'HOSPITALIZED — WALK PAST RECEPTION TO EXIT A&E';
        this.statusNoteTimer = 7.5;
        this.npcSpeechText = 'Take it slow Devon — paramedics brought you into A&E unconscious.';
        this.npcSpeechTimer = 6.5;
      } else {
        this.px = 430;
        this.py = 442;
        this.camX = 430;
        this.camY = 365;
        this.angle = -Math.PI / 2;
        this.npcSpeechText = 'Crow Heath General A&E — check in at reception if you need patching up.';
        this.npcSpeechTimer = 5.0;
      }
    } else if (kind === 'drez_hideout') {
      this.py = 448;
      this.doorBreachTimer = opts.withDoorBreach !== false ? 0.95 : 0;
      this.duelShake = this.doorBreachTimer > 0 ? 0.95 : 0;
      if (this.doorBreachTimer > 0) {
        // Wood-splintering burst as Devon kicks the stash house door off its hinges!
        for (let i = 0; i < 28; i++) {
          const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.45;
          const spd = 120 + Math.random() * 260;
          this.sparks.push({
            x: 430 + (Math.random() - 0.5) * 44,
            y: 486,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.48 + Math.random() * 0.42,
            maxLife: 0.9,
            color: i % 3 === 0 ? '#d97706' : i % 3 === 1 ? '#92400e' : '#fef3c7',
            size: 3 + Math.random() * 4.5,
          });
        }
      }
      this.drezBoss = {
        x: 430,
        y: 215,
        vx: 0,
        vy: 0,
        angle: Math.PI / 2,
        hp: 500,
        maxHp: 500,
        phase: 1,
        state: 'guard',
        stateTimer: 1.05,
        attackCooldown: 0.85,
        parryWindow: 0.95,
        guardBlocksLeft: 2,
        heavyAttack: false,
        parryStaggered: false,
        lastStandTriggered: false,
        flurryLeft: 0,
        orbitSign: 1,
        walkCycle: 0,
        hitFlashTimer: 0,
        slashAnimTimer: 0,
        didHitThisSwing: false,
        bannerText: 'PHASE 1 · BLOCK HIS GLINT · PARRY & RIPOSTE!',
        bannerTimer: 3.8,
        defeatedNotified: false,
      };
      this.npcSpeechText = "Alright Devon—you kicked my door in, now meet the Gold Rambo!";
      this.npcSpeechTimer = 4.5;
      this.statusNote = 'HOLD/TAP BLOCK WHEN GOLD RAMBO GLINTS TO PARRY & RIPOSTE!';
      this.statusNoteTimer = 4.6;
    } else {
      if (opts.storyCompleted) {
        this.npcSpeechText = null;
        this.npcSpeechTimer = 0;
        this.statusNote = "Mum's at Crow Heath General for her op — sofa's empty.";
        this.statusNoteTimer = 6.0;
      } else {
        this.npcSpeechText = 'Be careful out there, Devon. Eat properly love.';
        this.npcSpeechTimer = 6.0;
      }
    }
  }

  public exit(): InteriorExitSummary | null {
    if (!this.activeInterior || !this.outdoorReturnPos) return null;
    if (this.activeInterior === 'police_station' && this.custodyCellLocked) return null;
    const summary: InteriorExitSummary = {
      kind: this.activeInterior,
      shopId: this.shopId,
      returnPos: { ...this.outdoorReturnPos },
      robbed: this.alarmActive || this.lootCollected > 0,
      lootCollected: this.lootCollected,
      policeCalled: this.policeCalled,
    };
    this.activeInterior = null;
    this.outdoorReturnPos = null;
    this.alarmActive = false;
    this.policeCallTimer = null;
    this.pryingSafe = false;
    this.drezBoss = null;
    this.sparks = [];
    this.activeActions = [];
    this.activeZoneTitle = null;
    return summary;
  }

  private getObstacles(): readonly Rect2D[] {
    if (this.activeInterior === 'chicken_shop') return CHICKEN_SHOP_OBSTACLES;
    if (this.activeInterior === 'supermarket') return SUPERMARKET_OBSTACLES;
    if (this.activeInterior === 'jd_store') return JD_STORE_OBSTACLES;
    if (this.activeInterior === 'drez_hideout') return DREZ_HIDEOUT_OBSTACLES;
    if (this.activeInterior === 'police_station') {
      return this.custodyCellLocked
        ? [...POLICE_STATION_BASE_OBSTACLES, POLICE_CELL_DOOR_COLLIDER]
        : POLICE_STATION_BASE_OBSTACLES;
    }
    if (this.activeInterior === 'hospital') return HOSPITAL_OBSTACLES;
    return SAFE_HOUSE_OBSTACLES;
  }

  private startSupermarketRobbery(cb: InteriorCallbacks): void {
    if (this.activeInterior !== 'supermarket') return;
    if (this.alarmActive) return;
    this.alarmActive = true;
    this.cashierHandsUp = true;
    this.policeCallTimer = SUPERMARKET_POLICE_CALL_SEC;
    this.npcSpeechText = "Take the till, don't hurt me!";
    this.npcSpeechTimer = 10.0;
    this.statusNote = 'ALARM TRIPPED! GRAB TILL & BACK SAFE BEFORE 999 DISPATCH!';
    this.statusNoteTimer = 5.0;
    cb.onPlayAlarmSfx();
    cb.onToast("SHOP ALARM! CASHIER: \"TAKE THE TILL, DON'T HURT ME!\" (5s TO 999)", 'heat');
  }

  public update(
    dt: number,
    input: InteriorPlayerInput,
    player: InteriorPlayerContext,
    cb: InteriorCallbacks
  ): InteriorExitSummary | null {
    if (!this.activeInterior) return null;

    if (this.entryGraceTimer > 0) {
      this.entryGraceTimer = Math.max(0, this.entryGraceTimer - dt);
    }
    if (this.npcSpeechTimer > 0) {
      this.npcSpeechTimer = Math.max(0, this.npcSpeechTimer - dt);
      if (this.npcSpeechTimer === 0) this.npcSpeechText = null;
    }
    if (this.statusNoteTimer > 0) {
      this.statusNoteTimer = Math.max(0, this.statusNoteTimer - dt);
      if (this.statusNoteTimer === 0) this.statusNote = null;
    }

    // 1. Move Devon smoothly inside the 2.5D room
    const moveMag = Math.hypot(input.moveX, input.moveY);
    const speed = input.sprint ? 238 : 168;
    if (moveMag > 0.05) {
      const nx = input.moveX / Math.max(1, moveMag);
      const ny = input.moveY / Math.max(1, moveMag);
      this.px += nx * speed * dt;
      this.py += ny * speed * dt;
      this.angle = Math.atan2(ny, nx);
      this.walkCycle += dt * (input.sprint ? 12.2 : 8.4);
      if (this.pryingSafe && Math.hypot(this.px - 98, this.py - 128) > 78) {
        this.pryingSafe = false;
        this.safePryTimer = 0;
      }
    }

    // 2. Clamp inside room walls + resolve furniture/counter AABB collisions
    const r = 16;
    const minY = BACK_WALL_FACADE_H + r;
    this.px = Math.max(ROOM_WALL_THICKNESS + r, Math.min(INTERIOR_ROOM_W - ROOM_WALL_THICKNESS - r, this.px));
    this.py = Math.max(minY, Math.min(INTERIOR_ROOM_H - ROOM_WALL_THICKNESS + 18, this.py));

    const pos = { x: this.px, y: this.py };
    const obstacles = this.getObstacles();
    for (let i = 0; i < obstacles.length; i++) {
      resolveCircleVsRect(pos, r, obstacles[i]);
    }
    this.px = pos.x;
    this.py = pos.y;

    // Smoothly lead close-up camera slightly ahead of Devon & showcase the 2.5D north wall
    const targetCamX = this.px + Math.cos(this.angle) * 24;
    const targetCamY = this.py + Math.sin(this.angle) * 20 - 30;
    const camLerp = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    // 3. Drawing a weapon inside the supermarket immediately starts the robbery!
    if (
      this.activeInterior === 'supermarket' &&
      !this.alarmActive &&
      (!this.tillRobbed || !this.safeRobbed) &&
      (player.weaponDrawn || input.attackPressed)
    ) {
      if (input.attackPressed && !player.weaponDrawn) {
        cb.onDrawWeaponInside();
      }
      this.startSupermarketRobbery(cb);
    }

    // 4. Tick Supermarket 5-second 999 police call timer & back-safe prying
    if (this.activeInterior === 'supermarket' && this.alarmActive) {
      this.alarmBeepAccum += dt;
      if (this.alarmBeepAccum >= 1.25) {
        this.alarmBeepAccum = 0;
        cb.onPlayAlarmSfx();
      }
      if (this.policeCallTimer !== null && !this.policeCalled) {
        this.policeCallTimer = Math.max(0, this.policeCallTimer - dt);
        if (this.policeCallTimer <= 0) {
          this.policeCalled = true;
          this.policeCallTimer = 0;
          cb.onTriggerPoliceCall999(this.shopTitle);
          this.statusNote = '999 DISPATCHED — MET POLICE EN ROUTE! GET TO THE EXIT!';
          this.statusNoteTimer = 6.0;
        }
      }
      if (this.pryingSafe && !this.safeRobbed) {
        this.safePryTimer += dt;
        if (this.safePryTimer >= 1.2) {
          this.pryingSafe = false;
          this.safeRobbed = true;
          this.safePryTimer = 0;
          this.lootCollected += SUPERMARKET_SAFE_BONUS;
          cb.onGrantHotCash(SUPERMARKET_SAFE_BONUS, `${this.shopTitle} BACK SAFE`);
          cb.onPlayCashSfx();
          this.statusNote = `BACK SAFE CRACKED! +£${SUPERMARKET_SAFE_BONUS} HOT CASH!`;
          this.statusNoteTimer = 4.0;
        }
      }
    }

    // 4b. Mission 10 Stage 3: Two-Phase Indoor Sword Fight inside Drez's Blackthorn Stash House!
    if (this.activeInterior === 'drez_hideout') {
      this.stepDrezHideoutFight(dt, input, player, cb);
    }

    // 4c. UK Police Station Custody Cell 1.5s lock timer -> buzzer & steel door swing open!
    if (this.activeInterior === 'police_station') {
      if (this.custodyCellLocked) {
        this.custodyUnlockTimer = Math.max(0, this.custodyUnlockTimer - dt);
        if (this.custodyUnlockTimer <= 0) {
          this.custodyCellLocked = false;
          cb.onPlayAlarmSfx();
          this.statusNote = 'CELL DOOR BUZZED OPEN — WALK PAST RECEPTION TO EXIT';
          this.statusNoteTimer = 5.5;
          this.npcSpeechText = 'Door is open. Collect your belongings at the desk and leave.';
          this.npcSpeechTimer = 5.0;
        }
      }
      const doorTarget = this.custodyCellLocked ? 0 : 1;
      this.cellDoorOpenProgress += (doorTarget - this.cellDoorOpenProgress) * Math.min(1, dt * 6.5);
    }

    // 5. Recompute contextual interactive prompt zones
    this.refreshPromptZones(player);

    // 6. Walking onto the bottom EXIT mat cleanly returns Devon to the pavement outside
    const exitLockedByBoss =
      this.activeInterior === 'drez_hideout' &&
      this.drezBoss !== null &&
      this.drezBoss.state !== 'defeated';
    const exitLockedByCell =
      this.activeInterior === 'police_station' && this.custodyCellLocked;
    if (
      !exitLockedByBoss &&
      !exitLockedByCell &&
      this.entryGraceTimer <= 0 &&
      pointInRect(this.px, this.py, INTERIOR_EXIT_MAT, 4)
    ) {
      const wasDrezDefeated =
        this.activeInterior === 'drez_hideout' && this.drezBoss?.state === 'defeated';
      const summary = this.exit();
      if (summary && summary.kind === 'supermarket' && summary.robbed) {
        cb.onShopRobbedExit(summary.shopId, summary.lootCollected, summary.policeCalled);
      }
      if (wasDrezDefeated) {
        cb.onDrezDefeatedExit?.();
      }
      return summary;
    }

    return null;
  }

  private spawnInteriorSparks(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin = 70,
    speedMax = 210
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.22 + Math.random() * 0.26,
        maxLife: 0.48,
        color,
        size: 2.2 + Math.random() * 2.8,
      });
    }
    if (this.sparks.length > 90) {
      this.sparks.splice(0, this.sparks.length - 90);
    }
  }

  private pushClashCallout(x: number, y: number, text: string, color: string, life = 1.05): void {
    this.clashCallouts.push({ x, y, text, color, life, maxLife: life });
    if (this.clashCallouts.length > 10) {
      this.clashCallouts.splice(0, this.clashCallouts.length - 10);
    }
  }

  private stepDrezHideoutFight(
    dt: number,
    input: InteriorPlayerInput,
    player: InteriorPlayerContext,
    cb: InteriorCallbacks
  ): void {
    if (this.doorBreachTimer > 0) {
      this.doorBreachTimer = Math.max(0, this.doorBreachTimer - dt);
    }
    if (this.duelShake > 0) {
      this.duelShake = Math.max(0, this.duelShake - dt * 2.4);
    }
    if (this.clashFlashTimer > 0) {
      this.clashFlashTimer = Math.max(0, this.clashFlashTimer - dt);
    }

    // Step sparks/splinters & floating combat callouts even during hitstop freeze!
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-5.2 * dt);
      s.vy *= Math.exp(-5.2 * dt);
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.clashCallouts.length - 1; i >= 0; i--) {
      const c = this.clashCallouts[i];
      c.life -= dt;
      c.y -= dt * 26;
      if (c.life <= 0) this.clashCallouts.splice(i, 1);
    }

    // Cinematic hitstop freeze-frame on heavy clashes, perfect parries, and finishing blow!
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.devonSlashTimer > 0) this.devonSlashTimer = Math.max(0, this.devonSlashTimer - dt);
    if (this.devonSlashCooldown > 0) this.devonSlashCooldown = Math.max(0, this.devonSlashCooldown - dt);
    if (this.devonHitFlashTimer > 0) this.devonHitFlashTimer = Math.max(0, this.devonHitFlashTimer - dt);
    if (this.devonRecoilTimer > 0) this.devonRecoilTimer = Math.max(0, this.devonRecoilTimer - dt);
    if (this.devonParryFlashTimer > 0) this.devonParryFlashTimer = Math.max(0, this.devonParryFlashTimer - dt);
    if (this.devonCounterWindow > 0) {
      this.devonCounterWindow = Math.max(0, this.devonCounterWindow - dt);
      if (this.devonCounterWindow <= 0) this.devonRiposteReady = false;
    }

    const wantsBlock = Boolean(input.block) && this.devonSlashTimer <= 0;
    if (wantsBlock) {
      this.devonBlockHoldSec = this.devonBlocking ? this.devonBlockHoldSec + dt : 0;
      this.devonBlocking = true;
    } else {
      this.devonBlocking = false;
      this.devonBlockHoldSec = 0;
    }

    const boss = this.drezBoss;
    if (!boss) return;

    if (boss.hitFlashTimer > 0) boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
    if (boss.slashAnimTimer > 0) boss.slashAnimTimer = Math.max(0, boss.slashAnimTimer - dt);
    if (boss.bannerTimer > 0) {
      boss.bannerTimer = Math.max(0, boss.bannerTimer - dt);
      if (boss.bannerTimer === 0) boss.bannerText = null;
    }

    if (boss.state === 'defeated') return;

    const dxToDevon = this.px - boss.x;
    const dyToDevon = this.py - boss.y;
    const dist = Math.hypot(dxToDevon, dyToDevon) || 1;
    const angToDevon = Math.atan2(dyToDevon, dxToDevon);

    // Dramatic Mid-Fight Phase 2 BLADE LOCK CLASH ("You really gonna make me body you in here?!")
    if (boss.state === 'phase_clash') {
      boss.stateTimer -= dt;
      boss.angle = angToDevon;
      this.angle = Math.atan2(boss.y - this.py, boss.x - this.px);
      this.duelShake = Math.max(this.duelShake, 0.42);
      // Continuous steel-on-steel sparks pouring from crossed blades during lock!
      if (Math.random() < 0.72) {
        this.spawnInteriorSparks(
          (this.px + boss.x) * 0.5,
          (this.py + boss.y) * 0.5,
          3,
          Math.random() < 0.5 ? '#fde047' : '#fb923c',
          75,
          225
        );
      }
      if (boss.stateTimer <= 0) {
        // Blast apart with dramatic shockwave into Phase 2 Desperate Rage!
        this.px += (dxToDevon / dist) * 38;
        this.py += (dyToDevon / dist) * 38;
        boss.vx = -(dxToDevon / dist) * 190;
        boss.vy = -(dyToDevon / dist) * 190;
        this.duelShake = 0.9;
        this.clashFlashTimer = 0.22;
        this.spawnInteriorSparks((this.px + boss.x) * 0.5, (this.py + boss.y) * 0.5, 26, '#facc15', 110, 290);
        cb.onPlayBladeClashSfx?.();
        boss.state = 'feint';
        boss.stateTimer = 0.30;
        boss.flurryLeft = 3;
        boss.heavyAttack = false;
      }
      return;
    }

    // 1. Handle Devon's blade slash input inside the hideout (supports Guard-Counters & Golden Ripostes!)
    if (input.attackPressed && this.devonSlashCooldown <= 0 && this.devonRecoilTimer <= 0) {
      const usingRiposte = this.devonRiposteReady && this.devonCounterWindow > 0;
      const usingCounter = !usingRiposte && this.devonCounterWindow > 0;
      this.devonSlashTimer = 0.24;
      this.devonSlashCooldown = usingRiposte ? 0.26 : 0.33;
      this.devonCounterWindow = 0;
      this.devonRiposteReady = false;
      // Snap aim toward Drez when close so touch/mobile sword duels feel responsive & heroic
      if (dist < 155) {
        this.angle = Math.atan2(boss.y - this.py, boss.x - this.px);
      }
      // Forward combat lunge (longer heroic lunge on Riposte!)
      const lungeDist = usingRiposte ? 26 : 16;
      this.px += Math.cos(this.angle) * lungeDist;
      this.py += Math.sin(this.angle) * lungeDist;
      cb.onPlayBladeSlashSfx?.();

      const hitDist = Math.hypot(boss.x - this.px, boss.y - this.py);
      if (hitDist <= 90) {
        const midX = (this.px + boss.x) * 0.5;
        const midY = (this.py + boss.y) * 0.5;
        const angDiff = Math.abs(
          Math.atan2(Math.sin(boss.angle - angToDevon), Math.cos(boss.angle - angToDevon))
        );

        // Blade-on-Blade Clash if Drez is actively guarding head-on (unless Devon shatters it with a Riposte!)
        const drezBlocksStrike =
          !usingRiposte &&
          boss.state === 'guard' &&
          boss.parryWindow > 0 &&
          boss.guardBlocksLeft > 0 &&
          angDiff < 1.25;

        if (drezBlocksStrike) {
          boss.guardBlocksLeft -= 1;
          this.hitstopTimer = 0.075;
          this.duelShake = 0.62;
          this.clashFlashTimer = 0.16;
          this.spawnInteriorSparks(midX, midY, 20, '#fde047', 95, 260);
          cb.onPlayBladeClashSfx?.();

          if (boss.guardBlocksLeft > 0) {
            // Drez deflects & immediately telegraphs a counter-slash so Devon can BLOCK/PARRY right back!
            boss.state = 'windup';
            boss.heavyAttack = boss.phase === 2 && Math.random() < 0.4;
            boss.stateTimer = boss.heavyAttack ? 0.46 : boss.phase === 2 ? 0.34 : 0.38;
            boss.flurryLeft = boss.phase === 2 ? 2 : 1;
            boss.didHitThisSwing = false;
            this.devonRecoilTimer = 0.14;
            this.px += (dxToDevon / dist) * 18;
            this.py += (dyToDevon / dist) * 18;
            this.pushClashCallout(midX, midY - 18, 'BLADE CLASH!', '#fde047', 0.95);
            this.npcSpeechText =
              boss.phase === 2 ? 'Too slow! Block this counter!' : 'Blocked! Catch my counter!';
            this.npcSpeechTimer = 1.8;
            this.statusNote = 'CLASH! DREZ COUNTER-SLASHING — TAP BLOCK NOW TO PARRY!';
            this.statusNoteTimer = 2.2;
          } else {
            // Second strike breaks through Drez's guard for heavy stagger!
            boss.parryWindow = 0;
            boss.state = 'recover';
            boss.stateTimer = 0.85;
            boss.parryStaggered = true;
            boss.hp = Math.max(1, boss.hp - 18);
            boss.hitFlashTimer = 0.16;
            boss.vx = -(dxToDevon / dist) * 155;
            boss.vy = -(dyToDevon / dist) * 155;
            this.pushClashCallout(midX, midY - 22, 'GUARD BREAK!', '#38bdf8', 1.1);
            this.statusNote = 'GUARD SHATTERED! PRESS THE ADVANTAGE!';
            this.statusNoteTimer = 2.0;
          }
        } else {
          // Clean blade strike lands!
          const weaponDmg = player.equippedMachete
            ? Math.max(30, Math.round(MACHETES[player.equippedMachete].damage * 0.72))
            : 32;
          const mult = usingRiposte
            ? 1.85
            : usingCounter
            ? 1.35
            : boss.state === 'recover' || boss.parryStaggered
            ? 1.25
            : 1.0;
          const dmg = Math.round(weaponDmg * mult);
          boss.hp = Math.max(0, boss.hp - dmg);
          boss.hitFlashTimer = usingRiposte ? 0.22 : 0.14;
          boss.parryStaggered = false;
          boss.vx += ((boss.x - this.px) / Math.max(1, hitDist)) * (usingRiposte ? 210 : 140);
          boss.vy += ((boss.y - this.py) / Math.max(1, hitDist)) * (usingRiposte ? 210 : 140);

          if (usingRiposte) {
            this.hitstopTimer = 0.11;
            this.duelShake = 0.82;
            this.clashFlashTimer = 0.2;
            this.spawnInteriorSparks(boss.x, boss.y, 24, '#facc15', 95, 270);
            this.pushClashCallout(boss.x, boss.y - 26, `RIPOSTE! -${dmg}`, '#facc15', 1.15);
            cb.onPlayBladeClashSfx?.();
          } else if (usingCounter) {
            this.hitstopTimer = 0.055;
            this.duelShake = 0.45;
            this.spawnInteriorSparks(boss.x, boss.y, 16, '#38bdf8', 80, 220);
            this.pushClashCallout(boss.x, boss.y - 24, `COUNTER! -${dmg}`, '#38bdf8', 0.95);
            cb.onPlayImpactSfx();
          } else {
            this.duelShake = Math.max(this.duelShake, 0.28);
            this.spawnInteriorSparks(boss.x, boss.y, 12, '#ef4444', 70, 195);
            cb.onPlayImpactSfx();
          }

          // Check 50% HP Phase 2 Dramatic BLADE LOCK CLASH transition!
          if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
            boss.phase = 2;
            boss.state = 'phase_clash';
            boss.stateTimer = 1.45;
            boss.heavyAttack = false;
            boss.guardBlocksLeft = 2;
            // Pull both fighters into dramatic steel-to-steel blade lock distance
            const lockDist = 52;
            const nx = dxToDevon / dist;
            const ny = dyToDevon / dist;
            this.px = boss.x + nx * lockDist;
            this.py = boss.y + ny * lockDist;
            this.duelShake = 0.9;
            this.clashFlashTimer = 0.28;
            boss.bannerText = 'BLADE LOCK · PHASE 2 DESPERATE RAGE!';
            boss.bannerTimer = 4.5;
            const clashLine = 'You really gonna make me body you in here?!';
            this.npcSpeechText = clashLine;
            this.npcSpeechTimer = 4.4;
            this.statusNote = 'PHASE 2 RAGE! BLOCK HIS 3-SLASH FLURRY & HEAVY CLEAVES!';
            this.statusNoteTimer = 4.5;
            this.pushClashCallout(midX, midY - 26, 'STEEL LOCK!', '#facc15', 1.4);
            this.spawnInteriorSparks(midX, midY, 28, '#facc15', 100, 270);
            cb.onPlayBladeClashSfx?.();
            cb.onDrezVoiceLine?.(clashLine);
            return;
          }

          // Check 22% HP Dramatic LAST STAND adrenaline beat!
          if (boss.phase === 2 && !boss.lastStandTriggered && boss.hp > 0 && boss.hp <= boss.maxHp * 0.22) {
            boss.lastStandTriggered = true;
            boss.state = 'windup';
            boss.heavyAttack = true;
            boss.stateTimer = 0.50;
            boss.flurryLeft = 3;
            boss.didHitThisSwing = false;
            this.hitstopTimer = 0.1;
            this.duelShake = 0.85;
            this.clashFlashTimer = 0.22;
            const standLine = "I built Blackthorn! I ain't going out like this!";
            this.npcSpeechText = standLine;
            this.npcSpeechTimer = 4.0;
            boss.bannerText = 'FINAL STAND · DREZ UNLEASHES EVERYTHING!';
            boss.bannerTimer = 4.2;
            this.statusNote = 'DREZ LAST STAND! PARRY HIS HEAVY CLEAVE TO FINISH HIM!';
            this.statusNoteTimer = 4.2;
            this.pushClashCallout(boss.x, boss.y - 30, 'LAST STAND!', '#ef4444', 1.3);
            cb.onPlayBladeClashSfx?.();
            cb.onDrezVoiceLine?.(standLine);
            return;
          }

          // Check Drez defeated -> Dramatic Cinematic KO!
          if (boss.hp <= 0) {
            boss.state = 'defeated';
            boss.vx = 0;
            boss.vy = 0;
            boss.heavyAttack = false;
            this.hitstopTimer = 0.26;
            this.duelShake = 1.0;
            this.clashFlashTimer = 0.35;
            boss.bannerText = 'BLACKTHORN FALLS · STEP OUTSIDE & DRIVE HOME TO MUM!';
            boss.bannerTimer = 10.0;
            this.npcSpeechText = 'Ugh... Crow Heath... is yours...';
            this.npcSpeechTimer = 5.5;
            this.statusNote = 'DREZ DROPPED! WALK TO THE EXIT MAT & DRIVE HOME TO MUM!';
            this.statusNoteTimer = 10.0;
            this.pushClashCallout(boss.x, boss.y - 28, 'KINGPIN FALLS!', '#facc15', 1.8);
            this.spawnInteriorSparks(boss.x, boss.y, 36, '#facc15', 90, 290);
            cb.onPlayBladeClashSfx?.();
            cb.onPlayImpactSfx();
            if (!boss.defeatedNotified) {
              boss.defeatedNotified = true;
              cb.onDrezDefeated?.();
            }
            return;
          }
        }
      }
    }

    // 2. Step Drez Two-Phase Dramatic Duel AI
    boss.attackCooldown = Math.max(0, boss.attackCooldown - dt);
    boss.stateTimer -= dt;
    const isPhase2 = boss.phase === 2;
    const chaseSpeed = boss.lastStandTriggered ? 210 : isPhase2 ? 194 : 150;
    const strafeSpeed = isPhase2 ? 158 : 126;

    // Smoothly rotate toward Devon
    const aDiff = Math.atan2(Math.sin(angToDevon - boss.angle), Math.cos(angToDevon - boss.angle));
    boss.angle += aDiff * Math.min(1, dt * (isPhase2 ? 11.5 : 8.5));

    if (boss.state === 'guard') {
      boss.parryWindow = Math.max(0, boss.parryWindow - dt);
      // Circle & close distance while holding Gold Rambo guard across chest
      const nx = dxToDevon / dist;
      const ny = dyToDevon / dist;
      const tx = -ny * boss.orbitSign;
      const ty = nx * boss.orbitSign;
      const push = dist > 112 ? 0.72 : dist < 68 ? -0.35 : 0.1;
      boss.vx = (nx * push + tx * 0.65) * strafeSpeed;
      boss.vy = (ny * push + ty * 0.65) * strafeSpeed;
      boss.walkCycle += dt * 7.5;

      if (boss.stateTimer <= 0) {
        if (dist < 118 && boss.attackCooldown <= 0) {
          const doHeavy = Math.random() < (isPhase2 ? 0.42 : 0.34);
          boss.state = isPhase2 && !doHeavy ? 'feint' : 'windup';
          boss.heavyAttack = doHeavy;
          boss.stateTimer = doHeavy ? 0.48 : isPhase2 ? 0.28 : 0.38;
          boss.flurryLeft = doHeavy ? 1 : isPhase2 ? 3 : 2;
          boss.didHitThisSwing = false;
          if (doHeavy) {
            this.npcSpeechText = isPhase2 ? 'SPLIT YOU IN TWO!' : 'TRY BLOCK THIS!';
            this.npcSpeechTimer = 1.6;
          }
        } else {
          boss.state = 'sidestep';
          boss.orbitSign = -boss.orbitSign;
          boss.stateTimer = isPhase2 ? 0.44 : 0.62;
        }
      }
    } else if (boss.state === 'sidestep') {
      const nx = dxToDevon / dist;
      const ny = dyToDevon / dist;
      const tx = -ny * boss.orbitSign;
      const ty = nx * boss.orbitSign;
      boss.vx = (nx * 0.65 + tx * 0.95) * chaseSpeed;
      boss.vy = (ny * 0.65 + ty * 0.95) * chaseSpeed;
      boss.walkCycle += dt * 10.5;

      if (boss.stateTimer <= 0 || dist < 82) {
        const doHeavy = Math.random() < (isPhase2 ? 0.38 : 0.3);
        boss.state = isPhase2 && !doHeavy && Math.random() < 0.45 ? 'feint' : 'windup';
        boss.heavyAttack = doHeavy;
        boss.stateTimer = doHeavy ? 0.48 : isPhase2 ? 0.30 : 0.38;
        boss.flurryLeft = doHeavy ? 1 : isPhase2 ? 3 : 2;
        boss.didHitThisSwing = false;
        if (doHeavy) {
          this.npcSpeechText = 'TRY BLOCK THIS!';
          this.npcSpeechTimer = 1.5;
        }
      }
    } else if (boss.state === 'feint') {
      // Phase 2 quick sidestep feint before explosive lunge!
      const nx = dxToDevon / dist;
      const ny = dyToDevon / dist;
      const tx = -ny * boss.orbitSign;
      const ty = nx * boss.orbitSign;
      boss.vx = (tx * 1.15 - nx * 0.2) * chaseSpeed;
      boss.vy = (ty * 1.15 - ny * 0.2) * chaseSpeed;
      boss.walkCycle += dt * 12;
      if (boss.stateTimer <= 0) {
        boss.orbitSign = -boss.orbitSign;
        boss.state = 'windup';
        boss.heavyAttack = false;
        boss.stateTimer = 0.28;
        boss.didHitThisSwing = false;
      }
    } else if (boss.state === 'windup') {
      // Telegraphed Gold Rambo draw-back with gleaming glint star so Devon can time BLOCK/PARRY!
      boss.vx *= Math.exp(-8 * dt);
      boss.vy *= Math.exp(-8 * dt);
      if (boss.stateTimer <= 0) {
        boss.state = 'slash';
        boss.stateTimer = boss.heavyAttack ? 0.24 : isPhase2 ? 0.19 : 0.22;
        boss.slashAnimTimer = boss.heavyAttack ? 0.30 : 0.24;
        boss.didHitThisSwing = false;
        // Dramatic lunge toward Devon
        const lungeSpd = boss.heavyAttack ? 320 : isPhase2 ? 290 : 235;
        boss.vx = Math.cos(boss.angle) * lungeSpd;
        boss.vy = Math.sin(boss.angle) * lungeSpd;
        cb.onPlayBladeSlashSfx?.();
      }
    } else if (boss.state === 'slash') {
      boss.vx *= Math.exp(-6.5 * dt);
      boss.vy *= Math.exp(-6.5 * dt);
      const strikeReach = boss.heavyAttack ? 86 : 76;
      if (!boss.didHitThisSwing && dist <= strikeReach) {
        boss.didHitThisSwing = true;
        const rawDmg = boss.heavyAttack ? 22 : isPhase2 ? 14 : 15;
        const blkBase = evaluatePlayerBlockOrParry(this.devonBlocking, this.devonBlockHoldSec, rawDmg);
        // Generous 0.36s dramatic Perfect Parry timing window during the finale duel!
        const isPerfectParry =
          this.devonBlocking && (blkBase.parried || this.devonBlockHoldSec <= 0.36);
        const midX = (this.px + boss.x) * 0.5;
        const midY = (this.py + boss.y) * 0.5;

        if (isPerfectParry) {
          this.devonParryFlashTimer = 0.34;
          this.devonCounterWindow = 1.35;
          this.devonRiposteReady = true;
          this.hitstopTimer = 0.12;
          this.duelShake = 0.95;
          this.clashFlashTimer = 0.25;
          this.spawnInteriorSparks(midX, midY, 28, '#fef08a', 105, 275);
          cb.onPlayBladeClashSfx?.();
          boss.state = 'recover';
          boss.stateTimer = boss.heavyAttack ? 1.25 : 1.05;
          boss.parryStaggered = true;
          boss.heavyAttack = false;
          boss.flurryLeft = 0;
          boss.vx = -(dxToDevon / dist) * 195;
          boss.vy = -(dyToDevon / dist) * 195;
          this.pushClashCallout(midX, midY - 22, 'PERFECT PARRY!', '#fef08a', 1.2);
          this.statusNote = 'PERFECT PARRY! DREZ WIDE OPEN — TAP SLASH FOR GOLDEN RIPOSTE!';
          this.statusNoteTimer = 2.4;
          this.npcSpeechText = 'Tch—how did you read my Gold Rambo?!';
          this.npcSpeechTimer = 2.0;
        } else if (this.devonBlocking) {
          // Dramatic solid steel-on-steel block! Absorbs 88% damage & arms Guard Counter!
          const chipDmg = boss.heavyAttack ? 3 : 2;
          this.devonHitFlashTimer = 0.09;
          this.devonParryFlashTimer = 0.16;
          this.devonCounterWindow = 0.85;
          this.devonRiposteReady = false;
          this.hitstopTimer = 0.06;
          this.duelShake = boss.heavyAttack ? 0.65 : 0.42;
          this.clashFlashTimer = 0.14;
          // Slide Devon slightly back in sparks on Heavy Cleave without breaking guard!
          if (boss.heavyAttack) {
            this.px += (dxToDevon / dist) * 16;
            this.py += (dyToDevon / dist) * 16;
          }
          this.spawnInteriorSparks(midX, midY, 18, '#e2e8f0', 80, 220);
          cb.onPlayBladeClashSfx?.();
          this.pushClashCallout(midX, midY - 20, 'BLOCKED!', '#38bdf8', 0.9);
          this.statusNote = 'BLOCKED! COUNTER-SLASH NOW FOR BONUS DAMAGE!';
          this.statusNoteTimer = 1.6;
          cb.onDamagePlayerInside?.(chipDmg);
          if (player.hp - chipDmg <= 0) {
            cb.onPlayerDefeatedInside?.('DREZ BODY-BAGGED YOU INSIDE HIS STASH HOUSE');
            return;
          }
        } else {
          // Unblocked direct hit
          this.devonHitFlashTimer = 0.24;
          this.duelShake = boss.heavyAttack ? 0.8 : 0.48;
          this.px += (dxToDevon / dist) * (boss.heavyAttack ? 28 : 18);
          this.py += (dyToDevon / dist) * (boss.heavyAttack ? 28 : 18);
          this.spawnInteriorSparks(this.px, this.py, 15, '#f87171', 70, 195);
          cb.onPlayImpactSfx();
          cb.onDamagePlayerInside?.(rawDmg);
          if (player.hp - rawDmg <= 0) {
            cb.onPlayerDefeatedInside?.('DREZ BODY-BAGGED YOU INSIDE HIS STASH HOUSE');
            return;
          }
        }
      }
      if (boss.stateTimer <= 0) {
        boss.heavyAttack = false;
        boss.flurryLeft = Math.max(0, boss.flurryLeft - 1);
        if (boss.flurryLeft > 0 && dist < 138) {
          boss.state = 'windup';
          boss.stateTimer = isPhase2 ? 0.24 : 0.30;
          boss.didHitThisSwing = false;
        } else {
          // Vulnerable recovery window so smart players punish Drez after blocking/dodging!
          boss.state = 'recover';
          boss.stateTimer = isPhase2 ? 0.62 : 0.86;
          boss.attackCooldown = isPhase2 ? 0.55 : 0.82;
        }
      }
    } else if (boss.state === 'recover') {
      boss.vx *= Math.exp(-8 * dt);
      boss.vy *= Math.exp(-8 * dt);
      if (boss.stateTimer <= 0) {
        boss.parryStaggered = false;
        boss.state = 'guard';
        boss.guardBlocksLeft = isPhase2 ? 1 : 2;
        boss.parryWindow = isPhase2 ? 0.55 : 0.95;
        boss.stateTimer = isPhase2 ? 0.58 : 0.95;
      }
    }

    // Integrate & keep Drez inside the stash house walls and clear of obstacles
    boss.x += boss.vx * dt;
    boss.y += boss.vy * dt;
    const bPos = { x: boss.x, y: boss.y };
    const bR = 18;
    bPos.x = Math.max(ROOM_WALL_THICKNESS + bR, Math.min(INTERIOR_ROOM_W - ROOM_WALL_THICKNESS - bR, bPos.x));
    bPos.y = Math.max(BACK_WALL_FACADE_H + bR, Math.min(INTERIOR_ROOM_H - ROOM_WALL_THICKNESS - bR, bPos.y));
    for (let i = 0; i < DREZ_HIDEOUT_OBSTACLES.length; i++) {
      resolveCircleVsRect(bPos, bR, DREZ_HIDEOUT_OBSTACLES[i]);
    }
    boss.x = bPos.x;
    boss.y = bPos.y;
  }

  private refreshPromptZones(player: InteriorPlayerContext): void {
    this.activeZoneTitle = null;
    this.activeActions = [];
    const totalCash = player.bankedCash + player.hotCash;

    if (this.activeInterior === 'chicken_shop') {
      if (pointInRect(this.px, this.py, { x: 195, y: 204, w: 470, h: 118 })) {
        this.activeZoneTitle = 'BOSSMAN COUNTER MENU';
        this.activeActions = [
          {
            id: 'buy_wings',
            label: 'Wings & Chips',
            sublabel: '£8 · +45 HP',
            price: 8,
            accent: 'amber',
            hotkey: '1',
            disabled: totalCash < 8 || player.hp >= player.maxHp,
            disabledReason: player.hp >= player.maxHp ? 'FULL HP' : 'NEED £8',
          },
          {
            id: 'buy_boss_box',
            label: 'Boss Box Meal',
            sublabel: '£14 · Full HP',
            price: 14,
            accent: 'emerald',
            hotkey: '2',
            disabled: totalCash < 14 || player.hp >= player.maxHp,
            disabledReason: player.hp >= player.maxHp ? 'FULL HP' : 'NEED £14',
          },
          {
            id: 'buy_energy',
            label: 'Energy Drink',
            sublabel: '£4 · Full Sprint Stamina',
            price: 4,
            accent: 'cyan',
            hotkey: '3',
            disabled: totalCash < 4,
            disabledReason: 'NEED £4',
          },
        ];
      }
    } else if (this.activeInterior === 'supermarket') {
      if (pointInRect(this.px, this.py, { x: 452, y: 170, w: 270, h: 86 })) {
        this.activeZoneTitle = 'FRONT CASH REGISTER';
        if (!this.alarmActive && !this.tillRobbed) {
          this.activeActions = [
            {
              id: 'rob_till',
              label: 'ROB TILL',
              sublabel: 'Hands Up · 5s 999 Timer',
              accent: 'red',
              hotkey: 'E',
            },
          ];
        } else if (!this.tillRobbed) {
          this.activeActions = [
            {
              id: 'grab_till',
              label: 'GRAB TILL CASH',
              sublabel: '£220–£480 Hot Cash',
              accent: 'amber',
              hotkey: 'E',
            },
          ];
        } else {
          this.activeZoneTitle = 'TILL EMPTY';
        }
      } else if (pointInRect(this.px, this.py, { x: 38, y: 102, w: 162, h: 92 })) {
        this.activeZoneTitle = 'BACK-ROOM OFFICE SAFE';
        if (!this.safeRobbed) {
          this.activeActions = [
            {
              id: 'pry_safe',
              label: this.pryingSafe ? 'PRYING SAFE...' : 'PRY BACK SAFE',
              sublabel: `+£${SUPERMARKET_SAFE_BONUS} Hot Cash`,
              accent: 'red',
              hotkey: 'E',
              disabled: this.pryingSafe,
            },
          ];
        } else {
          this.activeZoneTitle = 'BACK SAFE CLEARED';
        }
      }
    } else if (this.activeInterior === 'safe_house') {
      if (pointInRect(this.px, this.py, { x: 64, y: 174, w: 232, h: 122 })) {
        if (!player.storyCompleted) {
          this.activeZoneTitle = "FRONT ROOM · MUM'S SOFA";
          this.activeActions = [
            {
              id: 'talk_mum',
              label: 'TALK TO MUM',
              sublabel: 'Check in on Marcia',
              accent: 'cyan',
              hotkey: 'E',
            },
          ];
        } else {
          this.activeZoneTitle = "MUM'S AT CROW HEATH GENERAL";
        }
      } else if (pointInRect(this.px, this.py, { x: 562, y: 66, w: 248, h: 158 })) {
        this.activeZoneTitle = 'BED · REST & HEAL';
        this.activeActions = [
          {
            id: 'rest_heal',
            label: 'REST & HEAL',
            sublabel: '100% HP · Cool Heat',
            accent: 'emerald',
            hotkey: 'E',
          },
        ];
      } else if (pointInRect(this.px, this.py, { x: 646, y: 210, w: 178, h: 128 })) {
        const hwLabel =
          player.headwear === 'beanie'
            ? 'BEANIE'
            : player.headwear === 'cap'
            ? 'CAP'
            : 'SHARP FADE';
        this.activeZoneTitle = `WARDROBE (${hwLabel})`;
        this.activeActions = [
          {
            id: 'toggle_wardrobe',
            label: 'CYCLE FADE / BEANIE / CAP',
            sublabel: `Current: ${hwLabel}`,
            accent: 'cyan',
            hotkey: 'E',
          },
        ];
      } else if (pointInRect(this.px, this.py, { x: 452, y: 98, w: 130, h: 86 })) {
        const eqName = player.equippedMachete ? MACHETES[player.equippedMachete].shortName : 'FISTS';
        this.activeZoneTitle = `STASH LOCKER (${player.stashedMachetes.length} STORED)`;
        this.activeActions = [
          {
            id: 'stash_locker',
            label: player.equippedMachete ? `STASH ${eqName}` : 'EQUIP STASHED WEAPON',
            sublabel:
              player.stashedMachetes.length > 0
                ? `${player.stashedMachetes.length} weapon(s) locked safe`
                : 'Keep gear safe from Met raids',
            accent: 'violet',
            hotkey: 'E',
            disabled: !player.equippedMachete && player.stashedMachetes.length === 0,
            disabledReason: 'EMPTY LOCKER',
          },
        ];
      } else if (pointInRect(this.px, this.py, { x: 588, y: 326, w: 214, h: 132 })) {
        this.activeZoneTitle = 'LAUNDERING TABLE';
        this.activeActions = [
          {
            id: 'launder_cash',
            label: 'LAUNDER HOT CASH',
            sublabel:
              player.hotCash > 0
                ? `Wash £${player.hotCash.toLocaleString()} into Bank`
                : 'No Hot Cash on hand',
            accent: 'amber',
            hotkey: 'E',
            disabled: player.hotCash <= 0,
            disabledReason: '£0 HOT CASH',
          },
        ];
      }
    } else if (this.activeInterior === 'jd_store') {
      const owned = new Set<DevonOutfitId>(player.ownedOutfits ?? ['default']);
      const curOutfit = player.outfitId ?? 'default';

      if (pointInRect(this.px, this.py, { x: 48, y: 158, w: 256, h: 204 })) {
        this.activeZoneTitle = 'JD TRACKSUITS RACK';
        this.activeActions = JD_TRACKSUIT_OUTFITS.map((item, idx) => {
          const isOwned = owned.has(item.id);
          const isEquipped = curOutfit === item.id;
          return {
            id: `outfit_${item.id}`,
            label: item.name,
            sublabel: isEquipped
              ? 'EQUIPPED'
              : isOwned
              ? 'OWNED · TAP TO WEAR'
              : `£${item.price} · BUY & EQUIP`,
            price: isOwned ? undefined : item.price,
            accent: isEquipped ? 'emerald' : 'cyan',
            hotkey: String(idx + 1),
            disabled: isEquipped || (!isOwned && totalCash < item.price),
            disabledReason: isEquipped ? 'WEARING' : !isOwned && totalCash < item.price ? `NEED £${item.price}` : undefined,
          };
        });
      } else if (pointInRect(this.px, this.py, { x: 556, y: 158, w: 256, h: 204 })) {
        this.activeZoneTitle = 'JD PUFFER JACKETS RACK';
        this.activeActions = JD_PUFFER_OUTFITS.map((item, idx) => {
          const isOwned = owned.has(item.id);
          const isEquipped = curOutfit === item.id;
          return {
            id: `outfit_${item.id}`,
            label: item.name,
            sublabel: isEquipped
              ? 'EQUIPPED'
              : isOwned
              ? 'OWNED · TAP TO WEAR'
              : `£${item.price} · BUY & EQUIP`,
            price: isOwned ? undefined : item.price,
            accent: isEquipped ? 'emerald' : 'amber',
            hotkey: String(idx + 1),
            disabled: isEquipped || (!isOwned && totalCash < item.price),
            disabledReason: isEquipped ? 'WEARING' : !isOwned && totalCash < item.price ? `NEED £${item.price}` : undefined,
          };
        });
      } else if (pointInRect(this.px, this.py, { x: 255, y: 146, w: 350, h: 98 })) {
        this.activeZoneTitle = 'CHANGING MIRROR & STYLING';
        this.activeActions = [
          {
            id: 'toggle_wardrobe',
            label: 'TRY FADE / BEANIE / CAP',
            sublabel: 'Preview in JD mirror',
            accent: 'cyan',
            hotkey: '1',
          },
          {
            id: 'outfit_default',
            label: 'Starter Jacket Fit',
            sublabel: curOutfit === 'default' ? 'EQUIPPED' : 'FREE · EQUIP',
            accent: 'violet',
            hotkey: '2',
            disabled: curOutfit === 'default',
            disabledReason: 'WEARING',
          },
        ];
      }
    } else if (this.activeInterior === 'police_station') {
      if (this.custodyCellLocked) {
        this.activeZoneTitle = 'CUSTODY CELL #1 · BUZZER UNLOCKING';
        return;
      }
      if (pointInRect(this.px, this.py, { x: 472, y: 384, w: 280, h: 72 })) {
        this.activeZoneTitle = 'CUSTODY RECEPTION DESK';
        this.activeActions = [
          {
            id: 'talk_sergeant',
            label: 'SPEAK TO DESK SERGEANT',
            sublabel: 'Check custody release & bail terms',
            accent: 'emerald',
            hotkey: 'E',
          },
        ];
      }
    } else if (this.activeInterior === 'hospital') {
      if (pointInRect(this.px, this.py, { x: 516, y: 368, w: 274, h: 74 })) {
        this.activeZoneTitle = 'NHS A&E TRIAGE RECEPTION';
        this.activeActions = [
          {
            id: 'nhs_triage_heal',
            label: 'A&E PATCH-UP',
            sublabel: player.hp >= player.maxHp ? 'ALREADY FULL HP' : 'FREE NHS TREATMENT · 100% HP',
            accent: 'cyan',
            hotkey: 'E',
            disabled: player.hp >= player.maxHp,
            disabledReason: 'FULL HP',
          },
        ];
      }
    } else if (this.activeInterior === 'drez_hideout') {
      if (this.drezBoss && this.drezBoss.state === 'defeated') {
        if (pointInRect(this.px, this.py, INTERIOR_EXIT_MAT, 64)) {
          this.activeZoneTitle = 'DREZ DEFEATED · HEAD HOME';
          this.activeActions = [
            {
              id: 'exit_interior',
              label: 'EXIT TO DRIVE HOME',
              sublabel: 'Return to Crow Heath & deliver £30,000 to Mum',
              accent: 'emerald',
              hotkey: 'E',
            },
          ];
        }
      }
      return;
    }

    if (this.activeActions.length === 0 && pointInRect(this.px, this.py, INTERIOR_EXIT_MAT, 36)) {
      this.activeZoneTitle = 'STREET EXIT';
      this.activeActions = [
        {
          id: 'exit_interior',
          label: 'STEP OUTSIDE',
          sublabel: 'Return to Crow Heath pavement',
          accent: 'cyan',
          hotkey: 'E',
        },
      ];
    }
  }

  public triggerAction(
    actionId: string,
    player: InteriorPlayerContext,
    cb: InteriorCallbacks,
    rng: () => number = Math.random
  ): { ok: boolean; exited?: InteriorExitSummary | null } {
    if (!this.activeInterior) return { ok: false };

    switch (actionId) {
      case 'exit_interior': {
        if (
          this.activeInterior === 'drez_hideout' &&
          this.drezBoss &&
          this.drezBoss.state !== 'defeated'
        ) {
          cb.onToast('FINISH DREZ FIRST!', 'heat');
          return { ok: false };
        }
        if (this.activeInterior === 'police_station' && this.custodyCellLocked) {
          cb.onToast('WAIT FOR CELL DOOR BUZZER TO UNLOCK', 'info');
          return { ok: false };
        }
        const wasDrezDefeated =
          this.activeInterior === 'drez_hideout' && this.drezBoss?.state === 'defeated';
        const summary = this.exit();
        if (summary && summary.kind === 'supermarket' && summary.robbed) {
          cb.onShopRobbedExit(summary.shopId, summary.lootCollected, summary.policeCalled);
        }
        if (wasDrezDefeated) {
          cb.onDrezDefeatedExit?.();
        }
        return { ok: true, exited: summary };
      }

      case 'talk_sergeant': {
        this.npcSpeechText = 'Keep your nose clean on Crow Heath, Devon. Front doors are behind you.';
        this.npcSpeechTimer = 4.5;
        cb.onToast('CUSTODY SERGEANT: "BAIL SIGNED — WALK OUT THE FRONT DOORS."', 'info');
        return { ok: true };
      }

      case 'nhs_triage_heal': {
        if (player.hp >= player.maxHp) {
          cb.onToast('ALREADY AT FULL HEALTH', 'info');
          return { ok: false };
        }
        cb.onHealPlayer(player.maxHp, true);
        this.npcSpeechText = 'Bandaged up and cleared for discharge — stay safe out there.';
        this.npcSpeechTimer = 4.5;
        this.statusNote = 'NHS A&E PATCH-UP COMPLETE · 100% HP!';
        this.statusNoteTimer = 3.2;
        cb.onToast('NHS A&E TREATMENT · 100% HP RESTORED', 'spray');
        this.refreshPromptZones({ ...player, hp: player.maxHp });
        return { ok: true };
      }

      case 'buy_wings': {
        if (player.hp >= player.maxHp) {
          cb.onToast('ALREADY AT FULL HEALTH', 'info');
          return { ok: false };
        }
        if (!cb.onSpendCash(8)) {
          cb.onToast('NEED £8 FOR WINGS & CHIPS', 'heat');
          return { ok: false };
        }
        cb.onHealPlayer(45, false);
        cb.onPlayCashSfx();
        this.npcSpeechText = 'Safe bruv — wings and chips with bossman sauce!';
        this.npcSpeechTimer = 3.5;
        cb.onToast('BOUGHT WINGS & CHIPS (£8) · +45 HP!', 'spray');
        this.refreshPromptZones({ ...player, hp: Math.min(player.maxHp, player.hp + 45) });
        return { ok: true };
      }
      case 'buy_boss_box': {
        if (player.hp >= player.maxHp) {
          cb.onToast('ALREADY AT FULL HEALTH', 'info');
          return { ok: false };
        }
        if (!cb.onSpendCash(14)) {
          cb.onToast('NEED £14 FOR BOSS BOX MEAL', 'heat');
          return { ok: false };
        }
        cb.onHealPlayer(player.maxHp, true);
        cb.onPlayCashSfx();
        this.npcSpeechText = 'Boss Box Meal sorted — enjoy fam!';
        this.npcSpeechTimer = 3.5;
        cb.onToast('BOUGHT BOSS BOX MEAL (£14) · 100% FULL HP!', 'spray');
        this.refreshPromptZones({ ...player, hp: player.maxHp });
        return { ok: true };
      }
      case 'buy_energy': {
        if (!cb.onSpendCash(4)) {
          cb.onToast('NEED £4 FOR ENERGY DRINK', 'heat');
          return { ok: false };
        }
        cb.onRestoreSprintStamina();
        cb.onPlayCashSfx();
        this.npcSpeechText = 'Ice-cold energy drink — full stamina bruv!';
        this.npcSpeechTimer = 3.5;
        cb.onToast('BOUGHT ENERGY DRINK (£4) · FULL SPRINT STAMINA!', 'spray');
        return { ok: true };
      }

      case 'rob_till': {
        if (this.tillRobbed) return { ok: false };
        cb.onDrawWeaponInside();
        this.startSupermarketRobbery(cb);
        this.refreshPromptZones({ ...player, weaponDrawn: true });
        return { ok: true };
      }
      case 'grab_till': {
        if (this.tillRobbed) return { ok: false };
        if (!this.alarmActive) {
          this.startSupermarketRobbery(cb);
        }
        this.tillRobbed = true;
        const payout = 220 + Math.floor(rng() * 261);
        this.lootCollected += payout;
        cb.onGrantHotCash(payout, `${this.shopTitle} TILL`);
        cb.onPlayCashSfx();
        this.npcSpeechText = "Take it all, please don't hurt me!";
        this.npcSpeechTimer = 6.0;
        this.statusNote = `GRABBED £${payout} HOT CASH! HIT BACK SAFE (+£350) OR SPRINT OUT!`;
        this.statusNoteTimer = 4.5;
        this.refreshPromptZones(player);
        return { ok: true };
      }
      case 'pry_safe': {
        if (this.safeRobbed || this.pryingSafe) return { ok: false };
        if (!this.alarmActive) {
          this.startSupermarketRobbery(cb);
        }
        this.pryingSafe = true;
        this.safePryTimer = 0;
        cb.onPlayImpactSfx();
        this.statusNote = 'PRYING BACK-ROOM SAFE...';
        this.statusNoteTimer = 2.0;
        this.refreshPromptZones(player);
        return { ok: true };
      }

      case 'talk_mum': {
        if (player.storyCompleted) return { ok: false };
        const mumLines = [
          "Don't stay out too late, Devon — Met sirens been going all night.",
          "The hospital rang again about the £25,000 op, love. Just stay safe.",
          "I left stew on the stove if you're hungry, Devon.",
          "Keep your head down round Blackthorn, alright?",
        ];
        const pick = mumLines[Math.floor(rng() * mumLines.length)];
        this.npcSpeechText = pick;
        this.npcSpeechTimer = 5.5;
        cb.onToast(`MUM (MARCIA): "${pick}"`, 'info');
        return { ok: true };
      }
      case 'rest_heal': {
        cb.onRestAndHeal();
        this.statusNote = 'RESTED IN FLAT 4B · 100% HP RESTORED!';
        this.statusNoteTimer = 3.2;
        return { ok: true };
      }
      case 'toggle_wardrobe': {
        const next = cb.onCycleHeadwear();
        const label = next === 'beanie' ? 'BLACK BEANIE' : next === 'cap' ? 'DARK CAP' : 'SHARP FADE';
        this.statusNote = `WARDROBE UPDATED: ${label}`;
        this.statusNoteTimer = 2.8;
        this.refreshPromptZones({ ...player, headwear: next });
        return { ok: true };
      }
      case 'stash_locker': {
        cb.onStashOrEquipLocker();
        this.statusNote = 'STASH LOCKER UPDATED';
        this.statusNoteTimer = 2.5;
        return { ok: true };
      }
      case 'launder_cash': {
        if (player.hotCash <= 0) {
          cb.onToast('NO HOT CASH TO LAUNDER', 'info');
          return { ok: false };
        }
        cb.onLaunderHotCash();
        this.statusNote = 'HOT CASH LAUNDERED INTO BANK!';
        this.statusNoteTimer = 3.0;
        return { ok: true };
      }
      default: {
        if (actionId.startsWith('outfit_')) {
          const outfitId = actionId.slice('outfit_'.length) as DevonOutfitId;
          if (!(outfitId in DEVON_OUTFITS)) return { ok: false };
          const spec = DEVON_OUTFITS[outfitId];
          if (cb.onBuyOrEquipOutfit) {
            const res = cb.onBuyOrEquipOutfit(outfitId);
            if (!res.ok) {
              cb.onToast(res.reason || `NEED £${spec.price} FOR ${spec.name.toUpperCase()}`, 'heat');
              return { ok: false };
            }
            if (res.bought) {
              cb.onPlayCashSfx();
              this.npcSpeechText = `${spec.shortName} looking crisp on you bruv!`;
              this.npcSpeechTimer = 3.8;
              this.statusNote = `BOUGHT & EQUIPPED ${spec.name.toUpperCase()} (£${spec.price})!`;
              this.statusNoteTimer = 3.5;
            } else {
              this.npcSpeechText = `Switched into the ${spec.shortName} — clean fit!`;
              this.npcSpeechTimer = 3.2;
              this.statusNote = `EQUIPPED ${spec.name.toUpperCase()}!`;
              this.statusNoteTimer = 3.0;
            }
            const nextOwned = Array.from(new Set([...(player.ownedOutfits ?? ['default']), outfitId]));
            this.refreshPromptZones({ ...player, outfitId, ownedOutfits: nextOwned });
            return { ok: true };
          }
          // Fallback for standalone unit harnesses without onBuyOrEquipOutfit
          const owned = new Set<DevonOutfitId>(player.ownedOutfits ?? ['default']);
          if (!owned.has(outfitId)) {
            if (!cb.onSpendCash(spec.price)) {
              cb.onToast(`NEED £${spec.price} FOR ${spec.name.toUpperCase()}`, 'heat');
              return { ok: false };
            }
            owned.add(outfitId);
            cb.onPlayCashSfx();
          }
          player.outfitId = outfitId;
          player.ownedOutfits = Array.from(owned);
          this.statusNote = `EQUIPPED ${spec.name.toUpperCase()}!`;
          this.statusNoteTimer = 3.0;
          this.refreshPromptZones(player);
          return { ok: true };
        }
        return { ok: false };
      }
    }
  }

  public triggerPrimaryAction(
    player: InteriorPlayerContext,
    cb: InteriorCallbacks
  ): { ok: boolean; exited?: InteriorExitSummary | null } {
    this.refreshPromptZones(player);
    const first = this.activeActions.find((a) => !a.disabled);
    if (!first) return { ok: false };
    return this.triggerAction(first.id, player, cb);
  }

  public getHudSnapshot(player: InteriorPlayerContext): InteriorHudSnapshot | null {
    if (!this.activeInterior) return null;
    this.refreshPromptZones(player);
    const subtitle =
      this.activeInterior === 'chicken_shop'
        ? 'Wings £8 · Boss Box £14 · Energy £4'
        : this.activeInterior === 'supermarket'
        ? this.alarmActive
          ? 'ALARM ACTIVE · GRAB CASH & SPRINT OUT'
          : 'Draw weapon or ROB TILL at checkout'
        : this.activeInterior === 'jd_store'
        ? 'Left Rack: Tracksuits · Right Rack: Puffers'
        : this.activeInterior === 'police_station'
        ? this.custodyCellLocked
          ? `Cell #1 Unlocking (${this.custodyUnlockTimer.toFixed(1)}s)...`
          : 'Walk Past Custody Desk & Out Front Doors'
        : this.activeInterior === 'hospital'
        ? 'NHS A&E · Walk Past Reception to Exit'
        : this.activeInterior === 'drez_hideout'
        ? this.drezBoss?.state === 'defeated'
          ? 'Drez Down · Step Outside & Drive Home to Mum'
          : this.drezBoss?.phase === 2
          ? 'Phase 2 Rage · Block/Parry 3-Slash Flurries!'
          : 'Phase 1 · Parry Counter-Slash & Punish!'
        : player.storyCompleted
        ? 'Flat 4B · Mum is at Crow Heath General'
        : 'Flat 4B · Front Room, Bed, Wardrobe & Stash';

    return {
      kind: this.activeInterior,
      title: this.shopTitle,
      subtitle,
      zoneTitle: this.activeZoneTitle,
      actions: this.activeActions.map((a) => ({ ...a })),
      alarmActive: this.alarmActive,
      policeCallTimer: this.policeCallTimer !== null ? Number(this.policeCallTimer.toFixed(1)) : null,
      policeCalled: this.policeCalled,
      tillRobbed: this.tillRobbed,
      safeRobbed: this.safeRobbed,
      lootCollected: this.lootCollected,
      mumPresent: this.activeInterior === 'safe_house' && !player.storyCompleted,
      statusNote: this.statusNote,
      safePryProgress: this.pryingSafe ? Math.min(1, this.safePryTimer / 1.2) : null,
      drezBoss: this.drezBoss
        ? {
            name: 'DREZ — B-BLOCK KINGPIN',
            hpPct: Math.max(0, Math.min(1, this.drezBoss.hp / Math.max(1, this.drezBoss.maxHp))),
            phase: this.drezBoss.phase,
            defeated: this.drezBoss.state === 'defeated',
            bannerText: this.drezBoss.bannerText,
            windupAlert: this.drezBoss.state === 'windup',
            heavyTelegraph: this.drezBoss.state === 'windup' && this.drezBoss.heavyAttack,
            riposteReady: this.devonCounterWindow > 0,
            bossGuarding:
              this.drezBoss.state === 'guard' &&
              this.drezBoss.parryWindow > 0 &&
              this.drezBoss.guardBlocksLeft > 0,
          }
        : null,
      custodyCellLocked: this.activeInterior === 'police_station' && this.custodyCellLocked,
      custodyUnlockRemaining:
        this.activeInterior === 'police_station' && this.custodyCellLocked
          ? Number(this.custodyUnlockTimer.toFixed(1))
          : null,
    };
  }

  // ============================================================================
  // CLOSE-UP 2.5D INTERIOR CANVAS RENDERER (STYLISH & LOCKED 60FPS)
  // ============================================================================

  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    simTime: number,
    player: InteriorPlayerContext
  ): void {
    if (!this.activeInterior) return;

    ctx.save();
    // Deep moody London indoor backdrop surround
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, viewW, viewH);

    // Close-up dynamic follow-camera zoom (tightens dramatically during Phase 2 Blade Lock!)
    const baseZoom = computeInteriorCameraZoom(viewW, viewH);
    const inBladeLock =
      this.activeInterior === 'drez_hideout' && this.drezBoss?.state === 'phase_clash';
    const zoom = inBladeLock ? baseZoom * 1.14 : baseZoom;
    const halfVisW = (viewW / zoom) * 0.5;
    const halfVisH = (viewH / zoom) * 0.5;

    // Clamp camera smoothly inside the room bounds with a small architectural frame margin
    const marginX = 24;
    const marginY = 24;
    let drawCamX =
      inBladeLock && this.drezBoss ? (this.px + this.drezBoss.x) * 0.5 : this.camX;
    let drawCamY =
      inBladeLock && this.drezBoss ? (this.py + this.drezBoss.y) * 0.5 : this.camY;
    if (halfVisW * 2 >= INTERIOR_ROOM_W + marginX * 2) {
      drawCamX = INTERIOR_ROOM_W * 0.5;
    } else {
      drawCamX = Math.max(halfVisW - marginX, Math.min(INTERIOR_ROOM_W - halfVisW + marginX, drawCamX));
    }
    if (halfVisH * 2 >= INTERIOR_ROOM_H + marginY * 2) {
      drawCamY = INTERIOR_ROOM_H * 0.5;
    } else {
      drawCamY = Math.max(halfVisH - marginY, Math.min(INTERIOR_ROOM_H - halfVisH + marginY, drawCamY));
    }

    // Cinematic camera micro-shake on door breach, heavy cleaves, steel clashes & KO!
    const shakeMag = this.activeInterior === 'drez_hideout' ? this.duelShake * this.duelShake * 9.5 : 0;
    const shakeX = shakeMag > 0.1 ? Math.sin(simTime * 74) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? Math.cos(simTime * 61) * shakeMag : 0;

    ctx.translate(viewW * 0.5 + shakeX, viewH * 0.5 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-drawCamX, -drawCamY);

    // Soft outer ambient room drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(-14, -10, INTERIOR_ROOM_W + 28, INTERIOR_ROOM_H + 26);

    if (this.activeInterior === 'chicken_shop') {
      this.renderChickenShop(ctx, simTime);
    } else if (this.activeInterior === 'supermarket') {
      this.renderSupermarket(ctx, simTime);
    } else if (this.activeInterior === 'jd_store') {
      this.renderJdStore(ctx, simTime, player);
    } else if (this.activeInterior === 'drez_hideout') {
      this.renderDrezHideout(ctx, simTime);
    } else if (this.activeInterior === 'police_station') {
      this.renderPoliceStation(ctx, simTime);
    } else if (this.activeInterior === 'hospital') {
      this.renderHospital(ctx, simTime);
    } else {
      this.renderSafeHouse(ctx, simTime, player);
    }

    // Glowing Cyan EXIT mat at bottom doorway (locked red during live Drez boss fight until KO!)
    if (
      this.activeInterior !== 'drez_hideout' ||
      !this.drezBoss ||
      this.drezBoss.state === 'defeated'
    ) {
      this.renderExitMat(ctx, simTime);
    } else {
      // Splintered breached entrance door planks on the floor
      ctx.save();
      ctx.fillStyle = '#451a03';
      ctx.fillRect(INTERIOR_EXIT_MAT.x + 8, INTERIOR_EXIT_MAT.y + 8, 52, 12);
      ctx.save();
      ctx.translate(INTERIOR_EXIT_MAT.x + 86, INTERIOR_EXIT_MAT.y + 18);
      ctx.rotate(-0.28);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-34, -6, 68, 12);
      ctx.restore();
      ctx.restore();
    }

    // Render Devon inside the 2.5D room with equipped JD outfit, headwear & weapon
    this.renderDevonInterior(ctx, player, simTime);

    // Render Drez inside his Blackthorn Stash House + wood splinters, clash flash & combat callouts
    if (this.activeInterior === 'drez_hideout') {
      this.renderDrezBossSprite(ctx, simTime);
      for (let i = 0; i < this.sparks.length; i++) {
        const s = this.sparks[i];
        const alpha = Math.max(0, Math.min(1, s.life / s.maxLife));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - s.size * 0.5, s.y - s.size * 0.5, s.size, s.size);
        ctx.restore();
      }
      // Dramatic metallic flash on blade clashes, perfect parries & KO
      if (this.clashFlashTimer > 0) {
        const cf = Math.min(1, this.clashFlashTimer / 0.25);
        ctx.fillStyle = `rgba(254, 240, 138, ${(cf * 0.22).toFixed(3)})`;
        ctx.fillRect(0, 0, INTERIOR_ROOM_W, INTERIOR_ROOM_H);
      }
      // Dramatic wood-splinter flash on initial door breach
      if (this.doorBreachTimer > 0) {
        const bf = this.doorBreachTimer / 0.95;
        ctx.fillStyle = `rgba(251, 191, 36, ${(bf * 0.18).toFixed(3)})`;
        ctx.fillRect(0, 0, INTERIOR_ROOM_W, INTERIOR_ROOM_H);
      }
      // Crisp floating sword-clash callouts (PERFECT PARRY!, BLOCKED!, RIPOSTE!, BLADE CLASH!)
      for (let i = 0; i < this.clashCallouts.length; i++) {
        const c = this.clashCallouts[i];
        const a = Math.max(0, Math.min(1, c.life / Math.max(0.2, c.maxLife * 0.45)));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '900 13px "Teko", "Barlow Condensed", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(0,0,0,0.88)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(c.text, c.x, c.y);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y);
        ctx.restore();
      }
    }

    // Moody overhead atmospheric vignette (darkens & flickers dramatically during Drez Phase 2 / Last Stand!)
    const isDuelRage =
      this.activeInterior === 'drez_hideout' &&
      this.drezBoss &&
      this.drezBoss.phase === 2 &&
      this.drezBoss.state !== 'defeated';
    const bulbFlicker =
      isDuelRage && Math.sin(simTime * 29) * Math.sin(simTime * 13) > 0.62 ? 0.18 : 0;
    const vigOuter = isDuelRage
      ? this.drezBoss?.lastStandTriggered
        ? 0.62 + bulbFlicker
        : 0.48 + bulbFlicker
      : 0.34;
    const vig = ctx.createRadialGradient(
      this.px,
      this.py,
      isDuelRage ? 76 : 90,
      this.px,
      this.py,
      isDuelRage ? 390 : 460
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2,4,9,${Math.min(0.82, vigOuter).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, INTERIOR_ROOM_W, INTERIOR_ROOM_H);

    // Supermarket Flashing Red Alarm Strobe
    if (this.activeInterior === 'supermarket' && this.alarmActive) {
      const strobe = 0.5 + 0.5 * Math.sin(simTime * 16);
      ctx.fillStyle = `rgba(220, 38, 38, ${(0.06 + strobe * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, INTERIOR_ROOM_W, INTERIOR_ROOM_H);
      ctx.strokeStyle = `rgba(248, 113, 113, ${(0.45 + strobe * 0.55).toFixed(2)})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, INTERIOR_ROOM_W - 8, INTERIOR_ROOM_H - 8);
    }

    // Phase 2 Desperate Rage crimson pulse around hideout borders
    if (isDuelRage) {
      const ragePulse = 0.5 + 0.5 * Math.sin(simTime * (this.drezBoss?.lastStandTriggered ? 16 : 10));
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.32 + ragePulse * 0.5).toFixed(2)})`;
      ctx.lineWidth = 5.5;
      ctx.strokeRect(4, 4, INTERIOR_ROOM_W - 8, INTERIOR_ROOM_H - 8);
    }

    // Floating NPC speech bubble (cleanly positioned near NPC without blocking north wall signs)
    if (this.npcSpeechText) {
      const bubbleX =
        this.activeInterior === 'chicken_shop'
          ? 520
          : this.activeInterior === 'supermarket'
          ? 585
          : this.activeInterior === 'jd_store'
          ? 430
          : this.activeInterior === 'police_station'
          ? 616
          : this.activeInterior === 'hospital'
          ? 650
          : this.activeInterior === 'drez_hideout' && this.drezBoss
          ? this.drezBoss.x
          : 190;
      const bubbleY =
        this.activeInterior === 'chicken_shop'
          ? 114
          : this.activeInterior === 'supermarket'
          ? 84
          : this.activeInterior === 'jd_store'
          ? 88
          : this.activeInterior === 'police_station'
          ? 294
          : this.activeInterior === 'hospital'
          ? 276
          : this.activeInterior === 'drez_hideout' && this.drezBoss
          ? Math.max(76, this.drezBoss.y - 42)
          : 102;
      this.drawSpeechBubble(
        ctx,
        bubbleX,
        bubbleY,
        this.npcSpeechText,
        this.alarmActive || this.activeInterior === 'drez_hideout'
      );
    }

    ctx.restore();
  }

  private renderRoomShell25D(
    ctx: CanvasRenderingContext2D,
    wallCap: string,
    backWallTop: string,
    backWallBottom: string,
    skirting: string,
    floorBase: string
  ): void {
    // Floor fill
    ctx.fillStyle = floorBase;
    ctx.fillRect(0, 0, INTERIOR_ROOM_W, INTERIOR_ROOM_H);

    // 2.5D vertical north back-wall facade (gives genuine indoor perspective depth!)
    const wallGrad = ctx.createLinearGradient(0, ROOM_WALL_THICKNESS, 0, BACK_WALL_FACADE_H);
    wallGrad.addColorStop(0, backWallTop);
    wallGrad.addColorStop(1, backWallBottom);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(
      ROOM_WALL_THICKNESS,
      ROOM_WALL_THICKNESS,
      INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2,
      BACK_WALL_FACADE_H - ROOM_WALL_THICKNESS
    );

    // Baseboard / skirting line + soft floor ambient-occlusion cast along north & side walls
    ctx.fillStyle = skirting;
    ctx.fillRect(
      ROOM_WALL_THICKNESS,
      BACK_WALL_FACADE_H - 4,
      INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2,
      5
    );
    const aoGrad = ctx.createLinearGradient(0, BACK_WALL_FACADE_H, 0, BACK_WALL_FACADE_H + 22);
    aoGrad.addColorStop(0, 'rgba(0,0,0,0.34)');
    aoGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aoGrad;
    ctx.fillRect(
      ROOM_WALL_THICKNESS,
      BACK_WALL_FACADE_H,
      INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2,
      22
    );

    // Outer 2.5D thick structural wall caps
    ctx.fillStyle = wallCap;
    ctx.fillRect(0, 0, INTERIOR_ROOM_W, ROOM_WALL_THICKNESS);
    ctx.fillRect(0, 0, ROOM_WALL_THICKNESS, INTERIOR_ROOM_H);
    ctx.fillRect(INTERIOR_ROOM_W - ROOM_WALL_THICKNESS, 0, ROOM_WALL_THICKNESS, INTERIOR_ROOM_H);
    // South storefront wall with glass mullions flanking the wide central doorway
    ctx.fillRect(0, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS, 360, ROOM_WALL_THICKNESS);
    ctx.fillRect(500, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS, INTERIOR_ROOM_W - 500, ROOM_WALL_THICKNESS);

    // Front glass window strips on south wall
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(62, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS + 6, 260, 12);
    ctx.fillRect(538, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS + 6, 260, 12);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(62, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS + 6, 260, 12);
    ctx.strokeRect(538, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS + 6, 260, 12);

    // Crisp wall inner trim
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      ROOM_WALL_THICKNESS,
      ROOM_WALL_THICKNESS,
      INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2,
      INTERIOR_ROOM_H - ROOM_WALL_THICKNESS * 2
    );
  }

  private renderChickenShop(ctx: CanvasRenderingContext2D, simTime: number): void {
    this.renderRoomShell25D(ctx, '#2b0b0e', '#7f1d1d', '#450a0a', '#fca5a5', '#f3e7d8');

    // Glazed South London chicken-shop checkerboard floor tiles (below back wall facade)
    const tile = 32;
    for (let y = BACK_WALL_FACADE_H; y < INTERIOR_ROOM_H - ROOM_WALL_THICKNESS; y += tile) {
      for (let x = ROOM_WALL_THICKNESS; x < INTERIOR_ROOM_W - ROOM_WALL_THICKNESS; x += tile) {
        const ix = Math.floor(x / tile);
        const iy = Math.floor(y / tile);
        ctx.fillStyle = (ix + iy) % 2 === 0 ? '#efe2d1' : '#d8c3ab';
        ctx.fillRect(x, y, tile, tile);
        // Subtle ceramic gloss bevel
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 1, y + 1, tile - 2, 2);
      }
    }

    // Back-wall glossy red-and-white metro tile stripes behind menu board
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let x = ROOM_WALL_THICKNESS; x < INTERIOR_ROOM_W - ROOM_WALL_THICKNESS; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, ROOM_WALL_THICKNESS);
      ctx.lineTo(x, BACK_WALL_FACADE_H);
      ctx.stroke();
    }

    // Glowing Illuminated 3-Panel Takeaway Menu Lightbox mounted on the 2.5D back wall
    const panels = [
      { x: 145, w: 176, title: 'WINGS & CHIPS', price: '£8', sub: '+45 HP · BOSSMAN SAUCE', bg: '#b91c1c', accent: '#fde047' },
      { x: 332, w: 196, title: 'BOSS BOX MEAL', price: '£14', sub: 'FULL 100% HP · PERI FRIES', bg: '#991b1b', accent: '#fb923c' },
      { x: 539, w: 176, title: 'ENERGY DRINK', price: '£4', sub: 'FULL SPRINT STAMINA', bg: '#0c4a6e', accent: '#38bdf8' },
    ];
    for (const p of panels) {
      // Backlight halo
      ctx.fillStyle = 'rgba(254, 240, 138, 0.18)';
      ctx.fillRect(p.x - 3, 24, p.w + 6, 40);
      ctx.fillStyle = p.bg;
      ctx.fillRect(p.x, 27, p.w, 34);
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(p.x, 27, p.w, 34);

      ctx.fillStyle = p.accent;
      ctx.font = '900 11px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.title, p.x + 8, 38);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 12px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(p.price, p.x + p.w - 8, 38);

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '700 7.2px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(p.sub, p.x + 8, 52);
    }

    // Neon "HALAL · OPEN LATE" badge on left back wall
    const neonPulse = 0.78 + 0.22 * Math.sin(simTime * 5.2);
    ctx.fillStyle = `rgba(16, 185, 129, ${(0.22 * neonPulse).toFixed(2)})`;
    ctx.fillRect(48, 30, 74, 26);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(48, 30, 74, 26);
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '900 9px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HALAL · SE25', 85, 43);

    // Warm tungsten ceiling light pools across counter & dining area
    for (const lx of [280, 440, 600]) {
      const pool = ctx.createRadialGradient(lx, 210, 12, lx, 210, 175);
      pool.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
      pool.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(lx - 175, 62, 350, 320);
    }

    // Stainless Steel Fryer Station & Extraction Hood behind counter
    ctx.fillStyle = '#334155';
    ctx.fillRect(198, 80, 184, 48);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(202, 84, 176, 8);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(198, 80, 184, 48);
    const sizzle = 0.72 + 0.28 * Math.sin(simTime * 13);
    ctx.fillStyle = `rgba(245, 158, 11, ${sizzle.toFixed(2)})`;
    ctx.fillRect(212, 95, 68, 26);
    ctx.fillRect(298, 95, 68, 26);
    // Wire fryer baskets & sizzling bubbles
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(216, 98, 60, 20);
    ctx.strokeRect(302, 98, 60, 20);
    ctx.fillStyle = '#fef3c7';
    for (let b = 0; b < 5; b++) {
      const bx = 224 + ((b * 29 + simTime * 18) % 52);
      const by = 104 + Math.sin(simTime * 9 + b) * 4;
      ctx.beginPath();
      ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Animated rising fryer steam puffs
    for (let s = 0; s < 4; s++) {
      const phase = (simTime * 0.8 + s * 0.25) % 1;
      ctx.fillStyle = `rgba(255, 251, 235, ${((1 - phase) * 0.28).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(248 + s * 32 + Math.sin(simTime * 3 + s) * 6, 108 - phase * 34, 5 + phase * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Prep table with stacked takeaway boxes behind right side of counter
    ctx.fillStyle = '#475569';
    ctx.fillRect(524, 84, 136, 40);
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(536, 92, 26, 22);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(536, 99, 26, 6);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(574, 92, 22, 24);
    ctx.fillRect(602, 94, 22, 22);

    // Bossman Clerk behind the till
    this.renderInteriorNpc(ctx, 456, 130, Math.PI / 2, '#dc2626', '#ffffff', '#8d5b3e', 'cap', false);

    // Red-and-White Striped Front Service Counter (rich 2.5D depth + drop shadow)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(184, 166, 502, 54);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(180, 158, 500, 52);
    // Vertical South London chicken-shop red & white front stripes
    for (let sx = 188; sx < 672; sx += 28) {
      ctx.fillStyle = '#fef2f2';
      ctx.fillRect(sx, 180, 12, 28);
    }
    // Stainless steel brushed countertop surface
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(180, 158, 500, 22);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(180, 174, 500, 6);
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.strokeRect(180, 158, 500, 52);

    // Heated Glass Hot-Wings Display Case with golden crispy chicken pieces!
    ctx.fillStyle = 'rgba(251, 191, 36, 0.82)';
    ctx.fillRect(204, 162, 164, 34);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(204, 162, 164, 34);
    // Crispy golden wing tray dots inside warmer
    for (let w = 0; w < 9; w++) {
      ctx.fillStyle = w % 2 === 0 ? '#b45309' : '#d97706';
      ctx.beginPath();
      ctx.ellipse(220 + w * 16, 178 + (w % 2) * 4, 6, 4, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glass sheen highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(206, 164, 160, 7);

    // Bossman Sauce Bottles (Chilli Red, Garlic Mayo White, Burger Yellow)
    const sauces = [
      { x: 386, c: '#ef4444' },
      { x: 398, c: '#f8fafc' },
      { x: 410, c: '#facc15' },
    ];
    for (const s of sauces) {
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(s.x, 172, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Modern POS Till + glowing screen + receipt printer
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(434, 162, 52, 32);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(440, 167, 38, 12);
    ctx.fillStyle = '#10b981';
    ctx.font = '900 7.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('£8.00', 459, 173);

    // Stacked takeaway bags on right end of counter
    ctx.fillStyle = '#d4a373';
    ctx.fillRect(542, 164, 24, 16);
    ctx.fillRect(572, 166, 24, 16);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(616, 164, 38, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 6.5px ui-monospace, Menlo, monospace';
    ctx.fillText('NAPKINS', 635, 173);

    // Tufted Red Leatherette Dining Booths on left wall
    for (const by of [274, 378]) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(52, by + 5, 118, 68);
      // Red cushioned benches top & bottom
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.roundRect(48, by, 118, 18, 4);
      ctx.roundRect(48, by + 50, 118, 18, 4);
      ctx.fill();
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Laminated table + silver napkin holder
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(56, by + 18, 102, 32);
      ctx.strokeStyle = '#94a3b8';
      ctx.strokeRect(56, by + 18, 102, 32);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(64, by + 28, 12, 12);
    }

    // Illuminated Tall Drinks Fridge on right wall with colourful cans + cyan floor spill
    const fridgeSpill = ctx.createLinearGradient(680, 0, 744, 0);
    fridgeSpill.addColorStop(0, 'rgba(34, 211, 238, 0)');
    fridgeSpill.addColorStop(1, 'rgba(34, 211, 238, 0.24)');
    ctx.fillStyle = fridgeSpill;
    ctx.fillRect(680, 244, 64, 182);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(744, 244, 78, 182);
    ctx.fillStyle = '#083344';
    ctx.fillRect(750, 252, 62, 166);
    const canColors = ['#ef4444', '#f97316', '#22c55e', '#38bdf8', '#facc15', '#ec4899'];
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = canColors[(row + col) % canColors.length];
        ctx.fillRect(755 + col * 13, 260 + row * 31, 9, 18);
      }
    }
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(744, 244, 78, 182);

    // Interactive Counter Zone Highlight
    this.drawInteractiveZoneFloor(ctx, 326, 224, 208, 46, '#22d3ee', 'ORDER AT COUNTER', simTime);
  }

  private renderSupermarket(ctx: CanvasRenderingContext2D, simTime: number): void {
    const isSainsburys = this.shopTitle.toUpperCase().includes('SAINSBURY');
    this.renderRoomShell25D(
      ctx,
      isSainsburys ? '#3b1206' : '#0f172a',
      isSainsburys ? '#9a3412' : '#1e3a5f',
      isSainsburys ? '#7c2d12' : '#172554',
      isSainsburys ? '#fb923c' : '#38bdf8',
      '#e2e8f0'
    );

    // Polished supermarket linoleum tiles with fluorescent strip reflections
    const tile = 36;
    for (let y = BACK_WALL_FACADE_H; y < INTERIOR_ROOM_H - ROOM_WALL_THICKNESS; y += tile) {
      for (let x = ROOM_WALL_THICKNESS; x < INTERIOR_ROOM_W - ROOM_WALL_THICKNESS; x += tile) {
        const ix = Math.floor(x / tile);
        const iy = Math.floor(y / tile);
        ctx.fillStyle = (ix + iy) % 2 === 0 ? '#e6ebf0' : '#dce3eb';
        ctx.fillRect(x, y, tile, tile);
      }
    }
    // Fluorescent light gloss bands across floor
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(210, 224, 460, 18);
    ctx.fillRect(210, 332, 460, 18);
    ctx.fillRect(210, 434, 460, 16);

    // Back-room Office concrete floor (top-left)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(ROOM_WALL_THICKNESS, BACK_WALL_FACADE_H, 272, 134);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(36, 134, 42, 44); // stacked brown stock boxes
    ctx.fillStyle = '#b45309';
    ctx.fillRect(156, 74, 34, 28);
    ctx.fillRect(194, 78, 30, 26);

    // Back-room office dividing wall + steel door frame
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 196, 198, 18);
    ctx.fillRect(300, 28, 18, 186);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(224, 196, 6, 18);
    ctx.fillRect(298, 196, 6, 18);

    // Staff Only Sign on back-room back wall
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(62, 32, 174, 24);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(62, 32, 174, 24);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 9.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAFF ONLY · BACK OFFICE', 149, 44);

    // Heavy Bolted Steel Floor Safe (with brass dial)
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(52, 72, 74, 52);
    ctx.fillStyle = this.safeRobbed ? '#475569' : '#0f172a';
    ctx.fillRect(48, 66, 74, 52);
    ctx.strokeStyle = this.safeRobbed ? '#94a3b8' : '#facc15';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(48, 66, 74, 52);
    ctx.fillStyle = this.safeRobbed ? '#94a3b8' : '#eab308';
    ctx.beginPath();
    ctx.arc(85, 92, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 8px ui-monospace, Menlo, monospace';
    ctx.fillText(this.safeRobbed ? 'OPEN' : '£350', 85, 92.5);

    if (!this.safeRobbed) {
      this.drawInteractiveZoneFloor(ctx, 50, 128, 128, 44, '#ef4444', 'BACK SAFE +£350', simTime);
    }
    if (this.pryingSafe) {
      const pct = Math.min(1, this.safePryTimer / 1.2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.fillRect(46, 176, 136, 14);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(48, 178, 132 * pct, 10);
    }

    // Storefront Branding Fascia + Cigarette/Lottery Gantry on 2.5D back wall
    ctx.fillStyle = isSainsburys ? '#7f1d1d' : '#0f172a';
    ctx.fillRect(344, 30, 376, 30);
    ctx.strokeStyle = isSainsburys ? '#f97316' : '#22d3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(344, 30, 376, 30);
    ctx.fillStyle = isSainsburys ? '#fdba74' : '#67e8f9';
    ctx.font = '900 13.5px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.fillText(SUPERMARKET_INTERIOR_TITLE, 532, 45.5);

    // Rotating CCTV Camera with live translucent scan cone
    const camSweep = Math.sin(simTime * 1.4) * 0.42;
    ctx.save();
    ctx.translate(796, 52);
    ctx.rotate(Math.PI * 0.78 + camSweep);
    ctx.fillStyle = this.alarmActive ? 'rgba(239,68,68,0.16)' : 'rgba(56,189,248,0.09)';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(130, -34);
    ctx.lineTo(130, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-6, -5, 22, 10);
    ctx.fillStyle = Math.sin(simTime * 8) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(14, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Cashier behind Checkout Counter
    this.renderInteriorNpc(
      ctx,
      584,
      104,
      Math.PI / 2,
      isSainsburys ? '#ea580c' : '#0284c7',
      '#f8fafc',
      '#c89b74',
      'none',
      this.cashierHandsUp
    );

    // Checkout Counter with black rubber conveyor belt, laser scanner & cash register
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(472, 138, 234, 48);
    ctx.fillStyle = isSainsburys ? '#9a3412' : '#1e3a5f';
    ctx.fillRect(468, 132, 234, 48);
    // Black conveyor belt on left half
    ctx.fillStyle = '#18181b';
    ctx.fillRect(476, 138, 72, 26);
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(476, 138, 72, 26);
    // Red laser barcode scanner glow
    ctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
    ctx.fillRect(546, 145, 6, 12);
    // Cash Register Till
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(560, 136, 56, 34);
    ctx.fillStyle = this.tillRobbed ? '#475569' : '#22c55e';
    ctx.fillRect(566, 141, 44, 13);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText(this.tillRobbed ? 'EMPTY' : 'TILL', 588, 161);
    // Lottery Scratchcard Case on right end
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(632, 138, 56, 26);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 7px ui-monospace, Menlo, monospace';
    ctx.fillText('LOTTO', 660, 151);

    if (!this.tillRobbed) {
      this.drawInteractiveZoneFloor(
        ctx,
        500,
        188,
        172,
        44,
        this.alarmActive ? '#f59e0b' : '#ef4444',
        this.alarmActive ? 'GRAB TILL CASH' : 'ROB TILL',
        simTime
      );
    }

    // Yellow "WET FLOOR" A-frame cone near entrance aisle
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(176, 304);
    ctx.lineTo(166, 326);
    ctx.lineTo(186, 326);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Richly Stocked Grocery Aisles with Promo Yellow Shelf Talkers
    const aisleColors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6'];
    const aisles: Rect2D[] = [
      { x: 242, y: 268, w: 160, h: 48 },
      { x: 464, y: 268, w: 160, h: 48 },
      { x: 242, y: 370, w: 160, h: 46 },
      { x: 464, y: 370, w: 160, h: 46 },
    ];
    for (let a = 0; a < aisles.length; a++) {
      const r = aisles[a];
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(r.x + 5, r.y + 6, r.w, r.h);
      ctx.fillStyle = '#334155';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      // Center metal shelf divider
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(r.x, r.y + r.h * 0.5 - 2, r.w, 4);
      for (let s = 0; s < 6; s++) {
        ctx.fillStyle = aisleColors[(a * 2 + s) % aisleColors.length];
        ctx.fillRect(r.x + 8 + s * 24, r.y + 5, 19, 14);
        ctx.fillStyle = aisleColors[(a * 3 + s + 2) % aisleColors.length];
        ctx.fillRect(r.x + 8 + s * 24, r.y + r.h - 19, 19, 14);
      }
      // Yellow promo "MEAL DEAL" endcap barker
      ctx.fillStyle = '#facc15';
      ctx.fillRect(r.x + r.w - 18, r.y + 4, 14, r.h - 8);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }

    // Illuminated Multi-Door Glass Chilled Drinks Fridges along right wall
    const fridgeGlow = ctx.createLinearGradient(692, 0, 758, 0);
    fridgeGlow.addColorStop(0, 'rgba(34, 211, 238, 0)');
    fridgeGlow.addColorStop(1, 'rgba(34, 211, 238, 0.28)');
    ctx.fillStyle = fridgeGlow;
    ctx.fillRect(692, 132, 66, 314);

    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(758, 132, 70, 314);
    const drinkCols = ['#38bdf8', '#22c55e', '#f97316', '#ef4444'];
    for (let f = 0; f < 4; f++) {
      const fy = 142 + f * 75;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.32)';
      ctx.fillRect(764, fy, 56, 64);
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = drinkCols[(f + c) % drinkCols.length];
        ctx.fillRect(768 + c * 12, fy + 10, 8, 18);
        ctx.fillRect(768 + c * 12, fy + 36, 8, 18);
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(764, fy, 56, 64);
    }
  }

  private renderSafeHouse(
    ctx: CanvasRenderingContext2D,
    simTime: number,
    player: InteriorPlayerContext
  ): void {
    this.renderRoomShell25D(ctx, '#111827', '#334155', '#1e293b', '#94a3b8', '#a6825b');

    // Warm oak laminate floor planks with subtle alternating tones
    for (let y = BACK_WALL_FACADE_H; y < INTERIOR_ROOM_H - ROOM_WALL_THICKNESS; y += 20) {
      const row = Math.floor(y / 20);
      ctx.fillStyle = row % 2 === 0 ? '#a8835c' : '#9c7852';
      ctx.fillRect(ROOM_WALL_THICKNESS, y, INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2, 20);
      ctx.strokeStyle = 'rgba(56, 34, 14, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ROOM_WALL_THICKNESS, y);
      ctx.lineTo(INTERIOR_ROOM_W - ROOM_WALL_THICKNESS, y);
      ctx.stroke();
    }

    // Tower-block window on Front Room back wall with moody London sodium streetlight glow
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(102, 30, 144, 28);
    const nightGlow = ctx.createLinearGradient(102, 30, 102, 58);
    nightGlow.addColorStop(0, '#1e3a8a');
    nightGlow.addColorStop(1, '#b45309');
    ctx.fillStyle = nightGlow;
    ctx.fillRect(106, 33, 136, 22);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(102, 30, 144, 28);
    ctx.beginPath();
    ctx.moveTo(174, 30);
    ctx.lineTo(174, 58);
    ctx.stroke();

    // Framed family photo & SE25 print on back walls
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(286, 34, 32, 22);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.strokeRect(286, 34, 32, 22);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(584, 32, 46, 24);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(584, 32, 46, 24);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '900 8px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SE25', 607, 44);

    // Center dividing wall between Front Room & Devon's Bedroom (foyer stays wide open above EXIT mat)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(426, 32, 16, 254);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(422, 28, 16, 254);
    ctx.fillStyle = '#475569';
    ctx.fillRect(424, 28, 12, 250);
    // Warm timber door-jamb cap at bottom end of partition
    ctx.fillStyle = '#78350f';
    ctx.fillRect(421, 278, 18, 6);

    // === FRONT ROOM (LEFT HALF) ===
    // Ornate woven burgundy & gold rug
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(62, 106, 252, 224);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(70, 114, 236, 208);
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(82, 126, 212, 184);

    // Potted corner houseplant (top-left of Front Room)
    ctx.fillStyle = '#9a3412';
    ctx.beginPath();
    ctx.arc(54, 92, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    for (let l = 0; l < 6; l++) {
      const la = (l / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(54 + Math.cos(la) * 10, 92 + Math.sin(la) * 10, 8, 4, la, 0, Math.PI * 2);
      ctx.fill();
    }

    // Plush Stitched 3-Seater Fabric Sofa
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(84, 128, 190, 66);
    ctx.fillStyle = '#1e3a5f';
    ctx.beginPath();
    ctx.roundRect(80, 122, 190, 66, 8);
    ctx.fill();
    // Backrest & armrests
    ctx.fillStyle = '#172554';
    ctx.fillRect(82, 122, 186, 18);
    ctx.fillRect(80, 122, 16, 66);
    ctx.fillRect(254, 122, 16, 66);
    // 3 plush cushions
    ctx.fillStyle = '#2c5282';
    ctx.beginPath();
    ctx.roundRect(98, 142, 48, 40, 4);
    ctx.roundRect(151, 142, 48, 40, 4);
    ctx.roundRect(204, 142, 48, 40, 4);
    ctx.fill();
    // Accent throw pillow
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(102, 144, 16, 16);

    // DEVON'S MUM (MARCIA) — sits on sofa ONLY while !storyCompleted!
    if (!player.storyCompleted) {
      this.renderInteriorNpc(ctx, 175, 158, Math.PI / 2, '#9d174d', '#fbcfe8', '#7c4b31', 'bun', false);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(128, 98, 94, 17);
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(128, 98, 94, 17);
      ctx.fillStyle = '#fbcfe8';
      ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MUM (MARCIA)', 175, 106.5);
    } else {
      // Neatly folded floral blanket on empty sofa
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(204, 144, 42, 34);
      ctx.strokeStyle = '#fdf2f8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(204, 144, 42, 34);
    }

    // Oak Coffee Table
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(118, 224, 122, 44);
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(114, 218, 122, 44, 5);
    ctx.fill();
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (player.storyCompleted) {
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(156, 228, 38, 22);
      ctx.strokeStyle = '#eab308';
      ctx.strokeRect(156, 228, 38, 22);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(72, 188, 208, 22);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(72, 188, 208, 22);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '800 8.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MUM AT HOSPITAL FOR OP ❤️', 176, 199);
    } else {
      // Steaming mug of tea + TV remote
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(146, 240, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(184, 234, 22, 8);
    }

    // Wooden Media Unit & Glowing Widescreen TV
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(104, 328, 142, 38);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(118, 336, 28, 16); // console box
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(140, 342, 3, 3);
    const tvFlicker = 0.68 + 0.24 * Math.sin(simTime * 5.2);
    ctx.fillStyle = `rgba(56, 189, 248, ${tvFlicker.toFixed(2)})`;
    ctx.fillRect(122, 326, 106, 8);
    ctx.fillStyle = `rgba(56, 189, 248, ${(tvFlicker * 0.18).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(122, 326);
    ctx.lineTo(228, 326);
    ctx.lineTo(266, 260);
    ctx.lineTo(84, 260);
    ctx.closePath();
    ctx.fill();

    // === BEDROOM & PREP CORNER (RIGHT HALF) ===
    // Warm amber bedside lamp light pool
    const lampPool = ctx.createRadialGradient(638, 92, 8, 638, 92, 120);
    lampPool.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
    lampPool.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = lampPool;
    ctx.fillRect(518, 62, 240, 180);

    // Bed Frame, Quilted Duvet & Pillows (REST & HEAL)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(650, 80, 158, 110);
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.roundRect(646, 74, 158, 110, 6);
    ctx.fill();
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(652, 108, 146, 70);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(652, 108, 146, 16); // folded sheet edge
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(658, 80, 58, 24, 5);
    ctx.roundRect(732, 80, 58, 24, 5);
    ctx.fill();
    this.drawInteractiveZoneFloor(ctx, 560, 130, 82, 46, '#22c55e', 'REST & HEAL', simTime);

    // Louvered Wooden Wardrobe (TOGGLE FADE / BEANIE / CAP)
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(744, 230, 82, 98);
    ctx.fillStyle = '#5c2d16';
    ctx.fillRect(740, 224, 82, 98);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.strokeRect(740, 224, 82, 98);
    // Silver mirror strip on wardrobe front
    ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.fillRect(746, 234, 10, 78);
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WARDROBE', 786, 274);
    this.drawInteractiveZoneFloor(ctx, 646, 250, 88, 46, '#22d3ee', 'HATS / FADE', simTime);

    // Steel Stash Locker (top-middle bedroom)
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.fillRect(468, 72, 98, 48);
    ctx.fillStyle = '#334155';
    ctx.fillRect(464, 66, 98, 48);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.strokeRect(464, 66, 98, 48);
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
    ctx.fillText('4B STASH LOCKER', 513, 90);
    this.drawInteractiveZoneFloor(ctx, 464, 120, 98, 40, '#a855f7', 'STASH GEAR', simTime);

    // Cash Laundering Desk with Overhead Spotlight, £20 Stacks & Note Counter
    const deskPool = ctx.createRadialGradient(700, 410, 10, 700, 410, 125);
    deskPool.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
    deskPool.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = deskPool;
    ctx.fillRect(575, 290, 245, 215);

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(622, 382, 166, 68);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(618, 376, 166, 68);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(618, 376, 166, 68);
    // Green & purple £20 note stacks + banknote counter
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(634, 392, 26, 14);
    ctx.fillRect(666, 398, 26, 14);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(646, 410, 24, 12);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(720, 390, 46, 30);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(728, 396, 28, 10);
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 8px ui-monospace, Menlo, monospace';
    ctx.fillText('LAUNDER TABLE', 701, 434);
    this.drawInteractiveZoneFloor(ctx, 632, 326, 138, 42, '#f59e0b', 'LAUNDER CASH', simTime);
  }

  private drawInteractiveZoneFloor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    label: string,
    simTime: number
  ): void {
    const pulse = 0.6 + 0.4 * Math.sin(simTime * 4.5);
    ctx.save();
    ctx.fillStyle = `${color}28`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.58 + pulse * 0.42;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(7, 11, 18, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + h * 0.5 - 9, w - 12, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 8.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5);
    ctx.restore();
  }

  private renderExitMat(ctx: CanvasRenderingContext2D, simTime: number): void {
    const pulse = 0.65 + 0.35 * Math.sin(simTime * 5.0);
    const m = INTERIOR_EXIT_MAT;
    ctx.save();
    ctx.fillStyle = `rgba(6, 182, 212, ${(0.24 + 0.16 * pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.roundRect(m.x, m.y, m.w, m.h, 5);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.fillStyle = '#082f49';
    ctx.beginPath();
    ctx.roundRect(m.x + 14, m.y + 11, m.w - 28, 24, 4);
    ctx.fill();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#ecfeff';
    ctx.font = '900 12px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▼  EXIT TO STREET  ▼', m.x + m.w * 0.5, m.y + 23);
    ctx.restore();
  }

  private renderInteriorNpc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    shirtColor: string,
    accentColor: string,
    skinColor: string,
    hairStyle: 'none' | 'cap' | 'bun',
    handsUp: boolean
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 16, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    if (handsUp) {
      ctx.strokeStyle = shirtColor;
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, -10);
      ctx.lineTo(14, -15);
      ctx.moveTo(2, 10);
      ctx.lineTo(14, 15);
      ctx.stroke();
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.arc(15, -15, 5, 0, Math.PI * 2);
      ctx.arc(15, 15, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.roundRect(-10, -16, 20, 32, 9);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.fillRect(-3, -13, 6, 26);

    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(2.5, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    if (hairStyle === 'cap') {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(1, 0, 10, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
      ctx.fillRect(6, -6.5, 7.5, 13);
    } else if (hairStyle === 'bun') {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, Math.PI * 0.4, Math.PI * 1.6);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-8.5, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, Math.PI * 0.45, Math.PI * 1.55);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderJdStore(
    ctx: CanvasRenderingContext2D,
    simTime: number,
    player: InteriorPlayerContext
  ): void {
    // Sleek dark-slate JD flagship shell with cool cobalt lighting
    this.renderRoomShell25D(ctx, '#050810', '#0b1424', '#080e1a', '#1e293b', '#141a24');

    // Polished concrete floor grid with glowing blue LED strip runners
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 1;
    for (let x = 28; x <= INTERIOR_ROOM_W - 28; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, BACK_WALL_FACADE_H);
      ctx.lineTo(x, INTERIOR_ROOM_H - 28);
      ctx.stroke();
    }
    for (let y = BACK_WALL_FACADE_H; y <= INTERIOR_ROOM_H - 28; y += 48) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(INTERIOR_ROOM_W - 28, y);
      ctx.stroke();
    }
    // Electric-blue LED floor trim strips
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(34, BACK_WALL_FACADE_H + 4, INTERIOR_ROOM_W - 68, 3);
    ctx.fillRect(34, INTERIOR_ROOM_H - 36, INTERIOR_ROOM_W - 68, 2.5);

    // North Wall Illuminated Sneaker Wall (left & right backlit cubbies!)
    const sneakerColors = [
      '#f8fafc', '#ef4444', '#38bdf8', '#facc15', '#22c55e', '#a855f7',
      '#e2e8f0', '#fb923c', '#0ea5e9', '#111827', '#f43f5e', '#10b981',
    ];
    for (const startX of [48, 608]) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(startX, 24, 204, 54);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(startX, 24, 204, 54);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 6; c++) {
          const cx = startX + 8 + c * 32;
          const cy = 30 + r * 23;
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.fillRect(cx, cy, 26, 17);
          // Miniature stylized trainer silhouette
          const col = sneakerColors[(r * 6 + c) % sneakerColors.length];
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(cx + 4, cy + 5, 17, 7, 2.5);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx + 4, cy + 11.5, 17, 2.5);
        }
      }
    }

    // Center North Wall Signature Blue-and-Black JD Neon Header
    ctx.fillStyle = '#020617';
    ctx.fillRect(306, 22, 248, 54);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(306, 22, 248, 54);
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(348, 49, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JD', 348, 50);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.fillText('STREETWEAR', 456, 44);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 8.5px ui-monospace, Menlo, monospace';
    ctx.fillText('TRACKSUITS · PUFFERS · TRAINERS', 456, 63);

    // North Checkout Counter + JD Staff Member
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(280, 92, 300, 62);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(280, 92, 300, 62);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(288, 100, 284, 42);
    // Changing mirrors flanking checkout counter (with live outfit tint reflection!)
    const eqSpec = getDevonOutfitSpec(player.outfitId);
    for (const mx of [292, 526]) {
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(mx, 98, 42, 46);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(mx, 98, 42, 46);
      // Mirror diagonal gleam
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx + 6, 138);
      ctx.lineTo(mx + 34, 104);
      ctx.stroke();
      // Live reflection swatch of Devon's active jacket
      ctx.fillStyle = eqSpec.bodyColor;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.roundRect(mx + 14, 114, 14, 18, 4);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    this.renderInteriorNpc(ctx, 430, 118, Math.PI / 2, '#0284c7', '#e0f2fe', '#7c4b31', 'cap', false);

    // Left Tracksuits Rack Island (displaying all 4 JD Tracksuit colorways!)
    const pulse = 0.65 + 0.35 * Math.sin(simTime * 4.5);
    ctx.save();
    ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
    ctx.fillRect(72, 180, 206, 160);
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + 0.35 * pulse).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 180, 206, 160);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(96, 204, 158, 112);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(96, 204, 158, 112);
    // Chrome clothing rails + hanging tracksuits
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(108, 226, 134, 4);
    ctx.fillRect(108, 286, 134, 4);
    JD_TRACKSUIT_OUTFITS.forEach((o, i) => {
      const gx = 114 + i * 32;
      ctx.fillStyle = o.bodyColor;
      ctx.beginPath();
      ctx.roundRect(gx, 214, 24, 28, 4);
      ctx.fill();
      ctx.fillStyle = o.accentColor;
      ctx.fillRect(gx + 3, 224, 18, 4);
      ctx.fillStyle = o.trouserColor;
      ctx.beginPath();
      ctx.roundRect(gx + 2, 274, 20, 26, 3);
      ctx.fill();
    });
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '900 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TRACKSUITS · £110–£125', 175, 194);
    ctx.restore();

    // Right Puffer Jackets Rack Island (displaying all 4 JD Puffer colorways!)
    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.fillRect(582, 180, 206, 160);
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.45 + 0.35 * pulse).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(582, 180, 206, 160);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(606, 204, 158, 112);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(606, 204, 158, 112);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(618, 226, 134, 4);
    ctx.fillRect(618, 286, 134, 4);
    JD_PUFFER_OUTFITS.forEach((o, i) => {
      const gx = 624 + i * 32;
      ctx.fillStyle = o.bodyColor;
      ctx.beginPath();
      ctx.roundRect(gx, 212, 26, 32, 6);
      ctx.fill();
      // Puffer quilt lines
      ctx.strokeStyle = o.glossy ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(gx + 2, 222);
      ctx.lineTo(gx + 24, 222);
      ctx.moveTo(gx + 2, 232);
      ctx.lineTo(gx + 24, 232);
      ctx.stroke();
      ctx.fillStyle = o.hoodColor;
      ctx.beginPath();
      ctx.roundRect(gx + 3, 274, 20, 24, 5);
      ctx.fill();
    });
    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PUFFER JACKETS · £155–£170', 685, 194);
    ctx.restore();

    // Center Backlit Trainer Display Plinth
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(378, 266, 104, 52);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(378, 266, 104, 52);
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = s === 0 ? '#f8fafc' : s === 1 ? '#38bdf8' : '#ef4444';
      ctx.beginPath();
      ctx.roundRect(388 + s * 31, 284, 22, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(388 + s * 31, 295, 22, 3);
    }

    // Side Full-Length Changing Mirrors along East & West walls
    for (const [mx, mw] of [[28, 12], [INTERIOR_ROOM_W - 40, 12]] as const) {
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.28;
      ctx.fillRect(mx, 190, mw, 156);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(mx, 190, mw, 156);
    }
  }

  private renderDrezHideout(ctx: CanvasRenderingContext2D, simTime: number): void {
    // Gritty Blackthorn Estate Stash House interior (exposed concrete, moody crimson lamp glow)
    this.renderRoomShell25D(ctx, '#120c0c', '#1f1618', '#151012', '#27272a', '#1c1917');

    // Scuffed dark timber floorboards
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1.2;
    for (let y = BACK_WALL_FACADE_H; y < INTERIOR_ROOM_H - 28; y += 22) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(INTERIOR_ROOM_W - 28, y);
      ctx.stroke();
    }

    // Worn red Persian rug in center of duelling arena
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(225, 190, 410, 210);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.strokeRect(233, 198, 394, 194);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(246, 210, 368, 170);

    // North wall spray-painted B-BLOCK crown mural + bare flickering bulb glow
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
    ctx.fillRect(280, 26, 300, 48);
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 18px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("B-BLOCK KINGPIN · DREZ'S STASH", 430, 50);

    // Back leather sofa
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(315, 82, 230, 56, 8);
    ctx.fill();
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Metal cash crates (left) & stereo/stash table (right)
    ctx.fillStyle = '#27272a';
    ctx.fillRect(62, 120, 72, 98);
    ctx.strokeStyle = '#52525b';
    ctx.strokeRect(62, 120, 72, 98);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(74, 134, 22, 12);
    ctx.fillRect(102, 134, 22, 12);
    ctx.fillRect(74, 152, 22, 12);

    ctx.fillStyle = '#27272a';
    ctx.fillRect(726, 120, 72, 98);
    ctx.strokeStyle = '#52525b';
    ctx.strokeRect(726, 120, 72, 98);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(742, 146, 40, 18);

    // Concrete structural pillars
    for (const [px, py] of [[144, 332], [662, 332]] as const) {
      ctx.fillStyle = '#292524';
      ctx.fillRect(px, py, 54, 54);
      ctx.strokeStyle = '#44403c';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, 54, 54);
    }

    // Moody overhead lamp pool
    const flicker = 0.92 + Math.sin(simTime * 23) * 0.05;
    const lamp = ctx.createRadialGradient(430, 290, 20, 430, 290, 260);
    lamp.addColorStop(0, `rgba(251, 191, 36, ${(0.11 * flicker).toFixed(3)})`);
    lamp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(28, BACK_WALL_FACADE_H, INTERIOR_ROOM_W - 56, INTERIOR_ROOM_H - BACK_WALL_FACADE_H - 28);
  }

  private renderDrezBossSprite(ctx: CanvasRenderingContext2D, simTime: number): void {
    const boss = this.drezBoss;
    if (!boss) return;

    ctx.save();
    ctx.translate(boss.x, boss.y);

    // Boss threat ring + dramatic Windup Telegraph & Active Guard Shield
    if (boss.state !== 'defeated') {
      const pulse = 0.55 + 0.45 * Math.sin(simTime * (boss.phase === 2 ? 12 : 7));
      ctx.strokeStyle =
        boss.state === 'windup'
          ? boss.heavyAttack
            ? 'rgba(239, 68, 68, 0.98)'
            : 'rgba(250, 204, 21, 0.95)'
          : boss.parryStaggered
          ? 'rgba(56, 189, 248, 0.92)'
          : boss.phase === 2
          ? `rgba(239, 68, 68, ${(0.55 + 0.4 * pulse).toFixed(2)})`
          : `rgba(250, 204, 21, ${(0.45 + 0.35 * pulse).toFixed(2)})`;
      ctx.lineWidth = boss.state === 'windup' ? (boss.heavyAttack ? 4.5 : 3.5) : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();

      // Expanding warning telegraph ring during windup so Devon can read & BLOCK/PARRY!
      if (boss.state === 'windup') {
        const tProg = Math.max(0, Math.min(1, 1 - boss.stateTimer / (boss.heavyAttack ? 0.48 : 0.36)));
        ctx.strokeStyle = boss.heavyAttack
          ? `rgba(239, 68, 68, ${(0.9 - tProg * 0.5).toFixed(2)})`
          : `rgba(254, 240, 138, ${(0.88 - tProg * 0.45).toFixed(2)})`;
        ctx.lineWidth = boss.heavyAttack ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 28 + tProg * (boss.heavyAttack ? 42 : 28), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active steel-gold Guard Shield arc when Drez is actively guarding!
      if (boss.state === 'guard' && boss.parryWindow > 0 && boss.guardBlocksLeft > 0) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 32, boss.angle - 0.92, boss.angle + 0.92);
        ctx.stroke();
      }
    }

    ctx.rotate(boss.angle);

    if (boss.state === 'defeated') {
      // Drez collapsed flat on the stash house floor, Gold Rambo Machete dropped beside him
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.roundRect(-20, -13, 36, 26, 8);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#7c4c2f';
      ctx.beginPath();
      ctx.arc(18, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      // Dropped glinting Gold Rambo Machete beside Drez
      ctx.save();
      ctx.translate(10, 22);
      ctx.rotate(0.45);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, -2.5, 28, 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(4, -1.2, 22, 1.5);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-7, -3, 8, 6);
      ctx.restore();
      ctx.restore();
      return;
    }

    // Imposing broader/taller 1.22x kingpin silhouette
    ctx.scale(1.22, 1.22);

    const stride = Math.sin(boss.walkCycle) * 5.2;
    ctx.fillStyle = 'rgba(0,0,0,0.46)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 18, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy black boots
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(stride - 4, -10, 10, 5.5, 2);
    ctx.roundRect(-stride - 4, 4.5, 10, 5.5, 2);
    ctx.fill();

    // Glossy Black Designer Puffer with Crimson trim & glossy baffle highlights
    ctx.fillStyle = boss.hitFlashTimer > 0 ? '#ffffff' : '#090b10';
    ctx.beginPath();
    ctx.roundRect(-12, -18, 24, 36, 10);
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    // Glossy puffer specular bands
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, -15);
    ctx.lineTo(-5, 15);
    ctx.moveTo(3, -15);
    ctx.lineTo(3, 15);
    ctx.stroke();

    // Glinting Gold Rambo Machete (windup pull-back + glint star, slash sweep, or raised defensive guard!)
    ctx.save();
    const isGuarding = boss.state === 'guard' && boss.parryWindow > 0 && boss.guardBlocksLeft > 0;
    const bladeAng =
      boss.state === 'windup'
        ? boss.heavyAttack
          ? -1.55
          : -1.18
        : boss.slashAnimTimer > 0
        ? 1.15 - (boss.slashAnimTimer / (boss.heavyAttack ? 0.30 : 0.24)) * 2.25
        : boss.state === 'phase_clash'
        ? -0.45
        : isGuarding
        ? -1.02
        : 0.15;
    ctx.translate(isGuarding ? 12 : 8, isGuarding ? 4 : 12);
    ctx.rotate(bladeAng);
    // Wrapped grip
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-3, -2.5, 8, 5);
    // Gold guard
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(4, -5, 2.5, 10);
    // Serrated Gold Rambo blade + gleaming highlight
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.lineTo(28, -4);
    ctx.lineTo(32, 0);
    ctx.lineTo(27, 3.2);
    ctx.lineTo(6, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(8, -2, 20, 1.4);

    // Sharp 4-point Parry Telegraph Glint Star at the tip of Drez's Gold Rambo during windup!
    if (boss.state === 'windup') {
      const gScale = 0.85 + 0.45 * Math.sin(simTime * 28);
      const rLong = (boss.heavyAttack ? 14 : 10) * gScale;
      const rShort = 2.6 * gScale;
      ctx.save();
      ctx.translate(29, 0);
      ctx.fillStyle = boss.heavyAttack ? '#ef4444' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(0, -rLong);
      ctx.lineTo(rShort, -rShort);
      ctx.lineTo(rLong, 0);
      ctx.lineTo(rShort, rShort);
      ctx.lineTo(0, rLong);
      ctx.lineTo(-rShort, rShort);
      ctx.lineTo(-rLong, 0);
      ctx.lineTo(-rShort, -rShort);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Gold/crimson slash arc when Drez swings!
    if (boss.slashAnimTimer > 0) {
      const sp = Math.min(1, boss.slashAnimTimer / 0.24);
      ctx.strokeStyle =
        boss.heavyAttack || boss.phase === 2
          ? `rgba(239, 68, 68, ${sp.toFixed(2)})`
          : `rgba(250, 204, 21, ${sp.toFixed(2)})`;
      ctx.lineWidth = boss.heavyAttack ? 7.5 : 5;
      ctx.beginPath();
      ctx.arc(6, 0, boss.heavyAttack ? 40 : 34, -1.35, 1.35);
      ctx.stroke();
    }

    // Head with dark ski-mask & sharp glare
    ctx.fillStyle = '#7c4c2f';
    ctx.beginPath();
    ctx.arc(2.5, 0, 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c0d11';
    ctx.beginPath();
    ctx.arc(1.2, 0, 10.6, 0, Math.PI * 2);
    ctx.fill();
    // Eye slit & fierce eyes
    ctx.fillStyle = '#7c4c2f';
    ctx.fillRect(4.5, -5.2, 5.2, 10.4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(7.4, -3.5, 1.8, 2.2);
    ctx.fillRect(7.4, 1.3, 1.8, 2.2);

    ctx.restore();
  }

  private renderDevonInterior(
    ctx: CanvasRenderingContext2D,
    player: InteriorPlayerContext,
    simTime: number
  ): void {
    const stride = Math.sin(this.walkCycle) * 5.8;
    const armSwing = Math.sin(this.walkCycle) * 4.2;
    const outfit = getDevonOutfitSpec(player.outfitId);
    ctx.save();
    ctx.translate(this.px, this.py);

    // Subtle glowing ground ring under Devon
    ctx.strokeStyle = this.devonHitFlashTimer > 0 ? 'rgba(239, 68, 68, 0.85)' : 'rgba(34, 211, 238, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + Math.sin(simTime * 5) * 1.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(this.angle);

    // Soft grounded shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 17, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Detailed trainers with sole & heel tab stepping smoothly
    for (const side of [-1, 1] as const) {
      const sx = side === -1 ? stride - 4 : -stride - 4;
      const sy = side === -1 ? -10.5 : 4.8;
      ctx.fillStyle = outfit.trainerSole;
      ctx.beginPath();
      ctx.roundRect(sx - 1, sy - 0.5, 11.5, 6.2, 2.5);
      ctx.fill();
      ctx.fillStyle = outfit.trainerColor;
      ctx.beginPath();
      ctx.roundRect(sx, sy, 9.8, 5.2, 2.2);
      ctx.fill();
    }

    // Counter-swinging layered arms
    ctx.fillStyle = outfit.sleeveColor;
    ctx.beginPath();
    ctx.roundRect(-2 - armSwing, -20, 12, 6, 3);
    ctx.roundRect(-2 + armSwing, 14, 12, 6, 3);
    ctx.fill();
    // Cuff trim
    ctx.fillStyle = outfit.accentColor;
    ctx.fillRect(7 - armSwing, -19.5, 2.5, 5);
    ctx.fillRect(7 + armSwing, 14.5, 2.5, 5);

    // Protagonist torso: either quilted JD Puffer OR sleek Tech-Fleece Tracksuit
    ctx.fillStyle = this.devonHitFlashTimer > 0 ? '#ffffff' : outfit.bodyColor;
    ctx.beginPath();
    ctx.roundRect(-11.5, -17.5, 23, 35, 9.5);
    ctx.fill();

    if (outfit.isPuffer) {
      // Two-tone top yoke if applicable
      if (outfit.twoToneTop) {
        ctx.fillStyle = outfit.twoToneTop;
        ctx.beginPath();
        ctx.roundRect(-11.5, -17.5, 11, 35, [9.5, 0, 0, 9.5]);
        ctx.fill();
      }
      ctx.strokeStyle = outfit.glossy ? 'rgba(226, 232, 240, 0.42)' : 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Puffer quilted horizontal baffles
      ctx.strokeStyle = outfit.glossy ? 'rgba(255, 255, 255, 0.24)' : 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4, -15.5);
      ctx.lineTo(-4, 15.5);
      ctx.moveTo(4, -15.5);
      ctx.lineTo(4, 15.5);
      ctx.stroke();
    } else {
      // Sleek Tracksuit / Tech Fleece chevron seam & side taping
      ctx.strokeStyle = outfit.accentColor;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(10, -14);
      ctx.moveTo(-10, 14);
      ctx.lineTo(10, 14);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(3, -15);
      ctx.lineTo(8, 0);
      ctx.lineTo(3, 15);
      ctx.stroke();
    }

    // Layered hoodie collar behind neck
    ctx.fillStyle = outfit.hoodColor;
    ctx.beginPath();
    ctx.ellipse(-7, 0, 5.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Drawn weapon + dynamic blade slash arc OR raised diagonal blocking guard stance!
    const showBlade =
      (player.weaponDrawn && player.equippedMachete) || this.activeInterior === 'drez_hideout';
    if (showBlade) {
      const slashProg = this.devonSlashTimer > 0 ? this.devonSlashTimer / 0.24 : 0;
      const inGuard = this.activeInterior === 'drez_hideout' && this.devonBlocking && slashProg <= 0;
      const inLock = this.activeInterior === 'drez_hideout' && this.drezBoss?.state === 'phase_clash';
      ctx.save();
      ctx.translate(inGuard ? 14 : 8, inGuard ? 4 : 11);
      ctx.rotate(
        slashProg > 0
          ? -1.25 + (1 - slashProg) * 2.5
          : inLock
          ? -0.52
          : inGuard
          ? -1.18
          : 0.12
      );
      ctx.fillStyle = '#475569';
      ctx.fillRect(-2, -2.5, 7, 5);
      ctx.fillStyle = this.devonRiposteReady ? '#fef08a' : '#f1f5f9';
      ctx.fillRect(5, -2.2, 23, 4.4);
      ctx.fillStyle = this.devonRiposteReady ? '#f59e0b' : '#38bdf8';
      ctx.fillRect(7, -2.2, 19, 1.4);
      ctx.restore();

      if (slashProg > 0) {
        ctx.strokeStyle = this.devonRiposteReady
          ? `rgba(250, 204, 21, ${(slashProg * 0.96).toFixed(2)})`
          : `rgba(224, 242, 254, ${(slashProg * 0.92).toFixed(2)})`;
        ctx.lineWidth = this.devonRiposteReady ? 6.5 : 4.5;
        ctx.beginPath();
        ctx.arc(8, 0, 34, -1.25, 1.25);
        ctx.stroke();
      }
    }

    // Head with crisp protagonist fade hairline
    ctx.fillStyle = '#5c3520';
    ctx.beginPath();
    ctx.arc(2.8, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    // Directional Devon headwear (Sharp Fade / Black Beanie / Dark Cap)
    if (player.headwear === 'beanie') {
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(1.5, 0, 10.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (player.headwear === 'cap') {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(1.5, 0, 10.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.roundRect(7.5, -7.5, 8.5, 15, 3);
      ctx.fill();
    } else {
      // Crisp dark top + tapered temple fade
      ctx.fillStyle = '#0d0f14';
      ctx.beginPath();
      ctx.arc(1.2, 0, 9.6, Math.PI * 0.38, Math.PI * 1.62);
      ctx.fill();
      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(1.6, 0, 9.4, Math.PI * 0.45, Math.PI * 1.55);
      ctx.stroke();
    }

    // Indoor guard stance & Perfect Parry spark star during Drez Hideout duel
    if (this.activeInterior === 'drez_hideout') {
      if (this.devonBlocking) {
        ctx.save();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(6, 0, 22, -0.85, 0.85);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(27, 94, 58, 0.72)';
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.arc(5, 0, 20, -0.78, 0.78);
        ctx.stroke();
        ctx.restore();
      }
      if (this.devonParryFlashTimer > 0) {
        const pa = Math.min(1, this.devonParryFlashTimer / 0.25);
        ctx.save();
        ctx.translate(20, 0);
        ctx.strokeStyle = `rgba(254, 240, 138, ${pa.toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 16 + (1 - pa) * 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private renderPoliceStation(ctx: CanvasRenderingContext2D, simTime: number): void {
    // Authentic UK Met Police Custody Suite: institutional tiled corridor, 3 cells & iconic green stripe (#1b7a43)!
    this.renderRoomShell25D(ctx, '#1e293b', '#e2e8f0', '#cbd5e1', '#1b7a43', '#cfd8dc');

    // Light grey institutional custody floor tiles
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(
      ROOM_WALL_THICKNESS,
      BACK_WALL_FACADE_H,
      INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2,
      INTERIOR_ROOM_H - BACK_WALL_FACADE_H - ROOM_WALL_THICKNESS
    );
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.16)';
    ctx.lineWidth = 1;
    for (let x = ROOM_WALL_THICKNESS; x < INTERIOR_ROOM_W - ROOM_WALL_THICKNESS; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, BACK_WALL_FACADE_H);
      ctx.lineTo(x, INTERIOR_ROOM_H - ROOM_WALL_THICKNESS);
      ctx.stroke();
    }
    for (let y = BACK_WALL_FACADE_H; y < INTERIOR_ROOM_H - ROOM_WALL_THICKNESS; y += 36) {
      ctx.beginPath();
      ctx.moveTo(ROOM_WALL_THICKNESS, y);
      ctx.lineTo(INTERIOR_ROOM_W - ROOM_WALL_THICKNESS, y);
      ctx.stroke();
    }

    // Harsh overhead fluorescent strip light pools along the custody corridor
    for (let lx = 170; lx <= 690; lx += 260) {
      const stripGrad = ctx.createRadialGradient(lx, 294, 8, lx, 294, 128);
      stripGrad.addColorStop(0, 'rgba(241, 245, 249, 0.34)');
      stripGrad.addColorStop(1, 'rgba(241, 245, 249, 0)');
      ctx.fillStyle = stripGrad;
      ctx.fillRect(lx - 130, 266, 260, 74);
      // Overhead strip diffuser hint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(lx - 42, 286, 84, 5);
    }

    // Classic British Custody Suite white tiled wall + iconic GREEN horizontal stripe (#1b7a43) along north wall
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ROOM_WALL_THICKNESS, 12, INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2, 50);
    ctx.fillStyle = '#1b7a43';
    ctx.fillRect(ROOM_WALL_THICKNESS, 36, INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2, 14);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(326, 16, 208, 20);
    ctx.font = '900 10.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MET POLICE · CUSTODY SUITE', 430, 26);

    // Three Custody Cell Floors (Cell 01 left, Cell 02 center = Devon, Cell 03 right)
    ctx.fillStyle = '#b0bec5';
    ctx.fillRect(ROOM_WALL_THICKNESS, BACK_WALL_FACADE_H, 266, 186);
    ctx.fillRect(310, BACK_WALL_FACADE_H, 240, 186);
    ctx.fillRect(566, BACK_WALL_FACADE_H, 266, 186);

    // British police green stripe inside all 3 cells + cell numbers
    ctx.fillStyle = '#1b7a43';
    ctx.fillRect(ROOM_WALL_THICKNESS + 4, BACK_WALL_FACADE_H + 2, 258, 8);
    ctx.fillRect(314, BACK_WALL_FACADE_H + 2, 232, 8);
    ctx.fillRect(570, BACK_WALL_FACADE_H + 2, 258, 8);

    ctx.font = '900 9px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#1e293b';
    ctx.fillText('CELL 01 · DETAINED', 162, 80);
    ctx.fillText('CELL 02 · HOLDING', 430, 80);
    ctx.fillText('CELL 03 · DETAINED', 700, 80);

    // Helper: Bolted steel custody bench + waterproof pad + stainless-steel cell sink/toilet unit
    const drawCellFixtures = (bx: number, sx: number) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(bx, 92, 112, 34);
      ctx.fillStyle = '#1b7a43';
      ctx.fillRect(bx + 4, 96, 104, 26);
      // Stainless steel cell toilet & sink combo
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(sx, 88, 46, 36);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, 88, 46, 36);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(sx + 16, 106, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(sx + 30, 96, 11, 18);
    };
    drawCellFixtures(48, 224);
    drawCellFixtures(326, 486);
    drawCellFixtures(584, 760);

    // Concrete partition walls with green horizontal trim band
    const wallRects = [
      { x: 28, y: 248, w: 278, h: 18 },
      { x: 294, y: 62, w: 16, h: 204 },
      { x: 310, y: 248, w: 78, h: 18 },
      { x: 476, y: 248, w: 80, h: 18 },
      { x: 550, y: 62, w: 16, h: 204 },
      { x: 566, y: 248, w: 266, h: 18 },
    ];
    for (let i = 0; i < wallRects.length; i++) {
      const w = wallRects[i];
      ctx.fillStyle = '#475569';
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = '#1b7a43';
      ctx.fillRect(w.x, w.y + 5, w.w, 6);
    }

    // Closed heavy steel doors for Cell 01 & Cell 03 with hatch windows
    const drawStaticCellDoor = (dx: number) => {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(dx, 249, 88, 16);
      ctx.fillStyle = '#1b7a43';
      ctx.fillRect(dx + 4, 254, 80, 5);
      // Meal hatch & viewing slit
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(dx + 28, 251, 32, 11);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(dx + 32, 254, 24, 3);
    };
    drawStaticCellDoor(118);
    drawStaticCellDoor(654);

    // Animated heavy steel Cell 02 Door (Devon's arrest cell — swings outward when Sergeant buzzes!)
    ctx.save();
    ctx.translate(388, 257);
    ctx.rotate(this.cellDoorOpenProgress * (Math.PI * 0.46));
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, -8, 88, 16);
    ctx.fillStyle = '#1b7a43';
    ctx.fillRect(4, -3, 80, 6);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, -5, 32, 10);
    ctx.restore();

    // Cell 02 electronic lock status LED (red locked -> green buzzed open)
    const ledPulse = 0.65 + 0.35 * Math.sin(simTime * 10);
    ctx.fillStyle = this.custodyCellLocked
      ? `rgba(239, 68, 68, ${ledPulse.toFixed(2)})`
      : '#22c55e';
    ctx.beginPath();
    ctx.arc(484, 257, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Helper for top-down 2.5D articulated Police Station NPCs
    const drawCustodyPerson = (
      x: number,
      y: number,
      ang: number,
      bodyHex: string,
      skinHex: string,
      opts?: { policeCap?: boolean; hiVis?: boolean; handcuffed?: boolean; whiteShirt?: boolean }
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(2, 3, 12, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bodyHex;
      ctx.beginPath();
      ctx.roundRect(-10, -13, 20, 26, 7);
      ctx.fill();
      if (opts?.hiVis) {
        ctx.fillStyle = '#bef264';
        ctx.fillRect(-7, -10, 14, 20);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-4, -9, 8, 18);
      }
      if (opts?.whiteShirt) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-4, -5, 8, 10);
      }
      if (opts?.handcuffed) {
        // Arms cuffed behind back with silver cuffs
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-12, -5, 4, 10);
      }
      ctx.fillStyle = skinHex;
      ctx.beginPath();
      ctx.arc(1, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      if (opts?.policeCap) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
        // Sillitoe chequered band hint
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-2, -6, 2.5, 12);
      }
      ctx.restore();
    };

    // Detained NPC in Cell 01 banging/shouting through the steel door hatch!
    const cell1Sway = Math.sin(simTime * 5.2) * 3;
    drawCustodyPerson(162 + cell1Sway, 224, Math.PI * 0.5, '#3f3f46', '#8d5524');
    const cell1Lines = [
      'I want my solicitor!',
      'How long am I in here for gov?!',
      'Check the CCTV, I never touched him!',
      'Oi gov, pass me a cup of tea!',
    ];
    const cell1Line = cell1Lines[Math.floor(simTime / 3.8) % cell1Lines.length];
    this.drawSpeechBubble(ctx, 162, 182, cell1Line, false);

    // Detained NPC pacing in Cell 03
    const cell3Pace = Math.sin(simTime * 1.5) * 42;
    drawCustodyPerson(700 + cell3Pace, 186, cell3Pace >= 0 ? 0 : Math.PI, '#1e293b', '#c68642');

    // Met Police Officer #1 patrolling smoothly along the tiled custody corridor
    const patrolX = 240 + (Math.sin(simTime * 0.45) * 0.5 + 0.5) * 340;
    const patrolDir = Math.cos(simTime * 0.45) >= 0 ? 0 : Math.PI;
    drawCustodyPerson(patrolX, 296, patrolDir, '#0f172a', '#d6a47c', { policeCap: true, hiVis: true });

    // Waiting bench (bottom-left)
    ctx.fillStyle = '#334155';
    ctx.fillRect(60, 374, 146, 36);
    ctx.fillStyle = '#475569';
    ctx.fillRect(64, 378, 138, 28);

    // Raised Custody Booking Desk + dual PNC monitors + release buzzer panel
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(512, 344, 268, 52);
    ctx.fillStyle = '#1b7a43';
    ctx.fillRect(512, 388, 268, 8);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(544, 354, 34, 18);
    ctx.fillRect(704, 354, 34, 18);
    // Custody buzzer console button
    ctx.fillStyle = this.custodyCellLocked ? '#ef4444' : '#22c55e';
    ctx.fillRect(622, 358, 18, 10);
    ctx.font = '900 9px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('RAISED BOOKING DESK · SIGN OUT', 646, 378);

    // Custody Sergeant behind the Raised Booking Desk (with crisp SGT badge)
    drawCustodyPerson(
      POLICE_STATION_STAFF[0].x,
      POLICE_STATION_STAFF[0].y,
      Math.PI * 0.5,
      '#0f172a',
      '#d6a47c',
      { policeCap: true, whiteShirt: true }
    );
    ctx.font = '900 8px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#fde047';
    ctx.fillText('CUSTODY SGT', POLICE_STATION_STAFF[0].x, POLICE_STATION_STAFF[0].y - 18);

    // Met Police Officer #2 booking a Handcuffed Suspect in front of the Booking Desk
    drawCustodyPerson(572, 422, -Math.PI * 0.5, '#0f172a', '#8d5524', { policeCap: true, hiVis: true });
    drawCustodyPerson(612, 424, -Math.PI * 0.5, '#52525b', '#6f4222', { handcuffed: true });

    // Met Police Officer #3 watching the front custody doors
    drawCustodyPerson(268, 422, 0.35, '#0f172a', '#e0ac69', { policeCap: true, hiVis: true });

    // Front exit door guide arrows painted on floor
    ctx.font = '800 9px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#1b7a43';
    ctx.fillText('▼ FRONT STATION EXIT DOORS ▼', 430, 470);
  }

  private renderHospital(ctx: CanvasRenderingContext2D, simTime: number): void {
    // Authentic NHS Crow Heath General A&E Department: clinical tiles, NHS Blue (#005eb8), live staff & patients!
    this.renderRoomShell25D(ctx, '#0f172a', '#f1f5f9', '#e2e8f0', '#005eb8', '#e6eef5');

    // Clean clinical A&E floor with blue directional floor guidance strip
    ctx.fillStyle = '#e6eef5';
    ctx.fillRect(
      ROOM_WALL_THICKNESS,
      BACK_WALL_FACADE_H,
      INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2,
      INTERIOR_ROOM_H - BACK_WALL_FACADE_H - ROOM_WALL_THICKNESS
    );
    ctx.fillStyle = 'rgba(0, 94, 184, 0.14)';
    ctx.fillRect(398, 250, 64, 236); // blue walkway from bays to sliding exit doors

    // North wall NHS Blue & White Header Signage
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ROOM_WALL_THICKNESS, 12, INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2, 50);
    ctx.fillStyle = '#005eb8';
    ctx.fillRect(ROOM_WALL_THICKNESS, 16, INTERIOR_ROOM_W - ROOM_WALL_THICKNESS * 2, 30);
    // White NHS lozenge
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46, 21, 56, 20);
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillStyle = '#005eb8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NHS', 74, 31.5);
    ctx.font = '900 11px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('CROW HEATH GENERAL · ACCIDENT & EMERGENCY (A&E)', 455, 31.5);

    // Privacy-Curtained A&E Treatment Bays (Bay 1 & Bay 2)
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(ROOM_WALL_THICKNESS, BACK_WALL_FACADE_H, 284, 192);
    ctx.fillRect(562, BACK_WALL_FACADE_H, 270, 192);

    // Light teal hospital privacy curtains along bay partitions
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(312, 62, 14, 192);
    ctx.fillRect(548, 62, 14, 192);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(319, 66);
    ctx.lineTo(319, 250);
    ctx.moveTo(555, 66);
    ctx.lineTo(555, 250);
    ctx.stroke();

    // Treatment Bay Hospital Beds + IV drip stands + ECG heart-rate monitors
    const drawHospitalBed = (bx: number, by: number, occupied: boolean) => {
      ctx.fillStyle = '#475569';
      ctx.fillRect(bx - 4, by - 4, 120, 74); // steel bed frame
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(bx, by, 112, 66);
      ctx.fillStyle = '#005eb8';
      ctx.fillRect(bx + 36, by + 4, 72, 58); // folded NHS blanket
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(bx + 6, by + 12, 24, 42); // pillow
      if (occupied) {
        // Recovering patient resting in bed
        ctx.fillStyle = '#c68642';
        ctx.beginPath();
        ctx.arc(bx + 20, by + 33, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(bx + 17, by + 33, 7.2, Math.PI * 0.55, Math.PI * 1.45);
        ctx.fill();
      }
      // Chrome IV Drip Stand + translucent saline bag beside bed
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(bx - 14, by + 12, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(bx - 18, by + 6, 8, 11);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 18, by + 6, 8, 11);
    };
    drawHospitalBed(78, 106, false);
    drawHospitalBed(662, 106, true);

    // Heart-rate ECG monitors beside Bay 1 & Bay 2 beds with live green pulse traces
    const drawEcgMonitor = (mx: number, my: number, phaseOff: number) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(mx, my, 42, 38);
      ctx.fillStyle = '#020617';
      ctx.fillRect(mx + 4, my + 4, 34, 24);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1.8;
      const ecgPhase = (simTime * 2.4 + phaseOff) % 1;
      ctx.beginPath();
      ctx.moveTo(mx + 6, my + 16);
      ctx.lineTo(mx + 14, my + 16);
      ctx.lineTo(mx + 17, my + 8 - Math.sin(ecgPhase * Math.PI * 2) * 3);
      ctx.lineTo(mx + 21, my + 24);
      ctx.lineTo(mx + 25, my + 16);
      ctx.lineTo(mx + 36, my + 16);
      ctx.stroke();
    };
    drawEcgMonitor(208, 98, 0);
    drawEcgMonitor(604, 98, 0.45);

    ctx.font = '800 9px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#005eb8';
    ctx.fillText('A&E BAY 01', 150, 82);
    ctx.fillText('RESUS / STRETCHER TRANSFER', 430, 82);
    ctx.fillText('A&E BAY 02', 706, 82);

    // Central Paramedic Stretcher with wheeled frame & patient
    ctx.fillStyle = '#facc15';
    ctx.fillRect(388, 110, 84, 42);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(393, 114, 74, 34);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(418, 117, 45, 28);
    ctx.fillStyle = '#8d5524';
    ctx.beginPath();
    ctx.arc(406, 131, 7, 0, Math.PI * 2);
    ctx.fill();

    // Waiting Room Blue NHS Chair Rows + Parked Wheelchairs (mid-left)
    const drawChairRow = (ry: number) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(74, ry + 12, 162, 8);
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = '#005eb8';
        ctx.beginPath();
        ctx.roundRect(78 + c * 40, ry, 32, 32, 4);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(82 + c * 40, ry + 4, 24, 6);
      }
    };
    drawChairRow(332);
    drawChairRow(396);
    ctx.font = '800 8.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText('A&E WAITING AREA', 155, 318);

    // Parked Hospital Wheelchairs next to waiting area
    const drawWheelchair = (wx: number, wy: number) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx - 11, wy - 10, 3, 20);
      ctx.fillRect(wx + 8, wy - 10, 3, 20);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx - 8, wy - 7, 16, 15);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(wx - 8, wy - 7, 16, 15);
    };
    drawWheelchair(262, 348);
    drawWheelchair(262, 412);

    // NHS Reception & Triage Desk (mid-right)
    ctx.fillStyle = '#005eb8';
    ctx.fillRect(536, 328, 242, 48);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(542, 333, 230, 14);
    ctx.font = '900 9.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('NHS A&E RECEPTION & TRIAGE', 657, 360);

    // Helper: Hospital Staff & Patients (Doctors in white coats/scrubs, Nurses, Paramedics, Patients)
    const drawHospitalPerson = (
      x: number,
      y: number,
      ang: number,
      outfitHex: string,
      skinHex: string,
      opts?: { stethoscope?: boolean; paramedicStripe?: boolean; hairHex?: string }
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(2, 3, 12, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = outfitHex;
      ctx.beginPath();
      ctx.roundRect(-10, -13, 20, 26, 7);
      ctx.fill();
      if (opts?.stethoscope) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(2, 0, 7, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.stroke();
      }
      if (opts?.paramedicStripe) {
        ctx.fillStyle = '#bef264';
        ctx.fillRect(-7, -11, 14, 3.5);
        ctx.fillRect(-7, 7.5, 14, 3.5);
      }
      ctx.fillStyle = skinHex;
      ctx.beginPath();
      ctx.arc(1, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = opts?.hairHex ?? '#18181b';
      ctx.beginPath();
      ctx.arc(-1, 0, 7.1, Math.PI * 0.55, Math.PI * 1.45);
      ctx.fill();
      ctx.restore();
    };

    // Doctor #1 (white lab coat + stethoscope) checking Bay 01
    drawHospitalPerson(HOSPITAL_STAFF[0].x, HOSPITAL_STAFF[0].y, -Math.PI * 0.5, '#f8fafc', '#d6a47c', {
      stethoscope: true,
      hairHex: '#475569',
    });
    // Doctor #2 (teal surgical scrubs) checking Bay 02
    drawHospitalPerson(HOSPITAL_STAFF[1].x, HOSPITAL_STAFF[1].y, -0.4, '#0d9488', '#6b3e1f', {
      stethoscope: true,
    });
    ctx.font = '900 8px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#005eb8';
    ctx.fillText('NHS DOCTOR', HOSPITAL_STAFF[0].x, HOSPITAL_STAFF[0].y - 18);
    ctx.fillText('NHS DOCTOR', HOSPITAL_STAFF[1].x, HOSPITAL_STAFF[1].y - 18);

    // Two NHS Paramedics in dark green ambulance gear beside the central stretcher
    drawHospitalPerson(364, 132, 0, '#14532d', '#e0ac69', { paramedicStripe: true });
    drawHospitalPerson(496, 132, Math.PI, '#14532d', '#8d5524', { paramedicStripe: true });

    // NHS Triage Nurse behind Reception Desk + Ward Nurse walking corridor between bays
    drawHospitalPerson(HOSPITAL_STAFF[2].x, HOSPITAL_STAFF[2].y, Math.PI * 0.5, '#0284c7', '#6b3e1f');
    ctx.fillStyle = '#0284c7';
    ctx.fillText('NHS NURSE', HOSPITAL_STAFF[2].x, HOSPITAL_STAFF[2].y - 18);
    const nurseX = 280 + (Math.sin(simTime * 0.5) * 0.5 + 0.5) * 280;
    const nurseDir = Math.cos(simTime * 0.5) >= 0 ? 0 : Math.PI;
    drawHospitalPerson(nurseX, 272, nurseDir, '#0284c7', '#c68642');

    // Waiting Patients seated in blue A&E chairs
    drawHospitalPerson(94, 348, Math.PI * 0.5, '#475569', '#8d5524');
    drawHospitalPerson(174, 348, Math.PI * 0.5, '#7c2d12', '#e0ac69', { hairHex: '#713f12' });
    drawHospitalPerson(134, 412, -Math.PI * 0.5, '#334155', '#6f4222');

    // Grounded live NHS A&E ambient dialogue cycling cleanly across staff & patients
    const talkSlot = Math.floor(simTime / 4.0) % 4;
    if (talkSlot === 0) {
      this.drawSpeechBubble(ctx, 155, 304, 'Four-hour wait in A&E again...', false);
    } else if (talkSlot === 1) {
      this.drawSpeechBubble(ctx, 175, 168, 'Take it easy on that shoulder, young man', false);
    } else if (talkSlot === 2) {
      this.drawSpeechBubble(ctx, 650, 276, 'Next patient to triage!', false);
    } else {
      this.drawSpeechBubble(ctx, 430, 166, 'Stretcher coming through — Resus Bay 2!', false);
    }

    // Automatic Sliding Front Exit Doors markings
    ctx.font = '800 9px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#005eb8';
    ctx.fillText('▼ AUTOMATIC SLIDING EXIT DOORS ▼', 430, 470);
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    urgent: boolean
  ): void {
    ctx.save();
    ctx.font = '800 10px ui-monospace, Menlo, monospace';
    const w = Math.min(310, Math.max(130, ctx.measureText(text).width + 22));
    const bx = Math.max(36, Math.min(INTERIOR_ROOM_W - w - 36, x - w * 0.5));
    const by = Math.max(66, y - 14);

    ctx.fillStyle = urgent ? 'rgba(127, 29, 29, 0.96)' : 'rgba(9, 14, 24, 0.94)';
    ctx.beginPath();
    ctx.roundRect(bx, by, w, 26, 7);
    ctx.fill();
    ctx.strokeStyle = urgent ? '#f87171' : '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w * 0.5, by + 13.5, w - 16);
    ctx.restore();
  }
}
