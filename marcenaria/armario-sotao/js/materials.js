/** Materiais e texturas procedurais (canvas), sem arquivos externos. */
import * as THREE from 'three';

function random(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Ruído de valor periódico, para texturas sem emenda. */
function noise(seed, px, py) {
  const r = random(seed), g = Float32Array.from({ length: px * py }, r);
  const f = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    x = ((x % px) + px) % px; y = ((y % py) + py) % py;
    const i = Math.floor(x), j = Math.floor(y), a = f(x - i), b = f(y - j), i1 = (i + 1) % px, j1 = (j + 1) % py;
    return (g[j * px + i] * (1 - a) + g[j * px + i1] * a) * (1 - b) + (g[j1 * px + i] * (1 - a) + g[j1 * px + i1] * a) * b;
  };
}

function canvasTexture(w, h, paint, { color = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Pinus: anéis alongados na direção U, com nós ocasionais. */
function paintPine(ctx, w, h) {
  const img = ctx.createImageData(w, h), d = img.data;
  const warp = noise(11, 4, 5), fine = noise(5, 24, 256), tone = noise(3, 5, 8);
  const r = random(42);
  const knots = Array.from({ length: 5 }, () => ({ x: r() * w, y: r() * h, s: 7 + r() * 8 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let phase = y / 17 + warp((x / w) * 4, (y / h) * 5) * 7;
    let dark = 0;
    for (const k of knots) {
      let dx = Math.abs(x - k.x), dy = Math.abs(y - k.y);
      dx = Math.min(dx, w - dx); dy = Math.min(dy, h - dy);
      const q = (dx * dx) / (k.s * k.s * 9) + (dy * dy) / (k.s * k.s * 1.6);
      phase += 2.2 * Math.exp(-q * 0.5);
      dark += Math.exp(-((dx * dx) / (k.s * k.s * 0.75) + (dy * dy) / (k.s * k.s * 0.4)) * 1.4);
    }
    const f = phase - Math.floor(phase);
    const ring = f < 0.75 ? (f / 0.75) ** 3 : 1 - (f - 0.75) / 0.25;   // lenho tardio, mais escuro
    const v = ring * 0.62 + (fine((x / w) * 24, (y / h) * 256) - 0.5) * 0.34 + (tone((x / w) * 5, (y / h) * 8) - 0.5) * 0.5;
    const k = Math.min(1, dark), i = (y * w + x) * 4;
    d[i] = (236 - v * 34) * (1 - k * 0.5); d[i + 1] = (207 - v * 47) * (1 - k * 0.62); d[i + 2] = (163 - v * 56) * (1 - k * 0.68); d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** Tecido adamascado vinho e bege, módulo de repetição de 1 × 1. */
function paintFabric(ctx, w) {
  const wine = '#74202f', beige = '#e2d0ae', mid = '#a65a55';
  ctx.fillStyle = wine; ctx.fillRect(0, 0, w, w);
  const motif = (cx, cy) => {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(w / 512, w / 512);
    ctx.strokeStyle = beige; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, -250); ctx.bezierCurveTo(30, -150, 165, -140, 165, 0); ctx.bezierCurveTo(165, 140, 30, 150, 0, 250);
    ctx.bezierCurveTo(-30, 150, -165, 140, -165, 0); ctx.bezierCurveTo(-165, -140, -30, -150, 0, -250); ctx.stroke();
    ctx.fillStyle = beige;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      ctx.save(); ctx.scale(sx, sy);
      ctx.beginPath(); ctx.moveTo(0, 10); ctx.bezierCurveTo(60, 20, 105, 50, 92, 105); ctx.bezierCurveTo(70, 80, 40, 80, 14, 130); ctx.bezierCurveTo(26, 80, 12, 50, 0, 10); ctx.fill();
      ctx.beginPath(); ctx.ellipse(112, 24, 26, 11, 0.5, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.moveTo(0, -185); ctx.quadraticCurveTo(34, -130, 0, -70); ctx.quadraticCurveTo(-34, -130, 0, -185); ctx.moveTo(0, 185); ctx.quadraticCurveTo(34, 130, 0, 70); ctx.quadraticCurveTo(-34, 130, 0, 185); ctx.fill();
    ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(0, 0, 21, 0, 7); ctx.fill();
    ctx.fillStyle = beige; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
    ctx.restore();
  };
  for (const [x, y] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) motif(x * w, y * w);
  ctx.globalAlpha = 0.1; ctx.fillStyle = '#000';
  for (let i = 0; i < w; i += 4) { ctx.fillRect(i, 0, 1, w); ctx.fillRect(0, i, w, 1); }
}

function paintConcrete(ctx, w, h) {
  const img = ctx.createImageData(w, h), a = noise(8, 6, 6), b = noise(9, 40, 40), r = random(4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 158 + (a((x / w) * 6, (y / h) * 6) - 0.5) * 26 + (b((x / w) * 40, (y / h) * 40) - 0.5) * 14 + (r() - 0.5) * 9;
    img.data.set([v, v - 1, v - 4, 255], (y * w + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
}

const std = (o) => new THREE.MeshStandardMaterial(o);

export function createMaterials() {
  const pine = canvasTexture(1024, 512, paintPine);
  const wood = (color, rough = 0.52) => std({ map: pine, color, roughness: rough });
  return {
    board: wood('#ffffff'),
    batten: wood('#f6e6cc', 0.6),
    frame: wood('#fff6e8', 0.46),
    fabric: std({ map: canvasTexture(512, 512, paintFabric), roughness: 0.95 }),
    metal: std({ color: '#17181a', roughness: 0.42, metalness: 0.65 }),
    // Realces do modo "sustentação".
    metalHi: std({ color: '#b3173a', roughness: 0.5, metalness: 0.1 }),
    battenHi: std({ map: pine, color: '#ffc069', roughness: 0.6 }),
    ghost: std({ color: '#cdb48e', transparent: true, opacity: 0.13, depthWrite: false, roughness: 1 }),
    edge: new THREE.LineBasicMaterial({ color: '#4a3114', transparent: true, opacity: 0.38 }),
    edgeGhost: new THREE.LineBasicMaterial({ color: '#4a3114', transparent: true, opacity: 0.16 }),
    selected: std({ color: '#2f6fed', emissive: '#1a3f8a', emissiveIntensity: 0.35, roughness: 0.6 }),
    wall: std({ color: '#f4f3f0', roughness: 0.96 }),
    ceiling: std({ color: '#fbfaf7', roughness: 0.96, emissive: '#fbf6ec', emissiveIntensity: 0.38 }),
    floor: std({ map: canvasTexture(512, 512, paintConcrete), roughness: 0.92 }),
    roomDoor: std({ color: '#1b1b1d', roughness: 0.55 }),
    steel: std({ color: '#b9bcc0', roughness: 0.35, metalness: 0.8 }),
  };
}

/** Material normal e realçado de cada tipo de peça. */
export function materialFor(M, part, support) {
  const s = part.stock;
  if (s === 'metal') return support ? M.metalHi : M.metal;
  if (s === 'panel') return support ? M.ghost : M.fabric;
  if (s === 'b6025') return support ? M.ghost : M.frame;
  if (s === 'board') return support ? M.ghost : M.board;
  return support ? M.battenHi : M.batten;
}
