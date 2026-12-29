import * as THREE from 'three';
import { getStyle } from '../styles.js';
import { buildIshigakiFoundation, buildXumizuoFoundation } from './foundation.js';
import { buildCourtyardWall, buildFlagstonePath, buildStoneLantern } from './props.js';
import { buildCurvedRoof } from './roof.js';
import {
  addRectTrim,
  createBox,
  createBracketCluster,
  createEntasisPillar,
  createLatheProfile,
  createPlinth,
  enableShadow,
} from './utils.js';

function placeBracketsPerimeter(parent, halfX, halfZ, yBase, spacing, style, mat, scale = 1.0) {
  const addBrk = (x, z, rotY) => {
    const b = createBracketCluster(0.76, 0.72, 0.50, style.bracketLayers, mat);
    b.position.set(x, yBase, z);
    b.rotation.y = rotY;
    b.scale.setScalar(scale);
    parent.add(b);
  };
  const nx = Math.max(2, Math.round((halfX * 2) / spacing));
  for (let i = 0; i <= nx; i++) {
    const x = -halfX + (halfX * 2) * (i / nx);
    addBrk(x, halfZ, 0);
    addBrk(x, -halfZ, Math.PI);
  }
  const nz = Math.max(2, Math.round((halfZ * 2) / spacing));
  for (let j = 1; j < nz; j++) {
    const z = -halfZ + (halfZ * 2) * (j / nz);
    addBrk(halfX, z, Math.PI * 0.5);
    addBrk(-halfX, z, -Math.PI * 0.5);
  }
}

export function generateTempleHall({
  styleName = 'chinese',
  baysX = 5,
  baysZ = 3,
  bayWidth = 2.6,
  wallHeight = 4.0,
  doubleEave = false,
  tileDensity = 0.85,
  tilePattern = 'traditional',
  pillarSegments = 48,
  seed = 77,
  mats,
}) {
  const style = getStyle(styleName);
  const group = new THREE.Group();
  group.name = `TempleHall_${style.name}`;

  const matWood = mats[style.woodPrimary];
  const matDark = mats.wood_dark_timber;
  const matWall = mats[style.wall];
  const matShoji = mats[style.window];
  const matStone = mats[style.foundation];
  const matGold = style.name.startsWith('chinese') ? mats.metal_gold_leaf : mats.metal_bronze_patina;

  const wX = baysX * bayWidth;
  const wZ = baysZ * bayWidth;
  const hx = wX * 0.5;
  const hz = wZ * 0.5;

  // 1. Terrace foundation
  const padX = wX + 3.4;
  const padZ = wZ + 3.8;
  const foundH = style.foundationType === 'xumizuo' ? 1.65 : 1.35;
  const found =
    style.foundationType === 'xumizuo'
      ? buildXumizuoFoundation({ widthX: padX, widthZ: padZ, height: foundH, style, mats, tiers: 1 })
      : buildIshigakiFoundation({ widthX: padX, widthZ: padZ, height: foundH, style, mats, seed });
  group.add(found.group);

  // Porch floor deck
  group.add(createBox(wX + 1.8, 0.14, wZ + 2.2, matDark, [0, found.topY + 0.07, 0]));
  const yFloor = found.topY + 0.14;
  const yTop = yFloor + wallHeight;

  // Outer colonnade high-poly entasis columns on carved stone plinths
  const colR = 0.24;
  for (let ix = 0; ix <= baysX; ix++) {
    const x = -hx + ix * bayWidth;
    for (let iz = 0; iz <= baysZ; iz++) {
      if (ix > 0 && ix < baysX && iz > 0 && iz < baysZ) continue;
      const z = -hz + iz * bayWidth;
      group.add(
        createPlinth({
          colRadius: colR,
          height: 0.28,
          material: matStone,
          segments: pillarSegments,
          styleType: style.foundationType,
          pos: [x, yFloor + 0.14, z],
        })
      );
      group.add(
        createEntasisPillar({
          radiusBottom: colR,
          radiusTop: colR * style.columnTaper,
          height: wallHeight,
          material: matWood,
          segments: pillarSegments,
          pos: [x, yFloor + wallHeight * 0.5, z],
        })
      );
    }
  }

  // Helper: carved zhichuang palace window
  const addWindow = (cx, cy, cz, winW, winH, outSign, axis = 'Z') => {
    if (axis === 'Z') {
      group.add(createBox(winW, winH, 0.03, matShoji, [cx, cy, cz - outSign * 0.01]));
      const outP = cz + outSign * 0.032;
      addRectTrim(group, cx, cy, outP, winW, winH, 0.068, 0.08, matWood, 'Z');
      for (let mv = 1; mv < 4; mv++) {
        group.add(createBox(0.034, winH, 0.048, matWood, [cx - winW * 0.5 + winW * (mv / 4), cy, outP]));
      }
      for (let mh = 1; mh < 4; mh++) {
        group.add(createBox(winW, 0.034, 0.048, matWood, [cx, cy - winH * 0.5 + winH * (mh / 4), outP]));
      }
      const dLen = Math.min(winW, winH) * 0.58;
      group.add(createBox(dLen, 0.032, 0.052, matWood, [cx, cy, outP + outSign * 0.006], [0, 0, Math.PI * 0.25]));
      group.add(createBox(dLen, 0.032, 0.052, matWood, [cx, cy, outP + outSign * 0.006], [0, 0, -Math.PI * 0.25]));
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          group.add(createBox(0.11, 0.11, 0.025, matGold, [cx + sx * (winW * 0.5 - 0.04), cy + sy * (winH * 0.5 - 0.04), outP + outSign * 0.032]));
        }
      }
    } else {
      group.add(createBox(0.03, winH, winW, matShoji, [cx - outSign * 0.01, cy, cz]));
      const outP = cx + outSign * 0.032;
      addRectTrim(group, outP, cy, cz, winW, winH, 0.068, 0.08, matWood, 'X');
      for (let mv = 1; mv < 4; mv++) {
        group.add(createBox(0.048, winH, 0.034, matWood, [outP, cy, cz - winW * 0.5 + winW * (mv / 4)]));
      }
      for (let mh = 1; mh < 4; mh++) {
        group.add(createBox(0.048, 0.034, winW, matWood, [outP, cy - winH * 0.5 + winH * (mh / 4), cz]));
      }
      const dLen = Math.min(winW, winH) * 0.58;
      group.add(createBox(0.052, 0.032, dLen, matWood, [outP + outSign * 0.006, cy, cz], [Math.PI * 0.25, 0, 0]));
      group.add(createBox(0.052, 0.032, dLen, matWood, [outP + outSign * 0.006, cy, cz], [-Math.PI * 0.25, 0, 0]));
      for (const sz of [-1, 1]) {
        for (const sy of [-1, 1]) {
          group.add(createBox(0.025, 0.11, 0.11, matGold, [outP + outSign * 0.032, cy + sy * (winH * 0.5 - 0.04), cz + sz * (winW * 0.5 - 0.04)]));
        }
      }
    }
  };

  // Helper: stone kanqiang wainscot wall bay + optional window
  const addWainscotBay = (cx, cz, bayW, outSign, axis = 'Z', hasWindow = false) => {
    const skH = 0.78;
    if (axis === 'Z') {
      group.add(createBox(bayW, wallHeight - 0.10, 0.16, matWall, [cx, yFloor + wallHeight * 0.5, cz]));
      group.add(createBox(bayW, skH, 0.22, matStone, [cx, yFloor + skH * 0.5, cz + outSign * 0.02]));
      group.add(createBox(bayW, 0.09, 0.28, matStone, [cx, yFloor + skH + 0.03, cz + outSign * 0.06]));
      group.add(createBox(bayW, 0.08, 0.06, matWood, [cx, yFloor + skH + 0.11, cz + outSign * 0.085]));
      if (hasWindow) {
        addWindow(cx, yFloor + skH + 0.24 + 0.825, cz + outSign * 0.08, bayW * 0.62, 1.65, outSign, 'Z');
      } else {
        addRectTrim(group, cx, yFloor + skH + (wallHeight - skH - 0.30) * 0.5 + 0.06, cz + outSign * 0.085, bayW - 0.56, wallHeight - skH - 0.64, 0.055, 0.045, matWood, 'Z');
      }
    } else {
      group.add(createBox(0.16, wallHeight - 0.10, bayW, matWall, [cx, yFloor + wallHeight * 0.5, cz]));
      group.add(createBox(0.22, skH, bayW, matStone, [cx + outSign * 0.02, yFloor + skH * 0.5, cz]));
      group.add(createBox(0.28, 0.09, bayW, matStone, [cx + outSign * 0.06, yFloor + skH + 0.03, cz]));
      group.add(createBox(0.06, 0.08, bayW, matWood, [cx + outSign * 0.085, yFloor + skH + 0.11, cz]));
      if (hasWindow) {
        addWindow(cx + outSign * 0.08, yFloor + skH + 0.24 + 0.825, cz, bayW * 0.62, 1.65, outSign, 'X');
      } else {
        addRectTrim(group, cx + outSign * 0.085, yFloor + skH + (wallHeight - skH - 0.30) * 0.5 + 0.06, cz, bayW - 0.56, wallHeight - skH - 0.64, 0.055, 0.045, matWood, 'X');
      }
    }
  };

  // Front (+Z) & Back (-Z) facades
  const innerZ = hz - 0.55;
  // Inner bay jamb posts + side return ties from outer colonnade to recessed facade
  for (let ix = 0; ix <= baysX; ix++) {
    const jx = -hx + ix * bayWidth;
    group.add(createBox(0.28, wallHeight, 0.24, matWood, [jx, yFloor + wallHeight * 0.5, innerZ]));
    group.add(createBox(0.26, 0.28, 0.60, matWood, [jx, yTop - 0.14, (hz + innerZ) * 0.5]));
  }
  // Continuous inner top header beam sealing the top of the recessed facade
  group.add(createBox(wX + 0.28, 0.24, 0.24, matWood, [0, yTop - 0.12, innerZ]));

  for (let ix = 0; ix < baysX; ix++) {
    const cx = -hx + (ix + 0.5) * bayWidth;
    const isDoor = baysX >= 5 ? Math.abs(ix - Math.floor(baysX / 2)) <= 1 : ix === Math.floor(baysX / 2);

    if (isDoor) {
      const bayW = bayWidth - 0.16;
      group.add(createBox(bayW + 0.08, 0.12, 0.22, matDark, [cx, yFloor + 0.06, innerZ + 0.02]));
      const doorBot = yFloor + 0.12;
      const doorH = wallHeight * 0.84 - 0.12;
      const qbH = doorH * 0.30;
      const wtH = doorH * 0.12;
      const sashH = doorH * 0.58;
      const leafW = bayW / 4.0;
      const sashY = doorBot + qbH + wtH + sashH * 0.5;

      // Glowing shoji backing recessed behind muntins
      group.add(createBox(bayW - 0.10, sashH - 0.04, 0.03, matShoji, [cx, sashY, innerZ - 0.015]));
      for (let li = 0; li < 4; li++) {
        const lx = cx - bayW * 0.5 + (li + 0.5) * leafW;
        const lw = leafW - 0.028;
        const qbY = doorBot + qbH * 0.5;
        group.add(createBox(lw, qbH, 0.095, matWood, [lx, qbY, innerZ + 0.005]));
        addRectTrim(group, lx, qbY, innerZ + 0.056, lw * 0.70, qbH * 0.64, 0.022, 0.018, matGold, 'Z');
        group.add(createBox(0.065, 0.065, 0.028, matGold, [lx, qbY, innerZ + 0.062]));

        const wtY = doorBot + qbH + wtH * 0.5;
        group.add(createBox(lw, wtH, 0.105, matWood, [lx, wtY, innerZ + 0.012]));
        addRectTrim(group, lx, wtY, innerZ + 0.068, lw * 0.72, wtH * 0.50, 0.014, 0.014, matGold, 'Z');

        addRectTrim(group, lx, sashY, innerZ + 0.032, lw - 0.02, sashH - 0.02, 0.044, 0.058, matWood, 'Z');
        group.add(createBox(0.024, sashH - 0.04, 0.048, matWood, [lx, sashY, innerZ + 0.032]));
        for (const mh of [1, 2, 3]) {
          group.add(createBox(lw - 0.04, 0.024, 0.048, matWood, [lx, doorBot + qbH + wtH + sashH * (mh / 4), innerZ + 0.032]));
        }
        const dLen = Math.min(lw * 0.76, sashH * 0.38);
        group.add(createBox(dLen, 0.022, 0.052, matWood, [lx, sashY, innerZ + 0.038], [0, 0, Math.PI * 0.25]));
        group.add(createBox(dLen, 0.022, 0.052, matWood, [lx, sashY, innerZ + 0.038], [0, 0, -Math.PI * 0.25]));
      }
      // Transom grille
      const tBot = doorBot + doorH;
      const tH = yFloor + wallHeight - tBot;
      if (tH > 0.04) {
        const ty = tBot + tH * 0.5;
        group.add(createBox(bayWidth - 0.16, tH, 0.14, matWall, [cx, ty, innerZ - 0.02]));
        const rw = bayWidth - 0.34;
        for (let ir = 0; ir < 9; ir++) {
          group.add(createBox(0.028, tH - 0.04, 0.055, matWood, [cx - rw * 0.5 + rw * ((ir + 0.5) / 9), ty, innerZ + 0.035]));
        }
        group.add(createBox(rw, 0.028, 0.062, matGold, [cx, ty, innerZ + 0.04]));
      }
    } else {
      addWainscotBay(cx, innerZ, bayWidth, 1, 'Z', true);
    }
    addWainscotBay(cx, -hz + 0.05, bayWidth, -1, 'Z', false);
  }

  // Left (-X) & Right (+X) side walls
  for (const side of [-1, 1]) {
    for (let iz = 0; iz < baysZ; iz++) {
      const cz = -hz + (iz + 0.5) * bayWidth;
      const isMid = baysZ >= 3 ? iz > 0 && iz < baysZ - 1 : true;
      addWainscotBay(side * hx, cz, bayWidth, side, 'X', isMid);
    }
  }

  // Architrave beams + quesi spandrels + gold-trimmed painted frieze + bian'e plaque
  const matFrieze = style.name === 'chinese' ? mats.wood_painted_teal : matDark;
  for (const side of [-1, 1]) {
    group.add(createBox(wX + 0.48, 0.32, 0.30, matWood, [0, yTop - 0.14, side * hz]));
    group.add(createBox(0.30, 0.32, wZ + 0.48, matWood, [side * hx, yTop - 0.14, 0]));
    group.add(createBox(wX + 0.34, 0.36, 0.22, matFrieze, [0, yTop + 0.12, side * (hz + 0.04)]));
    group.add(createBox(0.22, 0.36, wZ + 0.34, matFrieze, [side * (hx + 0.04), yTop + 0.12, 0]));
    for (const dy of [-0.16, 0.16]) {
      group.add(createBox(wX + 0.38, 0.036, 0.25, matGold, [0, yTop + 0.12 + dy, side * (hz + 0.04)]));
      group.add(createBox(0.25, 0.036, wZ + 0.38, matGold, [side * (hx + 0.04), yTop + 0.12 + dy, 0]));
    }
  }
  for (let ix = 0; ix < baysX; ix++) {
    const cx = -hx + (ix + 0.5) * bayWidth;
    addRectTrim(group, cx, yTop + 0.12, hz + 0.16, bayWidth * 0.62, 0.20, 0.024, 0.022, matGold, 'Z');
    for (const sx of [-1, 1]) {
      const qx = cx + sx * (bayWidth * 0.5 - 0.36);
      for (const sz of [-1, 1]) {
        group.add(createBox(0.34, 0.18, 0.12, matWood, [qx, yTop - 0.38, sz * hz]));
        group.add(createBox(0.28, 0.036, 0.135, matGold, [qx, yTop - 0.35, sz * hz]));
      }
    }
  }
  for (let iz = 0; iz < baysZ; iz++) {
    const cz = -hz + (iz + 0.5) * bayWidth;
    for (const sx of [-1, 1]) {
      addRectTrim(group, sx * (hx + 0.16), yTop + 0.12, cz, bayWidth * 0.62, 0.20, 0.024, 0.022, matGold, 'X');
    }
  }

  // Hanging Imperial Bian'e Hall Plaque
  const plZ = hz + 0.24;
  const plY = yTop - 0.34;
  const plRot = [-0.20, 0, 0];
  group.add(createBox(1.62, 0.80, 0.14, matWood, [0, plY, plZ], plRot));
  group.add(createBox(1.50, 0.68, 0.155, matGold, [0, plY, plZ + 0.008], plRot));
  group.add(createBox(1.36, 0.54, 0.165, matDark, [0, plY, plZ + 0.014], plRot));
  for (const gx of [-0.40, 0, 0.40]) {
    group.add(createBox(0.22, 0.042, 0.024, matGold, [gx, plY + 0.12, plZ + 0.105], plRot));
    group.add(createBox(0.042, 0.32, 0.024, matGold, [gx, plY, plZ + 0.105], plRot));
    group.add(createBox(0.20, 0.036, 0.024, matGold, [gx, plY - 0.10, plZ + 0.105], plRot));
  }

  // Perimeter dougong brackets seated flush on top of the frieze beam
  placeBracketsPerimeter(group, hx, hz, yTop + 0.24, bayWidth * 0.5, style, matWood, 1.0);

  // Continuous timber keta eave purlin beams resting directly on dougong brackets + clean soffit/attic enclosure
  for (const side of [-1, 1]) {
    group.add(createBox(wX + 0.64, 0.18, 0.24, matWood, [0, yTop + 0.72, side * (hz + 0.16)]));
    group.add(createBox(0.24, 0.18, wZ + 0.64, matWood, [side * (hx + 0.16), yTop + 0.72, 0]));
  }
  group.add(createBox(wX + 0.36, 0.14, wZ + 0.36, matDark, [0, yTop + 0.26, 0]));
  group.add(createBox(wX - 0.48, 0.68, wZ - 0.48, matDark, [0, yTop + 0.62, 0]));
  group.add(createBox(Math.max(1.0, wX - 1.8), 0.90, Math.max(1.0, wZ - 1.8), matDark, [0, yTop + 1.15, 0]));

  // Curved 3D-tiled hip roof seated solidly onto bracket tops
  const overhang = 2.15;
  const roofH = Math.max(3.2, wZ * 0.44);
  let ridgeY = yTop;
  if (doubleEave) {
    const lowRoof = buildCurvedRoof({
      halfX: hx + overhang,
      halfZ: hz + overhang,
      ridgeHalfX: Math.max(1.6, hx * 0.58) * 1.15,
      roofHeight: roofH * 0.45,
      yEave: yTop + 0.16,
      style,
      mats,
      seed,
      tileDensity,
      tilePattern,
    });
    group.add(lowRoof.group);
    const upHX = hx * 0.78;
    const upHZ = hz * 0.78;
    const upBot = yTop + roofH * 0.38;
    const upH = 1.65;
    group.add(createBox(upHX * 2, upH, upHZ * 2, matWall, [0, upBot + upH * 0.5, 0]));
    placeBracketsPerimeter(group, upHX, upHZ, upBot + upH - 0.06, bayWidth * 0.55, style, matWood, 0.82);
    const upRoof = buildCurvedRoof({
      halfX: upHX + 1.85,
      halfZ: upHZ + 1.85,
      ridgeHalfX: Math.max(1.2, upHX * 0.62),
      roofHeight: roofH * 0.92,
      yEave: upBot + upH - 0.04,
      style,
      mats,
      seed: seed + 51,
      tileDensity,
      tilePattern,
      gableStyle: true,
      hangingBells: true,
    });
    group.add(upRoof.group);
    ridgeY = upRoof.ridgeY;
  } else {
    const mainRoof = buildCurvedRoof({
      halfX: hx + overhang,
      halfZ: hz + overhang,
      ridgeHalfX: Math.max(1.6, hx * 0.58),
      roofHeight: roofH,
      yEave: yTop + 0.16,
      style,
      mats,
      seed,
      tileDensity,
      tilePattern,
      gableStyle: true,
      hangingBells: true,
    });
    group.add(mainRoof.group);
    ridgeY = mainRoof.ridgeY;
  }

  return { group, totalHeight: ridgeY + 0.9, radius: Math.max(padX, padZ) * 0.62 };
}

export function generatePagoda({
  styleName = 'japanese',
  tiers = 5,
  tileDensity = 0.85,
  tilePattern = 'traditional',
  pillarSegments = 48,
  seed = 42,
  mats,
}) {
  const style = getStyle(styleName);
  const group = new THREE.Group();
  group.name = `Pagoda_${style.name}`;

  const matWood = mats[style.woodPrimary];
  const matDark = mats.wood_dark_timber;
  const matWall = mats[style.wall];
  const matShoji = mats[style.window];
  const matStone = mats[style.foundation];
  const matFinial = mats[style.finial];

  const baseW = 6.2;
  const foundH = 1.65;
  const found =
    style.foundationType === 'xumizuo'
      ? buildXumizuoFoundation({ widthX: baseW + 2.2, widthZ: baseW + 2.2, height: foundH, style, mats, tiers: 1 })
      : buildIshigakiFoundation({ widthX: baseW + 2.2, widthZ: baseW + 2.2, height: foundH, style, mats, seed });
  group.add(found.group);

  let curY = found.topY;
  let lastRoofTop = curY;

  for (let t = 0; t < tiers; t++) {
    const scale = Math.pow(0.89, t);
    const w = baseW * scale;
    const hw = w * 0.5;
    const floorH = (t === 0 ? 3.4 : 2.65) * Math.pow(0.95, t);
    const colR = 0.19 * Math.pow(0.94, t);

    // Core wall & shoji front panels
    group.add(createBox(w - 0.5, floorH, w - 0.5, matWall, [0, curY + floorH * 0.5, 0]));
    for (const sz of [-1, 1]) {
      group.add(createBox(w * 0.42, floorH * 0.52, 0.06, matShoji, [0, curY + floorH * 0.5, sz * (hw - 0.22)]));
    }

    // Perimeter columns on plinths
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * (hw - 0.18);
        const pz = sz * (hw - 0.18);
        group.add(createPlinth({ colRadius: colR, height: 0.22, material: matStone, segments: pillarSegments, styleType: style.foundationType, pos: [px, curY + 0.11, pz] }));
        group.add(createEntasisPillar({ radiusBottom: colR, radiusTop: colR * 0.88, height: floorH, material: matWood, segments: pillarSegments, pos: [px, curY + floorH * 0.5, pz] }));
      }
    }

    // Balcony railing on upper tiers with vertical posts connecting handrail to deck
    if (t > 0) {
      const bW = w + 0.9;
      const bHW = bW * 0.5;
      group.add(createBox(bW, 0.12, bW, matDark, [0, curY + 0.06, 0]));
      for (const s of [-1, 1]) {
        group.add(createBox(bW, 0.08, 0.08, matWood, [0, curY + 0.72, s * bHW]));
        group.add(createBox(0.08, 0.08, bW, matWood, [s * bHW, curY + 0.72, 0]));
        group.add(createBox(bW, 0.06, 0.06, matWood, [0, curY + 0.36, s * bHW]));
        group.add(createBox(0.06, 0.06, bW, matWood, [s * bHW, curY + 0.36, 0]));
      }
      // Corner & intermediate vertical posts anchoring rails to deck
      const nPosts = 4;
      for (let pi = 0; pi <= nPosts; pi++) {
        const off = -bHW + bW * (pi / nPosts);
        for (const s of [-1, 1]) {
          group.add(createBox(0.09, 0.68, 0.09, matWood, [off, curY + 0.40, s * bHW]));
          if (pi > 0 && pi < nPosts) {
            group.add(createBox(0.09, 0.68, 0.09, matWood, [s * bHW, curY + 0.40, off]));
          }
        }
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          group.add(createLatheProfile([[0.055, 0], [0.072, 0.06], [0.03, 0.14], [0.006, 0.18]], matFinial, 16, [sx * bHW, curY + 0.74, sz * bHW]));
        }
      }
    }

    const yEave = curY + floorH;
    placeBracketsPerimeter(group, hw, hw, yEave - 0.04, Math.max(1.0, w / 3.2), style, matWood, scale * 0.85);
    group.add(createBox(w - 0.30, 0.80, w - 0.30, matDark, [0, yEave + 0.36, 0]));
    const roofH = (t === tiers - 1 ? 2.45 : 1.72) * scale;
    const overhang = 1.9 * Math.pow(0.92, t);
    const r = buildCurvedRoof({
      halfX: hw + overhang,
      halfZ: hw + overhang,
      ridgeHalfX: 0.05,
      roofHeight: roofH,
      yEave: yEave + 0.34,
      style,
      mats,
      seed: seed + t * 31,
      tileDensity: tileDensity * (t === 0 ? 0.95 : 0.78),
      tilePattern,
      hangingBells: true,
    });
    group.add(r.group);
    lastRoofTop = r.ridgeY;
    curY = yEave + roofH * 0.56;
  }

  // Multi-ring bronze/gold sorin spire
  const spireBaseY = lastRoofTop - 0.08;
  const spireH = 4.2;
  const spireProf = [[0.42, 0], [0.36, 0.22], [0.24, 0.42], [0.16, 0.65], [0.10, spireH * 0.85], [0.02, spireH]];
  group.add(createLatheProfile(spireProf, matFinial, 28, [0, spireBaseY, 0]));
  for (let i = 0; i < 9; i++) {
    const ry = spireBaseY + 0.95 + i * 0.24;
    const rr = 0.30 - i * 0.015;
    group.add(createLatheProfile([[rr * 0.5, -0.025], [rr, 0], [rr * 0.5, 0.025]], matFinial, 24, [0, ry, 0]));
  }

  const totalH = spireBaseY + spireH;
  return { group, totalHeight: totalH, radius: Math.max(baseW * 1.15, totalH * 0.52) };
}

export function generateGate({
  styleName = 'japanese_shrine',
  width = 5.2,
  height = 6.2,
  tileDensity = 0.85,
  tilePattern = 'traditional',
  pillarSegments = 48,
  seed = 12,
  shrineApproach = true,
  mats,
}) {
  const style = getStyle(styleName);
  const group = new THREE.Group();
  group.name = `Gate_${style.name}`;

  if (style.name.startsWith('chinese')) {
    return buildPaifang(group, width, height, style, mats, tileDensity, tilePattern, pillarSegments, seed);
  }
  return buildTorii(group, width, height, style, mats, pillarSegments, shrineApproach, seed);
}

function buildTorii(group, width, height, style, mats, pillarSegments, shrineApproach, seed) {
  const matVerm = mats.wood_vermilion;
  const matVermH = mats.wood_vermilion_h;
  const matBlack = mats.wood_black_lacquer;
  const matStone = mats.stone_granite;
  const matBronze = mats.metal_bronze_patina;
  const matGold = mats.metal_gold_leaf;

  const hx = width * 0.5;
  const pillarR = 0.28;
  const tilt = 0.065;

  for (const sx of [-1, 1]) {
    const px = sx * hx;
    const rotZ = sx * tilt;

    // Stepped octagonal granite daiza + carved kamebara pedestal
    group.add(createLatheProfile([[pillarR * 2.05, 0], [pillarR * 2.02, 0.04], [pillarR * 1.95, 0.13], [pillarR * 1.88, 0.16]], matStone, 8, [px, 0, 0], [0, Math.PI / 8, 0]));
    group.add(
      createLatheProfile(
        [
          [pillarR * 1.76, 0.14],
          [pillarR * 1.70, 0.26],
          [pillarR * 1.56, 0.39],
          [pillarR * 1.38, 0.50],
          [pillarR * 1.22, 0.56],
        ],
        matStone,
        pillarSegments,
        [px, 0, 0]
      )
    );

    // Tilted nemaki base wrap + bronze collar ring
    const nemY0 = 0.44;
    const nemX0 = px - sx * (nemY0 * tilt);
    group.add(
      createLatheProfile(
        [
          [pillarR * 1.13, 0],
          [pillarR * 1.12, 0.38],
          [pillarR * 1.09, 0.72],
          [pillarR * 1.06, 0.85],
          [pillarR * 1.03, 0.90],
        ],
        matBlack,
        pillarSegments,
        [nemX0, nemY0, 0],
        [0, 0, rotZ]
      )
    );
    group.add(createLatheProfile([[pillarR * 1.03, 0.88], [pillarR * 1.09, 0.89], [pillarR * 1.09, 0.94], [pillarR * 1.01, 0.95]], matBronze, pillarSegments, [nemX0, nemY0, 0], [0, 0, rotZ]));

    // High-poly entasis vermilion pillar
    const topX = px - sx * (height * tilt);
    const midX = (px + topX) * 0.5;
    group.add(
      createEntasisPillar({
        radiusBottom: pillarR,
        radiusTop: pillarR * 0.84,
        height,
        material: matVerm,
        segments: pillarSegments,
        entasis: 0.035,
        collarBands: false,
        pos: [midX, height * 0.5 + 0.20, 0],
        rot: [0, 0, rotZ],
      })
    );

    // Daiwa collar + bronze band
    const daiY = height - 0.12;
    const daiX = px - sx * (daiY * tilt);
    group.add(createLatheProfile([[pillarR * 0.90, -0.10], [pillarR * 1.08, -0.07], [pillarR * 1.11, 0.02], [pillarR * 1.05, 0.09]], matBlack, pillarSegments, [daiX, daiY, 0]));
    group.add(createLatheProfile([[pillarR * 1.06, -0.12], [pillarR * 1.11, -0.11], [pillarR * 1.11, -0.07], [pillarR * 1.06, -0.06]], matBronze, pillarSegments, [daiX, daiY, 0]));
  }

  // Nuki horizontal tie beam (horizontal grain!) + kusabi wedges + bronze end-caps
  const nukiY = height * 0.78;
  const nukiSpan = width + 1.85;
  group.add(createBox(nukiSpan, 0.34, 0.22, matVermH, [0, nukiY, 0]));
  for (const sx of [-1, 1]) {
    const nx = sx * (hx - nukiY * tilt);
    group.add(createBox(0.78, 0.10, 0.31, matBlack, [nx, nukiY + 0.19, 0]));
    group.add(createBox(0.72, 0.08, 0.30, matBlack, [nx, nukiY - 0.19, 0]));
    group.add(createBox(0.14, 0.365, 0.245, matBronze, [sx * (nukiSpan * 0.5 - 0.05), nukiY, 0]));
  }

  // Gakuzuka strut + hengaku shrine plaque on stepped dai pedestal
  const gakH = height - 0.04 - nukiY;
  group.add(createBox(0.28, gakH, 0.22, matVerm, [0, nukiY + gakH * 0.5, 0]));
  const fW = 0.78;
  const fH = 1.00;
  const fD = 0.28;
  group.add(createBox(0.86, 0.10, 0.30, matBlack, [0, nukiY + 0.195, 0]));
  const pY = Math.min(height - 0.12 - fH * 0.5, nukiY + 0.24 + fH * 0.5);
  group.add(createBox(fW, fH, fD, matBlack, [0, pY, 0]));
  for (const sz of [-1, 1]) {
    const fz = sz * (fD * 0.5 + 0.01);
    addRectTrim(group, 0, pY, fz + sz * 0.006, 0.60, 0.84, 0.045, 0.024, matGold, 'Z');
    for (const cx of [-1, 1]) {
      for (const cy of [-1, 1]) {
        group.add(createBox(0.16, 0.16, 0.036, matBronze, [cx * (fW * 0.5 - 0.06), pY + cy * (fH * 0.5 - 0.06), fz + sz * 0.01]));
      }
    }
    const gz = fz + sz * 0.014;
    group.add(createBox(0.042, 0.58, 0.024, matGold, [0, pY + 0.02, gz]));
    group.add(createBox(0.28, 0.042, 0.024, matGold, [0, pY + 0.22, gz]));
    group.add(createBox(0.22, 0.038, 0.024, matGold, [0, pY + 0.04, gz]));
    group.add(createBox(0.30, 0.040, 0.024, matGold, [0, pY - 0.14, gz]));
    group.add(createBox(0.036, 0.18, 0.024, matGold, [-0.11, pY + 0.04, gz]));
    group.add(createBox(0.036, 0.18, 0.024, matGold, [0.11, pY + 0.04, gz]));
  }

  // Curved shimaki + peaked 6-vertex kasagi + swept bronze ridge crest
  const buildCurvedSweep = (span, profileZY, yOff, amp, material) => {
    const segs = 48;
    const pn = profileZY.length;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = (i / segs) * 2 - 1;
      const x = t * span * 0.5;
      const curve = amp * Math.pow(Math.abs(t), 2.4);
      const yBase = height + yOff + curve;
      for (let k = 0; k < pn; k++) {
        pos.push(x, yBase + profileZY[k][1], profileZY[k][0]);
      }
    }
    for (let i = 0; i < segs; i++) {
      const a = i * pn;
      const b = (i + 1) * pn;
      for (let k = 0; k < pn; k++) {
        const kn = (k + 1) % pn;
        idx.push(a + k, b + k, b + kn);
        idx.push(a + k, b + kn, a + kn);
      }
    }
    // End caps
    for (let k = 1; k < pn - 1; k++) {
      idx.push(0, k + 1, k);
      const end = segs * pn;
      idx.push(end, end + k, end + k + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return enableShadow(new THREE.Mesh(geo, material));
  };

  const spanTop = width + 3.4;
  const spanK = spanTop + 0.45;
  const ampK = 0.68 * Math.pow(spanK / spanTop, 2.4);
  group.add(buildCurvedSweep(spanTop, [[-0.22, 0], [0.22, 0], [0.22, 0.30], [-0.22, 0.30]], -0.10, 0.68, matVermH));
  group.add(buildCurvedSweep(spanK, [[-0.26, 0], [0.26, 0], [0.38, 0.06], [0.38, 0.15], [0, 0.34], [-0.38, 0.15], [-0.38, 0.06]], 0.20, ampK, matBlack));
  group.add(buildCurvedSweep(spanK + 0.04, [[-0.075, 0.31], [0.075, 0.31], [0.055, 0.385], [0, 0.415], [-0.055, 0.385]], 0.20, ampK, matBronze));

  // Braided catenary shimenawa rope + tassels + white zigzag shide
  const xAtt = hx - nukiY * tilt - pillarR * 0.72;
  const yAtt = nukiY - 0.19;
  const sag = 0.42;
  const ropePts = [];
  for (let i = 0; i <= 32; i++) {
    const u = (i / 32) * 2 - 1;
    ropePts.push(new THREE.Vector3(u * xAtt, yAtt - sag * (1 - u * u), 0.02));
  }
  const ropeCurve = new THREE.CatmullRomCurve3(ropePts);
  const ropeGeo = new THREE.TubeGeometry(ropeCurve, 36, 0.085, 10, false);
  group.add(enableShadow(new THREE.Mesh(ropeGeo, mats.straw_shimenawa)));

  for (const ut of [-0.48, 0, 0.48]) {
    const tx = ut * xAtt;
    const ty = yAtt - sag * (1 - ut * ut) - 0.06;
    group.add(createLatheProfile([[0.018, -0.30], [0.046, 0]], mats.straw_shimenawa, 10, [tx, ty, 0.02]));
  }
  for (const us of [-0.70, -0.24, 0.24, 0.70]) {
    const sxP = us * xAtt;
    const syTop = yAtt - sag * (1 - us * us) - 0.05;
    for (let k = 0; k < 4; k++) {
      const sign = k % 2 === 0 ? 1 : -1;
      group.add(createBox(0.095, 0.145, 0.012, mats.paper_shide, [sxP + sign * 0.028, syTop - 0.08 - k * 0.115, 0.04], [0, 0, sign * 0.34]));
    }
  }

  if (shrineApproach) {
    group.add(buildFlagstonePath({ zStart: -14, zEnd: 12, width: 3.2, mats, seed: seed + 3 }));
    const lPos = [
      [-3.35, 0, 4.8],
      [3.35, 0, 4.8],
      [-3.15, 0, -5.5],
      [3.15, 0, -5.5],
      [-3.05, 0, -11.5],
      [3.05, 0, -11.5],
    ];
    lPos.forEach((p, idx) => group.add(buildStoneLantern({ position: p, mats, scale: 1.05, glow: true, addLight: idx < 2 })));
    group.add(buildCourtyardWall([-18, -0.6], [-3.85, -0.6], 1.95, style, mats));
    group.add(buildCourtyardWall([3.85, -0.6], [18, -0.6], 1.95, style, mats));
  }

  return { group, totalHeight: height + 1.25, radius: shrineApproach ? 11.5 : 6.2 };
}

function buildPaifang(group, width, height, style, mats, tileDensity, tilePattern, pillarSegments, seed) {
  const matWood = mats[style.woodPrimary];
  const matStone = mats[style.foundation];
  const matFrieze = mats.wood_painted_teal;
  const matGold = mats.metal_gold_leaf;
  const cSpan = width * 0.52;
  const sSpan = width * 0.34;
  const xs = [-(cSpan * 0.5 + sSpan), -cSpan * 0.5, cSpan * 0.5, cSpan * 0.5 + sSpan];
  const hs = [height * 0.80, height, height, height * 0.80];

  xs.forEach((x, idx) => {
    const h = hs[idx];
    group.add(createBox(0.72, 0.85, 1.35, matStone, [x, 0.425, 0]));
    group.add(createEntasisPillar({ radiusBottom: 0.22, radiusTop: 0.19, height: h, material: matWood, segments: pillarSegments, pos: [x, h * 0.5, 0] }));
  });

  // Center bay: lower crossbeam + tight frieze panel + upper lintel beam (zero gaps into pillars!)
  const cLowY = height * 0.78;
  const cHighY = height * 0.96;
  group.add(createBox(cSpan + 0.24, 0.28, 0.28, matWood, [0, cLowY, 0]));
  group.add(createBox(cSpan + 0.14, cHighY - cLowY, 0.20, matFrieze, [0, (cLowY + cHighY) * 0.5, 0]));
  group.add(createBox(cSpan + 0.34, 0.24, 0.30, matWood, [0, cHighY, 0]));
  addRectTrim(group, 0, (cLowY + cHighY) * 0.5, 0.11, cSpan - 0.52, (cHighY - cLowY) * 0.66, 0.03, 0.025, matGold, 'Z');

  // Side bays: lower crossbeam + tight frieze panel + upper lintel beam
  for (const sx of [-1, 1]) {
    const cx = sx * (cSpan * 0.5 + sSpan * 0.5);
    const sLowY = height * 0.62;
    const sHighY = height * 0.77;
    group.add(createBox(sSpan + 0.24, 0.24, 0.26, matWood, [cx, sLowY, 0]));
    group.add(createBox(sSpan + 0.14, sHighY - sLowY, 0.18, matFrieze, [cx, (sLowY + sHighY) * 0.5, 0]));
    group.add(createBox(sSpan + 0.28, 0.20, 0.28, matWood, [cx, sHighY, 0]));
    addRectTrim(group, cx, (sLowY + sHighY) * 0.5, 0.10, sSpan - 0.42, (sHighY - sLowY) * 0.62, 0.026, 0.022, matGold, 'Z');
  }

  // Dougong brackets seated solidly on top of upper lintel under the central roof
  placeBracketsPerimeter(group, cSpan * 0.5, 0.32, cHighY + 0.08, cSpan * 0.48, style, matWood, 0.78);

  const r = buildCurvedRoof({
    halfX: cSpan * 0.5 + 1.25,
    halfZ: 1.45,
    ridgeHalfX: cSpan * 0.42,
    roofHeight: 1.55,
    yEave: cHighY + 0.46,
    style,
    mats,
    seed,
    tileDensity,
    tilePattern,
    hangingBells: true,
  });
  group.add(r.group);
  return { group, totalHeight: r.ridgeY + 0.6, radius: width * 0.95 };
}

export function generatePavilion({
  styleName = 'japanese',
  tileDensity = 0.85,
  tilePattern = 'traditional',
  pillarSegments = 48,
  seed = 33,
  mats,
}) {
  const style = getStyle(styleName);
  const group = new THREE.Group();
  group.name = `Pavilion_${style.name}`;

  const matWood = mats[style.woodPrimary];
  const matDark = mats.wood_dark_timber;
  const matStone = mats[style.foundation];
  const matFinial = mats[style.finial];

  const w = 4.6;
  const hw = w * 0.5;
  const found =
    style.foundationType === 'xumizuo'
      ? buildXumizuoFoundation({ widthX: w + 1.6, widthZ: w + 1.6, height: 0.95, style, mats, tiers: 1, includeBalustrade: false })
      : buildIshigakiFoundation({ widthX: w + 1.6, widthZ: w + 1.6, height: 0.95, style, mats, seed });
  group.add(found.group);

  const yFloor = found.topY + 0.10;
  group.add(createBox(w + 0.5, 0.10, w + 0.5, matDark, [0, found.topY + 0.05, 0]));
  const colH = 3.1;
  const colR = 0.18;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (hw - 0.18);
      const pz = sz * (hw - 0.18);
      group.add(createPlinth({ colRadius: colR, height: 0.20, material: matStone, segments: pillarSegments, styleType: style.foundationType, pos: [px, yFloor + 0.10, pz] }));
      group.add(createEntasisPillar({ radiusBottom: colR, radiusTop: colR * 0.88, height: colH, material: matWood, segments: pillarSegments, pos: [px, yFloor + colH * 0.5, pz] }));
    }
  }

  // Open side & back railings WITH vertical posts anchoring rails solidly to floor deck
  for (const sx of [-1, 1]) {
    group.add(createBox(0.10, 0.08, w - 0.4, matWood, [sx * (hw - 0.18), yFloor + 0.72, 0]));
    group.add(createBox(0.10, 0.06, w - 0.4, matWood, [sx * (hw - 0.18), yFloor + 0.36, 0]));
    for (const pz of [-1.0, 0.0, 1.0]) {
      group.add(createBox(0.08, 0.72, 0.08, matWood, [sx * (hw - 0.18), yFloor + 0.36, pz]));
    }
  }
  group.add(createBox(w - 0.4, 0.08, 0.10, matWood, [0, yFloor + 0.72, -(hw - 0.18)]));
  group.add(createBox(w - 0.4, 0.06, 0.10, matWood, [0, yFloor + 0.36, -(hw - 0.18)]));
  for (const px of [-1.0, 0.0, 1.0]) {
    group.add(createBox(0.08, 0.72, 0.08, matWood, [px, yFloor + 0.36, -(hw - 0.18)]));
  }

  // Top beams + brackets + pyramidal tiled roof + bronze finial + flanking stone lanterns
  const yTop = yFloor + colH;
  for (const s of [-1, 1]) {
    group.add(createBox(w, 0.26, 0.24, matWood, [0, yTop - 0.10, s * (hw - 0.18)]));
    group.add(createBox(0.24, 0.26, w, matWood, [s * (hw - 0.18), yTop - 0.10, 0]));
  }
  placeBracketsPerimeter(group, hw - 0.18, hw - 0.18, yTop - 0.02, 2.0, style, matWood, 0.82);
  for (const s of [-1, 1]) {
    group.add(createBox(w + 0.24, 0.16, 0.20, matWood, [0, yTop + 0.40, s * (hw - 0.18)]));
    group.add(createBox(0.20, 0.16, w + 0.24, matWood, [s * (hw - 0.18), yTop + 0.40, 0]));
  }
  group.add(createBox(w - 0.42, 0.14, w - 0.42, matDark, [0, yTop + 0.32, 0]));

  const roof = buildCurvedRoof({
    halfX: hw + 1.85,
    halfZ: hw + 1.85,
    ridgeHalfX: 0.04,
    roofHeight: 2.35,
    yEave: yTop - 0.12,
    style,
    mats,
    seed,
    tileDensity,
    tilePattern,
    hangingBells: true,
  });
  group.add(roof.group);

  group.add(createLatheProfile([[0.34, 0], [0.28, 0.22], [0.36, 0.42], [0.22, 0.72], [0.06, 1.05], [0.01, 1.2]], matFinial, 24, [0, roof.ridgeY - 0.04, 0]));
  group.add(buildStoneLantern({ position: [-3.8, 0, 3.6], mats, scale: 0.95, glow: true, addLight: true }));
  group.add(buildStoneLantern({ position: [3.8, 0, 3.6], mats, scale: 0.95, glow: true, addLight: true }));

  return { group, totalHeight: roof.ridgeY + 1.2, radius: 6.2 };
}

export function generateCourtyard({
  styleName = 'japanese',
  tileDensity = 0.72,
  tilePattern = 'traditional',
  pillarSegments = 48,
  seed = 108,
  mats,
}) {
  const style = getStyle(styleName);
  const group = new THREE.Group();
  group.name = `Courtyard_${style.name}`;

  const hall = generateTempleHall({
    styleName,
    baysX: 5,
    baysZ: 3,
    tileDensity,
    tilePattern,
    pillarSegments,
    seed,
    mats,
  });
  hall.group.position.set(0, 0, -3.5);
  group.add(hall.group);

  const gateStyle = style.name.startsWith('japanese') ? 'japanese_shrine' : styleName;
  const gate = generateGate({
    styleName: gateStyle,
    width: 5.4,
    height: 6.0,
    tileDensity: tileDensity * 0.85,
    tilePattern,
    pillarSegments,
    seed: seed + 5,
    shrineApproach: false,
    mats,
  });
  gate.group.position.set(0, 0, 12.5);
  group.add(gate.group);

  group.add(buildFlagstonePath({ zStart: 4.8, zEnd: 16.0, width: 3.1, mats, seed: seed + 11 }));
  [
    [-2.65, 0, 9.8],
    [2.65, 0, 9.8],
    [-2.65, 0, 5.8],
    [2.65, 0, 5.8],
  ].forEach((p, idx) => group.add(buildStoneLantern({ position: p, mats, scale: 1.08, glow: true, addLight: idx < 2 })));

  const wallH = 2.95;
  group.add(buildCourtyardWall([-13.5, 12.5], [-3.8, 12.5], wallH, style, mats));
  group.add(buildCourtyardWall([3.8, 12.5], [13.5, 12.5], wallH, style, mats));
  group.add(buildCourtyardWall([-13.5, 12.5], [-13.5, -13.5], wallH, style, mats));
  group.add(buildCourtyardWall([13.5, 12.5], [13.5, -13.5], wallH, style, mats));
  group.add(buildCourtyardWall([-13.5, -13.5], [13.5, -13.5], wallH, style, mats));

  return { group, totalHeight: hall.totalHeight, radius: 17.5 };
}
