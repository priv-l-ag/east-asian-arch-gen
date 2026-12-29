import * as THREE from 'three';
import { createBox, createLatheProfile, makeRng } from './utils.js';

export function buildXumizuoFoundation({
  widthX,
  widthZ,
  height,
  style,
  mats,
  tiers = 1,
  includeBalustrade = true,
  includeStairs = true,
}) {
  const group = new THREE.Group();
  const matMarble = mats[style.foundation];
  let curY = 0;
  const tierH = height / Math.max(1, tiers);

  for (let t = 0; t < tiers; t++) {
    const wx = widthX + (tiers - 1 - t) * 1.6;
    const wz = widthZ + (tiers - 1 - t) * 1.6;
    const h1 = tierH * 0.16;
    const h2 = tierH * 0.08;
    const h3 = tierH * 0.08;
    const h4 = tierH * 0.40;
    const h5 = tierH * 0.08;
    const h6 = tierH * 0.11;
    const h7 = tierH * 0.09;

    let y = curY;
    group.add(createBox(wx + 0.56, h1, wz + 0.56, matMarble, [0, y + h1 * 0.5, 0]));
    y += h1;
    group.add(createBox(wx + 0.42, h2, wz + 0.42, matMarble, [0, y + h2 * 0.5, 0]));
    y += h2;
    group.add(createBox(wx + 0.28, h3, wz + 0.28, matMarble, [0, y + h3 * 0.5, 0]));
    y += h3;

    const waistY = y + h4 * 0.5;
    group.add(createBox(wx, h4, wz, matMarble, [0, waistY, 0]));
    const hx = wx * 0.5;
    const hz = wz * 0.5;
    const nx = Math.max(2, Math.round(wx / 1.35));
    for (let i = 0; i <= nx; i++) {
      const px = -hx + wx * (i / nx);
      for (const sz of [-1, 1]) {
        group.add(createBox(0.16, h4 * 0.94, 0.10, matMarble, [px, waistY, sz * (hz + 0.025)]));
      }
    }
    const nz = Math.max(2, Math.round(wz / 1.35));
    for (let j = 1; j < nz; j++) {
      const pz = -hz + wz * (j / nz);
      for (const sx of [-1, 1]) {
        group.add(createBox(0.10, h4 * 0.94, 0.16, matMarble, [sx * (hx + 0.025), waistY, pz]));
      }
    }
    y += h4;

    group.add(createBox(wx + 0.26, h5, wz + 0.26, matMarble, [0, y + h5 * 0.5, 0]));
    y += h5;
    group.add(createBox(wx + 0.44, h6, wz + 0.44, matMarble, [0, y + h6 * 0.5, 0]));
    y += h6;
    group.add(createBox(wx + 0.48, h7, wz + 0.48, matMarble, [0, y + h7 * 0.5, 0]));
    curY += tierH;

    if (includeBalustrade && t === tiers - 1) {
      addMarbleBalustrade(group, wx + 0.18, wz + 0.18, curY, Math.min(widthX * 0.38, 3.8), matMarble);
    }
  }

  if (includeStairs) {
    const stairW = Math.min(widthX * 0.38, 3.8);
    group.add(buildFrontStairs(stairW, widthZ * 0.5 + 0.24, curY, matMarble, true));
  }

  return { group, topY: curY };
}

function addMarbleBalustrade(group, wx, wz, baseY, gapFrontW, mat) {
  const hx = wx * 0.5;
  const hz = wz * 0.5;
  const postH = 0.88;
  const spacing = 1.35;

  const lotusProf = [
    [0.082, 0],
    [0.098, 0.03],
    [0.088, 0.06],
    [0.066, 0.095],
    [0.088, 0.14],
    [0.072, 0.18],
    [0.038, 0.22],
    [0.008, 0.25],
  ];

  const addPost = (x, z, outDir = [0, 0]) => {
    group.add(createBox(0.22, 0.08, 0.22, mat, [x, baseY + 0.04, z]));
    group.add(createBox(0.16, postH - 0.06, 0.16, mat, [x, baseY + 0.08 + (postH - 0.06) * 0.5, z]));
    group.add(createBox(0.21, 0.08, 0.21, mat, [x, baseY + postH + 0.04, z]));
    group.add(createLatheProfile(lotusProf, mat, 20, [x, baseY + postH + 0.08, z]));

    const [ox, oz] = outDir;
    if (Math.abs(ox) + Math.abs(oz) > 0.1) {
      const yaw = Math.atan2(ox, oz);
      const sy = baseY - 0.14;
      group.add(createBox(0.11, 0.11, 0.36, mat, [x + ox * 0.28, sy, z + oz * 0.28], [0, yaw, 0]));
      group.add(createBox(0.085, 0.085, 0.16, mat, [x + ox * 0.48, sy - 0.015, z + oz * 0.48], [0, yaw, 0]));
      group.add(createBox(0.065, 0.08, 0.09, mat, [x + ox * 0.40, sy + 0.065, z + oz * 0.40], [0, yaw, 0]));
    }
  };

  const addSpan = (p0, p1) => {
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.25) return;
    const mx = (p0[0] + p1[0]) * 0.5;
    const mz = (p0[1] + p1[1]) * 0.5;
    const yaw = Math.atan2(dx, dz);
    const clearL = Math.max(0.18, len - 0.16);
    const ux = dx / len;
    const uz = dz / len;

    // Bottom curb + lower recessed dado + center relief
    group.add(createBox(0.12, 0.09, clearL + 0.04, mat, [mx, baseY + 0.045, mz], [0, yaw, 0]));
    group.add(createBox(0.075, 0.24, clearL, mat, [mx, baseY + 0.21, mz], [0, yaw, 0]));
    group.add(createBox(0.11, 0.15, clearL * 0.58, mat, [mx, baseY + 0.21, mz], [0, yaw, 0]));
    // Middle waist rail
    group.add(createBox(0.11, 0.07, clearL + 0.04, mat, [mx, baseY + 0.365, mz], [0, yaw, 0]));

    // Upper openwork yunkong fretwork: balusters + diamond medallion
    const opY = baseY + 0.51;
    const nBal = clearL < 1.05 ? 3 : 4;
    for (let i = 0; i < nBal; i++) {
      const f = (i + 0.5) / nBal - 0.5;
      group.add(createBox(0.075, 0.22, 0.065, mat, [mx + ux * f * clearL * 0.86, opY, mz + uz * f * clearL * 0.86], [0, yaw, 0]));
    }
    group.add(createBox(0.088, 0.14, 0.14, mat, [mx, opY, mz], [Math.PI * 0.25, yaw, 0]));

    // Molded two-step top handrail (inset slightly narrower than 0.16 post shaft)
    group.add(createBox(0.14, 0.09, clearL + 0.04, mat, [mx, baseY + 0.665, mz], [0, yaw, 0]));
    group.add(createBox(0.10, 0.04, clearL, mat, [mx, baseY + 0.725, mz], [0, yaw, 0]));
  };

  // Back (-Z)
  const nx = Math.max(2, Math.round(wx / spacing));
  for (let i = 0; i <= nx; i++) {
    const x = -hx + wx * (i / nx);
    addPost(x, -hz, [0, -1]);
    if (i < nx) addSpan([x, -hz], [-hx + wx * ((i + 1) / nx), -hz]);
  }
  // Left & Right
  const nz = Math.max(2, Math.round(wz / spacing));
  for (let j = 0; j < nz; j++) {
    const z0 = -hz + wz * (j / nz);
    const z1 = -hz + wz * ((j + 1) / nz);
    if (j > 0) {
      addPost(-hx, z0, [-1, 0]);
      addPost(hx, z0, [1, 0]);
    }
    addSpan([-hx, z0], [-hx, z1]);
    addSpan([hx, z0], [hx, z1]);
  }
  // Front (+Z) with stair opening
  const gapH = gapFrontW * 0.5;
  for (const side of [-1, 1]) {
    const xMin = Math.min(side * hx, side * gapH);
    const xMax = Math.max(side * hx, side * gapH);
    if (xMax - xMin < 0.3) continue;
    const segs = Math.max(1, Math.round((xMax - xMin) / spacing));
    for (let k = 0; k <= segs; k++) {
      const px = xMin + (xMax - xMin) * (k / segs);
      addPost(px, hz, [0, 1]);
      if (k < segs) addSpan([px, hz], [xMin + (xMax - xMin) * ((k + 1) / segs), hz]);
    }
  }
}

export function buildFrontStairs(stairW, frontZ, topY, mat, imperialRamp = false) {
  const group = new THREE.Group();
  const steps = Math.max(4, Math.round(topY / 0.19));
  const stepH = topY / steps;
  const stepD = 0.32;
  const totalRun = steps * stepD;

  for (let i = 0; i < steps; i++) {
    const curH = topY - i * stepH;
    const z = frontZ + (i + 0.5) * stepD;
    group.add(createBox(stairW, curH, stepD + 0.02, mat, [0, curH * 0.5, z]));
  }

  const cheekLen = Math.hypot(totalRun, topY);
  const cheekAng = Math.atan2(topY, totalRun);
  for (const side of [-1, 1]) {
    const cx = side * (stairW * 0.5 + 0.16);
    group.add(createBox(0.30, 0.42, cheekLen + 0.18, mat, [cx, topY * 0.5 + 0.10, frontZ + totalRun * 0.5], [cheekAng, 0, 0]));
    group.add(createBox(0.36, 0.09, cheekLen + 0.24, mat, [cx, topY * 0.5 + 0.33, frontZ + totalRun * 0.5], [cheekAng, 0, 0]));
    const pz = frontZ + totalRun + 0.14;
    group.add(createBox(0.40, 0.12, 0.40, mat, [cx, 0.06, pz]));
    group.add(createBox(0.32, 0.64, 0.32, mat, [cx, 0.44, pz]));
    group.add(createBox(0.38, 0.09, 0.38, mat, [cx, 0.80, pz]));
    if (imperialRamp) {
      group.add(
        createLatheProfile(
          [
            [0.115, 0],
            [0.135, 0.04],
            [0.120, 0.08],
            [0.092, 0.12],
            [0.125, 0.18],
            [0.100, 0.24],
            [0.052, 0.30],
            [0.010, 0.35],
          ],
          mat,
          20,
          [cx, 0.84, pz]
        )
      );
    }
  }

  if (imperialRamp) {
    const rampW = Math.min(1.05, stairW * 0.30);
    const rampZ = frontZ + totalRun * 0.5;
    const rampY = topY * 0.5 + 0.14;
    group.add(createBox(rampW, 0.18, cheekLen + 0.08, mat, [0, rampY, rampZ], [cheekAng, 0, 0]));
    for (const sr of [-1, 1]) {
      group.add(createBox(0.11, 0.24, cheekLen + 0.10, mat, [sr * (rampW * 0.5 - 0.04), rampY + 0.03, rampZ], [cheekAng, 0, 0]));
    }
    for (let ri = 0; ri < 5; ri++) {
      const f = (ri + 0.5) / 5 - 0.5;
      const rz = rampZ - f * totalRun * 0.82;
      const ry = rampY + f * topY * 0.82 + 0.095;
      group.add(createBox(rampW - 0.22, 0.06, 0.22, mat, [0, ry, rz], [cheekAng, 0, 0]));
      group.add(createBox(rampW * 0.36, 0.085, 0.14, mat, [0, ry + 0.018, rz], [cheekAng, 0, 0]));
    }
  }

  return group;
}

export function buildIshigakiFoundation({ widthX, widthZ, height, style, mats, seed = 42, includeStairs = true }) {
  const group = new THREE.Group();
  const rng = makeRng(seed);
  const matStone = mats[style.foundation];
  const matDark = mats.wood_dark_timber;
  const batter = height * 0.16;

  // Inner battered core
  const topHX = widthX * 0.5;
  const topHZ = widthZ * 0.5;
  group.add(createBox(widthX + batter * 0.9, height, widthZ + batter * 0.9, matStone, [0, height * 0.5, 0]));

  // Staggered 3D coursed stone blocks
  const courses = Math.max(3, Math.round(height / 0.34));
  const ch = height / courses;
  const slopeAng = Math.atan2(batter, height);
  for (let c = 0; c < courses; c++) {
    const ym = (c + 0.5) * ch;
    const frac = 1.0 - ym / height;
    const hx = topHX + batter * frac;
    const hz = topHZ + batter * frac;
    for (const sz of [-1, 1]) {
      let x = -hx;
      while (x < hx) {
        let bw = 0.52 + rng() * 0.44;
        if (x + bw > hx + 0.08) bw = hx + 0.08 - x;
        if (bw < 0.22) break;
        group.add(
          createBox(bw * 0.96, ch * 0.94, 0.26 + rng() * 0.08, matStone, [x + bw * 0.5, ym, sz * (hz - 0.04)], [slopeAng * -sz, (rng() - 0.5) * 0.03, (rng() - 0.5) * 0.03])
        );
        x += bw;
      }
    }
    for (const sx of [-1, 1]) {
      let z = -hz;
      while (z < hz) {
        let bw = 0.52 + rng() * 0.44;
        if (z + bw > hz + 0.08) bw = hz + 0.08 - z;
        if (bw < 0.22) break;
        group.add(
          createBox(0.26 + rng() * 0.08, ch * 0.94, bw * 0.96, matStone, [sx * (hx - 0.04), ym, z + bw * 0.5], [(rng() - 0.5) * 0.03, (rng() - 0.5) * 0.03, slopeAng * sx])
        );
        z += bw;
      }
    }
  }

  // Coping rim slab
  group.add(createBox(widthX + 0.36, 0.16, widthZ + 0.36, matStone, [0, height + 0.08, 0]));
  const topY = height + 0.16;

  if (includeStairs) {
    group.add(buildFrontStairs(Math.min(widthX * 0.34, 3.2), topHZ + batter * 0.45, topY, matStone, false));
  }

  // Timber sill frame
  const sillH = 0.12;
  group.add(createBox(widthX - 0.18, sillH, 0.24, matDark, [0, topY + sillH * 0.5, -topHZ + 0.20]));
  group.add(createBox(widthX - 0.18, sillH, 0.24, matDark, [0, topY + sillH * 0.5, topHZ - 0.20]));
  group.add(createBox(0.24, sillH, widthZ - 0.18, matDark, [-topHX + 0.20, topY + sillH * 0.5, 0]));
  group.add(createBox(0.24, sillH, widthZ - 0.18, matDark, [topHX - 0.20, topY + sillH * 0.5, 0]));

  return { group, topY };
}
