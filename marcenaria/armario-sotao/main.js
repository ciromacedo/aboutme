/** Ponto de entrada: liga o modelo paramétrico, a cena 3D e o painel. */
import * as THREE from 'three';
import { DEFAULTS, clone } from './js/config.js';
import { buildModel } from './js/cabinet.js';
import { buildCutList } from './js/cutlist.js';
import { validate } from './js/validate.js';
import { gaps } from './js/shelves.js';
import { createStage } from './js/scene.js';
import { createMaterials } from './js/materials.js';
import { createLighting } from './js/lighting.js';
import { CabinetView } from './js/meshes.js';
import { RoomView } from './js/environment.js';
import { Annotations } from './js/annotations.js';
import { createUI, MODES } from './js/ui.js';
import { exportCSV, exportPDF } from './js/export.js';

const KEY = 'armario-sotao-v1';
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.shelves && s.dividers?.length === 2 && s.hinges?.length === 6) return { ...clone(DEFAULTS), ...s, confirmed: { ...DEFAULTS.confirmed, ...s.confirmed } };
  } catch { /* sem armazenamento: usa o projeto padrão */ }
  return clone(DEFAULTS);
}

const stage = createStage(document.getElementById('viewer'));
const materials = createMaterials();
const lights = createLighting(stage.renderer, stage.scene);
const cabinet = new CabinetView(stage.scene, materials);
const room = new RoomView(stage.scene, materials);
const notes = new Annotations(stage.scene);

const app = {
  stage, cabinet,
  params: load(), model: null, cut: null, checks: [],
  state: { mode: 'completa', explode: 0, dims: false, paths: false },
  targets: Array(6).fill(0),            // ângulo pedido de cada porta
  angles: Array(6).fill(0),             // ângulo atual, animado
  explodeNow: 0,
  history: [],

  // Dimensões ---------------------------------------------------------------
  change(edit) { edit(this.params); schedule(); },
  /** Registra um passo de desfazer quando o usuário termina o ajuste. */
  commit() {
    flush();
    const s = JSON.stringify(this.params);
    if (s === this.history.at(-1)) return;
    this.history.push(s);
    if (this.history.length > 60) this.history.shift();
    try { localStorage.setItem(KEY, s); } catch { /* opcional */ }
    ui.refresh();
  },
  canUndo() { return this.history.length > 1; },
  undo() {
    if (!this.canUndo()) return;
    this.history.pop();
    this.params = JSON.parse(this.history.at(-1));
    try { localStorage.setItem(KEY, this.history.at(-1)); } catch { /* opcional */ }
    rebuild(); ui.render();
  },
  reset() { this.params = clone(DEFAULTS); rebuild(); this.commit(); ui.render(); },
  addShelf(m) {
    const g = gaps(this.model.L)[m].sort((a, b) => b.clear - a.clear)[0];
    const id = Math.max(0, ...this.params.shelves.map((s) => s.id)) + 1;
    this.params.shelves.push({ id, module: m, h: Math.round(g.from + g.clear / 2), rail: 'below' });
    rebuild(); this.commit();
  },
  removeShelf(id) { this.params.shelves = this.params.shelves.filter((s) => s.id !== id); rebuild(); this.commit(); },

  // Portas ------------------------------------------------------------------
  openDoor(i, deg) {
    if (cabinet.hideDoors || this.state.mode === 'explodido') this.setMode('completa');
    this.targets[i] = Math.min(deg, this.model.doors[i].max);
    ui.refresh(); stage.request();
  },
  openAll(f) {
    if (cabinet.hideDoors || this.state.mode === 'explodido') this.setMode('completa');
    this.targets = this.model.doors.map((d) => d.max * f);
    ui.refresh(); stage.request();
  },

  // Visualização --------------------------------------------------------------
  setMode(mode) {
    const s = this.state;
    s.mode = mode;
    s.explode = mode === 'explodido' ? 1 : 0;
    s.paths = mode === 'abertas';
    if (mode !== 'ambiente') this.targets = this.model.doors.map((d) => (mode === 'abertas' ? d.max : 0));
    cabinet.support = mode === 'sustentacao';
    cabinet.hideDoors = mode === 'interna' || mode === 'sustentacao';
    this.select(null);
    applyState();
    this.view(mode === 'sustentacao' ? 'baixo' : 'iso');
  },
  setState(o) { Object.assign(this.state, o); applyState(); },
  setExplode(f) { this.state.explode = f; stage.request(); ui.refresh(); },
  view(id, immediate) {
    const { L, params: p } = this.model;
    if (id === 'interna' && !cabinet.hideDoors) { this.setMode('interna'); }
    const boom = this.state.mode === 'explodido', amb = this.state.mode === 'ambiente';
    const top = L.top.y(L.x0), cx = (L.x0 + L.x1) / 2, W = p.length;
    const mid = new THREE.Vector3(cx, (top + L.frameBottom) / 2 - 60, p.depth / 2);
    if (boom) mid.set(cx, 760, 880);
    if (amb) mid.set(cx - 260, 830, 300);
    const go = (dir, w, h, t = mid) => stage.flyTo(t, new THREE.Vector3(...dir), w, h, immediate);
    const w = W * (boom ? 1.75 : amb ? 1.6 : 1.14), h = (top + 200) * (boom ? 1.5 : 1.08);
    ({
      frontal: () => go([0, 0, 1], w + 300, h),
      lateral: () => go([1, 0.02, 0], boom ? 2600 : 1500, h * 1.75),
      superior: () => go([0, 1, 0.0012], w, 1500),
      iso: () => boom ? go([-0.95, 0.85, 1], w * 0.92, h * 1.12) : amb ? go([-0.2, -0.015, 1], w * 1.02, h * 1.1) : go([-0.42, 0.26, 1], w * 1.02, h * 1.08),
      baixo: () => go([-0.45, -0.16, 1], w, h, mid.clone().setY(mid.y - 60)),
      interna: () => go([0.12, 0.1, 1], W * 0.5, 1150, new THREE.Vector3(L.modules[0].mid + W * 0.1, L.baseTop + 480, p.depth / 2)),
      centro: () => {
        const d = stage.camera.position.clone().sub(stage.controls.target).normalize();
        go(d.toArray(), w, h);
      },
    })[id]();
  },

  // Inspeção --------------------------------------------------------------------
  select(mesh) { cabinet.selected = mesh; cabinet.refresh(); ui.showPart(mesh?.userData.part ?? null); stage.request(); },
  hidePart(part) { cabinet.hidden.add(part.id); this.select(null); ui.refresh(); },
  showAll() { cabinet.hidden.clear(); cabinet.refresh(); ui.refresh(); stage.request(); },

  async export(kind) {
    try { await (kind === 'csv' ? exportCSV(this.cut) : exportPDF(this.model, this.cut)); }
    catch (e) { ui.message(`Não foi possível exportar: ${e.message}`); }
  },
};

const ui = createUI(app);

function applyState() {
  const { mode, dims, paths } = app.state;
  room.show(mode === 'explodido' ? 'none' : mode === 'ambiente' ? 'full' : 'soft');
  notes.show(dims && mode !== 'explodido', paths && mode !== 'explodido');
  cabinet.refresh();
  ui.refresh();
  stage.request();
}

/** Recalcula tudo a partir dos parâmetros. */
function rebuild() {
  const n = app.model?.parts.length;
  app.model = buildModel(app.params);
  app.cut = buildCutList(app.model);
  app.checks = validate(app.model);
  if (n !== app.model.parts.length) cabinet.hidden.clear();   // os índices das peças mudaram
  if (cabinet.selected) ui.showPart(null);
  // Portas abertas ao máximo acompanham o novo limite; as demais só são reduzidas.
  app.targets = app.targets.map((t, i) => (app.state.mode === 'abertas' ? app.model.doors[i].max : Math.min(t, app.model.doors[i].max)));
  app.angles = app.angles.map((a, i) => Math.min(a, app.model.doors[i].max));
  cabinet.build(app.model);
  room.build(app.model.L);
  notes.build(app.model);
  lights.fit(app.params.availableLength);
  app.angles.forEach((a, i) => cabinet.setDoor(i, a));
  cabinet.setExplode(app.explodeNow);
  applyState();
}
let pending = 0;
const schedule = () => { pending ||= requestAnimationFrame(() => { pending = 0; rebuild(); }); };
const flush = () => { if (pending) { cancelAnimationFrame(pending); pending = 0; rebuild(); } };

// Animação das portas e da vista explodida.
stage.onTick((dt, instant) => {
  let busy = false;
  app.targets.forEach((t, i) => {
    const d = t - app.angles[i];
    if (Math.abs(d) < 0.01) return;
    app.angles[i] = instant || Math.abs(d) < 0.15 ? t : app.angles[i] + d * (1 - Math.exp(-dt * 5));
    cabinet.setDoor(i, app.angles[i]); busy = true;
  });
  const e = app.state.explode - app.explodeNow;
  if (Math.abs(e) > 1e-4) {
    app.explodeNow = instant || Math.abs(e) < 0.002 ? app.state.explode : app.explodeNow + e * (1 - Math.exp(-dt * 4));
    cabinet.setExplode(app.explodeNow); busy = true;
  }
  return busy;
});

// Clique (sem arrastar) seleciona uma peça.
const canvas = stage.renderer.domElement;
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || e.button || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), stage.camera);
  app.select(cabinet.pick(ray));
});
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); app.undo(); }
});

rebuild();
app.commit();
ui.render();
app.view('iso', true);
document.getElementById('loading').remove();
window.armario = app;                    // acesso pelo console, para inspeção
