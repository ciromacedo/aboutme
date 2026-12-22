/**
 * Estrutura do armário: base, quadro, laterais, tampo e travessas.
 *
 * Toda peça é um objeto de dados (sem Three.js), para que o mesmo modelo
 * alimente o 3D, o plano de corte e as validações. Peça = prisma:
 *   poly [[x,y]...] extrudado de z0 a z1   ou
 *   polyZY [[z,y]...] extrudado de x0 a x1 ou
 *   cyl { axis, c:[x,y,z], r, len }.
 * cut = [comprimento, largura, espessura] do blank a serrar.
 * deps = medidas de campo das quais a peça depende (ver config.confirmed).
 */
import { K } from './config.js';
import { strip, rect, straightSpans, boardRows } from './dimensions.js';

export const STOCK = {
  board: 'Tábua', b4040: 'Sarrafo 40 × 40', b4030: 'Sarrafo 40 × 30',
  b6025: 'Moldura 60 × 25', panel: 'Painel com tecido', metal: 'Metal preto',
};

export function buildStructure(L) {
  const { p, x0, x1, bounds } = L;
  const { depth: D, thickness: t } = p;
  const parts = [];
  const add = (o) => parts.push({ grain: 'x', deps: [], stage: 0, explode: [0, 0, 0], ...o });
  const rows = boardRows(D);
  const rowName = rows.length === 2 ? ['fundo', 'frente'] : rows.map((_, i) => `fileira ${i + 1}`);

  // Base: duas tábuas por fileira, com emenda no centro -------------------
  const half = p.length / 2;
  rows.forEach(([z0, z1], r) => [0, 1].forEach((c) => add({
    name: 'Tábua da base', detail: `${rowName[r]}, ${c ? 'direita' : 'esquerda'}`, app: 'Base', group: 'base', stock: 'board',
    poly: rect(x0 + c * half, x0 + (c + 1) * half, L.baseBottom, L.baseTop), z0, z1,
    cut: [half, z1 - z0, t], deps: ['length'], stage: 4, explode: [c ? 120 : -120, 0, r ? 60 : -20],
  })));

  // Quadro inferior ---------------------------------------------------------
  const H = K.battenH;
  const longit = (name, z0) => add({
    name, app: 'Quadro inferior', group: 'frame', stock: 'b4040',
    poly: rect(x0, x1, L.frameBottom, L.baseBottom), z0, z1: z0 + H,
    cut: [p.length, H, H], deps: ['length'], stage: 5, explode: [0, -110, z0 ? 160 : 0],
  });
  longit('Longarina traseira do quadro', 0);
  longit('Longarina frontal do quadro', D - H);

  const arms = bracketPositions(L);
  // Travessas: pontas e emenda (40 × 40), depois divisórias e mãos francesas (40 × 30).
  const cross = [[x0 + H / 2, H], [x1 - H / 2, H], [x0 + half, H]];
  for (const x of [bounds[1], bounds[2], ...arms]) {
    if (cross.every(([c, w]) => Math.abs(c - x) >= w / 2 + K.battenThin / 2 + 5)) cross.push([x, K.battenThin]);
  }
  cross.sort((a, b) => a[0] - b[0]).forEach(([x, w]) => add({
    name: w === H ? 'Travessa do quadro' : 'Travessa intermediária do quadro',
    app: 'Quadro inferior', group: 'frame', stock: w === H ? 'b4040' : 'b4030', grain: 'z',
    poly: rect(x - w / 2, x + w / 2, L.frameBottom, L.baseBottom), z0: H, z1: D - H,
    cut: [D - 2 * H, H, w], stage: 5, explode: [0, -110, 60],
  }));

  // Laterais e divisórias, com topo chanfrado -------------------------------
  const uprights = [
    ['Lateral esquerda', x0, x0 + t, -260], ['Divisória 1', bounds[1] - t / 2, bounds[1] + t / 2, -90],
    ['Divisória 2', bounds[2] - t / 2, bounds[2] + t / 2, 90], ['Lateral direita', x1 - t, x1, 260],
  ];
  uprights.forEach(([name, xa, xb, ex], i) => rows.forEach(([z0, z1], r) => {
    const poly = strip(L, xa, xb, () => L.baseTop, L.under);
    const h = Math.max(...poly.map((q) => q[1])) - L.baseTop;
    add({
      name, detail: rowName[r], app: i % 3 ? 'Divisória' : 'Lateral', group: 'upright', stock: 'board', grain: 'y',
      poly, z0, z1, cut: [h, z1 - z0, t], deps: ['ceiling', 'suspension'], stage: 3, explode: [ex, 60, 0],
    });
  }));

  // Topo: tampo opcional e travessas inclinadas -----------------------------
  L.modules.forEach((m) => {
    const slopeCut = (xa, xb, h) => {
      const s = Math.abs(L.top.slopeAt((xa + xb) / 2));
      return (xb - xa) * Math.hypot(1, s) + h * s; // inclui a sobra do corte a prumo
    };
    if (p.topPanel) for (const [xa, xb] of straightSpans(L, m.a, m.b)) {
      rows.forEach(([z0, z1], r) => add({
        name: `Tampo do módulo ${m.index + 1}`, detail: rowName[r], app: 'Tampo superior', group: 'top', stock: 'board', grain: 'slope',
        poly: strip(L, xa, xb, L.under, L.top.y), z0, z1, cut: [slopeCut(xa, xb, t), z1 - z0, t],
        deps: ['ceiling', ...(m.index === 2 ? ['length'] : [])], stage: 1, explode: [(m.index - 1) * 120, 330, 0],
      }));
    }
    for (const [xa, xb] of straightSpans(L, m.xl, m.xr)) {
      [['traseira', 0], ['frontal', D - K.battenThin]].forEach(([n, z0]) => add({
        name: `Travessa superior ${n} M${m.index + 1}`, app: 'Travessa superior', group: 'rail', stock: 'b4030', grain: 'slope',
        poly: strip(L, xa, xb, L.railUnder, L.under), z0, z1: z0 + K.battenThin,
        cut: [slopeCut(xa, xb, H), H, K.battenThin], deps: ['ceiling', ...(m.index === 2 ? ['length'] : [])],
        stage: 2, explode: [(m.index - 1) * 120, 210, z0 ? 120 : 0],
      }));
    }
  });

  // Travessas de união: par de sarrafos parafusado através da divisória -----
  [1, 2].forEach((i) => [-1, 1].forEach((side) => {
    const xa = bounds[i] + (side < 0 ? -t / 2 - K.battenThin : t / 2);
    const xb = xa + K.battenThin;
    const y = Math.min(...strip(L, xa, xb, () => Infinity, L.under).map((q) => q[1]));
    add({
      name: 'Travessa de união entre módulos', detail: `divisória ${i}`, app: 'União', group: 'rail', stock: 'b4030', grain: 'z',
      poly: rect(xa, xb, y - H, y), z0: K.battenThin, z1: D - K.battenThin,
      cut: [D - 2 * K.battenThin, H, K.battenThin], stage: 3, explode: [(i === 1 ? -90 : 90) + side * 90, 60, 0],
    });
  }));
  return parts;
}

/** Posições (X) das mãos francesas, igualmente espaçadas. */
export function bracketPositions(L) {
  const e = K.bracket.width / 2;
  const n = L.p.brackets;
  return Array.from({ length: n }, (_, i) => L.x0 + e + ((L.p.length - 2 * e) * i) / (n - 1));
}
