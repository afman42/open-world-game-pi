# open-world-game-pi

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/afman42/open-world-game-pi/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/afman42/open-world-game-pi/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

## Embervale — The Lantern Road

**Embervale — The Lantern Road** is an original top-down 2D open-world browser adventure built with zero external dependencies, zero network requests, and 100% procedural Canvas art and WebAudio sound synthesis.

Explore a seamless **3600 × 2600** seeded valley spanning six distinct biomes—**Hearthhaven Valley** meadows, **Whispering Pinewood** forests, **Sunpetal Meadows** flower fields, **Saltmere Shore** dunes and lake, **Embercrag Highlands**, and **Frostcrest Summit**—connected by cobblestone and dirt roads.

### Features
- **Six Named Landmarks:** Hearthhaven Village (multi-house town square), Saltmere Lighthouse (sweeping beacon beam), Sunpetal Windmill (rotating sails), Pinewood Watchtower ruins, Embercrag Observatory dome, and the Old Stone Bridge spanning the highland river.
- **On Foot, Cart, or Lake Skiff:** Traverse on foot with sprint stamina, press `E` beside the horse-drawn cart near spawn to ride swiftly along roads with animated trotting horse and turning wheels, or board the Saltmere skiff at the shore to cross the lake.
- **Three-Stage Lantern Quest:**
  1. Gather **5 Ember Shards** near valley landmarks.
  2. Deliver the **lantern oil** to **Keeper Orin** at Saltmere Lighthouse.
  3. Kindle the **3 Stone Beacons** across Embervale to illuminate the valley and trigger the victory screen.
- **Living Valley:** Wandering NPC villagers with dialogue bubbles, dynamic day/dusk/night cycle with warm lantern glow, drifting cloud shadows, shoreline reeds, water sparkles, and evening fireflies.
- **Navigation & HUD:** Compass strip, live area banner, quest tracker, stamina bar, circular minimap, animated golden dotted objective route, click-to-place custom waypoints, and full-screen interactive world map (`M`).
- **Deterministic Screenshot Modes:** `?shot=start`, `?shot=play`, `?shot=map`, `?shot=end`, plus `?seed=<n>`.

### Controls
| Input | Action |
|---|---|
| `WASD` / `Arrow Keys` | Move / steer cart or skiff |
| `Shift` | Sprint / gallop (uses stamina) |
| `E` | Mount/dismount cart or skiff, speak to NPCs, kindle beacons |
| `M` | Toggle full-screen world map |
| `Click` | Start game (from title) or place a custom map waypoint |
| `P` / `Esc` | Pause / close map |
| `N` | Mute / unmute procedural WebAudio |
| `R` | Restart adventure |

### How to Run
Play locally in a desktop browser:
```bash
node serve.ts
# Open http://localhost:8080
```

Package and validate the make.fun dossier:
```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
