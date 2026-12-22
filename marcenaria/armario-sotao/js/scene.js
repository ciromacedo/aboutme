/** Cena, câmera, OrbitControls e renderização sob demanda. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/CSS2DRenderer.js';

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  host.append(renderer.domElement, labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dcdad5');
  const camera = new THREE.PerspectiveCamera(32, 1, 20, 40000);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 250, maxDistance: 14000, maxPolarAngle: Math.PI * 0.94 });

  const tickers = new Set();
  let queued = false, last = 0, flight = null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  function frame(now) {
    queued = false;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    let busy = false;
    if (flight) {
      flight.t = reduced.matches ? 1 : Math.min(1, flight.t + dt / 0.7);
      const k = 1 - (1 - flight.t) ** 3;
      camera.position.lerpVectors(flight.p0, flight.p1, k);
      controls.target.lerpVectors(flight.t0, flight.t1, k);
      if (flight.t >= 1) flight = null;
      busy = true;
    }
    for (const f of tickers) busy = f(dt, reduced.matches) || busy;
    if (controls.update(dt)) busy = true;
    renderer.render(scene, camera);
    labels.render(scene, camera);
    if (busy) request();
  }
  controls.addEventListener('change', request);
  controls.addEventListener('start', () => { flight = null; });

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h); labels.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    request();
  }).observe(host);

  /** Leva a câmera a enquadrar a caixa (w × h) a partir da direção dada. */
  function flyTo(target, dir, w, h, immediate) {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(h / 2 / tan, w / 2 / tan / camera.aspect) * 1.1;
    const p1 = target.clone().add(dir.clone().normalize().multiplyScalar(dist));
    flight = { p0: camera.position.clone(), p1, t0: controls.target.clone(), t1: target.clone(), t: immediate ? 1 : 0 };
    request();
  }
  function zoom(f) {
    const v = camera.position.clone().sub(controls.target);
    const len = THREE.MathUtils.clamp(v.length() * f, controls.minDistance, controls.maxDistance);
    flight = { p0: camera.position.clone(), p1: controls.target.clone().add(v.setLength(len)), t0: controls.target.clone(), t1: controls.target.clone(), t: 0.5 };
    request();
  }
  function orbit(deg) {
    const v = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));
    flight = { p0: camera.position.clone(), p1: controls.target.clone().add(v), t0: controls.target.clone(), t1: controls.target.clone(), t: 0.3 };
    request();
  }
  return { renderer, scene, camera, controls, request, flyTo, zoom, orbit, onTick: (f) => tickers.add(f) };
}
