// Void Lantern drawing only: the world's state and the current screen in,
// pixels out. The HUD is drawn big and high-contrast so it reads at a glance
// when a screenshot is shrunk: SCORE across the top, LIVES in the top-left
// corner as ship icons, WAVE in the top-right, the ember multiplier under
// the score. Number labels are rebuilt only when the number changes.

import { CORE, FIELD, FONT, PALETTE, PLAYER } from './config.js';
import { KIND_BULWARK, KIND_DRIFTER, KIND_WEAVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PARTICLE_TONES = [PALETTE.drifter, PALETTE.weaver, PALETTE.bulwark, PALETTE.player, PALETTE.bullet, PALETTE.core];

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const multLabel = cachedLabel('EMBER x');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const waveReachedLabel = cachedLabel('WAVE REACHED ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Convert a window point to field coordinates (for the mouse aim). */
  function toField(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    return { x: (clientX * ratio - view.x) / view.scale, y: (clientY * ratio - view.y) / view.scale };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawShip(x, y, angle, scale, ghost) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale(scale, scale);
    context.globalAlpha = ghost ? 0.35 : 1;
    // Lantern hull: a bright arrowhead with a glowing core.
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-12, -11);
    context.lineTo(-6, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fillStyle = PALETTE.player;
    context.fill();
    context.beginPath();
    context.arc(2, 0, 5, 0, Math.PI * 2);
    context.fillStyle = PALETTE.playerCore;
    context.fill();
    context.restore();
    context.globalAlpha = 1;
  }

  function drawEnemy(enemy, time) {
    const flash = enemy.flash > 0.3;
    context.save();
    context.translate(enemy.x, enemy.y);
    if (enemy.kind === KIND_DRIFTER) {
      context.rotate(time * 1.4 + enemy.phase);
      context.beginPath();
      context.moveTo(enemy.radius, 0);
      context.lineTo(0, enemy.radius * 0.72);
      context.lineTo(-enemy.radius, 0);
      context.lineTo(0, -enemy.radius * 0.72);
      context.closePath();
      context.fillStyle = flash ? '#ffffff' : PALETTE.drifter;
      context.fill();
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fillStyle = '#2a0a24';
      context.fill();
    } else if (enemy.kind === KIND_WEAVER) {
      context.rotate(Math.atan2(enemy.vy, enemy.vx));
      context.beginPath();
      context.moveTo(enemy.radius + 4, 0);
      context.lineTo(-enemy.radius, -enemy.radius * 0.8);
      context.lineTo(-enemy.radius * 0.4, 0);
      context.lineTo(-enemy.radius, enemy.radius * 0.8);
      context.closePath();
      context.fillStyle = flash ? '#ffffff' : PALETTE.weaver;
      context.fill();
    } else {
      context.rotate(time * 0.5 + enemy.phase);
      context.beginPath();
      for (let side = 0; side < 6; side += 1) {
        const a = (side / 6) * Math.PI * 2;
        const px = Math.cos(a) * enemy.radius;
        const py = Math.sin(a) * enemy.radius;
        if (side === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fillStyle = flash ? '#ffffff' : PALETTE.bulwark;
      context.fill();
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.45, 0, Math.PI * 2);
      context.fillStyle = '#3d0d0d';
      context.fill();
    }
    context.restore();
    if (enemy.kind === KIND_BULWARK) {
      // Damage pips show the bulwark's remaining hull (drawn unrotated).
      context.fillStyle = '#ffd2d2';
      for (let pip = 0; pip < enemy.hp; pip += 1) {
        context.fillRect(enemy.x - enemy.radius + pip * 9, enemy.y + enemy.radius + 6, 6, 4);
      }
    }
  }

  function drawArena(state) {
    context.fillStyle = PALETTE.arena;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    for (let gx = 80; gx < FIELD.width; gx += 80) {
      context.moveTo(gx, 0);
      context.lineTo(gx, FIELD.height);
    }
    for (let gy = 80; gy < FIELD.height; gy += 80) {
      context.moveTo(0, gy);
      context.lineTo(FIELD.width, gy);
    }
    context.stroke();
    for (const star of state.stars) {
      const alpha = 0.35 + 0.3 * Math.sin(star.twinkle);
      context.globalAlpha = alpha;
      context.fillStyle = '#cdd8ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.arenaEdge;
    context.lineWidth = 3;
    context.strokeRect(FIELD.margin - 14, FIELD.margin - 14, FIELD.width - (FIELD.margin - 14) * 2, FIELD.height - (FIELD.margin - 14) * 2);
  }

  function drawEntities(state) {
    const time = state.elapsed;
    for (const core of state.cores) {
      if (!core.active) continue;
      const blink = core.life < 2 && Math.sin(time * 14) > 0;
      if (blink) continue;
      const r = 7 + Math.sin(core.pulse) * 2;
      context.beginPath();
      context.arc(core.x, core.y, r + 5, 0, Math.PI * 2);
      context.fillStyle = 'rgba(255,228,94,0.18)';
      context.fill();
      context.beginPath();
      context.arc(core.x, core.y, r, 0, Math.PI * 2);
      context.fillStyle = PALETTE.core;
      context.fill();
      context.beginPath();
      context.arc(core.x, core.y, 3, 0, Math.PI * 2);
      context.fillStyle = '#fff8d6';
      context.fill();
    }
    for (const enemy of state.enemies) {
      if (enemy.active) drawEnemy(enemy, time);
    }
    context.fillStyle = PALETTE.bullet;
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      context.beginPath();
      context.arc(bullet.x, bullet.y, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = PARTICLE_TONES[p.tone] || PALETTE.text;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    const player = state.player;
    const ghost = player.invulnerable > 0 && Math.sin(time * 18) > 0;
    // Lantern glow so the eye always finds the ship first.
    const glow = context.createRadialGradient(player.x, player.y, 4, player.x, player.y, 60);
    glow.addColorStop(0, 'rgba(255,217,77,0.30)');
    glow.addColorStop(1, 'rgba(255,217,77,0)');
    context.fillStyle = glow;
    context.fillRect(player.x - 60, player.y - 60, 120, 120);
    drawShip(player.x, player.y, player.angle, 1, ghost);
    if (player.dashTimer > 0) {
      context.strokeStyle = PALETTE.bullet;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(player.x, player.y, player.radius + 8, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state, best) {
    // Score across the top, big enough to read in a thumbnail.
    text(scoreLabel(state.score), FIELD.width / 2, 52, 40, PALETTE.text, 'center', 'bold');
    if (state.multiplier > 1) {
      text(multLabel(state.multiplier), FIELD.width / 2, 86, 24, PALETTE.core, 'center', 'bold');
      const frac = state.chainTimer / CORE.chainWindow;
      context.fillStyle = 'rgba(255,228,94,0.25)';
      context.fillRect(FIELD.width / 2 - 90, 94, 180, 7);
      context.fillStyle = PALETTE.core;
      context.fillRect(FIELD.width / 2 - 90, 94, 180 * frac, 7);
    }
    // Lives counted in the top-left corner.
    text('LIVES', 36, 40, 20, PALETTE.muted, 'left', 'bold');
    for (let life = 0; life < state.lives; life += 1) {
      drawShip(52 + life * 34, 66, -Math.PI / 2, 0.8, false);
    }
    // Wave number in the top-right corner.
    text(waveLabel(state.wave), FIELD.width - 36, 52, 36, PALETTE.text, 'right', 'bold');
    text(bestLabel(best), FIELD.width - 36, 82, 19, PALETTE.muted, 'right');
    // Dash readiness, bottom centre.
    const ready = state.player.dashCooldown === 0;
    text(ready ? 'DASH READY (SHIFT)' : 'DASH CHARGING', FIELD.width / 2, FIELD.height - 18, 17, ready ? PALETTE.bullet : PALETTE.muted, 'center', 'bold');
    if (state.banner > 0) {
      const alpha = Math.min(1, state.banner);
      context.globalAlpha = alpha;
      text(waveLabel(state.bannerWave), FIELD.width / 2, FIELD.height / 2 - 40, 64, PALETTE.text, 'center', 'bold');
      context.globalAlpha = 1;
    }
  }

  function drawPanel(lines) {
    const width = 640;
    const height = 120 + lines.length * 42;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(5,7,15,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.arenaEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    lines.forEach((line, index) => {
      text(line.value, FIELD.width / 2, y + 78 + index * 42, line.size || 24, line.color || PALETTE.text, 'center', line.bold ? 'bold' : '');
    });
  }

  function drawTitle(state, best) {
    drawPanel([
      { value: 'VOID LANTERN', size: 58, bold: true, color: PALETTE.player },
      { value: 'Blast the drifters. Chase the ember cores.', size: 23 },
      { value: 'Every core raises your multiplier — greed pays,', size: 23 },
      { value: 'but the chain dies if you play safe.', size: 23 },
      { value: 'WASD / ARROWS move · MOUSE aim · HOLD to fire', size: 21, color: PALETTE.muted },
      { value: 'SHIFT dash through danger · P pause', size: 21, color: PALETTE.muted },
      { value: bestLabel(best), size: 21, color: PALETTE.muted },
      { value: 'PRESS ENTER OR CLICK TO START', size: 26, bold: true, color: PALETTE.bullet },
    ]);
  }

  function drawOver(state, best) {
    drawPanel([
      { value: 'GAME OVER', size: 58, bold: true, color: PALETTE.danger },
      { value: finalLabel(state.score), size: 36, bold: true },
      { value: waveReachedLabel(state.wave), size: 26 },
      { value: bestLabel(best), size: 24, color: PALETTE.muted },
      { value: 'PRESS ENTER OR CLICK TO RETRY', size: 25, bold: true, color: PALETTE.bullet },
    ]);
  }

  function drawPaused() {
    drawPanel([
      { value: 'PAUSED', size: 52, bold: true },
      { value: 'Press P or Esc to resume', size: 24, color: PALETTE.muted },
    ]);
  }

  /** Draw one frame: the arena, the entities, the HUD and the screen panel. */
  function draw(state, screen, best) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.translate(view.x, view.y);
    context.scale(view.scale, view.scale);
    if (state.shake > 0) {
      context.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawArena(state);
    drawEntities(state);
    drawHud(state, best);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    context.restore();
  }

  return { resize, toField, draw };
}
