/** Iluminação suave: ambiente difuso, luz principal com sombra e preenchimento. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

export function createLighting(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight('#ffffff', '#b9a78c', 0.75));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 3;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#dfe9ff', 0.45);
  fill.position.set(5200, 1500, 4200);
  scene.add(fill);

  return {
    /** Ajusta a luz e o volume de sombra ao tamanho do ambiente. */
    fit(length) {
      sun.target.position.set(length / 2, 700, 200);
      sun.position.set(length / 2 - 1700, 3500, 4300);
      const c = sun.shadow.camera, r = length * 0.85 + 500;
      Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 500, far: 9500 });
      c.updateProjectionMatrix();
    },
  };
}
