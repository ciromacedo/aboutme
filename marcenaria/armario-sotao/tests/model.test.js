import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, clone } from '../js/config.js';
import { buildModel } from '../js/cabinet.js';
import { validate, interferences, doorSweep } from '../js/validate.js';
import { ceilingLimit, pairCollides } from '../js/doors.js';
import { buildCutList, toCSV, pack } from '../js/cutlist.js';
import { gaps } from '../js/shelves.js';

const make = (o = {}) => buildModel({ ...clone(DEFAULTS), ...o });
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('teto passa pelos três pontos medidos', () => {
  const { ceiling: c } = make().L;
  near(c.y(0), 1800); near(c.y(1210), 1480); near(c.y(2950), 1000);
  near(c.y(605), 1640); near(c.y(2080), 1240);
});

test('folga de 100 mm é mantida em todo o perfil', () => {
  const { L } = make();
  for (let x = 0; x <= 2950; x += 5) { const g = L.ceiling.y(x) - L.top.y(x); assert.ok(g >= 99.99 && g <= 103, `${x}: ${g}`); }
});

test('base: 4 tábuas de 1475 × 240 × 15 com emenda no centro', () => {
  const b = make().parts.filter((q) => q.app === 'Base');
  assert.equal(b.length, 4);
  b.forEach((q) => assert.deepEqual(q.cut, [1475, 240, 15]));
});

test('vão de 900 mm entre superfícies e na passagem frontal', () => {
  const g = gaps(make().L)[0][0];
  near(g.clear, 900); near(g.net, 900);
});

test('limite da porta confere com a solução analítica', () => {
  // Dobradiça no lado baixo: folga − s·w·(1 − cos θ) = margem (trecho de inclinação única)
  const { L, doors } = make();
  const d = doors[1], s = 320 / 1210;
  const exact = (Math.acos(1 - (100 - 10) / (s * d.w)) * 180) / Math.PI;
  near(ceilingLimit(L, d), exact, 0.26);
  assert.equal(ceilingLimit(L, doors[0]), 180); // lado alto nunca alcança o teto
});

test('6 portas trapezoidais, sem colisões no giro', () => {
  const m = make();
  assert.equal(m.doors.length, 6);
  m.doors.forEach((d, i) => {
    const s = doorSweep(m.L, d, 0.5);
    assert.ok(s.clearance >= 9.4, `P${i + 1}: ${s.clearance}`);
    assert.ok(s.minZ >= 480 - 1e-6);
    if (i) assert.ok(!pairCollides(m.doors[i - 1], d, 2));
    assert.ok(m.L.top.y(d.xa) - m.L.top.y(d.xb) > 100);
  });
});

test('nenhuma interferência entre peças', () => {
  assert.deepEqual(interferences(make()).map((h) => `${h.a.name} × ${h.b.name}: ${h.d}`), []);
});

test('configurações variadas permanecem válidas', () => {
  let seed = 7; const R = (a, b) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
  for (let i = 0; i < 150; i++) {
    const len = Math.round(R(2200, 3000));
    const m = make({
      availableLength: len + 40, length: len, depth: Math.round(R(380, 480)), gap: Math.round(R(50, 160)), thickness: R(0, 1) > 0.5 ? 15 : 18,
      ceilingA: Math.round(R(1650, 2000)), ceilingB: Math.round(R(1350, 1600)), ceilingC: Math.round(R(950, 1200)), ceilingBx: Math.round(R(700, 1700)),
      dividers: [Math.round(R(600, 1000)), Math.round(R(1300, 1800))], topPanel: R(0, 1) > 0.3, brackets: Math.round(R(3, 9)),
      hinges: Array.from({ length: 6 }, () => (R(0, 1) > 0.5 ? 'L' : 'R')), maxDoorAngle: Math.round(R(80, 170)),
    });
    assert.deepEqual(interferences(m).map((h) => `#${i} ${h.a.name} × ${h.b.name}: ${h.d}`), []);
    const bad = validate(m).filter((v) => v.level === 'error' && !/Vão|próximas/.test(v.title));
    assert.deepEqual(bad, [], `#${i} ${JSON.stringify(m.params)}`);
  }
});

test('plano de corte: conservação de material e origem', () => {
  const c = buildCutList(make());
  const inBars = c.groups.flatMap((g) => g.bars.flatMap((b) => b.pieces)).length;
  assert.equal(inBars, c.list.filter((r) => r.stock !== 'panel').reduce((s, r) => s + r.qty, 0));
  for (const g of c.groups) for (const b of g.bars) assert.ok(b.pieces.reduce((s, q) => s + q.len, 0) + 4 * (b.pieces.length - 1) <= b.len + 0.01);
  assert.equal(c.list.find((r) => r.app === 'Base').source, 'Existente');
  assert.equal(c.totals.boardsExisting, 4);
  assert.equal(c.totals.oversize.length, 0);
  assert.ok(toCSV(c).startsWith('\ufeffIdentificação;Quantidade'));
});

test('peça maior que a barra é sinalizada, nunca omitida', () => {
  const c = buildCutList(make({ stockBatten: 2000 }));
  assert.ok(c.totals.oversize.includes('Longarina frontal do quadro'));
  assert.equal(pack([{ len: 10 }], [], 5, 0).length, 1);
});

test('confirmar medidas torna as peças definitivas', () => {
  const c = buildCutList(make({ confirmed: { ceiling: true, length: true, suspension: true } }));
  assert.deepEqual([...new Set(c.list.filter((r) => r.status === 'Estimado').map((r) => r.stock))], ['panel']);
});

test('prateleira volta à altura pedida quando o espaço volta', () => {
  const p = { ...clone(DEFAULTS), floorClearance: 420 };
  assert.ok(buildModel(p).params.shelves[0].h < 900);
  p.floorClearance = 250;
  assert.equal(buildModel(p).params.shelves[0].h, 900);
});
