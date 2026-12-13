// Navigation grid, A* pathfinding and the hunter / hider brains.
import { CONFIG, POSES } from './consts.js';
import { lineBlocked } from './physics.js';

const TAU = Math.PI * 2;

export function normAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export function turnToward(current, target, maxStep) {
  const d = normAngle(target - current);
  if (Math.abs(d) <= maxStep) return target;
  return current + Math.sign(d) * maxStep;
}

// ---------------------------------------------------------------- nav grid
export function buildNav(world, bounds, cell = 1.5) {
  const x0 = bounds.x1, z0 = bounds.z1;
  const w = Math.ceil((bounds.x2 - x0) / cell);
  const h = Math.ceil((bounds.z2 - z0) / cell);
  const blocked = new Uint8Array(w * h);

  const solid = world.colliders.filter(c => c.minY < 1.5 && c.maxY > 0.25);

  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cell;
      const z = z0 + (j + 0.5) * cell;
      const r = 0.45;
      let bad = false;
      for (const c of solid) {
        if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) { bad = true; break; }
      }
      blocked[j * w + i] = bad ? 1 : 0;
    }
  }

  const nav = {
    cell, x0, z0, w, h, blocked,
    cellOf(x, z) {
      const i = Math.floor((x - x0) / cell);
      const j = Math.floor((z - z0) / cell);
      if (i < 0 || j < 0 || i >= w || j >= h) return null;
      return j * w + i;
    },
    center(idx) {
      const i = idx % w, j = Math.floor(idx / w);
      return { x: x0 + (i + 0.5) * cell, z: z0 + (j + 0.5) * cell };
    },
    walkableIdx(idx) {
      return idx >= 0 && idx < blocked.length && blocked[idx] === 0;
    },
    walkable(x, z) {
      const i = this.cellOf(x, z);
      return i !== null && blocked[i] === 0;
    },
    nearestCell(x, z) {
      const start = this.cellOf(x, z);
      if (start !== null && blocked[start] === 0) return start;
      const ci = Math.floor((x - x0) / cell);
      const cj = Math.floor((z - z0) / cell);
      for (let r = 1; r <= 12; r++) {
        for (let dj = -r; dj <= r; dj++) {
          for (let di = -r; di <= r; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
            const i = ci + di, j = cj + dj;
            if (i < 0 || j < 0 || i >= w || j >= h) continue;
            const idx = j * w + i;
            if (blocked[idx] === 0) return idx;
          }
        }
      }
      return null;
    },
    lineWalkable(x1, z1, x2, z2) {
      const d = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(1, Math.ceil(d / (cell * 0.5)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        if (!this.walkable(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t)) return false;
      }
      return true;
    },
  };
  return nav;
}

class MinHeap {
  constructor() { this.items = []; }
  push(node) {
    const a = this.items;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() { return this.items.length; }
}

export function findPath(nav, sx, sz, tx, tz) {
  const start = nav.nearestCell(sx, sz);
  const goal = nav.nearestCell(tx, tz);
  if (start === null || goal === null) return null;
  if (start === goal) return [{ x: tx, z: tz }];

  const { w, blocked } = nav;
  const n = blocked.length;
  const gScore = new Float32Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = new MinHeap();
  const gi = goal % w, gj = Math.floor(goal / w);

  const heur = (idx) => {
    const i = idx % w, j = Math.floor(idx / w);
    const dx = Math.abs(i - gi), dz = Math.abs(j - gj);
    return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };

  gScore[start] = 0;
  heap.push({ i: start, f: heur(start) });
  let iter = 0;
  let found = false;

  while (heap.size && iter++ < 9000) {
    const cur = heap.pop().i;
    if (cur === goal) { found = true; break; }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = cur % w, cj = Math.floor(cur / w);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= w || nj >= nav.h) continue;
        const nidx = nj * w + ni;
        if (blocked[nidx] || closed[nidx]) continue;
        if (di && dj) {
          // no cutting corners
          if (blocked[cj * w + ni] || blocked[nj * w + ci]) continue;
        }
        const step = (di && dj) ? Math.SQRT2 : 1;
        const tentative = gScore[cur] + step;
        if (tentative < gScore[nidx]) {
          gScore[nidx] = tentative;
          came[nidx] = cur;
          heap.push({ i: nidx, f: tentative + heur(nidx) });
        }
      }
    }
  }
  if (!found) return null;

  const raw = [];
  let cur = goal;
  while (cur !== -1) {
    raw.push(cur);
    cur = came[cur];
  }
  raw.reverse();

  // simplify: skip waypoints that can be walked straight past
  const pts = raw.map(idx => nav.center(idx));
  const out = [];
  let i = 0;
  while (i < pts.length) {
    out.push(pts[i]);
    let j = pts.length - 1;
    while (j > i + 1 && !nav.lineWalkable(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
    if (j <= i) i++;
    else i = j;
  }
  out[out.length - 1] = { x: tx, z: tz };
  return out;
}

// ---------------------------------------------------------------- perception
export function canSee(game, hunter, hider) {
  if (hider.caught || hider.hidden) return false;
  const dx = hider.pos.x - hunter.pos.x;
  const dz = hider.pos.z - hunter.pos.z;
  const d = Math.hypot(dx, dz);
  const pose = POSES[hider.pose] || POSES.stand;
  let range = CONFIG.visionRange * pose.stealth;
  if (hider.sprinting) range *= 1.35;
  if (d > range) return false;
  const ang = Math.atan2(dx, dz);
  const diff = Math.abs(normAngle(ang - hunter.yaw));
  if (diff > CONFIG.visionFov / 2 && d > 3.5) return false;
  return !lineBlocked(game.world,
    hunter.pos.x, hunter.pos.y + 1.55, hunter.pos.z,
    hider.pos.x, hider.pos.y + 1.1, hider.pos.z);
}

function freeSpot(game, x, z) {
  let best = null, bestD = Infinity;
  for (const s of game.spots) {
    if (s.occupied) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD && d < 26) { best = s; bestD = d; }
  }
  return best;
}

// ---------------------------------------------------------------- hunter
export class HunterAI {
  constructor(actor, game) {
    this.actor = actor;
    this.game = game;
    this.state = 'patrol';
    this.path = null;
    this.pathI = 0;
    this.target = null;
    this.lastSeen = null;
    this.searchList = [];
    this.searchT = 0;
    this.repathT = 0;
    this.thinkT = 0;
    this.cooldown = 0;
    this.lungeCd = 0;
    this.lungeT = 0;
    this.idleT = 0;
    this.progressT = 0;
    this.lastPos = { x: actor.pos.x, z: actor.pos.z };
    this.patrolSpot = null;
  }

  setPath(tx, tz) {
    this.path = findPath(this.game.nav, this.actor.pos.x, this.actor.pos.z, tx, tz);
    this.pathI = 0;
    this.progressT = 0;
  }

  goTo(tx, tz) {
    this.setPath(tx, tz);
  }

  update(dt) {
    const a = this.actor;
    if (a.caught) return;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.lungeCd = Math.max(0, this.lungeCd - dt);
    this.lungeT = Math.max(0, this.lungeT - dt);
    this.thinkT -= dt;

    // ---- perception
    if (this.thinkT <= 0) {
      this.thinkT = 0.13;
      let seen = null, seenD = Infinity;
      for (const h of this.game.hiders()) {
        if (!canSee(this.game, a, h)) continue;
        const d = Math.hypot(h.pos.x - a.pos.x, h.pos.z - a.pos.z);
        if (d < seenD) { seen = h; seenD = d; }
      }
      if (seen) {
        this.target = seen;
        this.lastSeen = { x: seen.pos.x, z: seen.pos.z };
        if (this.state !== 'chase') {
          this.state = 'chase';
          this.setPath(seen.pos.x, seen.pos.z);
          a.character.setEmote('!');
        }
      } else {
        if (this.state === 'chase') {
          this.state = 'investigate';
          this.target = null;
          this.searchList = [];
          if (this.lastSeen) this.setPath(this.lastSeen.x, this.lastSeen.z);
          a.character.setEmote('?');
        }
        // hearing: sprinting hiders give themselves away
        for (const h of this.game.hiders()) {
          if (h.hidden || !h.sprinting) continue;
          const d = Math.hypot(h.pos.x - a.pos.x, h.pos.z - a.pos.z);
          if (d < CONFIG.hearingRange) {
            this.lastSeen = { x: h.pos.x, z: h.pos.z };
            if (this.state === 'patrol') {
              this.state = 'investigate';
              this.setPath(h.pos.x, h.pos.z);
              a.character.setEmote('?');
            }
          }
        }
      }
    }

    // ---- act on state
    let speed = CONFIG.hunterWalk;
    let sprint = false;
    a.character.setEmote(this.state === 'chase' ? '!' : this.state === 'search' ? '?' : '');

    if (this.state === 'chase' && this.target) {
      const t = this.target;
      if (t.caught || t.hidden) {
        this.state = 'investigate';
        this.target = null;
      } else {
        const d = Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z);
        this.repathT -= dt;
        if (this.repathT <= 0) {
          this.repathT = 0.3;
          this.setPath(t.pos.x, t.pos.z);
        }
        speed = CONFIG.hunterSprint;
        sprint = true;
        // lunge when there is a clear line and a little distance
        if (d > 3 && d < 9 && this.lungeCd <= 0 && a.stamina > 25) {
          this.lungeT = CONFIG.lungeTime;
          this.lungeCd = CONFIG.lungeCooldown;
        }
        if (this.lungeT > 0) speed = CONFIG.lungeSpeed;
        // knife
        if (d < CONFIG.tagRange && this.cooldown <= 0) {
          const ang = Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z);
          if (Math.abs(normAngle(ang - a.yaw)) < 0.9) {
            a.character.swing();
            this.cooldown = CONFIG.swingCooldown;
            if (this.game.tryCatch(a, t)) {
              this.state = 'patrol';
              this.target = null;
              this.path = null;
              a.character.setEmote('');
            }
          }
        }
      }
    } else if (this.state === 'investigate') {
      speed = CONFIG.hunterWalk;
      if (!this.path || this.pathI >= this.path.length) {
        // reached the last known spot → search the nearby hiding places
        this.searchList = this.game.spots
          .filter(s => Math.hypot(s.x - a.pos.x, s.z - a.pos.z) < CONFIG.searchRadius)
          .sort((p, q) => Math.hypot(p.x - a.pos.x, p.z - a.pos.z) - Math.hypot(q.x - a.pos.x, q.z - a.pos.z))
          .slice(0, 3);
        if (this.searchList.length) {
          this.state = 'search';
          const s = this.searchList.shift();
          this.setPath(s.x, s.z);
          this.searchT = 0;
        } else {
          this.state = 'patrol';
          this.path = null;
        }
      }
    } else if (this.state === 'search') {
      speed = CONFIG.hunterWalk * 0.9;
      const next = this.searchList[0];
      if (next && (!this.path || this.pathI >= this.path.length)) {
        const d = Math.hypot(next.x - a.pos.x, next.z - a.pos.z);
        if (d < 2.3) {
          this.searchList.shift();
          this.game.openSpot(next, a);
          if (next.occupied) {
            this.state = 'patrol';
            this.path = null;
          } else {
            this.idleT = 0.5;
          }
        } else {
          this.setPath(next.x, next.z);
        }
      } else if (!this.path || this.pathI >= this.path.length) {
        this.state = 'patrol';
        this.path = null;
      }
    } else {
      // patrol — sweep the house and pry open hiding places on the way
      speed = CONFIG.hunterWalk * 0.85;
      if (this.idleT > 0) {
        this.idleT -= dt;
        speed = 0;
      } else if (!this.path || this.pathI >= this.path.length) {
        if (this.patrolSpot) {
          if (Math.hypot(this.patrolSpot.x - a.pos.x, this.patrolSpot.z - a.pos.z) < 3.4) {
            this.game.openSpot(this.patrolSpot);
          }
          this.patrolSpot = null;
          this.idleT = 0.45;
        } else if (Math.random() < 0.45) {
          const s = this.game.spots[Math.floor(Math.random() * this.game.spots.length)];
          this.patrolSpot = s;
          this.setPath(s.x, s.z);
          this.idleT = 0.35 + Math.random() * 0.5;
        } else {
          const pts = this.game.patrol;
          let pick = pts[Math.floor(Math.random() * pts.length)];
          for (let tries = 0; tries < 8; tries++) {
            const cand = pts[Math.floor(Math.random() * pts.length)];
            if (Math.hypot(cand.x - a.pos.x, cand.z - a.pos.z) > 12) { pick = cand; break; }
          }
          this.setPath(pick.x, pick.z);
          this.idleT = 0.35 + Math.random() * 0.6;
        }
        a.character.setEmote('');
      }
    }

    // ---- stamina
    if (sprint && speed > 0) {
      a.stamina = Math.max(0, a.stamina - CONFIG.staminaDrain * 0.7 * dt);
      a.sprinting = true;
    } else {
      a.stamina = Math.min(CONFIG.staminaMax, a.stamina + CONFIG.staminaRegen * dt);
      a.sprinting = false;
    }

    // ---- move
    const moved = this.followPath(dt, speed);
    a.moving = moved && speed > 0;

    // ---- stuck handling
    this.progressT += dt;
    if (this.progressT > 1.1) {
      const dx = a.pos.x - this.lastPos.x, dz = a.pos.z - this.lastPos.z;
      if (speed > 0 && Math.hypot(dx, dz) < 0.5) {
        this.path = null;
        this.pathI = 0;
        this.lastSeen = null;
        if (this.state === 'chase') this.state = 'investigate';
        if (this.state === 'search') this.state = 'patrol';
      }
      this.lastPos = { x: a.pos.x, z: a.pos.z };
      this.progressT = 0;
    }
  }

  followPath(dt, speed) {
    const a = this.actor;
    if (!this.path || this.pathI >= this.path.length || speed <= 0) return false;
    const wp = this.path[this.pathI];
    const dx = wp.x - a.pos.x, dz = wp.z - a.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.6) { this.pathI++; return true; }
    const desired = Math.atan2(dx, dz);
    a.yaw = turnToward(a.yaw, desired, dt * 9);
    this.game.moveActor(a, dx / d, dz / d, speed, dt);
    return true;
  }
}

// ---------------------------------------------------------------- hider
export class HiderAI {
  constructor(actor, game) {
    this.actor = actor;
    this.game = game;
    this.state = 'wander';
    this.path = null;
    this.pathI = 0;
    this.thinkT = Math.random() * 0.2;
    this.repathT = 0;
    this.idleT = 0;
    this.hideTarget = null;
    this.calmT = 0;
    this.burstT = 0;
    this.lastPos = { x: actor.pos.x, z: actor.pos.z };
    this.progressT = 0;
  }

  setPath(tx, tz) {
    this.path = findPath(this.game.nav, this.actor.pos.x, this.actor.pos.z, tx, tz);
    this.pathI = 0;
    this.progressT = 0;
  }

  update(dt) {
    const a = this.actor;
    if (a.caught) return;
    const hunter = this.game.hunter;
    const hd = hunter && !hunter.caught
      ? Math.hypot(hunter.pos.x - a.pos.x, hunter.pos.z - a.pos.z)
      : 999;
    const spotted = hunter && canSee(this.game, hunter, a);

    this.thinkT -= dt;

    // ---- hidden: stay put until it feels safe
    if (a.hidden) {
      a.moving = false;
      a.sprinting = false;
      a.character.setEmote('');
      if (hd > 24) this.calmT += dt; else this.calmT = 0;
      if (this.calmT > 7 && Math.random() < 0.02) {
        this.game.exitSpot(a);
        this.state = 'wander';
        this.path = null;
        this.calmT = 0;
      }
      return;
    }

    if (this.thinkT <= 0) {
      this.thinkT = 0.25;
      if (spotted || hd < 9) {
        // run!
        if (this.state !== 'flee') {
          this.state = 'flee';
          this.path = null;
          a.character.setEmote('!');
        }
        a.pose = 'stand';
        this.chooseFleeTarget();
      } else if (hd < 22) {
        if (this.state !== 'hide') {
          this.state = 'hide';
          this.hideTarget = freeSpot(this.game, a.pos.x, a.pos.z);
          if (this.hideTarget) this.setPath(this.hideTarget.x, this.hideTarget.z);
          else this.state = 'wander';
        }
        a.pose = 'crouch';
      } else if (this.state !== 'wander') {
        this.state = 'wander';
        this.path = null;
        a.pose = 'stand';
        a.character.setEmote('');
      }
    }

    let speed = CONFIG.hiderWalk;
    let sprint = false;

    if (this.state === 'flee') {
      speed = CONFIG.hiderSprint;
      sprint = true;
      this.repathT -= dt;
      if (this.repathT <= 0) {
        this.repathT = 0.7;
        this.chooseFleeTarget();
      }
      if (!this.path || this.pathI >= this.path.length) this.chooseFleeTarget();
    } else if (this.state === 'hide') {
      if (this.hideTarget && !this.hideTarget.occupied) {
        const d = Math.hypot(this.hideTarget.x - a.pos.x, this.hideTarget.z - a.pos.z);
        if (d < 1.5) {
          this.game.enterSpot(a, this.hideTarget);
          return;
        }
        if (!this.path || this.pathI >= this.path.length) {
          this.setPath(this.hideTarget.x, this.hideTarget.z);
        }
        speed = CONFIG.hiderWalk * 0.95;
      } else {
        this.state = 'wander';
        this.hideTarget = null;
      }
    } else {
      // wander, with occasional silly sprint bursts
      this.burstT -= dt;
      if (this.idleT > 0) {
        this.idleT -= dt;
        speed = 0;
      } else if (!this.path || this.pathI >= this.path.length) {
        const angle = Math.random() * TAU;
        const dist = 8 + Math.random() * 26;
        const tx = a.pos.x + Math.sin(angle) * dist;
        const tz = a.pos.z + Math.cos(angle) * dist;
        this.setPath(tx, tz);
        this.idleT = Math.random() < 0.35 ? 0.8 + Math.random() * 2 : 0;
        this.burstT = Math.random() < 0.4 ? 1.4 + Math.random() * 1.6 : 0;
      }
      if (this.burstT > 0) { speed = CONFIG.hiderSprint; sprint = true; }
      a.pose = 'stand';
    }

    if (sprint) {
      a.stamina = Math.max(0, a.stamina - CONFIG.staminaDrain * dt);
      a.sprinting = true;
      if (a.stamina <= 0) { sprint = false; speed = CONFIG.hiderWalk * 0.8; }
    } else {
      a.stamina = Math.min(CONFIG.staminaMax, a.stamina + CONFIG.staminaRegen * dt);
      a.sprinting = false;
    }
    if (a.pose !== 'stand') speed *= POSES[a.pose].speed;

    const moved = this.followPath(dt, speed);
    a.moving = moved && speed > 0;

    this.progressT += dt;
    if (this.progressT > 1.2) {
      const dx = a.pos.x - this.lastPos.x, dz = a.pos.z - this.lastPos.z;
      if (speed > 0 && Math.hypot(dx, dz) < 0.4) this.path = null;
      this.lastPos = { x: a.pos.x, z: a.pos.z };
      this.progressT = 0;
    }
  }

  chooseFleeTarget() {
    const a = this.actor;
    const hunter = this.game.hunter;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * TAU;
      const dist = 14 + Math.random() * 24;
      const tx = a.pos.x + Math.sin(angle) * dist;
      const tz = a.pos.z + Math.cos(angle) * dist;
      if (!this.game.nav.walkable(tx, tz)) continue;
      const hd = hunter ? Math.hypot(hunter.pos.x - tx, hunter.pos.z - tz) : 0;
      const score = hd + Math.random() * 6;
      if (score > bestScore) { bestScore = score; best = { x: tx, z: tz }; }
    }
    if (!best) {
      const angle = Math.random() * TAU;
      best = { x: a.pos.x + Math.sin(angle) * 10, z: a.pos.z + Math.cos(angle) * 10 };
    }
    this.setPath(best.x, best.z);
  }

  followPath(dt, speed) {
    const a = this.actor;
    if (!this.path || this.pathI >= this.path.length || speed <= 0) return false;
    const wp = this.path[this.pathI];
    const dx = wp.x - a.pos.x, dz = wp.z - a.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.55) { this.pathI++; return true; }
    const desired = Math.atan2(dx, dz);
    a.yaw = turnToward(a.yaw, desired, dt * 10);
    this.game.moveActor(a, dx / d, dz / d, speed, dt);
    return true;
  }
}
