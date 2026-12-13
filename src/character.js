// The white, smooth, smiley blob every player uses — plus poses, knife and emotes.
import * as THREE from 'three';

const POSES_VISUAL = {
  stand:  { scaleY: 1.00, scaleXZ: 1.00, y: 0.00, rotX: 0, armL: [0.10, 0.16], armR: [0.10, -0.16], legL: [0, 0.04], legR: [0, -0.04] },
  crouch: { scaleY: 0.58, scaleXZ: 1.12, y: 0.00, rotX: 0.06, armL: [-0.30, 0.48], armR: [-0.30, -0.48], legL: [0.30, 0.10], legR: [0.30, -0.10] },
  star:   { scaleY: 1.00, scaleXZ: 1.00, y: 0.00, rotX: 0, armL: [0, 1.55], armR: [0, -1.55], legL: [0, 0.55], legR: [0, -0.55] },
  lay:    { scaleY: 1.00, scaleXZ: 1.00, y: 0.30, rotX: -Math.PI / 2, armL: [0, 1.25], armR: [0, -1.25], legL: [0, 0.22], legR: [0, -0.22] },
  bundle: { scaleY: 0.44, scaleXZ: 1.20, y: 0.00, rotX: 0.16, armL: [-0.85, 1.95], armR: [-0.85, -1.95], legL: [1.55, 0.10], legR: [1.55, -0.10] },
};

function capsule(radius, length, mat) {
  const g = new THREE.CapsuleGeometry(radius, length, 6, 14);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

export class Character {
  constructor({ hunter = false, tint = 0xf8f7f3, ring = 0x7fd9c4 } = {}) {
    this.hunter = hunter;
    this.pose = 'stand';
    this.phase = 0;
    this.caught = false;
    this.attackT = 0;
    this.emoteText = '';

    this.mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.55, metalness: 0.0 });
    this.dark = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.4 });

    this.group = new THREE.Group();      // world position (feet)
    this.body = new THREE.Group();       // squash / lean pivot
    this.group.add(this.body);

    // torso + head blend into one blob
    const torso = capsule(0.30, 0.50, this.mat);
    torso.position.y = 0.82;
    torso.scale.set(1.0, 1.0, 0.92);
    this.body.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.30, 22, 18), this.mat);
    head.position.y = 1.43;
    head.scale.set(1, 1.06, 0.98);
    head.castShadow = true;
    this.body.add(head);
    this.head = head;

    // face
    const eyeGeo = new THREE.SphereGeometry(0.045, 10, 8);
    this.eyeL = new THREE.Mesh(eyeGeo, this.dark);
    this.eyeL.position.set(-0.105, 1.49, 0.272);
    this.eyeL.scale.set(1, 1.15, 0.6);
    this.eyeR = this.eyeL.clone();
    this.eyeR.position.x = 0.105;
    this.body.add(this.eyeL, this.eyeR);

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.108, 0.018, 6, 22, Math.PI * 0.82),
      this.dark
    );
    smile.position.set(0, 1.375, 0.286);
    smile.rotation.z = Math.PI * 1.09;
    this.body.add(smile);

    // arms (pivot at shoulder)
    const armGeo = capsule(0.105, 0.30, this.mat);
    this.armL = new THREE.Group();
    this.armL.position.set(-0.285, 1.16, 0);
    const armLMesh = armGeo.clone();
    armLMesh.position.y = -0.22;
    this.armL.add(armLMesh);
    this.armR = new THREE.Group();
    this.armR.position.set(0.285, 1.16, 0);
    const armRMesh = armGeo.clone();
    armRMesh.position.y = -0.22;
    this.armR.add(armRMesh);
    this.body.add(this.armL, this.armR);

    // legs
    const legGeo = capsule(0.115, 0.28, this.mat);
    this.legL = new THREE.Group();
    this.legL.position.set(-0.135, 0.44, 0);
    const legLMesh = legGeo.clone();
    legLMesh.position.y = -0.20;
    this.legL.add(legLMesh);
    this.legR = new THREE.Group();
    this.legR.position.set(0.135, 0.44, 0);
    const legRMesh = legGeo.clone();
    legRMesh.position.y = -0.20;
    this.legR.add(legRMesh);
    this.body.add(this.legL, this.legR);

    if (hunter) this.buildKnife();

    // role ring on the floor
    const ringGeo = new THREE.RingGeometry(0.46, 0.60, 28);
    this.ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.02;
    this.group.add(this.ring);

    // emote bubble
    this.emoteCanvas = document.createElement('canvas');
    this.emoteCanvas.width = 128;
    this.emoteCanvas.height = 128;
    this.emoteTex = new THREE.CanvasTexture(this.emoteCanvas);
    this.emoteTex.colorSpace = THREE.SRGBColorSpace;
    this.emote = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.emoteTex, transparent: true, depthTest: false }));
    this.emote.scale.set(0.62, 0.62, 1);
    this.emote.position.y = 2.12;
    this.emote.visible = false;
    this.group.add(this.emote);
  }

  buildKnife() {
    const metal = new THREE.MeshStandardMaterial({ color: 0xd8dee2, roughness: 0.28, metalness: 0.85 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.8 });
    const knife = new THREE.Group();

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.26, 0.075), metal);
    blade.position.y = 0.19;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 4), metal);
    tip.position.y = 0.38;
    tip.rotation.y = Math.PI / 4;
    tip.scale.z = 0.6;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.045), metal);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.13, 8), wood);
    handle.position.y = -0.08;
    knife.add(blade, tip, guard, handle);
    knife.position.set(0.02, -0.44, 0.06);
    knife.rotation.x = 0.15;
    this.knife = knife;
    this.armR.add(knife);
  }

  setPose(name) {
    if (POSES_VISUAL[name]) this.pose = name;
  }

  setEmote(text) {
    if (text === this.emoteText) return;
    this.emoteText = text;
    const ctx = this.emoteCanvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    if (text) {
      ctx.font = 'bold 92px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(6,16,20,0.9)';
      ctx.strokeText(text, 64, 66);
      ctx.fillStyle = text === '!' ? '#ff7a63' : text === '?' ? '#ffe08a' : '#a8e6d6';
      ctx.fillText(text, 64, 66);
      this.emoteTex.needsUpdate = true;
    }
    this.emote.visible = !!text;
  }

  setCaught() {
    this.caught = true;
    this.setEmote('');
    this.mat.color.setHex(0x9aa0a3);
    this.ring.visible = false;
  }

  setHiddenVisual(hidden) {
    this.group.visible = !hidden;
  }

  /** Smoothly move toward the current pose + walk cycle. */
  update(dt, { speed = 0, moving = false } = {}) {
    const vis = POSES_VISUAL[this.pose] || POSES_VISUAL.stand;
    this.phase += dt * (3.2 + speed * 1.4);
    const k = 1 - Math.pow(0.0001, dt); // fast smoothing

    const swinging = moving && this.pose !== 'lay' && this.pose !== 'bundle' && !this.caught;
    const swing = swinging ? Math.sin(this.phase) * Math.min(1, speed / 5) : 0;
    const bob = swinging ? Math.abs(Math.sin(this.phase)) * 0.04 : Math.sin(this.phase * 0.6) * 0.008;

    let armLx = vis.armL[0], armLz = vis.armL[1];
    let armRx = vis.armR[0], armRz = vis.armR[1];
    let legLx = vis.legL[0], legLz = vis.legL[1];
    let legRx = vis.legR[0], legRz = vis.legR[1];

    if (swinging) {
      armLx += -swing * 0.75;
      armRx += swing * 0.75;
      legLx += swing * 0.55;
      legRx += -swing * 0.55;
    }

    // knife swing overrides the right arm
    if (this.hunter && this.attackT > 0) {
      this.attackT = Math.max(0, this.attackT - dt);
      const t = 1 - this.attackT / 0.38;
      const arc = Math.sin(Math.min(1, t) * Math.PI);
      armRx = -1.9 * arc;
      armRz = -0.5 * arc;
    }

    let rotX = vis.rotX;
    let bodyY = vis.y + bob;
    let scaleY = vis.scaleY;
    if (this.caught) {
      rotX = -Math.PI / 2 + 0.1;
      bodyY = 0.3;
      scaleY = 1;
      armLx = 0.4; armRx = 0.4; armLz = 1.0; armRz = -1.0;
      legLx = 0.2; legRx = -0.2; legLz = 0.3; legRz = -0.3;
    }

    this.armL.rotation.x += (armLx - this.armL.rotation.x) * k;
    this.armL.rotation.z += (armLz - this.armL.rotation.z) * k;
    this.armR.rotation.x += (armRx - this.armR.rotation.x) * k;
    this.armR.rotation.z += (armRz - this.armR.rotation.z) * k;
    this.legL.rotation.x += (legLx - this.legL.rotation.x) * k;
    this.legL.rotation.z += (legLz - this.legL.rotation.z) * k;
    this.legR.rotation.x += (legRx - this.legR.rotation.x) * k;
    this.legR.rotation.z += (legRz - this.legR.rotation.z) * k;

    this.body.rotation.x += (rotX - this.body.rotation.x) * k;
    this.body.position.y += (bodyY - this.body.position.y) * k;
    this.body.scale.y += (scaleY - this.body.scale.y) * k;
    const sxz = vis.scaleXZ;
    this.body.scale.x += (sxz - this.body.scale.x) * k;
    this.body.scale.z += (sxz - this.body.scale.z) * k;

    // idle breathing on the head
    this.head.scale.y = 1.06 + Math.sin(this.phase * 0.6) * 0.012;
  }

  swing() {
    this.attackT = 0.38;
  }
}
