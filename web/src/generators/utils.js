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
 * Build a multi-tier dougong / tokyo bracket cluster group with zero floating gaps.
 */
export function createBracketCluster(width, depth, height, layers, material) {
  const g = new THREE.Group();
  // Solid base bearing block (dou) seated cleanly from y = 0..0.24*h
  g.add(createBox(width * 0.44, height * 0.24, depth * 0.44, material, [0, height * 0.12, 0]));
  // Continuous central vertical spine connecting every tier from base to top
  g.add(createBox(width * 0.20, height, depth * 0.22, material, [0, height * 0.5, depth * 0.04]));

  const armThick = height * 0.15;
  const blockH = height * 0.11;
  for (let l = 0; l < layers; l++) {
    const f = l / Math.max(1, layers);
    const fTop = (l + 1) / Math.max(1, layers);
    const yArmBottom = height * (0.24 + f * 0.61);
    const yArmCenter = yArmBottom + armThick * 0.5;
    const armW = width * (0.64 + 0.38 * fTop);
    const armD = depth * (0.48 + 0.52 * fTop);
    const zOff = armD * 0.16;

    // Cross-arms (gong) in X and Z intersecting the central spine solidly
    g.add(createBox(armW, armThick, depth * 0.18, material, [0, yArmCenter, zOff]));
    g.add(createBox(width * 0.18, armThick, armD, material, [0, yArmCenter, zOff]));

    // Bearing blocks (dou) resting flush directly on top of the arm
    const yBlkCenter = yArmBottom + armThick + blockH * 0.5;
    g.add(createBox(width * 0.18, blockH, depth * 0.18, material, [0, yBlkCenter, zOff]));
    for (const s of [-1, 1]) {
      g.add(createBox(width * 0.17, blockH, depth * 0.17, material, [s * armW * 0.38, yBlkCenter, zOff]));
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
