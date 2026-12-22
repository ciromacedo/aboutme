/** Sistema de dimensionamento: perfil do teto, perfil do armário e módulos. */
import { K, RANGES } from './config.js';

export const rad = (d) => (d * Math.PI) / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Interpolação linear por trechos; extrapola com a inclinação das pontas. */
export function polyline(points) {
  const seg = (x) => {
    let i = 0;
    while (i < points.length - 2 && x > points[i + 1][0]) i++;
    return i;
  };
  const slopeAt = (x) => {
    const i = seg(x);
    return (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  };
  const y = (x) => {
    const i = seg(x);
    return points[i][1] + slopeAt(x) * (x - points[i][0]);
  };
  return { points, y, slopeAt };
}

/** Mantém os parâmetros dentro de limites construíveis. */
export function sanitize(p) {
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    if (!Number.isFinite(p[k])) p[k] = lo;
    p[k] = clamp(p[k], lo, hi);
  }
  p.brackets = Math.round(p.brackets);
  p.length = Math.min(p.length, p.availableLength);
  p.ceilingBx = clamp(p.ceilingBx, 100, p.availableLength - 100);
  const min = 350;
  p.dividers[0] = clamp(p.dividers[0], min, p.length - 2 * min);
  p.dividers[1] = clamp(p.dividers[1], p.dividers[0] + min, p.length - min);
  return p;
}

/**
 * Deriva todas as cotas a partir dos parâmetros.
 * O topo do armário é o teto deslocado de `gap` na vertical.
 */
export function computeLayout(p) {
  const ceiling = polyline([[0, p.ceilingA], [p.ceilingBx, p.ceilingB], [p.availableLength, p.ceilingC]]);
  const x0 = (p.availableLength - p.length) / 2;      // armário centralizado no vão
  const x1 = x0 + p.length;
  const bounds = [x0, x0 + p.dividers[0], x0 + p.dividers[1], x1];
  const nominal = (x) => ceiling.y(x) - p.gap;

  // Nós do topo: limites dos módulos. O ponto B só vira emenda se uma peça reta
  // se afastar do perfil mais que a tolerância ou invadir a folga nominal.
  const knots = [...bounds];
  let chord = 0;
  const b = p.ceilingBx;
  const m = [0, 1, 2].find((i) => b > bounds[i] + 1 && b < bounds[i + 1] - 1);
  if (m !== undefined) {
    const [a, c] = [bounds[m], bounds[m + 1]];
    const line = nominal(a) + ((nominal(c) - nominal(a)) * (b - a)) / (c - a);
    chord = nominal(b) - line;
    if (chord < 0 || chord > K.chordTolerance) { knots.push(b); chord = 0; }
  }
  knots.sort((a, c) => a - c);
  const top = polyline(knots.map((x) => [x, nominal(x)]));
  /** Espessura vertical de uma peça inclinada de espessura t. */
  const vert = (t, x) => t * Math.hypot(1, top.slopeAt(x));

  const frameBottom = p.floorClearance;
  const baseBottom = frameBottom + K.battenH;
  const baseTop = baseBottom + p.thickness;
  const under = (x) => top.y(x) - (p.topPanel ? vert(p.thickness, x) : 0);
  const railUnder = (x) => under(x) - vert(K.battenH, x);

  const t = p.thickness;
  const modules = [0, 1, 2].map((i) => {
    const xl = i === 0 ? x0 + t : bounds[i] + t / 2;
    const xr = i === 2 ? x1 - t : bounds[i + 1] - t / 2;
    const xs = [xl, xr, ...knots.filter((k) => k > xl && k < xr)];
    const minTop = Math.min(...xs.map(railUnder));
    const hMax = Math.floor(minTop - baseTop - t - K.battenH);
    return { index: i, a: bounds[i], b: bounds[i + 1], mid: (bounds[i] + bounds[i + 1]) / 2, xl, xr, width: xr - xl, minTop, hMax };
  });
  return { p, ceiling, x0, x1, bounds, knots, top, vert, under, railUnder, frameBottom, baseBottom, baseTop, modules, chord };
}

/** Polígono (x,y) entre xa e xb limitado por duas funções de altura. */
export function strip(L, xa, xb, lo, hi) {
  const xs = [xa, ...L.knots.filter((k) => k > xa + 0.01 && k < xb - 0.01), xb];
  // A espessura vertical muda de um trecho para outro. Nas pontas vale o lado de
  // dentro da peça; em nó interno, o valor que não invade a peça vizinha.
  const at = (f, x, pick) => (x === xa ? f(x + 1e-6) : x === xb ? f(x - 1e-6) : pick(f(x - 1e-6), f(x + 1e-6)));
  const poly = [...xs.map((x) => [x, at(lo, x, Math.max)]), ...xs.slice().reverse().map((x) => [x, at(hi, x, Math.min)])];
  return poly;
}

export const rect = (xa, xb, ya, yb) => [[xa, ya], [xb, ya], [xb, yb], [xa, yb]];

/** Trechos retos do topo entre xa e xb. */
export function straightSpans(L, xa, xb) {
  const xs = [xa, ...L.knots.filter((k) => k > xa + 0.01 && k < xb - 0.01), xb];
  return xs.slice(1).map((x, i) => [xs[i], x]);
}

/** Divide a profundidade em tábuas de no máximo 240 mm. */
export function boardRows(depth) {
  const n = Math.ceil(depth / K.boardWidth - 1e-9);
  return Array.from({ length: n }, (_, i) => [(depth * i) / n, (depth * (i + 1)) / n]);
}
