/** Cotas e trajetória das portas. */
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/CSS2DRenderer.js';
import { doorPoint } from './doors.js';
import { gaps } from './shelves.js';

const fmt = (v) => Math.round(v).toLocaleString('pt-BR');

export class Annotations {
  constructor(scene) {
    this.dims = new THREE.Group();
    this.paths = new THREE.Group();
    scene.add(this.dims, this.paths);
    this.line = new THREE.LineBasicMaterial({ color: '#74202f' });
    this.ok = new THREE.LineBasicMaterial({ color: '#1f7a4d' });
    this.bad = new THREE.LineBasicMaterial({ color: '#d11a2a' });
    this.sector = new THREE.MeshBasicMaterial({ color: '#2a9d68', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    this.sectorBad = new THREE.MeshBasicMaterial({ color: '#d11a2a', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
  }

  clear(g) {
    g.traverse((o) => { o.geometry?.dispose(); if (o.isCSS2DObject) o.element.remove(); });
    g.clear();
  }

  /** Linha de cota entre dois pontos, com tiques e texto. */
  dim(a, b, text, tick = [0, 1, 0]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), t = new THREE.Vector3(...tick).multiplyScalar(22);
    const pts = [A, B, A.clone().sub(t), A.clone().add(t), B.clone().sub(t), B.clone().add(t)];
    this.dims.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), this.line));
    const el = document.createElement('div');
    el.className = 'dim'; el.textContent = text;
    const label = new CSS2DObject(el);
    label.position.copy(A).lerp(B, 0.5);
    this.dims.add(label);
  }

  build(model) {
    const { L, doors, params: p } = model;
    this.clear(this.dims); this.clear(this.paths);
    const z = p.depth + 40, C = L.ceiling.y;
    const X = [1, 0, 0];
    this.dim([-170, 0, z], [-170, C(0), z], `A ${fmt(C(0))}`, X);
    this.dim([p.ceilingBx, C(p.ceilingBx) + 4, z], [p.ceilingBx, C(p.ceilingBx) + 90, z], `B ${fmt(p.ceilingB)}, a ${fmt(p.ceilingBx)}`, X);
    for (const x of [L.x0 + 30, L.x1 - 30]) this.dim([x, L.top.y(x), z], [x, C(x), z], fmt(C(x) - L.top.y(x)), X);
    this.dim([p.availableLength + 190, 0, z], [p.availableLength + 190, C(p.availableLength), z], `C ${fmt(p.ceilingC)}`, X);
    this.dim([L.x0, 60, z], [L.x1, 60, z], fmt(p.length));
    L.modules.forEach((m) => this.dim([m.a, L.frameBottom - 60, z], [m.b, L.frameBottom - 60, z], `M${m.index + 1} · ${fmt(m.b - m.a)}`));
    this.dim([L.x1 + 45, L.baseTop, 0], [L.x1 + 45, L.baseTop, p.depth], fmt(p.depth));
    this.dim([L.x0 - 35, 0, z], [L.x0 - 35, L.frameBottom, z], fmt(L.frameBottom), X);
    gaps(L).forEach((list, i) => list.filter((g) => g.closed).forEach((g) => {
      const x = L.modules[i].xl + 90, y = L.baseTop + g.from;
      this.dim([x, y, p.depth + 4], [x, y + g.clear, p.depth + 4], fmt(g.clear), X);
    }));

    // Trajetória: verde até o limite, vermelho no trecho impedido até o ângulo pedido.
    for (const d of doors) {
      const s = d.side === 'L' ? 1 : -1;
      const yTop = L.top.y(d.xh + s * d.w), yLow = d.yb - 3;
      const arc = (a0, a1, y) => Array.from({ length: 33 }, (_, i) => { const [x, zz] = doorPoint(d, d.w, 0, a0 + ((a1 - a0) * i) / 32); return new THREE.Vector3(x, y, zz); });
      const draw = (a0, a1, line, fill) => {
        if (a1 - a0 < 0.5) return;
        const low = arc(a0, a1, yLow);
        this.paths.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(arc(a0, a1, yTop)), line), new THREE.Line(new THREE.BufferGeometry().setFromPoints(low), line));
        const pos = [];
        for (let i = 0; i < 32; i++) pos.push(d.xh, yLow, d.zf, ...low[i].toArray(), ...low[i + 1].toArray());
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        this.paths.add(new THREE.Mesh(g, fill));
      };
      draw(0, d.max, this.ok, this.sector);
      draw(d.max, p.maxDoorAngle, this.bad, this.sectorBad);
    }
  }

  show(dims, paths) {
    this.dims.visible = dims; this.paths.visible = paths;
    this.dims.traverse((o) => { if (o.isCSS2DObject) o.visible = dims; });
  }
}
