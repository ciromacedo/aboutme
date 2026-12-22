/**
 * Portas: geometria das folhas, cinemática e limites de abertura.
 *
 * Coordenadas locais da folha: u = distância à dobradiça ao longo da folha,
 * n = afastamento da face frontal (positivo para fora). O eixo da dobradiça
 * fica na aresta frontal externa (u = 0, n = 0), como em dobradiça de sobrepor.
 */
import { K } from './config.js';
import { rad, strip, rect, straightSpans } from './dimensions.js';
import { overlapDepth } from './geometry2d.js';
import { shelvesOf } from './shelves.js';

const HANDLE = { edge: 30, half: 6, out: 34, len: 160 };

/** Posição (x,z) de um ponto da folha aberta em `deg`. */
export function doorPoint(d, u, n, deg) {
  const s = d.side === 'L' ? 1 : -1, c = Math.cos(rad(deg)), k = Math.sin(rad(deg));
  return [d.xh + s * (u * c - n * k), d.zf + u * k + n * c];
}

/**
 * Menor distância vertical folha × teto em um ângulo. Teto e topo da folha são
 * lineares por trechos, então basta avaliar pontas, nós do topo e o ponto B.
 */
export function ceilingClearance(L, d, deg) {
  const s = d.side === 'L' ? 1 : -1, c = Math.cos(rad(deg)), k = Math.sin(rad(deg));
  const fixed = [0, d.w, ...L.knots.map((x) => s * (x - d.xh))];
  let min = Infinity;
  for (const n of [0, -K.door.frameT]) {
    const cross = Math.abs(c) > 1e-6 ? (s * (L.p.ceilingBx - d.xh) + n * k) / c : 0;
    for (const u of [...fixed, cross]) {
      if (u < 0 || u > d.w) continue;
      min = Math.min(min, L.ceiling.y(doorPoint(d, u, n, deg)[0]) - L.top.y(d.xh + s * u));
    }
  }
  return min;
}

/** Maior ângulo em que a folha mantém `ceilingMargin` até o teto (passo de 0,25°). */
export function ceilingLimit(L, d) {
  for (let a = 0; a <= 180; a += 0.25) if (ceilingClearance(L, d, a) < L.p.ceilingMargin - 1e-6) return Math.max(0, a - 0.25);
  return 180;
}

/** Projeção em planta (x,z) da folha e do puxador. */
export function footprints(d, deg) {
  const q = (u0, u1, n0, n1) => [[u0, n0], [u1, n0], [u1, n1], [u0, n1]].map(([u, n]) => doorPoint(d, u, n, deg));
  const h = d.w - HANDLE.edge;
  return [q(0, d.w, -K.door.frameT, 0), q(h - HANDLE.half, h + HANDLE.half, 0, HANDLE.out)];
}
export const doorsOverlap = (a, ga, b, gb) => {
  const A = footprints(a, ga), B = footprints(b, gb);
  return Math.max(...A.flatMap((x) => B.map((y) => overlapDepth(x, y))));
};

/** Alguma combinação de ângulos até os limites atuais faz as folhas se tocarem? */
export function pairCollides(a, b, step = 5) {
  const range = (m) => { const r = []; for (let g = 0; g < m; g += step) r.push(g); return [...r, m]; };
  const B = range(b.max);
  return range(a.max).some((ga) => B.some((gb) => doorsOverlap(a, ga, b, gb) > 0.05));
}

export function buildDoors(L) {
  const { p } = L;
  const F = K.door;
  const doors = [];
  L.modules.forEach((m) => [[m.a, m.mid], [m.mid, m.b]].forEach(([a, b], k) => {
    const i = m.index * 2 + k;
    const xa = a + F.reveal / 2, xb = b - F.reveal / 2;
    const side = p.hinges[i];
    const d = { index: i, module: m.index, side, xa, xb, w: xb - xa, xh: side === 'L' ? xa : xb, zf: p.depth + F.frameT, yb: L.baseBottom };
    d.limitCeiling = ceilingLimit(L, d);
    d.max = Math.floor(Math.min(p.maxDoorAngle, d.limitCeiling));
    d.reason = d.limitCeiling < p.maxDoorAngle ? 'teto' : 'limite escolhido';
    d.parts = doorParts(L, d);
    doors.push(d);
  }));
  // Folhas vizinhas: reduz a mais aberta até nenhuma combinação colidir.
  for (let i = 0; i < 5; i++) {
    const [a, b] = [doors[i], doors[i + 1]];
    while (pairCollides(a, b)) {
      const w = a.max >= b.max ? a : b;
      if (w.max <= 1) break;
      w.max -= 1; w.reason = 'porta vizinha';
    }
  }
  return doors;
}

function doorParts(L, d) {
  const F = K.door;
  const { xa, xb, zf } = d;
  const z0 = L.p.depth, z1 = zf;
  const n = `P${d.index + 1}`;
  const common = { door: d.index, stage: 0, explode: [0, 0, 850], group: 'door' };
  const last = d.module === 2 ? ['length'] : [];
  const parts = [];
  const railLow = (x) => L.top.y(x) - L.vert(F.frameW, x);
  // Montantes em altura total, com topo cortado na inclinação.
  [['esquerdo', xa, xa + F.frameW], ['direito', xb - F.frameW, xb]].forEach(([s, a, b]) => {
    const poly = strip(L, a, b, () => d.yb, L.top.y);
    parts.push({ ...common, name: `Montante ${s} ${n}`, app: 'Porta', stock: 'b6025', grain: 'y', poly, z0, z1,
      cut: [Math.max(...poly.map((q) => q[1])) - d.yb, F.frameW, F.frameT], deps: ['ceiling', 'suspension'] });
  });
  const [ia, ib] = [xa + F.frameW, xb - F.frameW];
  parts.push({ ...common, name: `Travessa inferior ${n}`, app: 'Porta', stock: 'b6025', grain: 'x',
    poly: rect(ia, ib, d.yb, d.yb + F.frameW), z0, z1, cut: [ib - ia, F.frameW, F.frameT], deps: last });
  for (const [a, b] of straightSpans(L, ia, ib)) {
    const s = Math.abs(L.top.slopeAt((a + b) / 2));
    parts.push({ ...common, name: `Travessa superior inclinada ${n}`, app: 'Porta', stock: 'b6025', grain: 'slope',
      poly: strip(L, a, b, railLow, L.top.y), z0, z1, cut: [(b - a) * Math.hypot(1, s) + F.frameW * s, F.frameW, F.frameT], deps: ['ceiling', ...last] });
  }
  const poly = strip(L, ia, ib, () => d.yb + F.frameW, railLow);
  const zp = z0 + (F.frameT - F.panelT) / 2;
  parts.push({ ...common, name: `Painel central ${n}`, app: 'Porta', stock: 'panel', poly, z0: zp, z1: zp + F.panelT, estimate: 'encaixe e material a definir',
    cut: [Math.max(...poly.map((q) => q[1])) - d.yb - F.frameW + 2 * F.rebate, ib - ia + 2 * F.rebate, F.panelT], deps: ['ceiling', 'suspension', ...last] });

  // Ferragens ---------------------------------------------------------------
  const s = d.side === 'L' ? 1 : -1;
  const metal = { ...common, stock: 'metal', group: 'hardware' };
  const topH = L.top.y(d.xh + s * 1);
  const free = d.xh + s * (d.w - HANDLE.edge);
  const hy = Math.min((d.yb + L.top.y(free)) / 2 + HANDLE.len / 2, L.top.y(free) - 120);
  parts.push({ ...metal, name: `Puxador ${n}`, count: 'Puxador', cyl: { axis: 'y', c: [free, hy - HANDLE.len / 2, zf + 28], r: 6, len: HANDLE.len } });
  for (const o of [16, HANDLE.len - 16]) parts.push({ ...metal, name: `Puxador ${n}`, cyl: { axis: 'z', c: [free, hy - o, zf + 14], r: 4, len: 28 } });
  const height = topH - d.yb;
  const ys = height > 1000 ? [d.yb + 110, d.yb + height / 2, topH - 150] : [d.yb + 100, topH - 140];
  const wood = shelvesOf(L, d.module).flatMap((q) => {
    const y = L.baseTop + q.h;
    return [[y - (q.rail === 'below' ? K.battenH : 0), y + L.p.thickness + (q.rail === 'above' ? K.battenH : 0)]];
  });
  const mid = Math.abs(d.xh - L.modules[d.module].mid) < 10;
  // Procura a altura livre mais próxima da ideal, longe de prateleiras e reforços.
  const [yMin, yMax] = [L.baseTop + 30, L.railUnder(d.xh + s * 40) - 30];
  const used = [];
  const isFree = (y) => y >= yMin && y <= yMax && wood.every(([lo, hi]) => y + 26 < lo || y - 26 > hi) && used.every((q) => Math.abs(q - y) > 75);
  for (const ideal of ys) {
    let y = null;
    for (let o = 0; o < height && y === null; o += 2) y = isFree(ideal - o) ? ideal - o : isFree(ideal + o) ? ideal + o : null;
    if (y === null) continue;
    used.push(y);
    parts.push({ ...metal, name: `Dobradiça ${n}`, count: 'Dobradiça', cyl: { axis: 'y', c: [d.xh, y, zf + 5], r: 5, len: 64 } });
    const u = (a, b) => (s > 0 ? [d.xh + a, d.xh + b] : [d.xh - b, d.xh - a]);
    parts.push({ ...metal, name: `Dobradiça ${n}`, poly: rect(...u(4, 52), y - 24, y + 24), z0: zf, z1: zf + 2 });
    // Aba fixa na face interna da lateral/divisória (ou do montante central).
    const m = L.modules[d.module];
    const face = mid ? d.xh + s * (K.battenThin / 2 - K.door.reveal / 2) : s > 0 ? m.xl : m.xr;
    parts.push({ ...metal, door: undefined, stage: mid ? 2 : 3, explode: mid ? [0, 0, 600] : [[-260, -90, 90, 260][d.module + (s > 0 ? 0 : 1)], 60, 0], name: `Dobradiça ${n}`, poly: rect(...(s > 0 ? [face, face + 2] : [face - 2, face]), y - 24, y + 24), z0: L.p.depth - 38, z1: L.p.depth });
  }
  return parts;
}
