// Void Lantern tuning: every number and colour the game uses, in one place.
// The arena is a fixed 1280x720 logical field; the renderer scales it to the
// window, so no rule in the world depends on the screen size.

export const FIELD = { width: 1280, height: 720, margin: 28 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  speed: 330,
  dashSpeed: 880,
  dashTime: 0.16,
  dashCooldown: 1.1,
  fireInterval: 0.13,
  bulletSpeed: 760,
  bulletLife: 0.9,
  invulnerable: 2.0,
  startLives: 3,
  maxLives: 5,
  extraLifeEvery: 25000,
};

export const ENEMY = {
  drifter: { radius: 17, speed: 96, hp: 1, score: 50, cores: 1 },
  weaver: { radius: 14, speed: 168, hp: 1, score: 90, cores: 1 },
  bulwark: { radius: 30, speed: 52, hp: 5, score: 300, cores: 3 },
  speedPerWave: 0.055,
  spawnInterval: 0.9,
  spawnIntervalScale: 0.9,
  minSpawnInterval: 0.3,
};

export const WAVE = {
  baseBudget: 6,
  budgetPerWave: 4,
  clearBonus: 250,
  bannerTime: 2.2,
};

/** Ember cores: collecting them raises the multiplier, which decays fast. */
export const CORE = {
  radius: 9,
  magnetRadius: 120,
  magnetSpeed: 420,
  life: 7,
  chainWindow: 4,
  maxMultiplier: 8,
  points: 10,
};

export const POOL = { enemies: 90, bullets: 160, cores: 90, particles: 320, stars: 110 };

export const PALETTE = {
  backdrop: '#05070f',
  arena: '#0a0e22',
  arenaEdge: '#2b3a7a',
  grid: '#141c42',
  player: '#ffd94d',
  playerCore: '#fff3b0',
  bullet: '#9be7ff',
  drifter: '#ff4fd8',
  weaver: '#ff9a3d',
  bulwark: '#ff4b4b',
  core: '#ffe45e',
  text: '#f4f6ff',
  muted: '#93a0c9',
  danger: '#ff5d5d',
  panel: '#0d1230',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'void-lantern.best';
