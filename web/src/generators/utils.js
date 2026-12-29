import * as THREE from 'three';

/** Deterministic seeded PRNG (mulberry32). */
export function makeRng(seed = 42) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function enableShadow(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

export function createBox(w, h, d, material, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  return enableShadow(mesh);
}

/**
 * Revolve a [radius, y_local] profile around local Y (Three.js up axis).
 */
export function createLatheProfile(profileRY, material, segments = 48, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const pts = profileRY.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  return enableShadow(mesh);
}

/**
 * High-poly East Asian entasis pillar centered vertically at pos.
 */
export function createEntasisPillar({
  radiusBottom,
  radiusTop,
  height,
  material,
  segments = 48,
  entasis = 0.045,
  collarBands = true,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
}) {
  const yMin = -height * 0.5;
  const profile = [[0.002, yMin]];
  const vRings = 18;
  for (let i = 0; i <= vRings; i++) {
    const t = i / vRings;
    const baseR = radiusBottom + (radiusTop - radiusBottom) * t;
    const swell = entasis * radiusBottom * Math.sin(Math.PI * Math.pow(t, 0.72));
    let r = baseR + swell;
    if (collarBands && (Math.abs(t - 0.06) < 0.025 || Math.abs(t - 0.94) < 0.025)) {
      r *= 1.045;
    }
    profile.push([r, yMin + height * t]);
  }
  profile.push([0.002, yMin + height]);
  return createLatheProfile(profile, material, segments, pos, rot);
}

/**
 * Carved stone column plinth (soseki / zhuchu) centered vertically at pos.
 */
export function createPlinth({
  colRadius,
  height = 0.28,
  material,
  segments = 48,
  styleType = 'xumizuo',
  pos = [0, 0, 0],
}) {
  const y0 = -height * 0.5;
  const profile =
    styleType === 'xumizuo'
      ? [
          [0.002, y0],
          [colRadius * 1.48, y0],
          [colRadius * 1.44, y0 + height * 0.25],
          [colRadius * 1.32, y0 + height * 0.45],
          [colRadius * 1.36, y0 + height * 0.62],
          [colRadius * 1.18, y0 + height * 0.85],
          [colRadius * 1.04, y0 + height],
          [0.002, y0 + height],
        ]
      : [
          [0.002, y0],
          [colRadius * 1.52, y0],
          [colRadius * 1.42, y0 + height * 0.35],
          [colRadius * 1.24, y0 + height * 0.72],
          [colRadius * 1.06, y0 + height],
          [0.002, y0 + height],
        ];
  return createLatheProfile(profile, material, segments, pos);
}

/**
 * Build a multi-tier dougong / tokyo bracket cluster group.
 */
export function createBracketCluster(width, depth, height, layers, material) {
  const g = new THREE.Group();
  const baseBlock = createBox(width * 0.44, height * 0.26, depth * 0.44, material, [0, height * 0.13, 0]);
  g.add(baseBlock);
  for (let l = 0; l < layers; l++) {
    const f = (l + 1) / layers;
    const ly = height * (0.28 + 0.62 * f);
    const armW = width * (0.68 + 0.34 * f);
    const armD = depth * (0.48 + 0.52 * f);
    g.add(createBox(armW, height * 0.13, depth * 0.16, material, [0, ly, armD * 0.18]));
    g.add(createBox(width * 0.16, height * 0.13, armD, material, [0, ly, armD * 0.22]));
    for (const s of [-1, 1]) {
      g.add(createBox(width * 0.16, height * 0.12, depth * 0.16, material, [s * armW * 0.40, ly + height * 0.08, armD * 0.18]));
    }
  }
  return g;
}

/**
 * Add a rectangular frame of trim strips facing along +Z/-Z ('Z') or +X/-X ('X').
 */
export function addRectTrim(group, cx, cy, cz, w, h, thick, depth, material, axis = 'Z') {
  if (axis === 'Z') {
    group.add(createBox(w, thick, depth, material, [cx, cy + h * 0.5, cz]));
    group.add(createBox(w, thick, depth, material, [cx, cy - h * 0.5, cz]));
    group.add(createBox(thick, h + thick, depth, material, [cx - w * 0.5, cy, cz]));
    group.add(createBox(thick, h + thick, depth, material, [cx + w * 0.5, cy, cz]));
  } else {
    group.add(createBox(depth, thick, w, material, [cx, cy + h * 0.5, cz]));
    group.add(createBox(depth, thick, w, material, [cx, cy - h * 0.5, cz]));
    group.add(createBox(depth, h + thick, thick, material, [cx, cy, cz - w * 0.5]));
    group.add(createBox(depth, h + thick, thick, material, [cx, cy, cz + w * 0.5]));
  }
}

/** Dispose all geometries in a Three.js object subtree. */
export function disposeGroup(group) {
  if (!group) return;
  const geos = new Set();
  group.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
  });
  for (const g of geos) g.dispose();
}
