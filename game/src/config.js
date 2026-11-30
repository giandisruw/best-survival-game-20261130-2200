// Embervale — Last Lantern: every tuning number and colour in one place.
// The world is 2048x1440; the camera follows the player and the renderer scales the
// 1280x720 view to the window, so no rule below depends on the screen size.

export const FIELD = { width: 2048, height: 1440 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 210,
  maxHp: 100,
  maxHunger: 100,
  swingRange: 78,
  swingArc: 1.9,
  swingTime: 0.32,
  swingCooldown: 0.45,
  invulnerable: 0.8,
  gatherRange: 84,
  gatherTime: 0.55,
  buildRange: 200,
};

export const DAY_LENGTH = 50;
export const NIGHT_LENGTH = 35;
/** Survive this many nights; dawn of the next day is the win. */
export const NIGHTS_TO_WIN = 3;

export const HUNGER_DRAIN = 100 / 240;
export const STARVE_DPS = 2.5;
export const FIRE_HEAL = 1.6;
export const SHELTER_HEAL = 3.2;
export const FIRE_LIGHT = 230;
export const TORCH_LIGHT = 150;
export const PLAYER_LIGHT = 90;

export const WOLF = {
  radius: 15,
  speed: 165,
  nightSpeed: 185,
  damage: 11,
  biteCooldown: 1.1,
  hp: 45,
  fireKeepAway: 240,
  torchKeepAway: 130,
};

export const NODE_YIELD = {
  tree: { wood: 2, hits: 3 },
  rock: { stone: 2, hits: 3 },
  bush: { berry: 3, hits: 2 },
  tuft: { fiber: 2, hits: 1 },
};

export const RECIPES = {
  fire: { wood: 4, stone: 2, label: 'Campfire', key: '1' },
  shelter: { wood: 6, fiber: 4, label: 'Shelter', key: '2' },
  fence: { wood: 3, label: 'Spike fence', key: '3' },
  torch: { wood: 2, fiber: 1, label: 'Torch', key: '4' },
};

export const BERRY_FOOD = 30;
export const SCORE = { gather: 10, build: 50, repel: 25, dawn: 1000, wolfScare: 15 };

export const PALETTE = {
  grass: '#5d8a4a',
  grassDark: '#4c7440',
  grassLight: '#6d9c58',
  dirt: '#8a6b48',
  pond: '#3f7fa8',
  pondDeep: '#2f6a92',
  tree: '#2e5d33',
  treeTrunk: '#6b4a2f',
  rock: '#8d9299',
  berry: '#c94f5e',
  fiber: '#b8c95a',
  player: '#e8b64c',
  cloak: '#3a5a8c',
  wolf: '#23202e',
  wolfEye: '#ff5a3c',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  panel: 'rgba(16, 20, 30, 0.82)',
  panelEdge: '#e8b64c',
  text: '#f4ead2',
  muted: '#b9ac8d',
  hp: '#e5534b',
  hunger: '#f2a541',
  night: '#0a1030',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'embervale.best';
