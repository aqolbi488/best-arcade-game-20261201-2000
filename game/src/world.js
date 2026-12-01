// Void Lantern's rules and state, with no drawing and no browser in it:
// the lantern ship, waves of drifters, weavers and bulwarks, bullets, ember
// cores, the score multiplier, lives and particles. step() advances one
// fixed step from a plain input snapshot and returns what happened as bit
// flags, so the caller can react (sound, screens) without the world knowing
// about either. Pools are allocated once; nothing here allocates per step.

import { CORE, ENEMY, FIELD, PLAYER, POOL, WAVE } from './config.js';
import { range } from './random.js';

export const KIND_DRIFTER = 0;
export const KIND_WEAVER = 1;
export const KIND_BULWARK = 2;

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_CORE = 4;
export const EVENT_HURT = 8;
export const EVENT_OVER = 16;
export const EVENT_WAVE_CLEAR = 32;
export const EVENT_DASH = 64;
export const EVENT_EXTRA_LIFE = 128;

const KIND_TABLE = [ENEMY.drifter, ENEMY.weaver, ENEMY.bulwark];

function makePool(size, make) {
  const pool = [];
  for (let index = 0; index < size; index += 1) pool.push(make());
  return pool;
}

function freeSlot(pool) {
  for (let index = 0; index < pool.length; index += 1) if (!pool[index].active) return pool[index];
  return null;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
    radius: PLAYER.radius, invulnerable: 0, fireTimer: 0, dashTimer: 0, dashCooldown: 0,
  };
  const enemies = makePool(POOL.enemies, () => ({ active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, radius: 0, hp: 1, phase: 0, flash: 0 }));
  const bullets = makePool(POOL.bullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
  const cores = makePool(POOL.cores, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, pulse: 0 }));
  const particles = makePool(POOL.particles, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, tone: 0 }));
  const stars = makePool(POOL.stars, () => ({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.6 + random() * 1.8, twinkle: random() * Math.PI * 2 }));

  const state = {
    player, enemies, bullets, cores, particles, stars,
    score: 0, lives: PLAYER.startLives, wave: 1, multiplier: 1, chainTimer: 0,
    elapsed: 0, spawnTimer: 0, toSpawn: 0, banner: 0, bannerWave: 1,
    kills: 0, coresTaken: 0, nextExtraLife: PLAYER.extraLifeEvery, shake: 0,
  };

  function burst(x, y, count, tone, speed) {
    for (let n = 0; n < count; n += 1) {
      const p = freeSlot(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const v = range(random, speed * 0.25, speed);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = range(random, 0.25, 0.7);
      p.life = p.maxLife;
      p.size = range(random, 1.5, 3.5);
      p.tone = tone;
    }
  }

  function spawnCore(x, y) {
    const core = freeSlot(cores);
    if (core === null) return;
    core.active = true;
    core.x = x; core.y = y;
    const angle = random() * Math.PI * 2;
    core.vx = Math.cos(angle) * 60;
    core.vy = Math.sin(angle) * 60;
    core.life = CORE.life;
    core.pulse = random() * Math.PI * 2;
  }

  function pickKind() {
    const roll = random();
    const bulwarkShare = Math.min(0.16, 0.02 * (state.wave - 1));
    const weaverShare = Math.min(0.4, 0.08 + 0.05 * (state.wave - 1));
    if (roll < bulwarkShare) return KIND_BULWARK;
    if (roll < bulwarkShare + weaverShare) return KIND_WEAVER;
    return KIND_DRIFTER;
  }

  function spawnEnemy() {
    const enemy = freeSlot(enemies);
    if (enemy === null) return;
    const kind = pickKind();
    const spec = KIND_TABLE[kind];
    // Spawn on a random edge, away from the player so every death is fair.
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 8; tries += 1) {
      const edge = Math.floor(random() * 4);
      x = edge === 0 ? FIELD.margin : edge === 1 ? FIELD.width - FIELD.margin : range(random, FIELD.margin, FIELD.width - FIELD.margin);
      y = edge === 2 ? FIELD.margin : edge === 3 ? FIELD.height - FIELD.margin : range(random, FIELD.margin, FIELD.height - FIELD.margin);
      if (Math.hypot(x - player.x, y - player.y) > 260) break;
    }
    enemy.active = true;
    enemy.kind = kind;
    enemy.x = x; enemy.y = y;
    enemy.vx = 0; enemy.vy = 0;
    enemy.radius = spec.radius;
    enemy.hp = spec.hp;
    enemy.phase = random() * Math.PI * 2;
    enemy.flash = 0;
    burst(x, y, 6, kind, 120);
  }

  function startWave(wave) {
    state.wave = wave;
    state.toSpawn = WAVE.baseBudget + WAVE.budgetPerWave * (wave - 1);
    state.spawnTimer = 0.4;
    state.banner = WAVE.bannerTime;
    state.bannerWave = wave;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0;
    player.angle = -Math.PI / 2;
    player.invulnerable = 0;
    player.fireTimer = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    for (const e of enemies) e.active = false;
    for (const b of bullets) b.active = false;
    for (const c of cores) c.active = false;
    for (const p of particles) p.active = false;
    state.score = 0;
    state.lives = PLAYER.startLives;
    state.multiplier = 1;
    state.chainTimer = 0;
    state.elapsed = 0;
    state.kills = 0;
    state.coresTaken = 0;
    state.nextExtraLife = PLAYER.extraLifeEvery;
    state.shake = 0;
    startWave(1);
  }

  function addScore(points) {
    state.score += points;
    if (state.score >= state.nextExtraLife) {
      state.nextExtraLife += PLAYER.extraLifeEvery;
      if (state.lives < PLAYER.maxLives) {
        state.lives += 1;
        return true;
      }
    }
    return false;
  }

  function killEnemy(enemy) {
    const spec = KIND_TABLE[enemy.kind];
    enemy.active = false;
    state.kills += 1;
    addScore(spec.score * state.multiplier);
    for (let n = 0; n < spec.cores; n += 1) spawnCore(enemy.x, enemy.y);
    burst(enemy.x, enemy.y, enemy.kind === KIND_BULWARK ? 26 : 12, enemy.kind, 240);
    state.shake = Math.min(7, state.shake + (enemy.kind === KIND_BULWARK ? 5 : 2));
    // A bulwark breaks into two drifters: the risk the player chose to take.
    if (enemy.kind === KIND_BULWARK) {
      for (let n = 0; n < 2; n += 1) {
        const child = freeSlot(enemies);
        if (child === null) break;
        child.active = true;
        child.kind = KIND_DRIFTER;
        child.x = enemy.x + range(random, -24, 24);
        child.y = enemy.y + range(random, -24, 24);
        child.vx = 0; child.vy = 0;
        child.radius = ENEMY.drifter.radius;
        child.hp = 1;
        child.phase = random() * Math.PI * 2;
        child.flash = 0;
      }
    }
  }

  function hurtPlayer() {
    state.lives -= 1;
    state.multiplier = 1;
    state.chainTimer = 0;
    burst(player.x, player.y, 30, 3, 300);
    state.shake = 10;
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0;
    player.invulnerable = PLAYER.invulnerable;
    player.dashTimer = 0;
  }

  /**
   * One fixed step. `input` is { moveX, moveY, aimX, aimY, firing, dash }.
   * With `harmless` set (the title screen's backdrop) enemies drift but
   * nothing shoots, scores or hurts.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.banner > 0) state.banner = Math.max(0, state.banner - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);

    // --- player movement, dash and aim ---
    const moveLen = Math.hypot(input.moveX, input.moveY) || 1;
    const mx = input.moveX / moveLen;
    const my = input.moveY / moveLen;
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (input.dash && player.dashCooldown === 0 && (input.moveX !== 0 || input.moveY !== 0) && !harmless) {
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.vx = mx * PLAYER.dashSpeed;
      player.vy = my * PLAYER.dashSpeed;
      events |= EVENT_DASH;
      burst(player.x, player.y, 8, 4, 140);
    }
    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
    } else {
      player.vx = mx * PLAYER.speed * (input.moveX === 0 && input.moveY === 0 ? 0 : 1);
      player.vy = my * PLAYER.speed * (input.moveX === 0 && input.moveY === 0 ? 0 : 1);
    }
    player.x = Math.min(FIELD.width - FIELD.margin, Math.max(FIELD.margin, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - FIELD.margin, Math.max(FIELD.margin, player.y + player.vy * dt));
    player.angle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // --- firing ---
    if (player.fireTimer > 0) player.fireTimer = Math.max(0, player.fireTimer - dt);
    if (input.firing && player.fireTimer === 0 && !harmless) {
      const bullet = freeSlot(bullets);
      if (bullet !== null) {
        bullet.active = true;
        bullet.x = player.x + Math.cos(player.angle) * (player.radius + 4);
        bullet.y = player.y + Math.sin(player.angle) * (player.radius + 4);
        bullet.vx = Math.cos(player.angle) * PLAYER.bulletSpeed;
        bullet.vy = Math.sin(player.angle) * PLAYER.bulletSpeed;
        bullet.life = PLAYER.bulletLife;
        player.fireTimer = PLAYER.fireInterval;
        events |= EVENT_SHOOT;
      }
    }

    // --- multiplier chain decay ---
    if (state.chainTimer > 0) {
      state.chainTimer = Math.max(0, state.chainTimer - dt);
      if (state.chainTimer === 0) state.multiplier = 1;
    }

    // --- spawning ---
    if (state.toSpawn > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy();
        state.toSpawn -= 1;
        const interval = Math.max(ENEMY.minSpawnInterval, ENEMY.spawnInterval * ENEMY.spawnIntervalScale ** (state.wave - 1));
        state.spawnTimer += interval * range(random, 0.7, 1.3);
      }
    }

    // --- enemies chase the lantern ---
    const speedScale = 1 + ENEMY.speedPerWave * (state.wave - 1);
    let alive = 0;
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      alive += 1;
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt * 6);
      const spec = KIND_TABLE[enemy.kind];
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;
      let vx = (dx / dist) * spec.speed * speedScale;
      let vy = (dy / dist) * spec.speed * speedScale;
      if (enemy.kind === KIND_WEAVER) {
        enemy.phase += dt * 5;
        const sway = Math.sin(enemy.phase) * 130;
        vx += (-dy / dist) * sway;
        vy += (dx / dist) * sway;
      }
      enemy.vx = vx;
      enemy.vy = vy;
      enemy.x += vx * dt;
      enemy.y += vy * dt;
    }

    // --- wave clear ---
    if (!harmless && state.toSpawn === 0 && alive === 0 && state.lives > 0) {
      if (addScore(WAVE.clearBonus * state.wave)) events |= EVENT_EXTRA_LIFE;
      events |= EVENT_WAVE_CLEAR;
      startWave(state.wave + 1);
    }

    // --- bullets ---
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.life -= dt;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.life <= 0 || bullet.x < 0 || bullet.x > FIELD.width || bullet.y < 0 || bullet.y > FIELD.height) {
        bullet.active = false;
        continue;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const dx = enemy.x - bullet.x;
        const dy = enemy.y - bullet.y;
        if (dx * dx + dy * dy < (enemy.radius + 4) * (enemy.radius + 4)) {
          bullet.active = false;
          enemy.hp -= 1;
          enemy.flash = 1;
          burst(bullet.x, bullet.y, 3, enemy.kind, 150);
          if (enemy.hp <= 0) {
            killEnemy(enemy);
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }

    // --- cores drift, magnetise, collect ---
    for (const core of cores) {
      if (!core.active) continue;
      core.life -= dt;
      core.pulse += dt * 6;
      if (core.life <= 0) {
        core.active = false;
        continue;
      }
      const dx = player.x - core.x;
      const dy = player.y - core.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (!harmless && dist < CORE.magnetRadius) {
        core.vx = (dx / dist) * CORE.magnetSpeed;
        core.vy = (dy / dist) * CORE.magnetSpeed;
      } else {
        core.vx *= 0.98;
        core.vy *= 0.98;
      }
      core.x += core.vx * dt;
      core.y += core.vy * dt;
      if (!harmless && dist < player.radius + CORE.radius + 4) {
        core.active = false;
        state.coresTaken += 1;
        state.multiplier = Math.min(CORE.maxMultiplier, state.multiplier + 1);
        state.chainTimer = CORE.chainWindow;
        if (addScore(CORE.points * state.multiplier)) events |= EVENT_EXTRA_LIFE;
        burst(core.x, core.y, 5, 5, 130);
        events |= EVENT_CORE;
      }
    }

    // --- enemy contact hurts (a dash slips through) ---
    if (!harmless && player.invulnerable === 0 && player.dashTimer === 0) {
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const dx = enemy.x - player.x;
        const dy = enemy.y - player.y;
        const reach = enemy.radius + player.radius - 4;
        if (dx * dx + dy * dy < reach * reach) {
          enemy.active = false;
          hurtPlayer();
          events |= EVENT_HURT;
          if (state.lives <= 0) events |= EVENT_OVER;
          break;
        }
      }
    }

    // --- particles and stars ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }
    for (const star of stars) star.twinkle += dt * 1.5;

    return events;
  }

  reset();
  return { state, reset, step };
}
