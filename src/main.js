// Mega Hide & Seek Tag — game loop, player control, camera and round flow.
import * as THREE from 'three';
import { CONFIG, POSES, POSE_ORDER, TEAM_COLORS } from './consts.js';
import { World, collideCircle, groundHeight, ladderAt, rayHit } from './physics.js';
import { buildMap } from './map.js';
import { Character } from './character.js';
import { buildNav, HunterAI, HiderAI, normAngle, turnToward, canSee } from './ai.js';
import * as UI from './ui.js';
import { Sfx } from './audio.js';

const sfx = new Sfx();

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('c');
// Touch UI on real touch devices, and on narrow screens (phone-sized previews).
function detectTouch() {
  return ('ontouchstart' in window) || navigator.maxTouchPoints > 0
    || window.matchMedia('(pointer: coarse)').matches
    || window.innerWidth <= 820
    || new URLSearchParams(location.search).has('touch');
}
let touchMode = detectTouch();
document.body.classList.toggle('touch', touchMode);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchMode ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b171d);
scene.fog = new THREE.Fog(0x0b171d, 46, 140);

const camera = new THREE.PerspectiveCamera(touchMode ? 72 : 62, window.innerWidth / window.innerHeight, 0.08, 320);
camera.position.set(0, 6, 16);

scene.add(new THREE.HemisphereLight(0xc4dde6, 0x1a2a26, 1.35));
const ambient = new THREE.AmbientLight(0x9ab6c0, 0.35);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff0d2, 2.2);
sun.position.set(28, 48, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(touchMode ? 512 : 1024, touchMode ? 512 : 1024);
sun.shadow.camera.left = -40;
sun.shadow.camera.right = 40;
sun.shadow.camera.top = 40;
sun.shadow.camera.bottom = -40;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0009;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(sun.target);

// ---------------------------------------------------------------- world
const world = new World();
const mapApi = buildMap(scene, world);
const nav = buildNav(world, mapApi.bounds);
UI.buildMinimap(world, mapApi.bounds);
UI.initPoseChips();

// ---------------------------------------------------------------- state
const game = {
  world, nav, scene, camera,
  spots: mapApi.spots,
  patrol: mapApi.patrol,
  bounds: mapApi.bounds,
  actors: [],
  player: null,
  hunter: null,
  playerRole: 'hider',
  state: 'title',
  timeLeft: CONFIG.roundTime,
  elapsed: 0,
  spectate: false,
  caughtCount: 0,
  hiders() { return this.actors.filter(a => a.role === 'hider' && !a.caught); },
};

const keys = { w: false, a: false, s: false, d: false, shift: false, space: false };
const touch = { active: false, mx: 0, mz: 0, sprint: false };
let camYaw = 0;
let camPitch = 0.24;
let pointerLocked = false;
let minimapOn = true;
let heartbeatT = 0;

// ---------------------------------------------------------------- actors
function makeActor(role, x, z, yaw, isPlayer) {
  const char = new Character({
    hunter: role === 'hunter',
    tint: 0xf8f7f3,
    ring: isPlayer ? TEAM_COLORS.player : role === 'hunter' ? TEAM_COLORS.hunter : TEAM_COLORS.hider,
  });
  char.group.position.set(x, 0, z);
  char.group.rotation.y = yaw;
  scene.add(char.group);
  return {
    role, isPlayer,
    pos: new THREE.Vector3(x, 0, z),
    yaw,
    pose: 'stand',
    hidden: false,
    spot: null,
    caught: false,
    stamina: CONFIG.staminaMax,
    sprinting: false,
    moving: false,
    speed: 0,
    vy: 0,
    climbing: false,
    attackCd: 0,
    stepT: 0,
    character: char,
    ai: null,
  };
}

function clearActors() {
  for (const a of game.actors) scene.remove(a.character.group);
  game.actors = [];
  for (const s of game.spots) { s.occupied = null; s.openT = 0; }
}

function startRound(role) {
  clearActors();
  game.playerRole = role;
  game.state = 'playing';
  game.spectate = false;
  game.timeLeft = CONFIG.roundTime;
  game.elapsed = 0;
  game.caughtCount = 0;
  UI.setSpotted(false);

  const hs = mapApi.hunterSpawn;
  const hunter = makeActor('hunter', hs.x, hs.z, hs.yaw, role === 'hunter');
  game.actors.push(hunter);
  game.hunter = hunter;
  if (!hunter.isPlayer) hunter.ai = new HunterAI(hunter, game);

  const spawns = [...mapApi.hiderSpawns].sort(() => Math.random() - 0.5);
  const bots = role === 'hider' ? CONFIG.hiderCount - 1 : CONFIG.hiderCount;
  for (let i = 0; i < bots; i++) {
    const s = spawns[i % spawns.length];
    const a = makeActor('hider', s.x + (Math.random() - 0.5) * 1.6, s.z + (Math.random() - 0.5) * 1.6, Math.random() * Math.PI * 2, false);
    a.ai = new HiderAI(a, game);
    game.actors.push(a);
  }

  let player = hunter;
  if (role === 'hider') {
    const s = spawns[spawns.length - 1];
    player = makeActor('hider', s.x, s.z, Math.random() * Math.PI * 2, true);
    game.actors.push(player);
  }
  game.player = player;
  camYaw = player.yaw;
  camPitch = 0.24;
  resetTouch();

  UI.setRole(role);
  UI.setAlive(game.hiders().length);
  UI.setTimer(game.timeLeft);
  UI.setPose(player.pose);
  UI.setHidden(false);
  UI.showScreen('hud');
  requestLock();
  sfx.ensure();
}

// ---------------------------------------------------------------- movement
function moveActor(actor, dx, dz, speed, dt) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-4 || speed <= 0) return;
  const pose = POSES[actor.pose] || POSES.stand;
  actor.pos.x += (dx / len) * speed * dt;
  actor.pos.z += (dz / len) * speed * dt;
  const b = game.bounds;
  actor.pos.x = Math.max(b.x1 + 0.7, Math.min(b.x2 - 0.7, actor.pos.x));
  actor.pos.z = Math.max(b.z1 + 0.7, Math.min(b.z2 - 0.7, actor.pos.z));
  collideCircle(world, actor.pos, pose.r, pose.h);
  collideCircle(world, actor.pos, pose.r, pose.h);
  actor.speed = speed;
}

function applyGravity(actor, dt) {
  if (actor.climbing) return;
  const gy = groundHeight(world, actor.pos.x, actor.pos.z, actor.pos.y);
  if (actor.vy !== 0 || actor.pos.y > gy + 0.02) {
    actor.vy -= 26 * dt;
    actor.pos.y += actor.vy * dt;
    if (actor.pos.y <= gy) { actor.pos.y = gy; actor.vy = 0; }
  } else {
    actor.pos.y = gy;
    actor.vy = 0;
  }
}

function tryJump() {
  const p = game.player;
  if (!p || p.caught || p.hidden || p.climbing) return;
  if (ladderAt(world, p.pos.x, p.pos.z, p.pos.y)) return;
  const gy = groundHeight(world, p.pos.x, p.pos.z, p.pos.y);
  if (p.pos.y <= gy + 0.06) { p.vy = 6.2; p.pos.y += 0.02; }
}

// ---------------------------------------------------------------- hiding
function enterSpot(actor, spot) {
  if (spot.occupied) return false;
  spot.occupied = actor;
  actor.spot = spot;
  actor.hidden = true;
  actor.pose = spot.pose;
  actor.pos.set(spot.x, 0, spot.z);
  actor.yaw = spot.yaw;
  actor.moving = false;
  actor.sprinting = false;
  actor.character.setHiddenVisual(true);
  if (actor.isPlayer) {
    sfx.hide();
    UI.toast(`Hiding in the ${spot.name.toLowerCase()}`);
  }
  return true;
}

function exitSpot(actor) {
  const s = actor.spot;
  if (!s) return;
  s.occupied = null;
  actor.spot = null;
  actor.hidden = false;
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  actor.pos.set(s.x + fx * 1.15, 0, s.z + fz * 1.15);
  collideCircle(world, actor.pos, POSES.stand.r, POSES.stand.h);
  collideCircle(world, actor.pos, POSES.stand.r, POSES.stand.h);
  actor.pose = 'stand';
  actor.character.setHiddenVisual(false);
}

function catchHider(h) {
  if (h.caught) return;
  h.caught = true;
  h.hidden = false;
  if (h.spot) { h.spot.occupied = null; h.spot = null; }
  h.character.setCaught();
  h.character.setHiddenVisual(false);
  h.moving = false;
  h.sprinting = false;
  game.caughtCount++;
  sfx.catchSting();
  UI.setAlive(game.hiders().length);
  if (h.isPlayer) {
    UI.toast('The hunter got you!');
    onPlayerCaught();
  } else {
    UI.toast('A hider was tagged!');
  }
}

function tryCatch(hunter, hider) {
  if (hider.caught || hider.hidden) return false;
  const d = Math.hypot(hider.pos.x - hunter.pos.x, hider.pos.z - hunter.pos.z);
  if (d > CONFIG.tagRange + 0.45) return false;
  catchHider(hider);
  return true;
}

function openSpot(spot) {
  mapApi.openSpot(spot);
  sfx.hide();
  if (spot.occupied) catchHider(spot.occupied);
}

game.moveActor = moveActor;
game.enterSpot = enterSpot;
game.exitSpot = exitSpot;
game.tryCatch = tryCatch;
game.openSpot = openSpot;

function nearestSpot(actor, maxD) {
  let best = null, bestD = maxD;
  for (const s of game.spots) {
    const d = Math.hypot(s.x - actor.pos.x, s.z - actor.pos.z);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

// ---------------------------------------------------------------- player
function updatePlayer(dt) {
  const p = game.player;
  if (!p || p.caught || p.hidden) {
    if (p) { p.moving = false; p.sprinting = false; }
    return;
  }

  p.attackCd = Math.max(0, p.attackCd - dt);

  // movement input — keyboard, or the left thumb stick on touch
  let fwd = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
  let strafe = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  let inputMag = 1;
  if (touch.active) {
    fwd = -touch.mz;
    strafe = touch.mx;
    inputMag = Math.min(1, Math.hypot(touch.mx, touch.mz));
  }
  const wantUp = keys.w || keys.space || fwd > 0.35;
  const wantDown = keys.s || fwd < -0.35;

  // climbing
  const lad = ladderAt(world, p.pos.x, p.pos.z, p.pos.y);
  if (lad && (wantUp || p.climbing)) {
    p.climbing = true;
    p.moving = true;
    p.speed = 3.2;
    if (wantUp) p.pos.y = Math.min(lad.top, p.pos.y + 3.2 * dt);
    if (wantDown) {
      p.pos.y = Math.max(0, p.pos.y - 3.0 * dt);
      if (p.pos.y <= 0.01) { p.climbing = false; }
    }
    if (lad.dir) {
      p.yaw = turnToward(p.yaw, Math.atan2(lad.dir.x, lad.dir.z), dt * 10);
      if (p.pos.y >= lad.top - 0.06) {
        p.pos.x += lad.dir.x * 3.6 * dt;
        p.pos.z += lad.dir.z * 3.6 * dt;
        if (groundHeight(world, p.pos.x, p.pos.z, p.pos.y) >= lad.top - 0.2) p.climbing = false;
      }
    }
    if (p.climbing) return;
  } else {
    p.climbing = false;
  }

  const pose = POSES[p.pose] || POSES.stand;

  if (fwd || strafe) {
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let dx = fwd * sin + strafe * cos;
    let dz = fwd * cos - strafe * sin;
    const base = p.role === 'hunter' ? CONFIG.hunterWalk : CONFIG.hiderWalk;
    let speed = base * pose.speed * Math.max(0.45, inputMag);
    const wantSprint = (keys.shift || touch.sprint) && p.stamina > CONFIG.staminaMinToSprint && p.pose === 'stand';
    if (wantSprint) {
      speed = (p.role === 'hunter' ? CONFIG.hunterSprint : CONFIG.hiderSprint) * pose.speed * Math.max(0.45, inputMag);
      p.stamina = Math.max(0, p.stamina - CONFIG.staminaDrain * dt);
      p.sprinting = true;
    } else {
      p.stamina = Math.min(CONFIG.staminaMax, p.stamina + CONFIG.staminaRegen * dt);
      p.sprinting = false;
    }
    moveActor(p, dx, dz, speed, dt);
    p.moving = true;
    if (p.role === 'hunter') p.yaw = turnToward(p.yaw, camYaw, dt * 14);
    else p.yaw = turnToward(p.yaw, Math.atan2(dx, dz), dt * 12);

    p.stepT += speed * dt;
    if (p.stepT > 2.4) { p.stepT = 0; sfx.step(); }
  } else {
    p.moving = false;
    p.sprinting = false;
    p.stamina = Math.min(CONFIG.staminaMax, p.stamina + CONFIG.staminaRegen * dt);
    if (p.role === 'hunter') p.yaw = turnToward(p.yaw, camYaw, dt * 10);
  }

  applyGravity(p, dt);
}

function playerAttack() {
  const p = game.player;
  if (!p || p.role !== 'hunter' || p.caught || p.hidden) return;
  if (p.attackCd > 0) return;
  p.attackCd = CONFIG.swingCooldown;
  p.character.swing();
  sfx.swing();
  let hit = false;
  for (const h of game.hiders()) {
    const d = Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z);
    if (d > CONFIG.tagRange) continue;
    const ang = Math.atan2(h.pos.x - p.pos.x, h.pos.z - p.pos.z);
    if (Math.abs(normAngle(ang - camYaw)) > 0.9) continue;
    if (tryCatch(p, h)) hit = true;
  }
  if (hit) sfx.catchSting();
}

function interact() {
  const p = game.player;
  if (!p || p.caught) return;
  if (p.hidden) { exitSpot(p); return; }
  const spot = nearestSpot(p, 2.7);
  if (!spot) return;
  if (p.role === 'hunter') {
    openSpot(spot);
    if (!spot.occupied) UI.toast('Nothing in there.');
  } else if (!spot.occupied) {
    enterSpot(p, spot);
  }
}

function cyclePose() {
  const p = game.player;
  if (!p || p.caught || p.hidden) return;
  const i = POSE_ORDER.indexOf(p.pose);
  p.pose = POSE_ORDER[(i + 1) % POSE_ORDER.length];
  UI.setPose(p.pose);
  UI.toast(POSES[p.pose].label);
}

// ---------------------------------------------------------------- camera
const focus = new THREE.Vector3();
const desired = new THREE.Vector3();

function updateCamera(dt) {
  const target = game.spectate ? game.hunter : game.player;
  if (!target) return;

  if (target.hidden && target.spot) {
    const s = target.spot;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    camera.position.set(s.x + fx * 0.5, 1.4, s.z + fz * 0.5);
    camera.lookAt(s.x + fx * 8, 1.25, s.z + fz * 8);
    return;
  }

  focus.set(target.pos.x, target.pos.y + 1.35, target.pos.z);
  const dist = 5.4;
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  desired.set(
    focus.x - Math.sin(camYaw) * cp * dist,
    focus.y + sp * dist + 0.9,
    focus.z - Math.cos(camYaw) * cp * dist
  );

  const t = rayHit(world, focus.x, focus.y, focus.z, desired.x, desired.y, desired.z);
  if (t < 1) {
    const tt = Math.max(0.22, t - 0.08);
    desired.set(
      focus.x + (desired.x - focus.x) * tt,
      focus.y + (desired.y - focus.y) * tt,
      focus.z + (desired.z - focus.z) * tt
    );
  }

  camera.position.lerp(desired, 1 - Math.pow(0.0008, dt));
  camera.lookAt(focus);
}

// ---------------------------------------------------------------- HUD
const keyLabel = (k) => `<kbd>${touchMode ? ({ E: 'USE', W: '▲' }[k] || k) : k}</kbd>`;

function updatePrompt() {
  const p = game.player;
  if (!p || p.caught) { UI.setPrompt(null); return; }
  if (p.hidden) { UI.setPrompt(`${keyLabel('E')} leave this spot`); return; }

  const spot = nearestSpot(p, 2.7);
  if (p.role === 'hunter') {
    if (spot) { UI.setPrompt(`${keyLabel('E')} check ${spot.name.toLowerCase()}`); return; }
    if (ladderAt(world, p.pos.x, p.pos.z, p.pos.y)) { UI.setPrompt(`${keyLabel('W')} climb`); return; }
    UI.setPrompt(null);
    return;
  }
  if (spot && !spot.occupied) { UI.setPrompt(`${keyLabel('E')} hide in ${spot.name.toLowerCase()}`); return; }
  if (ladderAt(world, p.pos.x, p.pos.z, p.pos.y)) { UI.setPrompt(`${keyLabel('W')} climb`); return; }
  UI.setPrompt(null);
}

function onPlayerCaught() {
  game.state = 'end';
  UI.setEnd('You were tagged!', `${game.caughtCount} hider${game.caughtCount === 1 ? '' : 's'} caught · ${Math.floor((CONFIG.roundTime - game.timeLeft) / 60)}:${String(Math.floor((CONFIG.roundTime - game.timeLeft) % 60)).padStart(2, '0')} survived`, true);
  UI.showScreen('end');
  sfx.lose();
  if (document.pointerLockElement) document.exitPointerLock();
}

function endRound() {
  const left = game.hiders().length;
  const won = left === 0;
  game.state = 'end';
  let title, sub;
  if (won) {
    title = game.player.role === 'hunter' ? 'Hunted down' : 'The hunter wins';
    sub = `Every hider was tagged in ${Math.floor((CONFIG.roundTime - game.timeLeft) / 60)}:${String(Math.floor((CONFIG.roundTime - game.timeLeft) % 60)).padStart(2, '0')}.`;
    if (game.player.role === 'hunter') sfx.win(); else sfx.lose();
  } else {
    title = game.player.role === 'hider' ? 'You survived!' : 'The hiders win';
    sub = `${left} hider${left === 1 ? '' : 's'} made it to the end.`;
    sfx.win();
  }
  UI.setEnd(title, sub, false);
  UI.showScreen('end');
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---------------------------------------------------------------- loop
let last = performance.now();

function update(dt) {
  mapApi.update(dt);
  game.elapsed += dt;
  game.timeLeft -= dt;

  if (game.player && !game.player.caught) updatePlayer(dt);

  for (const a of game.actors) {
    if (a.ai && !a.caught) a.ai.update(dt);
    if (a !== game.player) applyGravity(a, dt);
  }

  for (const a of game.actors) {
    a.character.group.position.copy(a.pos);
    a.character.group.rotation.y = a.yaw;
    a.character.setPose(a.pose);
    a.character.update(dt, { speed: a.speed, moving: a.moving });
    a.speed *= 0.82;
  }

  updateCamera(dt);

  // sun follows the action for crisp shadows
  const ref = game.spectate ? game.hunter : game.player;
  if (ref) {
    sun.position.set(ref.pos.x + 26, 48, ref.pos.z + 18);
    sun.target.position.set(ref.pos.x, 0, ref.pos.z);
    sun.target.updateMatrixWorld();
  }

  // HUD
  UI.setTimer(game.timeLeft);
  UI.setStamina(game.player ? game.player.stamina : 100);
  UI.setPose(game.player ? game.player.pose : 'stand');
  UI.setHidden(!!(game.player && game.player.hidden));
  updatePrompt();

  const p = game.player;
  if (p && p.role === 'hider' && !p.caught && !p.hidden && game.hunter) {
    const seen = canSee(game, game.hunter, p);
    UI.setSpotted(seen);
    const d = Math.hypot(game.hunter.pos.x - p.pos.x, game.hunter.pos.z - p.pos.z);
    heartbeatT -= dt;
    if (d < 18 && heartbeatT <= 0) {
      heartbeatT = 0.45 + d / 22;
      sfx.heartbeat();
    }
  } else {
    UI.setSpotted(false);
  }

  if (minimapOn) UI.drawMinimap(game);

  if (game.state === 'playing') {
    if (game.timeLeft <= 0) { game.timeLeft = 0; endRound(); }
    else if (game.hiders().length === 0) endRound();
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.state === 'playing') update(dt);
  else if (game.player) {
    // keep characters breathing on menus
    for (const a of game.actors) a.character.update(dt, { speed: 0, moving: false });
    updateCamera(dt);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input
function requestLock() {
  if (touchMode) return;
  if (document.pointerLockElement) return;
  const p = canvas.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  if (!pointerLocked && game.state === 'playing' && !game.player?.caught) {
    game.state = 'pause';
    UI.showScreen('pause');
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (touchMode) return;
  if (e.button !== 0) return;
  if (game.state !== 'playing') return;
  if (!pointerLocked) requestLock();
  playerAttack();
});

document.addEventListener('mousemove', (e) => {
  if (!pointerLocked || game.state !== 'playing') return;
  camYaw -= e.movementX * 0.0026;
  camPitch = Math.max(-0.18, Math.min(1.1, camPitch + e.movementY * 0.0022));
});

const KEYMAP = {
  w: 'w', a: 'a', s: 's', d: 'd',
  arrowup: 'w', arrowdown: 's', arrowleft: 'left', arrowright: 'right',
};

document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ') e.preventDefault();
  if (k.startsWith('arrow')) e.preventDefault();

  if (game.state === 'playing') {
    if (k === 'arrowleft') { camYaw += 0.06; return; }
    if (k === 'arrowright') { camYaw -= 0.06; return; }
    if (k === 'arrowup') { camPitch = Math.max(-0.18, camPitch - 0.04); return; }
    if (k === 'arrowdown') { camPitch = Math.min(1.1, camPitch + 0.04); return; }
  }

  const mapped = KEYMAP[k];
  if (mapped === 'w' || mapped === 'a' || mapped === 's' || mapped === 'd') keys[mapped] = true;
  if (k === 'shift') keys.shift = true;
  if (k === ' ') keys.space = true;

  if (game.state !== 'playing') return;
  if (k === 'q') cyclePose();
  if (k === 'e') interact();
  if (k === ' ') tryJump();
  if (k === 'm') { minimapOn = !minimapOn; UI.refs.minimap.classList.toggle('hidden', !minimapOn); }
  const num = ['1', '2', '3', '4', '5'].indexOf(k);
  if (num >= 0 && game.player && !game.player.caught && !game.player.hidden) {
    game.player.pose = POSE_ORDER[num];
    UI.setPose(game.player.pose);
  }
});

document.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  const mapped = KEYMAP[k];
  if (mapped === 'w' || mapped === 'a' || mapped === 's' || mapped === 'd') keys[mapped] = false;
  if (k === 'shift') keys.shift = false;
  if (k === ' ') keys.space = false;
});

window.addEventListener('blur', () => {
  keys.w = keys.a = keys.s = keys.d = keys.shift = keys.space = false;
});

// ---------------------------------------------------------------- touch controls
const stickEl = document.getElementById('stick');
const knobEl = document.getElementById('stickKnob');
const sprintBtn = document.getElementById('btn-sprint');
const STICK_R = 46;
let stickPointer = null;

function applyStick(e) {
  const r = stickEl.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width / 2);
  let dy = e.clientY - (r.top + r.height / 2);
  const len = Math.hypot(dx, dy) || 1;
  const cl = Math.min(len, STICK_R);
  dx = (dx / len) * cl;
  dy = (dy / len) * cl;
  knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  touch.mx = dx / STICK_R;
  touch.mz = dy / STICK_R;
  touch.active = Math.hypot(touch.mx, touch.mz) > 0.14;
}

function releaseStick() {
  stickPointer = null;
  knobEl.style.transform = '';
  touch.mx = touch.mz = 0;
  touch.active = false;
}

function resetTouch() {
  releaseStick();
  touch.sprint = false;
  sprintBtn.classList.remove('on');
}

stickEl.addEventListener('pointerdown', (e) => {
  if (game.state !== 'playing' || stickPointer !== null) return;
  e.preventDefault();
  stickPointer = e.pointerId;
  try { stickEl.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  applyStick(e);
});
stickEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickPointer) return;
  e.preventDefault();
  applyStick(e);
});
stickEl.addEventListener('pointerup', (e) => { if (e.pointerId === stickPointer) releaseStick(); });
stickEl.addEventListener('pointercancel', (e) => { if (e.pointerId === stickPointer) releaseStick(); });

// drag anywhere on the world to look; a quick tap tags when you're the hunter
let lookPointer = null, lookX = 0, lookY = 0, lookMoved = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!touchMode || game.state !== 'playing' || lookPointer !== null) return;
  lookPointer = e.pointerId;
  lookX = e.clientX; lookY = e.clientY; lookMoved = 0;
});
window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookPointer) return;
  const dx = e.clientX - lookX, dy = e.clientY - lookY;
  lookX = e.clientX; lookY = e.clientY;
  lookMoved += Math.abs(dx) + Math.abs(dy);
  camYaw -= dx * 0.006;
  camPitch = Math.max(-0.18, Math.min(1.1, camPitch + dy * 0.004));
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerId !== lookPointer) return;
  if (lookMoved < 12 && game.player && game.player.role === 'hunter') playerAttack();
  lookPointer = null;
});
window.addEventListener('pointercancel', (e) => { if (e.pointerId === lookPointer) lookPointer = null; });

function onTap(id, fn) {
  document.getElementById(id).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (game.state === 'playing') fn();
  });
}
onTap('btn-pose', cyclePose);
onTap('btn-use', interact);
onTap('btn-jump', tryJump);
onTap('btn-attack', playerAttack);

sprintBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  touch.sprint = !touch.sprint;
  sprintBtn.classList.toggle('on', touch.sprint);
});

document.getElementById('btn-pause').addEventListener('click', () => {
  if (game.state !== 'playing') return;
  game.state = 'pause';
  releaseStick();
  UI.showScreen('pause');
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') {
    game.state = 'pause';
    releaseStick();
    UI.showScreen('pause');
  }
});

// ---------------------------------------------------------------- menus
document.getElementById('btn-hunter').addEventListener('click', () => { sfx.ensure(); sfx.click(); startRound('hunter'); });
document.getElementById('btn-hider').addEventListener('click', () => { sfx.ensure(); sfx.click(); startRound('hider'); });

document.getElementById('btn-again').addEventListener('click', () => startRound(game.playerRole));
document.getElementById('btn-switch').addEventListener('click', () => startRound(game.playerRole === 'hunter' ? 'hider' : 'hunter'));
document.getElementById('btn-watch').addEventListener('click', () => {
  game.state = 'playing';
  game.spectate = true;
  UI.showScreen('hud');
});
document.getElementById('btn-resume').addEventListener('click', () => {
  game.state = 'playing';
  UI.showScreen('hud');
  requestLock();
});
document.getElementById('btn-quit').addEventListener('click', () => {
  game.state = 'title';
  clearActors();
  game.player = null;
  game.hunter = null;
  UI.showScreen('title');
});

window.addEventListener('resize', () => {
  const t = detectTouch();
  if (t !== touchMode) {
    touchMode = t;
    document.body.classList.toggle('touch', touchMode);
    camera.fov = touchMode ? 72 : 62;
  }
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// handy for debugging in the console
window.__mhs = game;
window.__mhsDebug = { getCamYaw: () => camYaw, getCamPitch: () => camPitch, renderer };

// kick off
UI.showScreen('title');
UI.hideLoading();
requestAnimationFrame(frame);
