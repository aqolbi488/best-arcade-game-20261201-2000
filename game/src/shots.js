// The staged screenshot scenes behind ?shot=title|cover|action|over. Each
// one plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a simple autopilot (flee the nearest threat, aim at the
// nearest enemy, dive for ember cores when safe, dash when cornered), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame. The cover scene runs long enough to reach wave 3
// with a healthy score; the over scene's pilot stops dodging, as a tired
// player does, so the run ends on the real game-over screen.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 6;
const COVER_LIMIT_SECONDS = 120;
const ACTION_LIMIT_SECONDS = 180;
const OVER_LIMIT_SECONDS = 420;

/** How many enemies are alive right now (for staging a busy frame). */
function aliveCount(state) {
  let count = 0;
  for (const enemy of state.enemies) if (enemy.active) count += 1;
  return count;
}

/** How many bullets are in flight (so the frame shows the ship firing). */
function bulletCount(state) {
  let count = 0;
  for (const bullet of state.bullets) if (bullet.active) count += 1;
  return count;
}

function nearest(state, pool, skip) {
  const player = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const item of pool) {
    if (!item.active || item === skip) continue;
    const dx = item.x - player.x;
    const dy = item.y - player.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best === null ? null : { item: best, dist: Math.sqrt(bestDist) };
}

/** One autopilot input snapshot for the world's current state. The brave
 * pilot flees, dashes and dives for cores; the reckless one (game-over
 * scene) charges the nearest threat and never dashes, so its run ends. */
function autopilot(state, brave) {
  const player = state.player;
  const threat = nearest(state, state.enemies, null);
  const core = nearest(state, state.cores, null);
  let moveX = 0;
  let moveY = 0;
  let dash = false;
  if (!brave && threat !== null) {
    moveX = threat.item.x - player.x;
    moveY = threat.item.y - player.y;
  } else if (brave && threat !== null && threat.dist < 150) {
    // Cornered: dash away from the nearest threat.
    moveX = player.x - threat.item.x;
    moveY = player.y - threat.item.y;
    dash = threat.dist < 90;
  } else if (brave && core !== null && (threat === null || threat.dist > 170)) {
    moveX = core.item.x - player.x;
    moveY = core.item.y - player.y;
  } else if (threat !== null && threat.dist < 260) {
    moveX = player.x - threat.item.x;
    moveY = player.y - threat.item.y;
  } else {
    // Drift toward the middle so the frame stays composed.
    moveX = FIELD.width / 2 - player.x;
    moveY = FIELD.height / 2 - player.y;
  }
  const len = Math.hypot(moveX, moveY);
  if (len > 1) {
    moveX /= len;
    moveY /= len;
  }
  const target = threat === null ? { x: player.x, y: player.y - 100 } : threat.item;
  return {
    moveX, moveY,
    aimX: target.x, aimY: target.y,
    firing: threat !== null,
    dash,
  };
}

/**
 * Set `world` to the named scene (title, cover, action or over; any other
 * name is title) and return the screen to draw over it and the best score
 * to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'cover' && name !== 'action' && name !== 'over') {
    const idle = { moveX: 0, moveY: 0, aimX: FIELD.width / 2, aimY: 0, firing: false, dash: false };
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) world.step(STEP, idle, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const brave = name !== 'over';
  const limit = name === 'over' ? OVER_LIMIT_SECONDS : name === 'action' ? ACTION_LIMIT_SECONDS : COVER_LIMIT_SECONDS;
  // Play scenes stop on a busy, representative frame (enough enemies on
  // screen at a mid wave), not on a fixed clock tick that might be sparse.
  const busyWave = name === 'action' ? 5 : 3;
  const busyAlive = name === 'action' ? 9 : 6;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, brave), false) & EVENT_OVER) break;
    if (brave && world.state.wave >= busyWave && aliveCount(world.state) >= busyAlive && bulletCount(world.state) >= 3 && world.state.score > 0) break;
  }
  const over = world.state.lives <= 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
