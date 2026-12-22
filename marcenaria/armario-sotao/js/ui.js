/** Painel lateral: monta os controles e repassa as ações ao aplicativo. */
import { K, RANGES } from './config.js';
import { STOCK } from './structure.js';
import { gaps, shelvesOf } from './shelves.js';

const el = (tag, props = {}, ...kids) => {
  const { data, aria, ...rest } = props;
  const n = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(data ?? {})) n.dataset[k] = v;
  for (const [k, v] of Object.entries(aria ?? {})) n.setAttribute(k === 'role' ? k : `aria-${k}`, v);
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
};
const nf = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const btn = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });

export const MODES = {
  completa: ['Visualização completa', 'Armário montado, com as portas fechadas. Clique em uma peça para ver as medidas dela.'],
  abertas: ['Portas abertas', 'Em verde, a área que cada porta percorre. Em vermelho, o giro que o teto ou a porta vizinha impede.'],
  interna: ['Estrutura interna', 'Portas ocultas: divisórias, prateleiras e reforços à vista.'],
  explodido: ['Explodido', 'Arraste o controle para afastar as peças na ordem de desmontagem.'],
  sustentacao: ['Estrutura de sustentação', 'Em vinho, mãos francesas, cantoneiras e parafusos. Em amarelo, os sarrafos. Fixações sem dimensionamento estrutural.'],
  ambiente: ['Ambiente', 'Armário no sótão. A porta preta e os prolongamentos do teto além do vão são ilustrativos.'],
};
const TABS = { ver: 'Visualizar', portas: 'Portas', medidas: 'Medidas', prateleiras: 'Prateleiras', corte: 'Corte', checagem: 'Checagem' };
const VIEWS = { iso: 'Isométrica', frontal: 'Frontal', lateral: 'Lateral', superior: 'Superior', interna: 'Interna' };

export function createUI(app) {
  const $ = (id) => document.getElementById(id);
  const content = $('content'), tabs = $('tabs'), sheet = $('sheet');
  let tab = 'ver';
  let live = [];                       // atualizações dos controles visíveis
  const bind = (f) => { live.push(f); f(); };

  for (const [id, name] of Object.entries(TABS)) {
    tabs.append(btn(name, () => { tab = id; render(); content.scrollTop = 0; }, { id: `tab-${id}`, aria: { role: 'tab', controls: 'content' } }));
  }
  document.querySelectorAll('[data-orbit]').forEach((b) => { b.onclick = () => app.stage.orbit(+b.dataset.orbit); });
  document.querySelectorAll('[data-zoom]').forEach((b) => { b.onclick = () => app.stage.zoom(+b.dataset.zoom); });
  $('center').onclick = () => app.view('centro');

  /** Campo numérico + deslizante. get/set trabalham na unidade exibida. */
  function field({ id, label, get, set, range, unit = 'mm' }) {
    const limits = () => (typeof range === 'function' ? range() : range);
    const n = el('input', { type: 'number', id, inputMode: 'decimal' });
    const r = el('input', { type: 'range', id: `${id}-r`, aria: { label } });
    const sync = () => {
      const [lo, hi, step = 1] = limits(), v = get();
      for (const i of [n, r]) { i.min = lo; i.max = hi; i.step = step; if (i !== document.activeElement || i === r) i.value = Math.round(v * 10) / 10; }
    };
    r.oninput = () => { set(+r.value); };
    n.onchange = () => { if (n.value !== '' && Number.isFinite(+n.value)) { const [lo, hi] = limits(); set(Math.min(hi, Math.max(lo, +n.value))); app.commit(); } n.value = Math.round(get() * 10) / 10; };
    n.onkeydown = (e) => { if (e.key === 'Enter') n.onchange(); };
    r.onchange = () => app.commit();
    bind(sync);
    return el('div', { className: 'field' }, el('label', { htmlFor: id, textContent: label }), el('span', { className: 'num' }, n, unit), r);
  }
  const param = (key, label, unit) => field({ id: `p-${key}`, label, unit, range: RANGES[key], get: () => app.params[key], set: (v) => app.change((p) => { p[key] = v; }) });
  const check = (id, label, get, set) => {
    const i = el('input', { type: 'checkbox', id, onchange: () => set(i.checked) });
    bind(() => { i.checked = get(); });
    return el('label', { className: 'check' }, i, label);
  };
  const h2 = (t) => el('h2', { textContent: t });
  const note = (t) => el('p', { className: 'note', textContent: t });

  const pages = {
    ver() {
      const modes = Object.entries(MODES).map(([id, [name]]) => {
        const b = btn(name, () => app.setMode(id), { id: `mode-${id}` });
        bind(() => b.setAttribute('aria-pressed', app.state.mode === id));
        return b;
      });
      const explode = field({ id: 'explode', label: 'Afastamento das peças', unit: '%', range: [0, 100, 1], get: () => app.state.explode * 100, set: (v) => app.setExplode(v / 100) });
      bind(() => { explode.hidden = app.state.mode !== 'explodido'; });
      const show = btn('Mostrar peças ocultas', () => app.showAll(), { id: 'show-all' });
      bind(() => { show.hidden = !app.cabinet.hidden.size; });
      return [
        h2('Modo'), el('div', { className: 'stackv' }, ...modes), explode,
        h2('Câmera'), el('div', { className: 'grid3' }, ...Object.entries(VIEWS).map(([id, n]) => btn(n, () => app.view(id), { id: `view-${id}` }))),
        note('Arraste para girar, use a roda para aproximar e o botão direito para mover.'),
        h2('Mostrar'),
        check('show-dims', 'Cotas', () => app.state.dims, (v) => app.setState({ dims: v })),
        check('show-paths', 'Trajetória das portas', () => app.state.paths, (v) => app.setState({ paths: v })),
        show,
      ];
    },
    portas() {
      const cards = app.model.doors.map((_, i) => {
        const lim = el('p');
        const toggle = btn('Abrir', () => { const d = app.model.doors[i]; app.openDoor(i, app.targets[i] > 0.5 ? 0 : d.max); }, { id: `door-${i}` });
        const f = field({ id: `angle-${i}`, label: 'Ângulo', unit: '°', range: () => [0, Math.floor(app.model.doors[i].max), 1], get: () => app.targets[i], set: (v) => app.openDoor(i, v) });
        const sel = el('select', { id: `hinge-${i}`, aria: { label: `Lado da dobradiça da porta ${i + 1}` }, onchange: () => { app.change((p) => { p.hinges[i] = sel.value; }); app.commit(); } },
          el('option', { value: 'L', textContent: 'Dobradiça à esquerda' }), el('option', { value: 'R', textContent: 'Dobradiça à direita' }));
        bind(() => {
          const d = app.model.doors[i];
          sel.value = app.params.hinges[i];
          toggle.textContent = app.targets[i] > 0.5 ? 'Fechar' : 'Abrir';
          lim.className = `limit ${d.reason === 'teto' ? 'teto' : ''}`;
          lim.textContent = `Abre até ${Math.floor(d.max)}° (${{ teto: 'limite do teto', 'porta vizinha': 'limite da porta vizinha' }[d.reason] ?? 'ângulo máximo escolhido'})`;
        });
        return el('div', { className: 'card' }, el('div', { className: 'row' }, el('strong', { textContent: `Porta ${i + 1}, módulo ${(i >> 1) + 1}` }), toggle), lim, f, el('div', { className: 'row' }, sel));
      });
      return [
        el('div', { className: 'grid2' }, btn('Abrir todas', () => app.openAll(1), { id: 'open-all', className: 'primary' }), btn('Fechar todas', () => app.openAll(0), { id: 'close-all' })),
        param('maxDoorAngle', 'Ângulo máximo desejado', '°'), param('ceilingMargin', 'Distância mínima ao teto'),
        note('Com a dobradiça no lado baixo do teto, a ponta alta da folha avança para onde o teto é mais baixo, e por isso ela abre menos.'),
        ...cards,
      ];
    },
    medidas() {
      const confirm = (k, label) => check(`conf-${k}`, label, () => app.params.confirmed[k], (v) => { app.change((p) => { p.confirmed[k] = v; }); app.commit(); });
      const undo = btn('Desfazer', () => app.undo(), { id: 'undo' });
      bind(() => { undo.disabled = !app.canUndo(); });
      return [
        el('div', { className: 'grid2' }, undo, btn('Restaurar projeto', () => app.reset(), { id: 'reset' })),
        h2('Teto'), param('ceilingA', 'Ponto A, altura à esquerda'), param('ceilingBx', 'Ponto B, distância da esquerda'), param('ceilingB', 'Ponto B, altura'), param('ceilingC', 'Ponto C, altura à direita'), param('availableLength', 'Comprimento disponível'),
        h2('Armário'), param('length', 'Comprimento total'), param('depth', 'Profundidade'), param('thickness', 'Espessura da madeira'), param('gap', 'Folga até o teto'), param('floorClearance', 'Altura livre do piso (estimada)'),
        check('top-panel', 'Tampo superior fechado', () => app.params.topPanel, (v) => { app.change((p) => { p.topPanel = v; }); app.commit(); }),
        h2('Divisórias'), ...[0, 1].map((i) => field({ id: `divider-${i}`, label: `Divisória ${i + 1}, a partir da esquerda`, get: () => app.params.dividers[i], set: (v) => app.change((p) => { p.dividers[i] = v; }),
          range: () => (i ? [app.params.dividers[0] + 350, app.params.length - 350, 1] : [350, app.params.dividers[1] - 350, 1]) })),
        param('brackets', 'Mãos francesas', 'un.'),
        h2('Conferido no local'), note('Marque o que já foi medido de novo. As peças que dependem disso passam de "estimado" para "definitivo" no plano de corte.'),
        confirm('ceiling', 'Alturas do teto (A, B e C)'), confirm('length', 'Comprimento do vão'), confirm('suspension', 'Altura livre do piso'),
      ];
    },
    prateleiras() {
      const out = [note('A altura vai do tampo da base até a face de baixo da prateleira.')];
      app.model.L.modules.forEach((m, mi) => {
        const free = el('p', { className: 'note' });
        bind(() => { free.textContent = 'Vãos livres: ' + gaps(app.model.L)[mi].map((g) => `${nf(g.clear)}${g.closed ? '' : ' (topo, lado baixo)'}`).join(', ') + ' mm'; });
        out.push(h2(`Módulo ${mi + 1}`), free);
        shelvesOf(app.model.L, mi).forEach(({ id }, k) => {
          const get = () => app.params.shelves.find((s) => s.id === id);
          const sel = el('select', { id: `rail-${id}`, aria: { label: 'Posição do reforço frontal' }, onchange: () => { app.change(() => { get().rail = sel.value; }); app.commit(); } },
            el('option', { value: 'below', textContent: 'Reforço embaixo' }), el('option', { value: 'above', textContent: 'Reforço em cima' }));
          bind(() => { if (get()) sel.value = get().rail; });
          out.push(el('div', { className: 'card' },
            el('div', { className: 'row' }, el('strong', { textContent: `Prateleira ${mi + 1}.${k + 1}` }), btn('Remover', () => { app.removeShelf(id); render(); }, { id: `del-${id}` })),
            field({ id: `shelf-${id}`, label: 'Altura', range: () => [K.minShelfSpace, app.model.L.modules[mi].hMax, 1], get: () => get()?.h ?? 0, set: (v) => app.change(() => { get().want = v; }) }), el('div', { className: 'row' }, sel)));
        });
        out.push(btn('Adicionar prateleira', () => { app.addShelf(mi); render(); }, { id: `add-${mi}` }));
      });
      return out;
    },
    corte() {
      const fig = el('div', { className: 'figures' }), alert = el('p', { className: 'alert' }), lin = el('p', { className: 'note' });
      bind(() => {
        const T = app.cut.totals, f = (v, t) => el('div', {}, el('b', { textContent: v }), t);
        fig.replaceChildren(f(nf(T.boardsToBuy), `tábuas de ${nf(app.params.stockBoard)} mm para comprar`), f(nf(T.boardsExisting), 'tábuas existentes usadas'),
          f(`${nf(T.usage * 100, 1)}%`, 'de aproveitamento'), f(`${nf(T.loss * 1000, 1)} L`, 'de madeira perdida em cortes e sobras'),
          f(`${nf(T.volume, 3)} m³`, 'de madeira nas peças'), f(`${nf(T.mass)} kg`, `de peso próprio, estimado com ${K.pineDensity} kg/m³, sem ferragens e painéis`));
        lin.textContent = `Metros lineares: ${nf(T.linear.b4040, 1)} m de 40 × 40, ${nf(T.linear.b4030, 1)} m de 40 × 30 e ${nf(T.linear.b6025, 1)} m de moldura 60 × 25.`;
        alert.hidden = !T.oversize.length;
        alert.textContent = `${T.oversize.length} peça(s) maior(es) que a barra comercial: ${[...new Set(T.oversize)].join(', ')}. Use barras mais longas ou preveja emenda.`;
      });
      return [alert, fig, lin,
        el('div', { className: 'stackv' }, btn('Ver plano de corte completo', openSheet, { id: 'open-sheet', className: 'primary' })),
        el('div', { className: 'grid2', style: 'margin-top:8px' }, btn('Baixar CSV', () => app.export('csv'), { id: 'csv' }), btn('Baixar PDF', () => app.export('pdf'), { id: 'pdf' })),
        h2('Material comercial'), note('Confirme com a madeireira. 3.000 mm é uma estimativa.'),
        param('stockBoard', 'Comprimento das tábuas'), param('stockBatten', 'Comprimento dos sarrafos'), param('kerf', 'Largura do corte da serra')];
    },
    checagem() {
      const ul = el('ul', { className: 'checks' });
      const order = { error: 0, warn: 1, ok: 2, info: 3 };
      bind(() => ul.replaceChildren(...[...app.checks].sort((a, b) => order[a.level] - order[b.level]).map((c) => el('li', { className: c.level }, el('b', { textContent: c.title }), c.detail))));
      return [note('Verificações refeitas a cada mudança de medida.'), ul];
    },
  };

  function render() {
    live = [];
    content.replaceChildren(...pages[tab]());
    for (const id of Object.keys(TABS)) $(`tab-${id}`).setAttribute('aria-selected', id === tab);
    chrome();
  }

  /** Elementos fora das abas: resumo, dica e contagem de alertas. */
  function chrome() {
    const p = app.params;
    $('summary').textContent = `${nf(p.length)} × ${nf(p.depth)} mm, altura de ${nf(app.model.L.top.y(app.model.L.x0) - app.model.L.frameBottom)} a ${nf(app.model.L.top.y(app.model.L.x1) - app.model.L.frameBottom)} mm`;
    $('hint').textContent = MODES[app.state.mode][1];
    const err = app.checks.filter((c) => c.level === 'error').length, warn = app.checks.filter((c) => c.level === 'warn').length;
    const t = $('tab-checagem');
    t.replaceChildren('Checagem');
    if (err || warn) t.append(el('span', { className: `badge ${err ? 'error' : ''}`, textContent: err || warn, title: err ? 'erros' : 'avisos' }));
  }

  function openSheet() {
    const { list, groups, hardware } = app.cut;
    const table = (head, rows, numeric = []) => el('div', { className: 'scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, ...head.map((h, i) => el('th', { textContent: h, className: numeric.includes(i) ? 'n' : '' })))),
      el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c, i) => (c instanceof Node ? el('td', {}, c) : el('td', { textContent: c, className: numeric.includes(i) ? 'n' : '' }))))))));
    const body = el('div', { className: 'body' },
      el('p', { className: 'note', textContent: 'Medidas em mm. Peças inclinadas trazem o comprimento do blank, de ponta a ponta, já com a sobra do corte a prumo.' }),
      table(['Identificação', 'Qtd.', 'Compr.', 'Larg.', 'Esp.', 'Material', 'Aplicação', 'Origem', 'Situação'],
        list.map((r) => [r.name, r.qty, nf(r.len), nf(r.wid), nf(r.thk), `${r.material}, ${r.section.toLowerCase()}`, r.app, r.source,
          el('span', { className: r.pending.length ? 'est' : 'def', textContent: r.pending.length ? `Estimado: ${r.pending.join(', ')}` : 'Definitivo' })]), [1, 2, 3, 4]));
    for (const g of groups) {
      const bars = g.bars.filter((b) => b.pieces.length);
      body.append(el('h3', { textContent: `${g.label}: ${bars.length} ${g.existing ? 'já disponíveis' : 'para comprar'}, ${nf(g.usage * 100, 1)}% aproveitado` }),
        el('div', { className: `bars ${g.existing ? 'existing' : ''}` }, ...bars.map((b) => el('div', { className: 'bar', title: `Sobra: ${nf(b.free)} mm` },
          ...b.pieces.map((q) => el('span', { textContent: `${nf(q.len)} ${q.name}`, title: `${q.name}: ${nf(q.len)} mm`, style: `width:${(q.len / b.len) * 100}%` }))))));
      if (g.oversize.length) body.append(el('p', { className: 'alert', textContent: `Não cabem na barra: ${g.oversize.map((q) => `${q.name} (${nf(q.len)})`).join(', ')}` }));
    }
    body.append(el('h3', { textContent: 'Ferragens representadas (quantidade visual, não dimensionada)' }), table(['Item', 'Qtd.'], hardware.map((h) => [h.name, h.qty]), [1]));
    sheet.replaceChildren(el('header', {}, el('h2', { id: 'sheetTitle', textContent: 'Plano de corte' }),
      btn('Baixar CSV', () => app.export('csv')), btn('Baixar PDF', () => app.export('pdf')), btn('Fechar', () => sheet.close())), body);
    sheet.showModal();
  }

  function showPart(part) {
    const box = $('part');
    box.hidden = !part;
    if (!part) return;
    const row = part.cut && app.cut.list.find((r) => r.ids.includes(part.id));
    const dl = el('dl');
    const put = (a, b) => dl.append(el('dt', { textContent: a }), el('dd', { textContent: b }));
    if (part.detail) put('Posição', part.detail);
    if (row) { put('Medidas', `${nf(row.len)} × ${nf(row.wid)} × ${nf(row.thk)} mm`); put('Origem', row.source); put('Situação', row.pending.length ? `Estimado: ${row.pending.join(', ')}` : 'Definitivo'); }
    put('Material', STOCK[part.stock]);
    if (part.stock === 'metal') put('Atenção', 'representação visual, sem dimensionamento');
    box.replaceChildren(el('h3', { textContent: part.name }), dl, btn('Ocultar peça', () => app.hidePart(part)), btn('×', () => app.select(null), { className: 'close', aria: { label: 'Fechar' } }));
  }

  return {
    render, showPart,
    refresh() { live.forEach((f) => f()); chrome(); },
    message(t) { $('hint').textContent = t; },
  };
}
