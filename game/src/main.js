// Void Lantern entry point: wires input, world, renderer and sound into a
// fixed-step loop. Screens: title (attract backdrop) -> play -> paused ->
// game over -> instant restart. The best score is kept in this browser
// only. A ?shot= query stages a deterministic scene for screenshots and
// ?seed= fixes the random generator; neither changes normal play.

import { BEST_KEY, STEP } from './config.js';
import { createInput, ACTION_CONFIRM, ACTION_DASH, ACTION_PAUSE } from './input.js';
import { createRandom } from './random.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';
import { createWorld, EVENT_CORE, EVENT_DASH, EVENT_EXTRA_LIFE, EVENT_HURT, EVENT_KILL, EVENT_OVER, EVENT_SHOOT, EVENT_WAVE_CLEAR } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas, renderer.toField);
const sound = createSound();

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam !== 0 ? seedParam : (Math.random() * 0xffffffff) | 0;
const world = createWorld(createRandom(seed));

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be unavailable (private mode); the game plays on.
  }
}

let best = loadBest();
let screen = SCREEN_TITLE;

const shotName = params.get('shot');
if (shotName !== null) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  best = Math.max(best, staged.best);
}

function announce(message) {
  if (status !== null) status.textContent = message;
}

function startRun() {
  world.reset();
  screen = SCREEN_PLAY;
  sound.unlock();
  announce('Void Lantern started. Wave 1.');
}

function playEvents(events) {
  if (events & EVENT_SHOOT) sound.shoot();
  if (events & EVENT_KILL) sound.kill();
  if (events & EVENT_CORE) sound.core();
  if (events & EVENT_DASH) sound.dash();
  if (events & EVENT_WAVE_CLEAR) {
    sound.waveClear();
    announce(`Wave ${world.state.wave} incoming. Score ${world.state.score}.`);
  }
  if (events & EVENT_EXTRA_LIFE) sound.extraLife();
  if (events & EVENT_HURT) {
    sound.hurt();
    announce(`Hit. ${world.state.lives} lives left.`);
  }
  if (events & EVENT_OVER) {
    sound.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    screen = SCREEN_OVER;
    announce(`Game over. Final score ${world.state.score}.`);
  }
}

function frameInput() {
  const move = input.moveVector();
  const aim = input.aimPoint();
  return { moveX: move.x, moveY: move.y, aimX: aim.x, aimY: aim.y, firing: input.firing(), dash: false };
}

renderer.resize();
window.addEventListener('resize', renderer.resize);

let last = performance.now();
let accumulator = 0;
let dashQueued = false;

function loop(now) {
  requestAnimationFrame(loop);
  const frameSeconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  const actions = input.takeActions();
  if (actions & ACTION_DASH) dashQueued = true;

  if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
    if (actions & ACTION_CONFIRM) startRun();
    else {
      // Attract backdrop: enemies drift, nothing can hurt or score.
      const idle = frameInput();
      idle.firing = false;
      idle.dash = false;
      world.step(Math.min(frameSeconds, STEP * 2), idle, true);
    }
  } else if (screen === SCREEN_PAUSED) {
    if (actions & ACTION_PAUSE) screen = SCREEN_PLAY;
  } else {
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
    } else {
      accumulator += frameSeconds;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const snapshot = frameInput();
        snapshot.dash = dashQueued;
        dashQueued = false;
        playEvents(world.step(STEP, snapshot, false));
        if (screen !== SCREEN_PLAY) break;
      }
    }
  }
  renderer.draw(world.state, screen, best);
}

requestAnimationFrame(loop);
