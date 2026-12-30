import * as THREE from 'three';

/** Universal modular kitbash grid constants (meters, Y-up). */
export const GRID_U = 2.6;
export const HALF_U = GRID_U * 0.5;
export const FOUND_H = 1.2;
export const STORY_H = 3.8;
export const WALL_INSET = 0.18;
export const MAX_LEVEL = 6;

/** Shared roof profile constants so every modular roof piece mates seamlessly. */
export const ROOF_OVERHANG = 1.45;
export const ROOF_EAVE_DROP = -0.38;
export const ROOF_TOP_RISE = 1.28;
export const ROOF_PEAK_Y = 2.15;
export const ROOF_DECK_THICK = 0.12;

export const ROOF_Z_TOP = -HALF_U;
export const ROOF_Z_WALL = HALF_U;
export const ROOF_Z_TIP = HALF_U + ROOF_OVERHANG;

// Exact power exponent ensuring smooth concave curve hits (zTip, DROP), (zWall, 0.0), (zTop, RISE).
const T_WALL = (ROOF_Z_TIP - ROOF_Z_WALL) / (ROOF_Z_TIP - ROOF_Z_TOP);
const F_WALL = (0 - ROOF_EAVE_DROP) / (ROOF_TOP_RISE - ROOF_EAVE_DROP);
const EXACT_EAVE_EXP = Math.log(F_WALL) / Math.log(T_WALL);

/**
 * Evaluate the shared concave eave slope height relative to the keta purlin top (y = 0 at zWall).
 * Maps zLocal from ROOF_Z_TOP (-U/2) through ROOF_Z_WALL (+U/2) to ROOF_Z_TIP (+U/2 + OVERHANG).
 */
export function evalEaveSlopeY(zLocal, curvatureOffset = 0) {
  const t = THREE.MathUtils.clamp((ROOF_Z_TIP - zLocal) / (ROOF_Z_TIP - ROOF_Z_TOP), 0, 1);
  if (Math.abs(curvatureOffset) < 1e-4) {
    return ROOF_EAVE_DROP + (ROOF_TOP_RISE - ROOF_EAVE_DROP) * Math.pow(t, EXACT_EAVE_EXP);
  }
  const exp = Math.max(1.05, EXACT_EAVE_EXP + curvatureOffset);
  const f = Math.pow(t, exp);
  const fAtWall = Math.pow(T_WALL, exp);
  // Piecewise-blend slight offset while preserving exact y(zWall) = 0.
  if (t <= T_WALL) {
    return ROOF_EAVE_DROP * (1 - f / fAtWall);
  }
  return ROOF_TOP_RISE * ((f - fAtWall) / (1 - fAtWall));
}

/** Exact base Y height for each architectural layer & story index (0-based). */
export function getLayerY(layer, story = 0) {
  const s = Math.max(0, Math.floor(story));
  switch (layer) {
    case 'ground':
    case 'foundation':
    case 'props':
      return 0;
    case 'foundation_top':
      return FOUND_H;
    case 'structure':
      return FOUND_H + s * STORY_H;
    case 'roof':
      return FOUND_H + (s + 1) * STORY_H;
    default:
      return 0;
  }
}

export function cellToWorld(gx, gz, y = 0) {
  return new THREE.Vector3(gx * GRID_U, y, gz * GRID_U);
}

export function worldToCell(x, z) {
  return {
    gx: Math.round(x / GRID_U),
    gz: Math.round(z / GRID_U),
  };
}

/**
 * Determine which cell edge (0 = +Z, 1 = +X, 2 = -Z, 3 = -X) a world point lies closest to.
 * Returns edge index and matching Y rotation (radians) so local +Z faces outward along that edge.
 */
export function worldToEdge(x, z, gx, gz) {
  const dx = x - gx * GRID_U;
  const dz = z - gz * GRID_U;
  if (Math.abs(dz) >= Math.abs(dx)) {
    return dz >= 0 ? { edge: 0, rot: 0 } : { edge: 2, rot: Math.PI };
  }
  return dx >= 0 ? { edge: 1, rot: Math.PI * 0.5 } : { edge: 3, rot: -Math.PI * 0.5 };
}

export function edgeToRotY(edge) {
  return ((edge % 4) + 4) % 4 * (Math.PI * 0.5);
}

/**
 * Unique occupancy slot key allowing cell blocks and edge blocks (0..3) to coexist cleanly.
 */
export function makeBlockKey(slotType, gx, gz, level = 0, edge = 0, layer = 'structure') {
  if (slotType === 'edge') {
    const e = ((edge % 4) + 4) % 4;
    return `edge:${layer}:${level}:${gx}:${gz}:${e}`;
  }
  return `cell:${layer}:${level}:${gx}:${gz}`;
}
