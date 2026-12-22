/** Ambiente do sótão: parede, teto com duas águas, piso e porta preta. */
import * as THREE from 'three';

const LEFT = 1250, RIGHT = 650, FRONT = 1750;

export class RoomView {
  constructor(scene, M) {
    this.M = M;
    this.group = new THREE.Group();
    this.ceiling = new THREE.Group();
    this.door = new THREE.Group();
    this.group.add(this.ceiling, this.door);
    scene.add(this.group);
  }

  build(L) {
    this.group.traverse((o) => o.geometry?.dispose());
    this.group.clear(); this.ceiling.clear(); this.door.clear();
    this.group.add(this.ceiling, this.door);
    const M = this.M, C = L.ceiling;
    const len = L.p.availableLength;
    const xs = [-LEFT, L.p.ceilingBx, len + RIGHT];     // prolongamento ilustrativo além de A e C

    const shape = new THREE.Shape([new THREE.Vector2(xs[0], 0), new THREE.Vector2(xs[2], 0), ...xs.slice().reverse().map((x) => new THREE.Vector2(x, C.y(x)))]);
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(shape), M.wall);
    wall.position.z = -0.5;
    const floorGeo = new THREE.PlaneGeometry(xs[2] - xs[0], FRONT).rotateX(-Math.PI / 2);
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (xs[2] - xs[0])) / 1400, (uv.getY(i) * FRONT) / 1400);
    const floor = new THREE.Mesh(floorGeo, M.floor);
    floor.position.set((xs[0] + xs[2]) / 2, -0.5, FRONT / 2);
    wall.receiveShadow = floor.receiveShadow = true;
    this.group.add(wall, floor);

    // Faces voltadas para baixo: visíveis de dentro do cômodo, transparentes por cima.
    xs.slice(1).forEach((x, i) => {
      const [a, b] = [[xs[i], C.y(xs[i])], [x, C.y(x)]];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], FRONT, a[0], a[1], FRONT], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, M.ceiling);
      m.receiveShadow = true;
      this.ceiling.add(m);
    });
    const outline = [0, L.p.depth, FRONT].map((z) => new THREE.BufferGeometry().setFromPoints(xs.map((x) => new THREE.Vector3(x, C.y(x), z + 1))));
    outline.forEach((g, i) => this.group.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#8b8f96', transparent: true, opacity: i === 1 ? 0.9 : 0.55 }))));

    // Porta preta do cômodo (posição e tamanho ilustrativos).
    const w = 780, x1 = -190, h = Math.min(2050, C.y(x1) - 70);
    const box = (sx, sy, sz, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
      this.door.add(m);
    };
    box(w, h, 36, x1 - w / 2, h / 2, 14, M.roomDoor);
    for (const x of [x1 + 27, x1 - w - 27]) box(54, h + 54, 24, x, (h + 54) / 2, 10, M.roomDoor);
    box(w, 54, 24, x1 - w / 2, h + 27, 10, M.roomDoor);
    box(110, 16, 16, x1 - 95, 960, 62, M.steel);
    box(16, 16, 40, x1 - 48, 960, 44, M.steel);
  }

  /** level: 'full' | 'soft' | 'none' */
  show(level) {
    this.group.visible = level !== 'none';
    this.ceiling.visible = this.door.visible = level === 'full';
  }
}
