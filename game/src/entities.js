// Entities: Player, Horse-drawn Cart, Lake Skiff (Boat), NPC Villagers,
// Ember Shards, Valley Beacons, and ephemeral particles. DOM-free.

import { WORLD, SHARD_LOCATIONS, BEACON_LOCATIONS, NPC_SPECS } from './config.js';
import { createRng } from './random.js';
import { resolveMovement, isWater } from './world.js';

export function createEntities(seed = 1) {
  const rng = createRng(seed + 409);

  const player = {
    x: WORLD.spawn.x,
    y: WORLD.spawn.y,
    vx: 0,
    vy: 0,
    facing: Math.PI * 0.25,
    radius: 13,
    walkCycle: 0,
    speed: 0,
    stamina: 100,
    maxStamina: 100,
    exhausted: false,
    vehicle: null, // null | 'cart' | 'boat'
    stepTimer: 0,
  };

  const cart = {
    x: WORLD.cartSpawn.x,
    y: WORLD.cartSpawn.y,
    angle: 0.2,
    wheelSpin: 0,
    trotPhase: 0,
    radius: 22,
  };

  const boat = {
    x: WORLD.boatSpawn.x,
    y: WORLD.boatSpawn.y,
    angle: 0.35,
    oarPhase: 0,
    radius: 20,
    wakeTimer: 0,
  };

  const shards = SHARD_LOCATIONS.map((s, idx) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    area: s.area,
    collected: false,
    bobPhase: idx * 1.3 + rng() * 2,
  }));

  const beacons = BEACON_LOCATIONS.map((b, idx) => ({
    id: b.id,
    name: b.name,
    x: b.x,
    y: b.y,
    lit: false,
    flickerPhase: idx * 2.1,
  }));

  const npcs = NPC_SPECS.map((spec, idx) => ({
    id: spec.id,
    name: spec.name,
    role: spec.role,
    homeX: spec.homeX,
    homeY: spec.homeY,
    x: spec.homeX,
    y: spec.homeY,
    targetX: spec.homeX,
    targetY: spec.homeY,
    cloak: spec.cloak,
    hat: spec.hat,
    wanderRadius: spec.wanderRadius,
    lines: spec.lines,
    facing: Math.PI * 0.5,
    walkCycle: idx * 1.1,
    pauseTimer: 1 + rng() * 3,
    rngSeed: seed + 900 + idx * 31,
  }));

  return {
    player,
    cart,
    boat,
    shards,
    beacons,
    npcs,
    particles: [],
  };
}

export function spawnParticles(entities, x, y, color, count = 12, speed = 75, life = 0.75) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const spd = speed * (0.4 + Math.random() * 0.8);
    entities.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 14,
      color,
      size: 2.2 + Math.random() * 2.6,
      life,
      maxLife: life,
    });
  }
}

export function updateEntities(entities, world, input, dt, audio) {
  const { player, cart, boat, npcs, particles } = entities;

  // Player movement
  let ix = 0;
  let iy = 0;
  if (input.left) ix -= 1;
  if (input.right) ix += 1;
  if (input.up) iy -= 1;
  if (input.down) iy += 1;
  const moving = ix !== 0 || iy !== 0;
  if (moving) {
    const len = Math.hypot(ix, iy);
    ix /= len;
    iy /= len;
  }

  let baseSpeed = 152;
  let sprinting = false;

  if (player.vehicle === 'cart') {
    baseSpeed = 278;
    if (input.sprint && moving && player.stamina > 8 && !player.exhausted) {
      baseSpeed = 342;
      sprinting = true;
    }
  } else if (player.vehicle === 'boat') {
    baseSpeed = 232;
    if (input.sprint && moving && player.stamina > 8 && !player.exhausted) {
      baseSpeed = 285;
      sprinting = true;
    }
  } else {
    if (input.sprint && moving && player.stamina > 5 && !player.exhausted) {
      baseSpeed = 228;
      sprinting = true;
    }
  }

  if (sprinting) {
    player.stamina = Math.max(0, player.stamina - dt * 28);
    if (player.stamina <= 0.5) player.exhausted = true;
  } else {
    player.stamina = Math.min(player.maxStamina, player.stamina + dt * (moving ? 16 : 28));
    if (player.exhausted && player.stamina >= 28) player.exhausted = false;
  }

  const dx = ix * baseSpeed * dt;
  const dy = iy * baseSpeed * dt;
  const radius = player.vehicle === 'cart' ? 18 : player.vehicle === 'boat' ? 16 : player.radius;

  const moved = resolveMovement(world, player.x, player.y, dx, dy, radius, player.vehicle === 'boat');
  const actualDx = moved.x - player.x;
  const actualDy = moved.y - player.y;
  player.x = moved.x;
  player.y = moved.y;
  player.vx = dt > 0 ? actualDx / dt : 0;
  player.vy = dt > 0 ? actualDy / dt : 0;
  player.speed = Math.hypot(player.vx, player.vy);

  if (player.speed > 8) {
    const targetAng = Math.atan2(actualDy, actualDx);
    // Smooth angular turning for cart & boat, crisp for foot
    if (player.vehicle) {
      let diff = targetAng - player.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.facing += diff * Math.min(1, dt * 8.5);
    } else {
      player.facing = targetAng;
    }

    player.walkCycle += dt * (player.speed * 0.065);
    player.stepTimer -= dt;
    if (player.stepTimer <= 0) {
      if (player.vehicle === 'cart') {
        player.stepTimer = 0.24;
        if (audio) audio.playHoof();
        if (particles.length < 180) {
          particles.push({
            x: player.x - Math.cos(player.facing) * 26 + (Math.random() - 0.5) * 8,
            y: player.y - Math.sin(player.facing) * 26 + (Math.random() - 0.5) * 8,
            vx: -Math.cos(player.facing) * 18,
            vy: -Math.sin(player.facing) * 18 - 5,
            color: 'rgba(210, 186, 145, 0.75)',
            size: 3.5,
            life: 0.45,
            maxLife: 0.45,
          });
        }
      } else if (player.vehicle === 'boat') {
        player.stepTimer = 0.16;
        if (particles.length < 180) {
          particles.push({
            x: player.x - Math.cos(player.facing) * 20,
            y: player.y - Math.sin(player.facing) * 20,
            vx: -Math.cos(player.facing) * 10 + (Math.random() - 0.5) * 14,
            vy: -Math.sin(player.facing) * 10 + (Math.random() - 0.5) * 14,
            color: 'rgba(225, 248, 255, 0.72)',
            size: 4.0,
            life: 0.55,
            maxLife: 0.55,
          });
        }
      } else {
        player.stepTimer = sprinting ? 0.25 : 0.34;
        if (audio) audio.playStep();
      }
    }
  }

  if (player.vehicle === 'cart') {
    cart.x = player.x;
    cart.y = player.y;
    cart.angle = player.facing;
    cart.wheelSpin += player.speed * dt * 0.14;
    cart.trotPhase += player.speed * dt * 0.085;
  } else if (player.vehicle === 'boat') {
    boat.x = player.x;
    boat.y = player.y;
    boat.angle = player.facing;
    boat.oarPhase += player.speed * dt * 0.07;
  }

  // Update NPC wandering smoothly around their home points
  for (const npc of npcs) {
    if (npc.pauseTimer > 0) {
      npc.pauseTimer -= dt;
      if (npc.pauseTimer <= 0) {
        const ang = (Math.sin(npc.rngSeed + npc.walkCycle * 3.1) * 0.5 + 0.5) * Math.PI * 2;
        const rad = ((Math.cos(npc.rngSeed * 1.7 + npc.walkCycle) * 0.5 + 0.5) * 0.8 + 0.2) * npc.wanderRadius;
        const candX = npc.homeX + Math.cos(ang) * rad;
        const candY = npc.homeY + Math.sin(ang) * rad;
        if (!isWater(candX, candY, world.seed)) {
          npc.targetX = candX;
          npc.targetY = candY;
        }
      }
    } else {
      const dxN = npc.targetX - npc.x;
      const dyN = npc.targetY - npc.y;
      const d = Math.hypot(dxN, dyN);
      if (d < 4) {
        npc.pauseTimer = 2.0 + ((npc.rngSeed % 5) * 0.5);
      } else {
        const step = Math.min(d, 34 * dt);
        npc.x += (dxN / d) * step;
        npc.y += (dyN / d) * step;
        npc.facing = Math.atan2(dyN, dxN);
        npc.walkCycle += dt * 4.2;
      }
    }
  }

  // Update lit beacon ember particles gently
  for (const b of entities.beacons) {
    if (b.lit && Math.random() < dt * 7 && particles.length < 200) {
      particles.push({
        x: b.x + (Math.random() - 0.5) * 14,
        y: b.y - 16,
        vx: (Math.random() - 0.5) * 12,
        vy: -24 - Math.random() * 24,
        color: Math.random() < 0.5 ? '#ffbe4f' : '#ff6b2b',
        size: 2.5 + Math.random() * 2,
        life: 0.9,
        maxLife: 0.9,
      });
    }
  }

  // Integrate particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

export function tryToggleVehicle(entities, world, audio) {
  const { player, cart, boat } = entities;

  if (player.vehicle === 'cart') {
    // Dismount safely beside the cart
    const sideAngle = cart.angle + Math.PI * 0.5;
    const tx = cart.x + Math.cos(sideAngle) * 32;
    const ty = cart.y + Math.sin(sideAngle) * 32;
    const pos = resolveMovement(world, cart.x, cart.y, tx - cart.x, ty - cart.y, player.radius, false);
    player.x = pos.x;
    player.y = pos.y;
    player.vehicle = null;
    if (audio) audio.playMount(false);
    return { action: 'dismount', message: 'Dismounted the lantern cart.' };
  }

  if (player.vehicle === 'boat') {
    // Search nearby shore ring for dry land to step onto
    for (let ring = 26; ring <= 84; ring += 14) {
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16;
        const lx = boat.x + Math.cos(a) * ring;
        const ly = boat.y + Math.sin(a) * ring;
        if (!isWater(lx, ly, world.seed)) {
          player.x = lx;
          player.y = ly;
          player.vehicle = null;
          if (audio) audio.playMount(false);
          return { action: 'disembark', message: 'Stepped ashore from the Saltmere skiff.' };
        }
      }
    }
    return { action: 'blocked', message: 'Row closer to the sandy shore to disembark.' };
  }

  // On foot: check cart proximity first, then boat
  if (Math.hypot(player.x - cart.x, player.y - cart.y) < 62) {
    player.vehicle = 'cart';
    player.x = cart.x;
    player.y = cart.y;
    player.facing = cart.angle;
    if (audio) audio.playMount(true);
    return { action: 'mount', message: 'Mounted the horse-drawn cart! Press [Shift] to gallop.' };
  }

  if (Math.hypot(player.x - boat.x, player.y - boat.y) < 68) {
    player.vehicle = 'boat';
    player.x = boat.x;
    player.y = boat.y;
    player.facing = boat.angle;
    if (audio) audio.playMount(true);
    return { action: 'board', message: 'Boarded the Saltmere skiff! Glide across the lake.' };
  }

  return null;
}
