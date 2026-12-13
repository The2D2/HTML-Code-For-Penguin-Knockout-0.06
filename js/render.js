// All canvas painting for Penguin Knockout. Everything is drawn in the fixed
// 900x675 world and scaled to the canvas box by the Renderer.

import { HOLE_RX, HOLE_RY, WORLD } from './config.js';

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInCubic(t) {
  return t * t * t;
}

function riseFraction(penguin) {
  if (penguin.phase === 'rising') return easeOutBack(clamp(penguin.t / penguin.riseFor, 0, 1));
  if (penguin.phase === 'up' || penguin.phase === 'knocked') return 1;
  if (penguin.phase === 'leaving') return 1 - easeInCubic(clamp(penguin.t / penguin.leaveFor, 0, 1));
  return 0;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.stars = Array.from({ length: 80 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.34,
      r: 0.6 + Math.random() * 1.6,
      phase: Math.random() * TAU,
      speed: 0.6 + Math.random() * 1.6,
    }));
    this.snow = Array.from({ length: 46 }, () => ({
      x: Math.random() * WORLD.w,
      y: Math.random() * WORLD.h,
      r: 1 + Math.random() * 2.6,
      vy: 14 + Math.random() * 34,
      drift: Math.random() * TAU,
      speed: 0.4 + Math.random() * 1.1,
    }));
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.scale = Math.min(width / WORLD.w, height / WORLD.h);
    this.offsetX = (width - WORLD.w * this.scale) / 2;
    this.offsetY = (height - WORLD.h * this.scale) / 2;
  }

  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.offsetX) / this.scale,
      y: (clientY - rect.top - this.offsetY) / this.scale,
    };
  }

  draw(state, dt) {
    const ctx = this.ctx;
    const { width: W, height: H } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    this.paintSky(ctx, W, H, state.clock);
    this.paintStars(ctx, W, H, state.clock);

    ctx.save();
    ctx.translate(this.offsetX + state.shake.x, this.offsetY + state.shake.y);
    ctx.scale(this.scale, this.scale);

    this.paintArena(ctx);
    const holes = state.holes.slice().sort((a, b) => a.y - b.y);
    for (const hole of holes) this.paintHoleBack(ctx, hole, state.clock);
    for (const hole of holes) this.paintActor(ctx, hole, state.clock);
    for (const hole of holes) this.paintHoleLip(ctx, hole);
    this.paintSnow(ctx, dt);
    this.paintEffects(ctx, state);
    this.paintCursor(ctx, state);
    ctx.restore();

    if (state.flash > 0.001) {
      ctx.fillStyle = `rgba(255, 66, 66, ${state.flash * 0.32})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  paintSky(ctx, W, H, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#061629');
    sky.addColorStop(0.42, '#123a5f');
    sky.addColorStop(0.72, '#4f93bd');
    sky.addColorStop(1, '#d6effc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const auroraA = ctx.createRadialGradient(W * 0.3, H * 0.08, 0, W * 0.3, H * 0.08, W * 0.55);
    auroraA.addColorStop(0, `rgba(90, 226, 190, ${0.16 + Math.sin(time * 0.6) * 0.05})`);
    auroraA.addColorStop(1, 'rgba(90, 226, 190, 0)');
    ctx.fillStyle = auroraA;
    ctx.fillRect(0, 0, W, H);

    const auroraB = ctx.createRadialGradient(W * 0.78, H * 0.02, 0, W * 0.78, H * 0.02, W * 0.5);
    auroraB.addColorStop(0, `rgba(150, 130, 255, ${0.12 + Math.cos(time * 0.45) * 0.04})`);
    auroraB.addColorStop(1, 'rgba(150, 130, 255, 0)');
    ctx.fillStyle = auroraB;
    ctx.fillRect(0, 0, W, H);
  }

  paintStars(ctx, W, H, time) {
    ctx.fillStyle = '#eaf6ff';
    for (const star of this.stars) {
      ctx.globalAlpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase));
      ctx.beginPath();
      ctx.arc(star.x * W, star.y * H, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  paintArena(ctx) {
    const { w, h } = WORLD;

    const field = ctx.createLinearGradient(0, h * 0.16, 0, h);
    field.addColorStop(0, 'rgba(236, 249, 255, 0)');
    field.addColorStop(0.14, 'rgba(228, 246, 255, 0.85)');
    field.addColorStop(0.5, '#d3ecfb');
    field.addColorStop(1, '#a8d3ee');
    ctx.fillStyle = field;
    ctx.beginPath();
    ctx.moveTo(-30, h * 0.34);
    ctx.quadraticCurveTo(w * 0.22, h * 0.16, w * 0.52, h * 0.27);
    ctx.quadraticCurveTo(w * 0.8, h * 0.37, w + 30, h * 0.22);
    ctx.lineTo(w + 30, h + 30);
    ctx.lineTo(-30, h + 30);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(180, 219, 240, 0.55)';
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.34);
    ctx.lineTo(w * 0.13, h * 0.2);
    ctx.lineTo(w * 0.2, h * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.78, h * 0.3);
    ctx.lineTo(w * 0.86, h * 0.14);
    ctx.lineTo(w * 0.94, h * 0.3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(w * 0.28, h * 0.62, 190, 40, -0.06, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.74, h * 0.82, 220, 46, 0.05, 0, TAU);
    ctx.fill();
  }

  paintHoleBack(ctx, hole, time) {
    const { x, y } = hole;
    ctx.save();

    ctx.fillStyle = 'rgba(9, 40, 68, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y + 8, HOLE_RX + 14, HOLE_RY + 10, 0, 0, TAU);
    ctx.fill();

    const water = ctx.createRadialGradient(x, y - 8, 8, x, y, HOLE_RX);
    water.addColorStop(0, '#05121f');
    water.addColorStop(0.7, '#0d2d4b');
    water.addColorStop(1, '#1b5079');
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.ellipse(x, y, HOLE_RX, HOLE_RY, 0, 0, TAU);
    ctx.fill();

    const penguin = hole.penguin;
    if (penguin && penguin.kind === 'walrus' && (penguin.phase === 'rising' || penguin.phase === 'up')) {
      ctx.strokeStyle = `rgba(255, 92, 92, ${0.35 + 0.3 * Math.sin(time * 9)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x, y, HOLE_RX + 6, HOLE_RY + 6, 0, 0, TAU);
      ctx.stroke();
    }

    ctx.restore();
  }

  paintActor(ctx, hole, time) {
    const penguin = hole.penguin;
    if (!penguin) return;

    const rise = riseFraction(penguin);
    if (rise <= 0.001 && penguin.phase !== 'knocked') return;
    const feetY = hole.y + 126 - 122 * rise;

    ctx.save();
    ctx.beginPath();
    ctx.rect(hole.x - 160, hole.y - 460, 320, 462);
    ctx.clip();

    if (penguin.phase === 'knocked') {
      const k = clamp(penguin.t / 0.6, 0, 1);
      const cx = hole.x;
      const cy = feetY - 62;
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.translate(cx, cy - 220 * k);
      ctx.rotate(k * 3.4 * (penguin.variant.dir || 1));
      ctx.translate(-cx, -cy);
    }

    if (penguin.kind === 'walrus') {
      this.paintWalrus(ctx, hole.x, feetY, penguin, time);
    } else {
      this.paintPenguin(ctx, hole.x, feetY, penguin, time);
    }
    ctx.restore();
  }

  paintPenguin(ctx, x, feetY, penguin, time) {
    const gold = penguin.kind === 'golden';
    const variant = penguin.variant;
    const bob = penguin.phase === 'up' ? Math.sin(time * 5 + variant.seed) * 1.5 : 0;
    const bodyColor = gold ? '#f2b31c' : '#22313f';
    const bodyShade = gold ? '#c98d06' : '#16232f';
    const bellyColor = gold ? '#fff3c9' : '#f7fbff';

    ctx.save();
    ctx.translate(x, feetY + bob);
    ctx.rotate(variant.tilt);

    if (gold) {
      const glow = ctx.createRadialGradient(0, -62, 10, 0, -62, 120);
      glow.addColorStop(0, 'rgba(255, 219, 92, 0.5)');
      glow.addColorStop(1, 'rgba(255, 219, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -62, 120, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.ellipse(-15, -5, 16, 8, 0.18, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(15, -5, 16, 8, -0.18, 0, TAU);
    ctx.fill();

    const flap = penguin.phase === 'rising' ? Math.sin(penguin.t * 40) * 0.35 : Math.sin(time * 3 + variant.seed) * 0.08;
    ctx.fillStyle = bodyShade;
    ctx.save();
    ctx.translate(-35, -66);
    ctx.rotate(0.32 + flap);
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 35, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(35, -66);
    ctx.rotate(-0.32 - flap);
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 35, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, -63, 41, 63, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = bellyColor;
    ctx.beginPath();
    ctx.ellipse(0, -52, 27, 47, 0, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(0, -98, 26, 21, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-11, -100, 8.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(11, -100, 8.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0b1524';
    ctx.beginPath();
    ctx.arc(-11 + variant.lookX, -100 + variant.lookY, 4.4, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(11 + variant.lookX, -100 + variant.lookY, 4.4, 0, TAU);
    ctx.fill();

    ctx.fillStyle = gold ? '#d96a0b' : '#ffa41b';
    ctx.beginPath();
    ctx.moveTo(-7.5, -89);
    ctx.lineTo(7.5, -89);
    ctx.lineTo(0, -76);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  paintWalrus(ctx, x, feetY, penguin, time) {
    const bob = penguin.phase === 'up' ? Math.sin(time * 4 + 2) * 1.5 : 0;

    ctx.save();
    ctx.translate(x, feetY + bob);
    ctx.scale(1.08, 1.08);

    ctx.fillStyle = 'rgba(10, 40, 70, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, -2, 46, 12, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#6f4c36';
    ctx.save();
    ctx.translate(-46, -52);
    ctx.rotate(0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 30, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(46, -52);
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 30, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#8a6248';
    ctx.beginPath();
    ctx.ellipse(0, -58, 47, 58, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#c39a76';
    ctx.beginPath();
    ctx.ellipse(0, -46, 32, 42, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#96704f';
    ctx.beginPath();
    ctx.ellipse(0, -100, 35, 27, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#d9b08c';
    ctx.beginPath();
    ctx.ellipse(0, -90, 18, 13, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#6b4a33';
    ctx.beginPath();
    ctx.arc(-6, -92, 2.2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6, -92, 2.2, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-14, -108, 6.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14, -108, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1a1006';
    ctx.beginPath();
    ctx.arc(-14, -107, 3.2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14, -107, 3.2, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#4a2f1d';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -118);
    ctx.lineTo(-7, -112);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22, -118);
    ctx.lineTo(7, -112);
    ctx.stroke();

    ctx.fillStyle = '#f9f4e6';
    ctx.beginPath();
    ctx.moveTo(-12, -80);
    ctx.quadraticCurveTo(-17, -52, -9, -34);
    ctx.quadraticCurveTo(-7, -58, -6, -80);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, -80);
    ctx.quadraticCurveTo(17, -52, 9, -34);
    ctx.quadraticCurveTo(7, -58, 6, -80);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  paintHoleLip(ctx, hole) {
    const { x, y } = hole;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, HOLE_RX, HOLE_RY, 0, 0, Math.PI);
    ctx.closePath();
    const lip = ctx.createLinearGradient(0, y, 0, y + HOLE_RY);
    lip.addColorStop(0, '#eaf7ff');
    lip.addColorStop(1, '#bcdcf2');
    ctx.fillStyle = lip;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  paintSnow(ctx, dt) {
    const { w, h } = WORLD;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    for (const flake of this.snow) {
      flake.y += flake.vy * dt;
      flake.drift += dt * flake.speed;
      if (flake.y > h + 6) {
        flake.y = -6;
        flake.x = Math.random() * w;
      }
      ctx.beginPath();
      ctx.arc(flake.x + Math.sin(flake.drift) * 18, flake.y, flake.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  paintEffects(ctx, state) {
    for (const effect of state.effects) {
      const life = clamp(effect.life / effect.maxLife, 0, 1);
      if (effect.type === 'star') {
        ctx.save();
        ctx.globalAlpha = life;
        ctx.translate(effect.x, effect.y);
        ctx.rotate(effect.rot);
        ctx.fillStyle = effect.color;
        this.starPath(ctx, effect.size);
        ctx.fill();
        ctx.restore();
      } else if (effect.type === 'puff') {
        ctx.save();
        ctx.globalAlpha = life * 0.9;
        ctx.fillStyle = effect.color;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.size * (0.5 + (1 - life) * 1.6), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (effect.type === 'ring') {
        const grow = 1 - life;
        ctx.save();
        ctx.globalAlpha = life;
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = 4 * life + 1;
        ctx.beginPath();
        ctx.ellipse(effect.x, effect.y, effect.size * (0.4 + grow * 1.4), effect.size * (0.4 + grow * 1.4) * 0.5, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    for (const popup of state.popups) {
      const life = clamp(popup.life / popup.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, life * 1.6);
      ctx.font = `800 ${popup.size}px "Trebuchet MS", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(6, 22, 41, 0.55)';
      ctx.strokeText(popup.text, popup.x, popup.y);
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, popup.x, popup.y);
      ctx.restore();
    }
  }

  starPath(ctx, radius) {
    const inner = radius * 0.42;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? radius : inner;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  paintCursor(ctx, state) {
    const pointer = state.pointer;
    if (!pointer.active) return;
    const r = 22 - pointer.down * 6;

    ctx.save();
    ctx.translate(pointer.x, pointer.y);

    ctx.strokeStyle = 'rgba(9, 30, 52, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const angle = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * (r - 5), Math.sin(angle) * (r - 5));
      ctx.lineTo(Math.cos(angle) * (r + 4), Math.sin(angle) * (r + 4));
      ctx.stroke();
    }

    ctx.restore();
  }
}
