import * as THREE from 'three';
import { createBox, createLatheProfile, makeRng } from './utils.js';

export function buildStoneLantern({ position = [0, 0, 0], mats, scale = 1.0, glow = true, addLight = false }) {
  const g = new THREE.Group();
  g.position.set(position[0], position[1], position[2]);
  const s = scale;
  const matStone = mats.stone_ishigaki;
  const matGlow = mats.shoji_paper;

  // Hexagonal base (kiso)
  g.add(createLatheProfile([[0.56 * s, 0], [0.54 * s, 0.14 * s]], matStone, 6));
  g.add(createLatheProfile([[0.44 * s, 0.14 * s], [0.36 * s, 0.30 * s]], matStone, 6));

  // Lathed shaft (sao) with center ring (fushi)
  const ySao = 0.30 * s;
  const hSao = 0.78 * s;
  g.add(
    createLatheProfile(
      [
        [0.22 * s, ySao],
        [0.16 * s, ySao + hSao * 0.16],
        [0.15 * s, ySao + hSao * 0.44],
        [0.195 * s, ySao + hSao * 0.50],
        [0.145 * s, ySao + hSao * 0.58],
        [0.16 * s, ySao + hSao * 0.88],
        [0.20 * s, ySao + hSao],
      ],
      matStone,
      20
    )
  );

  // Middle platform (chūdai)
  const yMid = ySao + hSao;
  g.add(createLatheProfile([[0.24 * s, yMid], [0.39 * s, yMid + 0.14 * s]], matStone, 6));
  g.add(createLatheProfile([[0.42 * s, yMid + 0.14 * s], [0.40 * s, yMid + 0.22 * s]], matStone, 6));

  // Open hexagonal firebox (hibukuro)
  const yFire = yMid + 0.22 * s;
  const hFire = 0.44 * s;
  const fireR = 0.27 * s;
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI * 2 * i) / 6;
    const px = Math.cos(ang) * fireR;
    const pz = Math.sin(ang) * fireR;
    g.add(createLatheProfile([[0.036 * s, 0], [0.032 * s, hFire]], matStone, 8, [px, yFire, pz]));
  }
  if (glow) {
    g.add(createLatheProfile([[0.155 * s, 0], [0.155 * s, hFire * 0.78]], matGlow, 6, [0, yFire + hFire * 0.11, 0]));
    if (addLight) {
      const pt = new THREE.PointLight(0xffb45c, 2.2, 8.5, 2.0);
      pt.position.set(0, yFire + hFire * 0.5, 0);
      g.add(pt);
    }
  }

  // Umbrella roof (kasa)
  const yKasa = yFire + hFire;
  g.add(
    createLatheProfile(
      [
        [0.68 * s, yKasa],
        [0.64 * s, yKasa + 0.06 * s],
        [0.50 * s, yKasa + 0.16 * s],
        [0.32 * s, yKasa + 0.28 * s],
        [0.18 * s, yKasa + 0.37 * s],
        [0.12 * s, yKasa + 0.40 * s],
      ],
      matStone,
      6
    )
  );
  // Lotus-bud finial (hōju)
  const yFin = yKasa + 0.39 * s;
  g.add(
    createLatheProfile(
      [
        [0.125 * s, yFin],
        [0.140 * s, yFin + 0.04 * s],
        [0.105 * s, yFin + 0.08 * s],
        [0.125 * s, yFin + 0.14 * s],
        [0.095 * s, yFin + 0.20 * s],
        [0.045 * s, yFin + 0.26 * s],
        [0.008 * s, yFin + 0.31 * s],
      ],
      matStone,
      16
    )
  );

  return g;
}

export function buildCourtyardWall(p0, p1, height, style, mats) {
  const g = new THREE.Group();
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.5) return g;

  const mx = (p0[0] + p1[0]) * 0.5;
  const mz = (p0[1] + p1[1]) * 0.5;
  const yaw = Math.atan2(-dz, dx);
  g.position.set(mx, 0, mz);
  g.rotation.y = yaw;

  const matStone = mats[style.foundation];
  const matWall = mats[style.wall];
  const matWood = mats[style.woodPrimary];
  const matTile = mats[style.tile];

  const baseH = 0.58;
  const wallT = 0.42;
  const wallH = Math.max(1.0, height - baseH);

  g.add(createBox(len + 0.24, baseH, wallT + 0.22, matStone, [0, baseH * 0.5, 0]));
  g.add(createBox(len, wallH, wallT, matWall, [0, baseH + wallH * 0.5, 0]));

  const nBays = Math.max(2, Math.round(len / 3.2));
  for (let i = 0; i <= nBays; i++) {
    const t = i / nBays - 0.5;
    g.add(createBox(0.18, wallH + 0.12, wallT + 0.10, matWood, [t * len, baseH + wallH * 0.5, 0]));
  }
  g.add(createBox(len + 0.16, 0.14, wallT + 0.14, matWood, [0, baseH + wallH - 0.04, 0]));
  g.add(createBox(len + 0.16, 0.10, wallT + 0.12, matWood, [0, baseH + 0.08, 0]));

  // Solid ridge-seat filler beam sealing the wall top cleanly to the sloped coping roof
  g.add(createBox(len + 0.44, 0.26, wallT + 0.04, matWood, [0, baseH + wallH + 0.07, 0]));

  // Coping roof seated solidly into the filler beam (zero daylight gap)
  const yRoof = baseH + wallH - 0.02;
  const slopeW = 0.62;
  const slopeAng = 0.36;
  for (const side of [-1, 1]) {
    g.add(createBox(len + 0.64, 0.13, slopeW, matTile, [0, yRoof + 0.10, side * slopeW * 0.42], [side * slopeAng, 0, 0]));
  }
  g.add(createBox(len + 0.72, 0.26, 0.24, matTile, [0, yRoof + 0.24, 0]));

  // Barrel ribs along coping roof
  const nRibs = Math.max(6, Math.round(len / 0.46));
  for (let i = 0; i <= nRibs; i++) {
    const rx = (i / nRibs - 0.5) * (len + 0.32);
    for (const side of [-1, 1]) {
      g.add(createBox(0.10, 0.10, slopeW * 1.02, matTile, [rx, yRoof + 0.16, side * slopeW * 0.43], [side * slopeAng, 0, 0]));
    }
  }

  return g;
}

export function buildFlagstonePath({ zStart, zEnd, width, mats, seed = 20 }) {
  const g = new THREE.Group();
  const rng = makeRng(seed);
  const matStone = mats.stone_ishigaki;
  const zMin = Math.min(zStart, zEnd);
  const zMax = Math.max(zStart, zEnd);
  let curZ = zMin;
  let row = 0;
  while (curZ < zMax) {
    let rowD = 0.62 + rng() * 0.30;
    if (curZ + rowD > zMax) rowD = zMax - curZ;
    if (rowD < 0.25) break;
    const nCols = row % 2 === 0 ? 3 : 4;
    const colW = width / nCols;
    for (let c = 0; c < nCols; c++) {
      const sx = -width * 0.5 + (c + 0.5) * colW;
      const sz = curZ + rowD * 0.5;
      const sh = 0.065 + rng() * 0.018;
      g.add(createBox(colW * (0.91 + rng() * 0.05), sh, rowD * (0.90 + rng() * 0.06), matStone, [sx, sh * 0.42, sz], [(rng() - 0.5) * 0.016, (rng() - 0.5) * 0.03, (rng() - 0.5) * 0.016]));
    }
    curZ += rowD;
    row++;
  }
  const midZ = (zMin + zMax) * 0.5;
  const pathLen = zMax - zMin;
  for (const side of [-1, 1]) {
    g.add(createBox(0.18, 0.09, pathLen + 0.1, matStone, [side * (width * 0.5 + 0.14), 0.04, midZ]));
  }
  return g;
}
