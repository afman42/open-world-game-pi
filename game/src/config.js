// World geometry, color palette, landmarks, roads, quests, and NPC definitions.
// DOM-free so it can be imported directly in Node for sanity verification.

export const WORLD = {
  width: 3600,
  height: 2600,
  tileSize: 20, // offscreen biome map resolution: 180x130 cells upscaled smoothly
  spawn: { x: 1620, y: 1360 },
  cartSpawn: { x: 1550, y: 1320 },
  boatSpawn: { x: 2030, y: 1560 },
};

export const PALETTE = {
  meadowBase: '#6ea858',
  meadowLight: '#82bc63',
  meadowDark: '#589046',
  forestBase: '#3d6f42',
  forestDeep: '#2d5635',
  flowerBase: '#78b65d',
  sandBase: '#e4cc92',
  sandWarm: '#d7b878',
  shallowWater: '#4aa3b8',
  deepWater: '#225e7d',
  highlandBase: '#7d8388',
  highlandLight: '#979ca0',
  snowBase: '#e9eff5',
  snowShade: '#cdd9e6',
  roadDirt: '#c5a474',
  roadEdge: '#9e7e52',
  roadStone: '#b7afa3',
  goldRoute: '#ffd86b',
  goldGlow: 'rgba(255, 214, 92, 0.45)',
  lanternWarm: '#ffba52',
  emberCore: '#ff7a3c',
  hudBg: 'rgba(18, 24, 34, 0.78)',
  hudBorder: 'rgba(255, 214, 130, 0.35)',
  hudText: '#f7f1e3',
  hudMuted: '#b7c2d0',
};

export const LAKE = {
  cx: 2450,
  cy: 1680,
  rx: 560,
  ry: 420,
};

export const REGIONS = [
  { id: 'hearthhaven', name: 'Hearthhaven Valley', x: 1620, y: 1360, r: 420 },
  { id: 'pinewood', name: 'Whispering Pinewood', x: 760, y: 820, r: 520 },
  { id: 'bloomfield', name: 'Sunpetal Meadows', x: 960, y: 1960, r: 500 },
  { id: 'saltmere', name: 'Saltmere Shore', x: 2450, y: 1680, r: 660 },
  { id: 'embercrag', name: 'Embercrag Highlands', x: 2860, y: 560, r: 580 },
  { id: 'frostpeak', name: 'Frostcrest Summit', x: 3180, y: 340, r: 340 },
];

export const LANDMARKS = [
  {
    id: 'village',
    name: 'Hearthhaven Village',
    shortName: 'Hearthhaven',
    type: 'village',
    x: 1620,
    y: 1260,
    radius: 170,
    buildings: [
      { x: 1520, y: 1210, w: 74, h: 52, roof: '#b84b39', wall: '#efe2c8', door: true },
      { x: 1650, y: 1180, w: 86, h: 56, roof: '#3d6387', wall: '#f2e6cf', door: true },
      { x: 1755, y: 1255, w: 68, h: 48, roof: '#a85a3a', wall: '#e8dac0', door: true },
      { x: 1555, y: 1310, w: 64, h: 46, roof: '#7c4e38', wall: '#ede0c6', door: true },
    ],
  },
  {
    id: 'lighthouse',
    name: 'Saltmere Lighthouse',
    shortName: 'Lighthouse',
    type: 'lighthouse',
    x: 2050,
    y: 1740,
    radius: 75,
  },
  {
    id: 'windmill',
    name: 'Sunpetal Windmill',
    shortName: 'Windmill',
    type: 'windmill',
    x: 1080,
    y: 1900,
    radius: 72,
  },
  {
    id: 'ruins',
    name: 'Pinewood Watchtower',
    shortName: 'Watchtower',
    type: 'ruins',
    x: 780,
    y: 780,
    radius: 85,
  },
  {
    id: 'shrine',
    name: 'Embercrag Observatory',
    shortName: 'Observatory',
    type: 'shrine',
    x: 2880,
    y: 560,
    radius: 92,
  },
  {
    id: 'bridge',
    name: 'Old Stone Bridge',
    shortName: 'Stone Bridge',
    type: 'bridge',
    x: 2150,
    y: 1230,
    radius: 70,
  },
];

// Road network: polylines of {x, y} points smoothed and rendered as dirt/cobble lanes
export const ROADS = [
  // Village -> Windmill (southwest)
  [
    { x: 1620, y: 1350 },
    { x: 1470, y: 1480 },
    { x: 1310, y: 1650 },
    { x: 1190, y: 1790 },
    { x: 1080, y: 1900 },
  ],
  // Village -> Watchtower (northwest)
  [
    { x: 1580, y: 1240 },
    { x: 1390, y: 1120 },
    { x: 1180, y: 980 },
    { x: 960, y: 860 },
    { x: 780, y: 780 },
  ],
  // Village -> Lighthouse (southeast along shore)
  [
    { x: 1650, y: 1360 },
    { x: 1780, y: 1470 },
    { x: 1900, y: 1610 },
    { x: 2050, y: 1740 },
  ],
  // Village -> Stone Bridge -> Observatory (northeast highland road)
  [
    { x: 1720, y: 1280 },
    { x: 1940, y: 1255 },
    { x: 2150, y: 1230 },
    { x: 2380, y: 1110 },
    { x: 2560, y: 920 },
    { x: 2740, y: 730 },
    { x: 2880, y: 560 },
  ],
  // Coastal trail connecting Lighthouse -> Stone Bridge
  [
    { x: 2050, y: 1740 },
    { x: 1980, y: 1560 },
    { x: 2030, y: 1390 },
    { x: 2150, y: 1230 },
  ],
];

export const SHARD_LOCATIONS = [
  { id: 'shard-1', x: 1160, y: 1850, area: 'Sunpetal Windmill' },
  { id: 'shard-2', x: 865, y: 820, area: 'Pinewood Watchtower' },
  { id: 'shard-3', x: 2180, y: 1175, area: 'Old Stone Bridge' },
  { id: 'shard-4', x: 2810, y: 630, area: 'Embercrag Observatory' },
  { id: 'shard-5', x: 1885, y: 1620, area: 'Saltmere Coastline' },
];

export const BEACON_LOCATIONS = [
  { id: 'beacon-1', name: 'Windmill Ridge Beacon', x: 1020, y: 1790 },
  { id: 'beacon-2', name: 'Pinewood Tower Beacon', x: 850, y: 710 },
  { id: 'beacon-3', name: 'Embercrag Summit Beacon', x: 2960, y: 500 },
];

export const NPC_SPECS = [
  {
    id: 'keeper',
    name: 'Keeper Orin',
    role: 'Lighthouse Keeper',
    homeX: 2000,
    homeY: 1775,
    cloak: '#2f5d8a',
    hat: '#d9a441',
    wanderRadius: 34,
    lines: {
      stage1: 'Gather all 5 Ember Shards along the Lantern Road, traveler, then bring me the lantern oil!',
      stage2: 'Bless the stars! With this lantern oil, the Saltmere beam shines again. Now light the 3 highland beacons!',
      stage3: 'The coastal beam is bright. Ride out and kindle the 3 valley beacons before midnight!',
      done: 'Embervale glows from shore to summit! Thank you, Lantern-Bearer.',
    },
  },
  {
    id: 'miller',
    name: 'Bram the Miller',
    role: 'Windmill Tender',
    homeX: 1135,
    homeY: 1955,
    cloak: '#7b5a3c',
    hat: '#cbb38a',
    wanderRadius: 48,
    lines: {
      default: 'The wind off Sunpetal Meadows turns the sails day and night. Check by the wheel for a glowing shard!',
    },
  },
  {
    id: 'elara',
    name: 'Elder Elara',
    role: 'Village Chronicler',
    homeX: 1615,
    homeY: 1275,
    cloak: '#8f3f48',
    hat: '#e6cf9c',
    wanderRadius: 42,
    lines: {
      default: 'Take the horse-drawn cart near the square [E] to travel swiftly across Embervale.',
    },
  },
  {
    id: 'tomas',
    name: 'Ferryman Tomas',
    role: 'Harbor Boatwright',
    homeX: 1965,
    homeY: 1525,
    cloak: '#3c6e62',
    hat: '#8c6943',
    wanderRadius: 38,
    lines: {
      default: 'My skiff is moored right by the sandy cove. Press [E] beside it to cross Saltmere Lake.',
    },
  },
  {
    id: 'astrid',
    name: 'Stargazer Astrid',
    role: 'Observatory Scholar',
    homeX: 2835,
    homeY: 615,
    cloak: '#4e4278',
    hat: '#d7c4f2',
    wanderRadius: 40,
    lines: {
      default: 'From Embercrag Observatory you can see every lantern in the valley flicker to life.',
    },
  },
];

export const QUEST_STAGES = [
  {
    id: 1,
    title: 'Gather the Ember Shards',
    summary: 'Collect 5 fallen Ember Shards near the valley landmarks.',
  },
  {
    id: 2,
    title: 'Deliver the Lantern Oil',
    summary: 'Speak with Keeper Orin at Saltmere Lighthouse [E].',
  },
  {
    id: 3,
    title: 'Kindle the Three Beacons',
    summary: 'Light the 3 stone beacons across Embervale [E].',
  },
];
