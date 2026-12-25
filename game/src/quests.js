// Quest state machine (3 stages), objective routing, shard pickups, beacon lighting,
// and NPC dialogue bubbles. DOM-free.

import { QUEST_STAGES } from './config.js';
import { spawnParticles } from './entities.js';

export function createQuestState() {
  return {
    stage: 1, // 1: Collect 5 shards, 2: Deliver oil to Keeper Orin, 3: Light 3 beacons, 4: Complete
    shardsCollected: 0,
    totalShards: 5,
    oilDelivered: false,
    beaconsLit: 0,
    totalBeacons: 3,
    completed: false,
    elapsedTime: 0,
    dialogue: null, // { speaker, role, text, timer }
    toast: null, // { text, timer }
  };
}

export function showToast(quest, text, duration = 3.2) {
  quest.toast = { text, timer: duration, maxTimer: duration };
}

export function showDialogue(quest, npc, text, duration = 5.5) {
  quest.dialogue = {
    speaker: npc.name,
    role: npc.role,
    text,
    timer: duration,
  };
}

export function getActiveObjective(quest, entities) {
  if (quest.stage === 1) {
    let nearest = null;
    let bestD = Infinity;
    for (const s of entities.shards) {
      if (s.collected) continue;
      const d = Math.hypot(s.x - entities.player.x, s.y - entities.player.y);
      if (d < bestD) {
        bestD = d;
        nearest = s;
      }
    }
    if (nearest) {
      return {
        x: nearest.x,
        y: nearest.y,
        label: `Ember Shard (${nearest.area})`,
        stageTitle: QUEST_STAGES[0].title,
        progress: `${quest.shardsCollected}/${quest.totalShards} Shards`,
      };
    }
  }

  if (quest.stage === 2) {
    const keeper = entities.npcs.find((n) => n.id === 'keeper');
    if (keeper) {
      return {
        x: keeper.x,
        y: keeper.y,
        label: 'Keeper Orin · Saltmere Lighthouse',
        stageTitle: QUEST_STAGES[1].title,
        progress: 'Deliver Lantern Oil [E]',
      };
    }
  }

  if (quest.stage === 3) {
    let nearest = null;
    let bestD = Infinity;
    for (const b of entities.beacons) {
      if (b.lit) continue;
      const d = Math.hypot(b.x - entities.player.x, b.y - entities.player.y);
      if (d < bestD) {
        bestD = d;
        nearest = b;
      }
    }
    if (nearest) {
      return {
        x: nearest.x,
        y: nearest.y,
        label: nearest.name,
        stageTitle: QUEST_STAGES[2].title,
        progress: `${quest.beaconsLit}/${quest.totalBeacons} Beacons Lit`,
      };
    }
  }

  return null;
}

export function updateQuests(quest, entities, dt, audio) {
  if (!quest.completed) {
    quest.elapsedTime += dt;
  }

  if (quest.dialogue) {
    quest.dialogue.timer -= dt;
    if (quest.dialogue.timer <= 0) quest.dialogue = null;
  }

  if (quest.toast) {
    quest.toast.timer -= dt;
    if (quest.toast.timer <= 0) quest.toast = null;
  }

  // Automatic shard pickup when player approaches (even mounted on cart)
  const pickupRadius = entities.player.vehicle === 'cart' ? 44 : 32;
  for (const s of entities.shards) {
    if (s.collected) continue;
    const d = Math.hypot(s.x - entities.player.x, s.y - entities.player.y);
    if (d <= pickupRadius) {
      s.collected = true;
      quest.shardsCollected += 1;
      spawnParticles(entities, s.x, s.y, '#ffd15c', 18, 95, 0.8);
      if (audio) audio.playPickup();
      if (quest.shardsCollected >= quest.totalShards && quest.stage === 1) {
        quest.stage = 2;
        showToast(quest, 'All 5 Ember Shards gathered! Deliver the lantern oil to Keeper Orin.', 4.4);
        if (audio) audio.playStageComplete();
      } else {
        showToast(quest, `Ember Shard collected (${quest.shardsCollected}/${quest.totalShards}) — ${s.area}`);
      }
    }
  }
}

export function tryInteractQuestOrNpc(quest, entities, audio) {
  const { player, npcs, beacons } = entities;

  // 1) Check beacons if in stage 3
  if (quest.stage === 3) {
    for (const b of beacons) {
      if (b.lit) continue;
      if (Math.hypot(b.x - player.x, b.y - player.y) < 76) {
        b.lit = true;
        quest.beaconsLit += 1;
        spawnParticles(entities, b.x, b.y - 14, '#ff9d3b', 28, 120, 1.0);
        if (quest.beaconsLit >= quest.totalBeacons) {
          quest.stage = 4;
          quest.completed = true;
          showToast(quest, 'All 3 Valley Beacons blaze! Embervale is restored!', 5.0);
          if (audio) audio.playVictory();
        } else {
          showToast(quest, `${b.name} kindled! (${quest.beaconsLit}/${quest.totalBeacons})`);
          if (audio) audio.playStageComplete();
        }
        return true;
      }
    }
  }

  // 2) Check nearby NPCs
  let closestNpc = null;
  let bestD = 78;
  for (const npc of npcs) {
    const d = Math.hypot(npc.x - player.x, npc.y - player.y);
    if (d < bestD) {
      bestD = d;
      closestNpc = npc;
    }
  }

  if (closestNpc) {
    if (closestNpc.id === 'keeper') {
      if (quest.stage === 1) {
        showDialogue(quest, closestNpc, closestNpc.lines.stage1);
      } else if (quest.stage === 2) {
        quest.oilDelivered = true;
        quest.stage = 3;
        spawnParticles(entities, closestNpc.x, closestNpc.y - 10, '#ffe07d', 24, 110, 0.9);
        showDialogue(quest, closestNpc, closestNpc.lines.stage2, 6.2);
        showToast(quest, 'Saltmere Lighthouse lit! Kindle the 3 stone beacons.', 4.4);
        if (audio) audio.playStageComplete();
      } else if (quest.stage === 3) {
        showDialogue(quest, closestNpc, closestNpc.lines.stage3);
      } else {
        showDialogue(quest, closestNpc, closestNpc.lines.done);
      }
    } else {
      showDialogue(quest, closestNpc, closestNpc.lines.default);
    }
    if (audio) audio.playChime();
    return true;
  }

  return false;
}

export function getInteractionPrompt(quest, entities) {
  const { player, cart, boat, npcs, beacons } = entities;

  if (quest.stage === 3) {
    for (const b of beacons) {
      if (!b.lit && Math.hypot(b.x - player.x, b.y - player.y) < 76) {
        return `[E] Kindle ${b.name}`;
      }
    }
  }

  for (const npc of npcs) {
    if (Math.hypot(npc.x - player.x, npc.y - player.y) < 78) {
      if (npc.id === 'keeper' && quest.stage === 2) {
        return `[E] Deliver Lantern Oil to ${npc.name}`;
      }
      return `[E] Speak with ${npc.name}`;
    }
  }

  if (player.vehicle === 'cart') {
    return '[E] Dismount Cart';
  }
  if (player.vehicle === 'boat') {
    return '[E] Disembark onto Shore';
  }
  if (Math.hypot(player.x - cart.x, player.y - cart.y) < 62) {
    return '[E] Mount Horse-Drawn Cart';
  }
  if (Math.hypot(player.x - boat.x, player.y - boat.y) < 68) {
    return '[E] Board Saltmere Skiff';
  }

  return null;
}
