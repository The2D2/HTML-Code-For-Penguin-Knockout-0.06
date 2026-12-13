// HUD, menus, toasts and the minimap.
import { POSE_ORDER, POSES } from './consts.js';

const el = (id) => document.getElementById(id);

export const refs = {
  title: el('title'),
  hud: el('hud'),
  pause: el('pause'),
  end: el('end'),
  loading: el('loading'),
  rolePill: el('rolePill'),
  timer: el('timer'),
  alive: el('alivePill'),
  stamina: el('stamina'),
  poseRow: el('poseRow'),
  prompt: el('prompt'),
  hiddenBadge: el('hiddenBadge'),
  spotted: el('spotted'),
  crosshair: el('crosshair'),
  toast: el('toast'),
  minimap: el('minimap'),
  endTitle: el('endTitle'),
  endSub: el('endSub'),
  btnWatch: el('btn-watch'),
};

let mapImg = null;
let mapBounds = null;
let mapScale = 1;
const MAP_SIZE = 336;

export function initPoseChips() {
  refs.poseRow.innerHTML = '';
  for (const key of POSE_ORDER) {
    const chip = document.createElement('div');
    chip.className = 'poseChip';
    chip.dataset.pose = key;
    chip.textContent = POSES[key].label;
    refs.poseRow.appendChild(chip);
  }
}

export function setPose(pose) {
  for (const chip of refs.poseRow.children) {
    chip.classList.toggle('on', chip.dataset.pose === pose);
  }
}

export function showScreen(name) {
  refs.title.classList.toggle('hidden', name !== 'title');
  refs.hud.classList.toggle('hidden', name !== 'hud');
  refs.pause.classList.toggle('hidden', name !== 'pause');
  refs.end.classList.toggle('hidden', name !== 'end');
  if (name !== 'hud') {
    refs.prompt.classList.remove('show');
  }
}

export function hideLoading() {
  refs.loading.classList.add('hidden');
}

export function setRole(role) {
  refs.rolePill.textContent = role === 'hunter' ? 'Hunter' : 'Hider';
  refs.rolePill.className = `pill ${role}`;
  refs.crosshair.classList.toggle('show', role === 'hunter');
  document.body.classList.toggle('is-hunter', role === 'hunter');
}

export function setTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  refs.timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function setAlive(n) {
  refs.alive.textContent = `${n} hider${n === 1 ? '' : 's'} left`;
}

export function setStamina(v) {
  const pct = Math.max(0, Math.min(100, v));
  refs.stamina.style.width = `${pct}%`;
  refs.stamina.classList.toggle('low', pct < 25);
}

export function setPrompt(text) {
  if (!text) {
    refs.prompt.classList.remove('show');
    return;
  }
  refs.prompt.innerHTML = text;
  refs.prompt.classList.add('show');
}

export function setHidden(on) {
  refs.hiddenBadge.classList.toggle('show', on);
}

export function setSpotted(on) {
  refs.spotted.classList.toggle('show', on);
}

export function toast(text) {
  const d = document.createElement('div');
  d.className = 'toastMsg';
  d.textContent = text;
  refs.toast.appendChild(d);
  setTimeout(() => d.remove(), 2700);
  while (refs.toast.children.length > 3) refs.toast.firstChild.remove();
}

export function setEnd(title, sub, showWatch) {
  refs.endTitle.textContent = title;
  refs.endSub.textContent = sub;
  refs.btnWatch.classList.toggle('hidden', !showWatch);
}

// ---------------------------------------------------------------- minimap
export function buildMinimap(world, bounds) {
  const c = document.createElement('canvas');
  c.width = MAP_SIZE;
  c.height = MAP_SIZE;
  const ctx = c.getContext('2d');
  const w = bounds.x2 - bounds.x1;
  const h = bounds.z2 - bounds.z1;
  mapScale = Math.min(MAP_SIZE / w, MAP_SIZE / h);
  mapBounds = bounds;

  ctx.fillStyle = '#0a1418';
  ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

  for (const col of world.colliders) {
    if (col.maxY < 0.9) continue;
    const x = (col.minX - bounds.x1) * mapScale;
    const y = (col.minZ - bounds.z1) * mapScale;
    const cw = Math.max(1, (col.maxX - col.minX) * mapScale);
    const ch = Math.max(1, (col.maxZ - col.minZ) * mapScale);
    ctx.fillStyle = col.tag === 'wall' ? '#2c4a55' : '#1e3a43';
    ctx.fillRect(x, y, cw, ch);
  }
  mapImg = c;
}

function dot(ctx, x, z, colour, r) {
  const px = (x - mapBounds.x1) * mapScale;
  const py = (z - mapBounds.z1) * mapScale;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
}

export function drawMinimap(game) {
  if (!mapImg || !game.player) return;
  const ctx = refs.minimap.getContext('2d');
  ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
  ctx.drawImage(mapImg, 0, 0);

  const p = game.player;
  const isHunter = p.role === 'hunter';

  for (const a of game.actors) {
    if (a === p || a.caught) continue;
    const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z);
    if (d > 24) continue;
    if (a.role === 'hunter') dot(ctx, a.pos.x, a.pos.z, '#ff6a52', 5);
    else if (isHunter) dot(ctx, a.pos.x, a.pos.z, '#7fd9c4', 4);
  }

  // player
  dot(ctx, p.pos.x, p.pos.z, '#ffe9b0', 6);
  ctx.beginPath();
  const px = (p.pos.x - mapBounds.x1) * mapScale;
  const py = (p.pos.z - mapBounds.z1) * mapScale;
  ctx.arc(px, py, 9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,233,176,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // facing tick
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + Math.sin(p.yaw) * 13, py + Math.cos(p.yaw) * 13);
  ctx.strokeStyle = 'rgba(255,233,176,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
}
