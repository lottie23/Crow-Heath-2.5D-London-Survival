import {
  BasketballCourt,
  Building,
  MapData,
  ParkedBus,
  RoadRect,
  ZebraCrossing,
} from './types';
import { VIEWPORT_CULL_MARGIN } from './physics';
import { getVisibleGridBounds } from './mapData';
import { ProceduralTextures } from './textures';
import { drawSculptedVehicle25D } from './vehicleRenderer';
import { getTrafficLightState } from './streetLife';
import { AtmosphereState } from './atmosphere';

/**
 * True 2.5D Overhead Architectural Projection (GTA: Chinatown Wars / South London style).
 * Combines an angled vertical tilt (-Y) so every Victorian shopfront, terraced facade, and
 * council tower ALWAYS reveals rich multi-story 2.5D vertical walls even near screen center,
 * with radial camera parallax so rooftops shift dynamically as you drive across Crow Heath.
 */
const EXTRUSION_RADIAL = 0.00235;
const EXTRUSION_TILT_Y = -0.66;
const EXTRUSION_TILT_X = 0.11;

export function projectRoofPoint(
  wx: number,
  wy: number,
  height: number,
  camX: number,
  camY: number
): { x: number; y: number } {
  const radial = height * EXTRUSION_RADIAL;
  return {
    x: wx + (wx - camX) * radial + height * EXTRUSION_TILT_X,
    y: wy + (wy - camY) * radial + height * EXTRUSION_TILT_Y,
  };
}

/**
 * Draws the city ground base, raised grey London pavements, wet dark asphalt roadbeds,
 * residential streets, back-alleys, estate courtyards, basketball cages, and roundabouts.
 */
export function drawGroundAndRoads(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  // Base raised London grey paving-slab fill across playable map + 1550px outer skyline buffer
  const outerPad = 1550;
  const fillLeft = Math.max(-outerPad, left);
  const fillTop = Math.max(-outerPad, top);
  const fillRight = Math.min(map.worldSize + outerPad, right);
  const fillBottom = Math.min(map.worldSize + outerPad, bottom);
  if (fillRight > fillLeft && fillBottom > fillTop) {
    ctx.fillStyle = textures.pavement ?? '#2a2e36';
    ctx.fillRect(fillLeft, fillTop, fillRight - fillLeft, fillBottom - fillTop);
  }

  // Outer Perimeter Brick Railway Embankment bordering all 4 edges ([-48..0] & [worldSize..worldSize+48])
  const ws = map.worldSize;
  const drawEmbankmentBand = (ex: number, ey: number, ew: number, eh: number, horizontal: boolean) => {
    if (ex + ew < left || ex > right || ey + eh < top || ey > bottom) return;
    ctx.fillStyle = textures.redBrick ?? '#5c3128';
    ctx.fillRect(ex, ey, ew, eh);
    ctx.fillStyle = '#242322';
    if (horizontal) {
      ctx.fillRect(ex, ey + 9, ew, eh - 18);
      ctx.fillStyle = '#68707c';
      ctx.fillRect(ex, ey, ew, 6);
      ctx.fillRect(ex, ey + eh - 6, ew, 6);
      ctx.fillStyle = '#3d3024';
      const sx0 = Math.max(ex, Math.floor(left / 22) * 22);
      const sx1 = Math.min(ex + ew, right);
      for (let sx = sx0; sx < sx1; sx += 22) {
        ctx.fillRect(sx, ey + 13, 6, eh - 26);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(ex, ey + 17, ew, 2.2);
      ctx.fillRect(ex, ey + eh - 19.2, ew, 2.2);
    } else {
      ctx.fillRect(ex + 9, ey, ew - 18, eh);
      ctx.fillStyle = '#68707c';
      ctx.fillRect(ex, ey, 6, eh);
      ctx.fillRect(ex + ew - 6, ey, 6, eh);
      ctx.fillStyle = '#3d3024';
      const sy0 = Math.max(ey, Math.floor(top / 22) * 22);
      const sy1 = Math.min(ey + eh, bottom);
      for (let sy = sy0; sy < sy1; sy += 22) {
        ctx.fillRect(ex + 13, sy, ew - 26, 6);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(ex + 17, ey, 2.2, eh);
      ctx.fillRect(ex + ew - 19.2, ey, 2.2, eh);
    }
  };
  drawEmbankmentBand(-48, -48, ws + 96, 48, true);
  drawEmbankmentBand(-48, ws, ws + 96, 48, true);
  drawEmbankmentBand(-48, 0, 48, ws, false);
  drawEmbankmentBand(ws, 0, 48, ws, false);

  // Overgrown rail embankment grass strip north of the Viaduct Arches
  const embY = map.viaduct.y - 95;
  if (top < map.viaduct.y + 40 && bottom > embY - 20) {
    ctx.fillStyle = '#1b241a';
    ctx.fillRect(fillLeft, embY, fillRight - fillLeft, 102);
    ctx.fillStyle = '#333840';
    ctx.fillRect(fillLeft, map.viaduct.y - 8, fillRight - fillLeft, 10);
  }

  // O(1) Spatial Grid Lookup (~3x3 visible blocks out of 24x24)
  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  // Draw road rectangles (granite kerb lip, damp aggregate tarmac, tire-wear tracks & gutter AO)
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cellRoads = gridRow[col].roads;
      for (let i = 0; i < cellRoads.length; i++) {
        const r: RoadRect = cellRoads[i];
        if (r.x + r.w < left || r.x > right || r.y + r.h < top || r.y > bottom) continue;

        // Raised granite kerb lip + soft moss/dirt ambient occlusion shadow at the gutter
        if (r.kind !== 'dirt' && r.kind !== 'courtyard') {
          ctx.fillStyle = 'rgba(8, 10, 14, 0.28)';
          ctx.fillRect(r.x - 8, r.y - 8, r.w + 16, r.h + 16);
          ctx.fillStyle = '#525965';
          ctx.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
          ctx.fillStyle = '#3a404b';
          ctx.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
        }

        if (r.kind === 'dirt') {
          ctx.fillStyle = textures.dirtGravel ?? '#282520';
        } else if (r.kind === 'courtyard') {
          ctx.fillStyle = '#323740';
        } else if (r.kind === 'alley') {
          ctx.fillStyle = '#20242b';
        } else {
          ctx.fillStyle = textures.wetAsphalt ?? '#191c22';
        }
        ctx.fillRect(r.x, r.y, r.w, r.h);

        // Subtle realistic gutter ambient occlusion & damp tarmac tire-wear tracks down lane centers
        if (r.kind === 'highstreet' || r.kind === 'aroad' || r.kind === 'dual' || r.kind === 'residential') {
          const isHoriz = r.w >= r.h;
          ctx.fillStyle = 'rgba(5, 7, 10, 0.24)';
          if (isHoriz) {
            ctx.fillRect(r.x, r.y, r.w, 6);
            ctx.fillRect(r.x, r.y + r.h - 6, r.w, 6);
            // Polished dark wheel-track wear channels in both UK lanes
            ctx.fillStyle = 'rgba(6, 8, 12, 0.22)';
            const lane1Y = r.y + r.h * 0.26;
            const lane2Y = r.y + r.h * 0.74;
            ctx.fillRect(r.x, lane1Y - 12, r.w, 8);
            ctx.fillRect(r.x, lane1Y + 4, r.w, 8);
            ctx.fillRect(r.x, lane2Y - 12, r.w, 8);
            ctx.fillRect(r.x, lane2Y + 4, r.w, 8);
          } else {
            ctx.fillRect(r.x, r.y, 6, r.h);
            ctx.fillRect(r.x + r.w - 6, r.y, 6, r.h);
            ctx.fillStyle = 'rgba(6, 8, 12, 0.22)';
            const lane1X = r.x + r.w * 0.26;
            const lane2X = r.x + r.w * 0.74;
            ctx.fillRect(lane1X - 12, r.y, 8, r.h);
            ctx.fillRect(lane1X + 4, r.y, 8, r.h);
            ctx.fillRect(lane2X - 12, r.y, 8, r.h);
            ctx.fillRect(lane2X + 4, r.y, 8, r.h);
          }
          // Subtle overcast sky sheen along wet centre crown
          ctx.fillStyle = 'rgba(128, 154, 186, 0.028)';
          ctx.fillRect(r.x + 12, r.y + 12, Math.max(0, r.w - 24), Math.max(0, r.h - 24));
        }
      }
    }
  }

  // All Roundabout tarmac rings (Crow Heath Hub, SW Market & SE Kestrel)
  for (const rb of map.roundabouts) {
    if (
      rb.cx + rb.outerRadius + 40 > left &&
      rb.cx - rb.outerRadius - 40 < right &&
      rb.cy + rb.outerRadius + 40 > top &&
      rb.cy - rb.outerRadius - 40 < bottom
    ) {
      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, rb.outerRadius + 6, 0, Math.PI * 2);
      ctx.fillStyle = '#505868';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, rb.outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = textures.wetAsphalt ?? '#1b1e24';
      ctx.fill();
    }
  }

  // Underpass shaded tarmac beneath open railway viaduct arches
  const vd = map.viaduct;
  if (vd.y + vd.h > top && vd.y < bottom) {
    for (const arch of vd.arches) {
      if (!arch.open) continue;
      ctx.fillStyle = '#484f5d';
      ctx.fillRect(arch.x - 4, vd.y - 4, arch.w + 8, vd.h + 8);
      ctx.fillStyle = '#13161d';
      ctx.fillRect(arch.x, vd.y - 4, arch.w, vd.h + 8);
    }
  }

  // Terraced house front gardens (hedges, low brick walls, Victorian tiled paths) & fenced rear gardens
  drawTerraceGardensAndYards(ctx, map, bounds, left, right, top, bottom);

  // Sunken concrete estate courtyards & MUGA Basketball Cages (O(1) spatial grid)
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cell = gridRow[col];

      for (let i = 0; i < cell.sunkenCourtyards.length; i++) {
        const sc = cell.sunkenCourtyards[i];
        if (sc.x + sc.w < left || sc.x > right || sc.y + sc.h < top || sc.y > bottom) continue;
        ctx.fillStyle = '#58606d';
        ctx.fillRect(sc.x - 6, sc.y - 6, sc.w + 12, sc.h + 12);
        ctx.fillStyle = '#232830';
        ctx.fillRect(sc.x, sc.y, sc.w, sc.h);
        const depth = 16;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.fillRect(sc.x, sc.y, sc.w, depth);
        ctx.fillRect(sc.x, sc.y, depth, sc.h);
        ctx.strokeStyle = 'rgba(15, 19, 26, 0.5)';
        ctx.lineWidth = 1.4;
        for (let gx = sc.x + 60; gx < sc.x + sc.w - 10; gx += 60) {
          ctx.beginPath();
          ctx.moveTo(gx, sc.y + depth);
          ctx.lineTo(gx, sc.y + sc.h - 4);
          ctx.stroke();
        }
        for (let gy = sc.y + 60; gy < sc.y + sc.h - 10; gy += 60) {
          ctx.beginPath();
          ctx.moveTo(sc.x + depth, gy);
          ctx.lineTo(sc.x + sc.w - 4, gy);
          ctx.stroke();
        }
        ctx.fillStyle = '#3b4351';
        ctx.fillRect(sc.x + sc.w * 0.5 - 38, sc.y - 4, 76, depth + 6);
        ctx.fillRect(sc.x + sc.w * 0.5 - 38, sc.y + sc.h - 6, 76, 10);
        const dcx = sc.x + sc.w * 0.5;
        const dcy = sc.y + sc.h * 0.5;
        ctx.fillStyle = 'rgba(90, 130, 170, 0.08)';
        ctx.beginPath();
        ctx.ellipse(dcx, dcy, sc.w * 0.28, sc.h * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#11151d';
        ctx.fillRect(dcx - 16, dcy - 16, 32, 32);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(dcx - 16, dcy - 16, 32, 32);
        for (let bar = -10; bar <= 10; bar += 5) {
          ctx.beginPath();
          ctx.moveTo(dcx + bar, dcy - 14);
          ctx.lineTo(dcx + bar, dcy + 14);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(42, 68, 36, 0.22)';
        ctx.fillRect(sc.x + 2, sc.y + sc.h - 12, sc.w - 4, 10);
      }

      for (let i = 0; i < cell.courts.length; i++) {
        const court = cell.courts[i];
        if (
          court.x + court.w < left ||
          court.x > right ||
          court.y + court.h < top ||
          court.y > bottom
        ) {
          continue;
        }
        drawBasketballCage(ctx, court);
      }

      // Estate green courtyard lawns (with stone footpaths & LCC wrought-iron railings)
      for (let i = 0; i < cell.estateLawns.length; i++) {
        const lawn = cell.estateLawns[i];
        if (
          lawn.x + lawn.w < left ||
          lawn.x > right ||
          lawn.y + lawn.h < top ||
          lawn.y > bottom
        ) {
          continue;
        }
        ctx.save();
        // Low brick/stone kerb edge framing the courtyard green
        ctx.fillStyle = lawn.hasIronRailings ? '#6b3e30' : '#57606b';
        ctx.fillRect(lawn.x - 4, lawn.y - 4, lawn.w + 8, lawn.h + 8);
        // Lush muted South London estate grass
        ctx.fillStyle = '#2d4e2a';
        ctx.fillRect(lawn.x, lawn.y, lawn.w, lawn.h);
        // Subtle mown grass stripes
        ctx.fillStyle = 'rgba(74, 124, 66, 0.24)';
        const stripeStep = 26;
        for (let sx = lawn.x; sx < lawn.x + lawn.w; sx += stripeStep * 2) {
          ctx.fillRect(sx, lawn.y, Math.min(stripeStep, lawn.x + lawn.w - sx), lawn.h);
        }
        // Optional stone paving path cutting neatly across the green
        if (lawn.hasPath) {
          ctx.fillStyle = '#6c7480';
          if (lawn.w >= lawn.h) {
            const py = lawn.y + lawn.h * 0.5 - 11;
            ctx.fillRect(lawn.x, py, lawn.w, 22);
            ctx.strokeStyle = 'rgba(30, 41, 59, 0.32)';
            ctx.lineWidth = 1;
            for (let fx = lawn.x + 22; fx < lawn.x + lawn.w; fx += 22) {
              ctx.beginPath();
              ctx.moveTo(fx, py);
              ctx.lineTo(fx, py + 22);
              ctx.stroke();
            }
          } else {
            const px = lawn.x + lawn.w * 0.5 - 11;
            ctx.fillRect(px, lawn.y, 22, lawn.h);
            ctx.strokeStyle = 'rgba(30, 41, 59, 0.32)';
            ctx.lineWidth = 1;
            for (let fy = lawn.y + 22; fy < lawn.y + lawn.h; fy += 22) {
              ctx.beginPath();
              ctx.moveTo(px, fy);
              ctx.lineTo(px + 22, fy);
              ctx.stroke();
            }
          }
        }
        // Classic 1930s LCC black wrought-iron perimeter railings
        if (lawn.hasIronRailings) {
          ctx.strokeStyle = '#14181f';
          ctx.lineWidth = 2.4;
          ctx.strokeRect(lawn.x - 1, lawn.y - 1, lawn.w + 2, lawn.h + 2);
          ctx.setLineDash([2, 6]);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.strokeRect(lawn.x - 2, lawn.y - 2, lawn.w + 4, lawn.h + 4);
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Smooth Bezier curved estate access roads & residential crescents
      for (let i = 0; i < cell.curvedRoads.length; i++) {
        const cr = cell.curvedRoads[i];
        const minX = Math.min(cr.x1, cr.cx, cr.x2) - cr.width;
        const maxX = Math.max(cr.x1, cr.cx, cr.x2) + cr.width;
        const minY = Math.min(cr.y1, cr.cy, cr.y2) - cr.width;
        const maxY = Math.max(cr.y1, cr.cy, cr.y2) + cr.width;
        if (maxX < left || minX > right || maxY < top || minY > bottom) continue;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Outer raised concrete kerb
        ctx.strokeStyle = '#525b68';
        ctx.lineWidth = cr.width + 10;
        ctx.beginPath();
        ctx.moveTo(cr.x1, cr.y1);
        ctx.quadraticCurveTo(cr.cx, cr.cy, cr.x2, cr.y2);
        ctx.stroke();

        // Weathered dark tarmac roadway surface
        ctx.strokeStyle = '#1e232c';
        ctx.lineWidth = cr.width;
        ctx.beginPath();
        ctx.moveTo(cr.x1, cr.y1);
        ctx.quadraticCurveTo(cr.cx, cr.cy, cr.x2, cr.y2);
        ctx.stroke();

        // Subtle worn tire-track crown sheen
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
        ctx.lineWidth = Math.max(10, cr.width - 14);
        ctx.beginPath();
        ctx.moveTo(cr.x1, cr.y1);
        ctx.quadraticCurveTo(cr.cx, cr.cy, cr.x2, cr.y2);
        ctx.stroke();

        // Clean UK dashed white centerline on curved estate roads
        if (cr.hasDashedCenter || cr.hasDoubleYellow) {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
          ctx.lineWidth = 2;
          ctx.setLineDash([14, 14]);
          ctx.beginPath();
          ctx.moveTo(cr.x1, cr.y1);
          ctx.quadraticCurveTo(cr.cx, cr.cy, cr.x2, cr.y2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
    }
  }
}

/**
 * Draws authentic British terraced house front garden plots (low brick wall/privet hedge +
 * black-and-white tiled Victorian front paths) and timber-fenced rear gardens backing onto back-alleys.
 */
function drawTerraceGardensAndYards(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  bounds: { minRow: number; maxRow: number; minCol: number; maxCol: number },
  left: number,
  right: number,
  top: number,
  bottom: number
): void {
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cellBuildings = gridRow[col].buildings;
      for (let i = 0; i < cellBuildings.length; i++) {
        const b = cellBuildings[i];
        if (b.style !== 'brick_terrace' || !b.terraceUnits || b.terraceUnits < 4) continue;
        const fg = b.frontGardenDepth ?? 24;
        const rg = b.rearGardenDepth ?? 20;
        if (
          b.x + b.w < left ||
          b.x > right ||
          b.y + b.h + Math.max(fg, rg) < top ||
          b.y - Math.max(fg, rg) > bottom
        ) {
          continue;
        }

    const units = b.terraceUnits;
    const unitW = b.w / units;
    const frontNorth = b.frontSide === 'north';
    const frontY = frontNorth ? b.y - fg : b.y + b.h;
    const rearY = frontNorth ? b.y + b.h : b.y - rg;

    ctx.save();

    // 1. Front Garden Plots (tiny fenced/walled gardens with hedges & Victorian tiled front paths)
    ctx.fillStyle = '#243123';
    ctx.fillRect(b.x, frontY, b.w, fg);

    for (let u = 0; u < units; u++) {
      const ux = b.x + u * unitW;
      // Alternating dark lawn / paving / gravel garden plot
      ctx.fillStyle = u % 3 === 0 ? '#2b3928' : u % 3 === 1 ? '#233022' : '#33363b';
      ctx.fillRect(ux + 2, frontY + 2, unitW - 4, fg - 4);

      // Victorian black-and-white checkered/tiled front path leading straight to the pavement
      const pathX = ux + unitW * 0.64;
      const pathW = 9;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(pathX, frontY, pathW, fg);
      ctx.fillStyle = '#334155';
      for (let py = frontY + 2; py < frontY + fg - 2; py += 6) {
        ctx.fillRect(pathX + 1, py, 3.5, 3);
        ctx.fillRect(pathX + 4.5, py + 3, 3.5, 3);
      }

      // Clipped dark-green privet hedge along half the front garden width
      const hedgeY = frontNorth ? frontY + 2 : frontY + fg - 7;
      ctx.fillStyle = '#1e4620';
      ctx.fillRect(ux + 3, hedgeY, unitW * 0.56, 5);
      ctx.fillStyle = '#2d6a30';
      ctx.fillRect(ux + 4, hedgeY + 1, unitW * 0.52, 2.5);

      // Low brick party dividing wall between front gardens
      ctx.fillStyle = '#6c483b';
      ctx.fillRect(ux - 1, frontY, 2.5, fg);
    }

    // Low front boundary brick wall facing the pavement
    const wallY = frontNorth ? frontY : frontY + fg - 3;
    ctx.fillStyle = '#7c5545';
    ctx.fillRect(b.x, wallY, b.w, 3);
    // Gate gaps for front paths
    ctx.fillStyle = '#94a3b8';
    for (let u = 0; u < units; u++) {
      ctx.fillRect(b.x + u * unitW + unitW * 0.64, wallY, 9, 3);
    }

    // 2. Timber-Fenced Rear Gardens backing onto the shared narrow back-alleyway
    ctx.fillStyle = '#1f2b1f';
    ctx.fillRect(b.x, rearY, b.w, rg);
    for (let u = 0; u < units; u++) {
      const ux = b.x + u * unitW;
      // Patio paving next to house + dark lawn
      ctx.fillStyle = '#3a3e46';
      ctx.fillRect(ux + 2, frontNorth ? rearY : rearY + rg - 7, unitW - 4, 7);

      // Occasional backyard timber shed
      if ((u + Math.floor(b.y)) % 4 === 1) {
        ctx.fillStyle = '#5c4028';
        ctx.fillRect(ux + 6, frontNorth ? rearY + rg - 11 : rearY + 3, 14, 8);
      }

      // Timber fence panels between neighbors
      ctx.fillStyle = '#5e432c';
      ctx.fillRect(ux - 1, rearY, 2, rg);
    }
    // Rear timber alley boundary fence
    ctx.fillStyle = '#6b4c32';
    ctx.fillRect(b.x, frontNorth ? rearY + rg - 2.5 : rearY, b.w, 2.5);

        ctx.restore();
      }
    }
  }
}

function drawBasketballCage(
  ctx: CanvasRenderingContext2D,
  court: BasketballCourt
): void {
  ctx.save();
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(court.x - 6, court.y - 6, court.w + 12, court.h + 12);

  const isFootball = court.surface === 'football_green';
  const midX = court.x + court.w * 0.5;
  const midY = court.y + court.h * 0.5;

  if (isFootball) {
    // Authentic South London green tarmac 5-a-side MUGA football cage
    ctx.fillStyle = '#194932';
    ctx.fillRect(court.x, court.y, court.w, court.h);
    // Subtle mown/resurfaced darker tarmac bands
    ctx.fillStyle = 'rgba(12, 42, 26, 0.34)';
    const bandW = court.w / 6;
    for (let b = 0; b < 6; b += 2) {
      ctx.fillRect(court.x + b * bandW, court.y, bandW, court.h);
    }

    // Crisp white 5-a-side pitch lines, center circle & penalty areas
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.84)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(court.x + 8, court.y + 8, court.w - 16, court.h - 16);
    ctx.beginPath();
    ctx.moveTo(midX, court.y + 8);
    ctx.lineTo(midX, court.y + court.h - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(midX, midY, Math.min(24, court.h * 0.17), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(midX, midY, 2.6, 0, Math.PI * 2);
    ctx.fill();

    const boxW = Math.min(44, court.w * 0.19);
    const boxH = court.h * 0.46;
    const boxY = court.y + (court.h - boxH) * 0.5;
    ctx.strokeRect(court.x + 8, boxY, boxW, boxH);
    ctx.strokeRect(court.x + court.w - 8 - boxW, boxY, boxW, boxH);

    // Twin steel 5-a-side goal frames + recessed net shading
    const goalH = Math.min(44, court.h * 0.28);
    const goalY = midY - goalH * 0.5;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(court.x + 1, goalY, 8, goalH);
    ctx.fillRect(court.x + court.w - 9, goalY, 8, goalH);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.strokeRect(court.x + 1, goalY, 8, goalH);
    ctx.strokeRect(court.x + court.w - 9, goalY, 8, goalH);
  } else {
    // Classic South London rust-red & dark slate MUGA basketball cage
    ctx.fillStyle = '#25313e';
    ctx.fillRect(court.x, court.y, court.w, court.h);

    const keyW = Math.min(54, court.w * 0.24);
    const keyH = court.h * 0.42;
    const keyY = court.y + (court.h - keyH) * 0.5;
    ctx.fillStyle = '#8c3318';
    ctx.fillRect(court.x + 6, keyY, keyW, keyH);
    ctx.fillRect(court.x + court.w - 6 - keyW, keyY, keyW, keyH);

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
    ctx.lineWidth = 2;
    ctx.strokeRect(court.x + 6, court.y + 6, court.w - 12, court.h - 12);

    ctx.beginPath();
    ctx.moveTo(midX, court.y + 6);
    ctx.lineTo(midX, court.y + court.h - 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, Math.min(22, court.h * 0.16), 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeRect(court.x + 6, keyY, keyW, keyH);
    ctx.strokeRect(court.x + court.w - 6 - keyW, keyY, keyW, keyH);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(court.x + 12, midY - 12);
    ctx.lineTo(court.x + 12, midY + 12);
    ctx.moveTo(court.x + court.w - 12, midY - 12);
    ctx.lineTo(court.x + court.w - 12, midY + 12);
    ctx.stroke();

    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(court.x + 19, midY, 5, 0, Math.PI * 2);
    ctx.arc(court.x + court.w - 19, midY, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Tall chain-link MUGA steel fence border & corner posts
  ctx.strokeStyle = 'rgba(186, 198, 214, 0.76)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 4]);
  ctx.strokeRect(court.x - 4, court.y - 4, court.w + 8, court.h + 8);
  ctx.setLineDash([]);
  ctx.fillStyle = '#94a3b8';
  for (const [px, py] of [
    [court.x - 4, court.y - 4],
    [court.x + court.w + 4, court.y - 4],
    [court.x - 4, court.y + court.h + 4],
    [court.x + court.w + 4, court.y + court.h + 4],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws weathered UK South London road markings purely via Canvas paths:
 * - Authentic red-tinted London BUS LANE strips with bold white "BUS LANE" stencils
 * - Double yellow kerb lines & residential white centerlines
 * - UK Yellow Criss-Cross Box Junctions at busy crossroads
 * - White zig-zag zebra crossings with flashing amber Belisha Beacons
 * - Estate & residential yellow-black speed bumps
 * - Clean circular roundabouts with clockwise arrows & cobbled grass islands
 */
export function drawWeatheredRoadMarkings(
  ctx: CanvasRenderingContext2D,
  map: MapData,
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

  const isNearRoundabout = (x: number, y: number): boolean => {
    for (const rb of map.roundabouts) {
      if (Math.hypot(x - rb.cx, y - rb.cy) < rb.outerRadius + 55) return true;
    }
    return false;
  };

  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  ctx.save();

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cellRoads = gridRow[col].roads;
      for (let i = 0; i < cellRoads.length; i++) {
        const r = cellRoads[i];
        if (r.x + r.w < left || r.x > right || r.y + r.h < top || r.y > bottom) continue;

    if (r.kind === 'aroad' || r.kind === 'highstreet' || r.kind === 'dual') {
      const isHoriz = r.w >= r.h;

      // 1. Sleeker, Realistic Red-Tinted London BUS LANE strip on High Streets & Main Arterials
      if (r.hasBusLane) {
        ctx.fillStyle = 'rgba(132, 32, 32, 0.25)';
        if (isHoriz) {
          const laneH = Math.min(28, r.h * 0.21);
          const xStart = Math.max(r.x, left - 40);
          const xEnd = Math.min(r.x + r.w, right + 40);
          ctx.fillRect(xStart, r.y + 13, xEnd - xStart, laneH);
          ctx.fillRect(xStart, r.y + r.h - 13 - laneH, xEnd - xStart, laneH);

          // Slightly weathered solid white Bus Lane boundary line
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.46)';
          ctx.lineWidth = 2.1;
          ctx.setLineDash([74, 4, 48, 3]);
          ctx.beginPath();
          ctx.moveTo(xStart, r.y + 13 + laneH);
          ctx.lineTo(xEnd, r.y + 13 + laneH);
          ctx.moveTo(xStart, r.y + r.h - 13 - laneH);
          ctx.lineTo(xEnd, r.y + r.h - 13 - laneH);
          ctx.stroke();

          // Faded stenciled white "BUS LANE" lettering along the nearside strip
          ctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
          ctx.font = '800 11px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let bx = r.x + 260; bx < r.x + r.w - 200; bx += 540) {
            if (bx < left || bx > right) continue;
            if (isNearRoundabout(bx, r.y + r.h * 0.5)) continue;
            ctx.fillText('BUS LANE', bx, r.y + 13 + laneH * 0.5);
            ctx.fillText('BUS LANE', bx + 220, r.y + r.h - 13 - laneH * 0.5);
          }
        } else {
          const laneW = Math.min(28, r.w * 0.21);
          const yStart = Math.max(r.y, top - 40);
          const yEnd = Math.min(r.y + r.h, bottom + 40);
          ctx.fillRect(r.x + 13, yStart, laneW, yEnd - yStart);
          ctx.fillRect(r.x + r.w - 13 - laneW, yStart, laneW, yEnd - yStart);

          ctx.strokeStyle = 'rgba(226, 232, 240, 0.46)';
          ctx.lineWidth = 2.1;
          ctx.setLineDash([74, 4, 48, 3]);
          ctx.beginPath();
          ctx.moveTo(r.x + 13 + laneW, yStart);
          ctx.lineTo(r.x + 13 + laneW, yEnd);
          ctx.moveTo(r.x + r.w - 13 - laneW, yStart);
          ctx.lineTo(r.x + r.w - 13 - laneW, yEnd);
          ctx.stroke();

          ctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
          ctx.font = '800 11px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let by = r.y + 280; by < r.y + r.h - 200; by += 540) {
            if (by < top || by > bottom) continue;
            if (isNearRoundabout(r.x + r.w * 0.5, by)) continue;
            ctx.save();
            ctx.translate(r.x + 13 + laneW * 0.5, by);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText('BUS LANE', 0, 0);
            ctx.restore();
          }
        }
      }

      // 2. Double yellow no-parking kerb lines
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.74)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([42, 4, 28, 2]);
      if (isHoriz) {
        const yTop = r.y + 7;
        const yBot = r.y + r.h - 7;
        const xStart = Math.max(r.x + 10, left - 40);
        const xEnd = Math.min(r.x + r.w - 10, right + 40);
        ctx.beginPath();
        ctx.moveTo(xStart, yTop);
        ctx.lineTo(xEnd, yTop);
        ctx.moveTo(xStart, yTop + 4.5);
        ctx.lineTo(xEnd, yTop + 4.5);
        ctx.moveTo(xStart, yBot);
        ctx.lineTo(xEnd, yBot);
        ctx.moveTo(xStart, yBot - 4.5);
        ctx.lineTo(xEnd, yBot - 4.5);
        ctx.stroke();

        // Center white dashed divider (double solid for dual carriageway)
        const midY = r.y + r.h * 0.5;
        ctx.strokeStyle =
          r.kind === 'dual' ? 'rgba(241, 245, 249, 0.65)' : 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = r.kind === 'dual' ? 3 : 2.5;
        ctx.setLineDash(r.kind === 'dual' ? [] : [28, 22]);
        ctx.beginPath();
        ctx.moveTo(xStart, midY - (r.kind === 'dual' ? 3 : 0));
        ctx.lineTo(xEnd, midY - (r.kind === 'dual' ? 3 : 0));
        if (r.kind === 'dual') {
          ctx.moveTo(xStart, midY + 3);
          ctx.lineTo(xEnd, midY + 3);
        }
        ctx.stroke();

        // UK Left-Hand directional road arrows
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
        for (let ax = r.x + 160; ax < r.x + r.w - 140; ax += 420) {
          if (ax < left || ax > right) continue;
          if (isNearRoundabout(ax, midY)) continue;
          drawRoadArrow(ctx, ax, r.y + r.h * 0.31, 0);
          drawRoadArrow(ctx, ax + 110, r.y + r.h * 0.69, Math.PI);
        }
      } else {
        const xL = r.x + 7;
        const xR = r.x + r.w - 7;
        const yStart = Math.max(r.y + 10, top - 40);
        const yEnd = Math.min(r.y + r.h - 10, bottom + 40);
        ctx.beginPath();
        ctx.moveTo(xL, yStart);
        ctx.lineTo(xL, yEnd);
        ctx.moveTo(xL + 4.5, yStart);
        ctx.lineTo(xL + 4.5, yEnd);
        ctx.moveTo(xR, yStart);
        ctx.lineTo(xR, yEnd);
        ctx.moveTo(xR - 4.5, yStart);
        ctx.lineTo(xR - 4.5, yEnd);
        ctx.stroke();

        const midX = r.x + r.w * 0.5;
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([28, 22]);
        ctx.beginPath();
        ctx.moveTo(midX, yStart);
        ctx.lineTo(midX, yEnd);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
        for (let ay = r.y + 180; ay < r.y + r.h - 140; ay += 420) {
          if (ay < top || ay > bottom) continue;
          if (isNearRoundabout(midX, ay)) continue;
          drawRoadArrow(ctx, r.x + r.w * 0.31, ay, -Math.PI / 2);
          drawRoadArrow(ctx, r.x + r.w * 0.69, ay + 110, Math.PI / 2);
        }
      }
    }

    // Narrower British Residential Terraced Side Streets (dashed white parking bays & centerlines)
    if (r.kind === 'residential') {
      const isHoriz = r.w >= r.h;
      if (isHoriz && r.w > 200) {
        const xStart = Math.max(r.x + 12, left - 20);
        const xEnd = Math.min(r.x + r.w - 12, right + 20);
        // Subtle dashed white residents' permit parking bay lines along both kerbs
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(xStart, r.y + 24);
        ctx.lineTo(xEnd, r.y + 24);
        ctx.moveTo(xStart, r.y + r.h - 24);
        ctx.lineTo(xEnd, r.y + r.h - 24);
        ctx.stroke();

        // Give-way double dashed markings at T-junction mouths
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.65)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(r.x + 6, r.y + 6);
        ctx.lineTo(r.x + 6, r.y + r.h - 6);
        ctx.moveTo(r.x + 12, r.y + 6);
        ctx.lineTo(r.x + 12, r.y + r.h - 6);
        ctx.stroke();
        ctx.setLineDash([]);

        if (r.label) {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
          ctx.font = '700 18px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.label, r.x + r.w * 0.5, r.y + r.h * 0.5);
        }
      }
    }

    // Retail & Estate Car Park white parking bays (with enhanced SAINSBURIES Big Carpark layout!)
    if (r.kind === 'carpark' && r.w >= 260 && r.h >= 120) {
      ctx.setLineDash([]);
      if (r.label === 'SAINSBURIES CARPARK') {
        // Sainsburies Big Carpark: crisp aligned shopper bays, blue disabled bays, orange trolley boxes & aisle arrows
        const bayW = 66;
        const bayH = 66;
        const bayRows = [r.y + 40, r.y + 204, r.y + r.h - 270, r.y + r.h - 106];
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.62)';
        ctx.lineWidth = 2.2;
        for (let ri = 0; ri < bayRows.length; ri++) {
          const rowY = bayRows[ri];
          if (rowY + bayH < top || rowY > bottom) continue;
          const bayXs = [
            r.x + 79,
            r.x + 145,
            r.x + 211,
            r.x + 277,
            r.x + r.w - 343,
            r.x + r.w - 277,
            r.x + r.w - 211,
            r.x + r.w - 145,
          ];
          for (let ci = 0; ci < bayXs.length; ci++) {
            const bx = bayXs[ci];
            if (bx + bayW < left || bx > right) continue;
            // West-most bays closest to Sainsburies entrance marked as Blue Accessible Bays
            if (ci === 0 && (ri === 1 || ri === 2)) {
              ctx.fillStyle = 'rgba(37, 99, 235, 0.28)';
              ctx.fillRect(bx + 3, rowY + 3, bayW - 6, bayH - 6);
              ctx.strokeStyle = '#60a5fa';
              ctx.strokeRect(bx + 2, rowY + 2, bayW - 4, bayH - 4);
              ctx.strokeStyle = 'rgba(241, 245, 249, 0.62)';
            } else {
              ctx.beginPath();
              ctx.moveTo(bx, rowY);
              ctx.lineTo(bx, rowY + bayH);
              ctx.moveTo(bx + bayW, rowY);
              ctx.lineTo(bx + bayW, rowY + bayH);
              ctx.moveTo(bx, ri % 2 === 0 ? rowY : rowY + bayH);
              ctx.lineTo(bx + bayW, ri % 2 === 0 ? rowY : rowY + bayH);
              ctx.stroke();
            }
          }
        }
        // Central orange TROLLEY RETURN boxes
        const midX = r.x + r.w * 0.5;
        const midY = r.y + r.h * 0.5;
        for (const cx of [midX - 180, midX + 180]) {
          ctx.fillStyle = 'rgba(234, 88, 12, 0.22)';
          ctx.fillRect(cx - 38, midY - 18, 76, 36);
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx - 38, midY - 18, 76, 36);
          ctx.fillStyle = 'rgba(253, 186, 116, 0.78)';
          ctx.font = '800 8px ui-monospace, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('TROLLEYS', cx, midY + 12);
        }
        // Aisle directional arrows + orange/white SAINSBURIES CARPARK asphalt stencil
        ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
        drawRoadArrow(ctx, r.x + 160, r.y + 154, 0);
        drawRoadArrow(ctx, r.x + r.w - 160, r.y + r.h - 154, Math.PI);
        ctx.fillStyle = 'rgba(249, 115, 22, 0.34)';
        ctx.font = '900 22px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SAINSBURIES CARPARK', midX, midY - 46);
      } else {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.48)';
        ctx.lineWidth = 2;
        const bayW = 40;
        const bayH = Math.min(64, r.h * 0.42);
        const rows = r.h >= 500
          ? [r.y + 44, r.y + 215, r.y + r.h - 240, r.y + r.h - 96]
          : r.h >= 200
          ? [r.y + 20, r.y + r.h - bayH - 20]
          : [r.y + 12];
        for (const rowY of rows) {
          if (rowY + bayH < top || rowY > bottom) continue;
          for (let bx = r.x + 36; bx < r.x + r.w - 60; bx += bayW) {
            if (bx + bayW < left || bx > right) continue;
            ctx.beginPath();
            ctx.moveTo(bx, rowY);
            ctx.lineTo(bx, rowY + bayH);
            ctx.moveTo(bx, rowY);
            ctx.lineTo(bx + bayW, rowY);
            ctx.stroke();
          }
        }
        if (r.label) {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.15)';
          ctx.font = '700 24px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(r.label, r.x + r.w * 0.5, r.y + r.h * 0.5);
        }
      }
    }

    // Dirt rail siding wooden track scars
    if (r.kind === 'dirt') {
      ctx.setLineDash([12, 16]);
      ctx.strokeStyle = 'rgba(130, 118, 98, 0.18)';
      ctx.lineWidth = 3;
      const isH = r.w >= r.h;
      ctx.beginPath();
      if (isH) {
        ctx.moveTo(r.x, r.y + r.h * 0.35);
        ctx.lineTo(r.x + r.w, r.y + r.h * 0.35);
        ctx.moveTo(r.x, r.y + r.h * 0.65);
        ctx.lineTo(r.x + r.w, r.y + r.h * 0.65);
      } else {
        ctx.moveTo(r.x + r.w * 0.35, r.y);
        ctx.lineTo(r.x + r.w * 0.35, r.y + r.h);
        ctx.moveTo(r.x + r.w * 0.65, r.y);
        ctx.lineTo(r.x + r.w * 0.65, r.y + r.h);
      }
      ctx.stroke();
    }
      }
    }
  }

  // Weathered Road Grit Decals, Yellow Box Junctions, Speed Bumps & Zebra Crossings (O(1) spatial grid!)
  const beaconPulse = 0.65 + 0.35 * Math.sin(time * 5.2);
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cell = gridRow[col];

      // 1. Damp rain puddles, diesel oil stains & tar-sealed cracks
      for (let i = 0; i < cell.gritDecals.length; i++) {
        const d = cell.gritDecals[i];
        if (d.x + d.rx < left || d.x - d.rx > right || d.y + d.ry < top || d.y - d.ry > bottom) continue;
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);

        if (d.kind === 'puddle') {
          const pGrad = ctx.createRadialGradient(-d.rx * 0.15, -d.ry * 0.15, 2, 0, 0, d.rx);
          pGrad.addColorStop(0, d.reflectColor ?? 'rgba(245, 168, 66, 0.28)');
          pGrad.addColorStop(0.55, 'rgba(10, 15, 24, 0.56)');
          pGrad.addColorStop(1, 'rgba(10, 14, 20, 0)');
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2);
          ctx.fill();

          const shimmer = 0.16 + 0.1 * Math.sin(time * 2.8 + i * 1.9 + row);
          ctx.strokeStyle = `rgba(186, 230, 253, ${shimmer.toFixed(2)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(0, 0, d.rx * 0.72, d.ry * 0.68, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (d.kind === 'oil_stain') {
          const oGrad = ctx.createRadialGradient(0, 0, 3, 0, 0, d.rx);
          oGrad.addColorStop(0, 'rgba(5, 6, 9, 0.68)');
          oGrad.addColorStop(0.65, 'rgba(22, 32, 46, 0.36)');
          oGrad.addColorStop(0.85, 'rgba(88, 28, 135, 0.12)');
          oGrad.addColorStop(1, 'rgba(5, 6, 9, 0)');
          ctx.fillStyle = oGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(5, 7, 10, 0.78)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-d.rx, -d.ry * 0.3);
          ctx.lineTo(-d.rx * 0.35, d.ry * 0.4);
          ctx.lineTo(d.rx * 0.2, -d.ry * 0.2);
          ctx.lineTo(d.rx, d.ry * 0.3);
          ctx.moveTo(-d.rx * 0.35, d.ry * 0.4);
          ctx.lineTo(0, d.ry * 0.9);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. UK Yellow Criss-Cross Box Junctions
      ctx.setLineDash([]);
      for (let i = 0; i < cell.yellowBoxes.length; i++) {
        const yb = cell.yellowBoxes[i];
        if (yb.x + yb.w < left || yb.x > right || yb.y + yb.h < top || yb.y > bottom) continue;

        ctx.save();
        ctx.fillStyle = '#191d24';
        ctx.fillRect(yb.x, yb.y, yb.w, yb.h);
        ctx.beginPath();
        ctx.rect(yb.x, yb.y, yb.w, yb.h);
        ctx.clip();

        ctx.strokeStyle = 'rgba(234, 179, 8, 0.58)';
        ctx.lineWidth = 2.3;
        const step = 26;
        const span = yb.w + yb.h;
        ctx.beginPath();
        for (let d = -yb.h; d <= span; d += step) {
          ctx.moveTo(yb.x + d, yb.y);
          ctx.lineTo(yb.x + d - yb.h, yb.y + yb.h);
          ctx.moveTo(yb.x + d, yb.y);
          ctx.lineTo(yb.x + d + yb.h, yb.y + yb.h);
        }
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = 'rgba(234, 179, 8, 0.78)';
        ctx.lineWidth = 3;
        ctx.strokeRect(yb.x, yb.y, yb.w, yb.h);
      }

      // 3. Estate & Residential Speed Bumps
      for (let i = 0; i < cell.speedBumps.length; i++) {
        const sb = cell.speedBumps[i];
        if (sb.x + sb.w < left || sb.x > right || sb.y + sb.h < top || sb.y > bottom) continue;
        ctx.fillStyle = '#272c36';
        ctx.fillRect(sb.x, sb.y, sb.w, sb.h);
        ctx.fillStyle = 'rgba(234, 179, 8, 0.82)';
        if (sb.orientation === 'vertical') {
          for (let sy = sb.y + 4; sy < sb.y + sb.h - 6; sy += 16) {
            ctx.fillRect(sb.x + 2, sy, sb.w - 4, 8);
          }
        } else {
          for (let sx = sb.x + 4; sx < sb.x + sb.w - 6; sx += 16) {
            ctx.fillRect(sx, sb.y + 2, 8, sb.h - 4);
          }
        }
      }

      // 4. White Zig-Zag Zebra Crossings + Working UK Traffic Light Poles (Red/Amber/Green + Ped Walk Man!)
      for (let i = 0; i < cell.zebras.length; i++) {
        const z: ZebraCrossing = cell.zebras[i];
        if (z.x + z.w + 70 < left || z.x - 70 > right || z.y + z.h + 70 < top || z.y - 70 > bottom) {
          continue;
        }
        drawZebraCrossing(ctx, z, beaconPulse, time, camX, camY);
      }
    }
  }

  // Continuous white dashed centerlines & double yellow kerb lines underneath open Viaduct arches
  const vd = map.viaduct;
  if (vd.y + vd.h > top && vd.y < bottom) {
    for (const arch of vd.arches) {
      if (!arch.open || arch.x + arch.w < left || arch.x > right) continue;
      const midX = arch.x + arch.w * 0.5;
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.65)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([24, 16]);
      ctx.beginPath();
      ctx.moveTo(midX, vd.y - 12);
      ctx.lineTo(midX, vd.y + vd.h + 12);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(234, 179, 8, 0.68)';
      ctx.lineWidth = 2.1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(arch.x + 8, vd.y - 12);
      ctx.lineTo(arch.x + 8, vd.y + vd.h + 12);
      ctx.moveTo(arch.x + 13, vd.y - 12);
      ctx.lineTo(arch.x + 13, vd.y + vd.h + 12);
      ctx.moveTo(arch.x + arch.w - 8, vd.y - 12);
      ctx.lineTo(arch.x + arch.w - 8, vd.y + vd.h + 12);
      ctx.moveTo(arch.x + arch.w - 13, vd.y - 12);
      ctx.lineTo(arch.x + arch.w - 13, vd.y + vd.h + 12);
      ctx.stroke();
    }
  }

  // All Roundabout lane rings, clockwise UK arrows & cobbled islands
  for (const rb of map.roundabouts) {
    if (
      rb.cx + rb.outerRadius + 40 > left &&
      rb.cx - rb.outerRadius - 40 < right &&
      rb.cy + rb.outerRadius + 40 > top &&
      rb.cy - rb.outerRadius - 40 < bottom
    ) {
      // Mask any orthogonal kerb yellow lines / bus lane tints crossing the roundabout apron
      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, rb.outerRadius - 3, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1f26';
      ctx.fill();

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.58)';
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 18]);
      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, (rb.outerRadius + rb.innerRadius) * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.44)';
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        const rMid = (rb.outerRadius + rb.innerRadius) * 0.52;
        drawRoadArrow(
          ctx,
          rb.cx + Math.cos(a) * rMid,
          rb.cy + Math.sin(a) * rMid,
          a + Math.PI / 2
        );
      }

      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, rb.innerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#4a505c';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#6b7280';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, rb.innerRadius - 12, 0, Math.PI * 2);
      ctx.fillStyle = '#363b45';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(rb.cx, rb.cy, Math.max(20, rb.innerRadius * 0.34), 0, Math.PI * 2);
      ctx.fillStyle = '#253528';
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawRoadArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-18, -3.5);
  ctx.lineTo(4, -3.5);
  ctx.lineTo(4, -9.5);
  ctx.lineTo(20, 0);
  ctx.lineTo(4, 9.5);
  ctx.lineTo(4, 3.5);
  ctx.lineTo(-18, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawZebraCrossing(
  ctx: CanvasRenderingContext2D,
  z: ZebraCrossing,
  beaconPulse: number,
  time: number,
  camX: number,
  camY: number
): void {
  const tl = getTrafficLightState(time);
  const axis: 'ew' | 'ns' = z.orientation === 'horizontal' ? 'ew' : 'ns';
  const pedGreen = axis === 'ew' ? tl.pedCrossHorizontalGreen : tl.pedCrossVerticalGreen;
  // Road traffic perpendicular to pedestrian crossing:
  const carSignal = axis === 'ew' ? tl.nsVehicle : tl.ewVehicle;

  ctx.fillStyle = 'rgba(235, 240, 246, 0.82)';
  const stripeW = 12;
  const gap = 12;

  if (z.orientation === 'horizontal') {
    for (let x = z.x + 8; x < z.x + z.w - 8; x += stripeW + gap) {
      ctx.fillRect(x, z.y, stripeW, z.h);
    }
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 2.8;
    for (const edgeX of [z.x + 12, z.x + z.w * 0.5, z.x + z.w - 12]) {
      drawZigZag(ctx, edgeX, z.y - 5, edgeX, z.y - 34, 5.0);
      drawZigZag(ctx, edgeX, z.y + z.h + 5, edgeX, z.y + z.h + 34, 5.0);
    }
    drawTrafficLightPost(ctx, z.x - 10, z.y + z.h * 0.5, carSignal, pedGreen, beaconPulse, camX, camY);
    drawTrafficLightPost(ctx, z.x + z.w + 10, z.y + z.h * 0.5, carSignal, pedGreen, beaconPulse, camX, camY);
  } else {
    for (let y = z.y + 8; y < z.y + z.h - 8; y += stripeW + gap) {
      ctx.fillRect(z.x, y, z.w, stripeW);
    }
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 2.6;
    for (const edgeY of [z.y + 12, z.y + z.h * 0.5, z.y + z.h - 12]) {
      drawZigZag(ctx, z.x - 5, edgeY, z.x - 34, edgeY, 5.0);
      drawZigZag(ctx, z.x + z.w + 5, edgeY, z.x + z.w + 34, edgeY, 5.0);
    }
    drawTrafficLightPost(ctx, z.x + z.w * 0.5, z.y - 10, carSignal, pedGreen, beaconPulse, camX, camY);
    drawTrafficLightPost(ctx, z.x + z.w * 0.5, z.y + z.h + 10, carSignal, pedGreen, beaconPulse, camX, camY);
  }
}

function drawZigZag(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amp: number
): void {
  const segs = 4;
  const dx = (x2 - x1) / segs;
  const dy = (y2 - y1) / segs;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const px = -(y2 - y1) / len;
  const py = (x2 - x1) / len;

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    ctx.lineTo(x1 + dx * i + px * amp * dir, y1 + dy * i + py * amp * dir);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawTrafficLightPost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  carSignal: 'green' | 'amber' | 'red',
  pedGreen: boolean,
  pulse: number,
  camX: number,
  camY: number
): void {
  const top = projectRoofPoint(x, y, 28, camX, camY);

  // Soft ground shadow + steel pole
  ctx.fillStyle = 'rgba(3, 5, 9, 0.35)';
  ctx.beginPath();
  ctx.arc(x + 2, y + 2.5, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();

  // Yellow UK pedestrian pushbutton box partway up pole
  ctx.fillStyle = '#eab308';
  ctx.fillRect(x - 2.2, y - 4, 4.4, 5);

  // Black traffic light signal head housing at top
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(top.x - 4.5, top.y - 10, 9, 17);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(top.x - 4.5, top.y - 10, 9, 17);

  // Active car signal glow (Red / Amber / Green)
  const carColor =
    carSignal === 'red' ? '#ef4444' : carSignal === 'amber' ? '#f59e0b' : '#22c55e';
  const carY = carSignal === 'red' ? top.y - 7 : carSignal === 'amber' ? top.y - 2.5 : top.y + 2;

  ctx.fillStyle =
    carSignal === 'red'
      ? `rgba(239, 68, 68, ${0.26 * pulse})`
      : carSignal === 'amber'
      ? `rgba(245, 158, 11, ${0.28 * pulse})`
      : `rgba(34, 197, 94, ${0.24 * pulse})`;
  ctx.beginPath();
  ctx.arc(top.x, carY, 10, 0, Math.PI * 2);
  ctx.fill();

  // 3 stacked lenses
  ctx.fillStyle = carSignal === 'red' ? '#ef4444' : '#3f1d1d';
  ctx.beginPath();
  ctx.arc(top.x, top.y - 7, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = carSignal === 'amber' ? '#fbbf24' : '#3d2c12';
  ctx.beginPath();
  ctx.arc(top.x, top.y - 2.5, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = carSignal === 'green' ? '#4ade80' : '#143321';
  ctx.beginPath();
  ctx.arc(top.x, top.y + 2, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Crisp pedestrian Green/Red crossing indicator dot on base side
  ctx.fillStyle = pedGreen ? '#4ade80' : '#ef4444';
  ctx.beginPath();
  ctx.arc(top.x, top.y + 5.6, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Subtle colored splash onto kerb
  ctx.fillStyle = carColor;
  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * Draws all 10 glowing emerald-green Spray Lock-Up drive-in bays AND the glowing cyan
 * WHIPZ Showroom forecourt bay across Crow Heath (culled to viewport).
 */
export function drawSprayGarageBay(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  textures: ProceduralTextures,
  time: number,
  camX?: number,
  camY?: number,
  viewW?: number,
  viewH?: number
): void {
  const pulse = 0.72 + 0.28 * Math.sin(time * 4);
  const useCull =
    camX !== undefined && camY !== undefined && viewW !== undefined && viewH !== undefined;
  const left = useCull ? camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN : -Infinity;
  const right = useCull ? camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN : Infinity;
  const top = useCull ? camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN : -Infinity;
  const bottom = useCull ? camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN : Infinity;

  // 1. All 10 Green Spray Lock-Up Bays with animated green floor arrows
  for (const g of map.sprayGarages) {
    if (g.x + g.w + 150 < left || g.x - 150 > right || g.y + g.h + 150 < top || g.y - 150 > bottom) {
      continue;
    }

    ctx.save();
    ctx.globalAlpha = pulse * 0.92;
    ctx.drawImage(textures.emeraldGlow, g.entryX - 220, g.entryY - 220, 440, 440);
    ctx.restore();

    ctx.fillStyle = '#14201c';
    ctx.fillRect(g.x, g.y, g.w, g.h);

    ctx.strokeStyle = `rgba(34, 197, 94, ${0.78 * pulse})`;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = -time * 26;
    ctx.strokeRect(g.x + 6, g.y + 6, g.w - 12, g.h - 12);
    ctx.setLineDash([]);

    ctx.fillStyle = `rgba(110, 231, 183, ${0.9 * pulse})`;
    ctx.font = '800 20px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPRAY SHOP', g.entryX, g.entryY - 14);
    ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(167, 243, 208, 0.86)';
    ctx.fillText(g.name.toUpperCase(), g.entryX, g.entryY + 2);
    ctx.font = '700 8.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(167, 243, 208, 0.72)';
    ctx.fillText('BANK CASH · REPAIR · CLEAR HEAT', g.entryX, g.entryY + 15);

    // Animated twin green floor entry arrows pulsing into the Spray Lock-Up
    for (let k = 0; k < 2; k++) {
      const wave = ((time * 1.9 + k * 0.5) % 1);
      const cy = g.y + g.h - 10 - wave * 34;
      const alpha = Math.sin(wave * Math.PI) * 0.88;
      ctx.strokeStyle = `rgba(52, 211, 153, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(g.entryX - 24, cy + 9);
      ctx.lineTo(g.entryX, cy - 6);
      ctx.lineTo(g.entryX + 24, cy + 9);
      ctx.stroke();
    }
  }

  // 2. Physical WHIPZ Car Dealership Showroom Forecourt Bay (Cyan Glow & Animated Arrows)
  const sr = map.whipzShowroom;
  if (
    sr &&
    sr.x + sr.w + 180 >= left &&
    sr.x - 180 <= right &&
    sr.y + sr.h + 180 >= top &&
    sr.y - 180 <= bottom
  ) {
    ctx.save();
    ctx.globalAlpha = pulse * 0.94;
    ctx.drawImage(textures.cyanGlow, sr.entryX - 240, sr.entryY - 240, 480, 480);
    ctx.restore();

    ctx.fillStyle = '#101d28';
    ctx.fillRect(sr.x, sr.y, sr.w, sr.h);

    ctx.strokeStyle = `rgba(56, 189, 248, ${0.82 * pulse})`;
    ctx.lineWidth = 3.6;
    ctx.setLineDash([18, 10]);
    ctx.lineDashOffset = -time * 28;
    ctx.strokeRect(sr.x + 6, sr.y + 6, sr.w - 12, sr.h - 12);
    ctx.setLineDash([]);

    ctx.fillStyle = `rgba(125, 211, 252, ${0.95 * pulse})`;
    ctx.font = '800 22px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WHIPZ SHOWROOM', sr.entryX, sr.entryY - 12);
    ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(186, 230, 253, 0.88)';
    ctx.fillText('DRIVE IN TO BUY & SWAP 15 MOTORS', sr.entryX, sr.entryY + 5);

    for (let k = 0; k < 2; k++) {
      const wave = ((time * 1.9 + k * 0.5) % 1);
      const cy = sr.y + sr.h - 10 - wave * 34;
      const alpha = Math.sin(wave * Math.PI) * 0.9;
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(sr.entryX - 24, cy + 9);
      ctx.lineTo(sr.entryX, cy - 6);
      ctx.lineTo(sr.entryX + 24, cy + 9);
      ctx.stroke();
    }
  }

  // 3. Crow Heath Police Station Custody Entrance Yard
  const ps = map.policeStation;
  if (
    ps &&
    ps.x + ps.w + 180 >= left &&
    ps.x - 180 <= right &&
    ps.y + ps.h + 180 >= top &&
    ps.y - 180 <= bottom
  ) {
    ctx.save();
    ctx.globalAlpha = pulse * 0.62;
    ctx.drawImage(textures.cyanGlow, ps.custodyDoorX - 130, ps.custodyDoorY - 130, 260, 260);
    ctx.restore();

    ctx.strokeStyle = 'rgba(59, 130, 246, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(ps.custodyDoorX - 68, ps.custodyDoorY - 10, 136, 56);
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(147, 197, 253, 0.88)';
    ctx.font = '800 13px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CUSTODY ENTRANCE', ps.custodyDoorX, ps.custodyDoorY + 14);
    ctx.font = '700 8px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(191, 219, 254, 0.75)';
    ctx.fillText('METROPOLITAN POLICE · CROW HEATH', ps.custodyDoorX, ps.custodyDoorY + 28);
  }

  // 4. Viaduct Blades Knife Shop ("VIADUCT BLADES — WEAPONS") Cyan Doorway Ring
  const bs = map.bladeShop;
  if (
    bs &&
    bs.doorX + 180 >= left &&
    bs.doorX - 180 <= right &&
    bs.doorY + 180 >= top &&
    bs.doorY - 180 <= bottom
  ) {
    const rPulse = 0.65 + 0.35 * Math.sin(time * 5.0);
    ctx.save();
    ctx.globalAlpha = rPulse * 0.72;
    ctx.drawImage(textures.cyanGlow, bs.doorX - 110, bs.doorY - 110, 220, 220);
    ctx.globalAlpha = 1;

    ctx.fillStyle = `rgba(6, 182, 212, ${(0.22 * rPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(bs.doorX, bs.doorY, bs.radius + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(34, 211, 238, ${(0.94 * rPulse).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -time * 20;
    ctx.beginPath();
    ctx.arc(bs.doorX, bs.doorY, bs.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(6, 20, 30, 0.94)';
    ctx.fillRect(bs.doorX - 88, bs.doorY - 11, 176, 22);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bs.doorX - 88, bs.doorY - 11, 176, 22);

    ctx.fillStyle = '#ecfeff';
    ctx.font = '900 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VIADUCT BLADES — WEAPONS', bs.doorX, bs.doorY + 0.5);
    ctx.restore();
  }

  // 5. Devon's Safe House (Glowing Cyan Doorway Ring + Marked Car-Preserving Driveway Bay)
  const sh = map.safeHouse;
  if (
    sh &&
    sh.doorX + 240 >= left &&
    sh.doorX - 240 <= right &&
    sh.doorY + 240 >= top &&
    sh.doorY - 240 <= bottom
  ) {
    const bPulse = 0.68 + 0.32 * Math.sin(time * 4.4);
    ctx.save();
    ctx.globalAlpha = bPulse * 0.82;
    ctx.drawImage(textures.cyanGlow, sh.doorX - 150, sh.doorY - 150, 300, 300);
    ctx.restore();

    // Marked driveway bay outside Flat 4B that preserves Devon's active car
    ctx.save();
    ctx.fillStyle = 'rgba(12, 26, 44, 0.72)';
    ctx.fillRect(sh.drivewayX, sh.drivewayY, sh.drivewayW, sh.drivewayH);
    ctx.strokeStyle = `rgba(34, 211, 238, ${(0.82 * bPulse).toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(sh.drivewayX + 4, sh.drivewayY + 4, sh.drivewayW - 8, sh.drivewayH - 8);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.82)';
    ctx.font = '800 11px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAFE HOUSE DRIVEWAY', sh.drivewayX + sh.drivewayW * 0.5, sh.drivewayY + sh.drivewayH * 0.5 + 4);

    // Glowing Cyan front doorway ring
    ctx.fillStyle = `rgba(6, 182, 212, ${(0.24 * bPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sh.doorX, sh.doorY, sh.radius + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(34, 211, 238, ${(0.96 * bPulse).toFixed(2)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(sh.doorX, sh.doorY, sh.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(6, 20, 30, 0.94)';
    ctx.fillRect(sh.doorX - 72, sh.doorY - 11, 144, 22);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sh.doorX - 72, sh.doorY - 11, 144, 22);

    ctx.fillStyle = '#ecfeff';
    ctx.font = '900 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SAFE HOUSE — ENTER', sh.doorX, sh.doorY + 0.5);
    ctx.restore();
  }

  // 6. Southgate Crop House (Safe Zero-Heat Indoor Grow House — Pulsing Emerald Doorway Ring)
  const gh = map.growHouse;
  if (
    gh &&
    gh.doorX + 240 >= left &&
    gh.doorX - 240 <= right &&
    gh.doorY + 240 >= top &&
    gh.doorY - 240 <= bottom
  ) {
    const gPulse = 0.72 + 0.28 * Math.sin(time * 4.2);
    ctx.save();
    ctx.globalAlpha = gPulse * 0.85;
    ctx.drawImage(textures.emeraldGlow, gh.doorX - 155, gh.doorY - 155, 310, 310);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = `rgba(16, 185, 129, ${(0.22 * gPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(gh.doorX, gh.doorY, gh.radius + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(52, 211, 153, ${(0.95 * gPulse).toFixed(2)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(gh.doorX, gh.doorY, gh.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ecfdf5';
    ctx.font = '900 13px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CROP HOUSE', gh.doorX, gh.doorY - 3);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '700 8px ui-monospace, Menlo, monospace';
    ctx.fillText('SAFE GROW · 0★ HEAT', gh.doorX, gh.doorY + 10);
    ctx.restore();
  }

  // 7. Hidden Ironworks Underground Armourer Shipping Container Doorway Ring
  const ac = map.armourerContainer;
  if (
    ac &&
    ac.doorX + 200 >= left &&
    ac.doorX - 200 <= right &&
    ac.doorY + 200 >= top &&
    ac.doorY - 200 <= bottom
  ) {
    const aPulse = 0.65 + 0.35 * Math.sin(time * 4.8);
    ctx.save();
    ctx.fillStyle = `rgba(245, 158, 11, ${(0.16 * aPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(ac.doorX, ac.doorY, ac.radius + 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(245, 158, 11, ${(0.88 * aPulse).toFixed(2)})`;
    ctx.lineWidth = 2.8;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -time * 16;
    ctx.beginPath();
    ctx.arc(ac.doorX, ac.doorY, ac.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fde68a';
    ctx.font = '900 12px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CONTAINER 09', ac.doorX, ac.doorY - 3);
    ctx.fillStyle = '#fcd34d';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('ARMOURER · ON FOOT', ac.doorX, ac.doorY + 9);
    ctx.restore();
  }

  // 8. Dirty Crow Heath London Underground Station Entrance (roundel, tiled stairwell, stains, overflowing bin & flickering fluorescent light)
  const ug = map.undergroundStation;
  if (
    ug &&
    ug.x + ug.w + 180 >= left &&
    ug.x - 180 <= right &&
    ug.y + ug.h + 180 >= top &&
    ug.y - 180 <= bottom
  ) {
    ctx.save();
    // Weathered damp concrete apron & dark rain stains around the stairwell
    ctx.fillStyle = '#333842';
    ctx.fillRect(ug.x - 12, ug.y - 8, ug.w + 24, ug.h + 30);
    ctx.fillStyle = 'rgba(15, 20, 26, 0.45)';
    ctx.beginPath();
    ctx.ellipse(ug.x + 28, ug.y + ug.h + 6, 36, 12, 0.15, 0, Math.PI * 2);
    ctx.ellipse(ug.x + ug.w - 30, ug.y + ug.h + 10, 28, 10, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Tiled descending stairwell pit
    const stairX = ug.x + 14;
    const stairY = ug.y + 10;
    const stairW = ug.w - 28;
    const stairH = ug.h - 14;
    ctx.fillStyle = '#141920';
    ctx.fillRect(stairX, stairY, stairW, stairH);
    // Grimy cream/grey ceramic subway wall tiles & steps
    for (let s = 0; s < 6; s++) {
      const sy = stairY + s * (stairH / 6);
      ctx.fillStyle = s % 2 === 0 ? '#475569' : '#334155';
      ctx.fillRect(stairX + 4, sy, stairW - 8, stairH / 6 - 1.5);
      // Yellow safety step nosing strip
      ctx.fillStyle = 'rgba(250, 204, 21, 0.48)';
      ctx.fillRect(stairX + 4, sy + stairH / 6 - 3, stairW - 8, 1.5);
    }
    // Stainless steel descent handrails + side tiled parapet walls
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(stairX, stairY, stairW, stairH);
    ctx.beginPath();
    ctx.moveTo(stairX + stairW * 0.5, stairY + 2);
    ctx.lineTo(stairX + stairW * 0.5, stairY + stairH);
    ctx.stroke();

    // Flickering fluorescent entrance strip light (erratic buzzing cold-white glow)
    const flicker =
      Math.sin(time * 37) * Math.sin(time * 13) > -0.35 ? 0.72 + 0.25 * Math.sin(time * 9) : 0.14;
    ctx.fillStyle = `rgba(224, 242, 254, ${flicker.toFixed(2)})`;
    ctx.fillRect(stairX + 18, stairY + 3, stairW - 36, 4);
    ctx.fillStyle = `rgba(186, 230, 253, ${(flicker * 0.26).toFixed(2)})`;
    ctx.fillRect(stairX + 4, stairY + 6, stairW - 8, 28);

    // Overflowing London council bin right beside the station stairwell + scattered pavement litter
    const binX = ug.x + ug.w + 4;
    const binY = ug.y + ug.h - 4;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(binX - 7, binY - 7, 14, 14);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(binX - 7, binY - 7, 14, 14);
    // Overflowing takeaway wrappers, cans & newspapers
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(binX - 5, binY - 5, 6, 4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(binX + 1, binY - 3, 4, 3);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(ug.x - 4, ug.y + ug.h + 8, 6, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ug.x + 42, ug.y + ug.h + 14, 4, 2.5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ug.x + ug.w - 22, ug.y + ug.h + 12, 3.5, 2.5);

    // Classic Red-and-Blue London Underground Roundel Signpost!
    const rx = ug.x + ug.w * 0.5;
    const ry = ug.y - 2;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(rx, ry, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(rx, ry, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(rx - 20, ry - 4.2, 40, 8.4);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 6px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UNDERGROUND', rx, ry + 0.5);
    ctx.restore();
  }

  // 9. High Street Orange-and-Maroon SAINSBURY'S LOCAL Cyan Playable Supermarket Doorway
  const slDoor = map.sainsburysLocalDoor;
  if (
    slDoor &&
    slDoor.x + 180 >= left &&
    slDoor.x - 180 <= right &&
    slDoor.y + 180 >= top &&
    slDoor.y - 180 <= bottom
  ) {
    const slPulse = 0.65 + 0.35 * Math.sin(time * 4.5);
    ctx.save();
    ctx.globalAlpha = 0.72 * slPulse;
    ctx.drawImage(textures.cyanGlow, slDoor.x - 62, slDoor.y - 62, 124, 124);
    ctx.globalAlpha = 1;

    ctx.fillStyle = `rgba(6, 182, 212, ${(0.22 + 0.14 * slPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(slDoor.x, slDoor.y, 24 + slPulse * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.arc(slDoor.x, slDoor.y, 24 + slPulse * 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(slDoor.x - 54, slDoor.y - 34, 108, 17);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(slDoor.x - 54, slDoor.y - 34, 108, 17);
    ctx.fillStyle = '#fb923c';
    ctx.font = '900 10px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("SAINSBURY'S LOCAL", slDoor.x, slDoor.y - 25.5);

    ctx.fillStyle = 'rgba(6, 20, 30, 0.94)';
    ctx.fillRect(slDoor.x - 86, slDoor.y - 10, 172, 20);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(slDoor.x - 86, slDoor.y - 10, 172, 20);
    ctx.fillStyle = '#ecfeff';
    ctx.font = '900 9.5px ui-monospace, Menlo, monospace';
    ctx.fillText('SUPERMARKET — ENTER / ROB', slDoor.x, slDoor.y + 0.5);
    ctx.restore();
  }

  // 10. High Street Blue-and-Black "JD" Streetwear Store Cyan Playable Doorway
  const jd = map.jdStore;
  if (
    jd &&
    jd.doorX + 200 >= left &&
    jd.doorX - 200 <= right &&
    jd.doorY + 200 >= top &&
    jd.doorY - 200 <= bottom
  ) {
    const jdPulse = 0.65 + 0.35 * Math.sin(time * 4.7 + 1.2);
    ctx.save();
    ctx.globalAlpha = 0.78 * jdPulse;
    ctx.drawImage(textures.cyanGlow, jd.doorX - 68, jd.doorY - 68, 136, 136);
    ctx.globalAlpha = 1;

    // Blue-and-black JD pavement entrance canopy & glowing glass reflection
    ctx.fillStyle = '#05080f';
    ctx.fillRect(jd.doorX - 66, jd.doorY - 46, 132, 24);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0;
    ctx.strokeRect(jd.doorX - 66, jd.doorY - 46, 132, 24);

    // Signature JD blue-and-black circular/badge fascia emblem
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(jd.doorX - 42, jd.doorY - 34, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JD', jd.doorX - 42, jd.doorY - 33.5);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 10.5px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.fillText('JD STREETWEAR', jd.doorX + 12, jd.doorY - 33.5);

    // Glowing Cyan entrance ring
    ctx.fillStyle = `rgba(6, 182, 212, ${(0.22 + 0.14 * jdPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(jd.doorX, jd.doorY, 24 + jdPulse * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.arc(jd.doorX, jd.doorY, 24 + jdPulse * 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(5, 16, 28, 0.94)';
    ctx.fillRect(jd.doorX - 84, jd.doorY - 10, 168, 20);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(jd.doorX - 84, jd.doorY - 10, 168, 20);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '900 9.5px ui-monospace, Menlo, monospace';
    ctx.fillText('JD — TRACKSUITS & PUFFERS', jd.doorX, jd.doorY + 0.5);
    ctx.restore();
  }
}

/**
 * Draws crisp glowing overhead neon signage above all 10 Spray Lock-Ups ("SPRAY SHOP")
 * and the physical WHIPZ Showroom ("WHIPZ SHOWROOM") so landmarks read cleanly at speed.
 */
export function drawOverheadLocationSigns(
  ctx: CanvasRenderingContext2D,
  map: MapData,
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
  const pulse = 0.82 + 0.18 * Math.sin(time * 4.5);

  ctx.save();
  // Overhead green "SPRAY SHOP" neon sign at every Spray Lock-Up
  for (const g of map.sprayGarages) {
    if (g.x + g.w + 140 < left || g.x - 140 > right || g.y + g.h + 140 < top || g.y - 140 > bottom) {
      continue;
    }
    const p = projectRoofPoint(g.entryX, g.y + 8, 56, camX, camY);
    ctx.globalAlpha = pulse * 0.72;
    ctx.drawImage(textures.emeraldGlow, p.x - 110, p.y - 52, 220, 104);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(7, 15, 13, 0.92)';
    ctx.fillRect(p.x - 74, p.y - 14, 148, 28);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 74, p.y - 14, 148, 28);

    // Mini spray-can badge
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(p.x - 63, p.y - 6, 8, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(p.x - 61, p.y - 9, 4, 3);

    ctx.fillStyle = '#86efac';
    ctx.font = '900 13px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPRAY SHOP', p.x + 8, p.y + 0.5);
  }

  // Overhead cyan "WHIPZ SHOWROOM" neon fascia
  const sr = map.whipzShowroom;
  if (
    sr &&
    sr.x + sr.w + 160 >= left &&
    sr.x - 160 <= right &&
    sr.y + sr.h + 160 >= top &&
    sr.y - 160 <= bottom
  ) {
    // Position cleanly at the south curb entry arch so it never overlaps the showroom building fascia
    const p = projectRoofPoint(sr.entryX, sr.y + sr.h - 12, 30, camX, camY);
    ctx.globalAlpha = pulse * 0.85;
    ctx.drawImage(textures.cyanGlow, p.x - 135, p.y - 58, 270, 116);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(7, 16, 26, 0.94)';
    ctx.fillRect(p.x - 92, p.y - 16, 184, 32);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(p.x - 92, p.y - 16, 184, 32);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '900 15px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WHIPZ SHOWROOM', p.x, p.y - 2);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('10 SOUTH LONDON MOTORS', p.x, p.y + 9.5);
  }

  // Overhead blue "CROW HEATH POLICE STATION" sign
  const ps = map.policeStation;
  if (
    ps &&
    ps.x + ps.w + 180 >= left &&
    ps.x - 180 <= right &&
    ps.y + ps.h + 180 >= top &&
    ps.y - 180 <= bottom
  ) {
    const p = projectRoofPoint(ps.custodyDoorX, ps.custodyDoorY - 12, 42, camX, camY);
    ctx.fillStyle = 'rgba(11, 22, 48, 0.94)';
    ctx.fillRect(p.x - 108, p.y - 16, 216, 32);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(p.x - 108, p.y - 16, 216, 32);

    // Blue police lamp badge on left
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(p.x - 93, p.y, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eff6ff';
    ctx.font = '900 14px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CROW HEATH POLICE STATION', p.x + 6, p.y - 2.5);
    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('CUSTODY SUITE & MET CARRIERS', p.x + 6, p.y + 9);
  }

  // Overhead cyan "VIADUCT BLADES — WEAPONS" sign in Viaduct Arch 13
  const bs = map.bladeShop;
  if (
    bs &&
    bs.doorX + 180 >= left &&
    bs.doorX - 180 <= right &&
    bs.doorY + 180 >= top &&
    bs.doorY - 180 <= bottom
  ) {
    const p = projectRoofPoint(bs.doorX, bs.doorY - 26, 38, camX, camY);
    ctx.fillStyle = 'rgba(6, 20, 30, 0.94)';
    ctx.fillRect(p.x - 104, p.y - 16, 208, 32);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(p.x - 104, p.y - 16, 208, 32);

    ctx.fillStyle = '#ecfeff';
    ctx.font = '900 14px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VIADUCT BLADES — WEAPONS', p.x, p.y - 2.5);
    ctx.fillStyle = '#67e8f9';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('MACHETES & BLADES · ARCH 13', p.x, p.y + 9);
  }

  // Overhead sky-blue "DEVON'S SAFE HOUSE" sign at Crow Heath Towers base
  const sh = map.safeHouse;
  if (
    sh &&
    sh.doorX + 180 >= left &&
    sh.doorX - 180 <= right &&
    sh.doorY + 180 >= top &&
    sh.doorY - 180 <= bottom
  ) {
    const p = projectRoofPoint(sh.doorX, sh.doorY - 22, 44, camX, camY);
    ctx.globalAlpha = pulse * 0.78;
    ctx.drawImage(textures.cyanGlow, p.x - 120, p.y - 48, 240, 96);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(8, 22, 38, 0.94)';
    ctx.fillRect(p.x - 94, p.y - 16, 188, 32);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(p.x - 94, p.y - 16, 188, 32);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = '900 14px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText("DEVON'S SAFE HOUSE", p.x, p.y - 2.5);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('WEAPON LOCKER · REST · KEVLAR', p.x, p.y + 9);
  }

  // Overhead emerald "SOUTHGATE CROP HOUSE" sign in Southgate Sidings
  const gh = map.growHouse;
  if (
    gh &&
    gh.doorX + 220 >= left &&
    gh.doorX - 220 <= right &&
    gh.doorY + 220 >= top &&
    gh.doorY - 220 <= bottom
  ) {
    const p = projectRoofPoint(gh.doorX, gh.doorY - 24, 48, camX, camY);
    ctx.globalAlpha = pulse * 0.8;
    ctx.drawImage(textures.emeraldGlow, p.x - 130, p.y - 52, 260, 104);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(7, 22, 15, 0.94)';
    ctx.fillRect(p.x - 104, p.y - 16, 208, 32);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(p.x - 104, p.y - 16, 208, 32);

    ctx.fillStyle = '#bbf7d0';
    ctx.font = '900 14px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SOUTHGATE CROP HOUSE', p.x, p.y - 2.5);
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('INDOOR GROW & SELL · 0★ SAFE', p.x, p.y + 9);
  }

  // Overhead gritty stencil sign above hidden Ironworks Underground Armourer container
  const ac = map.armourerContainer;
  if (
    ac &&
    ac.doorX + 200 >= left &&
    ac.doorX - 200 <= right &&
    ac.doorY + 200 >= top &&
    ac.doorY - 200 <= bottom
  ) {
    const p = projectRoofPoint(ac.x + ac.w * 0.5, ac.y + ac.h * 0.5, 58, camX, camY);
    ctx.fillStyle = 'rgba(18, 16, 12, 0.94)';
    ctx.fillRect(p.x - 102, p.y - 16, 204, 32);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 102, p.y - 16, 204, 32);

    ctx.fillStyle = '#fde68a';
    ctx.font = '900 13.5px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UNDERGROUND ARMOURER', p.x, p.y - 2.5);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('IRONWORKS CONTAINER 09 · BLACK MARKET', p.x, p.y + 9);
  }

  // Overhead signature orange "SAINSBURIES SUPERSTORE" sign
  const sm = map.supermarket;
  if (
    sm &&
    sm.x + sm.w + 260 >= left &&
    sm.x - 220 <= right &&
    sm.y + sm.h + 220 >= top &&
    sm.y - 220 <= bottom
  ) {
    const p = projectRoofPoint(sm.entryX + 20, sm.entryY - 58, 52, camX, camY);
    ctx.globalAlpha = pulse * 0.78;
    ctx.drawImage(textures.amberGlow, p.x - 140, p.y - 54, 280, 108);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(28, 12, 5, 0.95)';
    ctx.fillRect(p.x - 106, p.y - 17, 212, 34);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(p.x - 106, p.y - 17, 212, 34);

    ctx.fillStyle = '#f97316';
    ctx.fillRect(p.x - 106, p.y - 17, 212, 4);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SAINSBURIES SUPERSTORE', p.x, p.y - 1.5);
    ctx.fillStyle = '#fdba74';
    ctx.font = '700 7.5px ui-monospace, Menlo, monospace';
    ctx.fillText('OPEN 24H · BIG CARPARK OPPOSITE', p.x, p.y + 10);
  }
  ctx.restore();
}

export type ShopfrontCondition =
  | 'closed_shutter'
  | 'smashed_windows'
  | 'boarded_wood'
  | 'open_intact';

const GRAFFITI_TAGS = [
  'SE15',
  'CROW',
  'B-BLK',
  'LDN',
  'SE25',
  'ENDS',
  'SW9',
  '196',
  'RAW',
  'CH',
  'KINGS',
  'DREZ',
  'NO FEDS',
  '999',
];

const GRAFFITI_FILLS = [
  '#d4d8e0', // weathered chrome silver
  '#b91c1c', // matte crimson aerosol
  '#ca8a04', // faded spray ochre
  '#0e7490', // dusty spray teal
  '#e5e7eb', // flat spray white
  '#c2410c', // rust spray orange
  '#4d7c0f', // muted olive spray
  '#6d28d9', // deep spray plum
];

/**
 * Deterministic positive integer hash for any building so graffiti, shutters,
 * smashed glass, and boarded-up plywood never flicker between frames.
 */
export function hashBuildingSeed(b: Pick<Building, 'id' | 'x' | 'y'>): number {
  let h = (Math.floor(b.x) * 73856093) ^ (Math.floor(b.y) * 19349663);
  for (let i = 0; i < b.id.length; i++) {
    h = ((h << 5) - h + b.id.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Returns true for every wall in Crow Heath EXCEPT residential terraced houses (`brick_terrace`).
 * Council estates, shops, lock-ups, bin sheds, industrial units, and containers all get spray paint!
 */
export function shouldBuildingHaveWallGraffiti(b: Pick<Building, 'style'>): boolean {
  return b.style !== 'brick_terrace';
}

/**
 * Deterministically assigns High Street shopfront condition:
 * - 50% closed corrugated metal roller shutters (with spray-paint tags)
 * - 20% smashed / cracked shopfront glass windows
 * - 20% weathered timber / plywood boards replacing the shop windows
 * - 10% intact lit open shopfronts
 */
export function getShopfrontCondition(
  b: Pick<Building, 'id' | 'x' | 'y' | 'style'>
): ShopfrontCondition {
  if (b.style !== 'highstreet_shop') return 'open_intact';
  const bucket = hashBuildingSeed(b) % 10;
  if (bucket % 2 === 0) return 'closed_shutter';
  if (bucket === 1 || bucket === 3) return 'smashed_windows';
  if (bucket === 5 || bucket === 7) return 'boarded_wood';
  return 'open_intact';
}

/**
 * Draws authentic South London spray-paint tags & throw-ups affine-projected flush onto
 * the 2.5D perspective brick wall quad (strictly ground-level, clipped to masonry, with
 * gravity drips and subtle brick-course bleed-through so paint looks physically bonded to the wall).
 */
function drawWallGraffitiOnQuad(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  b: Building,
  side: 'north' | 'south' | 'east' | 'west',
  lerp: (u: number, v: number) => { x: number; y: number }
): void {
  const edgeLen = Math.hypot(bx - ax, by - ay);
  const wallH = Math.hypot(dx - ax, dy - ay);
  // Skip walls viewed nearly edge-on so spray paint never smears into thin slivers
  if (edgeLen < 34 || wallH < 10) return;

  const sideSeed =
    side === 'south' ? 11 : side === 'north' ? 23 : side === 'east' ? 37 : 53;
  const seed = hashBuildingSeed(b) + sideSeed * 131;
  const isEstate =
    b.style === 'balcony_estate' ||
    b.style === 'brutalist_estate' ||
    b.style === 'brick_estate' ||
    b.style === 'safe_house';
  const isCivic = b.style === 'hospital' || b.style === 'police_station';
  const isShopFront = b.style === 'highstreet_shop' && (b.frontSide === side || b.sign?.side === side);
  const shopCond = isShopFront ? getShopfrontCondition(b) : 'open_intact';

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.lineTo(dx, dy);
  ctx.closePath();
  ctx.clip();

  // Determine wall-reading orientation so tags always read left-to-right on the building face
  const rawAng = Math.atan2(by - ay, bx - ax);
  const flipU = rawAng > Math.PI * 0.5 || rawAng < -Math.PI * 0.5;

  // Ground-level piece density scaled naturally by wall length (restrained & authentic)
  const maxPieces = isCivic ? 1 : isEstate ? 3 : 2;
  const pieceCount = Math.max(1, Math.min(maxPieces, Math.floor(edgeLen / 105) + 1));

  const drawWallBondedSpray = (uCenter: number, vCenter: number, pieceSeed: number) => {
    const uSpan = Math.min(0.28, Math.max(0.08, 44 / edgeLen));
    const vSpan = Math.min(0.24, Math.max(0.07, 13 / wallH));
    const u0 = Math.max(0.04, Math.min(0.96 - uSpan, uCenter - uSpan * 0.5));
    const u1 = u0 + uSpan;
    const vTop = Math.min(0.32, vCenter + vSpan * 0.5);
    const vBot = Math.max(0.02, vCenter - vSpan * 0.5);

    const pLeft = lerp(flipU ? u1 : u0, (vTop + vBot) * 0.5);
    const pRight = lerp(flipU ? u0 : u1, (vTop + vBot) * 0.5);
    const pMidTop = lerp((u0 + u1) * 0.5, vTop);
    const pMidBot = lerp((u0 + u1) * 0.5, vBot);

    const localW = Math.hypot(pRight.x - pLeft.x, pRight.y - pLeft.y);
    const localH = Math.hypot(pMidBot.x - pMidTop.x, pMidBot.y - pMidTop.y);
    if (localW < 18 || localH < 6) return;

    // Affine basis locking local X along brick courses and local Y straight down the wall face
    const ux = (pRight.x - pLeft.x) / 64;
    const uy = (pRight.y - pLeft.y) / 64;
    const vx = (pMidBot.x - pMidTop.x) / 22;
    const vy = (pMidBot.y - pMidTop.y) / 22;
    const ox = (pLeft.x + pRight.x) * 0.5;
    const oy = (pLeft.y + pRight.y) * 0.5;

    const fillCol = GRAFFITI_FILLS[pieceSeed % GRAFFITI_FILLS.length];
    const outlineCol = (pieceSeed & 1) === 0 ? '#0c0d10' : '#18181b';
    const accentCol = GRAFFITI_FILLS[(pieceSeed + 3) % GRAFFITI_FILLS.length];
    const tag = GRAFFITI_TAGS[pieceSeed % GRAFFITI_TAGS.length];

    ctx.save();
    ctx.transform(ux, uy, vx, vy, ox, oy);

    // 1. Subtle weathered overspray shadow dusting directly behind strokes (never a solid circle)
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = outlineCol;
    ctx.beginPath();
    ctx.ellipse(0, 1, 29, 8.5, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // 2. Handstyle spray-can underline & quick tag flick
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, 6.5);
    ctx.quadraticCurveTo(0, 9.5, 25, 5.2);
    ctx.stroke();

    // 3. Thin vertical aerosol gravity drips running strictly down the brick face (+Y)
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = fillCol;
    ctx.lineWidth = 1.05;
    const dripXs = [-16, -3, 12];
    for (let d = 0; d < dripXs.length; d++) {
      const dripLen = 4.5 + (((pieceSeed + d * 11) % 4) * 2.0);
      ctx.beginPath();
      ctx.moveTo(dripXs[d], 3.5);
      ctx.lineTo(dripXs[d], 3.5 + dripLen);
      ctx.stroke();
    }

    // 4. Layered fat-cap spray lettering (matte dark keyline + weathered aerosol fill)
    ctx.font = 'italic 900 16px Impact, "DIN Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = outlineCol;
    ctx.strokeText(tag, 0, 0);
    ctx.globalAlpha = 0.76;
    ctx.fillStyle = fillCol;
    ctx.fillText(tag, 0, 0);

    // 5. Subtle dry-brick mortar lines bleeding over the paint so it sits IN the wall texture
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = '#141210';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-28, -4.5);
    ctx.lineTo(28, -4.5);
    ctx.moveTo(-28, 1.5);
    ctx.lineTo(28, 1.5);
    ctx.moveTo(-28, 7.2);
    ctx.lineTo(28, 7.2);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < pieceCount; i++) {
    const pSeed = seed + i * 97;
    const baseU = (i + 0.5) / pieceCount;
    const jitterU = ((pSeed % 13) - 6) / 100;
    const u = Math.max(0.14, Math.min(0.86, baseU + jitterU));
    // Strictly human-height ground-level wall band (0.09..0.22) so paint stays anchored at street level
    const v =
      isShopFront && shopCond === 'open_intact'
        ? 0.08
        : isShopFront && (shopCond === 'closed_shutter' || shopCond === 'boarded_wood')
        ? 0.13 + ((pSeed % 3) * 0.015)
        : 0.12 + ((pSeed % 5) * 0.016);
    drawWallBondedSpray(u, v, pSeed);
  }

  // Subtle handstyle scrawl slash along lower masonry on estates & lock-ups
  if (isEstate || b.style === 'garages_en_bloc' || b.style === 'bin_shed' || b.style === 'industrial_shed') {
    const sSeed = seed + 419;
    const uA = 0.12 + ((sSeed % 5) * 0.11);
    const uB = Math.min(0.9, uA + 0.14);
    const pA = lerp(uA, 0.06);
    const pM = lerp((uA + uB) * 0.5, 0.1);
    const pB = lerp(uB, 0.07);
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = GRAFFITI_FILLS[(sSeed + 2) % GRAFFITI_FILLS.length];
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.quadraticCurveTo(pM.x, pM.y, pB.x, pB.y);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws glowing 2.5D Brixton/Peckham shopfront fascia signboards mounted cleanly onto
 * the extruded shopfront lintel (between the ground-floor glazed shopfront & upper-story flats!).
 */
export function drawShopfrontSign(
  ctx: CanvasRenderingContext2D,
  b: Building,
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  time: number
): void {
  if (!b.sign) return;
  const s = b.sign;
  // Realistic subtle fluorescent / neon tube flicker on takeaways & off-licences
  const hash = Math.sin(b.x * 0.017 + b.y * 0.011);
  const microDip =
    hash > 0.25 && Math.sin(time * 19 + b.x) > 0.94 ? 0.55 : 1.0;
  const flicker = (0.93 + 0.07 * Math.sin(time * 8.5 + b.x * 0.03)) * microDip;

  // Mount fascia signboard cleanly at 1st-floor shopfront lintel (~29% of 3-story building height)
  // so glowing shop windows sit below and 2 full stories of Victorian brick flats rise above!
  const fasciaH = Math.min(34, b.height * 0.29);

  ctx.save();

  let sx = b.x + b.w * 0.5;
  let sy = b.y + b.h;
  let sw = Math.min(b.w - 10, 236);
  const sh = 18;
  let rot = 0;

  if (s.side === 'south') {
    const p = projectRoofPoint(b.x + b.w * 0.5, b.y + b.h, fasciaH, camX, camY);
    sx = p.x;
    sy = p.y;
  } else if (s.side === 'north') {
    const p = projectRoofPoint(b.x + b.w * 0.5, b.y, b.height * 0.28, camX, camY);
    sx = p.x;
    sy = p.y - 2;
  } else if (s.side === 'east') {
    const p = projectRoofPoint(b.x + b.w, b.y + b.h * 0.5, fasciaH, camX, camY);
    sx = p.x;
    sy = p.y;
    sw = Math.min(b.h - 14, 210);
    rot = Math.PI / 2;
  } else {
    const p = projectRoofPoint(b.x, b.y + b.h * 0.5, fasciaH, camX, camY);
    sx = p.x;
    sy = p.y;
    sw = Math.min(b.h - 14, 210);
    rot = -Math.PI / 2;
  }

  ctx.translate(sx, sy);
  ctx.rotate(rot);

  // Colored neon/fluorescent light spill onto the damp wet pavement & puddles below
  const spillY = s.side === 'north' ? -26 : 28;
  const stamp =
    s.bgColor.startsWith('#be') || s.bgColor.startsWith('#86') || s.bgColor.startsWith('#6b') || s.bgColor.startsWith('#9d')
      ? textures.magentaGlow
      : s.bgColor.startsWith('#05') || s.bgColor.startsWith('#15') || s.bgColor.startsWith('#0f') || s.bgColor.startsWith('#04') || s.bgColor.startsWith('#11')
      ? textures.emeraldGlow
      : s.bgColor.startsWith('#1d') || s.bgColor.startsWith('#1e') || s.bgColor.startsWith('#03')
      ? textures.blueGlow
      : s.bgColor.startsWith('#ea') || s.bgColor.startsWith('#ca') || s.bgColor.startsWith('#b4') || s.bgColor.startsWith('#d9') || s.bgColor.startsWith('#a1') || s.bgColor.startsWith('#92')
      ? textures.amberGlow
      : textures.redGlow;
  const isClosedShop = getShopfrontCondition(b) === 'closed_shutter';
  ctx.globalAlpha = isClosedShop ? 0.2 : flicker * 0.96;
  ctx.drawImage(stamp, -sw * 0.84, spillY - 52, sw * 1.68, 104);
  ctx.globalAlpha = 1;

  // 2.5D Recessed Illuminated Shop Fascia Signbox with metallic casing & bevel
  const signH = s.category === 'supermarket' ? 24 : 21;
  ctx.fillStyle = '#090b0f';
  ctx.beginPath();
  ctx.roundRect(-sw / 2 - 2.5, -signH / 2 - 2.5, sw + 5, signH + 5, 3);
  ctx.fill();

  // Brushed aluminium outer bezel
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-sw / 2 - 1.8, -signH / 2 - 1.8, sw + 3.6, signH + 3.6);

  // Main illuminated acrylic fascia panel
  ctx.fillStyle = s.bgColor;
  ctx.fillRect(-sw / 2, -signH / 2, sw, signH);

  // Glossy top-half fluorescent backlit sheen + subtle bottom accent rule
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(-sw / 2, -signH / 2, sw, signH * 0.42);
  ctx.fillStyle = s.glowColor ?? s.textColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(-sw / 2, signH / 2 - 2.2, sw, 2.2);
  ctx.globalAlpha = 1;

  if (s.borderColor) {
    ctx.strokeStyle = s.borderColor;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-sw / 2 + 1.2, -signH / 2 + 1.2, sw - 2.4, signH - 2.4);
  }

  // Left-side Category Emblem Medallion for crisp visual identity
  const hasEmblem = !!s.category && sw >= 100;
  if (hasEmblem) {
    const ex = -sw / 2 + 12;
    ctx.fillStyle = 'rgba(9, 11, 16, 0.55)';
    ctx.beginPath();
    ctx.arc(ex, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = s.textColor;
    if (s.category === 'meat_shop') {
      // Butcher's cleaver / halal star crest
      ctx.fillRect(ex - 4, -3.2, 6, 4.2);
      ctx.fillRect(ex + 2, -0.8, 3, 2);
    } else if (s.category === 'chicken_shop') {
      // Drumstick emblem
      ctx.beginPath();
      ctx.arc(ex - 1.2, -0.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(ex + 1, -1, 3.8, 2);
    } else if (s.category === 'pawn_gold') {
      // Gold diamond / crown
      ctx.beginPath();
      ctx.moveTo(ex, -4.5);
      ctx.lineTo(ex + 4, 0);
      ctx.lineTo(ex, 4.5);
      ctx.lineTo(ex - 4, 0);
      ctx.closePath();
      ctx.fill();
    } else if (s.category === 'betting_shop') {
      ctx.beginPath();
      ctx.moveTo(ex - 3.5, 3.5);
      ctx.lineTo(ex, -4);
      ctx.lineTo(ex + 3.5, 3.5);
      ctx.closePath();
      ctx.fill();
    } else if (s.category === 'newsagent_barber') {
      // Barber pole / news stripes
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ex - 3, -4, 2, 8);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(ex - 1, -4, 2, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ex + 1, -4, 2, 8);
    } else if (s.category === 'supermarket') {
      ctx.font = '900 10px "DIN Condensed", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', ex, 0.5);
    } else {
      // Grocer basket
      ctx.fillRect(ex - 3.8, -1.5, 7.6, 4.8);
      ctx.strokeStyle = s.textColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ex, -1.5, 2.6, Math.PI, 0);
      ctx.stroke();
    }
  }

  // Right-side glowing badge pill tag (HALAL / 24H / WINGS / FRESH / GOLD / BET)
  const hasBadge = !!s.badgeText && sw >= 112;
  if (hasBadge) {
    const bw = Math.min(34, s.badgeText!.length * 5.2 + 8);
    const bx = sw / 2 - bw - 4;
    ctx.fillStyle = 'rgba(9, 11, 16, 0.72)';
    ctx.beginPath();
    ctx.roundRect(bx, -6.5, bw, 13, 2);
    ctx.fill();
    ctx.strokeStyle = s.textColor;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = s.textColor;
    ctx.font = '800 6.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.badgeText!, bx + bw * 0.5, 0.5);
  }

  const textOffsetX = hasEmblem && !hasBadge ? 7 : hasEmblem && hasBadge ? -6 : 0;
  const maxTextW = Math.max(40, sw - (hasEmblem ? 26 : 12) - (hasBadge ? 38 : 0));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font =
    s.category === 'supermarket'
      ? '900 15px "DIN Condensed", "Arial Narrow", Impact, sans-serif'
      : '900 12.5px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
  // Crisp dark letter drop shadow for legibility
  ctx.fillStyle = 'rgba(5, 7, 12, 0.78)';
  ctx.fillText(s.text, textOffsetX + 1, (s.subtext ? -3 : 0.5) + 1, maxTextW);
  ctx.fillStyle = s.textColor;
  ctx.fillText(s.text, textOffsetX, s.subtext ? -3 : 0.5, maxTextW);

  if (s.subtext) {
    ctx.font = '700 6.8px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillText(s.subtext, textOffsetX, 5.8, maxTextW);
  }

  ctx.restore();
}

/**
 * Draws a rich 2.5D South London building:
 * - Victorian High Street Parades (lit shopfronts, striped projecting awnings, brick upper floors with
 *   white-framed sash windows, pitched dark-grey slate roofs with central ridge & brick chimneys!)
 * - Conjoined Rows of 10-16 British Terraced Houses (alternating yellow-stock/red brick, bay windows,
 *   party walls, pitched slate roofs, chimney stacks with terracotta pots!)
 * - Crow Heath Towers (brutalist concrete point-blocks, repeating window grids, ground canopies,
 *   2.5D rooftop lift-motor housing & tall steel comms antennas with blinking beacons!)
 * - Coldharbour Walk-Ups (1960s/70s 4-story deck-access balconies, protruding glass stairwell towers,
 *   flat tar roofs with galvanized water tanks, and corrugated metal garages-en-bloc!)
 * - Rye Lane Brick Estate (interlocking red-brick low-rise blocks with pitched roofs & concrete lintels!)
 */
/**
 * Draws a true 2.5D South London Church (St. Jude's Victorian Gothic Stone Parish Church
 * or Grace Tabernacle Historic Red-Brick & Portland-Stone Chapel) with:
 * - Cruciform floorplan (main nave + protruding north/south transept wings + front entrance porch)
 * - Long directional pointed steeple & cruciform ground shadow
 * - Extruded dressed limestone / Victorian red-brick walls with stone buttresses & quoins
 * - Glowing pointed Gothic arched stained-glass lancet windows & circular tracery rose windows
 * - Recessed arched oak double doors (with classical stone portico columns for Grace Tabernacle)
 * - True 3D intersecting cruciform pitched slate roofs with gable stone copings & ridge cresting
 * - Soaring 2.5D crenellated bell tower (clock face + louvered belfry arches) + steep pointed
 *   church spire tapering skyward to a gleaming 3D golden cross!
 */
export function drawChurchBuilding25D(
  ctx: CanvasRenderingContext2D,
  b: Building,
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  time: number,
  atmosphere?: AtmosphereState
): void {
  const isParish = b.style === 'parish_church';
  const x0 = b.x;
  const y0 = b.y;
  const x1 = b.x + b.w;
  const y1 = b.y + b.h;
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const windowGlow = atmosphere ? 0.34 + atmosphere.streetLightStrength * 0.66 : 0.76;

  // Cruciform nave + protruding north/south transept footprint (distinct '+' silhouette, NOT a box!)
  const naveInsetY = 22;
  const nx0 = x0;
  const nx1 = x1;
  const ny0 = y0 + naveInsetY;
  const ny1 = y1 - naveInsetY;

  const tranHalfW = 44;
  const tx0 = cx - tranHalfW;
  const tx1 = cx + tranHalfW;
  const ty0 = y0;
  const ty1 = y1;

  const eaveH = b.height; // ~68–70
  const ridgeH = eaveH + 42; // ~110–112 (steep dramatic pitched church roof!)

  // Bell tower + soaring pointed steeple spire placement
  // St. Jude's: classic West/NW Gothic stone bell tower; Grace Tabernacle: prominent South-West/Front steeple tower
  const towerSize = isParish ? 48 : 44;
  const twCx = isParish ? x0 + 36 : x0 + 38;
  const twCy = isParish ? cy - 2 : ny1 - 12;
  const twX0 = twCx - towerSize * 0.5;
  const twX1 = twCx + towerSize * 0.5;
  const twY0 = twCy - towerSize * 0.5;
  const twY1 = twCy + towerSize * 0.5;
  const towerH = isParish ? 148 : 138;
  const spireTipH = isParish ? 268 : 244;

  // Palette per church archetype
  const wallLight = isParish ? '#dad3c4' : '#9c4336';
  const wallMid = isParish ? '#c4bca9' : '#823428';
  const wallDark = isParish ? '#968d7b' : '#5e231b';
  const stoneTrim = isParish ? '#ece7da' : '#f1e7d0';
  const stoneShadow = isParish ? '#8a8170' : '#bfb39b';
  const slateSun = isParish ? '#4b5c72' : '#3b4a5e';
  const slateShade = isParish ? '#253244' : '#1e293b';
  const slateDeep = '#151e2c';
  const spireSun = isParish ? '#556982' : '#435369';
  const spireShade = isParish ? '#1d2838' : '#172030';
  const stainedPalette = isParish
    ? ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#6366f1']
    : ['#f59e0b', '#a855f7', '#ef4444', '#38bdf8', '#eab308'];

  const P = (wx: number, wy: number, h: number) => projectRoofPoint(wx, wy, h, camX, camY);

  const fillPoly = (pts: Array<{ x: number; y: number }>, fill: string | CanvasPattern) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  const strokePoly = (
    pts: Array<{ x: number; y: number }>,
    stroke: string,
    lineWidth = 1.4,
    closed = true
  ) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (closed) ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  // Helper: draw a pointed Gothic arched stained-glass lancet window projected in 2.5D on a wall plane
  const drawGothicLancet = (
    baseX: number,
    baseY: number,
    dirX: number,
    dirY: number,
    halfW: number,
    hBottom: number,
    hSpring: number,
    hApex: number,
    glassColor: string
  ) => {
    const bl = P(baseX - dirX * halfW, baseY - dirY * halfW, hBottom);
    const br = P(baseX + dirX * halfW, baseY + dirY * halfW, hBottom);
    const sl = P(baseX - dirX * halfW, baseY - dirY * halfW, hSpring);
    const sr = P(baseX + dirX * halfW, baseY + dirY * halfW, hSpring);
    const apex = P(baseX, baseY, hApex);
    const midB = P(baseX, baseY, hBottom);
    const midS = P(baseX, baseY, (hBottom + hSpring) * 0.52);

    // Recessed Gothic stone arch frame
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y);
    ctx.lineTo(sl.x, sl.y);
    ctx.quadraticCurveTo((sl.x + apex.x) * 0.5 - (sr.x - sl.x) * 0.08, (sl.y + apex.y) * 0.5, apex.x, apex.y);
    ctx.quadraticCurveTo((sr.x + apex.x) * 0.5 + (sr.x - sl.x) * 0.08, (sr.y + apex.y) * 0.5, sr.x, sr.y);
    ctx.lineTo(br.x, br.y);
    ctx.closePath();

    // Rich jewel-toned stained glass gradient
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.72 + windowGlow * 0.28;
    const g = ctx.createLinearGradient(midB.x, midB.y, apex.x, apex.y);
    g.addColorStop(0, glassColor);
    g.addColorStop(0.55, '#fde047');
    g.addColorStop(1, glassColor);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    // Gothic lead stone mullions & sill
    ctx.strokeStyle = stoneTrim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midB.x, midB.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.moveTo(sl.x, sl.y);
    ctx.lineTo(sr.x, sr.y);
    ctx.moveTo((bl.x + sl.x) * 0.5, (bl.y + sl.y) * 0.5);
    ctx.lineTo((br.x + sr.x) * 0.5, (br.y + sr.y) * 0.5);
    ctx.stroke();

    // Soft exterior stained-glass candlelight glow halo at dusk/night
    if (windowGlow > 0.45) {
      ctx.globalAlpha = (windowGlow - 0.35) * 0.28;
      ctx.fillStyle = glassColor;
      ctx.beginPath();
      ctx.arc(midS.x, midS.y, Math.max(6, halfW * 1.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  // Helper: draw an ornate circular Gothic stained-glass Rose Window at (wx, wy, h)
  const drawRoseWindow = (wx: number, wy: number, h: number, radius: number) => {
    const c = P(wx, wy, h);
    ctx.save();
    // Outer stone hood moulding
    ctx.fillStyle = stoneTrim;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius + 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // 8 radiant stained-glass petals
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2;
      const a1 = ((k + 1) / 8) * Math.PI * 2;
      ctx.fillStyle = stainedPalette[k % stainedPalette.length];
      ctx.globalAlpha = 0.78 + windowGlow * 0.22;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.arc(c.x, c.y, radius - 1.2, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Radial Gothic stone tracery spokes & central gold boss
    ctx.strokeStyle = stoneTrim;
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(a) * radius, c.y + Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Helper: draw a crisp 3D standing cross finial on a gable peak or spire apex
  const drawStandingCross = (
    wx: number,
    wy: number,
    baseH: number,
    crossH: number,
    armHalfW: number,
    color: string,
    glow: boolean
  ) => {
    const bot = P(wx, wy, baseH);
    const top = P(wx, wy, baseH + crossH);
    const barC = P(wx, wy, baseH + crossH * 0.68);
    const barL = { x: barC.x - armHalfW, y: barC.y };
    const barR = { x: barC.x + armHalfW, y: barC.y };

    ctx.save();
    if (glow) {
      const pulse = 0.75 + Math.sin(time * 2.4) * 0.25;
      const rad = ctx.createRadialGradient(barC.x, barC.y, 1, barC.x, barC.y, armHalfW * 2.6);
      rad.addColorStop(0, `rgba(254, 240, 138, ${(0.58 * pulse).toFixed(2)})`);
      rad.addColorStop(0.5, `rgba(250, 204, 21, ${(0.24 * pulse).toFixed(2)})`);
      rad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(barC.x, barC.y, armHalfW * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crisp dark silhouette backing so cross reads sharply against any sky/roof
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(bot.x, bot.y);
    ctx.lineTo(top.x, top.y);
    ctx.moveTo(barL.x, barL.y);
    ctx.lineTo(barR.x, barR.y);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(bot.x, bot.y);
    ctx.lineTo(top.x, top.y);
    ctx.moveTo(barL.x, barL.y);
    ctx.lineTo(barR.x, barR.y);
    ctx.stroke();
    ctx.restore();
  };

  ctx.save();

  // ==================== 1. CRUCIFORM GROUND PLINTH & LONG POINTED STEEPLE SHADOW ====================
  const shDirX = atmosphere ? atmosphere.shadowDirX : 0.44;
  const shDirY = atmosphere ? atmosphere.shadowDirY : 0.56;
  const shNx = eaveH * shDirX;
  const shNy = eaveH * shDirY;
  const shSpireX = spireTipH * shDirX * 0.92;
  const shSpireY = spireTipH * shDirY * 0.92;

  ctx.fillStyle = 'rgba(3, 6, 12, 0.34)';
  // Nave shadow
  fillPoly(
    [
      { x: nx1, y: ny0 },
      { x: nx1 + shNx, y: ny0 + shNy },
      { x: nx1 + shNx, y: ny1 + shNy },
      { x: nx0 + shNx, y: ny1 + shNy },
      { x: nx0, y: ny1 },
    ],
    'rgba(3, 6, 12, 0.32)'
  );
  // Transept shadow
  fillPoly(
    [
      { x: tx1, y: ty0 },
      { x: tx1 + shNx, y: ty0 + shNy },
      { x: tx1 + shNx, y: ty1 + shNy },
      { x: tx0 + shNx, y: ty1 + shNy },
      { x: tx0, y: ty1 },
    ],
    'rgba(3, 6, 12, 0.30)'
  );
  // Dramatic pointed triangular church steeple shadow!
  fillPoly(
    [
      { x: twX0, y: twY1 },
      { x: twX1, y: twY0 },
      { x: twCx + shSpireX, y: twCy + shSpireY },
    ],
    'rgba(2, 5, 11, 0.34)'
  );

  // Raised York-stone churchyard base plinth following the cruciform footprint
  ctx.fillStyle = isParish ? '#948d7e' : '#7c7468';
  ctx.fillRect(nx0 - 5, ny0 - 5, nx1 - nx0 + 10, ny1 - ny0 + 10);
  ctx.fillRect(tx0 - 5, ty0 - 5, tx1 - tx0 + 10, ty1 - ty0 + 10);
  ctx.fillStyle = isParish ? '#b8b0a0' : '#a8a095';
  ctx.fillRect(nx0 - 2, ny0 - 2, nx1 - nx0 + 4, ny1 - ny0 + 4);
  ctx.fillRect(tx0 - 2, ty0 - 2, tx1 - tx0 + 4, ty1 - ty0 + 4);

  // ==================== 2. EXTRUDED 2.5D CHURCH WALLS (NAVE + TRANSEPTS) ====================
  const nBL = { x: nx0, y: ny1 };
  const nBR = { x: nx1, y: ny1 };
  const nTL = { x: nx0, y: ny0 };
  const nTR = { x: nx1, y: ny0 };
  const nrBL = P(nx0, ny1, eaveH);
  const nrBR = P(nx1, ny1, eaveH);
  const nrTL = P(nx0, ny0, eaveH);
  const nrTR = P(nx1, ny0, eaveH);
  const nRidgeW = P(nx0, cy, ridgeH);
  const nRidgeE = P(nx1, cy, ridgeH);
  const centerRidge = P(cx, cy, ridgeH);

  const tBL = { x: tx0, y: ty1 };
  const tBR = { x: tx1, y: ty1 };
  const tTL = { x: tx0, y: ty0 };
  const tTR = { x: tx1, y: ty0 };
  const trBL = P(tx0, ty1, eaveH);
  const trBR = P(tx1, ty1, eaveH);
  const trTL = P(tx0, ty0, eaveH);
  const trTR = P(tx1, ty0, eaveH);
  const tRidgeN = P(cx, ty0, ridgeH);
  const tRidgeS = P(cx, ty1, ridgeH);

  // Helper to paint subtle stone coursing or Victorian brick texture onto a wall quad
  const paintMasonryQuad = (
    quad: Array<{ x: number; y: number }>,
    baseColor: string,
    shadeAlpha: number,
    withBrickPattern: boolean
  ) => {
    fillPoly(quad, baseColor);
    if (withBrickPattern && !isParish && textures.redBrick) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      for (let i = 1; i < quad.length; i++) ctx.lineTo(quad[i].x, quad[i].y);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = textures.redBrick;
      ctx.fill();
      ctx.restore();
    }
    if (shadeAlpha > 0) {
      fillPoly(quad, `rgba(10, 14, 24, ${shadeAlpha.toFixed(2)})`);
    }
    strokePoly(quad, 'rgba(20, 24, 34, 0.35)', 1);
  };

  // Back/North walls (drawn first for painter's order)
  paintMasonryQuad([nTL, nTR, nrTR, nrTL], wallDark, 0.22, true);
  paintMasonryQuad([tTL, tTR, trTR, trTL], wallMid, 0.14, true);
  // North transept triangular gable wall
  paintMasonryQuad([trTL, trTR, tRidgeN], wallMid, 0.12, true);

  // East walls (right side — shaded)
  paintMasonryQuad([nTR, nBR, nrBR, nrTR], wallDark, 0.18, true);
  paintMasonryQuad([nrTR, nrBR, nRidgeE], wallDark, 0.15, true); // East nave gable triangle
  paintMasonryQuad([tTR, tBR, trBR, trTR], wallDark, 0.18, true);

  // West walls (left side — sunlit!)
  paintMasonryQuad([nTL, nBL, nrBL, nrTL], wallLight, 0.04, true);
  paintMasonryQuad([nrTL, nrBL, nRidgeW], wallLight, 0.02, true); // West nave gable triangle
  paintMasonryQuad([tTL, tBL, trBL, trTL], wallLight, 0.05, true);

  // East nave gable stained-glass lancet triple window (visible when viewed from East)
  if (camX > nx1 - 80) {
    drawGothicLancet(nx1, cy - 22, 0, 1, 7, 16, 42, 54, stainedPalette[0]);
    drawGothicLancet(nx1, cy, 0, 1, 9, 14, 48, 64, stainedPalette[2]);
    drawGothicLancet(nx1, cy + 22, 0, 1, 7, 16, 42, 54, stainedPalette[1]);
  }
  // West nave stained-glass lancet (visible when viewed from West)
  drawGothicLancet(nx0, cy + 16, 0, 1, 8, 16, 44, 58, stainedPalette[0]);

  // South Nave Wall (prominently visible in 2.5D!)
  paintMasonryQuad([nBL, nBR, nrBR, nrBL], wallMid, 0.06, true);

  // Horizontal dressed stone ashlar coursing lines & stone plinth belt along the South Nave Wall
  for (const ch of [12, 26, 40, 54]) {
    const a = P(nx0, ny1, ch);
    const d = P(nx1, ny1, ch);
    ctx.strokeStyle = isParish ? 'rgba(90, 82, 68, 0.25)' : 'rgba(241, 231, 208, 0.16)';
    ctx.lineWidth = ch === 12 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
  }

  // Projecting vertical Gothic stone buttresses flanking the South Nave bays!
  const buttressXs = [nx0 + 18, nx0 + 68, nx1 - 68, nx1 - 18];
  for (const bx of buttressXs) {
    if (bx > tx0 - 8 && bx < tx1 + 8) continue;
    const bL0 = { x: bx - 4, y: ny1 + 3 };
    const bR0 = { x: bx + 4, y: ny1 + 3 };
    const bL1 = P(bx - 3.2, ny1 + 1.5, eaveH - 4);
    const bR1 = P(bx + 3.2, ny1 + 1.5, eaveH - 4);
    fillPoly([bL0, bR0, bR1, bL1], stoneTrim);
    strokePoly([bL0, bR0, bR1, bL1], stoneShadow, 1);
  }

  // Glowing Gothic arched stained-glass lancet windows on Left & Right South Nave wings
  drawGothicLancet(nx0 + 44, ny1, 1, 0, 10, 16, 44, 58, stainedPalette[0]);
  drawGothicLancet(nx1 - 44, ny1, 1, 0, 10, 16, 44, 58, stainedPalette[1]);
  if (!isParish) {
    // Extra bright sanctuary lancets for Grace Tabernacle's wide High Street facade
    drawGothicLancet(nx0 + 74, ny1, 1, 0, 8, 18, 44, 56, stainedPalette[2]);
    drawGothicLancet(nx1 - 74, ny1, 1, 0, 8, 18, 44, 56, stainedPalette[3]);
  }

  // ==================== 3. TRUE 3D CRUCIFORM PITCHED SLATE ROOFS ====================
  // North-slope of main Nave (lit slate)
  fillPoly([nrTL, nrTR, nRidgeE, nRidgeW], slateSun);
  // South-slope of main Nave (deep shaded slate)
  fillPoly([nrBL, nrBR, nRidgeE, nRidgeW], slateShade);

  // Subtle horizontal slate shingle texture rows across both nave roof slopes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let s = 1; s <= 4; s++) {
    const frac = s / 5;
    const hRow = eaveH + (ridgeH - eaveH) * frac;
    const yNorth = ny0 + (cy - ny0) * frac;
    const ySouth = ny1 - (ny1 - cy) * frac;
    const rnL = P(nx0 + 4, yNorth, hRow);
    const rnR = P(nx1 - 4, yNorth, hRow);
    ctx.beginPath();
    ctx.moveTo(rnL.x, rnL.y);
    ctx.lineTo(rnR.x, rnR.y);
    ctx.stroke();
    const rsL = P(nx0 + 4, ySouth, hRow);
    const rsR = P(nx1 - 4, ySouth, hRow);
    ctx.beginPath();
    ctx.moveTo(rsL.x, rsL.y);
    ctx.lineTo(rsR.x, rsR.y);
    ctx.stroke();
  }

  // Intersecting North-South Transept Pitched Roof (forms unmistakable 3D '+' cross roof!)
  // West slope of Transept (sunlit!)
  fillPoly([trTL, trBL, tRidgeS, tRidgeN], slateSun);
  // East slope of Transept (shaded!)
  fillPoly([trTR, trBR, tRidgeS, tRidgeN], slateShade);

  // Subtle slate lines on Transept slopes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let s = 1; s <= 3; s++) {
    const frac = s / 4;
    const hRow = eaveH + (ridgeH - eaveH) * frac;
    const xW = tx0 + (cx - tx0) * frac;
    const xE = tx1 - (tx1 - cx) * frac;
    const rwN = P(xW, ty0 + 4, hRow);
    const rwS = P(xW, ty1 - 4, hRow);
    ctx.beginPath();
    ctx.moveTo(rwN.x, rwN.y);
    ctx.lineTo(rwS.x, rwS.y);
    ctx.stroke();
    const reN = P(xE, ty0 + 4, hRow);
    const reS = P(xE, ty1 - 4, hRow);
    ctx.beginPath();
    ctx.moveTo(reN.x, reN.y);
    ctx.lineTo(reS.x, reS.y);
    ctx.stroke();
  }

  // Lead-capped main & cross ridge beams with decorative ridge cresting
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(nRidgeW.x, nRidgeW.y);
  ctx.lineTo(nRidgeE.x, nRidgeE.y);
  ctx.moveTo(tRidgeN.x, tRidgeN.y);
  ctx.lineTo(tRidgeS.x, tRidgeS.y);
  ctx.stroke();

  // ==================== 4. PROTRUDING SOUTH TRANSEPT GABLE, ARCHED DOORS & ROSE WINDOW ====================
  // Drawn cleanly in front of the transept roof slopes so the triangular gable & Rose Window pop with zero occlusion!
  paintMasonryQuad([tBL, tBR, trBR, trBL], wallLight, 0.03, true);
  // Triangular stone/brick gable peak above the South Transept wall
  paintMasonryQuad([trBL, trBR, tRidgeS], wallLight, 0.02, true);
  // Stone cornice stringcourse across the gable base
  ctx.strokeStyle = stoneTrim;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(trBL.x, trBL.y);
  ctx.lineTo(trBR.x, trBR.y);
  ctx.stroke();

  // Cream Portland-stone corner quoins on the protruding transept edges
  for (let qh = 6; qh < eaveH - 6; qh += 12) {
    const qL = P(tx0, ty1, qh);
    const qL2 = P(tx0 + 6, ty1, qh + 6);
    ctx.fillStyle = stoneTrim;
    ctx.fillRect(qL.x - 1, qL2.y, 6, 5);
    const qR = P(tx1 - 6, ty1, qh);
    const qR2 = P(tx1, ty1, qh + 6);
    ctx.fillRect(qR.x, qR2.y, 6, 5);
  }

  // Pointed Gothic Arched Oak Double Doors on South Transept (main High Street entrance for Grace Tabernacle,
  // grand south sanctuary doors for St. Jude's!)
  const doorHalfW = isParish ? 14 : 18;
  const dBL = { x: cx - doorHalfW, y: ty1 };
  const dBR = { x: cx + doorHalfW, y: ty1 };
  const dSL = P(cx - doorHalfW, ty1, 24);
  const dSR = P(cx + doorHalfW, ty1, 24);
  const dApex = P(cx, ty1, 38);

  // Outer carved stone Gothic doorway arch surround
  ctx.beginPath();
  ctx.moveTo(dBL.x - 4, dBL.y);
  ctx.lineTo(dSL.x - 4, dSL.y);
  ctx.quadraticCurveTo(dSL.x - 2, dApex.y - 2, dApex.x, dApex.y - 5);
  ctx.quadraticCurveTo(dSR.x + 2, dApex.y - 2, dSR.x + 4, dSR.y);
  ctx.lineTo(dBR.x + 4, dBR.y);
  ctx.closePath();
  ctx.fillStyle = stoneTrim;
  ctx.fill();
  ctx.strokeStyle = stoneShadow;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Recessed timber oak double doors (with warm welcoming candlelight seam!)
  ctx.beginPath();
  ctx.moveTo(dBL.x, dBL.y);
  ctx.lineTo(dSL.x, dSL.y);
  ctx.quadraticCurveTo(dSL.x + 1, dApex.y + 1, dApex.x, dApex.y);
  ctx.quadraticCurveTo(dSR.x - 1, dApex.y + 1, dSR.x, dSR.y);
  ctx.lineTo(dBR.x, dBR.y);
  ctx.closePath();
  ctx.fillStyle = isParish ? '#451a03' : '#581c1c';
  ctx.fill();
  // Warm sanctuary golden light glowing through arched fanlight & open door seam
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = isParish ? 1.4 : 2.4;
  ctx.beginPath();
  ctx.moveTo(cx, ty1);
  ctx.lineTo(dApex.x, dApex.y + 3);
  ctx.stroke();

  // Grace Tabernacle: Classical white Portland-stone entrance portico columns & triangular pediment!
  if (!isParish) {
    for (const colOff of [-28, -19, 19, 28]) {
      const cBot = { x: cx + colOff, y: ty1 + 3 };
      const cTop = P(cx + colOff, ty1 + 2, 42);
      ctx.strokeStyle = '#f8f4e8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cBot.x, cBot.y);
      ctx.lineTo(cTop.x, cTop.y);
      ctx.stroke();
      ctx.strokeStyle = '#c4b9a3';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Stone portico pediment above columns
    const pL = P(cx - 34, ty1 + 3, 44);
    const pR = P(cx + 34, ty1 + 3, 44);
    const pPeak = P(cx, ty1 + 3, 56);
    fillPoly([pL, pR, pPeak], '#f5efe0');
    strokePoly([pL, pR, pPeak], '#a89f8d', 1.4);
  }

  // Ornate Circular Stained-Glass Rose Window set high inside the South Transept Gable!
  drawRoseWindow(cx, ty1, isParish ? 66 : 74, isParish ? 13 : 12);

  // St. Jude's North Entrance Porch (facing the manicured lawn & crowd at y=14154): stone gable hood & warm lantern glow
  if (isParish) {
    const porchL = P(cx - 22, ty0 - 6, 18);
    const porchR = P(cx + 22, ty0 - 6, 18);
    const porchPeak = P(cx, ty0 - 8, 36);
    fillPoly([porchL, porchR, porchPeak], slateSun);
    strokePoly([porchL, porchPeak, porchR], stoneTrim, 2.2, false);
    const glowGrad = ctx.createRadialGradient(cx, ty0 - 2, 2, cx, ty0 - 2, 26);
    glowGrad.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
    glowGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cx, ty0 - 2, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp pale limestone gable copings along all 4 cruciform gable ends (classic English church look!)
  strokePoly([nrTL, nRidgeW, nrBL], stoneTrim, 2.6, false);
  strokePoly([nrTR, nRidgeE, nrBR], stoneTrim, 2.6, false);
  strokePoly([trTL, tRidgeN, trTR], stoneTrim, 2.8, false);
  strokePoly([trBL, tRidgeS, trBR], stoneTrim, 3.0, false);

  // Small stone crosses perched on the East, North, and South gable peaks!
  drawStandingCross(nx1, cy, ridgeH, 16, 5, stoneTrim, false);
  drawStandingCross(cx, ty0, ridgeH, 16, 5, stoneTrim, false);
  drawStandingCross(cx, ty1, ridgeH, 18, 5.5, isParish ? stoneTrim : '#facc15', !isParish);

  // Subtle decorative ridge lantern / flèche at the cruciform crossing center
  const lanBase = centerRidge;
  const lanTop = P(cx, cy, ridgeH + 22);
  ctx.strokeStyle = isParish ? '#cbd5e1' : '#facc15';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(lanBase.x, lanBase.y);
  ctx.lineTo(lanTop.x, lanTop.y);
  ctx.stroke();

  // ==================== 5. SOARING 2.5D GOTHIC BELL TOWER & POINTED CHURCH SPIRE ====================
  const tbBL = { x: twX0, y: twY1 };
  const tbBR = { x: twX1, y: twY1 };
  const tbTL = { x: twX0, y: twY0 };
  const tbTR = { x: twX1, y: twY0 };
  const ttBL = P(twX0, twY1, towerH);
  const ttBR = P(twX1, twY1, towerH);
  const ttTL = P(twX0, twY0, towerH);
  const ttTR = P(twX1, twY0, towerH);

  // Extruded Bell Tower walls (starting visually above the nave eaves so it anchors cleanly into the roof)
  const tmBL = P(twX0, twY1, eaveH - 6);
  const tmBR = P(twX1, twY1, eaveH - 6);
  const tmTL = P(twX0, twY0, eaveH - 6);
  const tmTR = P(twX1, twY0, eaveH - 6);

  // North, East, West, and South faces of the soaring square bell tower
  paintMasonryQuad([tmTL, tmTR, ttTR, ttTL], wallDark, 0.24, true);
  paintMasonryQuad([tmTR, tmBR, ttBR, ttTR], wallDark, 0.20, true);
  paintMasonryQuad([tmTL, tmBL, ttBL, ttTL], wallLight, 0.04, true);
  paintMasonryQuad([tmBL, tmBR, ttBR, ttBL], wallMid, 0.06, true);
  // Lower exposed west/south tower base reaching ground level
  paintMasonryQuad([tbBL, tbBR, tmBR, tmBL], wallMid, 0.08, true);
  paintMasonryQuad([tbTL, tbBL, tmBL, tmTL], wallLight, 0.05, true);

  // Stone stringcourses wrapping the bell tower
  for (const bandH of [eaveH + 22, towerH - 18, towerH]) {
    const b0 = P(twX0, twY1, bandH);
    const b1 = P(twX1, twY1, bandH);
    const b2 = P(twX0, twY0, bandH);
    ctx.strokeStyle = stoneTrim;
    ctx.lineWidth = bandH === towerH ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(b2.x, b2.y);
    ctx.lineTo(b0.x, b0.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.stroke();
  }

  // Dark louvered Gothic arched belfry windows on South & West faces of the Bell Tower!
  const drawBelfryArch = (bx: number, by: number, dirX: number, dirY: number) => {
    const hw = 7.5;
    const pBL = P(bx - dirX * hw, by - dirY * hw, towerH - 42);
    const pBR = P(bx + dirX * hw, by + dirY * hw, towerH - 42);
    const pSL = P(bx - dirX * hw, by - dirY * hw, towerH - 22);
    const pSR = P(bx + dirX * hw, by + dirY * hw, towerH - 22);
    const pAp = P(bx, by, towerH - 12);
    ctx.beginPath();
    ctx.moveTo(pBL.x, pBL.y);
    ctx.lineTo(pSL.x, pSL.y);
    ctx.quadraticCurveTo(pSL.x, pAp.y + 1, pAp.x, pAp.y);
    ctx.quadraticCurveTo(pSR.x, pAp.y + 1, pSR.x, pSR.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.closePath();
    ctx.fillStyle = slateDeep;
    ctx.fill();
    ctx.strokeStyle = stoneTrim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Wooden belfry louver slats
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    for (let lh = towerH - 38; lh <= towerH - 22; lh += 5) {
      const l1 = P(bx - dirX * (hw - 2), by - dirY * (hw - 2), lh);
      const l2 = P(bx + dirX * (hw - 2), by + dirY * (hw - 2), lh);
      ctx.beginPath();
      ctx.moveTo(l1.x, l1.y);
      ctx.lineTo(l2.x, l2.y);
      ctx.stroke();
    }
  };
  drawBelfryArch(twCx, twY1, 1, 0);
  drawBelfryArch(twX0, twCy, 0, 1);

  // Authentic Victorian Parish Clock Face on St. Jude's South Tower wall!
  if (isParish) {
    const clk = P(twCx, twY1, towerH - 60);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(clk.x, clk.y, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(clk.x, clk.y, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fefce8';
    ctx.beginPath();
    ctx.arc(clk.x, clk.y, 7.6, 0, Math.PI * 2);
    ctx.fill();
    // Clock hands (11:10 Sunday service time!)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(clk.x, clk.y);
    ctx.lineTo(clk.x - 2.5, clk.y - 4.2);
    ctx.moveTo(clk.x, clk.y);
    ctx.lineTo(clk.x + 4.8, clk.y - 2.6);
    ctx.stroke();
  } else {
    // Grace Tabernacle illuminated gold cross plaque on tower front
    drawStandingCross(twCx, twY1, towerH - 70, 22, 7, '#facc15', true);
  }

  // Crenellated stone tower parapet deck
  fillPoly([ttTL, ttTR, ttBR, ttBL], stoneShadow);
  strokePoly([ttTL, ttTR, ttBR, ttBL], stoneTrim, 2.2);

  // 4 Gothic corner stone pinnacles flanking the base of the spire
  for (const [px, py] of [
    [twX0 + 3, twY0 + 3],
    [twX1 - 3, twY0 + 3],
    [twX0 + 3, twY1 - 3],
    [twX1 - 3, twY1 - 3],
  ]) {
    const pinBase = P(px, py, towerH);
    const pinTip = P(px, py, towerH + 22);
    fillPoly(
      [
        { x: pinBase.x - 3.2, y: pinBase.y },
        { x: pinBase.x + 3.2, y: pinBase.y },
        pinTip,
      ],
      stoneTrim
    );
    strokePoly(
      [
        { x: pinBase.x - 3.2, y: pinBase.y },
        { x: pinBase.x + 3.2, y: pinBase.y },
        pinTip,
      ],
      stoneShadow,
      0.9
    );
  }

  // SOARING 4-FACETED POINTED CHURCH SPIRE tapering smoothly from tower battlements to spireTipH!
  const spInset = 6;
  const spTL = P(twX0 + spInset, twY0 + spInset, towerH + 2);
  const spTR = P(twX1 - spInset, twY0 + spInset, towerH + 2);
  const spBR = P(twX1 - spInset, twY1 - spInset, towerH + 2);
  const spBL = P(twX0 + spInset, twY1 - spInset, towerH + 2);
  const spireApex = P(twCx, twCy, spireTipH);

  // Draw back facets first, then sunlit West & shaded South front facets
  fillPoly([spTL, spTR, spireApex], spireShade);
  fillPoly([spTR, spBR, spireApex], slateDeep);
  fillPoly([spTL, spBL, spireApex], spireSun);
  fillPoly([spBL, spBR, spireApex], slateShade);

  // Crisp lead spire ribs converging cleanly to the steeple tip
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
  ctx.lineWidth = 1.2;
  for (const corner of [spTL, spTR, spBR, spBL]) {
    ctx.beginPath();
    ctx.moveTo(corner.x, corner.y);
    ctx.lineTo(spireApex.x, spireApex.y);
    ctx.stroke();
  }

  // GLEAMING 3D GOLDEN CHURCH CROSS perched high at the very apex of the pointed spire!
  drawStandingCross(twCx, twCy, spireTipH - 2, isParish ? 26 : 30, isParish ? 8.5 : 10, '#facc15', true);

  // ==================== 6. ARCHITECTURAL CHURCH NAME SIGNBOARD ====================
  const signLabel = isParish ? "ST. JUDE'S PARISH CHURCH" : '✝ GRACE TABERNACLE CHURCH';
  const signPos = isParish ? P(cx + 18, ty0, 26) : P(cx, ty1 + 4, 24);
  ctx.font = '800 10px system-ui, -apple-system, sans-serif';
  const sw = Math.max(146, ctx.measureText(signLabel).width + 20);
  const sh = 19;
  const sx = signPos.x - sw * 0.5;
  const sy = signPos.y - sh * 0.5;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.roundRect(sx + 2, sy + 2.5, sw, sh, 4);
  ctx.fill();

  ctx.fillStyle = isParish ? '#1e293b' : '#4c1d95';
  ctx.strokeStyle = isParish ? '#e2e8f0' : '#facc15';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isParish ? '#f8fafc' : '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(signLabel, signPos.x, signPos.y + 0.5);

  ctx.restore();
}

/**
 * Dedicated 2.5D South London Mosque architecture ("CROW HEATH CENTRAL MOSQUE").
 * Features a sandstone & cream stone hall with emerald-and-gold Islamic geometric trim,
 * ornate pointed-arch doorway & mashrabiya arched windows, warm golden wall lanterns,
 * large curved ribbed emerald-and-gold central dome, flanking satellite domes, and a
 * tall slender minaret tower crowned with a gleaming gold crescent finial.
 */
function drawMosqueBuilding25D(
  ctx: CanvasRenderingContext2D,
  b: Building,
  camX: number,
  camY: number,
  time: number,
  atmosphere?: AtmosphereState
): void {
  const x0 = b.x;
  const y0 = b.y;
  const x1 = b.x + b.w;
  const y1 = b.y + b.h;
  const cx = x0 + b.w * 0.5;
  const cy = y0 + b.h * 0.5;
  const eaveH = Math.max(58, b.height);
  const lanternGlow = atmosphere ? 0.45 + atmosphere.streetLightStrength * 0.55 : 0.78;
  const P = (wx: number, wy: number, h: number) => projectRoofPoint(wx, wy, h, camX, camY);

  const stoneLight = '#f6efe0';
  const stoneMid = '#e6dac3';
  const stoneDark = '#c5b496';
  const emeraldDeep = '#064e3b';
  const emeraldMid = '#047857';
  const emeraldBright = '#10b981';
  const goldTrim = '#eab308';
  const goldBright = '#fde047';

  const fillPoly = (pts: Array<{ x: number; y: number }>, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  };
  const strokePoly = (pts: Array<{ x: number; y: number }>, color: string, width: number, close = true) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (close) ctx.closePath();
    ctx.stroke();
  };

  ctx.save();

  // 1. Directional ground shadow (main hall + tall minaret silhouette)
  const shDx = eaveH * (atmosphere ? atmosphere.shadowDirX : 0.44);
  const shDy = eaveH * (atmosphere ? atmosphere.shadowDirY : 0.56);
  ctx.fillStyle = 'rgba(3, 6, 12, 0.30)';
  ctx.beginPath();
  ctx.moveTo(x1, y0);
  ctx.lineTo(x1 + shDx, y0 + shDy);
  ctx.lineTo(x1 + shDx, y1 + shDy);
  ctx.lineTo(x0 + shDx, y1 + shDy);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();

  // Minaret cast shadow
  const minX = x0 + 26;
  const minY = y0 + 28;
  ctx.fillStyle = 'rgba(3, 6, 12, 0.24)';
  ctx.beginPath();
  ctx.moveTo(minX - 10, minY);
  ctx.lineTo(minX + 10, minY);
  ctx.lineTo(minX + shDx * 2.15 + 6, minY + shDy * 2.15);
  ctx.lineTo(minX + shDx * 2.15 - 6, minY + shDy * 2.15);
  ctx.closePath();
  ctx.fill();

  // 2. Stepped sandstone plinth & chamfered hall footprint (breaks away from plain square!)
  ctx.fillStyle = '#d6c7ac';
  ctx.fillRect(x0 - 4, y0 - 4, b.w + 8, b.h + 8);
  ctx.strokeStyle = emeraldDeep;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x0 - 4, y0 - 4, b.w + 8, b.h + 8);

  const gTL = { x: x0, y: y0 };
  const gTR = { x: x1, y: y0 };
  const gBR = { x: x1, y: y1 };
  const gBL = { x: x0, y: y1 };
  const rTL = P(x0, y0, eaveH);
  const rTR = P(x1, y0, eaveH);
  const rBR = P(x1, y1, eaveH);
  const rBL = P(x0, y1, eaveH);

  // Extruded sandstone walls (back walls first, then sunlit west & south/north)
  fillPoly([gTL, gTR, rTR, rTL], stoneMid);
  fillPoly([gTR, gBR, rBR, rTR], stoneDark);
  fillPoly([gTL, gBL, rBL, rTL], stoneLight);
  fillPoly([gBL, gBR, rBR, rBL], stoneMid);

  // Emerald-and-gold geometric decorative frieze band wrapping the walls just beneath the parapet
  for (const [ax, ay, bx, by] of [
    [x0, y0, x1, y0],
    [x0, y1, x1, y1],
    [x0, y0, x0, y1],
    [x1, y0, x1, y1],
  ]) {
    const f1 = P(ax, ay, eaveH - 12);
    const f2 = P(bx, by, eaveH - 12);
    const f3 = P(bx, by, eaveH - 4);
    const f4 = P(ax, ay, eaveH - 4);
    fillPoly([f1, f2, f3, f4], emeraldDeep);
    ctx.strokeStyle = goldTrim;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(f1.x, f1.y);
    ctx.lineTo(f2.x, f2.y);
    ctx.moveTo(f4.x, f4.y);
    ctx.lineTo(f3.x, f3.y);
    ctx.stroke();
  }

  // Helper: Islamic ogee pointed arch window with golden mashrabiya lattice
  const drawIslamicArch = (
    ax: number,
    ay: number,
    halfW: number,
    baseH: number,
    springH: number,
    apexH: number,
    isDoor: boolean
  ) => {
    const pBL = P(ax - halfW, ay, baseH);
    const pBR = P(ax + halfW, ay, baseH);
    const pSL = P(ax - halfW, ay, springH);
    const pSR = P(ax + halfW, ay, springH);
    const pAp = P(ax, ay, apexH);

    // Outer emerald-and-gold surround
    ctx.beginPath();
    ctx.moveTo(pBL.x - 3, pBL.y);
    ctx.lineTo(pSL.x - 3, pSL.y);
    ctx.quadraticCurveTo(pSL.x - 1, pAp.y - 1, pAp.x, pAp.y - 4);
    ctx.quadraticCurveTo(pSR.x + 1, pAp.y - 1, pSR.x + 3, pSR.y);
    ctx.lineTo(pBR.x + 3, pBR.y);
    ctx.closePath();
    ctx.fillStyle = emeraldDeep;
    ctx.fill();
    ctx.strokeStyle = goldTrim;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Inner glowing pointed arch recess
    ctx.beginPath();
    ctx.moveTo(pBL.x, pBL.y);
    ctx.lineTo(pSL.x, pSL.y);
    ctx.quadraticCurveTo(pSL.x + 1, pAp.y + 1, pAp.x, pAp.y);
    ctx.quadraticCurveTo(pSR.x - 1, pAp.y + 1, pSR.x, pSR.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.closePath();
    if (isDoor) {
      ctx.fillStyle = '#3b2413';
      ctx.fill();
      // Carved walnut double-door center seam + gold arch fanlight
      ctx.strokeStyle = goldBright;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo((pBL.x + pBR.x) * 0.5, (pBL.y + pBR.y) * 0.5);
      ctx.lineTo(pAp.x, pAp.y + 4);
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(253, 224, 71, ${0.32 + lanternGlow * 0.42})`;
      ctx.fill();
      // Subtle geometric diamond lattice
      ctx.strokeStyle = 'rgba(6, 78, 59, 0.72)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(pSL.x, pSL.y);
      ctx.lineTo(pBR.x, pBR.y);
      ctx.moveTo(pSR.x, pSR.y);
      ctx.lineTo(pBL.x, pBL.y);
      ctx.stroke();
    }
  };

  // Ornate South wall arches (always visible in 2.5D south-facing perspective)
  drawIslamicArch(cx, y1, 18, 2, 24, 38, true);
  drawIslamicArch(cx - 56, y1, 11, 12, 28, 39, false);
  drawIslamicArch(cx + 56, y1, 11, 12, 28, 39, false);

  // Ornate North High Street Forecourt Entrance Portal (projects out cleanly toward the forecourt crowd!)
  const portBL = { x: cx - 34, y: y0 - 8 };
  const portBR = { x: cx + 34, y: y0 - 8 };
  const portTL = P(cx - 34, y0 - 8, eaveH + 10);
  const portTR = P(cx + 34, y0 - 8, eaveH + 10);
  const portBackL = P(cx - 34, y0 + 2, eaveH + 10);
  const portBackR = P(cx + 34, y0 + 2, eaveH + 10);
  fillPoly([portBL, portBR, portTR, portTL], stoneLight);
  fillPoly([portTL, portTR, portBackR, portBackL], emeraldMid);
  strokePoly([portTL, portTR, portBackR, portBackL], goldTrim, 1.8);
  // Pointed Islamic entrance arch on the north portal + flanking windows
  drawIslamicArch(cx, y0 - 8, 17, 1, 24, 40, true);
  drawIslamicArch(cx - 64, y0, 11, 12, 28, 39, false);
  drawIslamicArch(cx + 64, y0, 11, 12, 28, 39, false);

  // Warm Golden Wall Lanterns flanking both entrances (North High Street portal + South façade)
  const drawWallLantern = (lx: number, ly: number, lh: number) => {
    const pos = P(lx, ly, lh);
    const pulse = 0.88 + Math.sin(time * 3.1 + lx * 0.05) * 0.12;
    const halo = ctx.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, 16);
    halo.addColorStop(0, `rgba(253, 224, 71, ${0.65 * lanternGlow * pulse})`);
    halo.addColorStop(0.55, `rgba(245, 158, 11, ${0.26 * lanternGlow * pulse})`);
    halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 16, 0, Math.PI * 2);
    ctx.fill();
    // Brass lantern housing
    ctx.fillStyle = '#92400e';
    ctx.fillRect(pos.x - 2.6, pos.y - 4.2, 5.2, 8.4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(pos.x - 1.5, pos.y - 2.6, 3.0, 5.2);
  };
  drawWallLantern(cx - 26, y0 - 8, 22);
  drawWallLantern(cx + 26, y0 - 8, 22);
  drawWallLantern(cx - 26, y1, 22);
  drawWallLantern(cx + 26, y1, 22);

  // 3. Elevated Sandstone Roof Terrace with Decorative Battlement Trim & Geometric Courtyard Tile
  fillPoly([rTL, rTR, rBR, rBL], '#efe7d6');
  strokePoly([rTL, rTR, rBR, rBL], emeraldDeep, 3.2);
  // Inner gold trim border
  const inTL = P(x0 + 9, y0 + 9, eaveH);
  const inTR = P(x1 - 9, y0 + 9, eaveH);
  const inBR = P(x1 - 9, y1 - 9, eaveH);
  const inBL = P(x0 + 9, y1 - 9, eaveH);
  strokePoly([inTL, inTR, inBR, inBL], goldTrim, 1.4);

  // 4. Helper for sculpted 2.5D Curved Emerald-and-Gold Mosque Dome + Crescent Finial
  const drawRibbedDome = (
    dx: number,
    dy: number,
    baseH: number,
    radius: number,
    domeLift: number,
    withCrescent: boolean
  ) => {
    const baseC = P(dx, dy, baseH);
    const drumTopC = P(dx, dy, baseH + 12);
    const apexC = P(dx, dy, baseH + 12 + domeLift);

    // Octagonal stone drum collar supporting the dome
    ctx.fillStyle = stoneMid;
    ctx.beginPath();
    ctx.ellipse(baseC.x, baseC.y, radius * 1.04, radius * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goldTrim;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Small arched clerestory windows wrapping the drum
    ctx.fillStyle = emeraldDeep;
    ctx.beginPath();
    ctx.ellipse(drumTopC.x, drumTopC.y, radius * 0.96, radius * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted curved bulbous Islamic dome silhouette (base ellipse up to lifted apex)
    const domeGrad = ctx.createRadialGradient(
      apexC.x - radius * 0.34,
      apexC.y - radius * 0.14,
      radius * 0.08,
      drumTopC.x,
      drumTopC.y,
      radius * 1.15
    );
    domeGrad.addColorStop(0, '#6ee7b7');
    domeGrad.addColorStop(0.28, emeraldBright);
    domeGrad.addColorStop(0.68, emeraldMid);
    domeGrad.addColorStop(1, emeraldDeep);

    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.moveTo(drumTopC.x - radius, drumTopC.y);
    ctx.bezierCurveTo(
      drumTopC.x - radius * 1.06,
      apexC.y + domeLift * 0.32,
      apexC.x - radius * 0.42,
      apexC.y - 3,
      apexC.x,
      apexC.y - 6
    );
    ctx.bezierCurveTo(
      apexC.x + radius * 0.42,
      apexC.y - 3,
      drumTopC.x + radius * 1.06,
      apexC.y + domeLift * 0.32,
      drumTopC.x + radius,
      drumTopC.y
    );
    ctx.ellipse(drumTopC.x, drumTopC.y, radius, radius * 0.44, 0, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();

    // Gold base collar & graceful vertical dome ribs
    ctx.strokeStyle = goldTrim;
    ctx.lineWidth = radius > 30 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(drumTopC.x, drumTopC.y, radius, radius * 0.44, 0, 0, Math.PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
    ctx.lineWidth = 1.1;
    for (const frac of [-0.62, -0.3, 0, 0.3, 0.62]) {
      ctx.beginPath();
      ctx.moveTo(drumTopC.x + radius * frac, drumTopC.y + radius * 0.36 * (1 - Math.abs(frac) * 0.6));
      ctx.quadraticCurveTo(
        drumTopC.x + radius * frac * 0.78,
        (drumTopC.y + apexC.y) * 0.5,
        apexC.x,
        apexC.y - 5
      );
      ctx.stroke();
    }

    // Gleaming Gold Finial & Islamic Crescent Moon at dome apex
    if (withCrescent) {
      const finBase = { x: apexC.x, y: apexC.y - 5 };
      const finTop = { x: apexC.x, y: apexC.y - 22 };
      ctx.strokeStyle = goldBright;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(finBase.x, finBase.y);
      ctx.lineTo(finTop.x, finTop.y);
      ctx.stroke();

      // Golden crescent moon
      ctx.fillStyle = goldBright;
      ctx.beginPath();
      ctx.arc(finTop.x, finTop.y - 4, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = emeraldDeep;
      ctx.beginPath();
      ctx.arc(finTop.x + 2.4, finTop.y - 5.2, 4.7, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Two smaller flanking emerald satellite domes + grand central emerald-and-gold dome!
  drawRibbedDome(cx - 70, cy + 4, eaveH, 20, 18, false);
  drawRibbedDome(cx + 70, cy + 4, eaveH, 20, 18, false);
  drawRibbedDome(cx, cy + 2, eaveH, 46, 42, true);

  // 5. Tall Slender Sandstone Minaret Tower (Northwest Corner) with Balcony & Gold Crescent Finial!
  const minShaftBase = P(minX, minY, eaveH - 8);
  const minBalconyH = eaveH + 64;
  const minTopH = eaveH + 92;
  const minSpireH = eaveH + 124;
  const mBase = P(minX, minY, eaveH - 4);
  const mBalc = P(minX, minY, minBalconyH);
  const mTop = P(minX, minY, minTopH);
  const mTip = P(minX, minY, minSpireH);

  // Lower cylindrical-octagonal shaft
  const rShaft = 11.5;
  ctx.fillStyle = stoneMid;
  ctx.beginPath();
  ctx.moveTo(minShaftBase.x - rShaft, minShaftBase.y);
  ctx.lineTo(mBalc.x - rShaft * 0.88, mBalc.y);
  ctx.lineTo(mBalc.x + rShaft * 0.88, mBalc.y);
  ctx.lineTo(minShaftBase.x + rShaft, minShaftBase.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stoneDark;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Sunlit left highlight strip on minaret shaft
  ctx.fillStyle = stoneLight;
  ctx.beginPath();
  ctx.moveTo(mBase.x - rShaft * 0.85, mBase.y);
  ctx.lineTo(mBalc.x - rShaft * 0.78, mBalc.y);
  ctx.lineTo(mBalc.x - rShaft * 0.15, mBalc.y);
  ctx.lineTo(mBase.x - rShaft * 0.15, mBase.y);
  ctx.closePath();
  ctx.fill();

  // Decorative emerald & gold collar rings along the minaret
  for (const ringH of [eaveH + 22, eaveH + 46]) {
    const rp = P(minX, minY, ringH);
    ctx.strokeStyle = emeraldMid;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rp.x - rShaft * 0.92, rp.y);
    ctx.lineTo(rp.x + rShaft * 0.92, rp.y);
    ctx.stroke();
    ctx.strokeStyle = goldTrim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rp.x - rShaft * 0.92, rp.y - 1.5);
    ctx.lineTo(rp.x + rShaft * 0.92, rp.y - 1.5);
    ctx.stroke();
  }

  // Ornate cantilevered Muezzin Balcony (Sherefe)
  ctx.fillStyle = emeraldDeep;
  ctx.beginPath();
  ctx.ellipse(mBalc.x, mBalc.y, 15.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = goldBright;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Upper slender lantern tier above balcony
  ctx.fillStyle = stoneLight;
  ctx.beginPath();
  ctx.moveTo(mBalc.x - 8, mBalc.y);
  ctx.lineTo(mTop.x - 7.2, mTop.y);
  ctx.lineTo(mTop.x + 7.2, mTop.y);
  ctx.lineTo(mBalc.x + 8, mBalc.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = emeraldMid;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Emerald conical spire cap of the minaret
  ctx.fillStyle = emeraldMid;
  ctx.beginPath();
  ctx.moveTo(mTop.x - 8.5, mTop.y);
  ctx.lineTo(mTip.x, mTip.y);
  ctx.lineTo(mTop.x + 8.5, mTop.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = goldTrim;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Gleaming Gold Crescent Finial atop the Minaret Spire!
  ctx.strokeStyle = goldBright;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mTip.x, mTip.y);
  ctx.lineTo(mTip.x, mTip.y - 12);
  ctx.stroke();
  ctx.fillStyle = goldBright;
  ctx.beginPath();
  ctx.arc(mTip.x, mTip.y - 15.5, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = emeraldDeep;
  ctx.beginPath();
  ctx.arc(mTip.x + 2, mTip.y - 16.5, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // 6. Clear "CROW HEATH CENTRAL MOSQUE" Emerald-and-Gold Signboard facing the High Street forecourt
  const signLabel = 'CROW HEATH CENTRAL MOSQUE';
  const signPos = P(cx, y0 - 10, 48);
  ctx.font = '800 10px system-ui, -apple-system, sans-serif';
  const sw = Math.max(178, ctx.measureText(signLabel).width + 22);
  const sh = 20;
  const sx = signPos.x - sw * 0.5;
  const sy = signPos.y - sh * 0.5;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.roundRect(sx + 2, sy + 2.5, sw, sh, 4);
  ctx.fill();

  ctx.fillStyle = emeraldDeep;
  ctx.strokeStyle = goldBright;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(signLabel, signPos.x, signPos.y + 0.5);

  ctx.restore();
}

export function drawBrickBuilding25D(
  ctx: CanvasRenderingContext2D,
  b: Building,
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  time: number,
  atmosphere?: AtmosphereState
): void {
  if (b.style === 'parish_church' || b.style === 'pentecostal_church') {
    drawChurchBuilding25D(ctx, b, textures, camX, camY, time, atmosphere);
    return;
  }
  if (b.style === 'central_mosque') {
    drawMosqueBuilding25D(ctx, b, camX, camY, time, atmosphere);
    return;
  }
  const x0 = b.x;
  const y0 = b.y;
  const x1 = b.x + b.w;
  const y1 = b.y + b.h;
  const windowGlow = atmosphere ? 0.22 + atmosphere.streetLightStrength * 0.78 : 0.72;

  const rTL = projectRoofPoint(x0, y0, b.height, camX, camY);
  const rTR = projectRoofPoint(x1, y0, b.height, camX, camY);
  const rBR = projectRoofPoint(x1, y1, b.height, camX, camY);
  const rBL = projectRoofPoint(x0, y1, b.height, camX, camY);

  // 0. Subtle ground contact ambient occlusion skirt around building base (replaces cartoon outline!)
  ctx.fillStyle = 'rgba(4, 6, 10, 0.34)';
  ctx.fillRect(x0 - 6, y0 - 6, b.w + 12, b.h + 12);
  if (b.style !== 'shipping_container' && b.style !== 'brick_terrace' && b.style !== 'highstreet_shop') {
    ctx.fillStyle = '#363c48';
    ctx.fillRect(x0 - 3, y0 - 3, b.w + 6, b.h + 6);
  }

  // 1. Soft multi-stop directional 2.5D ground shadow cast across streets & estate courtyards (sun-angle responsive)
  const shDx = b.height * (atmosphere ? atmosphere.shadowDirX : 0.44);
  const shDy = b.height * (atmosphere ? atmosphere.shadowDirY : 0.56);
  ctx.fillStyle = 'rgba(3, 5, 9, 0.16)';
  ctx.beginPath();
  ctx.moveTo(x1, y0);
  ctx.lineTo(x1 + shDx * 1.24, y0 + shDy * 1.24);
  ctx.lineTo(x1 + shDx * 1.24, y1 + shDy * 1.24);
  ctx.lineTo(x0 + shDx * 1.24, y1 + shDy * 1.24);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(3, 5, 9, 0.32)';
  ctx.beginPath();
  ctx.moveTo(x1, y0);
  ctx.lineTo(x1 + shDx, y0 + shDy);
  ctx.lineTo(x1 + shDx, y1 + shDy);
  ctx.lineTo(x0 + shDx, y1 + shDy);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(2, 4, 8, 0.44)';
  ctx.beginPath();
  ctx.moveTo(x1, y0);
  ctx.lineTo(x1 + shDx * 0.48, y0 + shDy * 0.48);
  ctx.lineTo(x1 + shDx * 0.48, y1 + shDy * 0.48);
  ctx.lineTo(x0 + shDx * 0.48, y1 + shDy * 0.48);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();

  const pickWallTexture = () => {
    if (b.estateVariant === 'modernist_white') return b.wallColor;
    if (b.brickTone === 'yellow_stock') return textures.yellowBrick ?? textures.stockBrick ?? b.wallColor;
    if (b.brickTone === 'red_brick') return textures.redBrick ?? b.wallColor;
    if (b.style === 'brick_terrace' || b.style === 'highstreet_shop' || b.style === 'rail_depot') {
      return textures.stockBrick ?? b.wallColor;
    }
    if (b.style === 'brick_estate' || b.style === 'bin_shed') return textures.redBrick ?? b.wallColor;
    if (b.style === 'brutalist_estate' || b.style === 'balcony_estate' || b.style === 'safe_house') {
      return textures.brutalistConcrete ?? b.wallColor;
    }
    if (b.style === 'garages_en_bloc') return textures.corrugatedMetal ?? b.wallColor;
    return b.wallColor;
  };

  const drawWallQuad = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
    shadeAlpha: number,
    side: 'north' | 'south' | 'east' | 'west'
  ) => {
    const isFront = b.frontSide === side || b.sign?.side === side;

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.lineTo(dx, dy);
    ctx.closePath();

    ctx.fillStyle = pickWallTexture();
    ctx.fill();

    ctx.fillStyle = b.wallColor;
    ctx.globalAlpha = b.style === 'shipping_container' || b.style === 'market_stall' ? 0.85 : 0.36;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = `rgba(8, 10, 14, ${shadeAlpha})`;
    ctx.fill();

    const lerp = (u: number, v: number) => ({
      x: (1 - v) * (ax + (bx - ax) * u) + v * (dx + (cx - dx) * u),
      y: (1 - v) * (ay + (by - ay) * u) + v * (dy + (cy - dy) * u),
    });

    // === A. CONJOINED BRITISH TERRACED HOUSES FACADE (Bay Windows, Party Walls, Doors & Sash Windows) ===
    if (b.style === 'brick_terrace' && b.terraceUnits && b.terraceUnits >= 4 && (side === 'south' || side === 'north')) {
      const units = b.terraceUnits;
      const doorColors = ['#7f1d1d', '#14532d', '#1e3a8a', '#18181b', '#78350f', '#0f766e'];
      for (let u = 0; u < units; u++) {
        const u0 = u / units;
        const u1 = (u + 1) / units;

        // Subtle alternating brick warmth per individual Victorian house
        if (b.brickTone === 'mixed' || u % 2 === 1) {
          const pA = lerp(u0, 0);
          const pB = lerp(u1, 0);
          const pC = lerp(u1, 1);
          const pD = lerp(u0, 1);
          ctx.fillStyle =
            b.brickTone === 'mixed'
              ? u % 2 === 0
                ? 'rgba(170, 138, 82, 0.24)'
                : 'rgba(138, 56, 40, 0.28)'
              : 'rgba(0, 0, 0, 0.08)';
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.lineTo(pC.x, pC.y);
          ctx.lineTo(pD.x, pD.y);
          ctx.closePath();
          ctx.fill();
        }

        // Raised party wall vertical brick line between conjoined houses
        if (u > 0) {
          const pwBot = lerp(u0, 0);
          const pwTop = lerp(u0, 1);
          ctx.strokeStyle = 'rgba(12, 14, 18, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(pwBot.x, pwBot.y);
          ctx.lineTo(pwTop.x, pwTop.y);
          ctx.stroke();
        }

        // Projecting front bay window + Victorian front door + upper sash windows!
        const seed = (Math.floor(b.x) + u * 29) % 11;
        const bayU0 = u0 + (u1 - u0) * 0.12;
        const bayU1 = u0 + (u1 - u0) * 0.56;
        const doorU0 = u0 + (u1 - u0) * 0.64;
        const doorU1 = u0 + (u1 - u0) * 0.86;

        // Ground-floor projecting bay window (white stone frame + warm interior pane)
        const b1 = lerp(bayU0, 0.06);
        const b2 = lerp(bayU1, 0.06);
        const b3 = lerp(bayU1, 0.48);
        const b4 = lerp(bayU0, 0.48);
        ctx.fillStyle = isFront ? '#d6d3c9' : '#9ca3af';
        ctx.beginPath();
        ctx.moveTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(b3.x, b3.y);
        ctx.lineTo(b4.x, b4.y);
        ctx.closePath();
        ctx.fill();

        const bp1 = lerp(bayU0 + (u1 - u0) * 0.04, 0.11);
        const bp2 = lerp(bayU1 - (u1 - u0) * 0.04, 0.11);
        const bp3 = lerp(bayU1 - (u1 - u0) * 0.04, 0.42);
        const bp4 = lerp(bayU0 + (u1 - u0) * 0.04, 0.42);
        ctx.fillStyle = seed < 5 ? 'rgba(254, 240, 138, 0.58)' : 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        ctx.moveTo(bp1.x, bp1.y);
        ctx.lineTo(bp2.x, bp2.y);
        ctx.lineTo(bp3.x, bp3.y);
        ctx.lineTo(bp4.x, bp4.y);
        ctx.closePath();
        ctx.fill();

        // Painted Victorian front door (with white stone lintel)
        if (isFront) {
          const d1 = lerp(doorU0, 0);
          const d2 = lerp(doorU1, 0);
          const d3 = lerp(doorU1, 0.42);
          const d4 = lerp(doorU0, 0.42);
          ctx.fillStyle = doorColors[u % doorColors.length];
          ctx.beginPath();
          ctx.moveTo(d1.x, d1.y);
          ctx.lineTo(d2.x, d2.y);
          ctx.lineTo(d3.x, d3.y);
          ctx.lineTo(d4.x, d4.y);
          ctx.closePath();
          ctx.fill();
        }

        // First-floor Victorian sash windows (2 panes per house with white frame)
        for (const [wu0, wu1, litOff] of [
          [bayU0 + 0.004, bayU1 - 0.004, 1],
          [doorU0 - 0.003, doorU1 + 0.003, 3],
        ] as Array<[number, number, number]>) {
          const w1 = lerp(wu0, 0.58);
          const w2 = lerp(wu1, 0.58);
          const w3 = lerp(wu1, 0.86);
          const w4 = lerp(wu0, 0.86);
          ctx.fillStyle = (seed + litOff) % 5 === 0 ? 'rgba(253, 224, 71, 0.46)' : 'rgba(12, 17, 26, 0.76)';
          ctx.beginPath();
          ctx.moveTo(w1.x, w1.y);
          ctx.lineTo(w2.x, w2.y);
          ctx.lineTo(w3.x, w3.y);
          ctx.lineTo(w4.x, w4.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.58)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    // === B. VICTORIAN HIGH STREET SHOP PARADES (Shuttered ~50%, Smashed Windows ~20%, Boarded Wood ~20%, Lit Open ~10%) ===
    else if (b.style === 'highstreet_shop' && isFront) {
      const shopCond = getShopfrontCondition(b);
      const shopSeed = hashBuildingSeed(b);

      // Ground-floor dark timber/metal shopfront surround (v: 0..0.28)
      const g1 = lerp(0.02, 0.01);
      const g2 = lerp(0.98, 0.01);
      const g3 = lerp(0.98, 0.28);
      const g4 = lerp(0.02, 0.28);
      ctx.fillStyle = 'rgba(16, 20, 26, 0.94)';
      ctx.beginPath();
      ctx.moveTo(g1.x, g1.y);
      ctx.lineTo(g2.x, g2.y);
      ctx.lineTo(g3.x, g3.y);
      ctx.lineTo(g4.x, g4.y);
      ctx.closePath();
      ctx.fill();

      if (shopCond === 'closed_shutter') {
        // CLOSED CORRUGATED GALVANIZED METAL ROLLER SHUTTER across the full ground-floor shopfront!
        const sh1 = lerp(0.03, 0.01);
        const sh2 = lerp(0.97, 0.01);
        const sh3 = lerp(0.97, 0.27);
        const sh4 = lerp(0.03, 0.27);
        ctx.fillStyle = shopSeed % 4 === 0 ? '#575d66' : '#4a525d';
        ctx.beginPath();
        ctx.moveTo(sh1.x, sh1.y);
        ctx.lineTo(sh2.x, sh2.y);
        ctx.lineTo(sh3.x, sh3.y);
        ctx.lineTo(sh4.x, sh4.y);
        ctx.closePath();
        ctx.fill();

        // Subtle rust grime patch along shutter lower corner
        const rs1 = lerp(0.04, 0.01);
        const rs2 = lerp(0.36, 0.01);
        const rs3 = lerp(0.36, 0.12);
        const rs4 = lerp(0.04, 0.12);
        ctx.fillStyle = 'rgba(124, 45, 18, 0.28)';
        ctx.beginPath();
        ctx.moveTo(rs1.x, rs1.y);
        ctx.lineTo(rs2.x, rs2.y);
        ctx.lineTo(rs3.x, rs3.y);
        ctx.lineTo(rs4.x, rs4.y);
        ctx.closePath();
        ctx.fill();

        // Corrugated horizontal steel shutter slats
        for (let sl = 1; sl <= 7; sl++) {
          const sv = 0.01 + sl * (0.26 / 8);
          const slL = lerp(0.03, sv);
          const slR = lerp(0.97, sv);
          ctx.strokeStyle = sl % 2 === 0 ? 'rgba(15, 23, 42, 0.72)' : 'rgba(203, 213, 225, 0.34)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(slL.x, slL.y);
          ctx.lineTo(slR.x, slR.y);
          ctx.stroke();
        }

        // Heavy bottom steel shutter rail & central padlock clasp
        const barL = lerp(0.03, 0.025);
        const barR = lerp(0.97, 0.025);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(barL.x, barL.y);
        ctx.lineTo(barR.x, barR.y);
        ctx.stroke();

        const lock1 = lerp(0.47, 0.01);
        const lock2 = lerp(0.53, 0.01);
        const lock3 = lerp(0.53, 0.065);
        const lock4 = lerp(0.47, 0.065);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(lock1.x, lock1.y);
        ctx.lineTo(lock2.x, lock2.y);
        ctx.lineTo(lock3.x, lock3.y);
        ctx.lineTo(lock4.x, lock4.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (shopCond === 'boarded_wood') {
        // BOARDED-UP PLYWOOD / TIMBER SHEETS replacing the shopfront windows!
        const panels: Array<[number, number]> =
          shopSeed % 3 === 0
            ? [
                [0.04, 0.42],
                [0.44, 0.56],
                [0.58, 0.96],
              ]
            : [
                [0.04, 0.42],
                [0.58, 0.96],
              ];
        if (panels.length === 2) {
          // Dark unlit doorway between the boarded-up windows
          const d1 = lerp(0.44, 0.01);
          const d2 = lerp(0.56, 0.01);
          const d3 = lerp(0.56, 0.25);
          const d4 = lerp(0.44, 0.25);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.beginPath();
          ctx.moveTo(d1.x, d1.y);
          ctx.lineTo(d2.x, d2.y);
          ctx.lineTo(d3.x, d3.y);
          ctx.lineTo(d4.x, d4.y);
          ctx.closePath();
          ctx.fill();
        }
        panels.forEach(([pu0, pu1], pIdx) => {
          const w1 = lerp(pu0, 0.03);
          const w2 = lerp(pu1, 0.03);
          const w3 = lerp(pu1, 0.25);
          const w4 = lerp(pu0, 0.25);
          // Warm weathered OSB / raw timber plywood tone
          ctx.fillStyle = pIdx % 2 === 0 ? '#9c7547' : '#856037';
          ctx.beginPath();
          ctx.moveTo(w1.x, w1.y);
          ctx.lineTo(w2.x, w2.y);
          ctx.lineTo(w3.x, w3.y);
          ctx.lineTo(w4.x, w4.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#3f2a15';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Horizontal timber plank seams
          for (const pv of [0.09, 0.15, 0.20]) {
            const pl1 = lerp(pu0, pv);
            const pl2 = lerp(pu1, pv);
            ctx.strokeStyle = 'rgba(46, 29, 14, 0.65)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(pl1.x, pl1.y);
            ctx.lineTo(pl2.x, pl2.y);
            ctx.stroke();
          }

          // Crossed diagonal timber batten plank nailed across the plywood
          ctx.strokeStyle = '#b48a58';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(w1.x, w1.y);
          ctx.lineTo(w3.x, w3.y);
          ctx.moveTo(w2.x, w2.y);
          ctx.lineTo(w4.x, w4.y);
          ctx.stroke();

          // Dark iron nail heads at board corners
          ctx.fillStyle = '#18181b';
          for (const corner of [w1, w2, w3, w4]) {
            ctx.beginPath();
            ctx.arc(corner.x, corner.y, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      } else if (shopCond === 'smashed_windows') {
        // SMASHED / MASHED SHOPFRONT WINDOWS (busted dark holes, spiderweb glass cracks & glass shards!)
        const panes: Array<[number, number]> = [
          [0.05, 0.40],
          [0.60, 0.95],
        ];
        panes.forEach(([su0, su1], paneIdx) => {
          const s1 = lerp(su0, 0.04);
          const s2 = lerp(su1, 0.04);
          const s3 = lerp(su1, 0.24);
          const s4 = lerp(su0, 0.24);
          // Dim flickering interior vs dark empty shop window glass
          ctx.fillStyle =
            paneIdx === 0 && shopSeed % 2 === 1
              ? 'rgba(203, 213, 225, 0.36)'
              : 'rgba(30, 41, 59, 0.84)';
          ctx.beginPath();
          ctx.moveTo(s1.x, s1.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.lineTo(s3.x, s3.y);
          ctx.lineTo(s4.x, s4.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Jagged pitch-black smashed glass hole punched through the pane!
          const holeU = su0 + (su1 - su0) * (paneIdx === 0 ? 0.48 : 0.56);
          const holeV = 0.13;
          const hC = lerp(holeU, holeV);
          const h1 = lerp(holeU - 0.07, holeV - 0.05);
          const h2 = lerp(holeU + 0.03, holeV - 0.06);
          const h3 = lerp(holeU + 0.09, holeV + 0.01);
          const h4 = lerp(holeU + 0.04, holeV + 0.07);
          const h5 = lerp(holeU - 0.06, holeV + 0.05);
          ctx.fillStyle = '#030712';
          ctx.beginPath();
          ctx.moveTo(h1.x, h1.y);
          ctx.lineTo(h2.x, h2.y);
          ctx.lineTo(h3.x, h3.y);
          ctx.lineTo(h4.x, h4.y);
          ctx.lineTo(h5.x, h5.y);
          ctx.closePath();
          ctx.fill();

          // Bright spiderweb shatter crack lines radiating across the glass pane
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
          ctx.lineWidth = 1.15;
          for (const target of [s1, s2, s3, s4, lerp((su0 + su1) * 0.5, 0.04), lerp((su0 + su1) * 0.5, 0.24)]) {
            ctx.beginPath();
            ctx.moveTo(hC.x, hC.y);
            ctx.lineTo(target.x, target.y);
            ctx.stroke();
          }

          // Glittering broken glass shards scattered on the pavement right below the window!
          ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
          for (let sh = 0; sh < 5; sh++) {
            const shardPt = lerp(su0 + ((sh + 0.5) / 5) * (su1 - su0), 0.008);
            ctx.beginPath();
            ctx.moveTo(shardPt.x, shardPt.y);
            ctx.lineTo(shardPt.x + 3.2, shardPt.y + 1.8);
            ctx.lineTo(shardPt.x - 1.5, shardPt.y + 3.2);
            ctx.closePath();
            ctx.fill();
          }
        });

        // Dim doorway
        const d1 = lerp(0.44, 0.01);
        const d2 = lerp(0.56, 0.01);
        const d3 = lerp(0.56, 0.25);
        const d4 = lerp(0.44, 0.25);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
        ctx.beginPath();
        ctx.moveTo(d1.x, d1.y);
        ctx.lineTo(d2.x, d2.y);
        ctx.lineTo(d3.x, d3.y);
        ctx.lineTo(d4.x, d4.y);
        ctx.closePath();
        ctx.fill();
      } else {
        // Intact glowing shopfront display windows flanking the recessed entrance doorway
        for (const [su0, su1] of [
          [0.05, 0.40],
          [0.60, 0.95],
        ] as Array<[number, number]>) {
          const s1 = lerp(su0, 0.04);
          const s2 = lerp(su1, 0.04);
          const s3 = lerp(su1, 0.24);
          const s4 = lerp(su0, 0.24);
          ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
          ctx.beginPath();
          ctx.moveTo(s1.x, s1.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.lineTo(s3.x, s3.y);
          ctx.lineTo(s4.x, s4.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        // Recessed warm doorway
        const d1 = lerp(0.44, 0.01);
        const d2 = lerp(0.56, 0.01);
        const d3 = lerp(0.56, 0.25);
        const d4 = lerp(0.44, 0.25);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.48)';
        ctx.beginPath();
        ctx.moveTo(d1.x, d1.y);
        ctx.lineTo(d2.x, d2.y);
        ctx.lineTo(d3.x, d3.y);
        ctx.lineTo(d4.x, d4.y);
        ctx.closePath();
        ctx.fill();
      }

      // Cream Victorian stone string-course cornice above shopfront lintel & beneath roof eaves
      for (const cv of [0.42, 0.95]) {
        const c1 = lerp(0, cv);
        const c2 = lerp(1, cv);
        ctx.strokeStyle = 'rgba(226, 221, 208, 0.82)';
        ctx.lineWidth = cv > 0.9 ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.stroke();
      }

      // Vertical Victorian brick pilasters framing the parade unit
      for (const pu of [0.02, 0.98]) {
        const vp1 = lerp(pu, 0.42);
        const vp2 = lerp(pu, 0.95);
        ctx.strokeStyle = 'rgba(214, 205, 186, 0.42)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(vp1.x, vp1.y);
        ctx.lineTo(vp2.x, vp2.y);
        ctx.stroke();
      }

      // Upper 2 tall stories of Victorian brick flats with white-framed sash windows (v: 0.46..0.91)
      const edgeLen = Math.hypot(bx - ax, by - ay);
      const cols = Math.max(3, Math.min(10, Math.floor(edgeLen / 46)));
      const seedBase = Math.floor(b.x + b.y);
      for (const [v0, v1, rowIdx] of [
        [0.48, 0.67, 1],
        [0.73, 0.90, 2],
      ] as Array<[number, number, number]>) {
        for (let col = 0; col < cols; col++) {
          const u0 = (col + 0.22) / cols;
          const u1 = (col + 0.78) / cols;
          const p1 = lerp(u0, v0);
          const p2 = lerp(u1, v0);
          const p3 = lerp(u1, v1);
          const p4 = lerp(u0, v1);
          const lit = (seedBase + col * 19 + rowIdx * 7) % 5;
          ctx.fillStyle =
            lit < 2
              ? 'rgba(254, 240, 138, 0.58)'
              : lit === 2
              ? 'rgba(147, 197, 253, 0.28)'
              : 'rgba(12, 16, 22, 0.78)';
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.lineTo(p4.x, p4.y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.68)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Horizontal sash mullion & white stone sill
          const sm1 = lerp(u0, (v0 + v1) * 0.5);
          const sm2 = lerp(u1, (v0 + v1) * 0.5);
          ctx.beginPath();
          ctx.moveTo(sm1.x, sm1.y);
          ctx.lineTo(sm2.x, sm2.y);
          ctx.stroke();
        }
      }
    }
    // === C. DECK-ACCESS WALK-UPS (1960s/70s South London Brutalist Slabs & White Modernist Recessed Balconies!) ===
    else if (b.style === 'balcony_estate') {
      if (b.estateVariant === 'modernist_white') {
        // Photo 3 aesthetic: Bright white concrete modernist recessed-balcony grid + terracotta inner wall accents!
        const edgeLen = Math.hypot(bx - ax, by - ay);
        const cols = Math.max(4, Math.min(10, Math.floor(edgeLen / 54)));
        const floors = 4;
        // Ground-floor crisp white concrete podium
        const pod1 = lerp(0, 0);
        const pod2 = lerp(1, 0);
        const pod3 = lerp(1, 0.16);
        const pod4 = lerp(0, 0.16);
        ctx.fillStyle = '#dce3ec';
        ctx.beginPath();
        ctx.moveTo(pod1.x, pod1.y);
        ctx.lineTo(pod2.x, pod2.y);
        ctx.lineTo(pod3.x, pod3.y);
        ctx.lineTo(pod4.x, pod4.y);
        ctx.closePath();
        ctx.fill();

        for (let fl = 0; fl < floors; fl++) {
          const v0 = 0.18 + fl * 0.2;
          const v1 = v0 + 0.17;
          for (let col = 0; col < cols; col++) {
            const u0 = (col + 0.08) / cols;
            const u1 = (col + 0.92) / cols;
            const p1 = lerp(u0, v0);
            const p2 = lerp(u1, v0);
            const p3 = lerp(u1, v1);
            const p4 = lerp(u0, v1);
            // Deep shadow recessed balcony box
            ctx.fillStyle = 'rgba(18, 24, 34, 0.72)';
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.lineTo(p4.x, p4.y);
            ctx.closePath();
            ctx.fill();

            // Terracotta / brick inner balcony accent strip
            const t1 = lerp(u0 + (u1 - u0) * 0.54, v0 + 0.02);
            const t2 = lerp(u1 - (u1 - u0) * 0.06, v0 + 0.02);
            const t3 = lerp(u1 - (u1 - u0) * 0.06, v1 - 0.02);
            const t4 = lerp(u0 + (u1 - u0) * 0.54, v1 - 0.02);
            ctx.fillStyle = '#a24a38';
            ctx.beginPath();
            ctx.moveTo(t1.x, t1.y);
            ctx.lineTo(t2.x, t2.y);
            ctx.lineTo(t3.x, t3.y);
            ctx.lineTo(t4.x, t4.y);
            ctx.closePath();
            ctx.fill();

            // Lit/dark flat window pane beside terracotta panel
            const w1 = lerp(u0 + (u1 - u0) * 0.1, v0 + 0.03);
            const w2 = lerp(u0 + (u1 - u0) * 0.48, v0 + 0.03);
            const w3 = lerp(u0 + (u1 - u0) * 0.48, v1 - 0.03);
            const w4 = lerp(u0 + (u1 - u0) * 0.1, v1 - 0.03);
            const lit = (Math.floor(b.x + b.y) + fl * 13 + col * 7) % 5 < 2;
            ctx.fillStyle = lit
              ? `rgba(254, 240, 138, ${(0.28 + windowGlow * 0.48).toFixed(2)})`
              : 'rgba(15, 23, 42, 0.8)';
            ctx.beginPath();
            ctx.moveTo(w1.x, w1.y);
            ctx.lineTo(w2.x, w2.y);
            ctx.lineTo(w3.x, w3.y);
            ctx.lineTo(w4.x, w4.y);
            ctx.closePath();
            ctx.fill();

            // Crisp white concrete balcony frame & dark steel handrail
            ctx.strokeStyle = '#f1f5f9';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.lineTo(p4.x, p4.y);
            ctx.closePath();
            ctx.stroke();

            const r1 = lerp(u0, v0 + 0.055);
            const r2 = lerp(u1, v0 + 0.055);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(r1.x, r1.y);
            ctx.lineTo(r2.x, r2.y);
            ctx.stroke();
          }
        }
      } else if (b.estateVariant === 'brick_deck_plinth') {
        // Warm South London yellow-ochre brick walk-up deck-access slab with cream plinth & black balcony railings!
        drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, isFront && !!b.sign, 4, windowGlow);

        // Cream/off-white ground-floor concrete plinth
        const pl1 = lerp(0, 0);
        const pl2 = lerp(1, 0);
        const pl3 = lerp(1, 0.16);
        const pl4 = lerp(0, 0.16);
        ctx.fillStyle = '#e2dfd1';
        ctx.beginPath();
        ctx.moveTo(pl1.x, pl1.y);
        ctx.lineTo(pl2.x, pl2.y);
        ctx.lineTo(pl3.x, pl3.y);
        ctx.lineTo(pl4.x, pl4.y);
        ctx.closePath();
        ctx.fill();

        // Continuous open external balcony decks with black steel railings
        for (const v of [0.24, 0.44, 0.64, 0.82]) {
          const b1 = lerp(0.02, v);
          const b2 = lerp(0.98, v);
          const b3 = lerp(0.98, v + 0.07);
          const b4 = lerp(0.02, v + 0.07);
          ctx.fillStyle = 'rgba(15, 20, 28, 0.56)';
          ctx.beginPath();
          ctx.moveTo(b1.x, b1.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.lineTo(b3.x, b3.y);
          ctx.lineTo(b4.x, b4.y);
          ctx.closePath();
          ctx.fill();

          // Warm cream concrete deck slab edge
          ctx.strokeStyle = '#e5e1d3';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(b1.x, b1.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.stroke();

          // Black iron handrail bar along top of balcony
          const r1 = lerp(0.02, v + 0.055);
          const r2 = lerp(0.98, v + 0.055);
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(r1.x, r1.y);
          ctx.lineTo(r2.x, r2.y);
          ctx.stroke();
        }
      } else {
        // Photo 1 aesthetic: Gritty 1960s/70s brutalist concrete deck-access slab block!
        drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, isFront && !!b.sign, 5, windowGlow);

        // Ground-floor concrete undercroft arches & dark red security shutters
        if (b.hasUndercroft && (side === 'south' || side === 'north')) {
          const u1 = lerp(0.02, 0.01);
          const u2 = lerp(0.98, 0.01);
          const u3 = lerp(0.98, 0.15);
          const u4 = lerp(0.02, 0.15);
          ctx.fillStyle = '#581c22';
          ctx.beginPath();
          ctx.moveTo(u1.x, u1.y);
          ctx.lineTo(u2.x, u2.y);
          ctx.lineTo(u3.x, u3.y);
          ctx.lineTo(u4.x, u4.y);
          ctx.closePath();
          ctx.fill();
          // Precast concrete undercroft pillars
          ctx.strokeStyle = '#9ca3af';
          ctx.lineWidth = 3.2;
          for (const pu of [0.12, 0.32, 0.68, 0.88]) {
            const pb = lerp(pu, 0);
            const pt = lerp(pu, 0.16);
            ctx.beginPath();
            ctx.moveTo(pb.x, pb.y);
            ctx.lineTo(pt.x, pt.y);
            ctx.stroke();
          }
        }

        // Continuous external concrete balcony walkways along every upper floor + warm ochre frames!
        for (const v of [0.22, 0.40, 0.58, 0.76]) {
          const b1 = lerp(0.02, v);
          const b2 = lerp(0.98, v);
          const b3 = lerp(0.98, v + 0.075);
          const b4 = lerp(0.02, v + 0.075);
          ctx.fillStyle = 'rgba(10, 13, 18, 0.64)';
          ctx.beginPath();
          ctx.moveTo(b1.x, b1.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.lineTo(b3.x, b3.y);
          ctx.lineTo(b4.x, b4.y);
          ctx.closePath();
          ctx.fill();

          // Weathered pale concrete parapet band
          ctx.strokeStyle = 'rgba(209, 213, 219, 0.82)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(b1.x, b1.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.stroke();

          // Warm ochre/amber window frame line above balcony deck
          const f1 = lerp(0.03, v + 0.085);
          const f2 = lerp(0.97, v + 0.085);
          ctx.strokeStyle = 'rgba(180, 140, 72, 0.5)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(f1.x, f1.y);
          ctx.lineTo(f2.x, f2.y);
          ctx.stroke();

          // Clusters of weathered/rusty satellite dishes bolted to estate balcony railings
          if (b.hasSatelliteDishes || b.style === 'balcony_estate') {
            const baseU = ((v * 13) % 0.62) + 0.12;
            for (let di = 0; di < 2; di++) {
              const dPos = lerp(Math.min(0.92, baseU + di * 0.09), v + 0.032);
              ctx.fillStyle = di === 0 ? '#cbd5e1' : '#94a3b8';
              ctx.beginPath();
              ctx.arc(dPos.x, dPos.y, 2.7, 0, Math.PI * 2);
              ctx.fill();
              // Rusty rim & LNB feed arm
              ctx.strokeStyle = '#9a3412';
              ctx.lineWidth = 0.85;
              ctx.stroke();
            }
          }
        }

        // Gritty London rain water-stain streaks running vertically down brutalist concrete slabs
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.lineWidth = 2.6;
        for (const wu of [0.14, 0.37, 0.63, 0.84]) {
          const wt = lerp(wu, 0.96);
          const wb = lerp(wu, 0.12);
          ctx.beginPath();
          ctx.moveTo(wt.x, wt.y);
          ctx.lineTo(wb.x, wb.y);
          ctx.stroke();
        }
      }

      // Vertical glazed stairwell / lift shafts (olive-yellow or blue-grey panels like South London estates!)
      if (b.hasStairwellTower && (side === 'south' || side === 'north')) {
        const shaftPositions = b.w > 460 ? [0.28, 0.72] : [0.46];
        const glazeColor =
          b.stairwellTint === 'olive'
            ? `rgba(163, 168, 76, ${(0.56 + windowGlow * 0.25).toFixed(2)})`
            : `rgba(125, 194, 240, ${(0.52 + windowGlow * 0.28).toFixed(2)})`;
        for (const su of shaftPositions) {
          const s1 = lerp(su - 0.045, 0.01);
          const s2 = lerp(su + 0.045, 0.01);
          const s3 = lerp(su + 0.045, 0.99);
          const s4 = lerp(su - 0.045, 0.99);
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.moveTo(s1.x, s1.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.lineTo(s3.x, s3.y);
          ctx.lineTo(s4.x, s4.y);
          ctx.closePath();
          ctx.fill();

          const g1 = lerp(su - 0.032, 0.06);
          const g2 = lerp(su + 0.032, 0.06);
          const g3 = lerp(su + 0.032, 0.95);
          const g4 = lerp(su - 0.032, 0.95);
          ctx.fillStyle = glazeColor;
          ctx.beginPath();
          ctx.moveTo(g1.x, g1.y);
          ctx.lineTo(g2.x, g2.y);
          ctx.lineTo(g3.x, g3.y);
          ctx.lineTo(g4.x, g4.y);
          ctx.closePath();
          ctx.fill();

          // Horizontal steel mullions across glazed stairwell shaft
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.6)';
          ctx.lineWidth = 1.1;
          for (const mv of [0.22, 0.40, 0.58, 0.76]) {
            const m1 = lerp(su - 0.032, mv);
            const m2 = lerp(su + 0.032, mv);
            ctx.beginPath();
            ctx.moveTo(m1.x, m1.y);
            ctx.lineTo(m2.x, m2.y);
            ctx.stroke();
          }
        }
      }
    }
    // === D. BRUTALIST & BRICK POINT-BLOCK TOWERS (12-18 Stories: 6-Row Windows, Balconies & Ground Canopy) ===
    else if (b.style === 'brutalist_estate' || b.style === 'safe_house') {
      drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, false, 6, windowGlow);

      // Cream concrete ground-floor plinth for Crow Heath & Millbrook warm-brick towers
      if (b.estateVariant === 'brick_deck_plinth') {
        const pl1 = lerp(0, 0);
        const pl2 = lerp(1, 0);
        const pl3 = lerp(1, 0.14);
        const pl4 = lerp(0, 0.14);
        ctx.fillStyle = '#e2dfd1';
        ctx.beginPath();
        ctx.moveTo(pl1.x, pl1.y);
        ctx.lineTo(pl2.x, pl2.y);
        ctx.lineTo(pl3.x, pl3.y);
        ctx.lineTo(pl4.x, pl4.y);
        ctx.closePath();
        ctx.fill();
      }

      // Horizontal precast concrete floor bands & corner concrete balcony recesses
      ctx.strokeStyle =
        b.estateVariant === 'brick_deck_plinth'
          ? 'rgba(229, 225, 211, 0.62)'
          : 'rgba(186, 198, 214, 0.52)';
      ctx.lineWidth = 1.8;
      for (const v of [0.16, 0.32, 0.48, 0.64, 0.80]) {
        const p1 = lerp(0, v);
        const p2 = lerp(1, v);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        // Recessed corner balcony slots
        for (const [bu0, bu1] of [
          [0.04, 0.16],
          [0.84, 0.96],
        ] as Array<[number, number]>) {
          const r1 = lerp(bu0, v + 0.015);
          const r2 = lerp(bu1, v + 0.015);
          const r3 = lerp(bu1, v + 0.11);
          const r4 = lerp(bu0, v + 0.11);
          ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
          ctx.beginPath();
          ctx.moveTo(r1.x, r1.y);
          ctx.lineTo(r2.x, r2.y);
          ctx.lineTo(r3.x, r3.y);
          ctx.lineTo(r4.x, r4.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Vertical damp water-stain streaks & rusty bolted balcony satellite dishes on tower-block faces
      ctx.strokeStyle = 'rgba(12, 18, 28, 0.28)';
      ctx.lineWidth = 3.2;
      for (const wu of [0.19, 0.44, 0.71, 0.88]) {
        const wt = lerp(wu, 0.97);
        const wb = lerp(wu, 0.18);
        ctx.beginPath();
        ctx.moveTo(wt.x, wt.y);
        ctx.lineTo(wb.x, wb.y);
        ctx.stroke();
      }
      for (const [su, sv] of [
        [0.12, 0.36],
        [0.16, 0.52],
        [0.86, 0.68],
      ] as Array<[number, number]>) {
        const dp = lerp(su, sv);
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Ground-floor brutalist concrete security canopy entrance (blue illuminated Safe House canopy for Heron House!)
      if ((b.hasGroundCanopy || b.style === 'safe_house') && (side === 'south' || isFront)) {
        const c1 = lerp(0.36, 0.01);
        const c2 = lerp(0.64, 0.01);
        const c3 = lerp(0.64, 0.15);
        const c4 = lerp(0.36, 0.15);
        ctx.fillStyle =
          b.style === 'safe_house'
            ? 'rgba(56, 189, 248, 0.68)'
            : `rgba(254, 240, 138, ${(0.3 + windowGlow * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.lineTo(c3.x, c3.y);
        ctx.lineTo(c4.x, c4.y);
        ctx.closePath();
        ctx.fill();

        // Projecting concrete canopy slab overhanging doorway
        ctx.fillStyle = b.style === 'safe_house' ? '#38bdf8' : '#cbd5e1';
        ctx.fillRect(c1.x - 5, c4.y - 3, c2.x - c1.x + 10, 5.5);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(c1.x - 2, c1.y, c2.x - c1.x + 4, 9);
      }
    }
    // === E. GARAGES-EN-BLOC (Individual Numbered Corrugated Up-and-Over Council Garage Doors!) ===
    else if (b.style === 'garages_en_bloc') {
      const bays = b.terraceUnits ?? 6;
      for (let g = 0; g < bays; g++) {
        const u0 = (g + 0.08) / bays;
        const u1 = (g + 0.92) / bays;
        const d1 = lerp(u0, 0.04);
        const d2 = lerp(u1, 0.04);
        const d3 = lerp(u1, 0.84);
        const d4 = lerp(u0, 0.84);
        ctx.fillStyle = g % 3 === 0 ? '#64748b' : g % 3 === 1 ? '#475569' : '#334155';
        ctx.beginPath();
        ctx.moveTo(d1.x, d1.y);
        ctx.lineTo(d2.x, d2.y);
        ctx.lineTo(d3.x, d3.y);
        ctx.lineTo(d4.x, d4.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Painted white council garage number on each lock-up door
        const numPt = lerp((u0 + u1) * 0.5, 0.56);
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.font = '800 8px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(g + 1), numPt.x, numPt.y);
      }
    }
    // === E2. BRICK COMMUNAL BIN SHED ===
    else if (b.style === 'bin_shed') {
      const d1 = lerp(0.18, 0.02);
      const d2 = lerp(0.82, 0.02);
      const d3 = lerp(0.82, 0.78);
      const d4 = lerp(0.18, 0.78);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(d1.x, d1.y);
      ctx.lineTo(d2.x, d2.y);
      ctx.lineTo(d3.x, d3.y);
      ctx.lineTo(d4.x, d4.y);
      ctx.closePath();
      ctx.fill();
      // Slatted metal ventilation louvers on communal refuse doors
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.1;
      for (const lv of [0.22, 0.40, 0.58]) {
        const l1 = lerp(0.22, lv);
        const l2 = lerp(0.78, lv);
        ctx.beginPath();
        ctx.moveTo(l1.x, l1.y);
        ctx.lineTo(l2.x, l2.y);
        ctx.stroke();
      }
    }
    // === F. CROW HEATH POLICE STATION ===
    else if (b.style === 'police_station') {
      drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, isFront && !!b.sign, 3, windowGlow);
      // Iconic navy-blue Met Police station base stripe + illuminated blue custody doorway lamp
      const band1 = lerp(0, 0.02);
      const band2 = lerp(1, 0.02);
      const band3 = lerp(1, 0.24);
      const band4 = lerp(0, 0.24);
      ctx.fillStyle = 'rgba(23, 37, 84, 0.85)';
      ctx.beginPath();
      ctx.moveTo(band1.x, band1.y);
      ctx.lineTo(band2.x, band2.y);
      ctx.lineTo(band3.x, band3.y);
      ctx.lineTo(band4.x, band4.y);
      ctx.closePath();
      ctx.fill();
      if (isFront) {
        const dl1 = lerp(0.42, 0.02);
        const dl2 = lerp(0.58, 0.02);
        const dl3 = lerp(0.58, 0.26);
        const dl4 = lerp(0.42, 0.26);
        ctx.fillStyle = 'rgba(147, 197, 253, 0.55)';
        ctx.beginPath();
        ctx.moveTo(dl1.x, dl1.y);
        ctx.lineTo(dl2.x, dl2.y);
        ctx.lineTo(dl3.x, dl3.y);
        ctx.lineTo(dl4.x, dl4.y);
        ctx.closePath();
        ctx.fill();
        const lamp = lerp(0.5, 0.32);
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        ctx.arc(lamp.x, lamp.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // === F2. CROW HEATH GENERAL HOSPITAL (NHS BLUE & WHITE A&E) ===
    else if (b.style === 'hospital') {
      drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, isFront && !!b.sign, 4, 0.85);
      // Crisp NHS blue architectural stripe across the clinical white facade
      const nhs1 = lerp(0, 0.02);
      const nhs2 = lerp(1, 0.02);
      const nhs3 = lerp(1, 0.24);
      const nhs4 = lerp(0, 0.24);
      ctx.fillStyle = '#005eb8';
      ctx.beginPath();
      ctx.moveTo(nhs1.x, nhs1.y);
      ctx.lineTo(nhs2.x, nhs2.y);
      ctx.lineTo(nhs3.x, nhs3.y);
      ctx.lineTo(nhs4.x, nhs4.y);
      ctx.closePath();
      ctx.fill();

      if (isFront) {
        // Illuminated NHS A&E automatic sliding glass doors & ambulance canopy
        const ae1 = lerp(0.36, 0.02);
        const ae2 = lerp(0.64, 0.02);
        const ae3 = lerp(0.64, 0.28);
        const ae4 = lerp(0.36, 0.28);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.82)';
        ctx.beginPath();
        ctx.moveTo(ae1.x, ae1.y);
        ctx.lineTo(ae2.x, ae2.y);
        ctx.lineTo(ae3.x, ae3.y);
        ctx.lineTo(ae4.x, ae4.y);
        ctx.closePath();
        ctx.fill();

        // Bright NHS emergency red/white cross badge above A&E doors
        const cross = lerp(0.5, 0.34);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cross.x, cross.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cross.x - 5.5, cross.y - 2, 11, 4);
        ctx.fillRect(cross.x - 2, cross.y - 5.5, 4, 11);
      }
    } else if (b.style === 'grow_house') {
      // Boarded-up industrial plywood windows with subtle green indoor grow glow leaking through slats
      const cols = 4;
      for (let c = 0; c < cols; c++) {
        const u0 = 0.08 + c * 0.22;
        const u1 = u0 + 0.14;
        const p1 = lerp(u0, 0.36);
        const p2 = lerp(u1, 0.36);
        const p3 = lerp(u1, 0.72);
        const p4 = lerp(u0, 0.72);
        // Subtle emerald glow seam behind boards
        ctx.fillStyle = 'rgba(34, 197, 94, 0.34)';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fill();
        // Weathered plywood board over window
        const b1 = lerp(u0 + 0.015, 0.39);
        const b2 = lerp(u1 - 0.015, 0.39);
        const b3 = lerp(u1 - 0.015, 0.69);
        const b4 = lerp(u0 + 0.015, 0.69);
        ctx.fillStyle = '#5c4632';
        ctx.beginPath();
        ctx.moveTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(b3.x, b3.y);
        ctx.lineTo(b4.x, b4.y);
        ctx.closePath();
        ctx.fill();
      }
      if (isFront) {
        // Steel reinforced lock-up doorway with subtle emerald indicator strip
        const d1 = lerp(0.41, 0.01);
        const d2 = lerp(0.59, 0.01);
        const d3 = lerp(0.59, 0.28);
        const d4 = lerp(0.41, 0.28);
        ctx.fillStyle = '#18221d';
        ctx.beginPath();
        ctx.moveTo(d1.x, d1.y);
        ctx.lineTo(d2.x, d2.y);
        ctx.lineTo(d3.x, d3.y);
        ctx.lineTo(d4.x, d4.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (b.style === 'supermarket') {
      // SAINSBURIES SUPERSTORE: Iconic orange architectural frieze, glowing automatic glass doors & lit aisles
      const f1 = lerp(0, 0.68);
      const f2 = lerp(1, 0.68);
      const f3 = lerp(1, 0.92);
      const f4 = lerp(0, 0.92);
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(f1.x, f1.y);
      ctx.lineTo(f2.x, f2.y);
      ctx.lineTo(f3.x, f3.y);
      ctx.lineTo(f4.x, f4.y);
      ctx.closePath();
      ctx.fill();

      // Crisp white corporate trim rule under orange frieze
      const tr1 = lerp(0, 0.65);
      const tr2 = lerp(1, 0.65);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tr1.x, tr1.y);
      ctx.lineTo(tr2.x, tr2.y);
      ctx.stroke();

      if (isFront) {
        // Wide illuminated superstore glazed curtain wall & automatic sliding entrance doors
        const g1 = lerp(0.06, 0.02);
        const g2 = lerp(0.94, 0.02);
        const g3 = lerp(0.94, 0.54);
        const g4 = lerp(0.06, 0.54);
        ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
        ctx.beginPath();
        ctx.moveTo(g1.x, g1.y);
        ctx.lineTo(g2.x, g2.y);
        ctx.lineTo(g3.x, g3.y);
        ctx.lineTo(g4.x, g4.y);
        ctx.closePath();
        ctx.fill();

        // Dark steel window mullions
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        for (let m = 1; m < 8; m++) {
          const u = 0.06 + (0.88 * m) / 8;
          const mBot = lerp(u, 0.02);
          const mTop = lerp(u, 0.54);
          ctx.beginPath();
          ctx.moveTo(mBot.x, mBot.y);
          ctx.lineTo(mTop.x, mTop.y);
          ctx.stroke();
        }

        // Center sliding glass lobby doors
        const d1 = lerp(0.42, 0.01);
        const d2 = lerp(0.58, 0.01);
        const d3 = lerp(0.58, 0.44);
        const d4 = lerp(0.42, 0.44);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
        ctx.beginPath();
        ctx.moveTo(d1.x, d1.y);
        ctx.lineTo(d2.x, d2.y);
        ctx.lineTo(d3.x, d3.y);
        ctx.lineTo(d4.x, d4.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }
    // === G. RED/OCHRE BRICK ESTATE BLOCKS (LCC 1930s Mansion Flats, 1970s Cladded Terraces & uPVC Walk-Ups) ===
    else if (b.style === 'brick_estate' || b.style === 'brick_terrace' || b.style === 'highstreet_shop') {
      if (b.style === 'brick_estate' && b.estateVariant === 'lcc_brick') {
        // 1930s LCC Red-Brown Brick Mansion Courtyard Flats: white recessed horizontal gallery soffits, black iron railings & white Georgian panes!
        drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, false, 4, windowGlow);
        for (const v of [0.24, 0.48, 0.72]) {
          // Recessed shadowed gallery deck across central 68% of mansion block
          const b1 = lerp(0.16, v);
          const b2 = lerp(0.84, v);
          const b3 = lerp(0.84, v + 0.085);
          const b4 = lerp(0.16, v + 0.085);
          ctx.fillStyle = 'rgba(15, 18, 24, 0.58)';
          ctx.beginPath();
          ctx.moveTo(b1.x, b1.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.lineTo(b3.x, b3.y);
          ctx.lineTo(b4.x, b4.y);
          ctx.closePath();
          ctx.fill();

          // Crisp white painted concrete balcony soffit band (iconic LCC mansion feature!)
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(b1.x, b1.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.stroke();

          // Black wrought-iron balcony railing bar
          const r1 = lerp(0.16, v + 0.045);
          const r2 = lerp(0.84, v + 0.045);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(r1.x, r1.y);
          ctx.lineTo(r2.x, r2.y);
          ctx.stroke();
        }
        // White stone cornice strip beneath pitched clay-tile roof eaves
        const e1 = lerp(0, 0.94);
        const e2 = lerp(1, 0.94);
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(e1.x, e1.y);
        ctx.lineTo(e2.x, e2.y);
        ctx.stroke();
      } else if (b.style === 'brick_estate' && b.estateVariant === 'cladded_terrace') {
        // 1970s South London Council Cladded Terraces: white uPVC lower floor + crimson/dark-timber upper shiplap!
        const l1 = lerp(0.01, 0.03);
        const l2 = lerp(0.99, 0.03);
        const l3 = lerp(0.99, 0.44);
        const l4 = lerp(0.01, 0.44);
        ctx.fillStyle = '#e8ecf0';
        ctx.beginPath();
        ctx.moveTo(l1.x, l1.y);
        ctx.lineTo(l2.x, l2.y);
        ctx.lineTo(l3.x, l3.y);
        ctx.lineTo(l4.x, l4.y);
        ctx.closePath();
        ctx.fill();

        // Upper-story crimson/dark-timber horizontal shiplap cladding
        const u1 = lerp(0.01, 0.46);
        const u2 = lerp(0.99, 0.46);
        const u3 = lerp(0.99, 0.96);
        const u4 = lerp(0.01, 0.96);
        ctx.fillStyle = '#7b2a27';
        ctx.beginPath();
        ctx.moveTo(u1.x, u1.y);
        ctx.lineTo(u2.x, u2.y);
        ctx.lineTo(u3.x, u3.y);
        ctx.lineTo(u4.x, u4.y);
        ctx.closePath();
        ctx.fill();

        // Subtle horizontal timber cladding board grooves
        ctx.strokeStyle = 'rgba(30, 12, 12, 0.35)';
        ctx.lineWidth = 1;
        for (const cv of [0.54, 0.62, 0.70, 0.78, 0.86]) {
          const c1 = lerp(0.01, cv);
          const c2 = lerp(0.99, cv);
          ctx.beginPath();
          ctx.moveTo(c1.x, c1.y);
          ctx.lineTo(c2.x, c2.y);
          ctx.stroke();
        }

        drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, false, 2, windowGlow);
      } else {
        drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, isFront && !!b.sign, 3, windowGlow);
        if (b.style === 'brick_estate' && b.estateVariant === 'brick_upvc') {
          const edgeLen = Math.hypot(bx - ax, by - ay);
          const bays = Math.max(3, Math.min(8, Math.floor(edgeLen / 56)));
          for (let i = 0; i < bays; i++) {
            const u0 = (i + 0.18) / bays;
            const u1 = (i + 0.54) / bays;
            const p1 = lerp(u0, 0.34);
            const p2 = lerp(u1, 0.34);
            const p3 = lerp(u1, 0.58);
            const p4 = lerp(u0, 0.58);
            ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.lineTo(p4.x, p4.y);
            ctx.closePath();
            ctx.fill();
            const c1 = lerp(u0 + 0.02, 0.14);
            const c2 = lerp(u1 + 0.12, 0.14);
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(c1.x, c1.y);
            ctx.lineTo(c2.x, c2.y);
            ctx.stroke();
          }
        }
      }
    }

    if (b.style === 'shipping_container') {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.lineWidth = 1.5;
      const ribs = 7;
      for (let r = 1; r < ribs; r++) {
        const t = r / ribs;
        ctx.beginPath();
        ctx.moveTo(ax + (bx - ax) * t, ay + (by - ay) * t);
        ctx.lineTo(dx + (cx - dx) * t, dy + (cy - dy) * t);
        ctx.stroke();
      }
    }

    // Subtle ground-base dirt & ambient occlusion shading at bottom 16% of exterior wall (NO black cartoon border!)
    const ao0 = lerp(0, 0);
    const ao1 = lerp(1, 0);
    const ao2 = lerp(1, 0.16);
    const ao3 = lerp(0, 0.16);
    ctx.fillStyle = 'rgba(4, 6, 10, 0.28)';
    ctx.beginPath();
    ctx.moveTo(ao0.x, ao0.y);
    ctx.lineTo(ao1.x, ao1.y);
    ctx.lineTo(ao2.x, ao2.y);
    ctx.lineTo(ao3.x, ao3.y);
    ctx.closePath();
    ctx.fill();

    // Pervasive South London spray-paint graffiti on EVERY wall except residential houses (`brick_terrace`)!
    if (shouldBuildingHaveWallGraffiti(b)) {
      drawWallGraffitiOnQuad(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, side, lerp);
    }
  };

  // 2. Exact Geometric Visibility Test for all 4 walls under Tilted + Radial 2.5D Projection
  if (rTL.y > y0 + 0.5) {
    drawWallQuad(x0, y0, x1, y0, rTR.x, rTR.y, rTL.x, rTL.y, 0.24, 'north');
  }
  if (rBL.y < y1 - 0.5) {
    drawWallQuad(x0, y1, x1, y1, rBR.x, rBR.y, rBL.x, rBL.y, 0.22, 'south');
  }
  if (rTL.x > x0 + 0.5) {
    drawWallQuad(x0, y0, x0, y1, rBL.x, rBL.y, rTL.x, rTL.y, 0.42, 'west');
  }
  if (rTR.x < x1 - 0.5) {
    drawWallQuad(x1, y0, x1, y1, rBR.x, rBR.y, rTR.x, rTR.y, 0.34, 'east');
  }

  // 2.5. Projecting Striped High Street Fabric Shop Awnings on ALL shopfront orientations!
  if (b.awningColor && b.frontSide) {
    let awnBaseL = { x: 0, y: 0 };
    let awnBaseR = { x: 0, y: 0 };
    let awnTipL = { x: 0, y: 0 };
    let awnTipR = { x: 0, y: 0 };
    let stripes = 6;
    if (b.frontSide === 'south') {
      awnBaseL = projectRoofPoint(x0 + 8, y1, 16, camX, camY);
      awnBaseR = projectRoofPoint(x1 - 8, y1, 16, camX, camY);
      awnTipL = projectRoofPoint(x0 + 8, y1 + 15, 7, camX, camY);
      awnTipR = projectRoofPoint(x1 - 8, y1 + 15, 7, camX, camY);
      stripes = Math.max(6, Math.floor(b.w / 22));
      ctx.fillStyle = 'rgba(5, 7, 10, 0.36)';
      ctx.fillRect(x0 + 8, y1, b.w - 16, 16);
    } else if (b.frontSide === 'north') {
      awnBaseL = projectRoofPoint(x0 + 8, y0, 16, camX, camY);
      awnBaseR = projectRoofPoint(x1 - 8, y0, 16, camX, camY);
      awnTipL = projectRoofPoint(x0 + 8, y0 - 14, 7, camX, camY);
      awnTipR = projectRoofPoint(x1 - 8, y0 - 14, 7, camX, camY);
      stripes = Math.max(6, Math.floor(b.w / 22));
      ctx.fillStyle = 'rgba(5, 7, 10, 0.32)';
      ctx.fillRect(x0 + 8, y0 - 15, b.w - 16, 15);
    } else if (b.frontSide === 'east') {
      awnBaseL = projectRoofPoint(x1, y0 + 18, 22, camX, camY);
      awnBaseR = projectRoofPoint(x1, y1 - 18, 22, camX, camY);
      awnTipL = projectRoofPoint(x1 + 18, y0 + 18, 12, camX, camY);
      awnTipR = projectRoofPoint(x1 + 18, y1 - 18, 12, camX, camY);
      stripes = Math.max(8, Math.floor(b.h / 26));
      ctx.fillStyle = 'rgba(5, 7, 10, 0.36)';
      ctx.fillRect(x1, y0 + 18, 18, b.h - 36);
    } else {
      awnBaseL = projectRoofPoint(x0, y0 + 18, 22, camX, camY);
      awnBaseR = projectRoofPoint(x0, y1 - 18, 22, camX, camY);
      awnTipL = projectRoofPoint(x0 - 18, y0 + 18, 12, camX, camY);
      awnTipR = projectRoofPoint(x0 - 18, y1 - 18, 12, camX, camY);
      stripes = Math.max(8, Math.floor(b.h / 26));
      ctx.fillStyle = 'rgba(5, 7, 10, 0.36)';
      ctx.fillRect(x0 - 18, y0 + 18, 18, b.h - 36);
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(awnBaseL.x, awnBaseL.y);
    ctx.lineTo(awnBaseR.x, awnBaseR.y);
    ctx.lineTo(awnTipR.x, awnTipR.y);
    ctx.lineTo(awnTipL.x, awnTipL.y);
    ctx.closePath();
    ctx.fillStyle = b.awningColor;
    ctx.fill();

    ctx.clip();
    ctx.fillStyle = 'rgba(254, 249, 195, 0.46)';
    for (let s = 0; s < stripes; s += 2) {
      const u0 = s / stripes;
      const u1 = (s + 0.9) / stripes;
      ctx.beginPath();
      ctx.moveTo(
        awnBaseL.x + (awnBaseR.x - awnBaseL.x) * u0,
        awnBaseL.y + (awnBaseR.y - awnBaseL.y) * u0
      );
      ctx.lineTo(
        awnBaseL.x + (awnBaseR.x - awnBaseL.x) * u1,
        awnBaseL.y + (awnBaseR.y - awnBaseL.y) * u1
      );
      ctx.lineTo(
        awnTipL.x + (awnTipR.x - awnTipL.x) * u1,
        awnTipL.y + (awnTipR.y - awnTipL.y) * u1
      );
      ctx.lineTo(
        awnTipL.x + (awnTipR.x - awnTipL.x) * u0,
        awnTipL.y + (awnTipR.y - awnTipL.y) * u0
      );
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(awnBaseL.x, awnBaseL.y);
    ctx.lineTo(awnBaseR.x, awnBaseR.y);
    ctx.lineTo(awnTipR.x, awnTipR.y);
    ctx.lineTo(awnTipL.x, awnTipL.y);
    ctx.closePath();
    ctx.stroke();
  }

  // 3. Rooftop Deck (2.5D Pitched Slate Roofs with Ridge & Chimneys OR Flat Brutalist/Estate Roofs)
  const rw = rTR.x - rTL.x;
  const rh = rBL.y - rTL.y;

  ctx.save();
  if (b.style === 'market_stall') {
    ctx.fillStyle = b.roofColor;
    ctx.fillRect(rTL.x, rTL.y, rw, rh);
    const stripeCount = Math.max(4, Math.floor(rw / 20));
    const sw = rw / stripeCount;
    ctx.fillStyle = b.trimColor ?? '#fef3c7';
    for (let s = 0; s < stripeCount; s += 2) {
      ctx.fillRect(rTL.x + s * sw, rTL.y, sw, rh);
    }
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rTL.x + 1, rTL.y + 1, rw - 2, rh - 2);
  } else if (b.roofType === 'pitched_h') {
    // === TRUE 2.5D PITCHED DARK-GREY WELSH SLATE ROOF WITH ELEVATED RIDGE LINE & CHIMNEYS! ===
    const ridgeRise = b.style === 'brick_terrace' ? 18 : 22;
    const midY = (y0 + y1) * 0.5;
    const ridgeL = projectRoofPoint(x0, midY, b.height + ridgeRise, camX, camY);
    const ridgeR = projectRoofPoint(x1, midY, b.height + ridgeRise, camX, camY);

    const isLccClayRoof = b.estateVariant === 'lcc_brick';

    // Rear (North) roof slope — darker shaded slate or warm brown clay tile for LCC mansions
    ctx.beginPath();
    ctx.moveTo(rTL.x, rTL.y);
    ctx.lineTo(rTR.x, rTR.y);
    ctx.lineTo(ridgeR.x, ridgeR.y);
    ctx.lineTo(ridgeL.x, ridgeL.y);
    ctx.closePath();
    ctx.fillStyle = isLccClayRoof ? '#4c3227' : textures.slateRoof ?? '#222831';
    ctx.fill();
    ctx.fillStyle = 'rgba(6, 9, 14, 0.32)';
    ctx.fill();

    // Front (South) roof slope — warmer lit Welsh slate or terracotta-brown clay tiles
    ctx.beginPath();
    ctx.moveTo(ridgeL.x, ridgeL.y);
    ctx.lineTo(ridgeR.x, ridgeR.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(rBL.x, rBL.y);
    ctx.closePath();
    ctx.fillStyle = isLccClayRoof ? '#654233' : textures.slateRoof ?? '#2c3442';
    ctx.fill();
    ctx.fillStyle = 'rgba(210, 224, 245, 0.08)';
    ctx.fill();

    // Small white dormer attic windows on LCC mansion roofs!
    if (isLccClayRoof) {
      const dormers = Math.max(2, Math.min(5, Math.floor(b.w / 85)));
      for (let d = 0; d < dormers; d++) {
        const t = (d + 0.5) / dormers;
        const dxp = (ridgeL.x + rBL.x) * 0.5 + ((ridgeR.x + rBR.x) * 0.5 - (ridgeL.x + rBL.x) * 0.5) * t;
        const dyp = (ridgeL.y + rBL.y) * 0.5 + ((ridgeR.y + rBR.y) * 0.5 - (ridgeL.y + rBL.y) * 0.5) * t;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(dxp - 6, dyp - 4, 12, 8);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(dxp - 4.5, dyp - 2.5, 9, 5);
      }
    }

    // Gable end triangles (left & right)
    ctx.fillStyle = '#47362c';
    ctx.beginPath();
    ctx.moveTo(rTL.x, rTL.y);
    ctx.lineTo(rBL.x, rBL.y);
    ctx.lineTo(ridgeL.x, ridgeL.y);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rTR.x, rTR.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(ridgeR.x, ridgeR.y);
    ctx.closePath();
    ctx.fill();

    // Raised Victorian Brick Party Walls dividing every conjoined house/shop across the slate roof!
    const units = b.terraceUnits ?? Math.max(2, Math.floor(b.w / 75));
    ctx.strokeStyle = '#6c493b';
    ctx.lineWidth = 2.4;
    for (let u = 1; u < units; u++) {
      const t = u / units;
      const topX = rTL.x + (rTR.x - rTL.x) * t;
      const midX = ridgeL.x + (ridgeR.x - ridgeL.x) * t;
      const botX = rBL.x + (rBR.x - rBL.x) * t;
      ctx.beginPath();
      ctx.moveTo(topX, rTL.y);
      ctx.lineTo(midX, ridgeL.y);
      ctx.lineTo(botX, rBL.y);
      ctx.stroke();
    }

    // Crisp Highlighted Terracotta/Lead Central Roof Ridge Cap Line
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ridgeL.x, ridgeL.y);
    ctx.lineTo(ridgeR.x, ridgeR.y);
    ctx.stroke();

    // Subtle roof eaves lead flashing (natural material edge, no cartoon black outline)
    ctx.strokeStyle = 'rgba(15, 21, 30, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rTL.x, rTL.y);
    ctx.lineTo(rTR.x, rTR.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(rBL.x, rBL.y);
    ctx.closePath();
    ctx.stroke();

    // 3D Extruded Brick Chimney Stacks with Terracotta Chimney Pots along the ridge!
    const chimStep = units >= 8 ? 2 : 1;
    for (let u = 1; u < units; u += chimStep) {
      const t = u / units;
      const cwX = x0 + b.w * t;
      const cBase = projectRoofPoint(cwX, midY, b.height + ridgeRise - 2, camX, camY);
      const cTop = projectRoofPoint(cwX, midY, b.height + ridgeRise + 15, camX, camY);

      ctx.fillStyle = '#5c3429';
      ctx.fillRect(cTop.x - 5.5, cTop.y, 11, Math.max(5, cBase.y - cTop.y + 4));
      ctx.fillStyle = '#948b80';
      ctx.fillRect(cTop.x - 6.5, cTop.y - 3, 13, 6);
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.arc(cTop.x - 3, cTop.y, 2.2, 0, Math.PI * 2);
      ctx.arc(cTop.x + 3, cTop.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(cTop.x - 3, cTop.y, 1.0, 0, Math.PI * 2);
      ctx.arc(cTop.x + 3, cTop.y, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.roofType === 'pitched_v') {
    // === TRUE 2.5D PITCHED WELSH SLATE ROOF (NORTH-SOUTH RIDGE FOR FLANKING WINGS) ===
    const ridgeRise = b.style === 'brick_terrace' ? 18 : 22;
    const midX = (x0 + x1) * 0.5;
    const ridgeT = projectRoofPoint(midX, y0, b.height + ridgeRise, camX, camY);
    const ridgeB = projectRoofPoint(midX, y1, b.height + ridgeRise, camX, camY);

    const isLccClayRoofV = b.estateVariant === 'lcc_brick';

    // West slope (shaded)
    ctx.beginPath();
    ctx.moveTo(rTL.x, rTL.y);
    ctx.lineTo(ridgeT.x, ridgeT.y);
    ctx.lineTo(ridgeB.x, ridgeB.y);
    ctx.lineTo(rBL.x, rBL.y);
    ctx.closePath();
    ctx.fillStyle = isLccClayRoofV ? '#4c3227' : textures.slateRoof ?? '#222831';
    ctx.fill();
    ctx.fillStyle = 'rgba(6, 9, 14, 0.32)';
    ctx.fill();

    // East slope (subtly lit)
    ctx.beginPath();
    ctx.moveTo(ridgeT.x, ridgeT.y);
    ctx.lineTo(rTR.x, rTR.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(ridgeB.x, ridgeB.y);
    ctx.closePath();
    ctx.fillStyle = isLccClayRoofV ? '#654233' : textures.slateRoof ?? '#2c3442';
    ctx.fill();
    ctx.fillStyle = 'rgba(206, 222, 242, 0.08)';
    ctx.fill();

    // North & South gable triangles
    ctx.fillStyle = '#47362c';
    ctx.beginPath();
    ctx.moveTo(rTL.x, rTL.y);
    ctx.lineTo(rTR.x, rTR.y);
    ctx.lineTo(ridgeT.x, ridgeT.y);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rBL.x, rBL.y);
    ctx.lineTo(rBR.x, rBR.y);
    ctx.lineTo(ridgeB.x, ridgeB.y);
    ctx.closePath();
    ctx.fill();

    // Raised brick party walls across vertical ridge
    const units = b.terraceUnits ?? Math.max(2, Math.floor(b.h / 75));
    ctx.strokeStyle = '#6c493b';
    ctx.lineWidth = 2.2;
    for (let u = 1; u < units; u++) {
      const t = u / units;
      const lx = rTL.x + (rBL.x - rTL.x) * t;
      const ly = rTL.y + (rBL.y - rTL.y) * t;
      const mx = ridgeT.x + (ridgeB.x - ridgeT.x) * t;
      const my = ridgeT.y + (ridgeB.y - ridgeT.y) * t;
      const rx = rTR.x + (rBR.x - rTR.x) * t;
      const ry = rTR.y + (rBR.y - rTR.y) * t;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(mx, my);
      ctx.lineTo(rx, ry);
      ctx.stroke();
    }

    // Lead ridge cap line
    ctx.strokeStyle = '#8b95a5';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ridgeT.x, ridgeT.y);
    ctx.lineTo(ridgeB.x, ridgeB.y);
    ctx.stroke();

    // Brick chimney stacks along vertical ridge
    const chimStep = units >= 6 ? 2 : 1;
    for (let u = 1; u < units; u += chimStep) {
      const t = u / units;
      const cwY = y0 + b.h * t;
      const cBase = projectRoofPoint(midX, cwY, b.height + ridgeRise - 2, camX, camY);
      const cTop = projectRoofPoint(midX, cwY, b.height + ridgeRise + 14, camX, camY);
      ctx.fillStyle = '#5c3429';
      ctx.fillRect(cTop.x - 5, cTop.y, 10, Math.max(5, cBase.y - cTop.y + 4));
      ctx.fillStyle = '#948b80';
      ctx.fillRect(cTop.x - 6, cTop.y - 3, 12, 5.5);
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.arc(cTop.x - 2.6, cTop.y, 2.0, 0, Math.PI * 2);
      ctx.arc(cTop.x + 2.6, cTop.y, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // === FLAT / PARAPET ROOFS (Council Towers, Deck-Access Walk-Ups, Garages-en-Bloc, Lock-Ups) ===
    ctx.fillStyle =
      b.style === 'shipping_container' || b.style === 'industrial_shed' || b.style === 'garages_en_bloc'
        ? textures.corrugatedMetal ?? b.roofColor
        : textures.roofTar ?? b.roofColor;
    ctx.fillRect(rTL.x, rTL.y, rw, rh);

    ctx.fillStyle = b.roofColor;
    ctx.globalAlpha = b.style === 'shipping_container' ? 0.72 : 0.48;
    ctx.fillRect(rTL.x, rTL.y, rw, rh);
    ctx.globalAlpha = 1;

    const pad = Math.min(9, rw * 0.08, rh * 0.08);
    ctx.strokeStyle =
      b.style === 'spray_garage'
        ? '#10b981'
        : b.style === 'brutalist_estate'
        ? '#94a3b8'
        : '#49505c';
    ctx.lineWidth = b.style === 'spray_garage' ? 3 : 2;
    ctx.strokeRect(rTL.x + 1, rTL.y + 1, rw - 2, rh - 2);

    if (b.style !== 'shipping_container' && b.style !== 'garages_en_bloc') {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rTL.x + pad, rTL.y + pad, rw - pad * 2, rh - pad * 2);
    }

    // Broken-glass & spiked anti-climb security coping glinting along industrial yard walls
    if (b.style === 'industrial_shed' || b.style === 'rail_depot') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.1;
      for (let sx = rTL.x + 8; sx < rTR.x - 8; sx += 14) {
        const shardColor = Math.floor(sx) % 3 === 0 ? '#86efac' : '#e2e8f0';
        ctx.fillStyle = shardColor;
        ctx.beginPath();
        ctx.moveTo(sx - 2, rTL.y + 1);
        ctx.lineTo(sx, rTL.y - 3.5);
        ctx.lineTo(sx + 2, rTL.y + 1);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Garages-en-Bloc corrugated bay seams on roof
    if (b.style === 'garages_en_bloc') {
      const bays = b.terraceUnits ?? 6;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1.4;
      for (let g = 1; g < bays; g++) {
        const gy = rTL.y + (rh * g) / bays;
        ctx.beginPath();
        ctx.moveTo(rTL.x, gy);
        ctx.lineTo(rTR.x, gy);
        ctx.stroke();
      }
    }

    // Crow Heath Towers: 2.5D Extruded Rooftop Lift-Motor Housing + Comms Antennas!
    if (b.hasLiftHousing && rw > 100 && rh > 100) {
      const lx0 = x0 + b.w * 0.34;
      const ly0 = y0 + b.h * 0.30;
      const lw = b.w * 0.32;
      const lh = b.h * 0.34;
      const lhBaseTL = projectRoofPoint(lx0, ly0, b.height, camX, camY);
      const lhBaseBL = projectRoofPoint(lx0, ly0 + lh, b.height, camX, camY);
      const lhBaseBR = projectRoofPoint(lx0 + lw, ly0 + lh, b.height, camX, camY);
      const lhTopTL = projectRoofPoint(lx0, ly0, b.height + 24, camX, camY);
      const lhTopTR = projectRoofPoint(lx0 + lw, ly0, b.height + 24, camX, camY);
      const lhTopBL = projectRoofPoint(lx0, ly0 + lh, b.height + 24, camX, camY);
      const lhTopBR = projectRoofPoint(lx0 + lw, ly0 + lh, b.height + 24, camX, camY);

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(lhBaseTL.x + 8, lhBaseTL.y + 8, lhBaseBR.x - lhBaseBL.x, lhBaseBL.y - lhBaseTL.y);
      // South wall of lift housing
      ctx.fillStyle = '#525864';
      ctx.beginPath();
      ctx.moveTo(lhBaseBL.x, lhBaseBL.y);
      ctx.lineTo(lhBaseBR.x, lhBaseBR.y);
      ctx.lineTo(lhTopBR.x, lhTopBR.y);
      ctx.lineTo(lhTopBL.x, lhTopBL.y);
      ctx.closePath();
      ctx.fill();
      // Roof of lift housing
      ctx.fillStyle = '#64748b';
      ctx.fillRect(lhTopTL.x, lhTopTL.y, lhTopTR.x - lhTopTL.x, lhTopBL.y - lhTopTL.y);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(lhTopTL.x, lhTopTL.y, lhTopTR.x - lhTopTL.x, lhTopBL.y - lhTopTL.y);
    }

    // Crisp South London council tower rooftop block plaque (HERON HOUSE, KESTREL HOUSE, MILLBROOK COURT, etc.)
    if (b.blockName && rw > 120 && rh > 80) {
      const plaqueW = Math.min(rw - 24, b.blockName.length * 8.5 + 24);
      const px = rTL.x + (rw - plaqueW) * 0.5;
      const py = rTL.y + rh - 24;
      ctx.fillStyle = b.style === 'safe_house' ? 'rgba(12, 39, 68, 0.92)' : 'rgba(15, 23, 42, 0.84)';
      ctx.fillRect(px, py, plaqueW, 18);
      ctx.strokeStyle = b.style === 'safe_house' ? '#38bdf8' : 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px, py, plaqueW, 18);
      ctx.fillStyle = b.style === 'safe_house' ? '#bae6fd' : '#e2e8f0';
      ctx.font = '800 10px "DIN Condensed", "Arial Narrow", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.blockName, px + plaqueW * 0.5, py + 9.5);
    }

    if (b.hasCommsAntennas) {
      const antBase = projectRoofPoint(x0 + b.w * 0.72, y0 + b.h * 0.28, b.height, camX, camY);
      const antTip = projectRoofPoint(x0 + b.w * 0.72, y0 + b.h * 0.28, b.height + 54, camX, camY);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(antBase.x, antBase.y);
      ctx.lineTo(antTip.x, antTip.y);
      // Crossbars
      ctx.moveTo(antTip.x - 7, antTip.y + 8);
      ctx.lineTo(antTip.x + 7, antTip.y + 8);
      ctx.moveTo(antTip.x - 5, antTip.y + 15);
      ctx.lineTo(antTip.x + 5, antTip.y + 15);
      ctx.stroke();

      // Blinking red aviation warning light on tower mast
      if (Math.sin(time * 4.2 + b.x * 0.01) > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(antTip.x, antTip.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Coldharbour Walk-Ups: Galvanized Steel Rooftop Water Tanks!
    if (b.hasWaterTanks && rw > 120) {
      for (const txFrac of [0.22, 0.76]) {
        const tx = rTL.x + rw * txFrac;
        const ty = rTL.y + rh * 0.45;
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(tx - 11, ty - 7, 26, 18);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(tx - 13, ty - 10, 24, 16);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(tx - 13, ty - 10, 24, 16);
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(tx - 5, ty - 2, 3.5, 0, Math.PI * 2);
        ctx.arc(tx + 5, ty - 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (b.style === 'grow_house' && rw > 120 && rh > 80) {
      // Three large spinning rooftop extractor fans with subtle green indoor exhaust glow
      const fanFracs = [0.22, 0.5, 0.78];
      for (let f = 0; f < fanFracs.length; f++) {
        const fx = rTL.x + rw * fanFracs[f];
        const fy = rTL.y + rh * 0.48;
        const housing = 34;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(fx - housing * 0.5 + 4, fy - housing * 0.5 + 4, housing, housing);
        ctx.fillStyle = '#334155';
        ctx.fillRect(fx - housing * 0.5, fy - housing * 0.5, housing, housing);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(fx - housing * 0.5, fy - housing * 0.5, housing, housing);

        // Dark circular vent shaft with subtle green inner glow
        ctx.fillStyle = '#09140f';
        ctx.beginPath();
        ctx.arc(fx, fy, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(34, 197, 94, 0.26)';
        ctx.beginPath();
        ctx.arc(fx, fy, 9.5, 0, Math.PI * 2);
        ctx.fill();

        // Spinning 4-blade extractor impeller
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(time * (6.2 + f * 0.8) + f * 1.1);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.6;
        for (let bIdx = 0; bIdx < 4; bIdx++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(10, 0);
          ctx.stroke();
        }
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (b.hasVents && rw > 70 && rh > 60) {
      ctx.fillStyle = '#3b424d';
      ctx.fillRect(rTL.x + pad + 10, rTL.y + pad + 10, 26, 20);
      ctx.strokeStyle = '#1b1f26';
      ctx.lineWidth = 1;
      ctx.strokeRect(rTL.x + pad + 10, rTL.y + pad + 10, 26, 20);
      ctx.fillStyle = '#191d24';
      ctx.beginPath();
      ctx.arc(rTL.x + pad + 23, rTL.y + pad + 20, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (b.hasSkylight && rw > 90 && rh > 80) {
      ctx.fillStyle = '#1f3347';
      ctx.fillRect(rTL.x + rw * 0.35, rTL.y + rh * 0.35, rw * 0.3, rh * 0.24);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rTL.x + rw * 0.35, rTL.y + rh * 0.35, rw * 0.3, rh * 0.24);
    }

    if (b.hasSatelliteDishes && rw > 60 && rh > 50) {
      const dishes = [
        [rTL.x + pad + 18, rTL.y + rh - pad - 14],
        [rTL.x + rw - pad - 18, rTL.y + pad + 16],
      ];
      for (const [dx, dy] of dishes) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(dx, dy, 6.5, 4.5, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    if (b.style === 'spray_garage') {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fillRect(rTL.x + pad, rTL.y + pad, rw - pad * 2, rh - pad * 2);
      if (rw > 110) {
        ctx.fillStyle = '#34d399';
        ctx.font = '800 16px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SPRAY LOCK-UP', rTL.x + rw * 0.5, rTL.y + rh * 0.5);
      }
    } else if (b.style === 'supermarket') {
      // SAINSBURIES SUPERSTORE ROOFTOP: Signature orange perimeter parapet, HVAC chillers & giant rooftop branding!
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 4;
      ctx.strokeRect(rTL.x + 3, rTL.y + 3, rw - 6, rh - 6);

      // Large orange corporate rooftop branding banner
      const bannerW = Math.min(rw - 48, 360);
      const bannerH = 62;
      const bx = rTL.x + (rw - bannerW) * 0.5;
      const by = rTL.y + rh * 0.5 - bannerH * 0.5;
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(bx, by, bannerW, bannerH);
      ctx.strokeStyle = '#ffedd5';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 3, by + 3, bannerW - 6, bannerH - 6);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 34px "DIN Condensed", "Arial Narrow", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SAINSBURIES', bx + bannerW * 0.5, by + bannerH * 0.42);
      ctx.fillStyle = '#ffedd5';
      ctx.font = '800 11px ui-monospace, Menlo, monospace';
      ctx.fillText('SUPERSTORE · OPEN 24 HOURS', bx + bannerW * 0.5, by + bannerH * 0.8);

      // Rooftop HVAC refrigeration chiller units
      for (const [fx, fy] of [
        [0.18, 0.22],
        [0.82, 0.22],
        [0.18, 0.78],
        [0.82, 0.78],
      ] as Array<[number, number]>) {
        const hx = rTL.x + rw * fx - 24;
        const hy = rTL.y + rh * fy - 16;
        ctx.fillStyle = '#334155';
        ctx.fillRect(hx, hy, 48, 32);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(hx, hy, 48, 32);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hx + 14, hy + 16, 8, 0, Math.PI * 2);
        ctx.arc(hx + 34, hy + 16, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();

  if (b.sign) {
    drawShopfrontSign(ctx, b, textures, camX, camY, time);
  }
}

function drawWallWindows(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  b: Building,
  isShopFront: boolean,
  rowCount = 3,
  windowGlow = 0.72
): void {
  const edgeLen = Math.hypot(bx - ax, by - ay);
  const cols = Math.max(2, Math.min(10, Math.floor(edgeLen / 36)));
  const rows = rowCount;
  const seedBase = Math.floor(b.x + b.y);

  for (let row = 0; row < rows; row++) {
    const v0 = 0.10 + row * (0.80 / rows);
    const v1 = v0 + 0.52 / rows;
    for (let col = 0; col < cols; col++) {
      const u0 = (col + 0.2) / cols;
      const u1 = (col + 0.8) / cols;

      const lerp = (u: number, v: number) => ({
        x: (1 - v) * (ax + (bx - ax) * u) + v * (dx + (cx - dx) * u),
        y: (1 - v) * (ay + (by - ay) * u) + v * (dy + (cy - dy) * u),
      });

      const p1 = lerp(u0, v0);
      const p2 = lerp(u1, v0);
      const p3 = lerp(u1, v1);
      const p4 = lerp(u0, v1);

      const litHash = (seedBase + row * 17 + col * 31) % 11;
      if (isShopFront && row === 0) {
        ctx.fillStyle = `rgba(254, 240, 138, ${(0.42 + windowGlow * 0.42).toFixed(2)})`;
      } else if (litHash < 4) {
        ctx.fillStyle =
          windowGlow > 0.35
            ? `rgba(253, 224, 71, ${(0.22 + windowGlow * 0.52).toFixed(2)})`
            : 'rgba(51, 65, 85, 0.72)';
      } else if (litHash === 4) {
        ctx.fillStyle = `rgba(147, 197, 253, ${(0.22 + windowGlow * 0.26).toFixed(2)})`;
      } else {
        ctx.fillStyle = 'rgba(12, 16, 22, 0.74)';
      }

      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/**
 * Draws iconic red London double-decker buses in 2.5D extrusion neatly inside curbside bus bays.
 */
export function drawParkedBus25D(
  ctx: CanvasRenderingContext2D,
  bus: ParkedBus,
  _camX: number,
  _camY: number
): void {
  const isHoriz = bus.w >= bus.h;
  const length = isHoriz ? bus.w : bus.h;
  const width = isHoriz ? bus.h : bus.w;
  const cx = bus.x + bus.w * 0.5;
  const cy = bus.y + bus.h * 0.5;
  const angle = isHoriz ? 0 : Math.PI / 2;

  drawSculptedVehicle25D(ctx, {
    x: cx,
    y: cy,
    angle,
    length,
    width,
    bodyColor: '#dc2626',
    roofColor: '#ef4444',
    accentColor: '#facc15',
    modelId: 'ai_double_decker_bus',
    steerAngle: 0,
    ldx: 0,
    ldy: 0,
    lightsOn: false,
    braking: false,
    busRoute: bus.route,
    time: 0,
    hideBeam: true,
  });
}

/**
 * Draws concrete council estate bollards (with reflective yellow bands) and urban plane trees.
 */
export function drawBollardsAndTrees(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cell = gridRow[col];

      for (let i = 0; i < cell.bollards.length; i++) {
        const bol = cell.bollards[i];
        if (bol.x < left || bol.x > right || bol.y < top || bol.y > bottom) continue;

        // Soft contact AO shadow (no hard cartoon stroke)
        ctx.fillStyle = 'rgba(4, 6, 10, 0.24)';
        ctx.beginPath();
        ctx.arc(bol.x + 2.5, bol.y + 3.5, bol.radius + 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(2, 4, 8, 0.42)';
        ctx.beginPath();
        ctx.arc(bol.x + 1.5, bol.y + 2, bol.radius + 1, 0, Math.PI * 2);
        ctx.fill();

        // Yellow-and-black anti-vehicle steel/concrete estate bollard
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(bol.x, bol.y, bol.radius, 0, Math.PI * 2);
        ctx.fill();

        const midP = projectRoofPoint(bol.x, bol.y, 11, camX, camY);
        const topP = projectRoofPoint(bol.x, bol.y, 20, camX, camY);

        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = bol.radius * 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bol.x, bol.y);
        ctx.lineTo(topP.x, topP.y);
        ctx.stroke();

        // High-contrast reflective yellow hazard collar band
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = bol.radius * 1.25;
        ctx.beginPath();
        ctx.moveTo(midP.x, midP.y);
        ctx.lineTo(topP.x, topP.y);
        ctx.stroke();

        // Charcoal cap
        ctx.fillStyle = '#27272a';
        ctx.beginPath();
        ctx.arc(topP.x, topP.y, bol.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineCap = 'butt';
      }

      for (let i = 0; i < cell.trees.length; i++) {
        const t = cell.trees[i];
        if (t.x + t.r < left || t.x - t.r > right || t.y + t.r < top || t.y - t.r > bottom) continue;
        ctx.fillStyle = 'rgba(3, 6, 10, 0.26)';
        ctx.beginPath();
        ctx.arc(t.x + 8, t.y + 9, t.r * 1.08, 0, Math.PI * 2);
        ctx.fill();

        const canopy = projectRoofPoint(t.x, t.y, 30, camX, camY);
        ctx.fillStyle = '#1b3020';
        ctx.beginPath();
        ctx.arc(canopy.x, canopy.y, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#26422d';
        ctx.beginPath();
        ctx.arc(canopy.x - t.r * 0.2, canopy.y - t.r * 0.2, t.r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/**
 * Draws The Viaduct Arches Red-Brick Railway Viaduct ON THE TOP LAYER (above BOTH cars AND pedestrians!)
 */
export function drawRailwayViaduct(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  trainX: number
): void {
  const vd = map.viaduct;
  const left = Math.max(0, camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN);
  const right = Math.min(map.worldSize, camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN);
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  if (vd.y + vd.h + 180 < top || vd.y - 180 > bottom) return;

  const y0 = vd.y;
  const y1 = vd.y + vd.h;
  const rTL = projectRoofPoint(left, y0, vd.height, camX, camY);
  const rTR = projectRoofPoint(right, y0, vd.height, camX, camY);
  const rBL = projectRoofPoint(left, y1, vd.height, camX, camY);
  const rBR = projectRoofPoint(right, y1, vd.height, camX, camY);

  ctx.save();

  ctx.fillStyle = 'rgba(4, 6, 9, 0.55)';
  ctx.fillRect(left, y1, right - left, 26);

  const drawViaductWall = (baseY: number, topY: number, shade: number) => {
    ctx.beginPath();
    ctx.moveTo(left, baseY);
    ctx.lineTo(right, baseY);
    ctx.lineTo(rTR.x, topY);
    ctx.lineTo(rTL.x, topY);
    ctx.closePath();
    ctx.fillStyle = textures.redBrick ?? '#6b2f24';
    ctx.fill();
    ctx.fillStyle = `rgba(12, 8, 7, ${shade})`;
    ctx.fill();

    for (const arch of vd.arches) {
      if (arch.x + arch.w < left - 120 || arch.x > right + 120) continue;
      const archCX = arch.x + arch.w * 0.5;
      const archR = arch.w * 0.46;
      const archTopY = baseY + (topY - baseY) * 0.62;

      ctx.strokeStyle = '#8f4031';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(archCX, baseY, archR + 3, Math.PI, 0, baseY > topY ? false : true);
      ctx.stroke();

      ctx.fillStyle = 'rgba(8, 10, 14, 0.48)';
      ctx.beginPath();
      ctx.moveTo(arch.x + 8, baseY);
      ctx.lineTo(arch.x + 8, archTopY);
      ctx.quadraticCurveTo(
        archCX,
        archTopY - (baseY > topY ? 22 : -22),
        arch.x + arch.w - 8,
        archTopY
      );
      ctx.lineTo(arch.x + arch.w - 8, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(archCX, baseY);
      ctx.lineTo(archCX, archTopY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (arch.label) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(archCX - 48, archTopY - 8, 96, 12);
        ctx.fillStyle = '#111827';
        ctx.font = '800 8px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(arch.label, archCX, archTopY - 2);
      }

      // Authentic brick-attached South London spray-paint tag on the red-brick viaduct pier beside each arch
      const pierX = arch.x + arch.w + 46;
      if (pierX > left + 22 && pierX < right - 22) {
        const wallVert = topY - baseY;
        const pierY = baseY + wallVert * 0.28;
        const pIdx = Math.abs(Math.floor(arch.x / 97));
        const fillCol = GRAFFITI_FILLS[pIdx % GRAFFITI_FILLS.length];
        const accentCol = GRAFFITI_FILLS[(pIdx + 2) % GRAFFITI_FILLS.length];
        const tag = GRAFFITI_TAGS[pIdx % GRAFFITI_TAGS.length];

        ctx.save();
        ctx.translate(pierX, pierY);
        ctx.scale(1, Math.max(0.42, Math.min(0.82, Math.abs(wallVert) / 38)));

        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.ellipse(0, 1, 22, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = accentCol;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-18, 6);
        ctx.quadraticCurveTo(0, 8.5, 18, 5);
        ctx.stroke();

        ctx.globalAlpha = 0.58;
        ctx.strokeStyle = fillCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-10, 3);
        ctx.lineTo(-10, 9);
        ctx.moveTo(8, 3);
        ctx.lineTo(8, 8);
        ctx.stroke();

        ctx.font = 'italic 900 12px Impact, "DIN Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = '#0c0d10';
        ctx.strokeText(tag, 0, 0);
        ctx.fillStyle = fillCol;
        ctx.fillText(tag, 0, 0);

        // Mortar lines bleeding through the sprayed paint
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = '#18120e';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-20, -3);
        ctx.lineTo(20, -3);
        ctx.moveTo(-20, 3);
        ctx.lineTo(20, 3);
        ctx.stroke();
        ctx.restore();
      }
    }
  };

  if (rBL.y < y1) {
    drawViaductWall(y1, rBL.y, 0.22);
  } else if (rTL.y > y0) {
    drawViaductWall(y0, rTL.y, 0.2);
  }

  const deckY = rTL.y;
  const deckH = rBL.y - rTL.y;
  const deckX = rTL.x;
  const deckW = rTR.x - rTL.x;

  ctx.fillStyle = '#2d2b28';
  ctx.fillRect(deckX, deckY, deckW, deckH);

  ctx.fillStyle = '#783428';
  ctx.fillRect(deckX, deckY, deckW, 14);
  ctx.fillRect(deckX, deckY + deckH - 14, deckW, 14);
  ctx.strokeStyle = '#3b1913';
  ctx.lineWidth = 2;
  ctx.strokeRect(deckX, deckY, deckW, 14);
  ctx.strokeRect(deckX, deckY + deckH - 14, deckW, 14);

  const track1Y = deckY + deckH * 0.34;
  const track2Y = deckY + deckH * 0.66;
  const railGauge = 18;

  ctx.fillStyle = '#3d332a';
  const startSleeper = Math.floor(deckX / 18) * 18;
  for (let sx = startSleeper; sx < deckX + deckW; sx += 18) {
    ctx.fillRect(sx, track1Y - 13, 6, 26);
    ctx.fillRect(sx, track2Y - 13, 6, 26);
  }

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.5;
  for (const ty of [track1Y, track2Y]) {
    ctx.beginPath();
    ctx.moveTo(deckX, ty - railGauge * 0.5);
    ctx.lineTo(deckX + deckW, ty - railGauge * 0.5);
    ctx.moveTo(deckX, ty + railGauge * 0.5);
    ctx.lineTo(deckX + deckW, ty + railGauge * 0.5);
    ctx.stroke();
  }

  // Active British "SOUTHERN" 4-Car Commuter Train (Green, White & Yellow Warning Front!)
  const projectedTrain = projectRoofPoint(trainX, y0 + vd.h * 0.34, vd.height, camX, camY);
  const carriageCount = 4;
  const carriageW = 152;
  const carriageH = 26;
  const totalTrainW = carriageCount * (carriageW + 6);
  if (projectedTrain.x + totalTrainW > deckX - 100 && projectedTrain.x < deckX + deckW + 100) {
    for (let c = 0; c < carriageCount; c++) {
      const cx = projectedTrain.x + c * (carriageW + 6);
      const cy = track1Y - carriageH * 0.5;
      // Soft viaduct deck shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(cx + 4, cy + 5, carriageW, carriageH);
      // Crisp white upper roof/body shell
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx, cy, carriageW, carriageH);
      // Iconic Southern Railway forest-green side & roof bands
      ctx.fillStyle = '#15803d';
      ctx.fillRect(cx, cy, carriageW, 6);
      ctx.fillRect(cx, cy + carriageH - 6, carriageW, 6);
      // Lime-green Southern accent pinstripe
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(cx + 2, cy + 6, carriageW - 4, 1.5);
      ctx.fillRect(cx + 2, cy + carriageH - 7.5, carriageW - 4, 1.5);
      // Dark tinted commuter window band & roof air-con pods
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx + 12, cy + 8.5, carriageW - 24, carriageH - 17);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx + 28, cy + 9, 26, 8);
      ctx.fillRect(cx + carriageW - 54, cy + 9, 26, 8);
      // Bright yellow British Rail front & rear driver cab warning noses!
      if (c === 0) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx, cy + 1, 12, carriageH - 2);
      }
      if (c === carriageCount - 1) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx + carriageW - 12, cy + 1, 12, carriageH - 2);
      }
      // Subtle "SOUTHERN" roof stencil on middle coaches
      if (c === 1 || c === 2) {
        ctx.fillStyle = '#14532d';
        ctx.font = '900 7px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SOUTHERN', cx + carriageW * 0.5, cy + carriageH * 0.5 + 0.5);
      }
    }
    const noseX = projectedTrain.x + totalTrainW;
    const headGrad = ctx.createLinearGradient(noseX, track1Y, noseX + 120, track1Y);
    headGrad.addColorStop(0, 'rgba(254, 249, 195, 0.72)');
    headGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(noseX, track1Y - 10);
    ctx.lineTo(noseX + 120, track1Y - 30);
    ctx.lineTo(noseX + 120, track1Y + 30);
    ctx.lineTo(noseX, track1Y + 10);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(deckX, track1Y);
  ctx.lineTo(deckX + deckW, track1Y);
  ctx.moveTo(deckX, track2Y);
  ctx.lineTo(deckX + deckW, track2Y);
  ctx.stroke();

  const gantryStart = Math.floor(deckX / 280) * 280;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  for (let gx = gantryStart; gx < deckX + deckW; gx += 280) {
    ctx.beginPath();
    ctx.moveTo(gx, deckY + 4);
    ctx.lineTo(gx, deckY + deckH - 4);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders visible 2.5D galvanized steel South London streetlights (shaft, cantilevered lantern arm & cast shadow)
 * and casts warm sodium light pools onto wet asphalt automatically at dusk and night!
 */
export function drawSodiumStreetLights(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  atmosphere?: AtmosphereState,
  time?: number
): void {
  const left = camX - viewW * 0.5 - VIEWPORT_CULL_MARGIN;
  const right = camX + viewW * 0.5 + VIEWPORT_CULL_MARGIN;
  const top = camY - viewH * 0.5 - VIEWPORT_CULL_MARGIN;
  const bottom = camY + viewH * 0.5 + VIEWPORT_CULL_MARGIN;

  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);
  const glowStrength = atmosphere ? atmosphere.streetLightStrength : 0.85;
  const rainLevel = atmosphere ? atmosphere.rainIntensity : 0;
  const fogLevel = atmosphere ? atmosphere.fogIntensity : 0;
  const shX = atmosphere ? atmosphere.shadowDirX * 26 : 12;
  const shY = atmosphere ? atmosphere.shadowDirY * 26 : 15;
  const simClock = time ?? 0;

  ctx.save();
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const lights = gridRow[col].streetLights;
      for (let i = 0; i < lights.length; i++) {
        const sl = lights[i];
        if (
          sl.x + sl.radius < left ||
          sl.x - sl.radius > right ||
          sl.y + sl.radius < top ||
          sl.y - sl.radius > bottom
        ) {
          continue;
        }

        // Buzzing intermittent amber streetlight flicker on ~12% of dark alley/estate lamps (deterministic simTime)
        const isFlickerLamp = ((Math.floor(sl.x * 0.13) + Math.floor(sl.y * 0.17)) & 7) === 1;
        let lampFactor = 1;
        if (isFlickerLamp && glowStrength > 0.15) {
          const ft = simClock + sl.x * 0.01;
          const burst = Math.sin(ft * 2.1) > 0.45 && Math.sin(ft * 37.0) > 0.1;
          lampFactor = burst ? 0.22 : 1;
        }

        // Warm orange sodium tarmac light pool (turns on smoothly at dusk & night!)
        if (glowStrength > 0.04) {
          const r = sl.radius * (0.85 + 0.25 * glowStrength);
          ctx.globalAlpha = Math.min(1, glowStrength * (sl.intensity * 1.55) * lampFactor);
          ctx.drawImage(textures.sodiumGlow, sl.x - r, sl.y - r, r * 2, r * 2);
          ctx.globalAlpha = 1;

          // Wet tarmac specular puddle reflections shimmering beneath streetlamps during UK rain
          if (rainLevel > 0.15 && glowStrength > 0.12 && lampFactor > 0.35) {
            const shimmer = 0.78 + 0.22 * Math.sin(simClock * 3.8 + sl.x * 0.03 + sl.y * 0.02);
            const wetAlpha = Math.min(0.28, rainLevel * glowStrength * 0.26 * shimmer);
            ctx.fillStyle = `rgba(253, 224, 71, ${wetAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(sl.x - 9, sl.y + 16, 18 + rainLevel * 10, 5.5 + rainLevel * 2.5, -0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(254, 249, 195, ${(wetAlpha * 0.65).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(sl.x - 11, sl.y + 15.5, 9 + rainLevel * 4, 2.2, -0.18, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const head = projectRoofPoint(sl.x, sl.y, 48, camX, camY);
        const armX = head.x - 10;
        const armY = head.y - 3;

        // Long directional shadow of lamppost across pavement
        ctx.strokeStyle = 'rgba(3, 5, 9, 0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sl.x, sl.y);
        ctx.lineTo(sl.x + shX, sl.y + shY);
        ctx.stroke();

        // Dark cast-iron base collar
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(sl.x, sl.y, 4.2, 0, Math.PI * 2);
        ctx.fill();

        // Galvanized steel tapered shaft + cantilevered outreach bracket arm
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(sl.x, sl.y);
        ctx.lineTo(head.x, head.y);
        ctx.lineTo(armX, armY);
        ctx.stroke();

        // Specular steel highlight
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sl.x - 0.6, sl.y);
        ctx.lineTo(head.x - 0.6, head.y);
        ctx.stroke();

        // Cobra-head streetlamp lantern housing
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.ellipse(armX - 2, armY, 5.2, 2.8, -0.2, 0, Math.PI * 2);
        ctx.fill();

        // Bulb lens (muted frosted glass in daylight, warm glowing amber sodium at dusk/night)
        ctx.fillStyle = glowStrength > 0.12 && lampFactor > 0.4 ? '#fde68a' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(armX - 2.5, armY + 0.6, glowStrength > 0.12 ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (glowStrength > 0.2 && lampFactor > 0.3) {
          ctx.fillStyle = `rgba(251, 191, 36, ${(0.34 * glowStrength * lampFactor).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(armX - 2.5, armY + 0.6, 9.5, 0, Math.PI * 2);
          ctx.fill();

          // Soft atmospheric mist/rain lamp halo during London rain or fog
          const mistBoost = Math.max(rainLevel * 0.75, fogLevel);
          if (mistBoost > 0.22) {
            ctx.fillStyle = `rgba(253, 224, 71, ${(0.14 * glowStrength * mistBoost * lampFactor).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(armX - 2.5, armY + 0.6, 20 + mistBoost * 12, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }
  ctx.restore();
}

/**
 * Screen-space dynamic Day/Night lighting grade + UK Weather cycle (Clear, Overcast, Drizzle, Heavy Rain, London Fog)
 * plus subtle peripheral high-speed motion streaks above 58 MPH.
 * Zero-allocation deterministic loop locked to 60fps on mobile & desktop.
 */
export function drawAtmosphericDuskAndRain(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number,
  time: number,
  atmosphere?: AtmosphereState,
  speedMph = 0
): void {
  const darkness = atmosphere ? atmosphere.darkness : 0.32;
  const golden = atmosphere ? atmosphere.goldenHour : 0.15;
  const rain = atmosphere ? atmosphere.rainIntensity : 0.55;
  const fog = atmosphere ? atmosphere.fogIntensity : 0;
  const lightning = atmosphere ? atmosphere.lightningFlash : 0;
  const overcast = atmosphere && atmosphere.weather === 'OVERCAST' ? 0.12 : 0;

  ctx.save();

  // 1. Dynamic Day/Night ambient tint & peripheral vignette
  if (golden > 0.04) {
    // Warm amber-peach South London dawn/dusk sunlight wash
    ctx.fillStyle = `rgba(234, 128, 52, ${(golden * 0.14).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  if (overcast > 0) {
    ctx.fillStyle = 'rgba(100, 116, 139, 0.08)';
    ctx.fillRect(0, 0, viewW, viewH);
  }

  const centerDark = Math.max(0.0, darkness * 0.34);
  const midDark = Math.max(0.03, darkness * 0.48);
  const edgeDark = Math.min(0.76, 0.12 + darkness * 0.58);
  const vGrad = ctx.createRadialGradient(
    viewW * 0.5,
    viewH * 0.48,
    Math.min(viewW, viewH) * 0.28,
    viewW * 0.5,
    viewH * 0.5,
    Math.max(viewW, viewH) * 0.8
  );
  vGrad.addColorStop(0, `rgba(10, 18, 36, ${centerDark.toFixed(3)})`);
  vGrad.addColorStop(0.65, `rgba(8, 14, 28, ${midDark.toFixed(3)})`);
  vGrad.addColorStop(1, `rgba(4, 7, 16, ${edgeDark.toFixed(3)})`);
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. London Fog atmospheric mist veil
  if (fog > 0.02) {
    const fogGrad = ctx.createRadialGradient(
      viewW * 0.5,
      viewH * 0.5,
      Math.min(viewW, viewH) * 0.14,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.72
    );
    const fogR = darkness > 0.45 ? 115 : 190;
    const fogG = darkness > 0.45 ? 130 : 202;
    const fogB = darkness > 0.45 ? 150 : 214;
    fogGrad.addColorStop(0, `rgba(${fogR}, ${fogG}, ${fogB}, ${(fog * 0.14).toFixed(3)})`);
    fogGrad.addColorStop(0.65, `rgba(${fogR}, ${fogG}, ${fogB}, ${(fog * 0.28).toFixed(3)})`);
    fogGrad.addColorStop(1, `rgba(${fogR}, ${fogG}, ${fogB}, ${(fog * 0.46).toFixed(3)})`);
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // 3. Dynamic angled UK rainfall (parallax foreground + background drizzle layers + ground splash ripples)
  if (rain > 0.02) {
    const dropCount = Math.round(40 + rain * 155);
    const fallSpeed = 580 + rain * 220;
    const windX = -125 - rain * 75;
    // Far mist layer
    ctx.strokeStyle = `rgba(186, 214, 240, ${(0.09 + rain * 0.14).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    const farCount = Math.floor(dropCount * 0.45);
    for (let i = 0; i < farCount; i++) {
      const seedA = (i * 197.3) % 1000;
      const seedB = (i * 431.7) % 1000;
      const depth = 0.52 + (i % 3) * 0.11;
      const rawX = seedA * 1.9 + time * windX * depth - camX * 0.28 * depth;
      const rawY = seedB * 1.4 + time * fallSpeed * depth - camY * 0.28 * depth;
      const sx = ((rawX % (viewW + 120)) + (viewW + 120)) % (viewW + 120) - 60;
      const sy = ((rawY % (viewH + 120)) + (viewH + 120)) % (viewH + 120) - 60;
      const len = (9 + rain * 6) * depth;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - len * 0.26, sy + len);
    }
    ctx.stroke();

    // Crisp foreground driving-rain streaks
    ctx.strokeStyle = `rgba(219, 234, 254, ${(0.16 + rain * 0.24).toFixed(3)})`;
    ctx.lineWidth = rain > 0.7 ? 1.35 : 1.05;
    ctx.beginPath();
    for (let i = farCount; i < dropCount; i++) {
      const seedA = (i * 197.3) % 1000;
      const seedB = (i * 431.7) % 1000;
      const depth = 0.82 + (i % 4) * 0.14;
      const rawX = seedA * 1.9 + time * windX * depth - camX * 0.38 * depth;
      const rawY = seedB * 1.4 + time * fallSpeed * depth - camY * 0.38 * depth;
      const sx = ((rawX % (viewW + 120)) + (viewW + 120)) % (viewW + 120) - 60;
      const sy = ((rawY % (viewH + 120)) + (viewH + 120)) % (viewH + 120) - 60;
      const len = (12 + rain * 8.5) * depth;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - len * 0.26, sy + len);
    }
    ctx.stroke();

    // Subtle rain splash ripples in moderate-to-heavy downpour
    if (rain > 0.55) {
      ctx.strokeStyle = `rgba(219, 234, 254, ${(0.14 + (rain - 0.55) * 0.24).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 18; i++) {
        const phase = (time * 3.2 + i * 0.37) % 1;
        const sx = (((i * 251 + Math.floor(time * 3.2 + i * 0.37) * 97) % viewW) + viewW) % viewW;
        const sy = (((i * 389 + Math.floor(time * 3.2 + i * 0.37) * 61) % viewH) + viewH) % viewH;
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + phase * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // 4. Subtle peripheral radial motion streaks when flying past 58 MPH in a WHIPZ car
  if (speedMph > 58) {
    const speedFactor = Math.min(1, (speedMph - 58) / 52);
    const cx = viewW * 0.5;
    const cy = viewH * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.04;
    const innerR = Math.min(viewW, viewH) * (0.41 - speedFactor * 0.05);
    ctx.strokeStyle = `rgba(226, 232, 240, ${(0.07 + speedFactor * 0.13).toFixed(3)})`;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    const streakCount = 16;
    for (let i = 0; i < streakCount; i++) {
      const ang = (i / streakCount) * Math.PI * 2 + Math.sin(i * 1.7) * 0.08;
      const pulse = ((time * (2.6 + speedFactor * 2.2) + i * 0.31) % 1);
      const r0 = innerR + pulse * (outerR - innerR) * 0.45;
      const r1 = Math.min(outerR, r0 + 28 + speedFactor * 44);
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      ctx.moveTo(cx + cos * r0, cy + sin * r0);
      ctx.lineTo(cx + cos * r1, cy + sin * r1);
    }
    ctx.stroke();
  }

  // 5. Occasional distant storm lightning flash during Heavy Rain
  if (lightning > 0.02) {
    ctx.fillStyle = `rgba(224, 242, 254, ${(lightning * 0.26).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.restore();
}
