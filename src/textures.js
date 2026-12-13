// Procedural canvas textures — teal damask wallpaper, checkerboard tile, wood, stone, hedge.
import * as THREE from 'three';

const cache = new Map();

function make(key, size, draw, rx, ry) {
  const id = `${key}|${rx.toFixed(2)}|${ry.toFixed(2)}`;
  if (cache.has(id)) return cache.get(id);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(id, tex);
  return tex;
}

function damask(ctx, s) {
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#7ea5b4');
  g.addColorStop(1, '#688e9d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // faint vertical striping like the reference wallpaper
  for (let x = 0; x < s; x += s / 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(x, 0, s / 16, s);
  }

  const motif = (cx, cy, r, color) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.9, -r * 0.35, r * 0.62, r * 0.45, 0, r);
    ctx.bezierCurveTo(-r * 0.62, r * 0.45, -r * 0.9, -r * 0.35, 0, -r);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -r * 1.35, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, r * 1.3, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const step = s / 4;
  for (let row = -1; row <= 4; row++) {
    for (let col = -1; col <= 4; col++) {
      const off = (row % 2 === 0 ? 0 : step / 2);
      motif(col * step + off + step / 2, row * step + step / 2, s * 0.09, 'rgba(255,255,255,0.10)');
      motif(col * step + off, row * step, s * 0.055, 'rgba(20,48,60,0.12)');
    }
  }
  // subtle sheen
  const sheen = ctx.createRadialGradient(s * 0.3, s * 0.2, 0, s * 0.3, s * 0.2, s);
  sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, s, s);
}

function checker(ctx, s) {
  const n = 2;
  const cell = s / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#efe9dc' : '#26282b';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  // grout lines
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(s, i * cell); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(0, 0, s, s);
}

function planks(ctx, s) {
  const rows = 4;
  const h = s / rows;
  for (let i = 0; i < rows; i++) {
    const base = 92 + ((i * 37) % 26);
    ctx.fillStyle = `rgb(${base + 18},${base - 12},${base - 44})`;
    ctx.fillRect(0, i * h, s, h);
    // grain
    for (let k = 0; k < 26; k++) {
      const y = i * h + Math.random() * h;
      ctx.strokeStyle = `rgba(40,22,10,${0.06 + Math.random() * 0.1})`;
      ctx.lineWidth = 1 + Math.random();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.3, y + (Math.random() - 0.5) * 6, s * 0.7, y + (Math.random() - 0.5) * 6, s, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,16,6,0.55)';
    ctx.fillRect(0, i * h, s, 2);
    // plank ends
    const seam = ((i * 173) % s);
    ctx.fillRect(seam, i * h, 2, h);
  }
}

function stone(ctx, s) {
  ctx.fillStyle = '#8d9296';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = Math.random() * 3;
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '40,44,48'},${Math.random() * 0.09})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,44,48,0.35)';
  ctx.lineWidth = 2;
  for (let y = 0; y < s; y += s / 4) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
  }
  for (let x = 0; x < s; x += s / 4) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke();
  }
}

function leaves(ctx, s) {
  ctx.fillStyle = '#2f5a3a';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    const g = 60 + Math.random() * 90;
    ctx.fillStyle = `rgba(${g * 0.45},${g + 40},${g * 0.55},0.85)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + Math.random() * 6, 2 + Math.random() * 4, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function grass(ctx, s) {
  ctx.fillStyle = '#5d7a45';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    ctx.strokeStyle = `rgba(${40 + Math.random() * 40},${90 + Math.random() * 70},${40 + Math.random() * 30},0.5)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - 2 - Math.random() * 4);
    ctx.stroke();
  }
}

function rug(ctx, s) {
  ctx.fillStyle = '#7d3f3a';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(240,220,190,0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, s - 20, s - 20);
  ctx.strokeStyle = 'rgba(240,220,190,0.2)';
  ctx.lineWidth = 2;
  for (let i = 30; i < s - 20; i += 22) {
    ctx.beginPath(); ctx.moveTo(i, 20); ctx.lineTo(i, s - 20); ctx.stroke();
  }
}

function tile(ctx, s) {
  const n = 4, cell = s / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#dfe6e4' : '#b9c9c6';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  ctx.strokeStyle = 'rgba(70,90,92,0.4)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(s, i * cell); ctx.stroke();
  }
}

function books(ctx, s) {
  ctx.fillStyle = '#2a1f18';
  ctx.fillRect(0, 0, s, s);
  const colours = ['#7d3f3a', '#3f6f78', '#8a7a3a', '#4f5b7d', '#6b4a63', '#a4653f', '#3f7d5a'];
  let x = 0;
  while (x < s) {
    const w = 9 + Math.random() * 15;
    const h = s * (0.5 + Math.random() * 0.45);
    ctx.fillStyle = colours[Math.floor(Math.random() * colours.length)];
    ctx.fillRect(x, s - h, w - 2, h);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 2, s - h + s * 0.08, Math.max(2, w - 6), 3);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x + w - 2, s - h, 2, h);
    x += w;
  }
}

export const tex = {
  books: (rx, ry) => make('books', 256, books, rx, ry),
  wallpaper: (rx, ry) => make('wall', 512, damask, rx, ry),
  checker: (rx, ry) => make('checker', 512, checker, rx, ry),
  wood: (rx, ry) => make('wood', 512, planks, rx, ry),
  stone: (rx, ry) => make('stone', 512, stone, rx, ry),
  leaves: (rx, ry) => make('leaves', 256, leaves, rx, ry),
  grass: (rx, ry) => make('grass', 256, grass, rx, ry),
  rug: (rx, ry) => make('rug', 256, rug, rx, ry),
  tile: (rx, ry) => make('tile', 256, tile, rx, ry),
};
