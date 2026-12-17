import {
  FoodShop,
  MapData,
  PlayableVehicleId,
  RobbableShop,
  StreetProp,
  TrafficVehicle,
} from './types';
import { getVisibleGridBounds } from './mapData';
import { isInViewportFrustum, SHOP_ROB_DURATION, VIEWPORT_CULL_MARGIN } from './physics';
import { projectRoofPoint } from './environmentRenderer';
import { ProceduralTextures } from './textures';
import {
  computeVehicleLocalRoofLift,
  drawSculptedVehicle25D,
  drawVehicleHeadlightBeams,
} from './vehicleRenderer';
import { drawBikeSmashOverlay } from './crashDamage';

/**
 * Draws the ground-layer counter, standing shopkeeper (raises hands up while being robbed),
 * and corrugated grey metal shutter rolled down for 90s after a robbery.
 */
export function drawRobbableShops(
  ctx: CanvasRenderingContext2D,
  shops: RobbableShop[],
  _textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  for (let i = 0; i < shops.length; i++) {
    const shop = shops[i];
    if (
      !isInViewportFrustum(
        shop.doorX,
        shop.doorY,
        90,
        90,
        camX,
        camY,
        viewW,
        viewH,
        VIEWPORT_CULL_MARGIN
      )
    ) {
      continue;
    }

    const isShuttered = shop.shutterTimer > 0;
    const isRobbing = shop.robProgress > 0.01 && !isShuttered;

    ctx.save();

    if (isShuttered) {
      // Rusted corrugated metal shutter rolled down across the doorway
      ctx.fillStyle = '#475569';
      ctx.fillRect(shop.shutterX, shop.shutterY, shop.shutterW, shop.shutterH);
      ctx.fillStyle = 'rgba(154, 52, 18, 0.28)';
      ctx.fillRect(shop.shutterX + 2, shop.shutterY + 1, shop.shutterW * 0.42, shop.shutterH - 2);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(shop.shutterX, shop.shutterY, shop.shutterW, shop.shutterH);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 1;
      if (shop.shutterW >= shop.shutterH) {
        for (let sx = shop.shutterX + 6; sx < shop.shutterX + shop.shutterW - 4; sx += 7) {
          ctx.beginPath();
          ctx.moveTo(sx, shop.shutterY + 1);
          ctx.lineTo(sx, shop.shutterY + shop.shutterH - 1);
          ctx.stroke();
        }
      } else {
        for (let sy = shop.shutterY + 6; sy < shop.shutterY + shop.shutterH - 4; sy += 7) {
          ctx.beginPath();
          ctx.moveTo(shop.shutterX + 1, sy);
          ctx.lineTo(shop.shutterX + shop.shutterW - 1, sy);
          ctx.stroke();
        }
      }

      // Peeling neon gig posters + layered South London spray-paint graffiti tags!
      const shutterTags = ['SE25', 'CROW', 'LDN', 'B-BLK', '999'];
      const tagColors = ['#facc15', '#38bdf8', '#f43f5e', '#4ade80', '#fb923c'];
      const tagText = shutterTags[i % shutterTags.length];
      const tagColor = tagColors[i % tagColors.length];
      const scx = shop.shutterX + shop.shutterW * 0.5;
      const scy = shop.shutterY + shop.shutterH * 0.5;
      ctx.save();
      ctx.translate(scx, scy);
      if (shop.shutterH > shop.shutterW) {
        ctx.rotate(-Math.PI / 2);
      }
      // Peeling gig flyer corner
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-16, -4.5, 8, 7);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(10, -3.5, 7, 6);
      ctx.font = '900 8.5px "DIN Condensed", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(9, 11, 16, 0.92)';
      ctx.strokeText(tagText, 0, 0);
      ctx.fillStyle = tagColor;
      ctx.fillText(tagText, 0, 0);
      ctx.restore();
    } else {
      // Visible interior shop counter bar + till
      ctx.fillStyle = '#78350f';
      ctx.fillRect(shop.shutterX, shop.shutterY, shop.shutterW, shop.shutterH);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(shop.shutterX, shop.shutterY, shop.shutterW, shop.shutterH);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(shop.clerkX - 6, shop.clerkY - 4, 12, 8);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(shop.clerkX - 4, shop.clerkY - 2, 4, 3);

      // Standing shopkeeper behind counter (raises hands up when being robbed!)
      ctx.save();
      ctx.translate(shop.clerkX, shop.clerkY);
      const facing =
        shop.side === 'south'
          ? Math.PI / 2
          : shop.side === 'north'
          ? -Math.PI / 2
          : shop.side === 'east'
          ? 0
          : Math.PI;
      ctx.rotate(facing);

      ctx.fillStyle = shop.keeperFightsBack ? '#92400e' : '#334155';
      ctx.beginPath();
      ctx.roundRect(-6, -8, 12, 16, 4);
      ctx.fill();

      ctx.fillStyle = '#d4a373';
      if (isRobbing) {
        const shake = Math.sin(time * 24) * 1.5;
        ctx.beginPath();
        ctx.arc(10 + shake, -10, 3.3, 0, Math.PI * 2);
        ctx.arc(10 - shake, 10, 3.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(5, -7, 2.8, 0, Math.PI * 2);
        ctx.arc(5, 7, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#8d5524';
      ctx.beginPath();
      ctx.arc(1, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
}

/**
 * Draws bright glowing amber doorway robbery markers, "ROB £XXX" badges,
 * 3-second "ROBBING..." progress rings, shuttered cooldown tags, and red alarm strobes
 * ABOVE building awnings and 2.5D roofs so every High Street shop marker is unmistakably visible!
 */
export function drawRobbableShopMarkers(
  ctx: CanvasRenderingContext2D,
  shops: RobbableShop[],
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  for (let i = 0; i < shops.length; i++) {
    const shop = shops[i];
    if (
      !isInViewportFrustum(
        shop.doorX,
        shop.doorY,
        100,
        100,
        camX,
        camY,
        viewW,
        viewH,
        VIEWPORT_CULL_MARGIN
      )
    ) {
      continue;
    }

    const isShuttered = shop.shutterTimer > 0;
    const isRobbing = shop.robProgress > 0.01 && !isShuttered;
    const pulse = 0.65 + 0.35 * Math.sin(time * 4.5 + i);

    ctx.save();

    if (isShuttered) {
      // Shuttered 90s cooldown badge + mini metal shutter strip
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(shop.doorX - 34, shop.doorY - 10, 68, 20);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(shop.doorX - 34, shop.doorY - 10, 68, 20);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '800 9.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`SHUT ${Math.ceil(shop.shutterTimer)}s`, shop.doorX, shop.doorY + 0.5);
    } else {
      // Crisp glowing CYAN shop/supermarket doorway entrance marker on pavement!
      const ringColor = isRobbing ? '#ef4444' : '#22d3ee';
      const ringHighlight = isRobbing ? '#fca5a5' : '#67e8f9';
      const glowStamp = isRobbing ? textures.redGlow : textures.cyanGlow;

      ctx.globalAlpha = 0.85 * pulse;
      ctx.drawImage(glowStamp, shop.doorX - 46, shop.doorY - 46, 92, 92);
      ctx.globalAlpha = 1;

      // Glowing cyan doorway mat fill
      ctx.fillStyle = isRobbing
        ? 'rgba(239, 68, 68, 0.34)'
        : `rgba(6, 182, 212, ${0.22 + 0.14 * pulse})`;
      ctx.beginPath();
      ctx.arc(shop.doorX, shop.doorY, 21 + pulse * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Crisp pulsing cyan doorway ring
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = isRobbing ? 3.4 : 2.6;
      ctx.setLineDash(isRobbing ? [] : [7, 4]);
      ctx.beginPath();
      ctx.arc(shop.doorX, shop.doorY, 21 + pulse * 2.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!isRobbing) {
        // High-contrast Cyan supermarket / corner shop entrance tag
        ctx.fillStyle = 'rgba(6, 20, 30, 0.94)';
        ctx.fillRect(shop.doorX - 78, shop.doorY - 10, 156, 20);
        ctx.strokeStyle = ringHighlight;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(shop.doorX - 78, shop.doorY - 10, 156, 20);
        ctx.fillStyle = '#ecfeff';
        ctx.font = '900 9px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SUPERMARKET — ENTER / ROB', shop.doorX, shop.doorY + 0.5);
      } else {
        // 3-Second Circular "ROBBING..." Progress Ring!
        const pct = Math.min(1, shop.robProgress / SHOP_ROB_DURATION);
        ctx.fillStyle = 'rgba(9, 11, 16, 0.9)';
        ctx.beginPath();
        ctx.arc(shop.doorX, shop.doorY, 31, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(shop.doorX, shop.doorY, 28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(shop.doorX, shop.doorY, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.font = '800 9.5px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ROBBING...', shop.doorX, shop.doorY - 4);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 10.5px ui-monospace, Menlo, monospace';
        ctx.fillText(`${Math.round(pct * 100)}%`, shop.doorX, shop.doorY + 8);
      }
    }

    // Flashing Red Alarm Strobe above doorway when recently robbed!
    if (shop.alarmTimer > 0 && Math.floor(time * 10) % 2 === 0) {
      ctx.drawImage(textures.redGlow, shop.doorX - 56, shop.doorY - 56, 112, 112);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(shop.doorX, shop.doorY, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Draws all dense South London 2.5D street props using O(1) 3x3 spatial grid culling.
 */
export function drawStreetProps(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    const gridRow = map.cityGrid[row];
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const props = gridRow[col].props;
      for (let i = 0; i < props.length; i++) {
        drawSingleStreetProp(ctx, props[i], camX, camY, viewW, viewH, time);
      }
    }
  }
}

function drawSingleStreetProp(
  ctx: CanvasRenderingContext2D,
  p: StreetProp,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  if (
    !isInViewportFrustum(
      p.x,
      p.y,
      Math.max(p.w, p.h) + 30,
      Math.max(p.w, p.h) + 30,
      camX,
      camY,
      viewW,
      viewH,
      VIEWPORT_CULL_MARGIN
    )
  ) {
    return;
  }

  ctx.save();

    // Gatso road calibration speed stripes (painted on adjacent tarmac in world space)
    if (p.kind === 'gatso_camera') {
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
      ctx.lineWidth = 2;
      if (p.gatsoAxis === 'horizontal') {
        const stripeY = p.y + 24;
        for (let s = -42; s <= 42; s += 14) {
          ctx.beginPath();
          ctx.moveTo(p.x + s, stripeY);
          ctx.lineTo(p.x + s, stripeY + 52);
          ctx.stroke();
        }
      } else {
        const stripeX = p.x < 4500 ? p.x + 24 : p.x - 76;
        for (let s = -42; s <= 42; s += 14) {
          ctx.beginPath();
          ctx.moveTo(stripeX, p.y + s);
          ctx.lineTo(stripeX + 52, p.y + s);
          ctx.stroke();
        }
      }
    }

    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (p.smashed) {
      ctx.globalAlpha = 0.65;
    }

    const hw = p.w * 0.5;
    const hh = p.h * 0.5;

    switch (p.kind) {
      case 'market_stall_prop': {
        // Human-scale South London High Street folding market table with neat fruit & clothing crates
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(-hw + 2, -hh + 3, p.w, p.h);
        if (p.smashed) {
          // Scattered crates & splintered table top
          ctx.fillStyle = '#78350f';
          ctx.fillRect(-hw + 2, -hh + 4, 14, 9);
          ctx.fillRect(6, -5, 13, 8);
          ctx.fillStyle = p.color ?? '#1e293b';
          ctx.fillRect(-8, 1, 18, 7);
        } else {
          // Folding metal frame & wooden trestle tabletop
          ctx.fillStyle = '#475569';
          ctx.fillRect(-hw - 1, -hh - 1, p.w + 2, p.h + 2);
          ctx.fillStyle = '#92400e';
          ctx.fillRect(-hw, -hh, p.w, p.h);
          // Neat cloth runner across rear half of table
          ctx.fillStyle = p.color ?? '#1e3a8a';
          ctx.fillRect(-hw + 2, -hh + 2, p.w - 4, p.h * 0.44);
          // Neat fruit & clothing crates along front half
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-hw + 3, 0, 14, hh - 2);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(-hw + 5, 1.5, 10, hh - 5);

          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-7, 0, 14, hh - 2);
          ctx.fillStyle = '#84cc16';
          ctx.fillRect(-5, 1.5, 10, hh - 5);

          ctx.fillStyle = '#1e293b';
          ctx.fillRect(hw - 17, 0, 14, hh - 2);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(hw - 15, 1.5, 10, hh - 5);

          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(-hw, -hh, p.w, p.h);
        }
        break;
      }

      case 'wheelie_bin': {
        // Overflowing South London dark-green / black council wheelie bin
        const isGreenCouncil = p.id % 2 === 0;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(-hw + 2, -hh + 2, p.w, p.h);
        ctx.fillStyle = p.smashed ? '#1f2937' : isGreenCouncil ? '#14532d' : '#111827';
        ctx.fillRect(-hw, -hh, p.w, p.h);
        ctx.strokeStyle = isGreenCouncil ? '#22c55e' : '#475569';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-hw, -hh, p.w, p.h);
        // Propped-open lid bar + overflowing black rubbish bag peeking out!
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, -hh + 2, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-2, -hh - 1, 3.5, 2.5);
        ctx.fillStyle = isGreenCouncil ? '#166534' : '#334155';
        ctx.fillRect(-hw + 2, -hh + 2, p.w - 4, 3);
        break;
      }

      case 'bin_bags': {
        // Overflowing glossy black bin bags piled beside council skips & alleys
        if (p.smashed) {
          ctx.fillStyle = '#111827';
          ctx.fillRect(-hw, -2, 8, 5);
          ctx.fillRect(3, 1, 7, 4);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(-4, 3, 4, 2.5);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(5, -4, 3.5, 2.5);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.46)';
          ctx.beginPath();
          ctx.ellipse(2, 2.5, hw + 1, hh + 1, 0, 0, Math.PI * 2);
          ctx.fill();
          const bags: Array<[number, number, number]> = [
            [-4, -2, 6.2],
            [4.5, -1, 5.8],
            [0, 3.5, 5.5],
          ];
          for (const [bx, by, br] of bags) {
            ctx.fillStyle = '#0f131a';
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(bx - 1.5, by - 1.5, br * 0.48, Math.PI * 1.1, Math.PI * 1.8);
            ctx.stroke();
          }
          // Tiny stray crisp packet / tin beside bin bags
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(hw - 4, hh - 3, 3.5, 2.5);
        }
        break;
      }

      case 'curb_weeds': {
        // Wild South London weeds & mossy tufts growing along cracked curbstone joints
        ctx.fillStyle = '#2d4421';
        for (let wx = -hw + 2; wx <= hw - 2; wx += 6) {
          ctx.beginPath();
          ctx.ellipse(wx, 0, 4.2, 2.4, (wx % 3) * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#4d6f33';
        for (let wx = -hw + 4; wx <= hw - 4; wx += 8) {
          ctx.beginPath();
          ctx.arc(wx, -0.5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'trolley': {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-hw, -hh, p.w, p.h);
        ctx.strokeStyle = 'rgba(203,213,225,0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        ctx.moveTo(0, -hh);
        ctx.lineTo(0, hh);
        ctx.stroke();
        // Red plastic push handle
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-hw - 1, -hh, 3, p.h);
        break;
      }

      case 'traffic_cone': {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(2, 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'pallet': {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(-hw + 2, -hh + 2, p.w, p.h);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-hw, -hh, p.w, p.h);
        ctx.fillStyle = '#b45309';
        for (let sy = -hh + 2; sy < hh - 2; sy += 6) {
          ctx.fillRect(-hw + 1, sy, p.w - 2, 3.5);
        }
        break;
      }

      case 'bus_shelter': {
        if (p.smashed) {
          // Shattered glass & bent steel frame
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-hw, -hh + 2);
          ctx.lineTo(hw - 6, hh - 4);
          ctx.stroke();
          ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.fillRect(-14, -4, 6, 5);
          ctx.fillRect(4, 2, 7, 4);
          ctx.fillRect(14, -5, 5, 5);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.fillRect(-hw + 4, -hh + 5, p.w, p.h);
          // Glass shelter roof & dark steel frame
          ctx.fillStyle = 'rgba(147, 197, 253, 0.28)';
          ctx.fillRect(-hw, -hh, p.w, p.h);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2.2;
          ctx.strokeRect(-hw, -hh, p.w, p.h);
          // Glowing bus timetable panel + Red London Bus roundel dot
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(-hw + 4, -hh + 3, 12, p.h - 6);
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.arc(hw - 7, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1d4ed8';
          ctx.fillRect(hw - 12, -1.2, 10, 2.4);
        }
        break;
      }

      case 'skip': {
        // Solid metal builder's construction skip
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.fillRect(-hw + 4, -hh + 5, p.w, p.h);
        ctx.fillStyle = p.color ?? '#eab308';
        ctx.fillRect(-hw, -hh, p.w, p.h);
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2;
        ctx.strokeRect(-hw, -hh, p.w, p.h);
        // Dark rubble interior
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect(-hw + 5, -hh + 4, p.w - 10, p.h - 8);
        ctx.fillStyle = '#78716c';
        ctx.fillRect(-10, -4, 9, 6);
        ctx.fillRect(2, -2, 8, 5);
        break;
      }

      case 'phone_box': {
        // Iconic K6 Red London Telephone Box with 2.5D domed roof
        ctx.restore();
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.fillRect(p.x - hw + 4, p.y - hh + 5, p.w, p.h);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(p.x - hw, p.y - hh, p.w, p.h);
        const topP = projectRoofPoint(p.x, p.y, 26, camX, camY);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(topP.x - hw, topP.y - hh, p.w, p.h);
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(topP.x - hw + 1.5, topP.y - hh + 1.5, p.w - 3, p.h - 3);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(topP.x - 4, topP.y - 4, 8, 8);
        break;
      }

      case 'gatso_camera': {
        // Yellow UK Gatso Speed Camera box on grey steel post
        ctx.restore();
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(p.x + 3, p.y + 4, 8, 0, Math.PI * 2);
        ctx.fill();

        const head = projectRoofPoint(p.x, p.y, 34, camX, camY);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();

        // Bright yellow camera housing
        ctx.fillStyle = '#facc15';
        ctx.fillRect(head.x - 7, head.y - 7, 14, 14);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(head.x - 7, head.y - 7, 14, 14);
        // Dark camera lens dot
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 3, 0, Math.PI * 2);
        ctx.fill();

        // Realistic British Gatso double white camera flash when Devon exceeds 45 mph!
        if (p.gatsoFlashTimer && p.gatsoFlashTimer > 0) {
          const elapsed = 0.72 - p.gatsoFlashTimer;
          const isPulse1 = elapsed >= 0 && elapsed <= 0.14;
          const isPulse2 = elapsed >= 0.22 && elapsed <= 0.36;
          if (isPulse1 || isPulse2) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
            ctx.beginPath();
            ctx.arc(head.x, head.y, 54, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(248, 250, 252, 0.5)';
            ctx.beginPath();
            ctx.arc(head.x, head.y, 112, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }

      case 'railing': {
        // Iron UK pedestrian guardrails along busy street corners
        ctx.fillStyle = 'rgba(3,5,9,0.28)';
        ctx.fillRect(-hw + 2, -hh + 3, p.w, p.h);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-hw, -hh, p.w, p.h);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
        ctx.fillRect(-hw, -hh, p.w, 1.2);
        break;
      }

      case 'fruit_stand': {
        // Colorful South London meat-shop & grocer pavement fruit & veg display rack!
        if (p.smashed) {
          // Scattered wooden crate slats & rolling oranges/apples/bananas
          ctx.fillStyle = '#78350f';
          ctx.fillRect(-hw + 2, -4, 14, 7);
          ctx.fillRect(5, -6, 12, 6);
          const fruits = [
            [-14, 3, '#f97316'],
            [-6, -5, '#ef4444'],
            [2, 5, '#facc15'],
            [11, 2, '#84cc16'],
            [15, -4, '#a855f7'],
            [-2, -1, '#fb923c'],
          ] as Array<[number, number, string]>;
          for (const [fx, fy, fc] of fruits) {
            ctx.fillStyle = fc;
            ctx.beginPath();
            ctx.arc(fx, fy, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Soft contact shadow
          ctx.fillStyle = 'rgba(3, 5, 9, 0.38)';
          ctx.fillRect(-hw + 2.5, -hh + 3, p.w, p.h);

          // Slanted timber produce stand frame
          ctx.fillStyle = '#6b4226';
          ctx.fillRect(-hw, -hh, p.w, p.h);

          // 6 colorful fruit & veg crates arranged in 2 neat rows!
          const crateW = (p.w - 8) / 3;
          const crateH = (p.h - 6) / 2;
          const palette = [
            ['#f97316', '#fb923c'], // Oranges
            ['#dc2626', '#f87171'], // Red apples / tomatoes
            ['#eab308', '#fef08a'], // Bananas / plantain
            ['#16a34a', '#86efac'], // Limes / greens
            ['#9333ea', '#d8b4fe'], // Plums / aubergine
            ['#65a30d', '#bef264'], // Melons / pears
          ];
          let idx = 0;
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
              const cx = -hw + 2.5 + c * (crateW + 1.5);
              const cy = -hh + 2 + r * (crateH + 1.5);
              ctx.fillStyle = '#3b2414';
              ctx.fillRect(cx, cy, crateW, crateH);
              const [darkC, brightC] = palette[idx++ % palette.length];
              ctx.fillStyle = darkC;
              ctx.fillRect(cx + 1, cy + 1, crateW - 2, crateH - 2);
              // Individual fruit dots piled inside crate
              ctx.fillStyle = brightC;
              for (let d = 0; d < 3; d++) {
                ctx.beginPath();
                ctx.arc(cx + 3 + d * (crateW * 0.28), cy + crateH * 0.5, 1.8, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // Accent striped price rail along rear edge
          ctx.fillStyle = p.color ?? '#dc2626';
          ctx.fillRect(-hw, -hh, p.w, 2.6);
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(-5, -hh + 0.5, 10, 3.2);
        }
        break;
      }

      case 'cardboard_boxes': {
        ctx.fillStyle = 'rgba(3, 5, 9, 0.34)';
        ctx.fillRect(-hw + 2, -hh + 2.5, p.w, p.h);
        if (p.smashed) {
          ctx.fillStyle = '#a16207';
          ctx.fillRect(-hw, -3, 12, 7);
          ctx.fillStyle = '#854d0e';
          ctx.fillRect(2, -5, 10, 8);
        } else {
          // Stacked taped brown delivery cartons
          ctx.fillStyle = '#a16207';
          ctx.fillRect(-hw, -hh, p.w * 0.58, p.h);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(-hw + p.w * 0.44, -hh + 2, p.w * 0.56, p.h - 2);
          // Pale parcel tape strips
          ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
          ctx.fillRect(-hw + p.w * 0.26, -hh, 2.2, p.h);
          ctx.fillRect(-hw + p.w * 0.44, -1, p.w * 0.56, 2.2);
        }
        break;
      }

      case 'milk_crates': {
        ctx.fillStyle = 'rgba(3, 5, 9, 0.35)';
        ctx.fillRect(-hw + 2, -hh + 2.5, p.w, p.h);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(-hw, -hh, p.w * 0.54, p.h);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(-hw + p.w * 0.5, -hh + 1.5, p.w * 0.5, p.h - 1.5);
        // Slatted grid pattern
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(-hw + 1, -hh + 1, p.w * 0.52 - 2, p.h - 2);
        ctx.strokeRect(-hw + p.w * 0.5 + 1, -hh + 2.5, p.w * 0.48 - 2, p.h - 3.5);
        break;
      }

      case 'street_litter': {
        // Subtle gritty South London curb litter (takeaway box, crisp packet, newsprint, can)
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.fillRect(-hw + 1, -hh + 1, 6.5, 4.5);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-2, 1, 4.5, 3);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(5, -3, 5.5, 4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(hw - 4, 2, 3, 2);
        break;
      }

      case 'street_bench': {
        ctx.fillStyle = 'rgba(3, 5, 9, 0.38)';
        ctx.fillRect(-hw + 2, -hh + 3, p.w, p.h);
        // Cast-iron armrests & frame
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-hw, -hh, 3.5, p.h);
        ctx.fillRect(hw - 3.5, -hh, 3.5, p.h);
        // Wooden seat slats
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-hw + 3, -hh + 1, p.w - 6, p.h - 2);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-hw + 3, -hh + 1.5, p.w - 6, 2.5);
        ctx.fillRect(-hw + 3, 1, p.w - 6, 2.5);
        break;
      }

      case 'post_box': {
        // Iconic Royal Mail Red Cylindrical Pillar Box with 2.5D domed cap & white collection plate
        ctx.restore();
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
        ctx.beginPath();
        ctx.arc(p.x + 3, p.y + 4, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.2, 0, Math.PI * 2);
        ctx.fill();
        const cap = projectRoofPoint(p.x, p.y, 20, camX, camY);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(cap.x, cap.y);
        ctx.stroke();
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.arc(cap.x, cap.y, 7.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(cap.x - 1.2, cap.y - 1.2, 5.2, 0, Math.PI * 2);
        ctx.fill();
        // Posting slot & white Royal Mail collection plate
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cap.x - 3.5, cap.y + 3.5, 7, 1.8);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(p.x - 2.5, p.y - 1.5, 5, 3.2);
        ctx.lineCap = 'butt';
        break;
      }

      case 'london_bin': {
        // Black-and-gold London borough street litter bin
        ctx.fillStyle = 'rgba(3, 5, 9, 0.38)';
        ctx.beginPath();
        ctx.arc(2, 2.5, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#334155';
        ctx.fillRect(-3.2, -1.2, 6.4, 2.4);
        break;
      }

      case 'bus_stop_pole': {
        // London Bus Stop pole with red & white roundel flag
        ctx.restore();
        ctx.save();
        ctx.fillStyle = 'rgba(3, 5, 9, 0.34)';
        ctx.beginPath();
        ctx.arc(p.x + 2.5, p.y + 3, 4.5, 0, Math.PI * 2);
        ctx.fill();
        const topFlag = projectRoofPoint(p.x, p.y, 32, camX, camY);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(topFlag.x, topFlag.y);
        ctx.stroke();
        // White flag sign with red London Bus roundel
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(topFlag.x - 6, topFlag.y - 8, 12, 11);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(topFlag.x - 6, topFlag.y - 8, 12, 3.5);
        ctx.beginPath();
        ctx.arc(topFlag.x, topFlag.y - 1.2, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(topFlag.x - 3.6, topFlag.y - 1.8, 7.2, 1.3);
        break;
      }

      case 'tipped_bin': {
        // Knocked-over council wheelie bin with spilled black rubbish bag & litter
        ctx.fillStyle = 'rgba(3, 5, 9, 0.36)';
        ctx.fillRect(-hw + 2, -hh + 3, p.w, p.h);
        // Tipped rectangular bin body lying sideways
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(-hw, -hh + 2, p.w * 0.62, p.h - 4);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-hw, -hh + 2, p.w * 0.62, p.h - 4);
        // Swung-open lid
        ctx.fillStyle = '#111827';
        ctx.fillRect(-hw + p.w * 0.6, -hh + 1, 3.5, p.h - 2);
        // Spilled bin bag & scattered rubbish pouring out the open mouth
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hw - 4, 1, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(hw - 1, -5, 4.5, 3);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(hw + 2, 3, 3.5, 2.5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(hw - 6, -6, 3.5, 2.5);
        break;
      }

      case 'old_couch': {
        // Fly-tipped worn South London 3-seater fabric sofa
        ctx.fillStyle = 'rgba(3, 5, 9, 0.42)';
        ctx.fillRect(-hw + 3, -hh + 3.5, p.w, p.h);
        // Backrest & worn armrests
        ctx.fillStyle = '#5c342e';
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, p.w, p.h, 3);
        ctx.fill();
        // 3 slightly sagging cushions
        ctx.fillStyle = '#7c453c';
        const cw = (p.w - 10) / 3;
        for (let c = 0; c < 3; c++) {
          ctx.fillRect(-hw + 4 + c * (cw + 1), -hh + 4, cw - 0.5, p.h - 6);
        }
        // Torn yellow foam patch on right cushion
        ctx.fillStyle = '#eab308';
        ctx.fillRect(hw - 10, 0, 4.5, 3.5);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-hw, -hh, p.w, p.h);
        break;
      }

      case 'old_mattress': {
        // Dumped stained striped spring mattress
        ctx.fillStyle = 'rgba(3, 5, 9, 0.36)';
        ctx.fillRect(-hw + 2.5, -hh + 3, p.w, p.h);
        ctx.fillStyle = '#d6d3c9';
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, p.w, p.h, 2.5);
        ctx.fill();
        // Faded blue ticking stripes
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
        ctx.lineWidth = 1.2;
        for (let sx = -hw + 4; sx < hw - 2; sx += 5) {
          ctx.beginPath();
          ctx.moveTo(sx, -hh + 1.5);
          ctx.lineTo(sx, hh - 1.5);
          ctx.stroke();
        }
        // Damp stain patch
        ctx.fillStyle = 'rgba(120, 98, 72, 0.36)';
        ctx.beginPath();
        ctx.ellipse(-2, 1, 6, 4, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 1;
        ctx.strokeRect(-hw, -hh, p.w, p.h);
        break;
      }

      case 'old_fridge': {
        // Fly-tipped weathered white upright fridge/freezer
        ctx.fillStyle = 'rgba(3, 5, 9, 0.42)';
        ctx.fillRect(-hw + 3, -hh + 3.5, p.w, p.h);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-hw, -hh, p.w, p.h);
        // Subtle rust grime patch & freezer door split seam
        ctx.fillStyle = 'rgba(154, 74, 34, 0.32)';
        ctx.fillRect(-hw + 2, hh - 6, 7, 4);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(-hw, -hh, p.w, p.h);
        ctx.beginPath();
        ctx.moveTo(-hw, -hh + p.h * 0.36);
        ctx.lineTo(hw, -hh + p.h * 0.36);
        ctx.stroke();
        // Chrome handles
        ctx.fillStyle = '#64748b';
        ctx.fillRect(hw - 3.5, -hh + 2, 2, 4);
        ctx.fillRect(hw - 3.5, -hh + p.h * 0.42, 2, 6);
        break;
      }
    }

    ctx.restore();
}

/**
 * Draws all smart AI traffic vehicles using the unified photorealistic metallic 2.5D vehicle shader.
 */
export function drawTrafficVehicles(
  ctx: CanvasRenderingContext2D,
  traffic: TrafficVehicle[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  hijackTargetId: number | null,
  time: number,
  lightStrength = 0
): void {
  let trafficBeamsDrawn = 0;
  for (let i = 0; i < traffic.length; i++) {
    const v = traffic[i];
    if (
      !isInViewportFrustum(
        v.x,
        v.y,
        v.length,
        v.length,
        camX,
        camY,
        viewW,
        viewH,
        VIEWPORT_CULL_MARGIN
      )
    ) {
      continue;
    }

    const hw = v.length * 0.5;
    const hh = v.width * 0.5;
    if (hijackTargetId === v.id) {
      const pulse = 0.65 + 0.35 * Math.sin(time * 7);
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.9 * pulse})`;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(hw, hh) + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const hazardsActive =
      (v.crashedTimer ?? 0) > 0 ||
      v.abandoned ||
      (v.incidentLockTimer ?? 0) > 0 ||
      (v.checkingPedTimer ?? 0) > 0;

    if (v.kind === 'moped') {
      drawAiTrafficMoped25D(ctx, v, hazardsActive, time);
    } else {
      if (lightStrength > 0.14 && !v.abandoned && v.hp > 0 && trafficBeamsDrawn < 12) {
        drawVehicleHeadlightBeams(
          ctx,
          v.x,
          v.y,
          v.angle,
          v.length,
          v.width,
          lightStrength * 0.86,
          v.speed < 28 || hazardsActive,
          false
        );
        trafficBeamsDrawn++;
      }

      const roofH =
        v.kind === 'double_decker_bus'
          ? 29
          : v.kind === 'box_truck'
          ? 23
          : v.kind === 'delivery_van'
          ? 16
          : 13;
      const { ldx, ldy } = computeVehicleLocalRoofLift(v.x, v.y, v.angle, roofH, camX, camY);

      drawSculptedVehicle25D(ctx, {
        x: v.x,
        y: v.y,
        angle: v.angle,
        length: v.length,
        width: v.width,
        bodyColor: v.bodyColor,
        roofColor: v.roofColor,
        modelId: `ai_${v.kind}` as PlayableVehicleId,
        steerAngle: v.steerAngle ?? 0,
        ldx,
        ldy,
        lightsOn: !v.abandoned,
        braking: v.speed < 28 || hazardsActive,
        hazardsOn: hazardsActive,
        hitFlash: v.hitFlashTimer > 0,
        wrecked: v.hp <= 0,
        busRoute: v.busRoute,
        time,
        leftDoorOpen: v.leftDoorOpen ?? 0,
        rightDoorOpen: v.rightDoorOpen ?? 0,
        rearLeftDoorOpen: v.rearLeftDoorOpen ?? 0,
        rearRightDoorOpen: v.rearRightDoorOpen ?? 0,
        smashDamage: v.smashDamage,
      });
    }

    if ((v.roadRageTimer ?? 0) > 0 && v.roadRageText) {
      ctx.save();
      ctx.font = '800 10.5px ui-sans-serif, system-ui, sans-serif';
      const txt = v.roadRageText;
      const tw = ctx.measureText(txt).width;
      const bw = tw + 14;
      const bh = 19;
      const bx = v.x - bw * 0.5;
      const by = v.y - v.width * 0.5 - 32;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, v.x, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }
}

function drawAiTrafficMoped25D(
  ctx: CanvasRenderingContext2D,
  v: TrafficVehicle,
  hazardsActive: boolean,
  time: number
): void {
  const tipped = Boolean(v.smashDamage?.tippedOnSide || v.riderEjected);
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.angle);
  if (tipped) {
    ctx.transform(1, 0, (v.smashDamage?.tippedSideDir ?? 1) * 0.34, 0.84, 0, 2.5);
  }

  // Soft ground shadow
  ctx.fillStyle = tipped ? 'rgba(0, 0, 0, 0.46)' : 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, tipped ? 3.8 : 2.5, 18, tipped ? 10.2 : 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Front & rear rubber tyres
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.roundRect(10, -2.4, 7.5, 4.8, 2);
  ctx.roundRect(-16, -2.6, 7.5, 5.2, 2);
  ctx.fill();

  // Sculpted scooter body fairing
  ctx.fillStyle = v.bodyColor;
  ctx.beginPath();
  ctx.roundRect(-12, -5.2, 24, 10.4, 4);
  ctx.fill();
  ctx.fillStyle = v.roofColor;
  ctx.beginPath();
  ctx.roundRect(5, -4.8, 7.5, 9.6, 3);
  ctx.fill();

  // Handlebars + mirrors
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(8, -8.2);
  ctx.lineTo(8, 8.2);
  ctx.stroke();

  // Headlight & tail lamp
  if (!v.abandoned && !tipped && !v.smashDamage?.headlightLeftBroken) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(13.5, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = v.speed < 28 ? '#ff2d2d' : '#ef4444';
  ctx.fillRect(-13.2, -2.4, 2.2, 4.8);

  // Blinking orange hazard indicators when stopped for crash / ped check
  if (hazardsActive && Math.floor(time * 5) % 2 === 0) {
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(12, -5.2, 1.8, 0, Math.PI * 2);
    ctx.arc(12, 5.2, 1.8, 0, Math.PI * 2);
    ctx.arc(-12, -5.2, 1.8, 0, Math.PI * 2);
    ctx.arc(-12, 5.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rear thermal box on delivery-style mopeds
  if (v.id % 2 === 0) {
    ctx.fillStyle = v.id % 4 === 0 ? '#06b6d4' : '#18181b';
    ctx.beginPath();
    ctx.roundRect(-17.5, -6.2, 10.5, 12.4, 2);
    ctx.fill();
  }

  // Helmeted rider seated on saddle (only when rider hasn't been knocked off or stepped off!)
  if (
    !v.riderEjected &&
    !v.abandoned &&
    (v.incidentLockTimer ?? 0) <= 0 &&
    (v.checkingPedTimer ?? 0) <= 0
  ) {
    // Jacket shoulders & arms reaching to handlebars
    ctx.fillStyle = v.isRecklessMoped ? '#111827' : '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-5.5, -6.6, 10.5, 13.2, 4.2);
    ctx.fill();
    ctx.strokeStyle = v.isRecklessMoped ? '#111827' : '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(2, -5.8);
    ctx.lineTo(8, -7.2);
    ctx.moveTo(2, 5.8);
    ctx.lineTo(8, 7.2);
    ctx.stroke();
    // Gloss full-face motorcycle helmet + dark visor
    ctx.fillStyle = v.isRecklessMoped ? '#09090b' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(0.8, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(3.0, 0, 2.5, -0.9, 0.9);
    ctx.fill();
  }

  if (v.smashDamage) {
    drawBikeSmashOverlay(ctx, v.smashDamage, 15, 6.5);
  }

  ctx.restore();

  // Knocked-off moped rider sprawled/sliding on tarmac after a crash!
  if (
    v.riderEjected &&
    typeof v.riderFallX === 'number' &&
    typeof v.riderFallY === 'number'
  ) {
    const fade = Math.min(1, Math.max(0.25, (v.riderFallTimer ?? 5) / 1.5));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(v.riderFallX, v.riderFallY);
    ctx.rotate(v.riderFallAngle ?? v.angle);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sprawled legs
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(-11, -5.2);
    ctx.moveTo(-2, 2);
    ctx.lineTo(-11.5, 4.6);
    ctx.stroke();

    // Rider jacket flat on asphalt
    const jacketCol = v.isRecklessMoped ? '#111827' : '#1e293b';
    ctx.fillStyle = jacketCol;
    ctx.beginPath();
    ctx.roundRect(-4, -5.2, 11, 10.4, 3.5);
    ctx.fill();

    // Outstretched arms
    ctx.strokeStyle = jacketCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, -4.5);
    ctx.lineTo(10, -8.5);
    ctx.moveTo(4, 4.5);
    ctx.lineTo(10, 8.2);
    ctx.stroke();

    // Full-face helmet + visor on ground
    ctx.fillStyle = v.isRecklessMoped ? '#09090b' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(9.5, 0, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(11.6, -2.5, 2.2, 5.0);
    ctx.restore();

    if (v.riderShoutText && (v.riderFallTimer ?? 0) > 6.5) {
      ctx.save();
      ctx.font = '800 9.5px ui-monospace, Menlo, monospace';
      const w = Math.max(58, ctx.measureText(v.riderShoutText).width + 12);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(v.riderFallX - w * 0.5, v.riderFallY - 30, w, 17, 5);
      ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(v.riderShoutText, v.riderFallX, v.riderFallY - 21.3);
      ctx.restore();
    }
  }
}

/**
 * Draws vibrant wildstyle street graffiti murals inside Viaduct Arches & estate underpasses (O(1) spatial grid).
 */
export function drawGraffitiMurals(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const list = map.cityGrid[row][col].graffiti;
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (
          !isInViewportFrustum(
            g.x + g.w * 0.5,
            g.y + g.h * 0.5,
            g.w * 0.5 + 28,
            g.h * 0.5 + 28,
            camX,
            camY,
            viewW,
            viewH,
            VIEWPORT_CULL_MARGIN
          )
        ) {
          continue;
        }

        ctx.save();
        const cx = g.x + g.w * 0.5;
        const cy = g.y + g.h * 0.5;
        const spanW = g.orientation === 'vertical' ? g.h : g.w;
        const spanH = g.orientation === 'vertical' ? g.w : g.h;
        ctx.translate(cx, cy);
        if (g.orientation === 'vertical') {
          ctx.rotate(-Math.PI / 2);
        }

        // Subtle aerosol overspray haze directly on brick/concrete (no dark sticker rectangle!)
        ctx.fillStyle = '#0c0d10';
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.ellipse(0, 1, spanW * 0.46, spanH * 0.44, -0.04, 0, Math.PI * 2);
        ctx.fill();

        // Spray-paint underline swoosh
        ctx.globalAlpha = 0.68;
        ctx.strokeStyle = g.accentColor;
        ctx.lineWidth = 1.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-spanW * 0.4, spanH * 0.36);
        ctx.quadraticCurveTo(0, spanH * 0.52, spanW * 0.42, spanH * 0.3);
        ctx.stroke();

        // Fine aerosol gravity drips running down from letters
        ctx.globalAlpha = 0.56;
        ctx.strokeStyle = g.primaryColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-spanW * 0.24, spanH * 0.2);
        ctx.lineTo(-spanW * 0.24, spanH * 0.52);
        ctx.moveTo(spanW * 0.18, spanH * 0.18);
        ctx.lineTo(spanW * 0.18, spanH * 0.46);
        ctx.stroke();

        // Weathered spray-paint lettering bonded to wall
        ctx.font = 'italic 900 16px Impact, "DIN Condensed", "Arial Narrow", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = 'rgba(10, 12, 16, 0.85)';
        ctx.strokeText(g.text, 0, 0);
        ctx.fillStyle = g.accentColor;
        ctx.fillText(g.text, 1.5, 1.2);
        ctx.fillStyle = g.primaryColor;
        ctx.fillText(g.text, 0, 0);

        // Masonry joint bleed lines over the dried paint
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = '#141210';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-spanW * 0.46, -4);
        ctx.lineTo(spanW * 0.46, -4);
        ctx.moveTo(-spanW * 0.46, 3);
        ctx.lineTo(spanW * 0.46, 3);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

/**
 * Draws elevated Crow Heath Towers concrete sky-walkways & Moorland courtyard washing lines
 * on the overhead layer using O(1) spatial grid culling.
 */
export function drawElevatedEstateFeatures(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const cell = map.cityGrid[row][col];

      // 1. Crow Heath Towers Elevated Sky-Walkways
      for (let i = 0; i < cell.elevatedWalkways.length; i++) {
        const w = cell.elevatedWalkways[i];
        if (
          !isInViewportFrustum(
            w.x + w.w * 0.5,
            w.y + w.h * 0.5,
            w.w * 0.5 + 60,
            w.h * 0.5 + 60,
            camX,
            camY,
            viewW,
            viewH,
            VIEWPORT_CULL_MARGIN
          )
        ) {
          continue;
        }

        const rTL = projectRoofPoint(w.x, w.y, w.height, camX, camY);
        const rTR = projectRoofPoint(w.x + w.w, w.y, w.height, camX, camY);
        const rBL = projectRoofPoint(w.x, w.y + w.h, w.height, camX, camY);

        ctx.save();
        ctx.fillStyle = 'rgba(4, 6, 10, 0.34)';
        ctx.fillRect(w.x + 14, w.y + 18, w.w, w.h);

        const dw = rTR.x - rTL.x;
        const dh = rBL.y - rTL.y;
        ctx.fillStyle = '#525864';
        ctx.fillRect(rTL.x, rTL.y, dw, dh);
        ctx.strokeStyle = 'rgba(186, 198, 214, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rTL.x, rTL.y, dw, dh);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.lineWidth = 1.1;
        if (dw >= dh) {
          for (let gx = rTL.x + 28; gx < rTL.x + dw - 10; gx += 28) {
            ctx.beginPath();
            ctx.moveTo(gx, rTL.y);
            ctx.lineTo(gx, rTL.y + dh);
            ctx.stroke();
          }
        } else {
          for (let gy = rTL.y + 28; gy < rTL.y + dh - 10; gy += 28) {
            ctx.beginPath();
            ctx.moveTo(rTL.x, gy);
            ctx.lineTo(rTL.x + dw, gy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2. Moorland Walk-Ups Courtyard Washing Lines
      for (let i = 0; i < cell.washingLines.length; i++) {
        const wl = cell.washingLines[i];
        const midX = (wl.x1 + wl.x2) * 0.5;
        const midY = (wl.y1 + wl.y2) * 0.5;
        if (!isInViewportFrustum(midX, midY, 120, 120, camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN)) {
          continue;
        }

        const p1 = projectRoofPoint(wl.x1, wl.y1, 36, camX, camY);
        const p2 = projectRoofPoint(wl.x2, wl.y2, 36, camX, camY);

        ctx.save();
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        const count = wl.colors.length;
        for (let c = 0; c < count; c++) {
          const t = (c + 0.5) / count;
          const gx = p1.x + (p2.x - p1.x) * t;
          const gy = p1.y + (p2.y - p1.y) * t;
          const flutter = Math.sin(time * 4.5 + i * 2 + c * 1.4) * 2.5;
          ctx.fillStyle = wl.colors[c];
          ctx.fillRect(gx - 5 + flutter * 0.5, gy - 4, 10, 8);
        }
        ctx.restore();
      }
    }
  }
}

/**
 * Draws parked civilian UK hatchbacks, saloons & industrial lorries using O(1) spatial grid culling
 * and the unified metallic 2.5D vehicle shader!
 */
export function drawParkedCivilianCars(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const parkedCars = map.cityGrid[row][col].parkedCars;
      for (let i = 0; i < parkedCars.length; i++) {
        const c = parkedCars[i];
        if (
          !isInViewportFrustum(
            c.x,
            c.y,
            c.length,
            c.length,
            camX,
            camY,
            viewW,
            viewH,
            VIEWPORT_CULL_MARGIN
          )
        ) {
          continue;
        }

        const { ldx, ldy } = computeVehicleLocalRoofLift(
          c.x,
          c.y,
          c.angle,
          c.isLorry ? 22 : c.isPoliceVan ? 18 : 12,
          camX,
          camY
        );

        drawSculptedVehicle25D(ctx, {
          x: c.x,
          y: c.y,
          angle: c.angle,
          length: c.length,
          width: c.width,
          bodyColor: c.isPoliceVan ? '#e2e8f0' : c.bodyColor,
          roofColor: c.isPoliceVan ? '#cbd5e1' : c.roofColor,
          modelId: c.isPoliceVan
            ? 'police'
            : c.isLorry
            ? 'parked_lorry'
            : c.isSaloon
            ? 'parked_saloon'
            : 'parked_hatch',
          policeArchetype: c.isPoliceVan ? 'carrier' : undefined,
          steerAngle: 0,
          ldx,
          ldy,
          lightsOn: false,
          braking: false,
          hazardsOn: (c.hp ?? 100) < (c.maxHp ?? 100),
          hitFlash: (c.hitFlashTimer ?? 0) > 0,
          wrecked: (c.hp ?? 100) <= 0,
          smashDamage: c.smashDamage,
          time: 0,
          hideBeam: true,
        });
      }
    }
  }
}

/**
 * Draws iconic South London blue council estate enamel entrance boards on twin steel posts
 * with crisp 2.5D elevation using O(1) spatial grid culling.
 */
export function drawEstateEntranceSigns(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const bounds = getVisibleGridBounds(camX, camY, viewW, viewH, VIEWPORT_CULL_MARGIN);

  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      const signs = map.cityGrid[row][col].estateSigns;
      for (let i = 0; i < signs.length; i++) {
        const s = signs[i];
        if (
          !isInViewportFrustum(
            s.x,
            s.y,
            90,
            60,
            camX,
            camY,
            viewW,
            viewH,
            VIEWPORT_CULL_MARGIN
          )
        ) {
          continue;
        }

        const boardW = Math.max(96, s.title.length * 6.4 + 22);
        const boardH = 28;
        const postHalfSpan = Math.min(34, boardW * 0.32);

        const pLeftBaseX = s.x - postHalfSpan;
        const pRightBaseX = s.x + postHalfSpan;
        const pLeftTop = projectRoofPoint(pLeftBaseX, s.y, 26, camX, camY);
        const pRightTop = projectRoofPoint(pRightBaseX, s.y, 26, camX, camY);
        const boardCenter = projectRoofPoint(s.x, s.y, 32, camX, camY);

        ctx.save();

        // Soft ground cast shadow
        ctx.fillStyle = 'rgba(3, 5, 9, 0.32)';
        ctx.fillRect(s.x - boardW * 0.46 + 5, s.y - 2, boardW * 0.92, 10);

        // Twin galvanized steel posts rising from pavement
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pLeftBaseX, s.y);
        ctx.lineTo(pLeftTop.x, pLeftTop.y);
        ctx.moveTo(pRightBaseX, s.y);
        ctx.lineTo(pRightTop.x, pRightTop.y);
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(pLeftBaseX, s.y, 3, 0, Math.PI * 2);
        ctx.arc(pRightBaseX, s.y, 3, 0, Math.PI * 2);
        ctx.fill();

        const bx = boardCenter.x - boardW * 0.5;
        const by = boardCenter.y - boardH * 0.5;
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.roundRect(bx, by, boardW, boardH, 3);
        ctx.fill();

        ctx.strokeStyle = 'rgba(248, 250, 252, 0.82)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(bx + 2.5, by + 2.5, boardW - 5, boardH - 5);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 8.5px "DIN Condensed", "Arial Narrow", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.title, boardCenter.x, boardCenter.y - 4.5);

        ctx.fillStyle = '#bfdbfe';
        ctx.font = '700 6.2px ui-monospace, Menlo, monospace';
        ctx.fillText(s.subtitle, boardCenter.x, boardCenter.y + 6.5);

        ctx.restore();
      }
    }
  }
}

/**
 * Draws glowing warm-orange "BUY FOOD" doorway markers outside walk-in Bossman chicken & burger takeaway shops.
 */
export function drawFoodShopMarkers(
  ctx: CanvasRenderingContext2D,
  foodShops: FoodShop[],
  textures: ProceduralTextures,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  for (let i = 0; i < foodShops.length; i++) {
    const shop = foodShops[i];
    if (
      !isInViewportFrustum(
        shop.doorX,
        shop.doorY,
        100,
        100,
        camX,
        camY,
        viewW,
        viewH,
        VIEWPORT_CULL_MARGIN
      )
    ) {
      continue;
    }

    const pulse = 0.65 + 0.35 * Math.sin(time * 4.2 + i * 1.3);
    ctx.save();

    ctx.globalAlpha = 0.8 * pulse;
    ctx.drawImage(textures.cyanGlow, shop.doorX - 42, shop.doorY - 42, 84, 84);
    ctx.globalAlpha = 1;

    ctx.fillStyle = `rgba(6, 182, 212, ${0.22 + 0.14 * pulse})`;
    ctx.beginPath();
    ctx.arc(shop.doorX, shop.doorY, 20 + pulse * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(shop.doorX, shop.doorY, 20 + pulse * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(6, 20, 30, 0.94)';
    ctx.fillRect(shop.doorX - 76, shop.doorY - 10, 152, 20);
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(shop.doorX - 76, shop.doorY - 10, 152, 20);
    ctx.fillStyle = '#ecfeff';
    ctx.font = '900 9px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHICKEN & WINGS — ENTER', shop.doorX, shop.doorY + 0.5);

    ctx.restore();
  }
}
