import * as THREE from 'three';
import {
  addRectTrim,
  createBox,
  createBracketCluster,
  createEntasisPillar,
  createLatheProfile,
  createPlinth,
  enableShadow,
  makeRng,
} from '../generators/utils.js';
import { buildStoneLantern } from '../generators/props.js';
import { generateGate } from '../generators/archetypes.js';
import {
  evalEaveSlopeY,
  FOUND_H,
  GRID_U,
  HALF_U,
  ROOF_DECK_THICK,
  ROOF_EAVE_DROP,
  ROOF_OVERHANG,
  ROOF_PEAK_Y,
  ROOF_TOP_RISE,
  ROOF_Z_TIP,
  ROOF_Z_TOP,
  ROOF_Z_WALL,
  STORY_H,
} from './grid.js';

export const BLOCK_CATEGORIES = [
  { id: 'foundation', label: 'Foundation' },
  { id: 'structure', label: 'Structure' },
  { id: 'roof', label: 'Roofs' },
  { id: 'props', label: 'Props' },
];

export const BLOCK_CATALOG = [
  // Foundation
  { id: 'foundation_block', name: 'Terrace Block', category: 'foundation', slotType: 'cell', layer: 'foundation', defaultLevel: 0, hint: '2.6×2.6m stone base' },
  { id: 'foundation_stairs', name: 'Grand Stairs', category: 'foundation', slotType: 'cell', layer: 'foundation', defaultLevel: 0, hint: 'Steps + danbi ramp' },
  { id: 'foundation_balustrade', name: 'Stone Balustrade', category: 'foundation', slotType: 'edge', layer: 'foundation', defaultLevel: 0, hint: 'Snaps to terrace edge' },

  // Structure
  { id: 'hall_core', name: 'Structural Bay', category: 'structure', slotType: 'cell', layer: 'structure', defaultLevel: 0, hint: 'Pillars + floor + ceiling' },
  { id: 'wall_solid', name: 'Solid Wall Bay', category: 'structure', slotType: 'edge', layer: 'structure', defaultLevel: 0, hint: 'Wall + dougong + purlin' },
  { id: 'wall_window', name: 'Lattice Window', category: 'structure', slotType: 'edge', layer: 'structure', defaultLevel: 0, hint: 'Shoji/zhichuang + brackets' },
  { id: 'wall_door', name: 'Palace Door Bay', category: 'structure', slotType: 'edge', layer: 'structure', defaultLevel: 0, hint: '4-leaf geshan doors' },
  { id: 'colonnade_open', name: 'Open Colonnade', category: 'structure', slotType: 'edge', layer: 'structure', defaultLevel: 0, hint: 'Spandrels + brackets' },
  { id: 'balcony_rail', name: 'Balcony Railing', category: 'structure', slotType: 'edge', layer: 'structure', defaultLevel: 1, hint: 'Deck + posts + handrail' },

  // Roofs
  { id: 'roof_eave_straight', name: 'Straight Eave', category: 'roof', slotType: 'cell', layer: 'roof', defaultLevel: 0, hint: 'Snaps flush on purlin' },
  { id: 'roof_hip_corner', name: 'Hip Corner 90°', category: 'roof', slotType: 'cell', layer: 'roof', defaultLevel: 0, hint: 'Swept ridge + wind bell' },
  { id: 'roof_ridge_straight', name: 'Ridge Span', category: 'roof', slotType: 'cell', layer: 'roof', defaultLevel: 0, hint: 'Double slope + main ridge' },
  { id: 'roof_ridge_end', name: 'Ridge End Cap', category: 'roof', slotType: 'cell', layer: 'roof', defaultLevel: 0, hint: 'Chiwen finial hip cap' },
  { id: 'roof_dormer', name: 'Dormer Gable', category: 'roof', slotType: 'cell', layer: 'roof', defaultLevel: 0, hint: 'Chidori-hafu gable' },
  { id: 'roof_pyramid_cap', name: 'Pyramid Spire', category: 'roof', slotType: 'cell', layer: 'roof', defaultLevel: 0, hint: '4-sided roof + sorin' },

  // Props
  { id: 'courtyard_wall', name: 'Courtyard Wall', category: 'props', slotType: 'edge', layer: 'props', defaultLevel: 0, hint: 'Tiled perimeter wall' },
  { id: 'torii_gate', name: 'Torii Gate', category: 'props', slotType: 'cell', layer: 'props', defaultLevel: 0, hint: 'Shrine gate + shimenawa' },
  { id: 'stone_lantern', name: 'Stone Lantern', category: 'props', slotType: 'cell', layer: 'props', defaultLevel: 0, hint: 'Glowing toro lantern' },
  { id: 'flagstone_tile', name: 'Flagstone Tile', category: 'props', slotType: 'cell', layer: 'props', defaultLevel: 0, hint: 'Weathered courtyard stone' },
];

export const BLOCK_MAP = Object.fromEntries(BLOCK_CATALOG.map((b) => [b.id, b]));

// ---------------- Shared Tile Geometries ----------------

function buildConcavePanGeo(w, len) {
  const segs = 6;
  const thick = 0.02;
  const depth = 0.04;
  const pos = [];
  const uvs = [];
  const idx = [];
  const profile = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    profile.push([(t - 0.5) * w, depth * Math.pow((t - 0.5) * 2, 2)]);
  }
  const n = profile.length;
  const hz = len * 0.5;
  const pushV = (x, y, z, u, v) => {
    pos.push(x, y, z);
    uvs.push(u, v);
  };
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] + thick * 0.5, -hz, i / (n - 1), 0);
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] + thick * 0.5, hz, i / (n - 1), 1);
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] - thick * 0.5, -hz, i / (n - 1), 0);
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] - thick * 0.5, hz, i / (n - 1), 1);
  for (let i = 0; i < n - 1; i++) {
    idx.push(i, n + i, n + i + 1, i, n + i + 1, i + 1);
    idx.push(2 * n + i, 2 * n + i + 1, 3 * n + i + 1, 2 * n + i, 3 * n + i + 1, 3 * n + i);
    idx.push(n + i, 3 * n + i, 3 * n + i + 1, n + i, 3 * n + i + 1, n + i + 1);
    idx.push(i, i + 1, 2 * n + i + 1, i, 2 * n + i + 1, 2 * n + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildBarrelArchGeo(rTop, rBot, len, thick = 0.022, segs = 10) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const hz = len * 0.5;
  const n = segs + 1;
  const rTopIn = Math.max(0.005, rTop - thick);
  const rBotIn = Math.max(0.005, rBot - thick);
  const pushV = (x, y, z, u, v) => {
    pos.push(x, y, z);
    uvs.push(u, v);
  };
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const th = t * Math.PI;
    pushV(Math.cos(th) * rBot, Math.sin(th) * rBot, -hz, t, 0);
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const th = t * Math.PI;
    pushV(Math.cos(th) * rTop, Math.sin(th) * rTop, hz, t, 1);
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const th = t * Math.PI;
    pushV(Math.cos(th) * rBotIn, Math.sin(th) * rBotIn, -hz, t, 0);
  }
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const th = t * Math.PI;
    pushV(Math.cos(th) * rTopIn, Math.sin(th) * rTopIn, hz, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const oL0 = i;
    const oL1 = i + 1;
    const oU0 = n + i;
    const oU1 = n + i + 1;
    const iL0 = 2 * n + i;
    const iL1 = 2 * n + i + 1;
    const iU0 = 3 * n + i;
    const iU1 = 3 * n + i + 1;
    idx.push(oL0, oL1, oU1, oL0, oU1, oU0);
    idx.push(iL0, iU1, iL1, iL0, iU0, iU1);
    idx.push(oL0, iL0, iL1, oL0, iL1, oL1);
    idx.push(oU0, iU1, iU0, oU0, oU1, iU1);
  }
  idx.push(n, 2 * n, 0, n, 3 * n, 2 * n);
  idx.push(n + segs, segs, 2 * n + segs, n + segs, 2 * n + segs, 3 * n + segs);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildSangawaraGeo(w, len) {
  const segs = 10;
  const thick = 0.024;
  const pos = [];
  const uvs = [];
  const idx = [];
  const profile = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    let y;
    if (t < 0.68) {
      const s = t / 0.68;
      y = 0.044 * Math.pow((s - 0.5) * 2, 2);
    } else {
      const s = (t - 0.68) / 0.32;
      y = 0.044 + 0.062 * Math.sin(s * Math.PI);
    }
    profile.push([(t - 0.5) * w, y]);
  }
  const n = profile.length;
  const hz = len * 0.5;
  const pushV = (x, y, z, u, v) => {
    pos.push(x, y, z);
    uvs.push(u, v);
  };
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] + thick * 0.5, -hz, i / (n - 1), 0);
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] + thick * 0.5, hz, i / (n - 1), 1);
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] - thick * 0.5, -hz, i / (n - 1), 0);
  for (let i = 0; i < n; i++) pushV(profile[i][0], profile[i][1] - thick * 0.5, hz, i / (n - 1), 1);
  for (let i = 0; i < n - 1; i++) {
    idx.push(i, n + i, n + i + 1, i, n + i + 1, i + 1);
    idx.push(2 * n + i, 2 * n + i + 1, 3 * n + i + 1, 2 * n + i, 3 * n + i + 1, 3 * n + i);
    idx.push(n + i, 3 * n + i, 3 * n + i + 1, n + i, 3 * n + i + 1, n + i + 1);
    idx.push(i, i + 1, 2 * n + i + 1, i, 2 * n + i + 1, 2 * n + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildFishScaleGeo(w, len, thick = 0.022) {
  const hw = w * 0.5;
  const hl = len * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hl);
  shape.lineTo(hw, -hl);
  shape.lineTo(hw, hl - hw);
  shape.absarc(0, hl - hw, hw, 0, Math.PI, false);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -thick * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildDiamondTileGeo(w, len, thick = 0.022) {
  const hw = w * 0.5;
  const hl = len * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(0, -hl);
  shape.lineTo(hw, 0);
  shape.lineTo(0, hl);
  shape.lineTo(-hw, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -thick * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildBambooBarrelGeo(rMain, len, thick = 0.022, segs = 8) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const n = segs + 1;
  const zStops = [
    [-len * 0.5, 0.96],
    [-len * 0.22, 0.98],
    [-len * 0.16, 1.12],
    [-len * 0.10, 0.98],
    [len * 0.10, 0.98],
    [len * 0.16, 1.12],
    [len * 0.22, 0.98],
    [len * 0.5, 0.96],
  ];
  const m = zStops.length;
  const pushV = (x, y, z, u, v) => {
    pos.push(x, y, z);
    uvs.push(u, v);
  };
  for (let r = 0; r < m; r++) {
    const [z, mult] = zStops[r];
    const rad = rMain * mult;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const th = t * Math.PI;
      pushV(Math.cos(th) * rad, Math.sin(th) * rad, z, t, r / (m - 1));
    }
  }
  const inOff = m * n;
  for (let r = 0; r < m; r++) {
    const [z, mult] = zStops[r];
    const rad = Math.max(0.005, rMain * mult - thick);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const th = t * Math.PI;
      pushV(Math.cos(th) * rad, Math.sin(th) * rad, z, t, r / (m - 1));
    }
  }
  for (let r = 0; r < m - 1; r++) {
    for (let i = 0; i < segs; i++) {
      const oL0 = r * n + i;
      const oL1 = oL0 + 1;
      const oU0 = (r + 1) * n + i;
      const oU1 = oU0 + 1;
      idx.push(oL0, oL1, oU1, oL0, oU1, oU0);
      idx.push(inOff + oL0, inOff + oU1, inOff + oL1, inOff + oL0, inOff + oU0, inOff + oU1);
    }
    const oL0 = r * n;
    const oU0 = (r + 1) * n;
    idx.push(oU0, inOff + oL0, oL0, oU0, inOff + oU0, inOff + oL0);
    const oL1 = r * n + segs;
    const oU1 = (r + 1) * n + segs;
    idx.push(oU1, oL1, inOff + oL1, oU1, inOff + oL1, inOff + oU1);
  }
  const lastR = (m - 1) * n;
  for (let i = 0; i < segs; i++) {
    idx.push(i, inOff + i, inOff + i + 1, i, inOff + i + 1, i + 1);
    idx.push(lastR + i, inOff + lastR + i + 1, inOff + lastR + i, lastR + i, lastR + i + 1, inOff + lastR + i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a two-material curved roof surface patch + instanced 3D ceramic tiles.
 * evalFn(u, v) returns a THREE.Vector3 on the deck top surface, with u in [0,1] (left->right)
 * and v in [0,1] (lower eave->upper seam).
 */
function buildRoofPatch(group, { evalFn, xSpan, slopeLen, style, mats, tilePattern, tileDensity, seed = 1, includeEndcaps = true, includeRafters = true, rafterVStart = 0.0, rafterVEnd = 0.5 }) {
  const rng = makeRng(seed);
  const matTile = mats[style.tile];
  const matRafter = mats[style.woodRafter];
  const matFinial = mats[style.finial];
  const matEndcap =
    style.tile === 'tile_glazed_gold'
      ? mats.tile_endcap_gold || mats[style.ridge]
      : style.tile === 'tile_glazed_jade'
        ? mats.tile_endcap_jade || mats[style.ridge]
        : mats.tile_endcap_ibushi || mats[style.ridge];

  const nu = 10;
  const nv = 10;
  const positions = [];
  const uvs = [];
  const topIdxArr = [];
  const underIdxArr = [];
  let vOff = 0;

  const topGrid = [];
  const botGrid = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const rT = [];
    const rB = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const p = evalFn(u, v);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
      rT.push(vOff++);
      positions.push(p.x, p.y - ROOF_DECK_THICK, p.z);
      uvs.push(u, v);
      rB.push(vOff++);
    }
    topGrid.push(rT);
    botGrid.push(rB);
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      topIdxArr.push(topGrid[j][i], topGrid[j][i + 1], topGrid[j + 1][i + 1]);
      topIdxArr.push(topGrid[j][i], topGrid[j + 1][i + 1], topGrid[j + 1][i]);
      underIdxArr.push(botGrid[j + 1][i], botGrid[j + 1][i + 1], botGrid[j][i + 1]);
      underIdxArr.push(botGrid[j + 1][i], botGrid[j][i + 1], botGrid[j][i]);
    }
  }
  // Eave fascia lip
  for (let i = 0; i < nu; i++) {
    underIdxArr.push(topGrid[0][i], botGrid[0][i], botGrid[0][i + 1]);
    underIdxArr.push(topGrid[0][i], botGrid[0][i + 1], topGrid[0][i + 1]);
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  deckGeo.setIndex([...topIdxArr, ...underIdxArr]);
  deckGeo.addGroup(0, topIdxArr.length, 0);
  deckGeo.addGroup(topIdxArr.length, underIdxArr.length, 1);
  deckGeo.computeVertexNormals();
  group.add(enableShadow(new THREE.Mesh(deckGeo, [matTile, matRafter])));

  // Rafters + metallic end-caps tucked cleanly under deck
  if (includeRafters) {
    const nRaf = Math.max(4, Math.round(xSpan / 0.36));
    const rMats = [];
    const cMats = [];
    const dummy = new THREE.Object3D();
    for (let k = 1; k < nRaf; k++) {
      const u = k / nRaf;
      const p0 = evalFn(u, rafterVStart).add(new THREE.Vector3(0, -ROOF_DECK_THICK - 0.04, 0));
      const p1 = evalFn(u, rafterVEnd).add(new THREE.Vector3(0, -ROOF_DECK_THICK - 0.04, 0));
      const len = p0.distanceTo(p1);
      if (len < 0.08) continue;
      dummy.position.copy(p0).add(p1).multiplyScalar(0.5);
      dummy.lookAt(p1);
      dummy.scale.set(1, 1, len);
      dummy.updateMatrix();
      rMats.push(dummy.matrix.clone());

      dummy.position.copy(p0);
      dummy.lookAt(p1);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cMats.push(dummy.matrix.clone());
    }
    if (rMats.length > 0) {
      const rMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.068, 0.084, 1.0), matRafter, rMats.length);
      rMats.forEach((m, i) => rMesh.setMatrixAt(i, m));
      rMesh.instanceMatrix.needsUpdate = true;
      group.add(enableShadow(rMesh));

      const cMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.074, 0.090, 0.028), matFinial, cMats.length);
      cMats.forEach((m, i) => cMesh.setMatrixAt(i, m));
      cMesh.instanceMatrix.needsUpdate = true;
      group.add(enableShadow(cMesh));
    }
  }

  // Instanced 3D Ceramic Tiles
  const densityScale = 1.0 / Math.max(0.45, Math.min(1.5, tileDensity));
  const colSp = style.tileColSpacing * densityScale;
  const rowSp = style.tileRowSpacing * densityScale;
  const nCols = Math.max(3, Math.round(xSpan / colSp));
  const nRows = Math.max(2, Math.round(slopeLen / rowSp));
  const effColSp = xSpan / nCols;
  const effRowSp = slopeLen / nRows;

  const isStaggered = tilePattern === 'fish_scale' || tilePattern === 'diamond';
  const isSangawara = tilePattern === 'sangawara';
  const isFishScale = tilePattern === 'fish_scale';
  const isDiamond = tilePattern === 'diamond';
  const lapQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    isSangawara ? 0.04 : isFishScale ? 0.045 : 0.035
  );
  const brocadeAccent =
    style.tile === 'tile_glazed_gold'
      ? new THREE.Color('#2a8c68')
      : style.tile === 'tile_glazed_jade'
        ? new THREE.Color('#e8b238')
        : new THREE.Color('#707985');
  const white = new THREE.Color(0xffffff);

  const bMats = [];
  const pMats = [];
  const eMats = [];
  const bCols = [];
  const pCols = [];
  const basisMat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const dummy = new THREE.Object3D();
  const barrelN = isSangawara ? 0.014 : isStaggered ? 0.016 : 0.030;

  for (let j = 0; j < nRows; j++) {
    const v = (j + 0.5) / nRows;
    const shift = isStaggered && j % 2 === 1 ? 0.5 : 0;
    for (let ci = 0; ci < nCols; ci++) {
      const u = (ci + 0.5 + shift) / nCols;
      if (u > 1.01) continue;
      const p = evalFn(Math.min(1, u), v);
      const pUp = evalFn(Math.min(1, u), Math.min(1, v + 0.04));
      const pDn = evalFn(Math.min(1, u), Math.max(0, v - 0.04));
      const pRt = evalFn(Math.min(1, u + 0.04), v);
      const pLt = evalFn(Math.max(0, u - 0.04), v);
      const tanY = new THREE.Vector3().subVectors(pUp, pDn);
      const tanX = new THREE.Vector3().subVectors(pRt, pLt);
      if (tanY.lengthSq() < 1e-6 || tanX.lengthSq() < 1e-6) continue;
      tanY.normalize();
      tanX.normalize();
      const normal = new THREE.Vector3().crossVectors(tanY, tanX).normalize();
      if (normal.y < 0) normal.negate();
      const orthoX = new THREE.Vector3().crossVectors(normal, tanY).normalize();

      basisMat.makeBasis(orthoX, normal, tanY);
      quat.setFromRotationMatrix(basisMat);
      const capQuat = quat.clone();
      quat.multiply(lapQuat);

      const loc = p.clone().addScaledVector(normal, barrelN);
      dummy.position.copy(loc);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bMats.push(dummy.matrix.clone());
      const shade = 0.90 + rng() * 0.16;
      bCols.push(tilePattern === 'imperial_checker' && (ci + j) % 2 === 1 ? brocadeAccent.clone().multiplyScalar(shade) : white.clone().multiplyScalar(shade));

      if (!isStaggered && !isSangawara) {
        const uPan = (ci + 1.0) / nCols;
        if (uPan <= 0.995) {
          const pm = evalFn(uPan, v).addScaledVector(normal, 0.011);
          if (j === 0) pm.addScaledVector(tanY, 0.035);
          dummy.position.copy(pm);
          dummy.quaternion.copy(quat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          pMats.push(dummy.matrix.clone());
          pCols.push(tilePattern === 'imperial_checker' && (ci + j) % 2 === 0 ? brocadeAccent.clone().multiplyScalar(0.86 + rng() * 0.16) : white.clone().multiplyScalar(0.86 + rng() * 0.16));
        }
      }

      if (includeEndcaps && j === 0 && !isStaggered) {
        const capLoc = loc.clone().addScaledVector(tanY, -effRowSp * 0.50).addScaledVector(normal, isSangawara ? 0.05 : 0.008);
        if (isSangawara) capLoc.addScaledVector(orthoX, effColSp * 0.34);
        dummy.position.copy(capLoc);
        dummy.quaternion.copy(capQuat);
        dummy.scale.setScalar(isSangawara ? 0.85 : 1.0);
        dummy.updateMatrix();
        eMats.push(dummy.matrix.clone());
      }
    }
  }

  let bGeo;
  if (isSangawara) bGeo = buildSangawaraGeo(effColSp * 1.08, effRowSp * 1.18);
  else if (isFishScale) bGeo = buildFishScaleGeo(effColSp * 1.08, effRowSp * 1.48);
  else if (isDiamond) bGeo = buildDiamondTileGeo(effColSp * 1.08, effRowSp * 2.15);
  else if (tilePattern === 'bamboo') bGeo = buildBambooBarrelGeo(effColSp * 0.24, effRowSp * 1.18);
  else bGeo = buildBarrelArchGeo(effColSp * 0.245, effColSp * 0.215, effRowSp * 1.18);

  if (bMats.length > 0) {
    const bMesh = new THREE.InstancedMesh(bGeo, matTile, bMats.length);
    for (let i = 0; i < bMats.length; i++) {
      bMesh.setMatrixAt(i, bMats[i]);
      bMesh.setColorAt(i, bCols[i]);
    }
    bMesh.instanceMatrix.needsUpdate = true;
    if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
    group.add(enableShadow(bMesh));
  }
  if (pMats.length > 0) {
    const pMesh = new THREE.InstancedMesh(buildConcavePanGeo(effColSp * 0.88, effRowSp * 1.18), matTile, pMats.length);
    for (let i = 0; i < pMats.length; i++) {
      pMesh.setMatrixAt(i, pMats[i]);
      pMesh.setColorAt(i, pCols[i]);
    }
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    group.add(enableShadow(pMesh));
  }
  if (eMats.length > 0) {
    const eGeo = new THREE.CylinderGeometry(effColSp * 0.24, effColSp * 0.24, 0.044, 16);
    eGeo.rotateX(Math.PI * 0.5);
    const eMesh = new THREE.InstancedMesh(eGeo, matEndcap, eMats.length);
    eMats.forEach((m, i) => eMesh.setMatrixAt(i, m));
    eMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(eMesh));
  }
}

function addWindBell(group, bx, by, bz, matFinial) {
  const bellTop = by - 0.20;
  group.add(createLatheProfile([[0.011, bellTop + 0.01], [0.011, by + 0.06]], matFinial, 8, [bx, 0, bz]));
  const bellProf = [
    [0.082, bellTop - 0.20],
    [0.068, bellTop - 0.12],
    [0.052, bellTop - 0.05],
    [0.038, bellTop],
    [0.022, bellTop + 0.03],
  ];
  group.add(createLatheProfile(bellProf, matFinial, 16, [bx, 0, bz]));
  group.add(createLatheProfile([[0.008, bellTop - 0.42], [0.008, bellTop - 0.12]], matFinial, 8, [bx, 0, bz]));
  group.add(createBox(0.09, 0.13, 0.012, matFinial, [bx, bellTop - 0.44, bz], [0, 0.78, 0]));
}

/** Shared structural header (architrave + painted frieze + dougong brackets + keta purlin top at y = STORY_H). */
function addBayHeader(group, style, mats) {
  const matWood = mats[style.woodPrimary];
  const matDark = mats.wood_dark_timber;
  const matGold = style.name.startsWith('chinese') ? mats.metal_gold_leaf : mats.metal_bronze_patina;
  const matFrieze = style.name.startsWith('chinese') ? mats.wood_painted_teal : matDark;
  const z = HALF_U;

  // Architrave tie beam (2.56..2.84)
  group.add(createBox(GRID_U, 0.28, 0.26, matWood, [0, 2.70, z]));
  // Painted frieze band (2.84..3.16)
  group.add(createBox(GRID_U, 0.32, 0.22, matFrieze, [0, 3.00, z + 0.02]));
  group.add(createBox(GRID_U, 0.032, 0.25, matGold, [0, 2.86, z + 0.02]));
  group.add(createBox(GRID_U, 0.032, 0.25, matGold, [0, 3.14, z + 0.02]));
  addRectTrim(group, 0, 3.00, z + 0.14, GRID_U * 0.68, 0.18, 0.022, 0.018, matGold, 'Z');

  // 2 Dougong bracket clusters seated flush on top of frieze (3.16..3.66)
  for (const bx of [-GRID_U * 0.28, GRID_U * 0.28]) {
    const brk = createBracketCluster(0.72, 0.68, 0.50, style.bracketLayers, matWood);
    brk.position.set(bx, 3.16, z);
    group.add(brk);
  }

  // Continuous timber keta purlin beam resting flush on brackets (3.66..3.80 = exact STORY_H!)
  group.add(createBox(GRID_U + 0.04, 0.14, 0.26, matWood, [0, STORY_H - 0.07, z]));
}

// ---------------- Public Modular Block Builder ----------------

export function buildModularBlock(
  type,
  { style, mats, tilePattern = 'traditional', tileDensity = 0.85, pillarSegments = 32, seed = 42 }
) {
  const group = new THREE.Group();
  group.userData.blockType = type;

  const matWood = mats[style.woodPrimary];
  const matDark = mats.wood_dark_timber;
  const matWall = mats[style.wall];
  const matShoji = mats[style.window];
  const matStone = mats[style.foundation];
  const matTile = mats[style.tile];
  const matRidge = mats[style.ridge];
  const matFinial = mats[style.finial];
  const matGold = style.name.startsWith('chinese') ? mats.metal_gold_leaf : mats.metal_bronze_patina;

  switch (type) {
    // 1. Terrace foundation block (GRID_U × FOUND_H × GRID_U)
    case 'foundation_block': {
      group.add(createBox(GRID_U, 0.22, GRID_U, matStone, [0, 0.11, 0]));
      group.add(createBox(GRID_U - 0.08, FOUND_H - 0.44, GRID_U - 0.08, matStone, [0, 0.22 + (FOUND_H - 0.44) * 0.5, 0]));
      group.add(createBox(GRID_U + 0.04, 0.14, GRID_U + 0.04, matStone, [0, FOUND_H - 0.15, 0]));
      group.add(createBox(GRID_U, 0.08, GRID_U, matDark, [0, FOUND_H - 0.04, 0]));
      break;
    }

    // 2. Grand stone stairs + danbi ramp
    case 'foundation_stairs': {
      const steps = 6;
      const stepH = FOUND_H / steps;
      const stepD = GRID_U / steps;
      for (let i = 0; i < steps; i++) {
        const h = (i + 1) * stepH;
        const z = HALF_U - (i + 0.5) * stepD;
        group.add(createBox(GRID_U - 0.28, h, stepD + 0.02, matStone, [0, h * 0.5, z]));
      }
      // Side cheek walls
      for (const sx of [-1, 1]) {
        const shape = new THREE.Shape();
        shape.moveTo(-HALF_U, 0);
        shape.lineTo(HALF_U, 0);
        shape.lineTo(HALF_U, FOUND_H);
        shape.lineTo(-HALF_U, 0.22);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
        geo.rotateY(Math.PI * 0.5);
        const cheek = new THREE.Mesh(geo, matStone);
        cheek.position.set(sx * (HALF_U - 0.09) - 0.09, 0, 0);
        group.add(enableShadow(cheek));
      }
      // Center carved danbi ramp
      const slopeAng = Math.atan2(FOUND_H - 0.08, GRID_U);
      const len = Math.hypot(GRID_U, FOUND_H - 0.08);
      group.add(createBox(0.68, 0.14, len, matStone, [0, FOUND_H * 0.5 - 0.02, 0], [slopeAng, 0, 0]));
      break;
    }

    // 3. Stone balustrade along edge (+Z at y = FOUND_H)
    case 'foundation_balustrade': {
      const y0 = FOUND_H;
      const z = HALF_U - 0.10;
      group.add(createBox(GRID_U, 0.10, 0.14, matStone, [0, y0 + 0.05, z]));
      group.add(createBox(GRID_U, 0.08, 0.12, matStone, [0, y0 + 0.72, z]));
      group.add(createBox(GRID_U - 0.24, 0.48, 0.06, matStone, [0, y0 + 0.38, z]));
      for (const sx of [-1, 1]) {
        group.add(createBox(0.18, 0.88, 0.18, matStone, [sx * HALF_U, y0 + 0.44, z]));
        group.add(createLatheProfile([[0.065, 0], [0.082, 0.07], [0.04, 0.16], [0.006, 0.22]], matStone, 14, [sx * HALF_U, y0 + 0.88, z]));
      }
      break;
    }

    // 4. Structural Bay (interior floor + 4 corner entasis pillars + top tie beams + dark ceiling)
    case 'hall_core': {
      const colR = 0.20;
      const colH = 2.84;
      group.add(createBox(GRID_U, 0.08, GRID_U, matDark, [0, 0.04, 0]));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = sx * HALF_U;
          const pz = sz * HALF_U;
          group.add(createPlinth({ colRadius: colR, height: 0.24, material: matStone, segments: pillarSegments, styleType: style.foundationType, pos: [px, 0.12, pz] }));
          group.add(createEntasisPillar({ radiusBottom: colR, radiusTop: colR * style.columnTaper, height: colH, material: matWood, segments: pillarSegments, pos: [px, colH * 0.5, pz] }));
        }
      }
      // Subtle perimeter ceiling tie beams & recessed ceiling slab (strictly below STORY_H)
      for (const s of [-1, 1]) {
        group.add(createBox(GRID_U, 0.16, 0.18, matDark, [0, STORY_H - 0.24, s * HALF_U]));
        group.add(createBox(0.18, 0.16, GRID_U, matDark, [s * HALF_U, STORY_H - 0.24, 0]));
      }
      group.add(createBox(GRID_U - 0.06, 0.12, GRID_U - 0.06, matDark, [0, STORY_H - 0.16, 0]));
      break;
    }

    // 5. Solid Wall Bay (edge +Z)
    case 'wall_solid': {
      const z = HALF_U;
      const skH = 0.72;
      group.add(createBox(GRID_U, 2.56, 0.18, matWall, [0, 1.28, z]));
      group.add(createBox(GRID_U, skH, 0.24, matStone, [0, skH * 0.5, z + 0.02]));
      group.add(createBox(GRID_U, 0.08, 0.28, matStone, [0, skH + 0.02, z + 0.04]));
      addRectTrim(group, 0, 1.66, z + 0.095, GRID_U - 0.62, 1.48, 0.055, 0.04, matWood, 'Z');
      addBayHeader(group, style, mats);
      break;
    }

    // 6. Lattice Window Bay (edge +Z)
    case 'wall_window': {
      const z = HALF_U;
      const skH = 0.72;
      const winW = GRID_U * 0.62;
      const winH = 1.48;
      const winY = skH + 0.20 + winH * 0.5;
      group.add(createBox(GRID_U, 2.56, 0.16, matWall, [0, 1.28, z]));
      group.add(createBox(GRID_U, skH, 0.24, matStone, [0, skH * 0.5, z + 0.02]));
      group.add(createBox(GRID_U, 0.08, 0.28, matStone, [0, skH + 0.02, z + 0.04]));
      // Glowing window panel + lattice muntins
      group.add(createBox(winW, winH, 0.04, matShoji, [0, winY, z + 0.085]));
      addRectTrim(group, 0, winY, z + 0.11, winW, winH, 0.065, 0.065, matWood, 'Z');
      for (let mv = 1; mv < 4; mv++) {
        group.add(createBox(0.032, winH, 0.048, matWood, [-winW * 0.5 + winW * (mv / 4), winY, z + 0.11]));
      }
      for (let mh = 1; mh < 4; mh++) {
        group.add(createBox(winW, 0.032, 0.048, matWood, [0, winY - winH * 0.5 + winH * (mh / 4), z + 0.11]));
      }
      const dLen = Math.min(winW, winH) * 0.56;
      group.add(createBox(dLen, 0.030, 0.052, matWood, [0, winY, z + 0.115], [0, 0, Math.PI * 0.25]));
      group.add(createBox(dLen, 0.030, 0.052, matWood, [0, winY, z + 0.115], [0, 0, -Math.PI * 0.25]));
      addBayHeader(group, style, mats);
      break;
    }

    // 7. 4-Leaf Carved Palace Door Bay (edge +Z)
    case 'wall_door': {
      const z = HALF_U;
      const bayW = GRID_U - 0.36;
      // Side jamb posts connecting tightly into corner pillars
      for (const sx of [-1, 1]) {
        group.add(createBox(0.20, 2.56, 0.22, matWood, [sx * (HALF_U - 0.09), 1.28, z]));
      }
      group.add(createBox(bayW + 0.12, 0.12, 0.24, matDark, [0, 0.06, z]));
      const doorBot = 0.12;
      const doorH = 2.18;
      const qbH = doorH * 0.30;
      const wtH = doorH * 0.12;
      const sashH = doorH * 0.58;
      const leafW = bayW / 4;
      const sashY = doorBot + qbH + wtH + sashH * 0.5;
      group.add(createBox(bayW - 0.08, sashH - 0.04, 0.03, matShoji, [0, sashY, z - 0.015]));
      for (let li = 0; li < 4; li++) {
        const lx = -bayW * 0.5 + (li + 0.5) * leafW;
        const lw = leafW - 0.024;
        const qbY = doorBot + qbH * 0.5;
        group.add(createBox(lw, qbH, 0.09, matWood, [lx, qbY, z]));
        addRectTrim(group, lx, qbY, z + 0.052, lw * 0.68, qbH * 0.62, 0.02, 0.016, matGold, 'Z');
        const wtY = doorBot + qbH + wtH * 0.5;
        group.add(createBox(lw, wtH, 0.10, matWood, [lx, wtY, z + 0.008]));
        addRectTrim(group, lx, sashY, z + 0.03, lw - 0.02, sashH - 0.02, 0.038, 0.052, matWood, 'Z');
        const dLen = Math.min(lw * 0.72, sashH * 0.36);
        group.add(createBox(dLen, 0.020, 0.048, matWood, [lx, sashY, z + 0.036], [0, 0, Math.PI * 0.25]));
        group.add(createBox(dLen, 0.020, 0.048, matWood, [lx, sashY, z + 0.036], [0, 0, -Math.PI * 0.25]));
      }
      // Transom grille above doors
      group.add(createBox(bayW + 0.06, 0.28, 0.16, matWall, [0, 2.44, z - 0.02]));
      for (let ir = 0; ir < 7; ir++) {
        group.add(createBox(0.028, 0.24, 0.05, matWood, [-bayW * 0.42 + bayW * 0.84 * (ir / 6), 2.44, z + 0.035]));
      }
      addBayHeader(group, style, mats);
      break;
    }

    // 8. Open Colonnade Bay (edge +Z)
    case 'colonnade_open': {
      const z = HALF_U;
      for (const sx of [-1, 1]) {
        group.add(createBox(0.32, 0.18, 0.12, matWood, [sx * (HALF_U - 0.36), 2.46, z]));
        group.add(createBox(0.26, 0.035, 0.135, matGold, [sx * (HALF_U - 0.36), 2.49, z]));
      }
      addBayHeader(group, style, mats);
      break;
    }

    // 9. Wooden Balcony Railing (edge +Z at story floor y = 0)
    case 'balcony_rail': {
      const z = HALF_U + 0.32;
      group.add(createBox(GRID_U + 0.56, 0.10, 0.64, matDark, [0, 0.05, HALF_U + 0.16]));
      group.add(createBox(GRID_U + 0.48, 0.08, 0.09, matWood, [0, 0.72, z]));
      group.add(createBox(GRID_U + 0.48, 0.06, 0.07, matWood, [0, 0.38, z]));
      for (let pi = 0; pi <= 3; pi++) {
        const px = -HALF_U + GRID_U * (pi / 3);
        group.add(createBox(0.09, 0.72, 0.09, matWood, [px, 0.40, z]));
      }
      break;
    }

    // 10. Straight Roof Eave (cell, faces +Z, y = 0 at z = +HALF_U)
    case 'roof_eave_straight': {
      const evalFn = (u, v) => {
        const x = (u - 0.5) * GRID_U;
        const z = THREE.MathUtils.lerp(ROOF_Z_TIP, ROOF_Z_TOP, v);
        return new THREE.Vector3(x, evalEaveSlopeY(z), z);
      };
      buildRoofPatch(group, {
        evalFn,
        xSpan: GRID_U,
        slopeLen: Math.hypot(ROOF_Z_TIP - ROOF_Z_TOP, ROOF_TOP_RISE - ROOF_EAVE_DROP),
        style,
        mats,
        tilePattern,
        tileDensity,
        seed,
      });
      break;
    }

    // 11. 90° Outer Hip Corner Roof (cell, faces +Z & +X)
    case 'roof_hip_corner': {
      const evalZ = (u, v) => {
        const z = THREE.MathUtils.lerp(ROOF_Z_TIP, ROOF_Z_TOP, v);
        const x = THREE.MathUtils.lerp(-HALF_U, z, u);
        const corner = Math.pow(u, 2.6) * Math.pow(1 - v, 1.5);
        const y = evalEaveSlopeY(z) + style.cornerUpturn * 0.45 * corner;
        return new THREE.Vector3(x, y, z);
      };
      const evalX = (u, v) => {
        const x = THREE.MathUtils.lerp(ROOF_Z_TIP, ROOF_Z_TOP, v);
        const z = THREE.MathUtils.lerp(x, -HALF_U, u);
        const corner = Math.pow(1 - u, 2.6) * Math.pow(1 - v, 1.5);
        const y = evalEaveSlopeY(x) + style.cornerUpturn * 0.45 * corner;
        return new THREE.Vector3(x, y, z);
      };
      const slopeLen = Math.hypot(ROOF_Z_TIP - ROOF_Z_TOP, ROOF_TOP_RISE - ROOF_EAVE_DROP);
      buildRoofPatch(group, { evalFn: evalZ, xSpan: GRID_U + ROOF_OVERHANG * 0.5, slopeLen, style, mats, tilePattern, tileDensity, seed });
      buildRoofPatch(group, { evalFn: evalX, xSpan: GRID_U + ROOF_OVERHANG * 0.5, slopeLen, style, mats, tilePattern, tileDensity, seed: seed + 17 });

      // Swept corner hip ridge + bed flashing + upturned finial + hanging wind bell
      const pts = [];
      const bedPts = [];
      for (let k = 0; k <= 16; k++) {
        const v = k / 16;
        const c = THREE.MathUtils.lerp(ROOF_Z_TIP, ROOF_Z_TOP, v);
        const corner = Math.pow(1 - v, 1.5);
        const y = evalEaveSlopeY(c) + style.cornerUpturn * 0.45 * corner;
        pts.push(new THREE.Vector3(c, y + 0.14, c));
        bedPts.push(new THREE.Vector3(c, y + 0.04, c));
      }
      group.add(enableShadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bedPts), 16, 0.18, 8, false), matRidge)));
      group.add(enableShadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.13, 8, false), matRidge)));
      const tip = pts[0];
      group.add(createBox(0.22, 0.28, 0.30, matRidge, [tip.x, tip.y + 0.08, tip.z], [0.22, Math.PI * 0.25, 0]));
      addWindBell(group, tip.x, tip.y - 0.16, tip.z, matFinial);
      break;
    }

    // 12. Double-Sloped Ridge Span (cell, runs along X, z in [-HALF_U, +HALF_U])
    case 'roof_ridge_straight': {
      for (const sz of [-1, 1]) {
        const evalFn = (u, v) => {
          const x = sz > 0 ? (u - 0.5) * GRID_U : (0.5 - u) * GRID_U;
          const z = sz * THREE.MathUtils.lerp(HALF_U, 0, v);
          const y = THREE.MathUtils.lerp(ROOF_TOP_RISE, ROOF_PEAK_Y, Math.pow(v, 1.12));
          return new THREE.Vector3(x, y, z);
        };
        buildRoofPatch(group, {
          evalFn,
          xSpan: GRID_U,
          slopeLen: Math.hypot(HALF_U, ROOF_PEAK_Y - ROOF_TOP_RISE),
          style,
          mats,
          tilePattern,
          tileDensity,
          seed: seed + (sz > 0 ? 3 : 9),
          includeEndcaps: false,
          includeRafters: false,
        });
      }
      // Main ridge beam + crown cap
      group.add(createBox(GRID_U + 0.04, 0.32, 0.26, matRidge, [0, ROOF_PEAK_Y + 0.12, 0]));
      group.add(createBox(GRID_U + 0.06, 0.10, 0.32, matRidge, [0, ROOF_PEAK_Y + 0.30, 0]));
      break;
    }

    // 13. Ridge End Cap with Imperial Chiwen Finial (cell, terminates toward +X)
    case 'roof_ridge_end': {
      for (const sz of [-1, 1]) {
        const evalFn = (u, v) => {
          const z = sz * THREE.MathUtils.lerp(HALF_U, 0, v);
          const x = sz > 0 ? THREE.MathUtils.lerp(-HALF_U, HALF_U * (1 - v), u) : THREE.MathUtils.lerp(HALF_U * (1 - v), -HALF_U, u);
          const y = THREE.MathUtils.lerp(ROOF_TOP_RISE, ROOF_PEAK_Y, Math.pow(v, 1.12));
          return new THREE.Vector3(x, y, z);
        };
        buildRoofPatch(group, {
          evalFn,
          xSpan: GRID_U,
          slopeLen: Math.hypot(HALF_U, ROOF_PEAK_Y - ROOF_TOP_RISE),
          style,
          mats,
          tilePattern,
          tileDensity,
          seed: seed + (sz > 0 ? 5 : 13),
          includeEndcaps: false,
          includeRafters: false,
        });
      }
      // End hip slope facing +X
      const evalEnd = (u, v) => {
        const x = THREE.MathUtils.lerp(HALF_U, 0, v);
        const z = THREE.MathUtils.lerp(HALF_U * (1 - v), -HALF_U * (1 - v), u);
        const y = THREE.MathUtils.lerp(ROOF_TOP_RISE, ROOF_PEAK_Y, Math.pow(v, 1.12));
        return new THREE.Vector3(x, y, z);
      };
      buildRoofPatch(group, {
        evalFn: evalEnd,
        xSpan: GRID_U,
        slopeLen: Math.hypot(HALF_U, ROOF_PEAK_Y - ROOF_TOP_RISE),
        style,
        mats,
        tilePattern,
        tileDensity,
        seed: seed + 21,
        includeEndcaps: false,
        includeRafters: false,
      });
      // Half ridge beam + chiwen finial
      group.add(createBox(HALF_U + 0.04, 0.32, 0.26, matRidge, [-HALF_U * 0.5, ROOF_PEAK_Y + 0.12, 0]));
      group.add(createBox(HALF_U + 0.06, 0.10, 0.32, matRidge, [-HALF_U * 0.5, ROOF_PEAK_Y + 0.30, 0]));
      group.add(createBox(0.28, 0.52, 0.34, matFinial, [0.02, ROOF_PEAK_Y + 0.32, 0]));
      group.add(createLatheProfile([[0.12, 0], [0.08, 0.22], [0.03, 0.42]], matFinial, 14, [0.06, ROOF_PEAK_Y + 0.54, 0], [0, 0, -0.25]));
      break;
    }

    // 14. Sealed Curved Chidori-Hafu Dormer Gable (cell, faces +Z)
    case 'roof_dormer': {
      const dW = GRID_U * 0.96;
      const dHW = dW * 0.5;
      const dH = 1.25;
      const dDepth = 1.65;
      const zFront = HALF_U + 0.35;
      const yBaseD = evalEaveSlopeY(0.10);
      const yPeakD = yBaseD + dH;

      const dShape = new THREE.Shape();
      dShape.moveTo(-dHW, yBaseD - 0.32);
      for (let i = 6; i >= 0; i--) {
        const t = i / 6;
        dShape.lineTo(-dHW * t, yPeakD - dH * Math.pow(t, 1.16) - 0.02);
      }
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        dShape.lineTo(dHW * t, yPeakD - dH * Math.pow(t, 1.16) - 0.02);
      }
      dShape.lineTo(dHW, yBaseD - 0.32);
      dShape.closePath();
      const dMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(dShape, { depth: dDepth, bevelEnabled: false }), matWall);
      dMesh.position.set(0, 0, zFront - dDepth);
      group.add(enableShadow(dMesh));

      group.add(createBox(dW + 0.16, 0.16, 0.14, matWood, [0, yBaseD + 0.06, zFront + 0.07]));
      group.add(createBox(0.14, dH * 0.92, 0.12, matWood, [0, yBaseD + dH * 0.46, zFront + 0.05]));
      group.add(createBox(0.24, 0.30, 0.09, matFinial, [0, yPeakD - 0.18, zFront + 0.13]));
      group.add(createBox(0.32, 0.28, dDepth + 0.48, matRidge, [0, yPeakD + 0.12, zFront - dDepth * 0.44]));

      for (const sx of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const t0 = i / 6;
          const t1 = (i + 1) / 6;
          const x0 = sx * dHW * 1.12 * t0;
          const x1 = sx * dHW * 1.12 * t1;
          const yy0 = yPeakD - dH * Math.pow(t0, 1.16);
          const yy1 = yPeakD - dH * Math.pow(t1, 1.16);
          const len = Math.hypot(x1 - x0, yy1 - yy0) * 1.08;
          const rotZ = sx * Math.atan2(yy1 - yy0, Math.abs(x1 - x0));
          const cx = (x0 + x1) * 0.5;
          const cy = (yy0 + yy1) * 0.5;
          group.add(createBox(len, 0.18, 0.24, matWood, [cx, cy, zFront + 0.10], [0, 0, rotZ]));
          group.add(createBox(len, 0.14, dDepth + 0.46, matTile, [cx, cy + 0.13, zFront - dDepth * 0.44], [0, 0, rotZ]));
        }
      }
      break;
    }

    // 15. Complete 4-Sided Curved Pyramid Roof + Bronze/Gold Sorin Spire (cell)
    case 'roof_pyramid_cap': {
      const span = HALF_U + ROOF_OVERHANG;
      const peakY = ROOF_PEAK_Y + 0.15;
      const evalFace = (fidx) => (u, v) => {
        const d = THREE.MathUtils.lerp(span, 0.02, v);
        const s = THREE.MathUtils.lerp(-d, d, u);
        const corner = Math.pow(Math.abs(u * 2 - 1), 2.5) * Math.pow(1 - v, 1.5);
        const y = THREE.MathUtils.lerp(ROOF_EAVE_DROP, peakY, Math.pow(v, 1.42)) + style.cornerUpturn * 0.45 * corner;
        if (fidx === 0) return new THREE.Vector3(s, y, d);
        if (fidx === 1) return new THREE.Vector3(d, y, -s);
        if (fidx === 2) return new THREE.Vector3(-s, y, -d);
        return new THREE.Vector3(-d, y, s);
      };
      for (let f = 0; f < 4; f++) {
        buildRoofPatch(group, {
          evalFn: evalFace(f),
          xSpan: span * 2,
          slopeLen: Math.hypot(span, peakY - ROOF_EAVE_DROP),
          style,
          mats,
          tilePattern,
          tileDensity: tileDensity * 0.85,
          seed: seed + f * 19,
        });
        const pts = [];
        for (let k = 0; k <= 12; k++) {
          const v = k / 12;
          const p = evalFace(f)(1, v);
          pts.push(p.clone().add(new THREE.Vector3(0, 0.10, 0)));
        }
        group.add(enableShadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.11, 8, false), matRidge)));
        addWindBell(group, pts[0].x, pts[0].y - 0.18, pts[0].z, matFinial);
      }
      // Bronze/gold sorin finial spire
      const spireProf = [[0.34, 0], [0.28, 0.18], [0.18, 0.36], [0.12, 0.56], [0.06, 1.55], [0.015, 2.05]];
      group.add(createLatheProfile(spireProf, matFinial, 22, [0, peakY - 0.04, 0]));
      for (let i = 0; i < 5; i++) {
        const rr = 0.22 - i * 0.018;
        group.add(createLatheProfile([[rr * 0.5, -0.02], [rr, 0], [rr * 0.5, 0.02]], matFinial, 18, [0, peakY + 0.62 + i * 0.16, 0]));
      }
      break;
    }

    // 16. Tiled Courtyard Wall Segment (edge +Z, y = 0)
    case 'courtyard_wall': {
      const z = HALF_U;
      const wallH = 2.05;
      group.add(createBox(GRID_U, 0.34, 0.44, matStone, [0, 0.17, z]));
      group.add(createBox(GRID_U, wallH - 0.34, 0.32, matWall, [0, 0.34 + (wallH - 0.34) * 0.5, z]));
      group.add(createBox(GRID_U, 0.10, 0.50, matDark, [0, wallH + 0.05, z]));
      for (const sz of [-1, 1]) {
        group.add(createBox(GRID_U + 0.06, 0.08, 0.42, matTile, [0, wallH + 0.19, z + sz * 0.18], [sz * 0.36, 0, 0]));
      }
      group.add(createBox(GRID_U + 0.06, 0.14, 0.16, matRidge, [0, wallH + 0.30, z]));
      break;
    }

    // 17. High-detail Torii Gate (cell)
    case 'torii_gate': {
      const built = generateGate({
        styleName: style.name.startsWith('chinese') ? 'japanese_shrine' : style.name,
        width: GRID_U * 1.45,
        height: 4.8,
        tileDensity,
        tilePattern,
        pillarSegments,
        seed,
        shrineApproach: false,
        mats,
      });
      group.add(built.group);
      break;
    }

    // 18. Glowing Stone Lantern (cell)
    case 'stone_lantern': {
      group.add(buildStoneLantern({ position: [0, 0, 0], mats, scale: 0.95, glow: true, addLight: false }));
      break;
    }

    // 19. Weathered Granite Flagstone Courtyard Tile (cell)
    case 'flagstone_tile': {
      group.add(createBox(GRID_U - 0.04, 0.05, GRID_U - 0.04, matStone, [0, 0.025, 0]));
      break;
    }

    default:
      group.add(createBox(GRID_U * 0.5, 0.5, GRID_U * 0.5, matWood, [0, 0.25, 0]));
  }

  return group;
}
