// Collision, ground support and line-of-sight helpers.
// Everything is axis-aligned boxes, which keeps the huge map cheap to query.

export class World {
  constructor() {
    this.colliders = []; // { minX, minY, minZ, maxX, maxY, maxZ, tag }
    this.platforms = []; // { x1, z1, x2, z2, y }
    this.ladders = [];   // { x1, z1, x2, z2, top }
  }

  addCollider(minX, minY, minZ, maxX, maxY, maxZ, tag = 'solid') {
    this.colliders.push({ minX, minY, minZ, maxX, maxY, maxZ, tag });
  }

  addBox(cx, cy, cz, w, h, d, tag = 'solid') {
    this.addCollider(cx - w / 2, cy - h / 2, cz - d / 2, cx + w / 2, cy + h / 2, cz + d / 2, tag);
  }

  addPlatform(x1, z1, x2, z2, y) {
    this.platforms.push({
      x1: Math.min(x1, x2), z1: Math.min(z1, z2),
      x2: Math.max(x1, x2), z2: Math.max(z1, z2), y,
    });
  }

  addLadder(x1, z1, x2, z2, top) {
    this.ladders.push({
      x1: Math.min(x1, x2), z1: Math.min(z1, z2),
      x2: Math.max(x1, x2), z2: Math.max(z1, z2), top,
    });
  }
}

/** Push a vertical capsule (circle on XZ, height h) out of every solid box it overlaps. */
export function collideCircle(world, p, r, h) {
  let hit = false;
  const y0 = p.y + 0.03;
  const y1 = p.y + h;
  for (const c of world.colliders) {
    if (c.maxY <= y0 || c.minY >= y1) continue;
    const cx = Math.max(c.minX, Math.min(p.x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
    const dx = p.x - cx;
    const dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r * r) continue;

    if (d2 > 1e-7) {
      const d = Math.sqrt(d2);
      const push = r - d + 0.001;
      p.x += (dx / d) * push;
      p.z += (dz / d) * push;
    } else {
      // centre is inside the box — leave through the nearest face
      const dl = p.x - c.minX, dr = c.maxX - p.x;
      const db = p.z - c.minZ, df = c.maxZ - p.z;
      const m = Math.min(dl, dr, db, df);
      if (m === dl) p.x = c.minX - r;
      else if (m === dr) p.x = c.maxX + r;
      else if (m === db) p.z = c.minZ - r;
      else p.z = c.maxZ + r;
    }
    hit = true;
  }
  return hit;
}

/** Highest platform under (x, z) that the actor can stand on from height y. */
export function groundHeight(world, x, z, y) {
  let best = 0;
  for (const p of world.platforms) {
    if (x < p.x1 || x > p.x2 || z < p.z1 || z > p.z2) continue;
    if (p.y <= y + 0.45 && p.y > best) best = p.y;
  }
  return best;
}

/** Ladder the point is standing in, if any. */
export function ladderAt(world, x, z, y) {
  for (const l of world.ladders) {
    if (x < l.x1 || x > l.x2 || z < l.z1 || z > l.z2) continue;
    if (y > l.top + 0.2) continue;
    return l;
  }
  return null;
}

function segmentBox(ax, ay, az, bx, by, bz, c) {
  // slab test, returns entry t in [0,1] or Infinity
  let tmin = 0, tmax = 1;
  const d = [bx - ax, by - ay, bz - az];
  const o = [ax, ay, az];
  const lo = [c.minX, c.minY, c.minZ];
  const hi = [c.maxX, c.maxY, c.maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return Infinity;
    } else {
      let t1 = (lo[i] - o[i]) / d[i];
      let t2 = (hi[i] - o[i]) / d[i];
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

/** True when a sight line is cut by something tall enough to matter. */
export function lineBlocked(world, ax, ay, az, bx, by, bz) {
  for (const c of world.colliders) {
    if (c.maxY < 1.1) continue;               // low furniture never blocks sight
    if (c.minY > Math.min(ay, by) + 1.4) continue;
    if (segmentBox(ax, ay, az, bx, by, bz, c) < Infinity) return true;
  }
  return false;
}

/** Nearest hit distance along a segment against solid boxes (used for the camera). */
export function rayHit(world, ax, ay, az, bx, by, bz) {
  let best = Infinity;
  for (const c of world.colliders) {
    const t = segmentBox(ax, ay, az, bx, by, bz, c);
    if (t < best) best = t;
  }
  return best;
}
