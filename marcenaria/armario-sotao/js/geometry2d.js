/** Interseção de polígonos convexos pelo teorema do eixo separador (SAT). */
export function overlapDepth(A, B) {
  let min = Infinity;
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1e-6) continue;
      const nx = (y2 - y1) / len, ny = (x1 - x2) / len;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of A) { const d = x * nx + y * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, y] of B) { const d = x * nx + y * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      min = Math.min(min, a1 - b0, b1 - a0);
      if (min <= 0) return 0;
    }
  }
  return min;
}

/** Peças que passam por um nó do topo podem ser côncavas: separa em quadriláteros convexos. */
function convexPieces(poly) {
  if (poly.length <= 4) return [poly];
  const n = poly.length / 2;
  return Array.from({ length: n - 1 }, (_, i) => [poly[i], poly[i + 1], poly[2 * n - 2 - i], poly[2 * n - 1 - i]]);
}

/** Profundidade de interpenetração entre dois prismas extrudados em Z. */
export function prismOverlap(a, b) {
  const dz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  if (dz <= 0) return 0;
  const B = convexPieces(b.poly);
  return Math.min(dz, Math.max(...convexPieces(a.poly).flatMap((x) => B.map((y) => overlapDepth(x, y)))));
}
