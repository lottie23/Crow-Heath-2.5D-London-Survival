import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildWorldMapPois,
  computeRoadGpsRoute,
  findNearestPoiByCategory,
  GPS_CATEGORY_META,
  poiToWaypoint,
  WorldMapPoi,
} from '../game/gps';
import { getZoneName } from '../game/physics';
import { GpsPoiCategory, GpsWaypoint, MapData } from '../game/types';

export interface WorldMapSnapshotData {
  map: MapData;
  playerX: number;
  playerY: number;
  playerAngle: number;
  simTime: number;
  policePositions: Array<{ x: number; y: number; swat: boolean }>;
  parkedCarPos: { x: number; y: number } | null;
  storyMissionPin?: { label: string; subtitle: string; x: number; y: number } | null;
}

interface WorldMapModalProps {
  worldData: WorldMapSnapshotData;
  gpsWaypoint: GpsWaypoint | null;
  onSetGps: (waypoint: GpsWaypoint) => void;
  onClearGps: () => void;
  onClose: () => void;
}

const FILTER_CATEGORIES: GpsPoiCategory[] = [
  'mission',
  'food',
  'safe_house',
  'grow_house',
  'spray',
  'shop',
  'blade_shop',
  'whipz',
  'supermarket',
  'hospital',
  'barber',
  'police',
];

const QUICK_DESTINATIONS: Array<{
  id: string;
  label: string;
  category: GpsPoiCategory;
  accent: string;
}> = [
  { id: 'q_mission', label: '★ STORY MISSION', category: 'mission', accent: 'border-amber-400 text-amber-200 hover:bg-amber-500/25' },
  { id: 'q_food', label: 'NEAREST FOOD SHOP', category: 'food', accent: 'border-orange-500/75 text-orange-200 hover:bg-orange-500/20' },
  { id: 'q_safehouse', label: 'SAFE HOUSE', category: 'safe_house', accent: 'border-sky-400/75 text-sky-200 hover:bg-sky-500/20' },
  { id: 'q_hospital', label: 'HOSPITAL A&E', category: 'hospital', accent: 'border-cyan-400/75 text-cyan-200 hover:bg-cyan-500/20' },
  { id: 'q_barber', label: 'BARBER (-2★)', category: 'barber', accent: 'border-pink-400/75 text-pink-200 hover:bg-pink-500/20' },
  { id: 'q_grow', label: 'CROP HOUSE', category: 'grow_house', accent: 'border-emerald-400/75 text-emerald-200 hover:bg-emerald-500/20' },
  { id: 'q_blade', label: 'BLADES & GUNS', category: 'blade_shop', accent: 'border-red-400/75 text-red-200 hover:bg-red-500/20' },
  { id: 'q_whipz', label: 'WHIPZ SHOWROOM', category: 'whipz', accent: 'border-purple-400/75 text-purple-200 hover:bg-purple-500/20' },
  { id: 'q_spray', label: 'NEAREST SPRAY SHOP', category: 'spray', accent: 'border-teal-400/75 text-teal-200 hover:bg-teal-500/20' },
  { id: 'q_rob', label: 'NEAREST ROBBERY', category: 'shop', accent: 'border-amber-400/75 text-amber-200 hover:bg-amber-500/20' },
  { id: 'q_super', label: 'SAINSBURIES', category: 'supermarket', accent: 'border-orange-400/75 text-amber-100 hover:bg-orange-500/20' },
];

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  worldData,
  gpsWaypoint,
  onSetGps,
  onClearGps,
  onClose,
}) => {
  const { map, playerX, playerY, playerAngle, simTime, policePositions, parkedCarPos, storyMissionPin } = worldData;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredPoi, setHoveredPoi] = useState<WorldMapPoi | null>(null);
  const [visibleCats, setVisibleCats] = useState<Record<GpsPoiCategory, boolean>>({
    mission: true,
    food: true,
    safe_house: true,
    grow_house: true,
    spray: true,
    shop: true,
    blade_shop: true,
    armourer: true,
    whipz: true,
    supermarket: true,
    hospital: true,
    barber: true,
    police: true,
    custom: true,
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  const pois = useMemo(
    () => buildWorldMapPois(map, simTime, storyMissionPin),
    [map, simTime, storyMissionPin]
  );

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<GpsPoiCategory, number>> = {};
    for (const p of pois) {
      counts[p.category] = (counts[p.category] ?? 0) + 1;
    }
    return counts;
  }, [pois]);

  const gpsRoute = useMemo(() => {
    if (!gpsWaypoint) return null;
    return computeRoadGpsRoute(
      playerX,
      playerY,
      gpsWaypoint.x,
      gpsWaypoint.y,
      map.blockSize,
      map.gridCols,
      map.gridRows
    );
  }, [gpsWaypoint, playerX, playerY, map.blockSize, map.gridCols, map.gridRows]);

  const getMapTransform = useCallback(
    (canvasW: number, canvasH: number) => {
      const pad = 22;
      const baseSpan = Math.max(120, Math.min(canvasW - pad * 2, canvasH - pad * 2));
      const worldSpanPx = baseSpan * zoom;
      const scale = worldSpanPx / map.worldSize;
      const originX = (canvasW - worldSpanPx) * 0.5 + pan.x;
      const originY = (canvasH - worldSpanPx) * 0.5 + pan.y;
      return { scale, originX, originY, worldSpanPx };
    },
    [zoom, pan.x, pan.y, map.worldSize]
  );

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): { wx: number; wy: number; sx: number; sy: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const { scale, originX, originY } = getMapTransform(rect.width, rect.height);
      const wx = (sx - originX) / scale;
      const wy = (sy - originY) / scale;
      return { wx, wy, sx, sy };
    },
    [getMapTransform]
  );

  const findPoiAtScreen = useCallback(
    (sx: number, sy: number, canvasW: number, canvasH: number): WorldMapPoi | null => {
      const { scale, originX, originY } = getMapTransform(canvasW, canvasH);
      let best: WorldMapPoi | null = null;
      let bestDist = 17;
      // Search high-priority landmarks first by iterating in reverse or weighting
      for (const poi of pois) {
        if (!visibleCats[poi.category]) continue;
        const px = originX + poi.x * scale;
        const py = originY + poi.y * scale;
        const d = Math.hypot(px - sx, py - sy);
        if (d < bestDist) {
          bestDist = d;
          best = poi;
        }
      }
      return best;
    },
    [getMapTransform, pois, visibleCats]
  );

  const drawFullMap = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width));
    const cssH = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Deep tactical outer canvas backdrop
    ctx.fillStyle = '#080c12';
    ctx.fillRect(0, 0, cssW, cssH);

    const { scale, originX, originY, worldSpanPx } = getMapTransform(cssW, cssH);
    const toX = (wx: number) => originX + wx * scale;
    const toY = (wy: number) => originY + wy * scale;

    // Clip to city square
    ctx.save();
    ctx.beginPath();
    ctx.rect(originX, originY, worldSpanPx, worldSpanPx);
    ctx.clip();

    // 2. City ground base
    ctx.fillStyle = '#121822';
    ctx.fillRect(originX, originY, worldSpanPx, worldSpanPx);

    // 3. District shaded zones & estates
    for (const z of map.zones) {
      const zx = toX(z.x);
      const zy = toY(z.y);
      const zw = z.w * scale;
      const zh = z.h * scale;
      let fill = 'rgba(30, 41, 59, 0.25)';
      let stroke = 'rgba(71, 85, 105, 0.35)';
      const up = z.name.toUpperCase();
      if (up.includes('ASHFIELD')) {
        fill = 'rgba(139, 69, 48, 0.28)';
        stroke = 'rgba(180, 96, 68, 0.5)';
      } else if (up.includes('BLACKTHORN')) {
        fill = 'rgba(82, 82, 91, 0.34)';
        stroke = 'rgba(148, 163, 184, 0.5)';
      } else if (up.includes('MOORLAND')) {
        fill = 'rgba(203, 213, 225, 0.2)';
        stroke = 'rgba(226, 232, 240, 0.45)';
      } else if (up.includes('CROW HEATH ESTATE') || up.includes('MILLBROOK') || up.includes('CEDAR')) {
        fill = 'rgba(146, 110, 68, 0.28)';
        stroke = 'rgba(217, 170, 102, 0.55)';
      } else if (up.includes('HIGH STREET') || up.includes('CENTRAL')) {
        fill = 'rgba(245, 158, 11, 0.14)';
        stroke = 'rgba(245, 158, 11, 0.38)';
      } else if (up.includes('VIADUCT')) {
        fill = 'rgba(100, 116, 139, 0.22)';
        stroke = 'rgba(148, 163, 184, 0.4)';
      } else if (up.includes('IRONWORKS') || up.includes('SOUTHGATE')) {
        fill = 'rgba(22, 101, 52, 0.22)';
        stroke = 'rgba(34, 197, 94, 0.4)';
      }
      ctx.fillStyle = fill;
      ctx.fillRect(zx, zy, zw, zh);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(zx, zy, zw, zh);
    }

    // 4. Estate lawns & green parks
    ctx.fillStyle = 'rgba(45, 98, 52, 0.52)';
    for (const lawn of map.estateLawns) {
      ctx.fillRect(toX(lawn.x), toY(lawn.y), Math.max(2, lawn.w * scale), Math.max(2, lawn.h * scale));
    }

    // 5. Sainsburies superstore & carpark footprint
    const sm = map.supermarket;
    ctx.fillStyle = 'rgba(234, 88, 12, 0.34)';
    ctx.fillRect(toX(sm.x), toY(sm.y), sm.w * scale, sm.h * scale);
    ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
    ctx.fillRect(toX(sm.carparkX), toY(sm.carparkY), sm.carparkW * scale, sm.carparkH * scale);

    // 6. Full 24x24 Crow Heath Road Grid (all streets & major dual carriageways)
    const blockPx = map.blockSize * scale;
    for (let i = 0; i <= map.gridCols; i++) {
      const gx = originX + i * blockPx;
      const isMajor = i === 12 || i === 6 || i === 18;
      ctx.strokeStyle = isMajor ? '#475569' : '#263244';
      ctx.lineWidth = isMajor ? Math.max(3, 190 * scale) : Math.max(1.4, 145 * scale);
      ctx.beginPath();
      ctx.moveTo(gx, originY);
      ctx.lineTo(gx, originY + worldSpanPx);
      ctx.stroke();
    }
    for (let j = 0; j <= map.gridRows; j++) {
      const gy = originY + j * blockPx;
      const isHighSt = j === 12;
      const isMajor = j === 6 || j === 18;
      ctx.strokeStyle = isHighSt ? '#64748b' : isMajor ? '#475569' : '#263244';
      ctx.lineWidth = isHighSt
        ? Math.max(3.6, 210 * scale)
        : isMajor
        ? Math.max(2.6, 175 * scale)
        : Math.max(1.4, 145 * scale);
      ctx.beginPath();
      ctx.moveTo(originX, gy);
      ctx.lineTo(originX + worldSpanPx, gy);
      ctx.stroke();
    }

    // 7. Elevated Railway Viaduct spine
    const v = map.viaduct;
    ctx.fillStyle = '#334155';
    ctx.fillRect(originX, toY(v.y), worldSpanPx, v.h * scale);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(originX, toY(v.y + v.h * 0.5));
    ctx.lineTo(originX + worldSpanPx, toY(v.y + v.h * 0.5));
    ctx.stroke();
    ctx.setLineDash([]);

    // 8. All 9 Arterial Roundabouts
    for (const rb of map.roundabouts) {
      const rx = toX(rb.cx);
      const ry = toY(rb.cy);
      const rr = Math.max(4, rb.outerRadius * scale);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(rx, ry, rr * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. District & Estate Labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelFontSize = Math.max(9, Math.min(13, Math.round(9.5 * Math.sqrt(zoom))));
    ctx.font = `800 ${labelFontSize}px "Barlow Condensed", system-ui, sans-serif`;
    for (const z of map.zones) {
      const cx = toX(z.x + z.w * 0.5);
      const cy = toY(z.y + z.h * 0.5);
      ctx.fillStyle = 'rgba(7, 10, 15, 0.85)';
      ctx.fillText(z.name, cx + 1, cy + 1);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.fillText(z.name, cx, cy);
    }

    // 10. Road-Snapped GPS Route Line
    if (gpsRoute && gpsRoute.points.length >= 2) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Outer luminous casing
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
      ctx.lineWidth = Math.max(7, 9 * Math.min(zoom, 1.5));
      ctx.beginPath();
      gpsRoute.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.y));
        else ctx.lineTo(toX(pt.x), toY(pt.y));
      });
      ctx.stroke();

      // Core crisp sat-nav ribbon
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      gpsRoute.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toX(pt.x), toY(pt.y));
        else ctx.lineTo(toX(pt.x), toY(pt.y));
      });
      ctx.stroke();
      ctx.restore();
    }

    // 11. Draw ALL Map Icons (Robbable shops first so key landmarks & food shops sit crisply on top)
    const drawOrder: GpsPoiCategory[] = [
      'shop',
      'spray',
      'food',
      'barber',
      'police',
      'hospital',
      'supermarket',
      'whipz',
      'blade_shop',
      'grow_house',
      'safe_house',
      'mission',
    ];

    for (const cat of drawOrder) {
      if (!visibleCats[cat]) continue;
      for (const poi of pois) {
        if (poi.category !== cat) continue;
        const px = toX(poi.x);
        const py = toY(poi.y);
        const isMajor =
          cat === 'mission' ||
          cat === 'safe_house' ||
          cat === 'grow_house' ||
          cat === 'blade_shop' ||
          cat === 'whipz' ||
          cat === 'supermarket' ||
          cat === 'hospital' ||
          cat === 'police';
        const isSelected = gpsWaypoint?.id === poi.id;
        const isHovered = hoveredPoi?.id === poi.id;
        const r =
          cat === 'mission'
            ? 10.5
            : isMajor
            ? 8.5
            : cat === 'food' || cat === 'spray' || cat === 'barber'
            ? 6.8
            : 5.2;

        if (cat === 'mission') {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(px, py, r + 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isSelected || isHovered) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, py, r + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = poi.color;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090c12';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#090c12';
        ctx.font = `900 ${cat === 'mission' ? 11 : isMajor ? 9 : 7.5}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(poi.badge, px, py + 0.5);
      }
    }

    // 12. Custom GPS Pin (when dropped directly on street/district)
    if (gpsWaypoint) {
      const gx = toX(gpsWaypoint.x);
      const gy = toY(gpsWaypoint.y);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(gx, gy, 13, 0, Math.PI * 2);
      ctx.stroke();

      if (gpsWaypoint.category === 'custom') {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(gx, gy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090c12';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#090c12';
        ctx.font = '900 9px "JetBrains Mono", monospace';
        ctx.fillText('★', gx, gy + 0.5);
      }
    }

    // 13. Parked personal car icon when Devon is on foot
    if (parkedCarPos) {
      const cx = toX(parkedCarPos.x);
      const cy = toY(parkedCarPos.y);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
      ctx.strokeStyle = '#090c12';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - 4, cy - 4, 8, 8);
    }

    // 14. Active Police / SWAT Units
    for (const cop of policePositions) {
      const cx = toX(cop.x);
      const cy = toY(cop.y);
      ctx.fillStyle = cop.swat ? '#ef4444' : '#3b82f6';
      ctx.beginPath();
      ctx.arc(cx, cy, cop.swat ? 4.8 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 15. Player Arrow (Live Position + Facing Direction)
    const ppx = toX(playerX);
    const ppy = toY(playerY);
    ctx.save();
    ctx.translate(ppx, ppy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(playerAngle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#090c12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -6.5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end clip

    // Crisp frame border around the 24,000m world grid
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(originX, originY, worldSpanPx, worldSpanPx);

    ctx.restore();
  }, [
    getMapTransform,
    map,
    pois,
    visibleCats,
    gpsRoute,
    gpsWaypoint,
    hoveredPoi,
    parkedCarPos,
    policePositions,
    playerX,
    playerY,
    playerAngle,
    zoom,
  ]);

  useEffect(() => {
    drawFullMap();
    const onResize = () => drawFullMap();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawFullMap]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        setPan({
          x: dragRef.current.origPanX + dx,
          y: dragRef.current.origPanY + dy,
        });
        return;
      }
    }

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = findPoiAtScreen(sx, sy, rect.width, rect.height);
    setHoveredPoi((prev) => (prev?.id === hit?.id ? prev : hit));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (wasMoved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const coords = screenToWorld(e.clientX, e.clientY);
    if (!coords) return;

    // 1. If clicking directly on an icon, snap GPS to that landmark!
    const hit = findPoiAtScreen(coords.sx, coords.sy, rect.width, rect.height);
    if (hit) {
      onSetGps(poiToWaypoint(hit));
      return;
    }

    // 2. Otherwise drop a custom GPS waypoint anywhere inside the 24,000m city grid
    if (
      coords.wx >= 0 &&
      coords.wx <= map.worldSize &&
      coords.wy >= 0 &&
      coords.wy <= map.worldSize
    ) {
      const zone = getZoneName(coords.wx, coords.wy, map);
      onSetGps({
        id: `custom_${Math.round(coords.wx)}_${Math.round(coords.wy)}`,
        label: `GPS PIN · ${zone}`,
        subtitle: `Custom Sat-Nav Waypoint`,
        category: 'custom',
        x: Math.round(coords.wx),
        y: Math.round(coords.wy),
        color: GPS_CATEGORY_META.custom.color,
      });
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    setZoom((z) => Math.max(1, Math.min(4.5, Number((z * factor).toFixed(2)))));
  };

  const handleQuickGps = (category: GpsPoiCategory) => {
    const nearest = findNearestPoiByCategory(pois, category, playerX, playerY, true);
    if (nearest) {
      onSetGps(poiToWaypoint(nearest));
    }
  };

  const toggleCategory = (cat: GpsPoiCategory) => {
    setVisibleCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const playerZone = getZoneName(playerX, playerY, map);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crow Heath Full City Map & GPS"
      data-testid="world-map-modal"
      className="fixed inset-0 z-40 bg-[#070a10]/96 text-slate-100 flex flex-col select-none"
    >
      {/* Top Command Bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-[#0d121c] border-b border-slate-700/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-2.5 h-8 bg-cyan-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-2xl font-extrabold tracking-wider text-white leading-none">
              CROW HEATH · FULL CITY MAP &amp; GPS
            </h2>
            <p className="font-mono-hud text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
              YOU ARE IN <span className="text-amber-300 font-bold">{playerZone}</span> · TAP ANY ICON OR ROAD TO SET SAT-NAV GPS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {gpsWaypoint && gpsRoute && (
            <div
              data-testid="map-active-gps"
              className="hidden md:flex items-center gap-2 bg-[#0b1f29] border border-cyan-400/70 px-2.5 py-1"
            >
              <span className="font-mono-hud text-[11px] font-bold text-cyan-200 truncate max-w-[230px]">
                GPS: {gpsWaypoint.label} · {gpsRoute.distanceMeters}m
              </span>
              <button
                type="button"
                onClick={onClearGps}
                className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 bg-red-500/20 border border-red-400/60 text-red-200 hover:bg-red-500/35 cursor-pointer"
              >
                CLEAR
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4.5, Number((z * 1.35).toFixed(2))))}
            aria-label="Zoom In Map"
            className="h-9 w-9 bg-[#141b27] border border-slate-600/80 text-slate-100 font-mono-hud font-bold hover:border-cyan-400 cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z / 1.35).toFixed(2))))}
            aria-label="Zoom Out Map"
            className="h-9 w-9 bg-[#141b27] border border-slate-600/80 text-slate-100 font-mono-hud font-bold hover:border-cyan-400 cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="h-9 px-2.5 bg-[#141b27] border border-slate-600/80 text-slate-200 font-mono-hud text-xs font-bold hover:border-cyan-400 cursor-pointer"
          >
            FIT ALL
          </button>
          <button
            type="button"
            data-testid="close-world-map-btn"
            onClick={onClose}
            className="h-9 px-3.5 bg-amber-500 hover:bg-amber-400 text-[#090c12] font-display text-sm sm:text-base font-extrabold tracking-wider cursor-pointer"
          >
            CLOSE MAP [M]
          </button>
        </div>
      </header>

      {/* Main Content: Huge City Map Canvas + Sat-Nav Quick GPS & Full Icon Legend */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Huge Interactive Map Canvas Container */}
        <div
          ref={containerRef}
          className="relative flex-1 min-h-[320px] bg-[#080c12] overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            data-testid="world-map-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onWheel={handleWheel}
            className="block w-full h-full cursor-crosshair touch-none"
          />

          {/* Bottom-left live hover / GPS status bar */}
          <div className="pointer-events-none absolute left-3 bottom-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="bg-[#0b1018]/92 border border-slate-700/85 px-3 py-1.5 font-mono-hud text-[11px] text-slate-200">
              {hoveredPoi ? (
                <span>
                  <span style={{ color: hoveredPoi.color }} className="font-bold">
                    [{hoveredPoi.badge}] {hoveredPoi.label}
                  </span>{' '}
                  · {hoveredPoi.subtitle} · CLICK TO SET GPS
                </span>
              ) : gpsWaypoint && gpsRoute ? (
                <span>
                  <span className="text-cyan-300 font-bold">SAT-NAV LOCKED:</span>{' '}
                  {gpsWaypoint.label} ({gpsRoute.distanceMeters}m via roads)
                </span>
              ) : (
                <span>CLICK ANY ICON OR STREET TO PLOT ROAD GPS · DRAG TO PAN · SCROLL TO ZOOM</span>
              )}
            </div>
            <div className="bg-[#0b1018]/92 border border-slate-700/85 px-2.5 py-1 font-mono-hud text-[10px] text-slate-400">
              24,000M × 24,000M · ZOOM {zoom.toFixed(1)}×
            </div>
          </div>
        </div>

        {/* Right / Bottom Sat-Nav Sidebar */}
        <aside className="shrink-0 w-full lg:w-[320px] xl:w-[350px] bg-[#0c111a] border-t lg:border-t-0 lg:border-l border-slate-700/80 flex flex-col max-h-[38vh] lg:max-h-none overflow-y-auto p-3 sm:p-4 gap-4">
          {/* Active GPS Banner (visible on mobile & desktop sidebar) */}
          <section className="bg-[#101826] border border-slate-700/85 p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-mono-hud text-[10px] font-bold tracking-widest text-cyan-400">
                ACTIVE SAT-NAV GPS
              </span>
              {gpsWaypoint && (
                <button
                  type="button"
                  data-testid="sidebar-clear-gps-btn"
                  onClick={onClearGps}
                  className="font-mono-hud text-[10px] font-bold px-2 py-0.5 bg-red-500/20 border border-red-400/60 text-red-200 hover:bg-red-500/35 cursor-pointer"
                >
                  CLEAR GPS
                </button>
              )}
            </div>
            {gpsWaypoint && gpsRoute ? (
              <div>
                <div className="font-display text-lg font-extrabold tracking-wide text-white leading-tight">
                  {gpsWaypoint.label}
                </div>
                <div className="font-mono-hud text-xs text-cyan-300 mt-0.5">
                  {gpsRoute.distanceMeters}m ROUTE · FOLLOW CYAN ROAD LINE
                </div>
              </div>
            ) : (
              <p className="font-mono-hud text-[11px] text-slate-400 leading-snug">
                No GPS destination set. Pick a quick spot below or click anywhere on the Crow Heath map.
              </p>
            )}
          </section>

          {/* Quick-GPS 1-Tap Destinations */}
          <section>
            <h3 className="font-mono-hud text-[10px] font-bold tracking-widest text-slate-400 mb-2">
              QUICK GPS DESTINATIONS
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_DESTINATIONS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  data-testid={`quick-gps-${q.category}`}
                  onClick={() => handleQuickGps(q.category)}
                  className={`px-2 py-2 text-left bg-[#121926] border font-display text-xs sm:text-sm font-extrabold tracking-wide transition-colors cursor-pointer ${q.accent}`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </section>

          {/* All Map Icons Legend & Toggle Filters */}
          <section>
            <h3 className="font-mono-hud text-[10px] font-bold tracking-widest text-slate-400 mb-2">
              MAP ICONS &amp; FILTERS (CLICK TO TOGGLE)
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
              {FILTER_CATEGORIES.map((cat) => {
                const meta = GPS_CATEGORY_META[cat];
                const enabled = visibleCats[cat];
                const count = categoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    aria-pressed={enabled}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 border text-left transition-opacity cursor-pointer ${
                      enabled
                        ? 'bg-[#121926] border-slate-700/85 text-slate-100 opacity-100'
                        : 'bg-[#0b0f17] border-slate-800 text-slate-500 opacity-55'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 inline-flex items-center justify-center rounded-full font-mono-hud text-[10px] font-black text-[#090c12] shrink-0"
                        style={{ backgroundColor: meta.color }}
                      >
                        {meta.badge}
                      </span>
                      <span className="font-mono-hud text-[11px] font-bold truncate">
                        {meta.label}
                      </span>
                    </span>
                    <span className="font-mono-hud text-[10px] font-bold text-slate-400 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
