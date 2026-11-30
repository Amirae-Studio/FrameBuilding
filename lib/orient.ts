import * as THREE from "three";

/**
 * Which way is "down" for a building model whose file doesn't say.
 *
 * Most models arrive Z-up (Blender / most STL exporters), but some are Y-up
 * or lying on a side, and showed up tilted. A building stands on a flat base:
 * a large patch of faces lying in one extreme plane of its bounding box. So
 * for each of the six box faces we measure how much of it is covered by
 * model faces sitting right on that plane, and stand the model on the best
 * covered one.
 *
 * Z-up stays the default whenever it has a real base of its own, so towers
 * (whose slab sides can also be flat) keep standing as they are.
 *
 * Returns the unit axis vector pointing toward the base, e.g. (0, 0, -1) for
 * a normal Z-up file.
 */
export function detectDown(tris: ArrayLike<number>[]): THREE.Vector3 {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) {
    for (let i = 0; i < t.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (t[i + k] < min[k]) min[k] = t[i + k];
        if (t[i + k] > max[k]) max[k] = t[i + k];
      }
    }
  }
  const size = [0, 1, 2].map((k) => max[k] - min[k]);
  const fallback = new THREE.Vector3(0, 0, -1);
  if (size.some((s) => !(s > 0))) return fallback;

  // Area of faces lying on each extreme plane: [-x, +x, -y, +y, -z, +z].
  const onPlane = [0, 0, 0, 0, 0, 0];
  const eps = size.map((s) => s * 0.01);
  for (const t of tris) {
    for (let i = 0; i + 8 < t.length; i += 9) {
      const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2];
      const vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      if (!(area > 0)) continue;
      for (let k = 0; k < 3; k++) {
        const a = t[i + k], b = t[i + 3 + k], c = t[i + 6 + k];
        if (a < min[k] + eps[k] && b < min[k] + eps[k] && c < min[k] + eps[k]) onPlane[2 * k] += area;
        if (a > max[k] - eps[k] && b > max[k] - eps[k] && c > max[k] - eps[k]) onPlane[2 * k + 1] += area;
      }
    }
  }
  // As a share of that box face's area, so the axes compare fairly.
  const fill = onPlane.map((a, i) => {
    const k = i >> 1;
    const [p, q] = [0, 1, 2].filter((j) => j !== k);
    return a / (size[p] * size[q]);
  });

  const REAL_BASE = 0.35;
  if (fill[4] >= REAL_BASE) return fallback; // Z-up with a base: leave it be

  let best = 0;
  for (let i = 1; i < 6; i++) if (fill[i] > fill[best]) best = i;
  if (fill[best] < REAL_BASE) return fallback; // no clear base anywhere

  const k = best >> 1;
  const sign = best % 2 === 0 ? -1 : 1;
  return new THREE.Vector3(k === 0 ? sign : 0, k === 1 ? sign : 0, k === 2 ? sign : 0);
}

/** Rotation that stands a model upright in three.js (Y up), given its down direction. */
export function uprightQuaternion(down: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromUnitVectors(down, new THREE.Vector3(0, -1, 0));
}

/** Rotation that stands a model upright Z-up (print / slicer frame), given its down direction. */
export function zUpQuaternion(down: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromUnitVectors(down, new THREE.Vector3(0, 0, -1));
}
