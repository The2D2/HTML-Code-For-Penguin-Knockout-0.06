// Penguin Knockout — game state, spawning, scoring and input.

import { HOLE_RX, HOLE_RY, HOLE_XS, HOLE_YS, ROUND_SECONDS, BEST_KEY } from './config.js';
import { Renderer } from './render.js';
import { createAudio } from './audio.js';

const TAU = Math.PI * 2;
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];
const lerp = (a, b, t) => a + (b - a) * t;

const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const renderer = new Renderer(canvas);
const audio = createAudio();

const ui = {
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  time: document.getElementById('time'),
  combo: document.getElementById('combo'),
  overlay: document.getElementById('overlay'),
  eyebrow: document.getElementById('overlay-eyebrow'),
  title: document.getElementById('overlay-title'),
  text: document.getElementById('overlay-text'),
  button: document.getElementById('overlay-btn'),
  sound: document.getElementById('sound-toggle'),
  pause: document.getElementById('pause-btn'),
};

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch (error) {
    return 0;
  }
}

function storeBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch (error) {
    // Storage unavailable — the best score just won't persist.
  }
}

const state = {
  mode: 'menu', // menu | playing | paused | over
  clock: 0,
  roundTime: ROUND_SECONDS,
  score: 0,
  best: loadBest(),
  combo: 1,
  holes: [],
  effects: [],
  popups: [],
  shake: { x: 0, y: 0, power: 0 },
  flash: 0,
  spawnIn: 0.5,
  lastTickSecond: ROUND_SECONDS,
  pointer: { x: -999, y: -999, active: false, down: 0 },
};

for (let row = 0; row < HOLE_YS.length; row += 1) {
  for (let col = 0; col < HOLE_XS.length; col += 1) {
    state.holes.push({ x: HOLE_XS[col], y: HOLE_YS[row], penguin: null });
  }
}

/* ------------------------------ HUD ------------------------------ */

const hudCache = { score: -1, best: -1, time: -1, combo: -1, urgent: null };

function updateHud() {
  if (hudCache.score !== state.score) {
    hudCache.score = state.score;
    ui.score.textContent = String(state.score);
  }
  if (hudCache.best !== state.best) {
    hudCache.best = state.best;
    ui.best.textContent = String(state.best);
  }
  const time = Math.max(0, Math.ceil(state.roundTime));
  if (hudCache.time !== time) {
    hudCache.time = time;
    ui.time.textContent = String(time);
  }
  if (hudCache.combo !== state.combo) {
    hudCache.combo = state.combo;
    ui.combo.textContent = `×${state.combo}`;
    ui.combo.classList.toggle('is-hot', state.combo >= 3);
  }
  const urgent = state.mode === 'playing' && state.roundTime <= 10;
  if (hudCache.urgent !== urgent) {
    hudCache.urgent = urgent;
    ui.time.classList.toggle('is-urgent', urgent);
  }
}

/* --------------------------- Overlay ----------------------------- */

function showOverlay({ eyebrow, title, text, button }) {
  ui.eyebrow.textContent = eyebrow;
  ui.title.textContent = title;
  ui.text.textContent = text;
  ui.button.textContent = button;
  ui.overlay.classList.remove('hidden');
}

function hideOverlay() {
  ui.overlay.classList.add('hidden');
}

function setPauseButton(paused) {
  ui.pause.textContent = paused ? '▶' : '❚❚';
  ui.pause.setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
}

/* --------------------------- Flow -------------------------------- */

function startGame() {
  audio.unlock();
  state.mode = 'playing';
  state.roundTime = ROUND_SECONDS;
  state.lastTickSecond = ROUND_SECONDS;
  state.score = 0;
  state.combo = 1;
  state.effects.length = 0;
  state.popups.length = 0;
  state.flash = 0;
  state.shake.power = 0;
  state.spawnIn = 0.4;
  for (const hole of state.holes) hole.penguin = null;
  setPauseButton(false);
  hideOverlay();
  updateHud();
  audio.start();
}

function endGame() {
  state.mode = 'over';
  for (const hole of state.holes) hole.penguin = null;
  const isNewBest = state.score > state.best;
  if (isNewBest) {
    state.best = state.score;
    storeBest(state.best);
  }
  updateHud();
  setPauseButton(false);
  showOverlay({
    eyebrow: "Time's up",
    title: `You scored ${state.score}`,
    text: isNewBest
      ? 'New personal best! Ready to beat it?'
      : `Personal best: ${state.best}. Chain hits without letting a penguin escape to build a bigger combo.`,
    button: 'Play again',
  });
  audio.gameOver();
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    setPauseButton(true);
    showOverlay({
      eyebrow: 'Paused',
      title: 'Taking a breather',
      text: 'The penguins are waiting.',
      button: 'Resume',
    });
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    setPauseButton(false);
    hideOverlay();
  }
}

function primaryAction() {
  if (state.mode === 'paused') togglePause();
  else startGame();
}

/* --------------------------- Spawning ---------------------------- */

function spawnOn(hole, progress) {
  const roll = Math.random();
  let kind = 'penguin';
  if (roll < 0.1 + progress * 0.04) kind = 'walrus';
  else if (roll < 0.18 + progress * 0.04) kind = 'golden';

  const upFor =
    kind === 'walrus' ? lerp(1.0, 0.6, progress) : lerp(1.5, 0.85, progress);

  hole.penguin = {
    kind,
    phase: 'rising',
    t: 0,
    riseFor: 0.18,
    upFor: upFor * (0.8 + Math.random() * 0.4),
    leaveFor: 0.16,
    variant: {
      seed: Math.random() * TAU,
      tilt: (Math.random() - 0.5) * 0.16,
      dir: Math.random() < 0.5 ? -1 : 1,
      lookX: (Math.random() - 0.5) * 3,
      lookY: (Math.random() - 0.5) * 2,
    },
  };
}

function spawnTick(dt, progress) {
  state.spawnIn -= dt;
  if (state.spawnIn > 0) return;

  const free = state.holes.filter((hole) => !hole.penguin);
  if (free.length > 0) {
    spawnOn(pickRandom(free), progress);
    if (progress > 0.5 && Math.random() < 0.25) {
      const stillFree = state.holes.filter((hole) => !hole.penguin);
      if (stillFree.length > 0) spawnOn(pickRandom(stillFree), progress);
    }
  }

  const base = 0.92 - progress * 0.56;
  state.spawnIn = base * (0.72 + Math.random() * 0.56);
}

/* --------------------------- Effects ----------------------------- */

function addBurst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const speed = 90 + Math.random() * 220;
    const life = 0.5 + Math.random() * 0.3;
    state.effects.push({
      type: 'star',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      gravity: 520,
      life,
      maxLife: life,
      size: 4 + Math.random() * 5,
      rot: Math.random() * TAU,
      spin: (Math.random() - 0.5) * 12,
      color,
    });
  }
}

function addPuff(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const life = 0.3 + Math.random() * 0.25;
    state.effects.push({
      type: 'puff',
      x: x + (Math.random() - 0.5) * 60,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 40,
      vy: -20 - Math.random() * 40,
      gravity: 0,
      life,
      maxLife: life,
      size: 10 + Math.random() * 14,
      rot: 0,
      spin: 0,
      color,
    });
  }
}

function addRing(x, y, color, size) {
  state.effects.push({
    type: 'ring',
    x,
    y,
    vx: 0,
    vy: 0,
    gravity: 0,
    life: 0.35,
    maxLife: 0.35,
    size,
    rot: 0,
    spin: 0,
    color,
  });
}

function addPopup(x, y, text, color, size) {
  state.popups.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9 });
}

/* ---------------------------- Scoring ---------------------------- */

function knockout(hole) {
  const penguin = hole.penguin;
  penguin.phase = 'knocked';
  penguin.t = 0;

  if (penguin.kind === 'walrus') {
    state.combo = 1;
    state.score = Math.max(0, state.score - 20);
    state.flash = 0.6;
    state.shake.power = 15;
    addPopup(hole.x, hole.y - 120, '−20', '#ff6b6b', 30);
    addBurst(hole.x, hole.y - 70, '#ff9b9b', 12);
    audio.walrus();
  } else {
    const base = penguin.kind === 'golden' ? 25 : 10;
    const gained = base * state.combo;
    state.score += gained;
    const golden = penguin.kind === 'golden';

    addPopup(hole.x, hole.y - 130, `+${gained}`, golden ? '#ffd447' : '#ffffff', golden ? 34 : 28);
    addBurst(hole.x, hole.y - 70, golden ? '#ffe680' : '#dff3ff', golden ? 16 : 10);
    addRing(hole.x, hole.y, golden ? 'rgba(255, 214, 71, 0.9)' : 'rgba(255, 255, 255, 0.9)', 46);

    if (golden) {
      state.roundTime = Math.min(ROUND_SECONDS, state.roundTime + 2);
      state.lastTickSecond = Math.ceil(state.roundTime);
      audio.golden();
    } else {
      audio.hit(state.combo);
    }
    state.combo = Math.min(state.combo + 1, 10);
  }

  updateHud();
}

function whiff(hole) {
  state.combo = 1;
  addPuff(hole.x, hole.y - 10, 'rgba(255, 255, 255, 0.85)', 5);
  audio.whiff();
  updateHud();
}

/* ----------------------------- Input ----------------------------- */

function holeAt(x, y) {
  let found = null;
  let bestDistance = Infinity;
  for (const hole of state.holes) {
    const dx = (x - hole.x) / (HOLE_RX * 0.98);
    const dy = (y - (hole.y - 34)) / (HOLE_RY + 96);
    const distance = dx * dx + dy * dy;
    if (distance <= 1 && distance < bestDistance) {
      bestDistance = distance;
      found = hole;
    }
  }
  return found;
}

function tapAt(x, y) {
  if (state.mode !== 'playing') return;
  state.pointer.down = 1;
  const hole = holeAt(x, y);
  if (!hole) return;
  const penguin = hole.penguin;
  if (penguin && (penguin.phase === 'rising' || penguin.phase === 'up')) {
    knockout(hole);
  } else {
    whiff(hole);
  }
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const point = renderer.toWorld(event.clientX, event.clientY);
  state.pointer.x = point.x;
  state.pointer.y = point.y;
  tapAt(point.x, point.y);
});

canvas.addEventListener('pointermove', (event) => {
  const point = renderer.toWorld(event.clientX, event.clientY);
  state.pointer.x = point.x;
  state.pointer.y = point.y;
  state.pointer.active = event.pointerType === 'mouse';
});

canvas.addEventListener('pointerleave', () => {
  state.pointer.active = false;
});

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;

  if (event.key === 'Escape' || event.key === 'p' || event.key === 'P') {
    if (state.mode === 'playing' || state.mode === 'paused') {
      event.preventDefault();
      togglePause();
    }
    return;
  }

  if (event.key === ' ' || event.key === 'Enter') {
    if (state.mode !== 'playing') {
      event.preventDefault();
      primaryAction();
    }
    return;
  }

  const holeNumber = Number(event.key);
  if (holeNumber >= 1 && holeNumber <= 9 && state.mode === 'playing') {
    const hole = state.holes[holeNumber - 1];
    state.pointer.x = hole.x;
    state.pointer.y = hole.y - 60;
    state.pointer.active = true;
    tapAt(hole.x, hole.y - 50);
  }
});

ui.button.addEventListener('click', primaryAction);
ui.pause.addEventListener('click', () => {
  if (state.mode === 'playing' || state.mode === 'paused') togglePause();
});
ui.sound.addEventListener('click', () => {
  const muted = audio.toggleMute();
  ui.sound.textContent = muted ? '🔇' : '🔊';
  ui.sound.setAttribute('aria-pressed', String(muted));
  ui.sound.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.mode === 'playing') togglePause();
});

/* ----------------------------- Loop ------------------------------ */

function updatePenguins(dt) {
  for (const hole of state.holes) {
    const penguin = hole.penguin;
    if (!penguin) continue;
    penguin.t += dt;

    if (penguin.phase === 'rising') {
      if (penguin.t >= penguin.riseFor) {
        penguin.phase = 'up';
        penguin.t = 0;
      }
    } else if (penguin.phase === 'up') {
      if (penguin.t >= penguin.upFor) {
        penguin.phase = 'leaving';
        penguin.t = 0;
      }
    } else if (penguin.phase === 'leaving') {
      if (penguin.t >= penguin.leaveFor) {
        if (penguin.kind !== 'walrus') {
          // Escaped penguins break the combo.
          state.combo = 1;
          addPuff(hole.x, hole.y - 6, 'rgba(214, 234, 246, 0.9)', 4);
          updateHud();
        }
        hole.penguin = null;
      }
    } else if (penguin.phase === 'knocked') {
      if (penguin.t >= 0.6) hole.penguin = null;
    }
  }
}

function updateEffects(dt) {
  for (let i = state.effects.length - 1; i >= 0; i -= 1) {
    const effect = state.effects[i];
    effect.life -= dt;
    if (effect.life <= 0) {
      state.effects.splice(i, 1);
      continue;
    }
    effect.x += effect.vx * dt;
    effect.y += effect.vy * dt;
    effect.vy += effect.gravity * dt;
    effect.rot += effect.spin * dt;
  }

  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const popup = state.popups[i];
    popup.life -= dt;
    popup.y -= 46 * dt;
    if (popup.life <= 0) state.popups.splice(i, 1);
  }

  state.shake.power = Math.max(0, state.shake.power - dt * 26);
  const power = state.shake.power;
  state.shake.x = (Math.random() * 2 - 1) * power;
  state.shake.y = (Math.random() * 2 - 1) * power;

  state.flash = Math.max(0, state.flash - dt * 1.6);
  state.pointer.down = Math.max(0, state.pointer.down - dt * 3);
}

function update(dt) {
  state.clock += dt;

  if (state.mode === 'playing') {
    state.roundTime -= dt;
    if (state.roundTime <= 0) {
      state.roundTime = 0;
      endGame();
    } else {
      const second = Math.ceil(state.roundTime);
      if (second !== state.lastTickSecond) {
        state.lastTickSecond = second;
        if (second <= 5) audio.tick(true);
        else if (second <= 10) audio.tick(false);
      }
      const progress = 1 - state.roundTime / ROUND_SECONDS;
      updatePenguins(dt);
      spawnTick(dt, progress);
      updateHud();
    }
  }

  updateEffects(dt);
}

let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  update(dt);
  renderer.draw(state, dt);
  requestAnimationFrame(frame);
}

/* ----------------------------- Boot ------------------------------ */

function handleResize() {
  renderer.resize();
}

window.addEventListener('resize', handleResize);
if ('ResizeObserver' in window) {
  new ResizeObserver(handleResize).observe(stage);
}
renderer.resize();
updateHud();

showOverlay({
  eyebrow: 'Arctic arcade',
  title: 'Penguin Knockout',
  text:
    state.best > 0
      ? `Knock out as many penguins as you can in 60 seconds. Golden penguins are worth triple and add time. Personal best: ${state.best}.`
      : 'Knock out as many penguins as you can in 60 seconds. Golden penguins are worth triple and add time. Leave the grumpy walrus alone.',
  button: 'Play',
});

requestAnimationFrame(frame);
