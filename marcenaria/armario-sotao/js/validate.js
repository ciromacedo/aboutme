/** Validação geométrica do modelo. Retorna [{ level, title, detail }]. */
import { K } from './config.js';
import { prismOverlap } from './geometry2d.js';
import { doorPoint, doorsOverlap, pairCollides } from './doors.js';
import { gaps, needsMullion } from './shelves.js';

const mm = (v) => `${Math.round(v * 10) / 10}`.replace('.', ',') + ' mm';

/** Pares de peças que se atravessam mais que `tol` mm (armário fechado). */
export function interferences(model, tol = 0.2) {
  const solid = model.parts.filter((q) => q.poly && !q.joint);
  const hits = [];
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const d = prismOverlap(solid[i], solid[j]);
    if (d > tol) hits.push({ a: solid[i], b: solid[j], d });
  }
  return hits;
}

/** Menor distância vertical porta × teto e menor Z da folha no giro completo. */
export function doorSweep(L, d, step = 1) {
  let clearance = Infinity, minZ = Infinity;
  const s = d.side === 'L' ? 1 : -1;
  for (let a = 0; ; a = Math.min(a + step, d.max)) {
    for (let k = 0; k <= 40; k++) for (const n of [0, -K.door.frameT]) {
      const u = (d.w * k) / 40, [x, z] = doorPoint(d, u, n, a);
      clearance = Math.min(clearance, L.ceiling.y(x) - L.top.y(d.xh + s * u));
      minZ = Math.min(minZ, z);
    }
    if (a >= d.max) break;
  }
  return { clearance, minZ };
}

export function validate(model) {
  const { L, params: p, doors, parts } = model;
  const out = [];
  const add = (level, title, detail) => out.push({ level, title, detail });
  const test = (ok, title, detail, bad = 'error') => add(ok ? 'ok' : bad, title, detail);

  let g0 = Infinity, g1 = -Infinity;
  for (let i = 0; i <= 400; i++) {
    const x = L.x0 + (p.length * i) / 400, g = L.ceiling.y(x) - L.top.y(x);
    g0 = Math.min(g0, g); g1 = Math.max(g1, g);
  }
  test(g0 >= p.gap - 0.1 && g1 <= p.gap + K.chordTolerance + 0.1, 'Folga ao teto', `${mm(g0)} a ${mm(g1)} na vertical, ao longo de todo o perfil`);

  const hits = interferences(model);
  test(!hits.length, 'Interferência entre peças', hits.length ? hits.slice(0, 3).map((h) => `${h.a.name} × ${h.b.name}`).join('; ') : `nenhuma, em ${parts.filter((q) => q.poly && !q.joint).length} sólidos comparados par a par`);

  const sw = doors.map((d) => doorSweep(L, d));
  const c = Math.min(...sw.map((s) => s.clearance));
  test(c >= Math.min(p.ceilingMargin, p.gap) - 0.6 && doors.every((d) => d.max > 0), 'Portas × teto', `menor distância durante o giro: ${mm(c)}`);
  test(Math.min(...sw.map((s) => s.minZ)) >= p.depth - 0.01, 'Portas × prateleiras e divisórias', 'as folhas giram sempre à frente da estrutura');
  let pair = false;
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
    if (j === i + 1 ? pairCollides(doors[i], doors[j]) : doorsOverlap(doors[i], doors[i].max, doors[j], doors[j].max) > 0.05) pair = true;
  }
  test(!pair, 'Portas × portas', pair ? 'há folhas que se tocam' : 'nenhuma combinação de ângulos causa contato');

  const G = gaps(L).flatMap((list, m) => list.filter((g) => g.closed).map((g) => ({ ...g, m })));
  const big = G.filter((g) => g.clear >= K.requiredGap).sort((a, b) => b.net - a.net)[0];
  if (!big) add('error', 'Vão livre de 900 mm', 'nenhum módulo tem 900 mm entre superfícies de prateleiras');
  else if (big.net < K.requiredGap) add('warn', 'Vão livre de 900 mm', `módulo ${big.m + 1}: ${mm(big.clear)} entre superfícies, mas só ${mm(big.net)} passam pela frente por causa do reforço`);
  else add('ok', 'Vão livre de 900 mm', `módulo ${big.m + 1}: ${mm(big.clear)} entre superfícies, sem reforço no caminho`);
  if (G.some((g) => g.net < 40)) add('error', 'Prateleiras muito próximas', 'há prateleiras sobrepostas ou sem espaço útil entre elas');

  const base = parts.filter((q) => q.app === 'Base');
  const joint = base.length === 4 && base[0].cut[0] <= K.existingBoards.length;
  test(joint && p.thickness === 15, 'Base com as 4 tábuas existentes', joint ? `4 peças de ${mm(base[0].cut[0])}, corte de ${mm(K.existingBoards.length - base[0].cut[0])} em cada tábua` : 'as dimensões atuais não cabem nas tábuas de 1.480 mm', 'warn');

  if (p.length >= p.availableLength - 4) add('warn', 'Sem folga lateral', 'o armário tem o comprimento exato do vão. Se houver parede ou batente nas pontas, reduza o comprimento para conseguir instalar');
  for (const d of doors) if (d.max < 85) add('warn', `Porta ${d.index + 1} abre até ${Math.floor(d.max)}°`, d.reason === 'teto' ? 'a dobradiça está no lado baixo e a ponta alta da folha alcança o teto' : `limitada por: ${d.reason}`);
  L.modules.forEach((m) => { if (needsMullion(p, m.index)) add('warn', `Montante central no módulo ${m.index + 1}`, 'necessário para a dobradiça no meio; divide a passagem frontal do módulo'); });
  if (L.chord > 0.1) add('info', 'Ponto B dentro de um módulo', `tampo, travessa e porta seguem retos sobre o ponto B; a folga aumenta até ${mm(L.chord)} ali`);
  add('info', 'Dobradiças em divisória de 15 mm', 'fixe pela face lateral, com parafusos curtos e desencontrados; não parafuse no topo da tábua');
  add('info', 'Fixação não dimensionada', 'carga das mãos francesas, buchas e resistência da alvenaria exigem cálculo próprio');
  return out;
}
