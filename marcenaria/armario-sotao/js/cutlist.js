/** Plano de corte, encaixe em barras comerciais e quantitativos. */
import { K } from './config.js';
import { STOCK } from './structure.js';

const REASON = { ceiling: 'perfil do teto', length: 'comprimento do vão', suspension: 'altura de suspensão' };

/** Agrupa as peças de madeira iguais e classifica cada medida. */
export function buildCutList(model) {
  const { parts, params: p } = model;
  const rows = new Map();
  for (const q of parts) {
    if (!q.cut) continue;
    const [len, wid, thk] = q.cut.map((v) => Math.round(v * 10) / 10);
    const pending = [...new Set(q.deps)].filter((d) => !p.confirmed[d]).map((d) => REASON[d]);
    if (q.estimate) pending.push(q.estimate);
    const key = [q.name, len, wid, thk].join('|');
    const row = rows.get(key) ?? {
      name: q.name, qty: 0, len: Math.round(len), wid: Math.round(wid), thk, stock: q.stock,
      material: { board: 'Pinus', panel: 'A definir' }[q.stock] ?? 'Madeira maciça', section: STOCK[q.stock],
      app: q.app, pending, status: pending.length ? 'Estimado' : 'Definitivo', ids: [],
    };
    row.qty++; row.ids.push(q.id);
    rows.set(key, row);
  }
  const list = [...rows.values()];
  const nesting = nest(list, p);
  for (const r of list) r.source = nesting.sourceOf.get(r) ?? (r.stock === 'panel' ? 'Comprar (à parte)' : 'Comprar');
  return { list, ...nesting, totals: totals(model, nesting), hardware: hardware(parts) };
}

/** First-fit decreasing em uma dimensão; `kerf` é descontado entre peças. */
export function pack(pieces, bars, stockLen, kerf) {
  const oversize = [];
  for (const q of [...pieces].sort((a, b) => b.len - a.len)) {
    let bar = bars.find((b) => b.free >= q.len - 0.01);
    if (!bar) {
      if (stockLen === null || q.len > stockLen) { oversize.push(q); continue; }
      bars.push(bar = { len: stockLen, free: stockLen, pieces: [] });
    }
    bar.pieces.push(q);
    bar.free = Math.max(0, bar.free - q.len - kerf);
  }
  return oversize;
}

function nest(list, p) {
  const expand = (rows) => rows.flatMap((r) => Array.from({ length: r.qty }, () => ({ len: r.len, name: r.name, row: r })));
  const sourceOf = new Map();
  const groups = [];
  const boards = list.filter((r) => r.stock === 'board');
  // As 4 tábuas existentes são reservadas para a base.
  const E = K.existingBoards;
  const baseRows = boards.filter((r) => r.app === 'Base');
  const usable = p.thickness === 15;
  const existing = Array.from({ length: E.count }, () => ({ len: E.length, free: E.length, pieces: [] }));
  const left = usable ? pack(expand(baseRows), existing, null, p.kerf) : expand(baseRows);
  baseRows.forEach((r) => {
    const miss = left.filter((q) => q.row === r).length;
    sourceOf.set(r, miss === 0 ? 'Existente' : miss === r.qty ? 'Comprar' : 'Existente + comprar');
  });
  groups.push({ key: 'existing', label: `Tábua existente ${E.length} × 240 × 15`, existing: true, bars: existing, oversize: [], wid: 240, thk: 15 });

  const buy = (key, label, pieces, stockLen, wid, thk) => {
    const bars = [];
    const oversize = pack(pieces, bars, stockLen, p.kerf);
    if (bars.length || oversize.length) groups.push({ key, label, existing: false, bars, oversize, wid, thk });
  };
  buy('board', `Tábua ${p.stockBoard} × 240 × ${p.thickness}`, [...left, ...expand(boards.filter((r) => r.app !== 'Base'))], p.stockBoard, 240, p.thickness);
  for (const [key, w, t] of [['b4040', 40, 40], ['b4030', 40, 30], ['b6025', 60, 25]]) {
    buy(key, `${STOCK[key]} × ${p.stockBatten}`, expand(list.filter((r) => r.stock === key)), p.stockBatten, w, t);
  }
  for (const g of groups) {
    const used = g.bars.filter((b) => b.pieces.length);
    g.total = used.reduce((s, b) => s + b.len, 0);
    g.net = used.reduce((s, b) => s + b.pieces.reduce((a, q) => a + q.len, 0), 0);
    g.usage = g.total ? g.net / g.total : 0;
  }
  return { groups, sourceOf };
}

function totals({ parts }, { groups }) {
  const vol = (f) => parts.filter((q) => q.cut && q.stock !== 'panel' && f(q)).reduce((s, q) => s + q.cut[0] * q.cut[1] * q.cut[2], 0) / 1e9;
  const linear = (k) => parts.filter((q) => q.stock === k).reduce((s, q) => s + q.cut[0], 0) / 1000;
  const get = (k) => groups.find((g) => g.key === k);
  const stockVol = groups.reduce((s, g) => s + g.total * g.wid * g.thk, 0) / 1e9;
  const netVol = groups.reduce((s, g) => s + g.net * g.wid * g.thk, 0) / 1e9;
  const volume = vol(() => true);
  return {
    volume, boardArea: parts.filter((q) => q.stock === 'board').reduce((s, q) => s + q.cut[0] * q.cut[1], 0) / 1e6,
    linear: { b4040: linear('b4040'), b4030: linear('b4030'), b6025: linear('b6025') },
    boardsToBuy: get('board')?.bars.length ?? 0, boardsExisting: get('existing').bars.filter((b) => b.pieces.length).length,
    usage: stockVol ? netVol / stockVol : 0, loss: stockVol - netVol, mass: volume * K.pineDensity,
    oversize: groups.flatMap((g) => g.oversize.map((q) => q.name)),
  };
}

function hardware(parts) {
  const c = {};
  for (const q of parts) if (q.count) c[q.count] = (c[q.count] ?? 0) + 1;
  return Object.entries(c).map(([name, qty]) => ({ name, qty }));
}

export function toCSV(cut) {
  const esc = (v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
  const n = (v) => String(v).replace('.', ',');
  const f = (v, d) => v.toFixed(d).replace('.', ',');
  const T = cut.totals;
  const out = [
    ['Identificação', 'Quantidade', 'Comprimento (mm)', 'Largura (mm)', 'Espessura (mm)', 'Material', 'Seção', 'Aplicação', 'Origem', 'Situação', 'Pendências'],
    ...cut.list.map((r) => [r.name, r.qty, n(r.len), n(r.wid), n(r.thk), r.material, r.section, r.app, r.source, r.status, r.pending.join(', ')]),
    [], ['Material', 'Origem', 'Barras', 'Total (m)', 'Aproveitamento (%)', 'Perda (m)', 'Peças maiores que a barra'],
    ...cut.groups.map((g) => [g.label, g.existing ? 'Existente' : 'Comprar', g.bars.filter((b) => b.pieces.length).length, f(g.total / 1000, 2), f(g.usage * 100, 1), f((g.total - g.net) / 1000, 2), g.oversize.length]),
    [], ['Volume líquido de madeira (m³)', f(T.volume, 4)], ['Aproveitamento geral (%)', f(T.usage * 100, 1)], ['Perda total (m³)', f(T.loss, 4)],
    [], ['Ferragem (quantidade visual, não dimensionada)', 'Quantidade'], ...cut.hardware.map((h) => [h.name, h.qty]),
  ];
  return '\ufeff' + out.map((r) => r.map(esc).join(';')).join('\r\n');
}
