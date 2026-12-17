import { GpsPoiCategory, GpsRoutePoint, GpsWaypoint, MapData } from './types';

export interface WorldMapPoi {
  id: string;
  label: string;
  subtitle: string;
  category: GpsPoiCategory;
  x: number;
  y: number;
  color: string;
  badge: string;
  shuttered?: boolean;
}

export interface GpsRouteResult {
  points: GpsRoutePoint[];
  distancePx: number;
  distanceMeters: number;
}

export const GPS_ARRIVAL_RADIUS = 165;
export const PX_TO_METERS = 0.35;

export const GPS_CATEGORY_META: Record<
  GpsPoiCategory,
  { label: string; color: string; badge: string }
> = {
  mission: { label: 'Story Mission', color: '#facc15', badge: '★' },
  food: { label: 'Food Shops', color: '#f97316', badge: 'F' },
  safe_house: { label: 'Safe House', color: '#38bdf8', badge: 'H' },
  grow_house: { label: 'Crop House', color: '#22c55e', badge: 'G' },
  spray: { label: 'Spray Lock-Ups', color: '#10b981', badge: 'S' },
  shop: { label: 'Robbable Shops', color: '#facc15', badge: '£' },
  blade_shop: { label: 'Blades & Tools', color: '#ef4444', badge: 'B' },
  armourer: { label: 'Container 09 Arms', color: '#dc2626', badge: '09' },
  whipz: { label: 'WHIPZ Cars', color: '#a855f7', badge: 'W' },
  supermarket: { label: 'Sainsburies', color: '#fb923c', badge: 'M' },
  police: { label: 'Police Station', color: '#3b82f6', badge: 'P' },
  hospital: { label: 'Hospital A&E', color: '#0ea5e9', badge: '+' },
  barber: { label: 'Barbershops (-2★)', color: '#ec4899', badge: '✂' },
  custom: { label: 'Custom Pin', color: '#22d3ee', badge: '★' },
};

function clampRoadIndex(idx: number, maxIdx: number): number {
  return Math.max(1, Math.min(maxIdx - 1, idx));
}

function dedupeRoutePoints(raw: GpsRoutePoint[]): GpsRoutePoint[] {
  const out: GpsRoutePoint[] = [];
  for (const pt of raw) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 4) {
      out.push(pt);
    }
  }
  // Remove collinear intermediate points for clean drawing
  if (out.length <= 2) return out;
  const simplified: GpsRoutePoint[] = [out[0]];
  for (let i = 1; i < out.length - 1; i++) {
    const a = simplified[simplified.length - 1];
    const b = out[i];
    const c = out[i + 1];
    const sameX = Math.abs(a.x - b.x) < 2 && Math.abs(b.x - c.x) < 2;
    const sameY = Math.abs(a.y - b.y) < 2 && Math.abs(b.y - c.y) < 2;
    if (!sameX && !sameY) {
      simplified.push(b);
    }
  }
  simplified.push(out[out.length - 1]);
  return simplified;
}

function measurePolylinePx(points: GpsRoutePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

/**
 * Computes a realistic road-snapped sat-nav route along Crow Heath's 24x24 road grid
 * (roads run along x = col * blockSize and y = row * blockSize).
 */
export function computeRoadGpsRoute(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  blockSize = 1000,
  gridCols = 24,
  gridRows = 24
): GpsRouteResult {
  const directDist = Math.hypot(toX - fromX, toY - fromY);
  if (directDist <= 220) {
    const pts = [
      { x: fromX, y: fromY },
      { x: toX, y: toY },
    ];
    return {
      points: pts,
      distancePx: directDist,
      distanceMeters: Math.max(5, Math.round(directDist * PX_TO_METERS)),
    };
  }

  // Nearest vertical & horizontal road lines for start and destination
  const startColX = clampRoadIndex(Math.round(fromX / blockSize), gridCols) * blockSize;
  const startRowY = clampRoadIndex(Math.round(fromY / blockSize), gridRows) * blockSize;
  const endColX = clampRoadIndex(Math.round(toX / blockSize), gridCols) * blockSize;
  const endRowY = clampRoadIndex(Math.round(toY / blockSize), gridRows) * blockSize;

  // Candidate A: enter nearest road, travel horizontal first then vertical
  const snapStartH: GpsRoutePoint = { x: fromX, y: startRowY };
  const snapStartV: GpsRoutePoint = { x: startColX, y: fromY };
  const snapEndH: GpsRoutePoint = { x: toX, y: endRowY };
  const snapEndV: GpsRoutePoint = { x: endColX, y: toY };

  const startPreferH = Math.abs(fromY - startRowY) <= Math.abs(fromX - startColX);
  const endPreferH = Math.abs(toY - endRowY) <= Math.abs(toX - endColX);

  const candidates: GpsRoutePoint[][] = [];

  // Route 1: H -> V -> H (use startRowY, turn onto endColX, finish on endRowY)
  candidates.push(
    dedupeRoutePoints([
      { x: fromX, y: fromY },
      startPreferH ? snapStartH : snapStartV,
      { x: startPreferH ? endColX : startColX, y: startPreferH ? startRowY : endRowY },
      endPreferH ? { x: endColX, y: endRowY } : { x: endColX, y: endRowY },
      endPreferH ? snapEndH : snapEndV,
      { x: toX, y: toY },
    ])
  );

  // Route 2: V -> H -> V (turn via startColX, traverse endRowY)
  candidates.push(
    dedupeRoutePoints([
      { x: fromX, y: fromY },
      snapStartV,
      { x: startColX, y: endRowY },
      snapEndH,
      { x: toX, y: toY },
    ])
  );

  // Route 3: H -> V (traverse startRowY to endColX, drop down to destination)
  candidates.push(
    dedupeRoutePoints([
      { x: fromX, y: fromY },
      snapStartH,
      { x: endColX, y: startRowY },
      snapEndV,
      { x: toX, y: toY },
    ])
  );

  // Route 4: Same street corridor if start and end share a road
  if (startRowY === endRowY) {
    candidates.push(
      dedupeRoutePoints([
        { x: fromX, y: fromY },
        { x: fromX, y: startRowY },
        { x: toX, y: startRowY },
        { x: toX, y: toY },
      ])
    );
  }
  if (startColX === endColX) {
    candidates.push(
      dedupeRoutePoints([
        { x: fromX, y: fromY },
        { x: startColX, y: fromY },
        { x: startColX, y: toY },
        { x: toX, y: toY },
      ])
    );
  }

  let bestPts = candidates[0];
  let bestDist = measurePolylinePx(bestPts);
  for (let i = 1; i < candidates.length; i++) {
    const d = measurePolylinePx(candidates[i]);
    if (d < bestDist) {
      bestDist = d;
      bestPts = candidates[i];
    }
  }

  return {
    points: bestPts,
    distancePx: bestDist,
    distanceMeters: Math.max(5, Math.round(bestDist * PX_TO_METERS)),
  };
}

/**
 * Builds the complete catalog of map icons & landmarks across the 24,000x24,000 Crow Heath world.
 */
export function buildWorldMapPois(
  map: MapData,
  _simTime = 0,
  storyMissionPin?: { label: string; subtitle: string; x: number; y: number } | null
): WorldMapPoi[] {
  const pois: WorldMapPoi[] = [];

  if (storyMissionPin) {
    pois.push({
      id: 'poi_story_mission',
      label: storyMissionPin.label,
      subtitle: storyMissionPin.subtitle,
      category: 'mission',
      x: storyMissionPin.x,
      y: storyMissionPin.y,
      color: GPS_CATEGORY_META.mission.color,
      badge: GPS_CATEGORY_META.mission.badge,
    });
  }

  pois.push({
    id: 'poi_safehouse',
    label: "DEVON'S SAFE HOUSE",
    subtitle: 'Heron House · Rest, Armor & Weapon Stash',
    category: 'safe_house',
    x: map.safeHouse.doorX,
    y: map.safeHouse.doorY,
    color: GPS_CATEGORY_META.safe_house.color,
    badge: GPS_CATEGORY_META.safe_house.badge,
  });

  pois.push({
    id: 'poi_growhouse',
    label: 'SOUTHGATE CROP HOUSE',
    subtitle: 'Zero-Heat Indoor Grow & Sell Operation',
    category: 'grow_house',
    x: map.growHouse.doorX,
    y: map.growHouse.doorY,
    color: GPS_CATEGORY_META.grow_house.color,
    badge: GPS_CATEGORY_META.grow_house.badge,
  });

  pois.push({
    id: 'poi_bladeshop',
    label: 'ARCHES BLADES & SURPLUS',
    subtitle: 'Machetes, Shotgun (£20k) & WW2 Pistol (£30k)',
    category: 'blade_shop',
    x: map.bladeShop.doorX,
    y: map.bladeShop.doorY,
    color: GPS_CATEGORY_META.blade_shop.color,
    badge: GPS_CATEGORY_META.blade_shop.badge,
  });

  pois.push({
    id: 'poi_whipz',
    label: 'WHIPZ CAR SHOWROOM',
    subtitle: '10 South London Rides & Curbside Delivery',
    category: 'whipz',
    x: map.whipzShowroom.entryX,
    y: map.whipzShowroom.entryY,
    color: GPS_CATEGORY_META.whipz.color,
    badge: GPS_CATEGORY_META.whipz.badge,
  });

  pois.push({
    id: 'poi_sainsburies',
    label: 'SAINSBURIES SUPERSTORE',
    subtitle: 'Massive Retail Superstore & Carpark',
    category: 'supermarket',
    x: map.supermarket.entryX,
    y: map.supermarket.entryY,
    color: GPS_CATEGORY_META.supermarket.color,
    badge: GPS_CATEGORY_META.supermarket.badge,
  });

  pois.push({
    id: 'poi_police',
    label: 'CROW HEATH POLICE STATION',
    subtitle: 'Met Police Custody & Response Base',
    category: 'police',
    x: map.policeStation.custodyDoorX,
    y: map.policeStation.custodyDoorY,
    color: GPS_CATEGORY_META.police.color,
    badge: GPS_CATEGORY_META.police.badge,
  });

  if (map.hospital) {
    pois.push({
      id: 'poi_hospital',
      label: map.hospital.name,
      subtitle: 'NHS A&E Entrance & London Ambulance Bay',
      category: 'hospital',
      x: map.hospital.doorX,
      y: map.hospital.doorY,
      color: GPS_CATEGORY_META.hospital.color,
      badge: GPS_CATEGORY_META.hospital.badge,
    });
  }

  for (const barber of map.barbershops ?? []) {
    pois.push({
      id: `poi_barber_${barber.id}`,
      label: barber.name,
      subtitle: `£${barber.trimCost} Fresh Trim · Drops up to 2 Wanted Stars`,
      category: 'barber',
      x: barber.doorX,
      y: barber.doorY,
      color: GPS_CATEGORY_META.barber.color,
      badge: GPS_CATEGORY_META.barber.badge,
    });
  }

  for (const sg of map.sprayGarages) {
    pois.push({
      id: `poi_spray_${sg.id}`,
      label: sg.name,
      subtitle: 'Spray Lock-Up · Bank Cash, Repair & Clear Heat',
      category: 'spray',
      x: sg.x + sg.w * 0.5,
      y: sg.y + sg.h * 0.5,
      color: GPS_CATEGORY_META.spray.color,
      badge: GPS_CATEGORY_META.spray.badge,
    });
  }

  for (const fs of map.foodShops) {
    pois.push({
      id: `poi_food_${fs.id}`,
      label: fs.name,
      subtitle: 'Takeaway · Wings £6, Chips £8, Burger £10',
      category: 'food',
      x: fs.doorX,
      y: fs.doorY,
      color: GPS_CATEGORY_META.food.color,
      badge: GPS_CATEGORY_META.food.badge,
    });
  }

  for (const shop of map.shops) {
    const shuttered = shop.shutterTimer > 0;
    pois.push({
      id: `poi_shop_${shop.id}`,
      label: shop.name,
      subtitle: shuttered
        ? 'Shuttered (Recently Robbed)'
        : `Robbable Shop · £${shop.payout} Till`,
      category: 'shop',
      x: shop.doorX,
      y: shop.doorY,
      color: shuttered ? '#64748b' : GPS_CATEGORY_META.shop.color,
      badge: GPS_CATEGORY_META.shop.badge,
      shuttered,
    });
  }

  return pois;
}

export function findNearestPoiByCategory(
  pois: WorldMapPoi[],
  category: GpsPoiCategory,
  fromX: number,
  fromY: number,
  excludeShuttered = true
): WorldMapPoi | null {
  let best: WorldMapPoi | null = null;
  let bestDistSq = Infinity;
  for (const poi of pois) {
    if (poi.category !== category) continue;
    if (excludeShuttered && poi.shuttered) continue;
    const dx = poi.x - fromX;
    const dy = poi.y - fromY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = poi;
    }
  }
  return best;
}

export function poiToWaypoint(poi: WorldMapPoi): GpsWaypoint {
  return {
    id: poi.id,
    label: poi.label,
    subtitle: poi.subtitle,
    category: poi.category,
    x: poi.x,
    y: poi.y,
    color: poi.color,
  };
}

export function hasArrivedAtGps(
  px: number,
  py: number,
  waypoint: GpsWaypoint | null,
  threshold = GPS_ARRIVAL_RADIUS
): boolean {
  if (!waypoint) return false;
  return Math.hypot(waypoint.x - px, waypoint.y - py) <= threshold;
}
