// Canvas 2D renderer for Embervale — The Lantern Road.
// Draws procedural terrain cache, layered props, detailed landmarks, animated entities,
// golden objective routes, day/dusk lighting, minimap, full world map, HUD, and overlays.

import { WORLD, PALETTE, LAKE, LANDMARKS, ROADS, REGIONS } from './config.js';
import { getBiome } from './world.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function formatTime(sec) {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function duskFactor(dayTime) {
  // Smooth 0 (day) -> 1 (dusk/night) curve peaking around dayTime = 0.78..0.92
  const d = Math.sin((dayTime - 0.35) * Math.PI * 2);
  return clamp((d - 0.15) * 1.15, 0, 1);
}

const BIOME_COLORS = {
  deepWater: [34, 94, 125],
  shallowWater: [74, 163, 184],
  sand: [228, 204, 146],
  meadow: [110, 168, 88],
  forest: [61, 111, 66],
  flowers: [120, 182, 93],
  highland: [125, 131, 136],
  snow: [233, 239, 245],
};

function buildTerrainCanvas(world) {
  const ts = WORLD.tileSize;
  const cols = Math.ceil(world.width / ts);
  const rows = Math.ceil(world.height / ts);

  // Render at half-world resolution (1800x1300) for crisp roads + smooth biome blending
  const scale = 0.5;
  const off = document.createElement('canvas');
  off.width = Math.ceil(world.width * scale);
  off.height = Math.ceil(world.height * scale);
  const octx = off.getContext('2d');

  // 1) Low-res biome grid painted first on a tiny canvas then upscaled smoothly
  const grid = document.createElement('canvas');
  grid.width = cols;
  grid.height = rows;
  const gctx = grid.getContext('2d');
  const img = gctx.createImageData(cols, rows);
  const data = img.data;

  for (let r = 0; r < rows; r++) {
    const wy = r * ts + ts * 0.5;
    for (let c = 0; c < cols; c++) {
      const wx = c * ts + ts * 0.5;
      const biome = getBiome(wx, wy, world.seed);
      const base = BIOME_COLORS[biome] || BIOME_COLORS.meadow;
      // Deterministic subtle per-tile tonal variation
      const h = Math.sin(c * 12.9898 + r * 78.233 + world.seed * 17.13) * 43758.5453;
      const jitter = ((h - Math.floor(h)) - 0.5) * 14;
      const idx = (r * cols + c) * 4;
      data[idx] = clamp(Math.round(base[0] + jitter), 0, 255);
      data[idx + 1] = clamp(Math.round(base[1] + jitter), 0, 255);
      data[idx + 2] = clamp(Math.round(base[2] + jitter), 0, 255);
      data[idx + 3] = 255;
    }
  }
  gctx.putImageData(img, 0, 0);

  octx.imageSmoothingEnabled = true;
  octx.drawImage(grid, 0, 0, off.width, off.height);

  // 2) Lake radial depth sheen & soft shoreline foam
  octx.save();
  octx.scale(scale, scale);

  const lakeGrad = octx.createRadialGradient(
    LAKE.cx - 80,
    LAKE.cy - 60,
    40,
    LAKE.cx,
    LAKE.cy,
    LAKE.rx * 0.92
  );
  lakeGrad.addColorStop(0, 'rgba(18, 62, 92, 0.42)');
  lakeGrad.addColorStop(0.62, 'rgba(42, 118, 148, 0.16)');
  lakeGrad.addColorStop(1, 'rgba(180, 232, 240, 0)');
  octx.fillStyle = lakeGrad;
  octx.beginPath();
  octx.ellipse(LAKE.cx, LAKE.cy, LAKE.rx * 0.94, LAKE.ry * 0.94, 0, 0, Math.PI * 2);
  octx.fill();

  octx.strokeStyle = 'rgba(232, 248, 252, 0.34)';
  octx.lineWidth = 6;
  octx.setLineDash([18, 14]);
  octx.beginPath();
  octx.ellipse(LAKE.cx, LAKE.cy, LAKE.rx * 0.89, LAKE.ry * 0.89, 0, 0, Math.PI * 2);
  octx.stroke();
  octx.setLineDash([]);

  // 3) Smoothed road network (border, warm dirt bed, subtle stone pebbles)
  const strokeRoad = (width, color, dash = null) => {
    octx.strokeStyle = color;
    octx.lineWidth = width;
    octx.lineCap = 'round';
    octx.lineJoin = 'round';
    octx.setLineDash(dash || []);
    for (const pts of ROADS) {
      if (pts.length < 2) continue;
      octx.beginPath();
      octx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) * 0.5;
        const my = (pts[i].y + pts[i + 1].y) * 0.5;
        octx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      octx.lineTo(last.x, last.y);
      octx.stroke();
    }
    octx.setLineDash([]);
  };

  strokeRoad(34, PALETTE.roadEdge);
  strokeRoad(26, PALETTE.roadDirt);
  strokeRoad(10, 'rgba(238, 218, 178, 0.42)', [12, 18]);

  // Village cobblestone plaza
  const village = LANDMARKS.find((l) => l.id === 'village');
  if (village) {
    octx.fillStyle = 'rgba(182, 170, 150, 0.82)';
    octx.beginPath();
    octx.ellipse(village.x + 15, village.y + 52, 118, 72, 0, 0, Math.PI * 2);
    octx.fill();
    octx.strokeStyle = 'rgba(128, 112, 92, 0.55)';
    octx.lineWidth = 4;
    octx.stroke();
  }

  // Stone bridge base over the river
  const bridge = LANDMARKS.find((l) => l.id === 'bridge');
  if (bridge) {
    octx.fillStyle = '#9b968e';
    octx.fillRect(bridge.x - 74, bridge.y - 24, 148, 48);
    octx.fillStyle = '#b9b2a7';
    octx.fillRect(bridge.x - 70, bridge.y - 18, 140, 36);
    octx.strokeStyle = '#6f6a62';
    octx.lineWidth = 3;
    for (let px = bridge.x - 62; px <= bridge.x + 62; px += 16) {
      octx.beginPath();
      octx.moveTo(px, bridge.y - 18);
      octx.lineTo(px, bridge.y + 18);
      octx.stroke();
    }
  }

  octx.restore();
  return off;
}

export function createRenderer(canvas, initialWorld) {
  const ctx = canvas.getContext('2d');
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = 1;
  let terrainCanvas = buildTerrainCanvas(initialWorld);

  function resize(w, h, ratio = 1) {
    viewW = Math.max(320, Math.floor(w));
    viewH = Math.max(240, Math.floor(h));
    dpr = clamp(ratio || 1, 1, 1.5);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
  }

  function getViewport() {
    return { w: viewW, h: viewH };
  }

  function rebuildTerrain(world) {
    terrainCanvas = buildTerrainCanvas(world);
  }

  function getFullMapRect() {
    const padX = Math.max(36, viewW * 0.08);
    const padY = Math.max(46, viewH * 0.09);
    const availW = viewW - padX * 2;
    const availH = viewH - padY * 2;
    const aspect = WORLD.width / WORLD.height;
    let mapW = availW;
    let mapH = mapW / aspect;
    if (mapH > availH) {
      mapH = availH;
      mapW = mapH * aspect;
    }
    return {
      x: (viewW - mapW) * 0.5,
      y: (viewH - mapH) * 0.5,
      w: mapW,
      h: mapH,
    };
  }

  function mapScreenToWorld(mx, my) {
    const r = getFullMapRect();
    if (mx < r.x || mx > r.x + r.w || my < r.y || my > r.y + r.h) return null;
    return {
      x: clamp(((mx - r.x) / r.w) * WORLD.width, 40, WORLD.width - 40),
      y: clamp(((my - r.y) / r.h) * WORLD.height, 40, WORLD.height - 40),
    };
  }

  // --- World-space drawing helpers ---

  function drawTree(p, dusk) {
    const s = p.scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Soft ground shadow
    ctx.fillStyle = `rgba(14, 24, 18, ${0.26 - dusk * 0.08})`;
    ctx.beginPath();
    ctx.ellipse(5 * s, 8 * s, 18 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#62432a';
    ctx.fillRect(-3.5 * s, -4 * s, 7 * s, 13 * s);

    if (p.kind === 'pine' || p.kind === 'snowPine') {
      const tiers = p.kind === 'snowPine'
        ? ['#315847', '#42705a', '#dce8f2']
        : ['#244d31', '#2f643d', '#3e7c49'];
      for (let t = 0; t < 3; t++) {
        const yOff = -8 * s - t * 11 * s;
        const w = (18 - t * 3.8) * s;
        const h = (18 - t * 2.5) * s;
        ctx.fillStyle = tiers[t];
        ctx.beginPath();
        ctx.moveTo(0, yOff - h);
        ctx.lineTo(-w, yOff);
        ctx.lineTo(w, yOff);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const base = p.tint > 0.5 ? '#488842' : '#589c4a';
      const hi = p.tint > 0.5 ? '#6db356' : '#7ec25f';
      ctx.fillStyle = '#336734';
      ctx.beginPath();
      ctx.arc(-7 * s, -12 * s, 13 * s, 0, Math.PI * 2);
      ctx.arc(8 * s, -11 * s, 12 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.arc(0, -18 * s, 15 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.arc(-4 * s, -22 * s, 8 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRock(p) {
    const s = p.scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(18, 22, 28, 0.25)';
    ctx.beginPath();
    ctx.ellipse(3 * s, 5 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.snowy ? '#9aa5b0' : '#7a7f85';
    ctx.beginPath();
    ctx.moveTo(-12 * s, 3 * s);
    ctx.lineTo(-9 * s, -8 * s);
    ctx.lineTo(2 * s, -11 * s);
    ctx.lineTo(12 * s, -4 * s);
    ctx.lineTo(10 * s, 5 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = p.snowy ? '#e7f0f8' : '#a1a7ad';
    ctx.beginPath();
    ctx.moveTo(-8 * s, -7 * s);
    ctx.lineTo(2 * s, -11 * s);
    ctx.lineTo(8 * s, -4 * s);
    ctx.lineTo(-3 * s, -2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawReed(p, time) {
    const sway = Math.sin(time * 2.1 + p.x * 0.03) * 2.5;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = '#5c8a47';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4, 2);
      ctx.quadraticCurveTo(i * 5 + sway * 0.5, -8 * p.scale, i * 6 + sway, -15 * p.scale);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b472b';
    ctx.beginPath();
    ctx.ellipse(sway, -15 * p.scale, 2.2, 4.5, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHouse(b, time, dusk) {
    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(18, 22, 30, 0.28)';
    ctx.fillRect(b.x + 8, b.y + 10, b.w, b.h);
    // Wall
    ctx.fillStyle = b.wall;
    ctx.fillRect(b.x, b.y + 14, b.w, b.h - 14);
    ctx.strokeStyle = '#5c4938';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y + 14, b.w, b.h - 14);
    // Gabled roof
    ctx.fillStyle = b.roof;
    ctx.beginPath();
    ctx.moveTo(b.x - 6, b.y + 18);
    ctx.lineTo(b.x + b.w * 0.5, b.y - 10);
    ctx.lineTo(b.x + b.w + 6, b.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Chimney + rising smoke puffs
    const cx = b.x + b.w * 0.76;
    const cy = b.y - 4;
    ctx.fillStyle = '#6d5e54';
    ctx.fillRect(cx, cy, 9, 14);
    for (let k = 0; k < 3; k++) {
      const phase = (time * 0.45 + k * 0.33 + b.x * 0.01) % 1;
      ctx.fillStyle = `rgba(235, 232, 226, ${(1 - phase) * 0.42})`;
      ctx.beginPath();
      ctx.arc(cx + 4 + Math.sin(phase * 5) * 6, cy - 4 - phase * 26, 3 + phase * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Door + warm windows
    ctx.fillStyle = '#634129';
    ctx.fillRect(b.x + b.w * 0.5 - 7, b.y + b.h - 18, 14, 18);
    const winGlow = dusk > 0.25 ? '#ffd46e' : '#8cb8d6';
    ctx.fillStyle = winGlow;
    ctx.fillRect(b.x + 10, b.y + 24, 12, 11);
    ctx.fillRect(b.x + b.w - 22, b.y + 24, 12, 11);
    ctx.restore();
  }

  function drawLandmark(lm, time, dusk, quest) {
    ctx.save();
    if (lm.type === 'village' && lm.buildings) {
      for (const b of lm.buildings) drawHouse(b, time, dusk);
      // Village lantern post in center plaza
      const lx = lm.x + 15;
      const ly = lm.y + 48;
      ctx.fillStyle = '#3b332c';
      ctx.fillRect(lx - 2, ly - 24, 4, 24);
      ctx.fillStyle = '#ffd26b';
      ctx.beginPath();
      ctx.arc(lx, ly - 25, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (lm.type === 'lighthouse') {
      ctx.translate(lm.x, lm.y);
      ctx.fillStyle = 'rgba(15, 22, 32, 0.32)';
      ctx.beginPath();
      ctx.ellipse(10, 14, 34, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      // Stone base
      ctx.fillStyle = '#8b8a85';
      ctx.beginPath();
      ctx.arc(0, 6, 26, 0, Math.PI * 2);
      ctx.fill();
      // Tapered red-and-white striped tower
      const bands = ['#f3efe6', '#c23f34', '#f3efe6', '#c23f34', '#f3efe6'];
      for (let i = 0; i < bands.length; i++) {
        const y0 = 6 - i * 14;
        const w0 = 20 - i * 2.1;
        const w1 = 20 - (i + 1) * 2.1;
        ctx.fillStyle = bands[i];
        ctx.beginPath();
        ctx.moveTo(-w0, y0);
        ctx.lineTo(w0, y0);
        ctx.lineTo(w1, y0 - 14);
        ctx.lineTo(-w1, y0 - 14);
        ctx.closePath();
        ctx.fill();
      }
      // Gallery & lantern glass
      ctx.fillStyle = '#2a3542';
      ctx.fillRect(-13, -68, 26, 6);
      const beamOn = quest.oilDelivered || dusk > 0.25;
      ctx.fillStyle = beamOn ? '#ffe47a' : '#96c2d6';
      ctx.fillRect(-9, -82, 18, 14);
      // Roof cap + flag
      ctx.fillStyle = '#b4352a';
      ctx.beginPath();
      ctx.moveTo(-13, -82);
      ctx.lineTo(0, -96);
      ctx.lineTo(13, -82);
      ctx.closePath();
      ctx.fill();
      // Sweeping lighthouse beam
      if (beamOn) {
        const sweep = time * 0.75;
        ctx.save();
        ctx.translate(0, -75);
        ctx.rotate(sweep);
        const grad = ctx.createLinearGradient(0, 0, 260, 0);
        grad.addColorStop(0, `rgba(255, 234, 140, ${0.38 + dusk * 0.28})`);
        grad.addColorStop(1, 'rgba(255, 234, 140, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(260, -58);
        ctx.lineTo(260, 58);
        ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (lm.type === 'windmill') {
      ctx.translate(lm.x, lm.y);
      ctx.fillStyle = 'rgba(18, 24, 18, 0.28)';
      ctx.beginPath();
      ctx.ellipse(8, 14, 34, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7dcc2';
      ctx.beginPath();
      ctx.moveTo(-22, 10);
      ctx.lineTo(22, 10);
      ctx.lineTo(14, -48);
      ctx.lineTo(-14, -48);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6c5842';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#8b4232';
      ctx.beginPath();
      ctx.moveTo(-18, -46);
      ctx.lineTo(0, -68);
      ctx.lineTo(18, -46);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#634129';
      ctx.fillRect(-7, -8, 14, 18);
      // Rotating windmill sails
      ctx.save();
      ctx.translate(0, -40);
      ctx.rotate(time * 0.9);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.strokeStyle = '#5a3d24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -44);
        ctx.stroke();
        ctx.fillStyle = 'rgba(246, 238, 218, 0.88)';
        ctx.fillRect(2, -42, 11, 30);
        ctx.strokeStyle = '#9c8360';
        ctx.lineWidth = 1;
        ctx.strokeRect(2, -42, 11, 30);
      }
      ctx.fillStyle = '#3d2a1b';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (lm.type === 'ruins') {
      ctx.translate(lm.x, lm.y);
      ctx.fillStyle = 'rgba(15, 22, 20, 0.3)';
      ctx.beginPath();
      ctx.ellipse(8, 14, 38, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8d9196';
      ctx.fillRect(-24, -46, 48, 56);
      ctx.strokeStyle = '#54595e';
      ctx.lineWidth = 2;
      ctx.strokeRect(-24, -46, 48, 56);
      // Broken battlements
      ctx.fillStyle = '#9ea3a8';
      ctx.fillRect(-26, -56, 13, 12);
      ctx.fillRect(-5, -54, 12, 10);
      ctx.fillRect(14, -58, 12, 14);
      // Arched doorway & pennant flag
      ctx.fillStyle = '#2d333a';
      ctx.beginPath();
      ctx.arc(0, -4, 10, Math.PI, 0);
      ctx.lineTo(10, 10);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4f3a29';
      ctx.beginPath();
      ctx.moveTo(20, -58);
      ctx.lineTo(20, -82);
      ctx.stroke();
      ctx.fillStyle = '#c84b39';
      ctx.beginPath();
      ctx.moveTo(20, -82);
      ctx.lineTo(40 + Math.sin(time * 4) * 3, -76);
      ctx.lineTo(20, -70);
      ctx.closePath();
      ctx.fill();
    } else if (lm.type === 'shrine') {
      ctx.translate(lm.x, lm.y);
      ctx.fillStyle = 'rgba(18, 22, 34, 0.3)';
      ctx.beginPath();
      ctx.ellipse(6, 14, 42, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      // Stone plinth
      ctx.fillStyle = '#aeb6bf';
      ctx.beginPath();
      ctx.ellipse(0, 6, 36, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      // Observatory rotunda + brass dome
      ctx.fillStyle = '#d8dde3';
      ctx.fillRect(-24, -28, 48, 34);
      ctx.fillStyle = '#4e6f8c';
      ctx.beginPath();
      ctx.arc(0, -28, 26, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d9b566';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -54);
      ctx.lineTo(16, -68);
      ctx.stroke();
      ctx.fillStyle = '#ffd978';
      ctx.beginPath();
      ctx.arc(0, -55, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (lm.type === 'bridge') {
      // Stone bridge parapets on north and south edges
      ctx.fillStyle = '#7b766e';
      ctx.fillRect(lm.x - 74, lm.y - 28, 148, 7);
      ctx.fillRect(lm.x - 74, lm.y + 21, 148, 7);
      for (const px of [lm.x - 70, lm.x, lm.x + 70]) {
        ctx.fillStyle = '#ffd573';
        ctx.beginPath();
        ctx.arc(px, lm.y - 25, 3.2, 0, Math.PI * 2);
        ctx.arc(px, lm.y + 24, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawShard(s, time) {
    if (s.collected) return;
    const bob = Math.sin(time * 3.4 + s.bobPhase) * 4;
    ctx.save();
    ctx.translate(s.x, s.y + bob);
    const glow = ctx.createRadialGradient(0, -6, 2, 0, -6, 24);
    glow.addColorStop(0, 'rgba(255, 224, 118, 0.75)');
    glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -6, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff9c3b';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(9, -6);
    ctx.lineTo(0, 6);
    ctx.lineTo(-9, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff0b3';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(4, -6);
    ctx.lineTo(0, 1);
    ctx.lineTo(-4, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBeacon(b, time) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(15, 18, 26, 0.3)';
    ctx.beginPath();
    ctx.ellipse(4, 10, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stone brazier pillar
    ctx.fillStyle = '#7e848b';
    ctx.fillRect(-12, -16, 24, 24);
    ctx.fillStyle = '#53585f';
    ctx.fillRect(-16, -22, 32, 8);
    if (b.lit) {
      const flick = Math.sin(time * 9 + b.flickerPhase) * 2.5;
      const g = ctx.createRadialGradient(0, -28, 3, 0, -28, 48);
      g.addColorStop(0, 'rgba(255, 205, 92, 0.85)');
      g.addColorStop(1, 'rgba(255, 110, 30, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -28, 48, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff6d29';
      ctx.beginPath();
      ctx.moveTo(-10, -20);
      ctx.quadraticCurveTo(-8, -38 - flick, 0, -44 - flick);
      ctx.quadraticCurveTo(8, -38 - flick, 10, -20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.moveTo(-5, -20);
      ctx.quadraticCurveTo(0, -34 - flick * 0.5, 5, -20);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#332d28';
      ctx.beginPath();
      ctx.ellipse(0, -20, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawNpc(npc) {
    ctx.save();
    ctx.translate(npc.x, npc.y);
    const swing = Math.sin(npc.walkCycle) * 3;
    ctx.fillStyle = 'rgba(15, 20, 26, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs
    ctx.strokeStyle = '#362d26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.lineTo(-3 - swing * 0.5, 9);
    ctx.moveTo(3, 2);
    ctx.lineTo(3 + swing * 0.5, 9);
    ctx.stroke();
    // Cloak body
    ctx.fillStyle = npc.cloak;
    ctx.beginPath();
    ctx.moveTo(-9, 4);
    ctx.lineTo(-6, -12);
    ctx.lineTo(6, -12);
    ctx.lineTo(9, 4);
    ctx.closePath();
    ctx.fill();
    // Head + hat
    ctx.fillStyle = '#f2cfa8';
    ctx.beginPath();
    ctx.arc(0, -15, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = npc.hat;
    ctx.beginPath();
    ctx.ellipse(0, -19, 8.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -20, 5, Math.PI, 0);
    ctx.fill();
    // Name label
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const labelW = ctx.measureText(npc.name).width + 10;
    ctx.fillStyle = 'rgba(18, 24, 34, 0.72)';
    roundRectPath(ctx, -labelW * 0.5, -39, labelW, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#f7f1e3';
    ctx.fillText(npc.name, 0, -27);
    ctx.restore();
  }

  function drawBoat(boat, hasRider, time) {
    ctx.save();
    ctx.translate(boat.x, boat.y);
    ctx.rotate(boat.angle);
    // Water ripple shadow
    ctx.strokeStyle = 'rgba(225, 248, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26 + Math.sin(time * 3) * 1.5, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Wooden hull
    ctx.fillStyle = '#8b5732';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(10, 12, -20, 9);
    ctx.lineTo(-22, -9);
    ctx.quadraticCurveTo(10, -12, 24, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4e2e18';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Interior planks
    ctx.fillStyle = '#b47d4e';
    ctx.fillRect(-14, -6, 24, 12);
    // Small mast + cream sail
    ctx.fillStyle = '#f4ebd5';
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(4, -26);
    ctx.lineTo(-10, -8);
    ctx.closePath();
    ctx.fill();
    if (hasRider) {
      // Seated hooded traveler
      ctx.fillStyle = '#c84b39';
      ctx.beginPath();
      ctx.arc(-5, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2cfa8';
      ctx.beginPath();
      ctx.arc(-3, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCartAndHorse(cart, hasRider, dusk) {
    ctx.save();
    ctx.translate(cart.x, cart.y);
    ctx.rotate(cart.angle);

    // Shadow
    ctx.fillStyle = 'rgba(14, 20, 26, 0.28)';
    ctx.beginPath();
    ctx.ellipse(4, 5, 38, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden shafts linking cart to horse
    ctx.strokeStyle = '#5c3c22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, -7);
    ctx.lineTo(24, -6);
    ctx.moveTo(-4, 7);
    ctx.lineTo(24, 6);
    ctx.stroke();

    // Cart bed
    ctx.fillStyle = '#8d5b34';
    roundRectPath(ctx, -30, -13, 30, 26, 4);
    ctx.fill();
    ctx.strokeStyle = '#4d2f18';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Canvas supply sack + warm lantern on cart front
    ctx.fillStyle = '#dfd1b3';
    roundRectPath(ctx, -26, -9, 13, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#ffcb62';
    ctx.beginPath();
    ctx.arc(2, -11, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Rotating spoked wheels on both sides
    for (const wy of [-14, 14]) {
      ctx.save();
      ctx.translate(-15, wy);
      ctx.fillStyle = '#3f2816';
      ctx.fillRect(-7, -2.5, 14, 5);
      ctx.strokeStyle = '#c89b62';
      ctx.lineWidth = 1.5;
      const sp = Math.cos(cart.wheelSpin) * 5;
      ctx.beginPath();
      ctx.moveTo(-sp, -2);
      ctx.lineTo(sp, 2);
      ctx.stroke();
      ctx.restore();
    }

    // Horse body, trotting hooves, mane & head
    const trot = Math.sin(cart.trotPhase) * 3.5;
    ctx.fillStyle = '#523421';
    ctx.fillRect(18 + trot, -10, 5, 4);
    ctx.fillRect(18 - trot, 6, 5, 4);
    ctx.fillRect(28 - trot, -10, 5, 4);
    ctx.fillRect(28 + trot, 6, 5, 4);

    ctx.fillStyle = '#7e4e2d';
    ctx.beginPath();
    ctx.ellipse(24, 0, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail & mane
    ctx.strokeStyle = '#2d1c12';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(7, Math.sin(cart.trotPhase) * 3);
    ctx.stroke();
    // Horse head
    ctx.fillStyle = '#6f4224';
    ctx.beginPath();
    ctx.ellipse(36, 0, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (hasRider) {
      // Hooded traveler seated on driver bench
      ctx.fillStyle = '#c84b39';
      ctx.beginPath();
      ctx.arc(-8, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2cfa8';
      ctx.beginPath();
      ctx.arc(-4.5, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (dusk > 0.12) {
      const lg = ctx.createRadialGradient(2, -11, 2, 2, -11, 56);
      lg.addColorStop(0, `rgba(255, 206, 108, ${0.35 + dusk * 0.35})`);
      lg.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(2, -11, 56, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayerOnFoot(player, dusk) {
    ctx.save();
    ctx.translate(player.x, player.y);
    const swing = player.speed > 8 ? Math.sin(player.walkCycle) * 5 : 0;
    const fx = Math.cos(player.facing);
    const fy = Math.sin(player.facing);

    // Shadow
    ctx.fillStyle = 'rgba(14, 20, 26, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Swinging boots
    ctx.strokeStyle = '#3c2c20';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.5, 3);
    ctx.lineTo(-3.5 - swing * 0.6, 10);
    ctx.moveTo(3.5, 3);
    ctx.lineTo(3.5 + swing * 0.6, 10);
    ctx.stroke();

    // Swinging arms + handheld lantern
    ctx.strokeStyle = '#9e382b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(-9 + swing * 0.4, 2);
    ctx.moveTo(6, -6);
    ctx.lineTo(9 - swing * 0.4, 1);
    ctx.stroke();

    const lx = 9 - swing * 0.4 + fx * 3;
    const ly = 2 + fy * 2;
    ctx.fillStyle = '#ffd26b';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Hooded cloak
    ctx.fillStyle = '#c84b39';
    ctx.beginPath();
    ctx.moveTo(-9, 5);
    ctx.lineTo(-6, -12);
    ctx.lineTo(6, -12);
    ctx.lineTo(9, 5);
    ctx.closePath();
    ctx.fill();
    // Golden scarf trim
    ctx.fillStyle = '#f2c15a';
    ctx.fillRect(-6, -11, 12, 3);
    // Head + hood facing direction
    ctx.fillStyle = '#f4d2ad';
    ctx.beginPath();
    ctx.arc(fx * 1.6, -15 + fy * 0.8, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a83829';
    ctx.beginPath();
    ctx.arc(-fx * 1.2, -16, 6.2, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();

    if (dusk > 0.1) {
      const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 68);
      lg.addColorStop(0, `rgba(255, 208, 110, ${0.32 + dusk * 0.35})`);
      lg.addColorStop(1, 'rgba(255, 180, 70, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, 68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWorldScene(world, entities, quest, state, objective) {
    const camX = state.camera.x - viewW * 0.5;
    const camY = state.camera.y - viewH * 0.5;
    const dusk = duskFactor(state.dayTime);
    const time = state.time;

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1) Cached procedural terrain + roads
    ctx.drawImage(terrainCanvas, 0, 0, world.width, world.height);

    // 2) Animated water sparkles on Saltmere Lake
    ctx.fillStyle = `rgba(255, 252, 232, ${0.42 - dusk * 0.14})`;
    for (let i = 0; i < 36; i++) {
      const ang = i * 2.39996;
      const rad = 0.16 + ((i * 37) % 72) * 0.0095;
      const sx = LAKE.cx + Math.cos(ang + time * 0.04) * LAKE.rx * rad;
      const sy = LAKE.cy + Math.sin(ang + time * 0.03) * LAKE.ry * rad;
      if (sx < camX - 20 || sx > camX + viewW + 20 || sy < camY - 20 || sy > camY + viewH + 20) continue;
      const tw = Math.sin(time * 3.1 + i * 1.9);
      if (tw > 0.25) {
        const w = 5 + tw * 7;
        ctx.fillRect(sx - w * 0.5, sy, w, 2);
      }
    }

    // 3) Ground wildflowers (visible viewport culled)
    for (const fl of world.flowers) {
      if (fl.x < camX - 24 || fl.x > camX + viewW + 24 || fl.y < camY - 24 || fl.y > camY + viewH + 24) continue;
      ctx.fillStyle = fl.color;
      for (let k = 0; k < fl.count; k++) {
        const a = k * 2.1 + fl.x * 0.05;
        ctx.beginPath();
        ctx.arc(fl.x + Math.cos(a) * 5.5, fl.y + Math.sin(a) * 4, fl.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4) Golden dotted route from player to active objective
    if (objective) {
      ctx.save();
      ctx.strokeStyle = PALETTE.goldGlow;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.setLineDash([4, 20]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.moveTo(entities.player.x, entities.player.y);
      ctx.lineTo(objective.x, objective.y);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.goldRoute;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([5, 19]);
      ctx.lineDashOffset = -time * 28;
      ctx.stroke();
      ctx.setLineDash([]);

      // Pulsing golden ring at objective
      const pulse = 14 + Math.sin(time * 4.5) * 4;
      ctx.strokeStyle = PALETTE.goldRoute;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(objective.x, objective.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Custom clicked waypoint pin
    if (state.waypoint) {
      const wp = state.waypoint;
      const pulse = 10 + Math.sin(time * 5) * 3;
      ctx.save();
      ctx.strokeStyle = '#7ad7ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7ad7ff';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5) Y-sorted drawables (props, landmarks, shards, beacons, vehicles, NPCs, player)
    const drawList = [];
    const pad = 160;
    const inView = (x, y) =>
      x >= camX - pad && x <= camX + viewW + pad && y >= camY - pad && y <= camY + viewH + pad;

    for (const p of world.props) {
      if (inView(p.x, p.y)) drawList.push({ y: p.y, draw: () => {
        if (p.type === 'tree') drawTree(p, dusk);
        else if (p.type === 'rock') drawRock(p);
        else if (p.type === 'reed') drawReed(p, time);
      }});
    }
    for (const lm of LANDMARKS) {
      if (inView(lm.x, lm.y)) {
        drawList.push({ y: lm.type === 'bridge' ? lm.y - 60 : lm.y, draw: () => drawLandmark(lm, time, dusk, quest) });
      }
    }
    for (const s of entities.shards) {
      if (!s.collected && inView(s.x, s.y)) drawList.push({ y: s.y, draw: () => drawShard(s, time) });
    }
    for (const ln of world.lanterns || []) {
      if (!inView(ln.x, ln.y)) continue;
      drawList.push({
        y: ln.y,
        draw: () => {
          ctx.save();
          ctx.translate(ln.x, ln.y);
          ctx.fillStyle = 'rgba(14, 18, 26, 0.28)';
          ctx.beginPath();
          ctx.ellipse(2, 4, 7, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#4a3525';
          ctx.fillRect(-2, -22, 4, 24);
          ctx.fillRect(-2, -22, 9, 3);
          const flick = 0.85 + 0.15 * Math.sin(time * 5.2 + ln.phase);
          if (dusk > 0.08) {
            const halo = ctx.createRadialGradient(6, -17, 2, 6, -17, 46);
            halo.addColorStop(0, `rgba(255, 212, 112, ${(0.25 + dusk * 0.45) * flick})`);
            halo.addColorStop(1, 'rgba(255, 180, 70, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(6, -17, 46, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffd978';
          ctx.beginPath();
          ctx.arc(6, -17, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        },
      });
    }
    for (const b of entities.beacons) {
      if (inView(b.x, b.y)) drawList.push({ y: b.y, draw: () => drawBeacon(b, time) });
    }
    for (const npc of entities.npcs) {
      if (inView(npc.x, npc.y)) drawList.push({ y: npc.y, draw: () => drawNpc(npc) });
    }
    if (inView(entities.boat.x, entities.boat.y)) {
      drawList.push({
        y: entities.boat.y,
        draw: () => drawBoat(entities.boat, entities.player.vehicle === 'boat', time),
      });
    }
    if (inView(entities.cart.x, entities.cart.y)) {
      drawList.push({
        y: entities.cart.y,
        draw: () => drawCartAndHorse(entities.cart, entities.player.vehicle === 'cart', dusk),
      });
    }
    if (!entities.player.vehicle) {
      drawList.push({
        y: entities.player.y,
        draw: () => drawPlayerOnFoot(entities.player, dusk),
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 6) Ephemeral dust/sparkle/ember particles
    for (const pt of entities.particles) {
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7) Drifting clouds + soft ground shadows + soaring valley birds
    for (const b of world.birds || []) {
      if (b.x < camX - 50 || b.x > camX + viewW + 50 || b.y < camY - 50 || b.y > camY + viewH + 50) continue;
      const flap = Math.sin(b.wingPhase) * 5 * b.scale;
      const s = b.scale;
      ctx.save();
      ctx.strokeStyle = 'rgba(18, 26, 36, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x + 14 - 8 * s, b.y + 22 + flap * 0.5);
      ctx.quadraticCurveTo(b.x + 14, b.y + 18, b.x + 14 + 8 * s, b.y + 22 + flap * 0.5);
      ctx.stroke();

      ctx.strokeStyle = dusk > 0.5 ? '#d9e3f0' : '#2d3a4a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(b.x - 9 * s, b.y + flap);
      ctx.quadraticCurveTo(b.x - 3 * s, b.y - 4 * s, b.x, b.y);
      ctx.quadraticCurveTo(b.x + 3 * s, b.y - 4 * s, b.x + 9 * s, b.y + flap);
      ctx.stroke();
      ctx.restore();
    }

    for (const c of world.clouds) {
      if (c.x + c.rx < camX - 80 || c.x - c.rx > camX + viewW + 80) continue;
      if (c.y + c.ry < camY - 80 || c.y - c.ry > camY + viewH + 80) continue;
      ctx.fillStyle = `rgba(18, 28, 42, ${c.alpha})`;
      ctx.beginPath();
      ctx.ellipse(c.x + 28, c.y + 34, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 250, 240, ${c.alpha * 0.85})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx * 0.78, c.ry * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.rx * 0.35, c.y + 6, c.rx * 0.45, c.ry * 0.52, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.rx * 0.34, c.y + 4, c.rx * 0.42, c.ry * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8) Fireflies glowing at dusk/twilight
    if (dusk > 0.15) {
      for (const ff of world.fireflies) {
        const fx = ff.x + Math.cos(time * ff.speed + ff.phase) * ff.orbit;
        const fy = ff.y + Math.sin(time * ff.speed * 1.3 + ff.phase) * ff.orbit * 0.7;
        if (fx < camX - 20 || fx > camX + viewW + 20 || fy < camY - 20 || fy > camY + viewH + 20) continue;
        const blink = 0.45 + 0.55 * Math.sin(time * 4.2 + ff.phase * 2);
        const alpha = dusk * blink;
        ctx.fillStyle = `rgba(255, 232, 128, ${alpha * 0.35})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 248, 192, ${alpha})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // 9) Day-cycle sky tint + lantern illumination pool around player
    if (dusk > 0.02) {
      const isGolden = state.dayTime > 0.56 && state.dayTime < 0.74;
      const tint = isGolden
        ? `rgba(184, 96, 48, ${dusk * 0.24})`
        : `rgba(18, 30, 58, ${dusk * 0.42})`;
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, viewW, viewH);

      const px = entities.player.x - camX;
      const py = entities.player.y - camY;
      const lantern = ctx.createRadialGradient(px, py, 16, px, py, 210);
      lantern.addColorStop(0, `rgba(255, 206, 108, ${dusk * 0.26})`);
      lantern.addColorStop(0.55, `rgba(255, 174, 78, ${dusk * 0.1})`);
      lantern.addColorStop(1, 'rgba(255, 174, 78, 0)');
      ctx.fillStyle = lantern;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Subtle atmospheric edge vignette
    const vig = ctx.createRadialGradient(
      viewW * 0.5,
      viewH * 0.5,
      Math.min(viewW, viewH) * 0.36,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(10, 16, 26, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // --- Screen-space HUD, Minimap, Full Map, and Overlay Screens ---

  function drawHud(world, entities, quest, state, objective, prompt, muted) {
    // 1) Top-left Quest Tracker + Stamina panel
    const qx = 16;
    const qy = 16;
    const qw = 282;
    const qh = 132;
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, qx, qy, qw, qh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd875';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const stageNum = Math.min(3, quest.stage);
    ctx.fillText(`LANTERN QUEST · STAGE ${stageNum}/3`, qx + 14, qy + 22);

    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '700 15px system-ui, sans-serif';
    const stageTitle = objective ? objective.stageTitle : 'Embervale Restored';
    ctx.fillText(stageTitle, qx + 14, qy + 42);

    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '500 12px system-ui, sans-serif';
    if (objective) {
      const dist = Math.round(Math.hypot(objective.x - entities.player.x, objective.y - entities.player.y) / 10);
      ctx.fillText(`${objective.label} · ${dist}m`, qx + 14, qy + 62);
    } else {
      ctx.fillText('All valley beacons shine bright!', qx + 14, qy + 62);
    }

    // Shard & Beacon badges
    ctx.fillStyle = '#ffbe55';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`◆ Shards ${quest.shardsCollected}/${quest.totalShards}`, qx + 14, qy + 84);
    ctx.fillStyle = '#ff8a4c';
    ctx.fillText(`▲ Beacons ${quest.beaconsLit}/${quest.totalBeacons}`, qx + 132, qy + 84);

    // Stamina bar
    const stPct = clamp(entities.player.stamina / entities.player.maxStamina, 0, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    roundRectPath(ctx, qx + 14, qy + 98, qw - 28, 9, 4.5);
    ctx.fill();
    ctx.fillStyle = entities.player.exhausted ? '#d96452' : '#74d680';
    roundRectPath(ctx, qx + 14, qy + 98, (qw - 28) * stPct, 9, 4.5);
    ctx.fill();

    const mountText =
      entities.player.vehicle === 'cart' ? 'Riding Horse Cart' :
      entities.player.vehicle === 'boat' ? 'Sailing Lake Skiff' : 'On Foot';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`${mountText} · ${formatTime(quest.elapsedTime)}`, qx + 14, qy + 123);
    ctx.restore();

    // 2) Top-center Compass Strip
    const cw = 260;
    const cx = viewW * 0.5 - cw * 0.5;
    const cy = 16;
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, cx, cy, cw, 30, 10);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(cx + 8, cy + 2, cw - 16, 26);
    ctx.clip();

    const heading = entities.player.facing; // 0 = East, PI/2 = South, -PI/2 = North
    const cardinals = [
      { label: 'N', ang: -Math.PI * 0.5 },
      { label: 'NE', ang: -Math.PI * 0.25 },
      { label: 'E', ang: 0 },
      { label: 'SE', ang: Math.PI * 0.25 },
      { label: 'S', ang: Math.PI * 0.5 },
      { label: 'SW', ang: Math.PI * 0.75 },
      { label: 'W', ang: Math.PI },
      { label: 'NW', ang: -Math.PI * 0.75 },
    ];
    ctx.textAlign = 'center';
    ctx.font = '700 11px system-ui, sans-serif';
    for (const c of cardinals) {
      let diff = c.ang - heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const sx = viewW * 0.5 + (diff / (Math.PI * 0.65)) * (cw * 0.5);
      if (sx < cx || sx > cx + cw) continue;
      ctx.fillStyle = c.label.length === 1 ? '#ffd875' : PALETTE.hudMuted;
      ctx.fillText(c.label, sx, cy + 19);
    }
    if (objective) {
      const objAng = Math.atan2(objective.y - entities.player.y, objective.x - entities.player.x);
      let diff = objAng - heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const ox = clamp(viewW * 0.5 + (diff / (Math.PI * 0.65)) * (cw * 0.5), cx + 14, cx + cw - 14);
      ctx.fillStyle = '#ff9c3b';
      ctx.beginPath();
      ctx.arc(ox, cy + 7, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3) Top-right Circular Minimap
    const mmR = 74;
    const mmX = viewW - mmR - 18;
    const mmY = mmR + 18;
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.arc(mmX, mmY, mmR + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(mmX, mmY, mmR, 0, Math.PI * 2);
    ctx.clip();

    const mmScale = 0.095;
    const drawX = mmX - entities.player.x * mmScale;
    const drawY = mmY - entities.player.y * mmScale;
    ctx.drawImage(terrainCanvas, drawX, drawY, world.width * mmScale, world.height * mmScale);

    // Landmark dots
    for (const lm of LANDMARKS) {
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.arc(drawX + lm.x * mmScale, drawY + lm.y * mmScale, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Objective marker on minimap
    if (objective) {
      const ox = drawX + objective.x * mmScale;
      const oy = drawY + objective.y * mmScale;
      ctx.strokeStyle = PALETTE.goldRoute;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(mmX, mmY);
      ctx.lineTo(ox, oy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath();
      ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Custom waypoint on minimap
    if (state.waypoint) {
      ctx.fillStyle = '#7ad7ff';
      ctx.beginPath();
      ctx.arc(drawX + state.waypoint.x * mmScale, drawY + state.waypoint.y * mmScale, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Player directional arrow at center
    ctx.save();
    ctx.translate(mmX, mmY);
    ctx.rotate(entities.player.facing);
    ctx.fillStyle = '#ff5b42';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
    ctx.save();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mmX, mmY, mmR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M · MAP', mmX, mmY + mmR + 14);
    ctx.restore();

    // 4) Area Arrival Banner
    if (state.regionBanner.timer > 0) {
      const alpha = clamp(state.regionBanner.timer, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 16px Georgia, serif';
      const tw = ctx.measureText(state.regionBanner.name).width + 44;
      ctx.fillStyle = 'rgba(18, 24, 34, 0.72)';
      ctx.strokeStyle = PALETTE.hudBorder;
      roundRectPath(ctx, viewW * 0.5 - tw * 0.5, 56, tw, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe5a3';
      ctx.textAlign = 'center';
      ctx.fillText(state.regionBanner.name, viewW * 0.5, 78);
      ctx.restore();
    }

    // 5) Toast notification
    if (quest.toast) {
      const alpha = clamp(quest.toast.timer * 1.4, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '600 13px system-ui, sans-serif';
      const tw = Math.min(viewW - 40, ctx.measureText(quest.toast.text).width + 32);
      ctx.fillStyle = 'rgba(20, 28, 40, 0.86)';
      ctx.strokeStyle = '#ffd875';
      roundRectPath(ctx, viewW * 0.5 - tw * 0.5, 98, tw, 32, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.hudText;
      ctx.textAlign = 'center';
      ctx.fillText(quest.toast.text, viewW * 0.5, 119);
      ctx.restore();
    }

    // 6) NPC Dialogue bubble (bottom center)
    if (quest.dialogue) {
      const dw = Math.min(560, viewW - 48);
      const dx = viewW * 0.5 - dw * 0.5;
      const dy = viewH - 134;
      ctx.save();
      ctx.fillStyle = 'rgba(16, 22, 32, 0.9)';
      ctx.strokeStyle = '#ffd875';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, dx, dy, dw, 74, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd875';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${quest.dialogue.speaker} · ${quest.dialogue.role}`, dx + 18, dy + 24);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText(quest.dialogue.text, dx + 18, dy + 49, dw - 36);
      ctx.restore();
    } else if (prompt) {
      // Interaction prompt pill
      ctx.save();
      ctx.font = '700 13px system-ui, sans-serif';
      const pw = ctx.measureText(prompt).width + 32;
      const px = viewW * 0.5 - pw * 0.5;
      const py = viewH - 86;
      ctx.fillStyle = 'rgba(20, 28, 40, 0.88)';
      ctx.strokeStyle = '#ffd875';
      roundRectPath(ctx, px, py, pw, 32, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(prompt, viewW * 0.5, py + 21);
      ctx.restore();
    }

    // 7) Bottom Controls Hint Strip
    ctx.save();
    const hint = `WASD Move · Shift Sprint · E Mount/Talk/Beacon · M Map · Click Waypoint · P Pause · N ${muted ? 'Unmute' : 'Mute'} · R Restart`;
    ctx.font = '500 12px system-ui, sans-serif';
    const hw = Math.min(viewW - 24, ctx.measureText(hint).width + 30);
    ctx.fillStyle = 'rgba(14, 20, 30, 0.72)';
    roundRectPath(ctx, viewW * 0.5 - hw * 0.5, viewH - 42, hw, 26, 13);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.textAlign = 'center';
    ctx.fillText(hint, viewW * 0.5, viewH - 25);
    ctx.restore();
  }

  function drawTitleOverlay(state) {
    ctx.save();
    const bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, 'rgba(12, 18, 28, 0.34)');
    bg.addColorStop(0.5, 'rgba(12, 18, 28, 0.56)');
    bg.addColorStop(1, 'rgba(12, 18, 28, 0.72)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    const pw = Math.min(540, viewW - 48);
    const ph = 310;
    const px = viewW * 0.5 - pw * 0.5;
    const py = viewH * 0.5 - ph * 0.5;

    ctx.fillStyle = 'rgba(16, 22, 34, 0.82)';
    ctx.strokeStyle = 'rgba(255, 214, 122, 0.55)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe294';
    ctx.font = '700 46px Georgia, serif';
    ctx.fillText('EMBERVALE', viewW * 0.5, py + 76);

    ctx.fillStyle = '#f4ebd5';
    ctx.font = '600 17px Georgia, serif';
    ctx.fillText('— The Lantern Road —', viewW * 0.5, py + 108);

    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillText('Cross meadows, pinewood, lake & alpine peaks on foot, horse cart, or skiff.', viewW * 0.5, py + 144);
    ctx.fillText('Gather 5 Ember Shards · Deliver Lantern Oil · Kindle 3 Valley Beacons', viewW * 0.5, py + 166);

    ctx.fillStyle = '#dce4ee';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('WASD / Arrows: Move  ·  Shift: Sprint  ·  E: Cart / Boat / Talk  ·  M: World Map', viewW * 0.5, py + 206);

    const pulse = 0.88 + Math.sin(state.time * 4) * 0.12;
    ctx.fillStyle = `rgba(255, 206, 102, ${pulse})`;
    roundRectPath(ctx, viewW * 0.5 - 140, py + 232, 280, 46, 23);
    ctx.fill();
    ctx.fillStyle = '#1d160c';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('Press Enter or Click to Start', viewW * 0.5, py + 260);
    ctx.restore();
  }

  function drawFullMapOverlay(world, entities, quest, state, objective) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 24, 0.78)';
    ctx.fillRect(0, 0, viewW, viewH);

    const r = getFullMapRect();
    // Parchment frame
    ctx.fillStyle = '#2a241d';
    ctx.strokeStyle = '#d9b56c';
    ctx.lineWidth = 3;
    roundRectPath(ctx, r.x - 16, r.y - 44, r.w + 32, r.h + 84, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe5a3';
    ctx.font = '700 18px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Map of Embervale — The Lantern Road', r.x, r.y - 16);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Click anywhere to set waypoint · [M] / [Esc] Close', r.x + r.w, r.y - 16);

    // Terrain map image
    ctx.drawImage(terrainCanvas, r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    const sx = (wx) => r.x + (wx / world.width) * r.w;
    const sy = (wy) => r.y + (wy / world.height) * r.h;

    // Region titles softly inscribed
    ctx.font = 'italic 600 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 250, 236, 0.68)';
    for (const reg of REGIONS) {
      ctx.fillText(reg.name.toUpperCase(), sx(reg.x), sy(reg.y) + 28);
    }

    // Golden route line to active objective
    if (objective) {
      ctx.strokeStyle = PALETTE.goldRoute;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(sx(entities.player.x), sy(entities.player.y));
      ctx.lineTo(sx(objective.x), sy(objective.y));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Remaining shards & beacons
    for (const s of entities.shards) {
      if (s.collected) continue;
      ctx.fillStyle = '#ffbe4f';
      ctx.beginPath();
      ctx.arc(sx(s.x), sy(s.y), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of entities.beacons) {
      ctx.fillStyle = b.lit ? '#ff7b3b' : '#b8c0c9';
      ctx.fillRect(sx(b.x) - 4, sy(b.y) - 4, 8, 8);
    }

    // Landmarks + readable name badges
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const lm of LANDMARKS) {
      const lx = sx(lm.x);
      const ly = sy(lm.y);
      ctx.fillStyle = '#ffe596';
      ctx.strokeStyle = '#2a1f14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const tw = ctx.measureText(lm.name).width + 12;
      ctx.fillStyle = 'rgba(18, 24, 34, 0.82)';
      roundRectPath(ctx, lx - tw * 0.5, ly - 26, tw, 17, 6);
      ctx.fill();
      ctx.fillStyle = '#fff5dc';
      ctx.fillText(lm.name, lx, ly - 13);
    }

    // Custom waypoint
    if (state.waypoint) {
      ctx.strokeStyle = '#7ad7ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx(state.waypoint.x), sy(state.waypoint.y), 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player marker
    const px = sx(entities.player.x);
    const py = sy(entities.player.y);
    ctx.fillStyle = '#ff523b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Footer legend
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `● You   ★ Landmarks (${LANDMARKS.length})   ◆ Shards (${quest.shardsCollected}/${quest.totalShards})   ■ Beacons (${quest.beaconsLit}/${quest.totalBeacons})   ○ Waypoint`,
      r.x,
      r.y + r.h + 24
    );
    ctx.restore();
  }

  function drawPauseOverlay() {
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 28, 0.65)';
    ctx.fillRect(0, 0, viewW, viewH);
    const pw = 340;
    const ph = 180;
    const px = viewW * 0.5 - pw * 0.5;
    const py = viewH * 0.5 - ph * 0.5;
    ctx.fillStyle = 'rgba(18, 25, 38, 0.92)';
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
    roundRectPath(ctx, px, py, pw, ph, 16);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe294';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText('PAUSED', viewW * 0.5, py + 62);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillText('Press [P] or [Esc] to resume', viewW * 0.5, py + 106);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('Press [R] to restart · [M] for World Map', viewW * 0.5, py + 136);
    ctx.restore();
  }

  function drawVictoryOverlay(quest) {
    ctx.save();
    ctx.fillStyle = 'rgba(12, 16, 28, 0.58)';
    ctx.fillRect(0, 0, viewW, viewH);
    const pw = Math.min(480, viewW - 48);
    const ph = 270;
    const px = viewW * 0.5 - pw * 0.5;
    const py = viewH * 0.5 - ph * 0.5;

    ctx.fillStyle = 'rgba(18, 24, 36, 0.88)';
    ctx.strokeStyle = '#ffd875';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe28a';
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('Embervale Illuminated!', viewW * 0.5, py + 64);

    ctx.fillStyle = '#f4ebd5';
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillText('The Saltmere Lighthouse and all three beacons shine across the valley.', viewW * 0.5, py + 100);

    ctx.fillStyle = '#ffd573';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(
      `Time: ${formatTime(quest.elapsedTime)}   ·   Shards: ${quest.shardsCollected}/${quest.totalShards}   ·   Beacons: ${quest.beaconsLit}/${quest.totalBeacons}`,
      viewW * 0.5,
      py + 148
    );

    ctx.fillStyle = '#ffd068';
    roundRectPath(ctx, viewW * 0.5 - 135, py + 186, 270, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#1b140a';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('Press R or Enter to Play Again', viewW * 0.5, py + 213);
    ctx.restore();
  }

  function render({ world, entities, quest, state, objective, prompt, muted }) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    drawWorldScene(world, entities, quest, state, objective);

    if (state.mode === 'title') {
      drawTitleOverlay(state);
    } else if (state.mode === 'play') {
      drawHud(world, entities, quest, state, objective, prompt, muted);
    } else if (state.mode === 'map') {
      drawFullMapOverlay(world, entities, quest, state, objective);
    } else if (state.mode === 'pause') {
      drawHud(world, entities, quest, state, objective, null, muted);
      drawPauseOverlay();
    } else if (state.mode === 'victory') {
      drawVictoryOverlay(quest);
    }

    ctx.restore();
  }

  return {
    resize,
    getViewport,
    rebuildTerrain,
    mapScreenToWorld,
    render,
  };
}
