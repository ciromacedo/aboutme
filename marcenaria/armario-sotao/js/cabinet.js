/** Montagem do modelo completo a partir dos parâmetros (dados puros). */
import { computeLayout, sanitize } from './dimensions.js';
import { buildStructure } from './structure.js';
import { buildShelves, clampShelves } from './shelves.js';
import { buildDoors } from './doors.js';
import { buildFixings } from './fixings.js';

export function buildModel(params) {
  const L = computeLayout(sanitize(params));
  clampShelves(L);
  const doors = buildDoors(L);
  const parts = [...buildStructure(L), ...buildShelves(L), ...doors.flatMap((d) => d.parts), ...buildFixings(L)];
  parts.forEach((q, i) => { q.id = i; });
  return { L, params, doors, parts };
}
