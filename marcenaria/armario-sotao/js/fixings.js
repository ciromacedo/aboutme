/**
 * Fixação: mãos francesas, cantoneiras, ancoragens e parafusos.
 * Representação VISUAL. Nenhum item está dimensionado estruturalmente.
 */
import { K } from './config.js';
import { rect } from './dimensions.js';
import { bracketPositions } from './structure.js';

export function buildFixings(L) {
  const { p } = L;
  const parts = [];
  const add = (o) => parts.push({ stock: 'metal', group: 'metal', deps: [], stage: 5, explode: [0, -230, 0], ...o });
  const B = K.bracket, w = B.width / 2, b = B.bar;
  const yTop = L.frameBottom;
  const leg = Math.min(B.leg, yTop - 25);
  const reach = p.depth - B.frontInset;
  const screw = (x, y, z, axis, o = {}) => add({ name: 'Parafuso', cyl: { axis, c: [x, y, z], r: K.bolt.headR, len: K.bolt.headH }, ...o });

  bracketPositions(L).forEach((x, i) => {
    const o = { name: `Mão francesa ${i + 1}` };
    add({ ...o, count: 'Mão francesa reforçada', poly: rect(x - w, x + w, yTop - leg, yTop), z0: 0, z1: b });
    add({ ...o, poly: rect(x - w, x + w, yTop - b, yTop), z0: b, z1: reach });
    // Diagonal e chapa de reforço (triângulo) no plano ZY.
    const y0 = yTop - leg + 12, zEnd = reach * 0.82;
    add({ ...o, polyZY: [[b, y0], [b, y0 + 16], [zEnd - 34, yTop - b], [zEnd, yTop - b]], x0: x - w * 0.6, x1: x + w * 0.6 });
    add({ ...o, polyZY: [[b, yTop - leg * 0.55], [b, yTop - b], [reach * 0.4, yTop - b]], x0: x - 2.5, x1: x + 2.5 });
    for (const f of [0.35, 0.65]) screw(x, yTop - leg * f - 6, b + 2.5, 'z', { name: 'Ancoragem na parede (a dimensionar)', count: 'Ancoragem inferior na parede', x: 12 });
    for (const z of [20, p.depth - 24]) screw(x + (z === 20 ? 12 : 0), yTop - b - 2.5, z === 20 ? 24 : z, 'y', { name: 'Fixação inferior no quadro', count: 'Parafuso mão francesa × quadro' });
  });

  // Cantoneiras superiores, sobre o topo e contra a parede -------------------
  const A = K.angle;
  const up = { stage: 1, explode: [0, 460, 0] };
  L.modules.forEach((m) => [0.22, 0.78].forEach((f) => {
    let x = m.a + (m.b - m.a) * f;
    const knot = L.knots.find((k) => Math.abs(k - x) < A.width);
    if (knot !== undefined) x = knot + (f < 0.5 ? 1 : -1) * A.width; // evita apoiar sobre a emenda do topo
    const ang = Math.atan(L.top.slopeAt(x)), c = Math.cos(ang), s = Math.sin(ang);
    const y = p.topPanel ? L.top.y(x) : L.under(x);
    const h = Math.min(A.leg, p.gap - 25);
    if (h < 15) return;
    const rot = (u0, u1, v0, v1) => rect(u0, u1, v0, v1).map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
    const o = { name: 'Cantoneira superior', ...up };
    add({ ...o, count: 'Cantoneira superior', poly: rot(-A.width / 2, A.width / 2, 0, h), z0: 0, z1: A.bar });
    add({ ...o, poly: rot(-A.width / 2, A.width / 2, 0, A.bar), z0: A.bar, z1: A.leg });
    screw(x - (h * 0.6) * s, y + (h * 0.6) * c, A.bar + 2.5, 'z', { ...up, name: 'Ancoragem na parede (a dimensionar)', count: 'Ancoragem superior na parede' });
    screw(x - 6 * s, y + 6 * c, A.leg * 0.65, 'y', { ...up, count: 'Parafuso cantoneira × topo' });
  }));

  // Parafusos passantes de união entre módulos --------------------------------
  [1, 2].forEach((i) => [0.25, 0.75].forEach((f) => {
    const x = L.bounds[i], z = p.depth * f, half = p.thickness / 2 + K.battenThin;
    const y = L.under(x + half) - K.battenH / 2 - 4;
    const o = { stage: 3, explode: [i === 1 ? -90 : 90, 60, 0], name: 'Parafuso de união entre módulos', joint: true };
    add({ ...o, count: 'Parafuso passante de união', cyl: { axis: 'x', c: [x, y, z], r: K.bolt.r, len: 2 * half + 16 } });
    for (const s of [-1, 1]) add({ ...o, cyl: { axis: 'x', c: [x + s * (half + 2.5), y, z], r: K.bolt.headR, len: K.bolt.headH } });
  }));
  return parts;
}
