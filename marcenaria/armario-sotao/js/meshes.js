/** Converte as peças do modelo (dados) em malhas Three.js. 1 unidade = 1 mm. */
import * as THREE from 'three';
import { materialFor } from './materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Prisma com normais planas e UV em milímetros, alinhado ao veio. */
function prismGeometry(part, seed) {
  const zy = !!part.polyZY;
  let poly = part.poly ?? part.polyZY;
  let area = 0;
  poly.forEach(([x, y], i) => { const [a, b] = poly[(i + 1) % poly.length]; area += x * b - a * y; });
  if (area < 0) poly = poly.slice().reverse();
  const [w0, w1] = zy ? [-part.x1, -part.x0] : [part.z0, part.z1];
  const P = zy ? (u, v, w) => V(-w, v, u) : (u, v, w) => V(u, v, w);

  let g = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) }[part.grain] ?? V(1, 0, 0);
  if (part.grain === 'slope') { const [a, b] = part.poly; g = V(b[0] - a[0], b[1] - a[1], 0).normalize(); }
  const ou = (seed * 0.377) % 1, ov = (seed * 0.619) % 1;
  const pos = [], nor = [], uv = [];
  const face = (pts, tris) => {
    const n = pts[tris[1]].clone().sub(pts[tris[0]]).cross(pts[tris[2]].clone().sub(pts[tris[0]])).normalize();
    const c = n.clone().cross(g), end = c.length() < 0.3;
    if (end) c.set(n.y ? 1 : 0, n.y ? 0 : 1, 0); else c.normalize();
    for (const i of tris) {
      const p = pts[i];
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      if (part.stock === 'panel') uv.push(p.x / 170, p.y / 170);
      else if (end) uv.push(ou + p.z / 9000, ov + p.dot(c) / 300);
      else uv.push(ou + p.dot(g) / 1300, ov + p.dot(c) / 520);
    }
  };
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []).flat();
  face(poly.map(([u, v]) => P(u, v, w1)), tris);
  face(poly.map(([u, v]) => P(u, v, w0)), tris.slice().reverse());
  poly.forEach(([u, v], i) => {
    const [a, b] = poly[(i + 1) % poly.length];
    face([P(u, v, w0), P(a, b, w0), P(a, b, w1), P(u, v, w1)], [0, 1, 2, 0, 2, 3]);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

function cylinderGeometry({ axis, c, r, len }) {
  const geo = new THREE.CylinderGeometry(r, r, len, 14);
  if (axis === 'x') geo.rotateZ(Math.PI / 2);
  if (axis === 'z') geo.rotateX(Math.PI / 2);
  return geo.translate(...c);
}

export class CabinetView {
  constructor(scene, materials) {
    this.M = materials;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.meshes = []; this.pivots = [];
    this.support = false; this.hideDoors = false; this.selected = null;
    this.hidden = new Set();
  }

  build(model) {
    this.root.traverse((o) => o.geometry?.dispose());
    this.root.clear();
    this.meshes = []; this.selected = null;
    this.pivots = model.doors.map((d) => {
      const g = new THREE.Group();
      g.position.set(d.xh, 0, d.zf);
      g.userData = { door: d, home: g.position.clone() };
      this.root.add(g);
      return g;
    });
    for (const part of model.parts) {
      const geo = part.cyl ? cylinderGeometry(part.cyl) : prismGeometry(part, part.id + 1);
      const mesh = new THREE.Mesh(geo);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.part = part;
      if (!part.cyl) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), this.M.edge));
      const pivot = this.pivots[part.door];
      if (pivot) { const { xh, zf } = pivot.userData.door; geo.translate(-xh, 0, -zf); mesh.children[0]?.geometry.translate(-xh, 0, -zf); }
      (pivot ?? this.root).add(mesh);
      this.meshes.push(mesh);
    }
    this.refresh();
  }

  /** Reaplica visibilidade e materiais conforme modo, seleção e peças ocultas. */
  refresh() {
    for (const m of this.meshes) {
      const q = m.userData.part;
      const isDoor = q.group === 'door' || q.group === 'hardware';
      m.visible = !(isDoor && this.hideDoors) && !this.hidden.has(q.id);
      m.material = m === this.selected ? this.M.selected : materialFor(this.M, q, this.support);
      m.castShadow = m.material !== this.M.ghost;
      if (m.children[0]) m.children[0].material = m.material === this.M.ghost ? this.M.edgeGhost : this.M.edge;
    }
  }

  setDoor(i, deg) {
    const g = this.pivots[i];
    if (g) g.rotation.y = (g.userData.door.side === 'L' ? -1 : 1) * THREE.MathUtils.degToRad(deg);
  }

  /** f de 0 a 1. As etapas saem em sequência: portas, tampo, prateleiras, divisórias, base, quadro. */
  setExplode(f) {
    const k = (stage) => { const t = THREE.MathUtils.clamp(f * 3.5 - stage * 0.5, 0, 1); return t * t * (3 - 2 * t); };
    for (const m of this.meshes) {
      const q = m.userData.part, s = k(q.stage);
      if (q.door === undefined) m.position.set(q.explode[0] * s, q.explode[1] * s, q.explode[2] * s);
      else m.position.z = q.stock === 'metal' ? 60 * s : q.stock === 'panel' ? -60 * s : 0;
    }
    const s = k(0);
    for (const g of this.pivots) { const { home, door } = g.userData; g.position.set(home.x + (door.index - 2.5) * 60 * s, -120 * s, home.z + 1500 * s); }
  }

  pick(raycaster) {
    return raycaster.intersectObjects(this.meshes.filter((m) => m.visible && m.material !== this.M.ghost), false)[0]?.object ?? null;
  }
}
