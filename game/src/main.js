// Main game loop, camera, deterministic shot modes, and module wiring for
// Embervale — The Lantern Road.

import { WORLD, LANDMARKS } from './config.js';
import { createWorld, getRegionName } from './world.js';
import { createEntities, updateEntities, tryToggleVehicle, spawnParticles } from './entities.js';
import {
  createQuestState,
  updateQuests,
  tryInteractQuestOrNpc,
  getActiveObjective,
  getInteractionPrompt,
  showToast,
} from './quests.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Math.max(1, parseInt(params.get('seed') || '1', 10) || 1);
const shotMode = params.get('shot') || null; // 'start' | 'play' | 'map' | 'end' | null

const audio = createAudio();
let world = createWorld(seed);
let entities = createEntities(seed);
let quest = createQuestState();
const renderer = createRenderer(canvas, world);

const state = {
  mode: 'title', // 'title' | 'play' | 'map' | 'pause' | 'victory'
  time: 0,
  dayTime: 0.28, // 0..1 (0.28 = warm morning, 0.72 = golden dusk, 0.84 = twilight)
  daySpeed: 1 / 150,
  freezeDay: false,
  camera: { x: WORLD.spawn.x, y: WORLD.spawn.y },
  waypoint: null, // { x, y }
  currentRegion: getRegionName(WORLD.spawn.x, WORLD.spawn.y),
  regionBanner: { name: '', timer: 0 },
  shotMode,
};

function resetGame() {
  world = createWorld(seed);
  entities = createEntities(seed);
  quest = createQuestState();
  renderer.rebuildTerrain(world);
  state.mode = 'play';
  state.dayTime = 0.28;
  state.freezeDay = false;
  state.waypoint = null;
  state.camera.x = entities.player.x;
  state.camera.y = entities.player.y;
  state.currentRegion = getRegionName(entities.player.x, entities.player.y);
  state.regionBanner = { name: state.currentRegion, timer: 2.8 };
  showToast(quest, 'Welcome to Embervale! Press [E] near the cart to ride.', 4.0);
}

function configureShotMode(mode) {
  if (!mode) return;
  state.freezeDay = true;
  if (mode === 'start') {
    state.mode = 'title';
    state.dayTime = 0.26; // sunlit valley morning
    // Frame village, roads, cart, and lake shore together
    state.camera.x = 1760;
    state.camera.y = 1420;
    entities.player.x = 1620;
    entities.player.y = 1360;
    entities.player.facing = 0.45;
  } else if (mode === 'play') {
    state.mode = 'play';
    state.dayTime = 0.68; // golden-hour dusk with warm lantern glow
    // Player mounted on horse-drawn cart riding road near lighthouse & village
    entities.player.vehicle = 'cart';
    entities.player.x = 1915;
    entities.player.y = 1615;
    entities.player.facing = 0.68;
    entities.cart.x = 1915;
    entities.cart.y = 1615;
    entities.cart.angle = 0.68;
    entities.cart.wheelSpin = 1.4;
    entities.cart.trotPhase = 1.1;
    // Quest stage 2 with 3/5 shards shown in HUD as requested, plus active golden route
    entities.shards[0].collected = true;
    entities.shards[1].collected = true;
    entities.shards[2].collected = true;
    quest.shardsCollected = 3;
    quest.stage = 2;
    quest.elapsedTime = 142;
    state.waypoint = { x: 2050, y: 1740 };
    state.camera.x = 1945;
    state.camera.y = 1645;
    state.currentRegion = 'Saltmere Shore';
    state.regionBanner = { name: 'Saltmere Shore', timer: 3.0 };
  } else if (mode === 'map') {
    state.mode = 'map';
    state.dayTime = 0.35;
    entities.player.vehicle = 'cart';
    entities.player.x = 1860;
    entities.player.y = 1520;
    entities.cart.x = 1860;
    entities.cart.y = 1520;
    entities.shards[0].collected = true;
    entities.shards[1].collected = true;
    quest.shardsCollected = 2;
    quest.stage = 1;
    state.waypoint = { x: 2880, y: 560 };
    state.camera.x = 1860;
    state.camera.y = 1520;
  } else if (mode === 'end') {
    state.mode = 'victory';
    state.dayTime = 0.78; // rich dusk sky with lit lighthouse & glowing beacons
    entities.player.vehicle = 'cart';
    entities.player.x = 2010;
    entities.player.y = 1690;
    entities.cart.x = 2010;
    entities.cart.y = 1690;
    entities.cart.angle = -0.35;
    for (const s of entities.shards) s.collected = true;
    for (const b of entities.beacons) b.lit = true;
    quest.shardsCollected = 5;
    quest.oilDelivered = true;
    quest.beaconsLit = 3;
    quest.stage = 4;
    quest.completed = true;
    quest.elapsedTime = 264;
    state.camera.x = 2020;
    state.camera.y = 1660;
  }
}

const input = createInput(canvas, {
  onGesture() {
    audio.unlock();
  },
  onStartOrConfirm() {
    if (state.mode === 'title') {
      state.mode = 'play';
      state.freezeDay = false;
      state.regionBanner = { name: state.currentRegion, timer: 2.8 };
      showToast(quest, 'Collect 5 Ember Shards along the Lantern Road. Press [E] near the cart to ride!', 4.5);
      audio.playChime();
    } else if (state.mode === 'pause') {
      state.mode = 'play';
    } else if (state.mode === 'victory') {
      resetGame();
    }
  },
  onInteract() {
    if (state.mode !== 'play') return;
    if (tryInteractQuestOrNpc(quest, entities, audio)) return;
    const res = tryToggleVehicle(entities, world, audio);
    if (res && res.message) {
      showToast(quest, res.message, 2.6);
    }
  },
  onToggleMap() {
    if (state.mode === 'play') state.mode = 'map';
    else if (state.mode === 'map') state.mode = 'play';
  },
  onTogglePause() {
    if (state.mode === 'play') state.mode = 'pause';
    else if (state.mode === 'pause' || state.mode === 'map') state.mode = 'play';
  },
  onToggleMute() {
    const muted = audio.toggleMute();
    showToast(quest, muted ? 'Audio muted [N]' : 'Audio unmuted [N]', 1.8);
  },
  onRestart() {
    if (state.mode === 'play' || state.mode === 'pause' || state.mode === 'victory') {
      resetGame();
    }
  },
  onClick(mx, my) {
    if (state.mode === 'title') {
      state.mode = 'play';
      state.freezeDay = false;
      state.regionBanner = { name: state.currentRegion, timer: 2.8 };
      showToast(quest, 'Collect 5 Ember Shards along the Lantern Road. Press [E] near the cart to ride!', 4.5);
      audio.playChime();
      return;
    }
    if (state.mode === 'victory') {
      resetGame();
      return;
    }
    if (state.mode === 'play') {
      // Convert screen click to world coordinates and set custom waypoint
      const view = renderer.getViewport();
      const wx = Math.max(40, Math.min(world.width - 40, state.camera.x - view.w * 0.5 + mx));
      const wy = Math.max(40, Math.min(world.height - 40, state.camera.y - view.h * 0.5 + my));
      state.waypoint = { x: wx, y: wy };
      spawnParticles(entities, wx, wy, '#7ad7ff', 10, 55, 0.5);
      audio.playChime();
    } else if (state.mode === 'map') {
      const worldPt = renderer.mapScreenToWorld(mx, my);
      if (worldPt) {
        state.waypoint = worldPt;
        audio.playChime();
      }
    }
  },
});

configureShotMode(shotMode);

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 1.5));
}
window.addEventListener('resize', resize);
resize();

let lastTs = performance.now();

function step(dt) {
  state.time += dt;

  // Drift clouds and soar birds gently in all modes so even shot modes feel alive
  for (const c of world.clouds) {
    c.x += c.speed * dt;
    if (c.x - c.rx > world.width) c.x = -c.rx;
  }
  for (const b of world.birds) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.wingPhase += b.wingSpeed * dt;
    if (b.x > world.width + 60) b.x = -60;
    if (b.y < -60) b.y = world.height + 60;
    else if (b.y > world.height + 60) b.y = -60;
  }

  if (state.mode === 'play') {
    if (!state.freezeDay) {
      state.dayTime = (state.dayTime + dt * state.daySpeed) % 1;
    }

    updateEntities(entities, world, input, dt, audio);
    updateQuests(quest, entities, dt, audio);

    if (quest.completed && state.mode === 'play') {
      state.mode = 'victory';
    }

    // Clear waypoint when player arrives near it
    if (state.waypoint && Math.hypot(state.waypoint.x - entities.player.x, state.waypoint.y - entities.player.y) < 42) {
      state.waypoint = null;
    }

    // Smooth camera follow clamped to world bounds
    const view = renderer.getViewport();
    const targetX = Math.max(view.w * 0.5, Math.min(world.width - view.w * 0.5, entities.player.x));
    const targetY = Math.max(view.h * 0.5, Math.min(world.height - view.h * 0.5, entities.player.y));
    const lerp = Math.min(1, dt * 7.5);
    state.camera.x += (targetX - state.camera.x) * lerp;
    state.camera.y += (targetY - state.camera.y) * lerp;

    // Region arrival banner
    const reg = getRegionName(entities.player.x, entities.player.y);
    if (reg !== state.currentRegion) {
      state.currentRegion = reg;
      state.regionBanner = { name: reg, timer: 3.0 };
    }
    if (state.regionBanner.timer > 0 && !shotMode) {
      state.regionBanner.timer = Math.max(0, state.regionBanner.timer - dt);
    }
  } else if (state.mode === 'title' && !shotMode) {
    // Gentle scenic camera drift around Hearthhaven & Saltmere Shore on title screen
    state.camera.x = 1760 + Math.cos(state.time * 0.14) * 140;
    state.camera.y = 1420 + Math.sin(state.time * 0.11) * 90;
    state.dayTime = (state.dayTime + dt * state.daySpeed * 0.4) % 1;
  }

  if (statusEl) {
    const modeLabel =
      state.mode === 'title' ? 'Title' :
      state.mode === 'map' ? 'World Map' :
      state.mode === 'pause' ? 'Paused' :
      state.mode === 'victory' ? 'Victory' : state.currentRegion;
    statusEl.textContent = `Embervale · ${modeLabel} · ${LANDMARKS.length} Landmarks · Seed ${seed}`;
  }
}

function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  step(dt);

  const objective = getActiveObjective(quest, entities);
  const prompt = state.mode === 'play' ? getInteractionPrompt(quest, entities) : null;
  renderer.render({
    world,
    entities,
    quest,
    state,
    objective,
    prompt,
    muted: audio.isMuted(),
  });

  requestAnimationFrame(frame);
}

// Render one immediate deterministic frame so headless screenshot tools capture a rich image right away
renderer.render({
  world,
  entities,
  quest,
  state,
  objective: getActiveObjective(quest, entities),
  prompt: state.mode === 'play' ? getInteractionPrompt(quest, entities) : null,
  muted: audio.isMuted(),
});
requestAnimationFrame(frame);
