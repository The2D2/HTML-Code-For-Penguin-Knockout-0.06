// The manor: a big ring-corridor house with nine rooms, a walled garden,
// and every kind of hiding place the game supports.
import * as THREE from 'three';
import { tex } from './textures.js';

export function buildMap(scene, world) {
  const spots = [];
  const patrol = [];
  const hiderSpawns = [];
  const animated = [];

  // ---------- materials ----------
  const matCache = new Map();
  const cached = (key, make) => {
    if (!matCache.has(key)) matCache.set(key, make());
    return matCache.get(key);
  };

  const wallMat = (len, h) => cached(`wall${Math.round(len / 2.4)}x${Math.round(h / 4.2)}`, () =>
    new THREE.MeshStandardMaterial({ map: tex.wallpaper(Math.max(1, Math.round(len / 2.4)), Math.max(1, Math.round(h / 4.2))), roughness: 0.95 })
  );
  const floorMat = (kind, w, d) => cached(`floor${kind}${Math.round(w)}x${Math.round(d)}`, () => {
    let map;
    if (kind === 'checker') map = tex.checker(Math.max(1, w / 2), Math.max(1, d / 2));
    else if (kind === 'wood') map = tex.wood(Math.max(1, w / 4), Math.max(1, d / 4));
    else if (kind === 'tile') map = tex.tile(Math.max(1, w / 2), Math.max(1, d / 2));
    else if (kind === 'stone') map = tex.stone(Math.max(1, w / 4), Math.max(1, d / 4));
    else map = tex.grass(Math.max(1, w / 4), Math.max(1, d / 4));
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92 });
  });

  const matWood = new THREE.MeshStandardMaterial({ color: 0x7a4f30, roughness: 0.75 });
  const matDarkWood = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.8 });
  const matCabinet = new THREE.MeshStandardMaterial({ color: 0x5d3d28, roughness: 0.7 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x8f9ba1, roughness: 0.45, metalness: 0.55 });
  const matFabric = new THREE.MeshStandardMaterial({ color: 0x3f6f78, roughness: 0.95 });
  const matFabric2 = new THREE.MeshStandardMaterial({ color: 0x8a5f52, roughness: 0.95 });
  const matStone = new THREE.MeshStandardMaterial({ map: tex.stone(2, 2), roughness: 0.95 });
  const matHedge = new THREE.MeshStandardMaterial({ map: tex.leaves(2, 2), roughness: 1 });
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4430, roughness: 0.9 });
  const matWater = new THREE.MeshStandardMaterial({ color: 0x4a8fa8, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x101a1e, roughness: 0.9 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.8 });

  // ---------- primitive helpers ----------
  function mesh(geo, mat, x, y, z, yaw = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  function colliderRot(x, y, z, w, h, d, yaw = 0, tag = 'solid') {
    const c = Math.abs(Math.cos(yaw));
    const s = Math.abs(Math.sin(yaw));
    const ex = (w * c + d * s) / 2;
    const ez = (w * s + d * c) / 2;
    world.addCollider(x - ex, y - h / 2, z - ez, x + ex, y + h / 2, z + ez, tag);
  }

  function block(w, h, d, x, y, z, mat, yaw = 0, collide = true, tag = 'solid') {
    const m = mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, yaw);
    if (collide) colliderRot(x, y, z, w, h, d, yaw, tag);
    return m;
  }

  function floorRect(x1, z1, x2, z2, kind) {
    const w = x2 - x1, d = z2 - z1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat(kind, w, d));
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // ---------- walls ----------
  function wallBox(cx, cz, w, d, h, mat, skirtOn = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, h / 2, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    world.addBox(cx, h / 2, cz, w, h, d, 'wall');
    if (skirtOn) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.22, d + 0.04), matDarkWood);
      skirt.position.set(cx, 0.11, cz);
      scene.add(skirt);
    }
  }

  function segmentsWithGaps(start, end, gaps) {
    const sorted = [...gaps].sort((a, b) => a.at - b.at);
    const out = [];
    let cur = start;
    for (const g of sorted) {
      const a = g.at - g.w / 2;
      const b = g.at + g.w / 2;
      if (a > cur) out.push([cur, a]);
      cur = Math.max(cur, b);
    }
    if (cur < end) out.push([cur, end]);
    return out;
  }

  function doorFrame(along, at, w, h, isX) {
    const postW = 0.18, postD = 0.62;
    for (const side of [-1, 1]) {
      if (isX) {
        block(postW, h, postD, at + side * (w / 2 + postW / 2), h / 2, along, matDarkWood, 0, false);
      } else {
        block(postD, h, postW, along, h / 2, at + side * (w / 2 + postW / 2), matDarkWood, 0, false);
      }
    }
    // lintel
    if (isX) block(w + postW * 2, 0.24, postD, at, h - 0.1, along, matDarkWood, 0, false);
    else block(postD, 0.24, w + postW * 2, along, h - 0.1, at, matDarkWood, 0, false);
  }

  /** Wall running along X at fixed z. gaps: [{at, w}] */
  function wallX(z, x1, x2, gaps = [], h = 4.2, mat = null) {
    const m = mat || null;
    for (const [a, b] of segmentsWithGaps(x1, x2, gaps)) {
      wallBox((a + b) / 2, z, b - a, 0.4, h, m || wallMat(b - a, h), !m);
    }
    if (!m) for (const g of gaps) doorFrame(z, g.at, g.w, h, true);
  }

  /** Wall running along Z at fixed x. */
  function wallZ(x, z1, z2, gaps = [], h = 4.2, mat = null) {
    const m = mat || null;
    for (const [a, b] of segmentsWithGaps(z1, z2, gaps)) {
      wallBox(x, (a + b) / 2, 0.4, b - a, h, m || wallMat(b - a, h), !m);
    }
    if (!m) for (const g of gaps) doorFrame(x, g.at, g.w, h, false);
  }

  // ---------- hiding spot registry ----------
  function spot(type, name, x, z, yaw, pose = 'crouch') {
    const s = { id: spots.length, type, name, x, z, yaw, pose, occupied: null, openT: 0, doors: [] };
    spots.push(s);
    return s;
  }

  // ---------- furniture ----------
  function addCabinet(x, z, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.0, 0.62), matCabinet);
    body.position.y = 1.0;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.13, 0.1, 0.7), matDarkWood);
    trim.position.y = 2.03;
    g.add(trim);
    const s = spot('cabinet', name, x, z, yaw, 'bundle');
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(side * 0.52, 0, 0.32);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.74, 0.05), matCabinet);
      panel.position.set(-side * 0.25, 1.02, 0);
      panel.castShadow = true;
      hinge.add(panel);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), matMetal);
      knob.position.set(-side * 0.44, 1.02, 0.05);
      hinge.add(knob);
      g.add(hinge);
      s.doors.push({ hinge, side });
    }
    colliderRot(x, 1.0, z, 1.05, 2.0, 0.62, yaw, 'cabinet');
    return s;
  }

  function addTable(x, z, w, d, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), matWood);
    top.position.y = 1.05;
    top.castShadow = true; top.receiveShadow = true;
    g.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.98, 0.14), matDarkWood);
      leg.position.set(sx * (w / 2 - 0.25), 0.49, sz * (d / 2 - 0.22));
      leg.castShadow = true;
      g.add(leg);
    }
    colliderRot(x, 1.05, z, w, 0.14, d, yaw, 'table');
    const s = spot('table', name, x, z, yaw, 'crouch');
    s.hideY = 0;
    return s;
  }

  function addBed(x, z, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 1.5), matDarkWood);
    frame.position.y = 0.42;
    frame.castShadow = true;
    g.add(frame);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.26, 1.4), matWhite);
    mattress.position.y = 0.7;
    mattress.castShadow = true; mattress.receiveShadow = true;
    g.add(mattress);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.9), matWhite);
    pillow.position.set(-0.6, 0.9, 0);
    g.add(pillow);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 1.42), matFabric);
    blanket.position.set(0.35, 0.87, 0);
    g.add(blanket);
    colliderRot(x, 0.55, z, 2.1, 0.9, 1.5, yaw, 'bed');
    const s = spot('bed', name, x, z, yaw, 'lay');
    return s;
  }

  function addShelf(x, z, w, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 2.6, 0.45), matDarkWood);
    body.position.y = 1.3;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const booksMat = new THREE.MeshStandardMaterial({ map: tex.books(Math.max(1, Math.round(w)), 1), roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.42, 0.1), matWood);
      row.position.set(0, 0.45 + i * 0.58, 0.2);
      g.add(row);
      const shelfBooks = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.38, 0.14), booksMat);
      shelfBooks.position.set(0, 0.45 + i * 0.58 + 0.21, 0.24);
      g.add(shelfBooks);
    }
    colliderRot(x, 1.3, z, w, 2.6, 0.45, yaw, 'shelf');
    return name ? spot('shelf', name, x, z, yaw, 'bundle') : null;
  }

  function addCrevice(x, z, yaw, name, pillarW = 1.1) {
    // two blocks with a narrow slot between them
    const gap = 0.95;
    const off = gap / 2 + pillarW / 2;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ax = x + c * off, az = z - s * off;
    const bx = x - c * off, bz = z + s * off;
    for (const [px, pz] of [[ax, az], [bx, bz]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(pillarW, 4.2, 0.9), matStone);
      m.position.set(px, 2.1, pz);
      m.rotation.y = yaw;
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
      colliderRot(px, 2.1, pz, pillarW, 4.2, 0.9, yaw, 'pillar');
    }
    return spot('crevice', name, x, z, yaw, 'bundle');
  }

  function addNiche(x, z, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    // recessed dark alcove against the wall (local -z is the wall side)
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 0.08), matDark);
    back.position.set(0, 1.05, -0.38);
    g.add(back);
    const frameMat = matDarkWood;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.55), frameMat);
      post.position.set(side * 0.82, 1.1, -0.16);
      g.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 0.55), frameMat);
    lintel.position.set(0, 2.2, -0.16);
    g.add(lintel);
    return spot('niche', name, x, z, yaw, 'star');
  }

  function addBush(x, z, name, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    for (let i = 0; i < 4; i++) {
      const r = (0.5 + Math.random() * 0.35) * scale;
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), matHedge);
      b.position.set((Math.random() - 0.5) * 0.9 * scale, 0.45 * scale + Math.random() * 0.5 * scale, (Math.random() - 0.5) * 0.9 * scale);
      b.castShadow = true;
      g.add(b);
    }
    world.addBox(x, 0.6 * scale, z, 1.5 * scale, 1.2 * scale, 1.5 * scale, 'bush');
    return name ? spot('bush', name, x, z, 0, 'bundle') : null;
  }

  function addLocker(x, z, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.55), matMetal);
    body.position.y = 1.05;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    for (let i = 0; i < 5; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.02), matDark);
      vent.position.set(0, 1.75 - i * 0.08, 0.29);
      g.add(vent);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), matDark);
    handle.position.set(0.35, 1.05, 0.3);
    g.add(handle);
    colliderRot(x, 1.05, z, 1.0, 2.1, 0.55, yaw, 'locker');
    return spot('locker', name, x, z, yaw, 'bundle');
  }

  function addSofa(x, z, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.0), matFabric);
    base.position.y = 0.35;
    base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 0.25), matFabric2);
    back.position.set(0, 0.8, -0.38);
    back.castShadow = true;
    g.add(back);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.55, 1.0), matFabric2);
      arm.position.set(side * 1.18, 0.62, 0);
      g.add(arm);
    }
    colliderRot(x, 0.5, z, 2.6, 1.0, 1.0, yaw, 'sofa');
    const s = spot('crevice', name, x, z, yaw, 'crouch');
    return s;
  }

  function addTub(x, z, yaw, name) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    const outer = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 0.85), matWhite);
    outer.position.y = 0.42;
    outer.castShadow = true; outer.receiveShadow = true;
    g.add(outer);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.5, 0.62), matWater);
    inner.position.y = 0.72;
    g.add(inner);
    colliderRot(x, 0.42, z, 1.7, 0.85, 0.85, yaw, 'tub');
    return spot('tub', name, x, z, yaw, 'lay');
  }

  function addCoatRack(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 8), matWood);
    pole.position.y = 0.95;
    pole.castShadow = true;
    g.add(pole);
    for (let i = 0; i < 6; i++) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 5, 10, Math.PI * 0.9), matWood);
      hook.position.set(Math.cos(i * 1.05) * 0.12, 1.75, Math.sin(i * 1.05) * 0.12);
      hook.rotation.y = i * 1.05;
      hook.rotation.z = Math.PI / 2;
      g.add(hook);
    }
    world.addBox(x, 0.95, z, 0.35, 1.9, 0.35, 'rack');
  }

  function addBalls(x, z) {
    const colours = [0x6fbf4a, 0x1fa88a, 0xd9534f, 0xe8c14a];
    colours.forEach((c, i) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }));
      b.position.set(x + Math.cos(i * 2.1) * 0.8, 0.17, z + Math.sin(i * 2.1) * 0.8);
      b.castShadow = true;
      scene.add(b);
    });
  }

  function addPlant(x, z, scale = 1) {
    const pot = mesh(new THREE.CylinderGeometry(0.28 * scale, 0.22 * scale, 0.45 * scale, 10), matFabric2, x, 0.22 * scale, z);
    pot.castShadow = true;
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.19 * scale, 8, 6), matHedge);
      leaf.position.set(x + (Math.random() - 0.5) * 0.4, 0.55 * scale + Math.random() * 0.45, z + (Math.random() - 0.5) * 0.4);
      leaf.scale.set(1, 1.6, 0.7);
      scene.add(leaf);
    }
    world.addBox(x, 0.3, z, 0.5 * scale, 0.6 * scale, 0.5 * scale, 'plant');
  }

  function addTree(x, z) {
    const trunk = mesh(new THREE.CylinderGeometry(0.28, 0.38, 3.4, 8), matTrunk, x, 1.7, z);
    trunk.castShadow = true;
    for (let i = 0; i < 4; i++) {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.15 + Math.random() * 0.5, 10, 8), matHedge);
      crown.position.set(x + (Math.random() - 0.5) * 1.6, 3.6 + Math.random() * 1.1, z + (Math.random() - 0.5) * 1.6);
      crown.castShadow = true;
      scene.add(crown);
    }
    world.addBox(x, 1.7, z, 0.8, 3.4, 0.8, 'tree');
  }

  function addRug(x, z, w, d, yaw = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ map: tex.rug(Math.max(1, w / 3), Math.max(1, d / 3)), roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = yaw;
    m.position.set(x, 0.012, z);
    m.receiveShadow = true;
    scene.add(m);
  }

  // climbing trellis + platform on top
  function addClimb(x, z, yaw, topY, plat, label) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    for (let i = 0; i < 9; i++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.07), matWood);
      rung.position.set(0, 0.35 + i * topY / 9, 0);
      rung.castShadow = true;
      g.add(rung);
    }
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, topY, 0.08), matWood);
      rail.position.set(side * 0.62, topY / 2, 0);
      g.add(rail);
    }
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), matHedge);
      leaf.position.set((Math.random() - 0.5) * 1.2, Math.random() * topY, 0.1);
      g.add(leaf);
    }
    world.addLadder(x - 0.9, z - 0.9, x + 0.9, z + 0.9, topY);
    {
      const cx = (plat.x1 + plat.x2) / 2;
      const cz = (plat.z1 + plat.z2) / 2;
      const dx = cx - x, dz = cz - z;
      const dl = Math.hypot(dx, dz) || 1;
      world.ladders[world.ladders.length - 1].dir = { x: dx / dl, z: dz / dl };
    }

    // platform + railing
    const w = plat.x2 - plat.x1, d = plat.z2 - plat.z1;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), matWood);
    deck.position.set((plat.x1 + plat.x2) / 2, topY, (plat.z1 + plat.z2) / 2);
    deck.castShadow = true; deck.receiveShadow = true;
    scene.add(deck);
    world.addPlatform(plat.x1, plat.z1, plat.x2, plat.z2, topY + 0.09);
    // rails around the deck, except on the edge where you climb up
    const railH = 0.95;
    const railY = topY + railH / 2 + 0.09;
    const edges = [
      [plat.x1, plat.z1, plat.x2, plat.z1],
      [plat.x1, plat.z2, plat.x2, plat.z2],
      [plat.x1, plat.z1, plat.x1, plat.z2],
      [plat.x2, plat.z1, plat.x2, plat.z2],
    ];
    let openEdge = 0;
    let bestD = Infinity;
    edges.forEach(([ax, az, bx, bz], i) => {
      const d = Math.hypot((ax + bx) / 2 - x, (az + bz) / 2 - z);
      if (d < bestD) { bestD = d; openEdge = i; }
    });
    edges.forEach(([ax, az, bx, bz], i) => {
      if (i === openEdge) return;
      const len = Math.hypot(bx - ax, bz - az);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, railH, 0.1), matDarkWood);
      rail.position.set((ax + bx) / 2, railY, (az + bz) / 2);
      rail.rotation.y = Math.abs(bx - ax) > Math.abs(bz - az) ? 0 : Math.PI / 2;
      scene.add(rail);
      world.addBox((ax + bx) / 2, railY, (az + bz) / 2, Math.abs(bx - ax) || 0.1, railH, Math.abs(bz - az) || 0.1, 'rail');
    });
  }

  // ---------- floor plan ----------
  // hall + ring corridor
  floorRect(-16, -16, 16, 16, 'checker');
  floorRect(-52, -24, 52, -16, 'checker');
  floorRect(-52, 16, 52, 24, 'checker');
  floorRect(-24, -16, -16, 16, 'checker');
  floorRect(16, -16, 24, 16, 'checker');
  addRug(0, 0, 10, 8);

  // outer rooms floors
  floorRect(-52, -46, -21, -24, 'wood');    // library
  floorRect(-21, -46, 19, -24, 'tile');     // kitchen
  floorRect(19, -46, 52, -24, 'stone');     // storage
  floorRect(-52, 24, -21, 46, 'wood');      // bedroom
  floorRect(-21, 24, 19, 46, 'tile');       // laundry
  floorRect(19, 24, 52, 46, 'wood');        // games room
  floorRect(-52, -16, -24, 16, 'wood');     // lounge
  floorRect(24, -16, 52, 16, 'stone');      // greenhouse
  floorRect(-52, 46, 52, 74, 'grass');      // garden

  // walls
  wallX(-46, -52, 52, [], 5);                       // outer north
  wallX(46, -52, 52, [{ at: -37, w: 4 }, { at: 0, w: 4 }, { at: 37, w: 4 }], 5); // outer south + garden doors
  wallZ(-52, -46, 46, [], 5);
  wallZ(52, -46, 46, [], 5);
  wallZ(-52, 46, 74, [], 2.5, matStone);            // garden walls
  wallZ(52, 46, 74, [], 2.5, matStone);
  wallX(74, -52, 52, [], 2.5, matStone);

  wallX(-24, -52, 52, [{ at: -37, w: 3.4 }, { at: -8, w: 3.4 }, { at: 8, w: 3.4 }, { at: 36, w: 3.4 }]);
  wallX(24, -52, 52, [{ at: -37, w: 3.4 }, { at: -6, w: 3.4 }, { at: 8, w: 3.4 }, { at: 36, w: 3.4 }]);
  wallZ(-24, -16, 16, [{ at: 0, w: 3.4 }]);         // lounge
  wallZ(24, -16, 16, [{ at: 0, w: 3.4 }]);          // greenhouse
  wallZ(-16, -16, 16, [{ at: 0, w: 6 }]);           // hall west arch
  wallZ(16, -16, 16, [{ at: 0, w: 6 }]);            // hall east arch
  wallX(-16, -16, 16, [{ at: 0, w: 6 }]);           // hall north arch
  wallX(16, -16, 16, [{ at: 0, w: 6 }]);            // hall south arch
  wallZ(-21, -46, -24, []);                         // library | kitchen
  wallZ(19, -46, -24, []);                          // kitchen | storage
  wallZ(-21, 24, 46, []);                           // bedroom | laundry
  wallZ(19, 24, 46, []);                            // laundry | games

  // garden inner hedges (maze-ish)
  wallX(58, -46, -14, [{ at: -30, w: 3 }], 2.2, matHedge);
  wallX(58, 14, 28, [{ at: 22, w: 3 }], 2.2, matHedge);
  wallZ(-14, 58, 70, [], 2.2, matHedge);
  wallZ(14, 58, 70, [], 2.2, matHedge);
  wallX(66, -34, -6, [{ at: -20, w: 3 }], 2.2, matHedge);
  wallX(66, 6, 34, [{ at: 20, w: 3 }], 2.2, matHedge);

  // ---------- grand hall ----------
  addTable(-7.5, -6, 6, 1.5, 0, 'Hall table');
  addTable(7.5, -6, 6, 1.5, 0, 'Hall table');
  addTable(0, 7, 6, 1.5, Math.PI / 2, 'Long table');
  addCabinet(-6.5, -14.4, 0, 'Hall cabinet');
  addCoatRack(-13.2, -13.2);
  addBalls(-3, 10.5);
  addCrevice(-14.9, 4.5, Math.PI / 2, 'Hall crevasse', 1.2);
  addNiche(8, -15.1, 0, 'Wall niche');
  for (const [x, z] of [[-13, -2], [13, -2], [-13, 10], [13, 10]]) addPlant(x, z, 1.1);
  patrol.push({ x: 0, z: 0 }, { x: -11, z: 11 }, { x: 11, z: -11 }, { x: 11, z: 11 }, { x: -11, z: -11 });

  // ---------- library ----------
  addShelf(-48.5, -45.2, 4.4, 0, null);
  addShelf(-42.5, -45.2, 4.4, 0, null);
  addShelf(-30.5, -45.2, 4.4, 0, null);
  addShelf(-23.2, -42, 5, Math.PI / 2, null);
  addTable(-40, -34, 3.2, 1.4, 0, 'Reading table');
  addTable(-31, -39, 3.2, 1.4, 0, 'Reading table');
  addCabinet(-24.4, -29, Math.PI / 2, 'Library cabinet');
  addCrevice(-36.5, -44.6, 0, 'Shelf crevasse', 1.4);
  addRug(-37, -36, 9, 7);
  addPlant(-49, -26);
  patrol.push({ x: -37, z: -36 });
  hiderSpawns.push({ x: -37, z: -34 });

  // ---------- kitchen ----------
  block(16, 0.95, 1.0, -9, 0.47, -45, matWhite, 0, true, 'counter');
  block(8, 0.95, 1.0, 12, 0.47, -45, matWhite, 0, true, 'counter');
  addTable(0, -34, 4.4, 1.6, 0, 'Kitchen island');
  addCabinet(-19.2, -41, Math.PI / 2, 'Pantry cabinet');
  addCabinet(16.8, -30, -Math.PI / 2, 'Kitchen cabinet');
  addCabinet(-19.2, -28, Math.PI / 2, 'Kitchen cabinet');
  addCrevice(8.5, -39, Math.PI / 2, 'Counter crevasse', 1.3);
  block(1.2, 1.6, 0.8, -15, 0.8, -36, matMetal, 0, true, 'fridge');
  patrol.push({ x: 0, z: -35 });
  hiderSpawns.push({ x: 0, z: -36 });

  // ---------- storage ----------
  block(2.2, 1.1, 2.2, 24, 0.55, -40, matWood, 0.3, true, 'crate');
  block(1.8, 1.0, 1.8, 24.4, 1.6, -40.2, matWood, -0.4, true, 'crate');
  addShelf(31, -44.8, 4.4, 0, null);
  addShelf(38, -44.8, 4.4, 0, null);
  addLocker(22.4, -30, Math.PI / 2, 'Storage locker');
  addCrevice(35, -40, 0, 'Crate crevasse', 1.5);
  addClimb(41, -42, Math.PI / 2, 3.1, { x1: 41, z1: -45.5, x2: 51, z2: -37 }, 'loft');
  block(1.4, 0.8, 1.4, 44, 0.4, -44, matWood, 0, true, 'crate');
  patrol.push({ x: 33, z: -36 }, { x: 44, z: -41 });
  hiderSpawns.push({ x: 36, z: -37 });

  // ---------- bedroom ----------
  addBed(-46, 30, 0, 'Bed');
  addBed(-46, 39, 0, 'Bed');
  addCabinet(-22.4, 29, -Math.PI / 2, 'Wardrobe');
  addCabinet(-22.4, 40, -Math.PI / 2, 'Wardrobe');
  block(0.9, 0.6, 0.9, -42, 0.3, 34.5, matDarkWood, 0, true, 'nightstand');
  addRug(-40, 34, 9, 8);
  addPlant(-49, 43);
  patrol.push({ x: -40, z: 35 });
  hiderSpawns.push({ x: -41, z: 35 });

  // ---------- laundry / bath ----------
  addTub(-15, 28, 0, 'Bathtub');
  addCabinet(-19.2, 43, Math.PI / 2, 'Laundry cabinet');
  addCabinet(5, 44.6, Math.PI, 'Laundry cabinet');
  addLocker(11, 44.2, Math.PI, 'Laundry locker');
  addCrevice(-4, 40, Math.PI / 2, 'Washer crevasse', 1.2);
  block(1.1, 1.1, 1.1, -8, 0.55, 43, matMetal, 0, true, 'washer');
  block(1.1, 1.1, 1.1, 0, 0.55, 43, matMetal, 0, true, 'washer');
  patrol.push({ x: 0, z: 35 });
  hiderSpawns.push({ x: 2, z: 35 });

  // ---------- games room ----------
  addTable(35, 34, 4.4, 2.2, 0, 'Pool table');
  addSofa(45, 29, -Math.PI / 2, 'Behind the sofa');
  addCabinet(22.4, 42, Math.PI / 2, 'Games cabinet');
  addShelf(30, 45, 4.2, Math.PI, null);
  block(1.2, 0.75, 1.2, 47, 0.37, 43, matWood, 0, true, 'table');
  patrol.push({ x: 35, z: 35 });
  hiderSpawns.push({ x: 34, z: 36 });

  // ---------- lounge ----------
  addSofa(-42, -8, 0, 'Behind the sofa');
  addSofa(-33, 8, Math.PI, 'Behind the sofa');
  addTable(-38, 0, 2.6, 1.4, 0, 'Coffee table');
  addCabinet(-26, 12, Math.PI / 2, 'Lounge cabinet');
  addNiche(-51.1, 0, Math.PI / 2, 'Lounge niche');
  addCrevice(-49.5, -12, 0, 'Lounge crevasse', 1.2);
  addRug(-40, 0, 8, 9);
  addPlant(-26.5, -13);
  patrol.push({ x: -40, z: 0 });
  hiderSpawns.push({ x: -38, z: 4 });

  // ---------- greenhouse ----------
  addBush(28, -10, 'Planter bush', 1.1);
  addBush(45, 8, 'Planter bush', 1.1);
  addBush(30, 10, 'Planter bush', 1.0);
  addClimb(43, 0, Math.PI / 2, 3.1, { x1: 43, z1: -14, x2: 51, z2: 14 }, 'catwalk');
  addPlant(27, 3, 1.3);
  addPlant(37, -12, 1.2);
  addTable(36, 4, 2.6, 1.2, 0, 'Potting table');
  patrol.push({ x: 36, z: 0 }, { x: 45, z: -10 });
  hiderSpawns.push({ x: 36, z: -6 });

  // ---------- garden ----------
  addTree(-44, 52);
  addTree(44, 54);
  addTree(-24, 70);
  addTree(28, 70);
  addBush(-30, 62, 'Garden hedge');
  addBush(-20, 63, 'Garden hedge');
  addBush(20, 62, 'Garden hedge');
  addBush(30, 63, 'Garden hedge');
  addBush(-6, 52, 'Garden hedge');
  addBush(6, 52, 'Garden hedge');

  // fountain
  const basin = mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.8, 20), matStone, 0, 0.4, 62);
  basin.castShadow = true;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.06, 20), matWater);
  water.position.set(0, 0.8, 62);
  scene.add(water);
  mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 12), matStone, 0, 1.6, 62);
  world.addBox(0, 0.5, 62, 4.8, 1.0, 4.8, 'fountain');

  // shed
  wallX(50, 30, 46, [{ at: 38, w: 3 }], 2.8, matWood);
  wallZ(30, 50, 62, [], 2.8, matWood);
  wallZ(46, 50, 62, [], 2.8, matWood);
  wallX(62, 30, 46, [], 2.8, matWood);
  floorRect(30, 50, 46, 62, 'wood');
  const roof = mesh(new THREE.BoxGeometry(17, 0.3, 13), matDarkWood, 38, 2.95, 56);
  roof.castShadow = true;
  addCabinet(32, 58, Math.PI / 2, 'Shed cabinet');
  addTable(39, 55, 2.6, 1.4, 0, 'Shed bench');
  patrol.push({ x: 38, z: 56 });

  // pergola climb
  addClimb(-40, 68, 0, 3.0, { x1: -48, z1: 60, x2: -32, z2: 68 }, 'pergola');
  addBush(-46, 72, 'Garden hedge');
  patrol.push({ x: 0, z: 62 }, { x: -40, z: 64 }, { x: 40, z: 64 });

  // ---------- corridor dressing ----------
  addCrevice(-30, -20, 0, 'Corridor crevasse', 1.2);
  addCrevice(30, 20, 0, 'Corridor crevasse', 1.2);
  addCabinet(-50.6, 20, 0, 'Corridor cabinet');
  addCabinet(50.6, -20, Math.PI, 'Corridor cabinet');
  addPlant(-26, -20); addPlant(26, 20); addPlant(-26, 20); addPlant(26, -20);
  patrol.push({ x: 0, z: -20 }, { x: -40, z: -20 }, { x: 40, z: -20 }, { x: 0, z: 20 }, { x: -40, z: 20 }, { x: 40, z: 20 }, { x: -20, z: 0 }, { x: 20, z: 0 });

  // decorative wall silhouettes, like the reference photo
  const silhTex = makeSilhouette();
  const silhMat = new THREE.MeshBasicMaterial({ map: silhTex, transparent: true, opacity: 0.5, depthWrite: false });
  for (const [x, z, yaw] of [[-9, -15.75, 0], [9, 15.75, Math.PI], [-15.75, -8, Math.PI / 2], [15.75, 8, -Math.PI / 2]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), silhMat);
    p.position.set(x, 1.9, z);
    p.rotation.y = yaw;
    scene.add(p);
  }

  function makeSilhouette() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(38,72,86,0.85)';
    ctx.beginPath();
    ctx.arc(128, 62, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(128, 150, 40, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(38,72,86,0.85)';
    ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(92, 120); ctx.lineTo(34, 96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(164, 120); ctx.lineTo(222, 96); ctx.stroke();
    ctx.lineWidth = 30;
    ctx.beginPath(); ctx.moveTo(112, 200); ctx.lineTo(88, 244); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(144, 200); ctx.lineTo(168, 244); ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  return {
    spots,
    patrol,
    hiderSpawns,
    hunterSpawn: { x: 0, z: 12, yaw: Math.PI },
    bounds: { x1: -52, z1: -46, x2: 52, z2: 74 },
    animated,
    /** door sway for searched cabinets */
    update(dt) {
      for (const s of spots) {
        if (s.openT > 0) {
          s.openT = Math.max(0, s.openT - dt);
          const open = Math.min(1, (1 - s.openT / 0.9)) * 1.5;
          const shut = Math.min(1, s.openT / 0.35);
          const ang = Math.min(open, shut) * 1.15;
          for (const d of s.doors) d.hinge.rotation.y = d.side * ang;
        }
      }
    },
    openSpot(s) {
      s.openT = 0.9;
    },
  };
}
