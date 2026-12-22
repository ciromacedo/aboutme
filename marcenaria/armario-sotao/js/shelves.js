/** Prateleiras, reforços frontais e montantes centrais. */
import { K } from './config.js';
import { strip, rect, boardRows, clamp } from './dimensions.js';

/**
 * Mantém cada prateleira dentro da altura útil do seu módulo. `want` guarda a
 * altura pedida, para que ela volte quando o teto ou a base permitirem.
 */
export function clampShelves(L) {
  for (const s of L.p.shelves) s.h = Math.round(clamp(s.want ??= s.h, K.minShelfSpace, Math.max(K.minShelfSpace, L.modules[s.module].hMax)));
  L.p.shelves.sort((a, b) => a.module - b.module || a.h - b.h);
}

export const shelvesOf = (L, m) => L.p.shelves.filter((s) => s.module === m).sort((a, b) => a.h - b.h);

export function buildShelves(L) {
  const { p } = L;
  const D = p.depth, t = p.thickness;
  const parts = [];
  for (const s of p.shelves) {
    const m = L.modules[s.module];
    const y = L.baseTop + s.h;
    const n = shelvesOf(L, s.module).indexOf(s) + 1;
    const common = { shelf: s.id, deps: s.module === 2 ? ['length'] : [], stage: 2, explode: [(s.module - 1) * 60, 0, 480] };
    boardRows(D).forEach(([z0, z1], r) => parts.push({
      ...common, name: `Prateleira M${s.module + 1}.${n}`, detail: r ? 'frente' : 'fundo', app: 'Prateleira', group: 'shelf', stock: 'board', grain: 'x',
      poly: rect(m.xl, m.xr, y, y + t), z0, z1, cut: [m.width, z1 - z0, t],
    }));
    const ry = s.rail === 'above' ? y + t : y - K.battenH;
    parts.push({
      ...common, name: `Reforço frontal da prateleira M${s.module + 1}.${n}`, app: 'Reforço de prateleira', group: 'rail', stock: 'b4030', grain: 'x',
      poly: rect(m.xl, m.xr, ry, ry + K.battenH), z0: D - K.battenThin, z1: D, cut: [m.width, K.battenH, K.battenThin],
      explode: [(s.module - 1) * 60, s.rail === 'above' ? 70 : -70, 600],
    });
  }
  // Montante central: só existe quando alguma porta tem a dobradiça no meio do módulo.
  L.modules.forEach((m) => {
    if (!needsMullion(p, m.index)) return;
    const [xa, xb] = [m.mid - K.battenThin / 2, m.mid + K.battenThin / 2];
    const list = shelvesOf(L, m.index);
    let from = L.baseTop;
    [...list, null].forEach((s) => {
      const top = s ? L.baseTop + s.h - (s.rail === 'below' ? K.battenH : 0) : null;
      const poly = s ? rect(xa, xb, from, top) : strip(L, xa, xb, () => from, L.railUnder);
      const h = Math.max(...poly.map((q) => q[1])) - from;
      if (h > 5) parts.push({
        name: `Montante central M${m.index + 1}`, app: 'Montante de dobradiça', group: 'rail', stock: 'b4030', grain: 'y',
        poly, z0: D - K.battenH, z1: D, cut: [h, K.battenH, K.battenThin], deps: s ? [] : ['ceiling', 'suspension'],
        stage: 2, explode: [0, 0, 600],
      });
      if (s) from = L.baseTop + s.h + t + (s.rail === 'above' ? K.battenH : 0);
    });
  });
  return parts;
}

export const needsMullion = (p, m) => p.hinges[2 * m] === 'R' || p.hinges[2 * m + 1] === 'L';

/**
 * Vãos verticais de cada módulo. `clear` mede entre superfícies;
 * `net` desconta os reforços frontais, ou seja, o que passa pela frente.
 */
export function gaps(L) {
  return L.modules.map((m) => {
    const out = [];
    let y = 0, lip = 0;
    for (const s of shelvesOf(L, m.index)) {
      out.push({ from: y, clear: s.h - y, net: s.h - y - lip - (s.rail === 'below' ? K.battenH : 0), closed: true });
      y = s.h + L.p.thickness;
      lip = s.rail === 'above' ? K.battenH : 0;
    }
    out.push({ from: y, clear: m.minTop - L.baseTop - y, net: m.minTop - L.baseTop - y - lip, closed: false });
    return out;
  });
}
