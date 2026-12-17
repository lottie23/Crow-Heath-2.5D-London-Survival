import {
  FootEnemy,
  MacheteId,
  MapData,
  Pedestrian,
  PedestrianBehavior,
  PoliceArchetype,
  PoliceUnit,
  StreetEvent,
  TrafficVehicle,
} from './types';

/**
 * Pure, decoupled street life, rival loadout, crowd reaction, gunfire traffic-crash,
 * and 5-star Black SWAT logic for Crow Heath.
 */

export const PEDESTRIAN_JACKETS = [
  '#1e293b',
  '#334155',
  '#7c2d12',
  '#14532d',
  '#1e3a8a',
  '#581c87',
  '#713f12',
  '#3f3f46',
  '#991b1b',
  '#0f766e',
  '#475569',
  '#854d0e',
];

export const PEDESTRIAN_PANTS = ['#0f172a', '#1e293b', '#27272a', '#1c1917', '#334155'];
export const PEDESTRIAN_SKINS = ['#4a2c18', '#6b3e1f', '#8d5524', '#c68642', '#e0ac69', '#f1c27d'];

export interface RivalLoadout {
  weapon: 'fists' | MacheteId;
  isGunman: boolean;
  isShotgunner?: boolean;
  hp: number;
  poise: number;
  damage: number;
  chaseSpeed: number;
  attackWindup: number;
  attackCooldown: number;
  outfitColor: string;
  accentColor: string;
}

const RIVAL_OUTFITS: Array<[string, string]> = [
  ['#18181b', '#ef4444'],
  ['#1f2937', '#f97316'],
  ['#27272a', '#dc2626'],
  ['#111827', '#f59e0b'],
  ['#1e1b4b', '#f43f5e'],
  ['#0f172a', '#e11d48'],
];

/**
 * Deterministic tough South London rival crew loadout roll:
 * - ~62% carry concealed knives/machetes (rusty, serrated, or heavy tactical) with high HP & poise
 * - ~22% are armed pistol gunmen (live shootings on estates & High Road — NEVER drop free guns for Devon!)
 * - ~6% are heavy B-Block shotgun enforcers (5-pellet cone blasts + 1.4s pump reload)
 * - ~10% are tough street brawlers (fists/kicks with multi-hit combos)
 * Player firearm access remains strictly locked to Ironworks Container 09 (Mission 6+ & Rep 60+).
 */
export function chooseRivalLoadout(seed: number): RivalLoadout {
  const n = Math.abs(Math.floor(seed)) % 100;
  const [outfitColor, accentColor] = RIVAL_OUTFITS[Math.abs(Math.floor(seed)) % RIVAL_OUTFITS.length];

  if (n < 6) {
    // Heavy B-Block shotgun enforcer (~6%)
    return {
      weapon: 'shotgun',
      isGunman: true,
      isShotgunner: true,
      hp: 230,
      poise: 140,
      damage: 34,
      chaseSpeed: 158,
      attackWindup: 0.2,
      attackCooldown: 0.72,
      outfitColor,
      accentColor,
    };
  }

  if (n < 28) {
    // Armed rival pistol gunman (~22%) — makes street/estate shootings noticeably more common!
    return {
      weapon: 'ww2_pistol',
      isGunman: true,
      isShotgunner: false,
      hp: 185,
      poise: 110,
      damage: 26,
      chaseSpeed: 164,
      attackWindup: 0.18,
      attackCooldown: 0.68,
      outfitColor,
      accentColor,
    };
  }

  if (n < 90) {
    // Majority (~62%) carry concealed knives / machetes with strong HP, poise & fast multi-strikes
    const bladeTier: MacheteId = n < 52 ? 'rusty' : n < 76 ? 'serrated' : 'tactical';
    const hp = bladeTier === 'tactical' ? 225 : bladeTier === 'serrated' ? 195 : 175;
    const poise = bladeTier === 'tactical' ? 135 : bladeTier === 'serrated' ? 115 : 100;
    const damage = bladeTier === 'tactical' ? 36 : bladeTier === 'serrated' ? 31 : 26;
    return {
      weapon: bladeTier,
      isGunman: false,
      isShotgunner: false,
      hp,
      poise,
      damage,
      chaseSpeed: bladeTier === 'serrated' ? 168 : 158,
      attackWindup: bladeTier === 'serrated' ? 0.16 : 0.19,
      attackCooldown: bladeTier === 'serrated' ? 0.58 : 0.68,
      outfitColor,
      accentColor,
    };
  }

  // Tough unarmed street brawler (~10%)
  return {
    weapon: 'fists',
    isGunman: false,
    isShotgunner: false,
    hp: 155,
    poise: 100,
    damage: 21,
    chaseSpeed: 164,
    attackWindup: 0.15,
    attackCooldown: 0.56,
    outfitColor,
    accentColor,
  };
}

/**
 * Returns true if the given zone banner name belongs to one of Crow Heath's council estates
 * or high-rise tower courts, where knife-carrying rival crews patrol most heavily.
 */
export function isCouncilEstateZone(zoneName: string): boolean {
  const upper = zoneName.toUpperCase();
  return (
    upper.includes('ESTATE') ||
    upper.includes('MOORLAND') ||
    upper.includes('CEDAR CLOSE') ||
    upper.includes('MILLBROOK') ||
    upper.includes('TOWERS') ||
    upper.includes('KESTREL')
  );
}

/**
 * Builds a tough combat loadout for a specific blade/knife tier.
 */
export function buildBladeLoadout(
  bladeTier: 'rusty' | 'serrated' | 'tactical',
  seed: number,
  outfitOverride?: string,
  accentOverride?: string
): RivalLoadout {
  const [defaultOutfit, defaultAccent] = RIVAL_OUTFITS[Math.abs(Math.floor(seed)) % RIVAL_OUTFITS.length];
  const hp = bladeTier === 'tactical' ? 225 : bladeTier === 'serrated' ? 195 : 175;
  const poise = bladeTier === 'tactical' ? 135 : bladeTier === 'serrated' ? 115 : 100;
  const damage = bladeTier === 'tactical' ? 36 : bladeTier === 'serrated' ? 31 : 26;
  return {
    weapon: bladeTier,
    isGunman: false,
    isShotgunner: false,
    hp,
    poise,
    damage,
    chaseSpeed: bladeTier === 'serrated' ? 168 : bladeTier === 'tactical' ? 162 : 158,
    attackWindup: bladeTier === 'serrated' ? 0.16 : 0.19,
    attackCooldown: bladeTier === 'serrated' ? 0.58 : 0.68,
    outfitColor: outfitOverride ?? defaultOutfit,
    accentColor: accentOverride ?? defaultAccent,
  };
}

/**
 * Deterministic council-estate crew loadout:
 * Majority heavy knives/machetes with a ~20% armed shooter presence in estates.
 */
export function chooseEstateKnifeLoadout(seed: number): RivalLoadout {
  const n = Math.abs(Math.floor(seed)) % 100;
  if (n < 4) {
    return chooseRivalLoadout(0); // Shotgun enforcer
  }
  if (n < 20) {
    return chooseRivalLoadout(12); // Pistol shooter
  }
  const bladeTier: 'rusty' | 'serrated' | 'tactical' =
    n < 52 ? 'rusty' : n < 80 ? 'serrated' : 'tactical';
  return buildBladeLoadout(bladeTier, seed);
}

/**
 * Computes the police vehicle mix for 0..5 Wanted Stars.
 * Coordinates multi-unit Met TPAC boxing at 2★–4★ and 5★ Armored SWAT SUVs!
 */
export function getTargetPoliceMixForStars(stars: number): PoliceArchetype[] {
  if (stars <= 0) return [];
  if (stars === 1) return ['panda'];
  if (stars === 2) return ['interceptor', 'panda'];
  if (stars === 3) return ['interceptor', 'carrier', 'panda'];
  if (stars === 4) return ['tactical', 'interceptor', 'carrier'];
  // 5★ ARMED SWAT RESPONSE
  return ['swat_suv', 'swat_suv', 'swat_suv'];
}

export interface PedestrianDecision {
  behavior: PedestrianBehavior;
  focusX: number;
  focusY: number;
  priority: number;
}

/**
 * Decides how a wandering Crow Heath pedestrian reacts to nearby street events:
 * 1. Gunfire / shooting nearby (< 460px): ALWAYS run for their lives ('fleeing').
 * 2. Knife / melee fight nearby (< 260px): split between filming on phone ('recording', ~55%) and running ('fleeing', ~45%).
 * 3. Police sirens / pursuit nearby (< 330px): split between filming on phone ('recording', ~50%) and running ('fleeing', ~50%).
 * 4. Otherwise: calm pavement walking ('walking').
 */
export function decidePedestrianReaction(
  ped: Pick<Pedestrian, 'x' | 'y' | 'phonePersonality'>,
  events: StreetEvent[]
): PedestrianDecision {
  let best: PedestrianDecision = {
    behavior: 'walking',
    focusX: ped.x,
    focusY: ped.y,
    priority: 0,
  };

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const dist = Math.hypot(ped.x - ev.x, ped.y - ev.y);
    if (dist > ev.radius) continue;

    if (ev.kind === 'gunfire') {
      // Shooting = everyone runs for their lives! Highest priority (3).
      if (best.priority < 3) {
        best = { behavior: 'fleeing', focusX: ev.x, focusY: ev.y, priority: 3 };
      }
    } else if (ev.kind === 'knife_fight') {
      if (best.priority < 2) {
        // Knife fight = ~55% record on phone from safe distance, ~45% run away
        const behavior: PedestrianBehavior = ped.phonePersonality < 0.55 ? 'recording' : 'fleeing';
        best = { behavior, focusX: ev.x, focusY: ev.y, priority: 2 };
      }
    } else if (ev.kind === 'police_sirens') {
      if (best.priority < 1) {
        // Police coming = ~50% record on phone, ~50% run away
        const behavior: PedestrianBehavior = ped.phonePersonality < 0.5 ? 'recording' : 'fleeing';
        best = { behavior, focusX: ev.x, focusY: ev.y, priority: 1 };
      }
    }
  }

  return best;
}

/**
 * Startles civilian traffic vehicles within earshot of gunfire, causing panicked erratic
 * swerving / sudden braking that triggers multi-car pileups and street crashes!
 * Returns the number of vehicles startled into panic.
 */
export function applyGunfireTrafficPanic(
  traffic: TrafficVehicle[],
  shotX: number,
  shotY: number,
  radius = 400
): number {
  let startled = 0;
  for (let i = 0; i < traffic.length; i++) {
    const tv = traffic[i];
    if (tv.abandoned || tv.hp <= 0 || (tv.crashedTimer ?? 0) > 0) continue;
    const dist = Math.hypot(tv.x - shotX, tv.y - shotY);
    if (dist > radius) continue;

    tv.panicTimer = Math.max(tv.panicTimer ?? 0, 2.8 + ((tv.id * 17) % 14) * 0.1);
    const dir = tv.id % 2 === 0 ? 1 : -1;
    tv.panicSteer = dir * (0.45 + ((tv.id * 13) % 45) * 0.01);
    tv.speed = tv.id % 3 === 0 ? Math.max(40, tv.speed * 0.35) : Math.min(tv.maxSpeed * 1.48, Math.max(tv.speed + 115, 255));
    startled++;
  }
  return startled;
}

/**
 * Triggers a dramatic gunfire/panic spinout crash on a civilian traffic vehicle.
 */
export function triggerTrafficCrash(
  v: TrafficVehicle,
  impactDirX: number,
  impactDirY: number,
  damage: number,
  spinSign = 1
): void {
  v.hp = Math.max(0, v.hp - damage);
  v.hitFlashTimer = 0.14;
  v.vx += impactDirX * 145;
  v.vy += impactDirY * 145;
  v.spinVel = (spinSign >= 0 ? 1 : -1) * (3.2 + (v.id % 3) * 0.9);
  v.panicTimer = 0;
  v.crashedTimer = Math.max(v.crashedTimer ?? 0, 12.0);
  if (v.hp <= 0) {
    v.abandoned = true;
  }
}

/**
 * Checks whether a world coordinate sits cleanly on a walkable sidewalk/pavement
 * (not inside a solid building).
 */
export function isPointClearOfBuildings(x: number, y: number, radius: number, map: MapData): boolean {
  if (x < 160 || x > map.worldSize - 160 || y < 160 || y > map.worldSize - 160) return false;
  const bs = map.blockSize || 1000;
  const col = Math.max(0, Math.min(map.gridCols - 1, Math.floor(x / bs)));
  const row = Math.max(0, Math.min(map.gridRows - 1, Math.floor(y / bs)));
  const bldgs = map.cityGrid[row]?.[col]?.buildings;
  if (!bldgs) return false;
  for (let i = 0; i < bldgs.length; i++) {
    const b = bldgs[i];
    if (b.solid === false) continue;
    if (x + radius > b.x && x - radius < b.x + b.w && y + radius > b.y && y - radius < b.y + b.h) {
      return false;
    }
  }
  return true;
}

// ============================================================================
// UK TRAFFIC LIGHT SIGNALS & STRICT CIVILIAN PAVEMENT / CROSSWALK SYSTEM
// ============================================================================

export const TRAFFIC_LIGHT_CYCLE_SEC = 14;

export interface TrafficLightState {
  /** Signal for vehicles travelling North-South */
  nsVehicle: 'green' | 'amber' | 'red';
  /** Signal for vehicles travelling East-West */
  ewVehicle: 'green' | 'amber' | 'red';
  /** Green Man for pedestrians crossing horizontally (across a vertical N-S road) */
  pedCrossHorizontalGreen: boolean;
  /** Green Man for pedestrians crossing vertically (across a horizontal E-W road) */
  pedCrossVerticalGreen: boolean;
}

/**
 * Deterministic 14-second UK Pelican / Traffic Light phase cycle:
 * - 0..5.8s: E-W vehicles GREEN, N-S vehicles RED -> pedestrians safely cross vertical N-S roads (horizontal crosswalks)
 * - 5.8..7.0s: Amber clearance -> all pedestrian signals RED
 * - 7.0..12.8s: N-S vehicles GREEN, E-W vehicles RED -> pedestrians safely cross horizontal E-W roads (vertical crosswalks)
 * - 12.8..14.0s: Amber clearance -> all pedestrian signals RED
 */
export function getTrafficLightState(time: number): TrafficLightState {
  const t = ((time % TRAFFIC_LIGHT_CYCLE_SEC) + TRAFFIC_LIGHT_CYCLE_SEC) % TRAFFIC_LIGHT_CYCLE_SEC;
  if (t < 5.8) {
    return {
      nsVehicle: 'red',
      ewVehicle: 'green',
      pedCrossHorizontalGreen: true,
      pedCrossVerticalGreen: false,
    };
  }
  if (t < 7.0) {
    return {
      nsVehicle: 'red',
      ewVehicle: 'amber',
      pedCrossHorizontalGreen: false,
      pedCrossVerticalGreen: false,
    };
  }
  if (t < 12.8) {
    return {
      nsVehicle: 'green',
      ewVehicle: 'red',
      pedCrossHorizontalGreen: false,
      pedCrossVerticalGreen: true,
    };
  }
  return {
    nsVehicle: 'amber',
    ewVehicle: 'red',
    pedCrossHorizontalGreen: false,
    pedCrossVerticalGreen: false,
  };
}

export function isPedestrianCrosswalkGreen(axis: 'h' | 'v', time: number): boolean {
  const s = getTrafficLightState(time);
  return axis === 'h' ? s.pedCrossHorizontalGreen : s.pedCrossVerticalGreen;
}

export function getRoadWidthAtGridIndex(idx: number): number {
  return idx % 4 === 0 ? 196 : 136;
}

/**
 * Returns true if world position `(x, y)` lies on an active road carriageway (asphalt lane)
 * where non-enemy civilian pedestrians are NOT allowed to walk unless using a traffic-light crosswalk.
 */
export function isPointOnStreetRoadway(x: number, y: number, map: MapData, pad = 4): boolean {
  // Landscaped central roundabout islands are raised pedestrian/greenery refuges, never vehicle asphalt
  if (map.roundabouts) {
    for (let i = 0; i < map.roundabouts.length; i++) {
      const rb = map.roundabouts[i];
      const safeIslandR = rb.innerRadius - Math.min(pad, 10);
      if (safeIslandR > 8 && Math.hypot(x - rb.cx, y - rb.cy) < safeIslandR) {
        return false;
      }
    }
  }
  const bs = map.blockSize || 1000;
  const col = Math.max(0, Math.min(map.gridCols - 1, Math.floor(x / bs)));
  const row = Math.max(0, Math.min(map.gridRows - 1, Math.floor(y / bs)));
  const localX = x - col * bs;
  const localY = y - row * bs;
  const westRoadW = getRoadWidthAtGridIndex(col);
  const northRoadH = getRoadWidthAtGridIndex(row);

  if (localX < westRoadW + pad) return true;
  if (localY < northRoadH + pad) return true;
  if (col === map.gridCols - 1 && x > map.worldSize - 196 - pad) return true;
  if (row === map.gridRows - 1 && y > map.worldSize - 196 - pad) return true;
  return false;
}

export interface CrosswalkOption {
  axis: 'h' | 'v';
  waitX: number;
  waitY: number;
  targetX: number;
  targetY: number;
}

/**
 * Checks whether a pedestrian standing near a street corner can cross a street at an official
 * traffic-light zebra crossing. Returns the aligned wait kerb point and opposite pavement target,
 * or null if there is no crosswalk here (e.g., mid-block or roundabout).
 */
export function findCrosswalkNearCorner(
  x: number,
  y: number,
  map: MapData,
  maxDist = 92
): CrosswalkOption | null {
  const bs = map.blockSize || 1000;
  const baseCol = Math.max(0, Math.min(map.gridCols - 1, Math.floor(x / bs)));
  const baseRow = Math.max(0, Math.min(map.gridRows - 1, Math.floor(y / bs)));

  let best: CrosswalkOption | null = null;
  let bestDist = maxDist;

  for (let dr = -1; dr <= 1; dr++) {
    const r = baseRow + dr;
    if (r < 0 || r >= map.gridRows) continue;
    for (let dc = -1; dc <= 1; dc++) {
      const c = baseCol + dc;
      if (c < 0 || c >= map.gridCols) continue;
      const zebras = map.cityGrid[r][c].zebras;
      for (let i = 0; i < zebras.length; i++) {
        const z = zebras[i];
        if (z.orientation === 'vertical') {
          // Crosses a horizontal road (walking north or south across stripes)
          const cx = z.x + z.w * 0.5;
          const northKerbY = z.y - 20;
          const southKerbY = z.y + z.h + 20;
          const dN = Math.hypot(x - cx, y - northKerbY);
          if (dN < bestDist && isPointClearOfBuildings(cx, southKerbY, 10, map)) {
            bestDist = dN;
            best = { axis: 'v', waitX: cx, waitY: northKerbY, targetX: cx, targetY: southKerbY };
          }
          const dS = Math.hypot(x - cx, y - southKerbY);
          if (dS < bestDist && isPointClearOfBuildings(cx, northKerbY, 10, map)) {
            bestDist = dS;
            best = { axis: 'v', waitX: cx, waitY: southKerbY, targetX: cx, targetY: northKerbY };
          }
        } else {
          // Crosses a vertical road (walking east or west across stripes)
          const cy = z.y + z.h * 0.5;
          const westKerbX = z.x - 20;
          const eastKerbX = z.x + z.w + 20;
          const dW = Math.hypot(x - westKerbX, y - cy);
          if (dW < bestDist && isPointClearOfBuildings(eastKerbX, cy, 10, map)) {
            bestDist = dW;
            best = { axis: 'h', waitX: westKerbX, waitY: cy, targetX: eastKerbX, targetY: cy };
          }
          const dE = Math.hypot(x - eastKerbX, y - cy);
          if (dE < bestDist && isPointClearOfBuildings(westKerbX, cy, 10, map)) {
            bestDist = dE;
            best = { axis: 'h', waitX: eastKerbX, waitY: cy, targetX: westKerbX, targetY: cy };
          }
        }
      }
    }
  }

  return best;
}

/**
 * Pushes a civilian pedestrian safely back onto the nearest pavement kerb if a step would
 * carry them onto active road asphalt outside a traffic-light crossing.
 */
export function clampCivilianOutOfRoadway(
  x: number,
  y: number,
  prevX: number,
  prevY: number,
  map: MapData
): { x: number; y: number; hitCurb: boolean } {
  if (!isPointOnStreetRoadway(x, y, map, 4)) {
    return { x, y, hitCurb: false };
  }
  // Try sliding along X only or Y only so pedestrians glide smoothly along pavements
  if (!isPointOnStreetRoadway(x, prevY, map, 4)) {
    return { x, y: prevY, hitCurb: true };
  }
  if (!isPointOnStreetRoadway(prevX, y, map, 4)) {
    return { x: prevX, y, hitCurb: true };
  }
  if (!isPointOnStreetRoadway(prevX, prevY, map, 4)) {
    return { x: prevX, y: prevY, hitCurb: true };
  }

  // Fallback: snap cleanly to the nearest block's sidewalk strip
  const bs = map.blockSize || 1000;
  const col = Math.max(0, Math.min(map.gridCols - 1, Math.floor(x / bs)));
  const row = Math.max(0, Math.min(map.gridRows - 1, Math.floor(y / bs)));
  const westRoadW = getRoadWidthAtGridIndex(col);
  const northRoadH = getRoadWidthAtGridIndex(row);
  const localX = x - col * bs;
  const localY = y - row * bs;

  let nx = x;
  let ny = y;
  if (localX < westRoadW + 8) {
    nx = localX < westRoadW * 0.5 && col > 0 ? col * bs - 14 : col * bs + westRoadW + 14;
  }
  if (localY < northRoadH + 8) {
    ny = localY < northRoadH * 0.5 && row > 0 ? row * bs - 14 : row * bs + northRoadH + 14;
  }
  return { x: nx, y: ny, hitCurb: true };
}

/**
 * Finds a natural pavement coordinate strictly on a sidewalk (never on road asphalt!)
 * near `(centerX, centerY)` for spawning wandering Crow Heath pedestrians and roaming rivals.
 */
export function findPavementSpawnPoint(
  centerX: number,
  centerY: number,
  map: MapData,
  seed: number,
  minDist = 180,
  maxDist = 820
): { x: number; y: number; walkAngle: number } | null {
  const bs = map.blockSize || 1000;
  const baseCol = Math.max(1, Math.min(map.gridCols - 2, Math.floor(centerX / bs)));
  const baseRow = Math.max(1, Math.min(map.gridRows - 2, Math.floor(centerY / bs)));

  for (let attempt = 0; attempt < 26; attempt++) {
    const h = Math.abs(seed * 37 + attempt * 97);
    const dRow = (h % 3) - 1;
    const dCol = (Math.floor(h / 3) % 3) - 1;
    const row = Math.max(1, Math.min(map.gridRows - 2, baseRow + dRow));
    const col = Math.max(1, Math.min(map.gridCols - 2, baseCol + dCol));

    const westRoadW = getRoadWidthAtGridIndex(col);
    const northRoadH = getRoadWidthAtGridIndex(row);
    const edge = (h >> 2) % 4;
    const alongX = westRoadW + 58 + ((h * 53) % Math.max(80, bs - westRoadW - 116));
    const alongY = northRoadH + 58 + ((h * 61) % Math.max(80, bs - northRoadH - 116));

    let x: number;
    let y: number;
    let walkAngle: number;

    if (edge === 0) {
      // North pavement of block (just south of north road kerb)
      x = col * bs + alongX;
      y = row * bs + northRoadH + 15;
      walkAngle = (h >> 4) % 2 === 0 ? 0 : Math.PI;
    } else if (edge === 1) {
      // South pavement of block (just north of south road kerb)
      x = col * bs + alongX;
      y = (row + 1) * bs - 15;
      walkAngle = (h >> 4) % 2 === 0 ? 0 : Math.PI;
    } else if (edge === 2) {
      // West pavement of block (just east of west road kerb)
      x = col * bs + westRoadW + 15;
      y = row * bs + alongY;
      walkAngle = (h >> 4) % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      // East pavement of block (just west of east road kerb)
      x = (col + 1) * bs - 15;
      y = row * bs + alongY;
      walkAngle = (h >> 4) % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    const dist = Math.hypot(x - centerX, y - centerY);
    if (dist < minDist || dist > maxDist) continue;
    if (isPointOnStreetRoadway(x, y, map, 4)) continue;
    if (!isPointClearOfBuildings(x, y, 12, map)) continue;
    return { x, y, walkAngle };
  }

  return null;
}

// ============================================================================
// SOUTH LONDON PEDESTRIAN CONVERSATIONS & RANDOM STREET ENCOUNTERS
// ============================================================================

export const SOUTH_LONDON_CONVERSATIONS: ReadonlyArray<[string, string]> = [
  ['You been to Sainsburies yet?', 'Yeah massive carpark, meal deal £3.50!'],
  ['Feds doing TPAC down High St!', 'Madness, glad I caught the 196 bus'],
  ['Fresh mangoes outside the butcher!', '£2 a bowl, proper sweet fam'],
  ['Bossman wings hit different tonight', 'Grab me a 6-piece and chips bro'],
  ['Need a fade at Fadez before Friday', 'Queue is already out the door mate'],
  ['Wait for the green man bruv', 'Trust me, cars fly round this corner'],
  ['My cousin copped a Golf GTI', 'Man got WHIPZ money now yeah?'],
  ['Rain never stops in Crow Heath', 'South London weather innit'],
  ['Sainsburies trollies everywhere haha', 'Someone pushed one to the estate!'],
  ['Heard sirens over by the viaduct', 'Keep walking bro, mind our business'],
  ['Just got flashed by that speed cam!', 'Peak, £10 fine in the post mate'],
  ['You hungry? Chicken & chips £8', 'Say less, tell bossman extra chilli'],
  ['Bossman burger meal is £10 now', 'Still cheaper than central London fam'],
  ['5-a-side down the Ashfield cage?', 'Yeah bring your astro boots bruv'],
  ['Lifts broken in Blackthorn again', '14 flights of stairs is a workout!'],
  ['Ashfield courtyards look tidy today', 'Love those red brick mansion flats'],
  ['Moorland blocks got fresh white paint', 'Looks bright when the sun comes out'],
  ['New takeaway wings round the estate', 'Proper spicy bossman sauce mate'],
  ['Bus 176 stuck by the roundabout', 'Always traffic outside Sainsburies'],
  ['Did you see that black cab drift?', 'London cabbies know every cut-through'],
  ['Got two boxes of wings for £12', 'Save me two flats before they go cold!'],
  ['Council cut the grass on Cedar Close', 'Smells proper fresh out here today'],
  ['My nan lives over by Heron House', 'Quiet round there unless feds roll up'],
  ['Plantain and sweet oranges outside!', 'Grab a bag before the market shuts'],
  ['New creps looking clean my guy', 'Had to dodge every puddle on High St'],
  ['Heard tunes blasting from the flat', 'Old school grime mix, proper classic'],
  ['You hitting the gym or chicken shop?', 'Chicken and chips first, gym tomorrow'],
  ['Rent went up again in SE25', 'Swear everyone is grafting nonstop'],
  ['Watch out for that speed bump bro', 'Scraped my bumper on it yesterday!'],
  ['Fog rolling in off the sidings', 'Proper moody evening in Crow Heath'],
  ['Barbershop packed on a Saturday', 'Wait 40 mins just for a shape-up'],
  ['Safe bruv, catch you round the block', 'Easy mate, stay safe out here!'],
];

export const RANDOM_ENCOUNTER_LINES: Record<string, readonly string[]> = {
  fruit_vendor: [
    '£2 A BOWL! FRESH MANGOES & PLUMS!',
    'SWEET ORANGES & PLANTAIN! £2!',
    'FRESH FRUIT OUTSIDE THE BUTCHERS!',
    'THREE PUNNETS FOR A FIVER TODAY!',
  ],
  argument: [
    'OI WATCH WHERE YOU WALKING!',
    'YOU BUMPED INTO ME MATE!',
    'MIND MY TRAINERS FAM!',
  ],
  busker: [
    '♪ SOUTH LONDON GRIME BEAT ♪',
    '♪ LIVE ON CROW HEATH HIGH ST ♪',
    '♪ SE25 FREESTYLE SESSION ♪',
  ],
  cab_hail: [
    'TAXI!! OI BLACK CAB!!',
    'CABBIE!! TO SAINSBURIES MATE!',
    'YOU FREE TO ASHFIELD ESTATE?',
  ],
  tip_off: [
    'Oi bruv—feds watching the roundabout!',
    'Dropped a note on the pavement mate!',
    'Bossman got hot wings fresh out the fryer!',
  ],
};

export function pickConversationPair(seed: number): [string, string] {
  const idx = Math.abs(Math.floor(seed)) % SOUTH_LONDON_CONVERSATIONS.length;
  return SOUTH_LONDON_CONVERSATIONS[idx];
}

// ============================================================================
// UK METROPOLITAN POLICE TPAC TACTICS & PIT RAMMING
// ============================================================================

export interface TpacDirective {
  role: 'pit_ram' | 'lead_block' | 'flank_left' | 'flank_right' | 'tail_press';
  targetX: number;
  targetY: number;
  speedMultiplier: number;
  shouldRam: boolean;
}

/**
 * Assigns coordinated UK Met Police TPAC (Tactical Pursuit and Containment) roles
 * across all active pursuing police units:
 * - Unit 0: PIT / Tactical Rammer (aims for rear quarter panel and spins target out)
 * - Unit 1: Lead Blocker (overtakes ahead of target to box & slow from the front)
 * - Unit 2: Right Flank Box (pins right door)
 * - Unit 3+: Left Flank Box (completes full 4-car rolling containment box)
 */
export function getTpacRoleForIndex(
  indexInPack: number,
  archetype: PoliceArchetype
): TpacDirective['role'] {
  if (archetype === 'carrier') return 'pit_ram';
  if (indexInPack === 0) return 'pit_ram';
  if (indexInPack === 1) return 'lead_block';
  if (indexInPack === 2) return 'flank_right';
  return 'flank_left';
}

/**
 * Computes exact TPAC steering target, speed boost, and ram trigger for a pursuing police unit.
 */
export function computeTpacDirective(
  cop: Pick<PoliceUnit, 'id' | 'x' | 'y' | 'angle' | 'archetype' | 'ramCooldown' | 'ramWindup'>,
  target: { x: number; y: number; vx: number; vy: number; angle: number; speed: number },
  indexInPack: number,
  isTargetDriving: boolean
): TpacDirective {
  const role = getTpacRoleForIndex(indexInPack, cop.archetype);
  const dist = Math.hypot(target.x - cop.x, target.y - cop.y);

  // Far away: aggressive high-speed intercept so police follow Devon everywhere around the city
  if (dist > 340 || !isTargetDriving) {
    const leadSec = Math.min(0.85, dist / 520);
    return {
      role,
      targetX: target.x + target.vx * leadSec,
      targetY: target.y + target.vy * leadSec,
      speedMultiplier: dist > 480 ? 1.24 : 1.12,
      shouldRam: false,
    };
  }

  const fwdX = Math.cos(target.angle);
  const fwdY = Math.sin(target.angle);
  const rightX = -fwdY;
  const rightY = fwdX;

  if (role === 'lead_block') {
    // Overtake around the flank if behind, then cut across the front nose to box & slow Devon!
    const aheadDot = (cop.x - target.x) * fwdX + (cop.y - target.y) * fwdY;
    if (aheadDot < 45) {
      const passSide = cop.id % 2 === 0 ? 1 : -1;
      return {
        role,
        targetX: target.x + fwdX * 145 + rightX * passSide * 64,
        targetY: target.y + fwdY * 145 + rightY * passSide * 64,
        speedMultiplier: 1.22,
        shouldRam: false,
      };
    }
    return {
      role,
      targetX: target.x + fwdX * 72 + target.vx * 0.18,
      targetY: target.y + fwdY * 72 + target.vy * 0.18,
      speedMultiplier: 0.96,
      shouldRam: dist < 130 && cop.ramCooldown <= 0,
    };
  }

  if (role === 'flank_left' || role === 'flank_right') {
    const side = role === 'flank_right' ? 1 : -1;
    // Pinch inward onto Devon's doors to form the TPAC rolling box
    const lateralOffset = dist < 130 ? 34 : 52;
    return {
      role,
      targetX: target.x + fwdX * 12 + rightX * side * lateralOffset + target.vx * 0.14,
      targetY: target.y + fwdY * 12 + rightY * side * lateralOffset + target.vy * 0.14,
      speedMultiplier: 1.15,
      shouldRam: dist < 125 && cop.ramCooldown <= 0,
    };
  }

  // 'pit_ram' (default primary ramming/PIT unit): aim at Devon's rear quarter panel & strike!
  const pitSide = cop.id % 2 === 0 ? 1 : -1;
  const inPitRange = dist < 210 && dist > 48;
  const targetX = inPitRange
    ? target.x - fwdX * 26 + rightX * pitSide * 22 + target.vx * 0.15
    : target.x + target.vx * 0.35;
  const targetY = inPitRange
    ? target.y - fwdY * 26 + rightY * pitSide * 22 + target.vy * 0.15
    : target.y + target.vy * 0.35;

  return {
    role: 'pit_ram',
    targetX,
    targetY,
    speedMultiplier: 1.18,
    shouldRam: inPitRange && cop.ramCooldown <= 0,
  };
}

/**
 * Computes angular spin impulse imparted to a fleeing car during a Met Police TPAC PIT ram.
 */
export function computePitManeuverSpin(
  copX: number,
  copY: number,
  playerX: number,
  playerY: number,
  playerAngle: number,
  closingSpeed: number
): number {
  const fwdX = Math.cos(playerAngle);
  const fwdY = Math.sin(playerAngle);
  const relX = copX - playerX;
  const relY = copY - playerY;
  // Cross product gives which side the police bumper hit
  const sideSign = fwdX * relY - fwdY * relX >= 0 ? -1 : 1;
  const intensity = Math.max(0.4, Math.min(1.6, closingSpeed / 240));
  return sideSign * 3.1 * intensity;
}

export interface SwatBurstStepResult {
  fireRound: boolean;
  laserLocked: boolean;
}

export const SWAT_LASER_LOCK_TIME = 0.55;
export const SWAT_BURST_ROUNDS = 4;
export const SWAT_BURST_INTERVAL = 0.095;
export const SWAT_BURST_COOLDOWN = 1.65;

/**
 * Pure state machine for 5-Star Black SWAT officers carrying laser-sighted machine guns:
 * 1. When target is within 410px and off cooldown, aim glowing tactical red laser for 0.55s.
 * 2. Once laser locks, unleash a rapid 4-round automatic burst (0.095s cadence).
 * 3. Brief tactical reload cooldown (1.65s) while advancing.
 */
export function stepSwatLaserBurst(
  swat: Pick<
    FootEnemy,
    'laserAimTimer' | 'burstRemaining' | 'burstInterval' | 'fireCooldown'
  >,
  distToTarget: number,
  dt: number
): SwatBurstStepResult {
  let fireRound = false;
  swat.fireCooldown = Math.max(0, (swat.fireCooldown ?? 0) - dt);

  // Actively firing automatic machine-gun burst
  if ((swat.burstRemaining ?? 0) > 0) {
    swat.burstInterval = (swat.burstInterval ?? 0) - dt;
    if (swat.burstInterval <= 0) {
      fireRound = true;
      swat.burstRemaining = (swat.burstRemaining ?? 1) - 1;
      swat.burstInterval = SWAT_BURST_INTERVAL;
      if (swat.burstRemaining <= 0) {
        swat.laserAimTimer = 0;
        swat.fireCooldown = SWAT_BURST_COOLDOWN;
      }
    }
    return { fireRound, laserLocked: true };
  }

  // Tracking target with glowing red laser sight before firing burst
  if ((swat.laserAimTimer ?? 0) > 0) {
    if (distToTarget > 460) {
      swat.laserAimTimer = 0;
      return { fireRound: false, laserLocked: false };
    }
    swat.laserAimTimer = (swat.laserAimTimer ?? 0) + dt;
    if (swat.laserAimTimer >= SWAT_LASER_LOCK_TIME) {
      swat.burstRemaining = SWAT_BURST_ROUNDS;
      swat.burstInterval = 0;
      return { fireRound: false, laserLocked: true };
    }
    return { fireRound: false, laserLocked: true };
  }

  // Acquire laser lock when in range and ready
  if (distToTarget <= 410 && (swat.fireCooldown ?? 0) <= 0) {
    swat.laserAimTimer = 0.01;
    return { fireRound: false, laserLocked: true };
  }

  return { fireRound: false, laserLocked: false };
}
