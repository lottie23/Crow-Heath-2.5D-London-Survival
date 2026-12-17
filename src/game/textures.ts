export interface ProceduralTextures {
  wetAsphalt: CanvasPattern | null;
  pavement: CanvasPattern | null;
  dirtGravel: CanvasPattern | null;
  redBrick: CanvasPattern | null;
  stockBrick: CanvasPattern | null;
  yellowBrick: CanvasPattern | null;
  slateRoof: CanvasPattern | null;
  brutalistConcrete: CanvasPattern | null;
  roofTar: CanvasPattern | null;
  corrugatedMetal: CanvasPattern | null;
  sodiumGlow: HTMLCanvasElement;
  emeraldGlow: HTMLCanvasElement;
  amberGlow: HTMLCanvasElement;
  redGlow: HTMLCanvasElement;
  blueGlow: HTMLCanvasElement;
  cyanGlow: HTMLCanvasElement;
  magentaGlow: HTMLCanvasElement;
  contactShadow: HTMLCanvasElement;
}

function makeGlowStamp(
  innerColor: string,
  midColor: string,
  outerColor: string,
  size = 96
): HTMLCanvasElement {
  const [c, gCtx] = makeOffscreen(size, size);
  const half = size * 0.5;
  const grad = gCtx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, midColor);
  grad.addColorStop(1, outerColor);
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, size, size);
  return c;
}

function makeOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Deterministic PRNG so realistic photographic South London surface grain is identical every load
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pre-renders cached realistic South London aerial/satellite surface textures at startup
 * (`ctx.createPattern` + soft multi-stop glow & contact-shadow stamps) for locked 60fps mobile perf:
 * - Weathered UK charcoal tarmac with fine stone aggregate grain, tire-wear tracks & tar-sealed cracks
 * - Grid-jointed grey London paving slabs with cement grain, damp darkening & subtle curb moss
 * - Multi-tone weathered London yellow-stock & soot-stained red brick with fine mortar courses
 * - Grainy rain-streaked precast concrete panels with formwork tie-holes & rust drips
 * - Overlapping dark Welsh slate roof tiles with subtle course lip shadows & rain sheen
 */
export function createProceduralTextures(
  targetCtx: CanvasRenderingContext2D
): ProceduralTextures {
  // 1. WEATHERED UK TARMAC (256x256 tile: fine stone aggregate, subtle damp patches & tar-sealed cracks)
  const [asphaltC, aCtx] = makeOffscreen(256, 256);
  const randA = mulberry32(101);
  aCtx.fillStyle = '#181b21';
  aCtx.fillRect(0, 0, 256, 256);

  // Organic damp tarmac variation & subtle rain-slick reflection patches
  for (let i = 0; i < 22; i++) {
    const px = randA() * 256;
    const py = randA() * 256;
    const pr = 18 + randA() * 52;
    const g = aCtx.createRadialGradient(px, py, 2, px, py, pr);
    if (i % 4 === 0) {
      // Subtle cool sky reflection on damp asphalt
      g.addColorStop(0, 'rgba(46, 62, 82, 0.24)');
      g.addColorStop(0.55, 'rgba(30, 38, 48, 0.11)');
      g.addColorStop(1, 'rgba(24, 27, 33, 0)');
    } else if (i % 4 === 1) {
      // Worn lighter stone-polished patch
      g.addColorStop(0, 'rgba(56, 61, 70, 0.18)');
      g.addColorStop(1, 'rgba(24, 27, 33, 0)');
    } else {
      // Deep damp charcoal darkening
      g.addColorStop(0, 'rgba(10, 12, 16, 0.34)');
      g.addColorStop(1, 'rgba(24, 27, 33, 0)');
    }
    aCtx.fillStyle = g;
    aCtx.fillRect(0, 0, 256, 256);
  }

  // Dense fine granite & flint stone aggregate mineral grain (photographic UK tarmac texture)
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(randA() * 256);
    const y = Math.floor(randA() * 256);
    const v = randA();
    if (v > 0.78) {
      // Tiny pale flint/granite stone chip catching ambient sky light
      aCtx.fillStyle = `rgba(195, 206, 222, ${(0.03 + randA() * 0.055).toFixed(3)})`;
    } else if (v > 0.42) {
      // Dark bitumen binder pit
      aCtx.fillStyle = `rgba(5, 7, 10, ${(0.18 + randA() * 0.16).toFixed(3)})`;
    } else {
      // Warm grey stone aggregate
      aCtx.fillStyle = `rgba(74, 80, 92, ${(0.09 + randA() * 0.1).toFixed(3)})`;
    }
    const sz = v > 0.92 ? 2 : 1.25;
    aCtx.fillRect(x, y, sz, sz);
  }

  // Realistic dark glossy bitumen tar-sealed road cracks (classic South London tarmac repairs)
  for (let c = 0; c < 7; c++) {
    let cx = randA() * 230 + 12;
    let cy = randA() * 230 + 12;
    const pts: Array<[number, number]> = [[cx, cy]];
    const segs = 5 + Math.floor(randA() * 5);
    for (let s = 0; s < segs; s++) {
      cx += (randA() - 0.5) * 32;
      cy += (randA() - 0.5) * 28;
      pts.push([cx, cy]);
    }
    // Glossy bitumen overband seam
    aCtx.strokeStyle = 'rgba(7, 9, 13, 0.72)';
    aCtx.lineWidth = c % 2 === 0 ? 2.4 : 1.4;
    aCtx.lineCap = 'round';
    aCtx.lineJoin = 'round';
    aCtx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? aCtx.moveTo(x, y) : aCtx.lineTo(x, y)));
    aCtx.stroke();

    // Subtle specular sheen along sealed tar edge
    aCtx.strokeStyle = 'rgba(130, 152, 180, 0.09)';
    aCtx.lineWidth = 0.8;
    aCtx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? aCtx.moveTo(x + 0.8, y + 0.8) : aCtx.lineTo(x + 0.8, y + 0.8)));
    aCtx.stroke();
  }

  // 2. REALISTIC LONDON PAVING SLABS (128x128: grid-jointed grey concrete flags with moss & dirt)
  const [paveC, pCtx] = makeOffscreen(128, 128);
  const randP = mulberry32(202);
  pCtx.fillStyle = '#242830';
  pCtx.fillRect(0, 0, 128, 128);
  const slab = 32;
  for (let sy = 0; sy < 128; sy += slab) {
    for (let sx = 0; sx < 128; sx += slab) {
      const base = 46 + Math.floor(randP() * 14);
      const warm = Math.floor((randP() - 0.5) * 6);
      // Individual concrete flagstone with slight directional top-left bevel catch
      pCtx.fillStyle = `rgb(${base + warm}, ${base + 2}, ${base + 6 - warm * 0.5})`;
      pCtx.fillRect(sx + 1, sy + 1, slab - 2, slab - 2);

      // Subtle bevel highlight on top/left slab edge
      pCtx.fillStyle = 'rgba(220, 228, 240, 0.045)';
      pCtx.fillRect(sx + 1, sy + 1, slab - 2, 1.5);
      pCtx.fillRect(sx + 1, sy + 1, 1.5, slab - 2);

      // Subtle damp grime gradient toward lower seam
      const grime = pCtx.createLinearGradient(sx, sy, sx, sy + slab);
      grime.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grime.addColorStop(1, `rgba(10, 13, 18, ${(0.12 + randP() * 0.16).toFixed(2)})`);
      pCtx.fillStyle = grime;
      pCtx.fillRect(sx + 1, sy + 1, slab - 2, slab - 2);

      // Natural moss & gritty dirt creeping along slab joints
      if (randP() > 0.64) {
        pCtx.fillStyle = 'rgba(58, 78, 44, 0.36)';
        pCtx.fillRect(sx + 1, sy + 1, 6 + randP() * 12, 2.2);
      }
      if (randP() > 0.72) {
        pCtx.fillStyle = 'rgba(48, 64, 36, 0.28)';
        pCtx.fillRect(sx + 1, sy + slab - 3.5, 5 + randP() * 10, 2);
      }
      // Natural hairline crack in occasional slabs
      if (randP() > 0.78) {
        pCtx.strokeStyle = 'rgba(12, 14, 18, 0.42)';
        pCtx.lineWidth = 0.8;
        pCtx.beginPath();
        pCtx.moveTo(sx + 3 + randP() * 8, sy + 4);
        pCtx.lineTo(sx + slab - 4 - randP() * 6, sy + slab - 5);
        pCtx.stroke();
      }
    }
  }
  // Recessed dark sand/grit mortar joints between slabs
  pCtx.strokeStyle = 'rgba(14, 17, 22, 0.65)';
  pCtx.lineWidth = 1.2;
  for (let i = 0; i <= 128; i += slab) {
    pCtx.beginPath();
    pCtx.moveTo(i, 0);
    pCtx.lineTo(i, 128);
    pCtx.stroke();
    pCtx.beginPath();
    pCtx.moveTo(0, i);
    pCtx.lineTo(128, i);
    pCtx.stroke();
  }
  // Fine concrete surface grain across slabs
  for (let i = 0; i < 650; i++) {
    pCtx.fillStyle = randP() > 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.03)';
    pCtx.fillRect(randP() * 128, randP() * 128, 1.5, 1.5);
  }

  // 3. RAIL YARD DIRT, GRAVEL BALLAST & WEEDY PATCHWORK
  const [dirtC, dCtx] = makeOffscreen(128, 128);
  const randD = mulberry32(303);
  dCtx.fillStyle = '#23201c';
  dCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = randD() * 128;
    const y = randD() * 128;
    const v = randD();
    dCtx.fillStyle =
      v < 0.34
        ? 'rgba(72, 64, 52, 0.45)'
        : v < 0.68
        ? 'rgba(16, 14, 12, 0.48)'
        : v < 0.88
        ? 'rgba(110, 99, 85, 0.25)'
        : 'rgba(52, 72, 40, 0.34)';
    dCtx.fillRect(x, y, 2 + randD() * 2, 1.8);
  }

  // 4. SOOT-STAINED VICTORIAN RED BRICK (96x96: multi-tone kiln bricks + fine mortar lines)
  const [redBrickC, rbCtx] = makeOffscreen(96, 96);
  const randRB = mulberry32(404);
  rbCtx.fillStyle = '#39322c'; // aged lime mortar bed
  rbCtx.fillRect(0, 0, 96, 96);
  const bw = 16;
  const bh = 8;
  for (let row = 0; row < 12; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 7; col++) {
      const bx = col * bw + offset;
      const by = row * bh;
      const tone = randRB();
      const r = Math.floor(88 + tone * 40);
      const g = Math.floor(40 + tone * 20);
      const b = Math.floor(33 + tone * 14);
      rbCtx.fillStyle = `rgb(${r},${g},${b})`;
      rbCtx.fillRect(bx + 0.9, by + 0.9, bw - 1.8, bh - 1.8);
      // Subtle top mineral catch & soot speck
      rbCtx.fillStyle = 'rgba(255, 225, 200, 0.05)';
      rbCtx.fillRect(bx + 0.9, by + 0.9, bw - 1.8, 1.1);
      if (randRB() > 0.62) {
        rbCtx.fillStyle = `rgba(14, 11, 10, ${(0.22 + randRB() * 0.24).toFixed(2)})`;
        rbCtx.fillRect(bx + 0.9, by + 0.9, bw - 1.8, bh - 1.8);
      }
    }
  }
  // Vertical London soot & rainwater weathering streaks
  for (let s = 0; s < 6; s++) {
    const sx = randRB() * 88 + 4;
    const grad = rbCtx.createLinearGradient(sx, 0, sx, 96);
    grad.addColorStop(0, 'rgba(10, 10, 12, 0.34)');
    grad.addColorStop(0.55, 'rgba(16, 14, 12, 0.14)');
    grad.addColorStop(1, 'rgba(36, 52, 28, 0.22)');
    rbCtx.fillStyle = grad;
    rbCtx.fillRect(sx, 0, 4 + randRB() * 8, 96);
  }

  // 5. AGED BROWN-BUFF LONDON STOCK BRICK (96x96)
  const [stockC, sbCtx] = makeOffscreen(96, 96);
  const randSB = mulberry32(505);
  sbCtx.fillStyle = '#3a352e'; // fine pale-grey weathered mortar
  sbCtx.fillRect(0, 0, 96, 96);
  for (let row = 0; row < 12; row++) {
    const offset = (row % 2) * 8;
    for (let col = -1; col < 7; col++) {
      const bx = col * 16 + offset;
      const by = row * 8;
      const tone = randSB();
      const r = Math.floor(86 + tone * 34);
      const g = Math.floor(67 + tone * 26);
      const b = Math.floor(48 + tone * 20);
      sbCtx.fillStyle = `rgb(${r},${g},${b})`;
      sbCtx.fillRect(bx + 0.9, by + 0.9, 14.2, 6.2);
      if (randSB() > 0.64) {
        sbCtx.fillStyle = `rgba(16, 14, 12, ${(0.18 + randSB() * 0.22).toFixed(2)})`;
        sbCtx.fillRect(bx + 0.9, by + 0.9, 14.2, 6.2);
      }
    }
  }
  for (let s = 0; s < 5; s++) {
    sbCtx.fillStyle = 'rgba(14, 13, 12, 0.2)';
    sbCtx.fillRect(randSB() * 86 + 4, 0, 3 + randSB() * 6, 96);
  }

  // 6. GRAINY RAIN-STREAKED PRECAST BRUTALIST CONCRETE PANELS (128x128)
  const [concC, cCtx] = makeOffscreen(128, 128);
  const randC = mulberry32(606);
  cCtx.fillStyle = '#535963';
  cCtx.fillRect(0, 0, 128, 128);
  // Subtle panel-to-panel tonal shift + recessed expansion joints + formwork tie holes
  for (let py = 0; py < 128; py += 32) {
    for (let px = 0; px < 128; px += 64) {
      const shade = 78 + Math.floor(randC() * 14);
      cCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
      cCtx.fillRect(px + 1, py + 1, 62, 30);
      // Formwork tie-rod holes
      cCtx.fillStyle = 'rgba(18, 21, 26, 0.48)';
      cCtx.fillRect(px + 10, py + 14, 2, 2);
      cCtx.fillRect(px + 52, py + 14, 2, 2);
    }
  }
  cCtx.strokeStyle = 'rgba(20, 24, 30, 0.45)';
  cCtx.lineWidth = 1;
  for (let py = 0; py < 128; py += 32) {
    cCtx.strokeRect(0.5, py + 0.5, 63, 31);
    cCtx.strokeRect(64.5, py + 0.5, 63, 31);
  }
  // Rainwater grime streaks running down concrete panels
  for (let s = 0; s < 16; s++) {
    const sx = randC() * 124;
    const sy = Math.floor(randC() * 4) * 32;
    const sh = 24 + randC() * 78;
    const sw = 2.5 + randC() * 6.5;
    const g = cCtx.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, 'rgba(15, 18, 22, 0.42)');
    g.addColorStop(0.5, 'rgba(24, 27, 30, 0.18)');
    g.addColorStop(1, 'rgba(24, 27, 30, 0)');
    cCtx.fillStyle = g;
    cCtx.fillRect(sx, sy, sw, sh);
  }
  // Rebar rust stains & damp moss patches
  for (let r = 0; r < 6; r++) {
    const rx = randC() * 120 + 4;
    const ry = Math.floor(randC() * 4) * 32 + 2;
    const g = cCtx.createLinearGradient(rx, ry, rx, ry + 26);
    g.addColorStop(0, 'rgba(116, 56, 28, 0.36)');
    g.addColorStop(1, 'rgba(116, 56, 28, 0)');
    cCtx.fillStyle = g;
    cCtx.fillRect(rx, ry, 2 + randC() * 3, 24);
  }
  for (let m = 0; m < 8; m++) {
    const mx = randC() * 116;
    const my = Math.floor(randC() * 4) * 32 + 24;
    cCtx.fillStyle = 'rgba(60, 78, 44, 0.28)';
    cCtx.fillRect(mx, my, 8 + randC() * 14, 4 + randC() * 4);
  }
  // Fine mineral concrete grain
  for (let i = 0; i < 950; i++) {
    cCtx.fillStyle = randC() > 0.5 ? 'rgba(255,255,255,0.036)' : 'rgba(0,0,0,0.14)';
    cCtx.fillRect(randC() * 128, randC() * 128, 1.5, 1.5);
  }

  // 7. WEATHERED GRAVEL & TAR-FELT FLAT ROOFTOPS (128x128)
  const [roofC, rCtx] = makeOffscreen(128, 128);
  const randR = mulberry32(707);
  rCtx.fillStyle = '#262b33';
  rCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 12; i++) {
    const px = randR() * 128;
    const py = randR() * 128;
    const pr = 12 + randR() * 26;
    const g = rCtx.createRadialGradient(px, py, 2, px, py, pr);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(54, 72, 42, 0.32)');
      g.addColorStop(1, 'rgba(38, 43, 51, 0)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(102, 54, 30, 0.24)');
      g.addColorStop(1, 'rgba(38, 43, 51, 0)');
    } else {
      g.addColorStop(0, 'rgba(12, 16, 22, 0.4)');
      g.addColorStop(1, 'rgba(38, 43, 51, 0)');
    }
    rCtx.fillStyle = g;
    rCtx.fillRect(0, 0, 128, 128);
  }
  rCtx.strokeStyle = 'rgba(12, 14, 18, 0.36)';
  rCtx.lineWidth = 1.1;
  for (let y = 32; y < 128; y += 32) {
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(128, y);
    rCtx.stroke();
  }
  for (let i = 0; i < 720; i++) {
    rCtx.fillStyle = randR() > 0.5 ? 'rgba(255,255,255,0.036)' : 'rgba(0,0,0,0.16)';
    rCtx.fillRect(randR() * 128, randR() * 128, 1.5, 1.5);
  }

  // 8. WEATHERED CORRUGATED STEEL (64x64)
  const [metalC, mCtx] = makeOffscreen(64, 64);
  const randM = mulberry32(755);
  mCtx.fillStyle = '#383e47';
  mCtx.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 6) {
    mCtx.fillStyle = 'rgba(255,255,255,0.075)';
    mCtx.fillRect(x, 0, 2, 64);
    mCtx.fillStyle = 'rgba(0,0,0,0.24)';
    mCtx.fillRect(x + 3, 0, 2, 64);
  }
  for (let i = 0; i < 7; i++) {
    mCtx.fillStyle = 'rgba(124, 56, 26, 0.26)';
    mCtx.fillRect(randM() * 54, randM() * 52, 6 + randM() * 14, 4 + randM() * 10);
  }

  // 9. MULTI-TONE WEATHERED LONDON YELLOW-STOCK BRICK (96x96)
  const [yBrickC, ybCtx] = makeOffscreen(96, 96);
  const randYB = mulberry32(808);
  ybCtx.fillStyle = '#474035'; // authentic pale lime mortar
  ybCtx.fillRect(0, 0, 96, 96);
  for (let row = 0; row < 12; row++) {
    const offset = (row % 2) * 8;
    for (let col = -1; col < 7; col++) {
      const bx = col * 16 + offset;
      const by = row * 8;
      const tone = randYB();
      const r = Math.floor(118 + tone * 38);
      const g = Math.floor(100 + tone * 30);
      const b = Math.floor(66 + tone * 22);
      ybCtx.fillStyle = `rgb(${r},${g},${b})`;
      ybCtx.fillRect(bx + 0.9, by + 0.9, 14.2, 6.2);
      if (randYB() > 0.62) {
        ybCtx.fillStyle = `rgba(22, 19, 14, ${(0.22 + randYB() * 0.22).toFixed(2)})`;
        ybCtx.fillRect(bx + 0.9, by + 0.9, 14.2, 6.2);
      }
    }
  }
  for (let s = 0; s < 5; s++) {
    ybCtx.fillStyle = 'rgba(16, 15, 12, 0.2)';
    ybCtx.fillRect(randYB() * 88 + 2, 0, 3 + randYB() * 6, 96);
  }

  // 10. OVERLAPPING DARK WELSH SLATE ROOF TILES (96x96: layered course shadows + wet sky sheen)
  const [slateC, slCtx] = makeOffscreen(96, 96);
  const randSL = mulberry32(909);
  slCtx.fillStyle = '#181e27';
  slCtx.fillRect(0, 0, 96, 96);
  for (let row = 0; row < 12; row++) {
    const offset = (row % 2) * 8;
    const sy = row * 8;
    // Soft overlap shadow cast by course above
    slCtx.fillStyle = 'rgba(4, 7, 12, 0.45)';
    slCtx.fillRect(0, sy, 96, 2);
    for (let col = -1; col < 7; col++) {
      const sx = col * 16 + offset;
      const shade = 31 + Math.floor(randSL() * 19);
      slCtx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 13})`;
      slCtx.fillRect(sx + 0.5, sy + 1, 15, 6.6);
      // Damp slate subtle rain-sky sheen along upper face
      slCtx.fillStyle = 'rgba(182, 210, 240, 0.065)';
      slCtx.fillRect(sx + 0.5, sy + 1, 15, 1.4);
      // Individual vertical tile gap
      slCtx.fillStyle = 'rgba(6, 9, 14, 0.5)';
      slCtx.fillRect(sx, sy + 1, 0.9, 7);
      // Occasional olive lichen/moss fleck
      if (randSL() > 0.85) {
        slCtx.fillStyle = 'rgba(64, 84, 48, 0.34)';
        slCtx.fillRect(sx + 2, sy + 3, 6, 3);
      }
    }
  }

  // 11. SOFT RADIAL CONTACT SHADOW STAMP (replaces cartoon outlines & expensive shadowBlur!)
  const contactShadow = makeGlowStamp(
    'rgba(3, 5, 9, 0.62)',
    'rgba(3, 5, 9, 0.28)',
    'rgba(3, 5, 9, 0)',
    96
  );

  return {
    wetAsphalt: targetCtx.createPattern(asphaltC, 'repeat'),
    pavement: targetCtx.createPattern(paveC, 'repeat'),
    dirtGravel: targetCtx.createPattern(dirtC, 'repeat'),
    redBrick: targetCtx.createPattern(redBrickC, 'repeat'),
    stockBrick: targetCtx.createPattern(stockC, 'repeat'),
    yellowBrick: targetCtx.createPattern(yBrickC, 'repeat'),
    slateRoof: targetCtx.createPattern(slateC, 'repeat'),
    brutalistConcrete: targetCtx.createPattern(concC, 'repeat'),
    roofTar: targetCtx.createPattern(roofC, 'repeat'),
    corrugatedMetal: targetCtx.createPattern(metalC, 'repeat'),
    sodiumGlow: makeGlowStamp(
      'rgba(255, 168, 54, 0.40)',
      'rgba(234, 122, 28, 0.16)',
      'rgba(234, 88, 12, 0)'
    ),
    emeraldGlow: makeGlowStamp(
      'rgba(34, 197, 94, 0.44)',
      'rgba(16, 185, 129, 0.17)',
      'rgba(16, 185, 129, 0)'
    ),
    amberGlow: makeGlowStamp(
      'rgba(250, 204, 21, 0.44)',
      'rgba(245, 158, 11, 0.17)',
      'rgba(245, 158, 11, 0)'
    ),
    redGlow: makeGlowStamp(
      'rgba(239, 68, 68, 0.44)',
      'rgba(220, 38, 38, 0.17)',
      'rgba(220, 38, 38, 0)'
    ),
    blueGlow: makeGlowStamp(
      'rgba(59, 130, 246, 0.44)',
      'rgba(29, 78, 216, 0.17)',
      'rgba(29, 78, 216, 0)'
    ),
    cyanGlow: makeGlowStamp(
      'rgba(56, 189, 248, 0.46)',
      'rgba(14, 165, 233, 0.18)',
      'rgba(14, 165, 233, 0)'
    ),
    magentaGlow: makeGlowStamp(
      'rgba(236, 72, 153, 0.42)',
      'rgba(192, 38, 211, 0.15)',
      'rgba(192, 38, 211, 0)'
    ),
    contactShadow,
  };
}
