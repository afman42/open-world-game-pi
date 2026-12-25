// Procedural world generation: biomes, river/lake water tests, roads, trees, rocks,
// flowers, reeds, static colliders, and region lookup. Pure JS (DOM-free).

import { WORLD, LAKE, LANDMARKS, ROADS, REGIONS } from './config.js';
import { createRng, fbm2D } from './random.js';

export function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function distToSegmentSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return distSq(px, py, ax, ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return distSq(px, py, cx, cy);
}

// River flowing from the northern highlands down through the stone bridge into Saltmere Lake
export function riverCenterX(y) {
  return 2155 + Math.sin((y - 1230) * 0.0045) * 82 + Math.cos(y * 0.0022) * 35;
}

export function isOnBridge(x, y) {
  const bridge = LANDMARKS.find((l) => l.id === 'bridge');
  if (!bridge) return false;
  return Math.abs(x - bridge.x) <= 78 && Math.abs(y - bridge.y) <= 34;
}

export function lakeField(x, y, seed = 1) {
  const nx = (x - LAKE.cx) / LAKE.rx;
  const ny = (y - LAKE.cy) / LAKE.ry;
  const warp = (fbm2D(x * 0.0024, y * 0.0024, seed + 19, 3) - 0.5) * 0.34;
  return nx * nx + ny * ny + warp;
}

export function isRiverWater(x, y) {
  if (y < 840 || y > 1520) return false;
  if (isOnBridge(x, y)) return false;
  const rx = riverCenterX(y);
  const halfW = 34 + Math.sin(y * 0.01) * 6;
  return Math.abs(x - rx) < halfW;
}

export function isWater(x, y, seed = 1) {
  if (isOnBridge(x, y)) return false;
  if (lakeField(x, y, seed) < 0.92) return true;
  return isRiverWater(x, y);
}

export function getBiome(x, y, seed = 1) {
  const lf = lakeField(x, y, seed);
  if (!isOnBridge(x, y)) {
    if (lf < 0.62) return 'deepWater';
    if (lf < 0.92) return 'shallowWater';
    if (isRiverWater(x, y)) return 'shallowWater';
  }
  if (lf < 1.18) return 'sand';

  // Elevation rises strongly in the northeast (Embercrag Highlands & Frostcrest Summit)
  const elevNoise = fbm2D(x * 0.0018, y * 0.0018, seed + 71, 3);
  const neX = Math.max(0, (x - 1950) / 1500);
  const neY = Math.max(0, (1250 - y) / 1250);
  const elevation = Math.sqrt(neX * neY) * 1.15 + elevNoise * 0.32;
  if (elevation > 0.94) return 'snow';
  if (elevation > 0.58) return 'highland';

  // Pinewood in the northwest
  const forestNoise = fbm2D(x * 0.0022, y * 0.0022, seed + 137, 3);
  const nwX = Math.max(0, (1520 - x) / 1520);
  const nwY = Math.max(0, (1520 - y) / 1520);
  if (Math.sqrt(nwX * nwY) * 0.92 + forestNoise * 0.42 > 0.54) return 'forest';

  // Flower meadows in the southwest
  const swX = Math.max(0, (1650 - x) / 1650);
  const swY = Math.max(0, (y - 1350) / 1250);
  if (Math.sqrt(swX * swY) * 0.92 + forestNoise * 0.38 > 0.50) return 'flowers';

  return 'meadow';
}

export function minRoadDistSq(x, y) {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const d = distToSegmentSq(x, y, road[i].x, road[i].y, road[i + 1].x, road[i + 1].y);
      if (d < best) best = d;
    }
  }
  return best;
}

export function getRegionName(x, y) {
  let best = REGIONS[0];
  let bestScore = Infinity;
  for (const r of REGIONS) {
    const d = Math.hypot(x - r.x, y - r.y) / r.r;
    if (d < bestScore) {
      bestScore = d;
      best = r;
    }
  }
  return best.name;
}

export function createWorld(seed = 1) {
  const rng = createRng(seed);
  const props = [];
  const flowers = [];
  const colliders = [];

  // Register static colliders for landmarks and village buildings
  for (const lm of LANDMARKS) {
    if (lm.type === 'village' && lm.buildings) {
      for (const b of lm.buildings) {
        colliders.push({
          x: b.x + b.w * 0.5,
          y: b.y + b.h * 0.55,
          r: Math.max(b.w, b.h) * 0.44,
          kind: 'building',
        });
      }
    } else if (lm.type === 'lighthouse') {
      colliders.push({ x: lm.x, y: lm.y, r: 28, kind: 'landmark' });
    } else if (lm.type === 'windmill') {
      colliders.push({ x: lm.x, y: lm.y + 4, r: 30, kind: 'landmark' });
    } else if (lm.type === 'ruins') {
      colliders.push({ x: lm.x, y: lm.y, r: 34, kind: 'landmark' });
    } else if (lm.type === 'shrine') {
      colliders.push({ x: lm.x, y: lm.y, r: 36, kind: 'landmark' });
    }
  }

  const nearLandmark = (x, y, pad = 95) => {
    for (const lm of LANDMARKS) {
      if (distSq(x, y, lm.x, lm.y) < (lm.radius + pad) * (lm.radius + pad)) return true;
    }
    return false;
  };

  // Generate 520 trees across pinewood, meadow, highland edges
  for (let i = 0; i < 640; i++) {
    const x = 90 + rng() * (WORLD.width - 180);
    const y = 90 + rng() * (WORLD.height - 180);
    const biome = getBiome(x, y, seed);
    if (biome === 'deepWater' || biome === 'shallowWater' || biome === 'sand') continue;
    if (minRoadDistSq(x, y) < 52 * 52) continue;
    if (nearLandmark(x, y, 36)) continue;
    if (distSq(x, y, WORLD.spawn.x, WORLD.spawn.y) < 120 * 120) continue;

    // Density filter per biome
    const chance =
      biome === 'forest' ? 0.92 :
      biome === 'meadow' ? 0.42 :
      biome === 'flowers' ? 0.28 :
      biome === 'highland' ? 0.25 : 0.14;
    if (rng() > chance) continue;

    const kind =
      biome === 'forest' || biome === 'highland' || biome === 'snow'
        ? (biome === 'snow' ? 'snowPine' : 'pine')
        : (rng() < 0.72 ? 'oak' : 'pine');
    const scale = 0.78 + rng() * 0.56;
    props.push({
      type: 'tree',
      kind,
      x,
      y,
      scale,
      tint: rng(),
    });
    colliders.push({ x, y: y + 4, r: 10 * scale, kind: 'tree' });
  }

  // Generate 150 rocks & boulders
  for (let i = 0; i < 210; i++) {
    const x = 80 + rng() * (WORLD.width - 160);
    const y = 80 + rng() * (WORLD.height - 160);
    const biome = getBiome(x, y, seed);
    if (biome === 'deepWater' || biome === 'shallowWater') continue;
    if (minRoadDistSq(x, y) < 48 * 48) continue;
    if (nearLandmark(x, y, 24)) continue;

    const chance = biome === 'highland' || biome === 'snow' ? 0.85 : biome === 'sand' ? 0.45 : 0.24;
    if (rng() > chance) continue;

    const scale = 0.7 + rng() * 0.85;
    props.push({
      type: 'rock',
      x,
      y,
      scale,
      snowy: biome === 'snow',
      angle: rng() * Math.PI * 2,
    });
    if (scale > 1.05) {
      colliders.push({ x, y, r: 12 * scale, kind: 'rock' });
    }
  }

  // Generate 420 wildflower clusters (flat ground detail, non-colliding)
  const flowerColors = ['#f6d55c', '#f47b7b', '#f8f4e3', '#a688fa', '#ff9f5a', '#7cc7ff'];
  for (let i = 0; i < 480; i++) {
    const x = 70 + rng() * (WORLD.width - 140);
    const y = 70 + rng() * (WORLD.height - 140);
    const biome = getBiome(x, y, seed);
    if (biome !== 'flowers' && biome !== 'meadow') continue;
    if (minRoadDistSq(x, y) < 34 * 34) continue;
    if (biome === 'meadow' && rng() > 0.35) continue;
    flowers.push({
      x,
      y,
      color: flowerColors[Math.floor(rng() * flowerColors.length)],
      size: 2.2 + rng() * 2.4,
      count: 3 + Math.floor(rng() * 4),
    });
  }

  // Shoreline reeds along Saltmere Lake
  for (let i = 0; i < 110; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.94 + rng() * 0.14;
    const x = LAKE.cx + Math.cos(ang) * LAKE.rx * rad;
    const y = LAKE.cy + Math.sin(ang) * LAKE.ry * rad;
    if (isWater(x, y, seed)) continue;
    if (nearLandmark(x, y, 15)) continue;
    props.push({
      type: 'reed',
      x,
      y,
      scale: 0.8 + rng() * 0.5,
      tint: rng(),
    });
  }

  // Ambient fireflies & clouds
  const fireflies = [];
  for (let i = 0; i < 95; i++) {
    fireflies.push({
      x: 120 + rng() * (WORLD.width - 240),
      y: 120 + rng() * (WORLD.height - 240),
      phase: rng() * Math.PI * 2,
      speed: 0.7 + rng() * 0.9,
      orbit: 14 + rng() * 26,
    });
  }

  const clouds = [];
  for (let i = 0; i < 18; i++) {
    clouds.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      rx: 130 + rng() * 140,
      ry: 52 + rng() * 46,
      speed: 10 + rng() * 14,
      alpha: 0.08 + rng() * 0.07,
    });
  }

  // Roadside lantern posts along the Lantern Road network
  const lanterns = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const a = road[i];
      const b = road[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 60) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const side = (i % 2 === 0 ? 1 : -1) * 26;
      const lx = (a.x + b.x) * 0.5 + nx * side;
      const ly = (a.y + b.y) * 0.5 + ny * side;
      if (isWater(lx, ly, seed)) continue;
      lanterns.push({ x: lx, y: ly, phase: rng() * Math.PI * 2 });
    }
  }

  // Gliding valley birds soaring across Embervale
  const birds = [];
  for (let i = 0; i < 22; i++) {
    birds.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      vx: 26 + rng() * 22,
      vy: -6 + rng() * 12,
      wingPhase: rng() * Math.PI * 2,
      wingSpeed: 5.5 + rng() * 3.0,
      scale: 0.75 + rng() * 0.45,
    });
  }

  return {
    seed,
    width: WORLD.width,
    height: WORLD.height,
    props,
    flowers,
    colliders,
    fireflies,
    clouds,
    lanterns,
    birds,
  };
}

export function resolveMovement(world, x, y, dx, dy, radius, inBoat = false) {
  let nx = Math.max(40, Math.min(world.width - 40, x + dx));
  let ny = Math.max(40, Math.min(world.height - 40, y + dy));

  // Water / land boundary enforcement
  if (inBoat) {
    if (!isWater(nx, ny, world.seed)) {
      if (isWater(nx, y, world.seed)) ny = y;
      else if (isWater(x, ny, world.seed)) nx = x;
      else {
        nx = x;
        ny = y;
      }
    }
    return { x: nx, y: ny };
  }

  if (isWater(nx, ny, world.seed)) {
    if (!isWater(nx, y, world.seed)) ny = y;
    else if (!isWater(x, ny, world.seed)) nx = x;
    else {
      nx = x;
      ny = y;
    }
  }

  // Circle-vs-circle pushout against buildings, landmarks, trees, large rocks
  for (let pass = 0; pass < 2; pass++) {
    for (const c of world.colliders) {
      const vx = nx - c.x;
      const vy = ny - c.y;
      const minDist = radius + c.r;
      const dSq = vx * vx + vy * vy;
      if (dSq < minDist * minDist && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        nx += (vx / d) * push;
        ny += (vy / d) * push;
      }
    }
  }

  return { x: nx, y: ny };
}
