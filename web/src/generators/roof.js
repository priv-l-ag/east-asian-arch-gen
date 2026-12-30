import * as THREE from 'three';
import { createBox, createLatheProfile, enableShadow, makeRng } from './utils.js';

/**
 * Evaluate a point on a curved East Asian hip roof in Three.js Y-up coords.
 * faceIndex: 0 = front (+Z), 1 = right (+X), 2 = back (-Z), 3 = left (-X)
 */
export function roofSurfacePoint(u, v, halfX, halfZ, ridgeHalfX, roofHeight, curvature, upturn, faceIndex) {
  const exp = 1.0 + curvature * 1.45;
  const ySlope = roofHeight * Math.pow(Math.max(0, v), exp);
  const cornerFactor = Math.pow(Math.abs(u), 2.8) * Math.pow(1.0 - v, 1.5);
  const yUpturn = upturn * cornerFactor;
  const flare = 1.0 + cornerFactor * 0.085;

  let x = 0;
  let z = 0;
  if (faceIndex === 0) {
    // Front (+Z)
    x = u * ((1.0 - v) * halfX + v * ridgeHalfX) * flare;
    z = (1.0 - v) * halfZ * flare;
  } else if (faceIndex === 2) {
    // Back (-Z)
    x = -u * ((1.0 - v) * halfX + v * ridgeHalfX) * flare;
    z = -(1.0 - v) * halfZ * flare;
  } else if (faceIndex === 1) {
    // Right (+X)
    z = -u * ((1.0 - v) * halfZ) * flare;
    x = ((1.0 - v) * halfX + v * ridgeHalfX) * flare;
  } else {
    // Left (-X)
    z = u * ((1.0 - v) * halfZ) * flare;
    x = -((1.0 - v) * halfX + v * ridgeHalfX) * flare;
  }

  return new THREE.Vector3(x, ySlope + yUpturn, z);
}

export function buildCurvedRoof({
  halfX,
  halfZ,
  ridgeHalfX,
  roofHeight,
  yEave,
  style,
  mats,
  seed = 100,
  tileDensity = 0.85,
  tilePattern = 'traditional',
  gableStyle = false,
  hangingBells = false,
  innerCutout = null,
}) {
  const group = new THREE.Group();
  const rng = makeRng(seed);
  const matTile = mats[style.tile];
  const matRidge =
    style.tile === 'tile_glazed_gold'
      ? mats.tile_ridge_gold || mats[style.ridge]
      : style.tile === 'tile_glazed_jade'
        ? mats.tile_ridge_jade || mats[style.ridge]
        : mats.tile_ridge_ibushi || mats[style.ridge];
  const matRafter = mats[style.woodRafter];
  const matWood = mats[style.woodPrimary];
  const matFinial = mats[style.finial];
  const matEndcap =
    style.tile === 'tile_glazed_gold'
      ? mats.tile_endcap_gold || matRidge
      : style.tile === 'tile_glazed_jade'
        ? mats.tile_endcap_jade || matRidge
        : mats.tile_endcap_ibushi || matRidge;

  const curv = style.roofCurvature;
  const upturn = style.cornerUpturn * Math.max(0.7, Math.min(1.5, Math.min(halfX, halfZ) / 3.5));
  const deckThick = 0.14;

  const evalPt = (u, v, fidx) => {
    const p = roofSurfacePoint(u, v, halfX, halfZ, ridgeHalfX, roofHeight, curv, upturn, fidx);
    p.y += yEave;
    return p;
  };

  // 1. Curved roof deck + fascia (two-material: top = matTile underlayment, underside/fascia = matRafter)
  const nu = 28;
  const nv = 14;
  const deckPositions = [];
  const deckUvs = [];
  const topIndices = [];
  const underIndices = [];
  let vOffset = 0;

  for (let fidx = 0; fidx < 4; fidx++) {
    const topIdx = [];
    const botIdx = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const rT = [];
      const rB = [];
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1;
        const p = evalPt(u, v, fidx);
        deckPositions.push(p.x, p.y, p.z);
        deckUvs.push(i / nu, v);
        rT.push(vOffset++);
        deckPositions.push(p.x, p.y - deckThick, p.z);
        deckUvs.push(i / nu, v);
        rB.push(vOffset++);
      }
      topIdx.push(rT);
      botIdx.push(rB);
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        // Top face (group 0 -> matTile)
        topIndices.push(topIdx[j][i], topIdx[j][i + 1], topIdx[j + 1][i + 1]);
        topIndices.push(topIdx[j][i], topIdx[j + 1][i + 1], topIdx[j + 1][i]);
        // Bottom face (group 1 -> matRafter)
        underIndices.push(botIdx[j + 1][i], botIdx[j + 1][i + 1], botIdx[j][i + 1]);
        underIndices.push(botIdx[j + 1][i], botIdx[j][i + 1], botIdx[j][i]);
      }
    }
    // Eave edge fascia (group 1 -> matRafter)
    for (let i = 0; i < nu; i++) {
      underIndices.push(topIdx[0][i], botIdx[0][i], botIdx[0][i + 1]);
      underIndices.push(topIdx[0][i], botIdx[0][i + 1], topIdx[0][i + 1]);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUvs, 2));
  deckGeo.setIndex([...topIndices, ...underIndices]);
  deckGeo.addGroup(0, topIndices.length, 0);
  deckGeo.addGroup(topIndices.length, underIndices.length, 1);
  deckGeo.computeVertexNormals();
  group.add(enableShadow(new THREE.Mesh(deckGeo, [matTile, matRafter])));

  // 2. Instanced rafters + metallic end-caps along all 4 eaves (tucked cleanly into roof deck)
  const rafterTransforms = [];
  const capTransforms = [];
  const dummy = new THREE.Object3D();

  for (let fidx = 0; fidx < 4; fidx++) {
    const eaveLen = evalPt(1, 0, fidx).distanceTo(evalPt(-1, 0, fidx));
    const nRaf = Math.max(8, Math.round(eaveLen / 0.36));
    for (let k = 1; k < nRaf; k++) {
      const u = (k / nRaf) * 2 - 1;
      const p0 = evalPt(u, 0.0, fidx).add(new THREE.Vector3(0, -deckThick - 0.04, 0));
      const p1 = evalPt(u, 0.40, fidx).add(new THREE.Vector3(0, -deckThick - 0.04, 0));
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const len = dir.length();
      if (len < 0.05) continue;
      dummy.position.copy(p0).add(p1).multiplyScalar(0.5);
      dummy.lookAt(p1);
      dummy.scale.set(1, 1, len);
      dummy.updateMatrix();
      rafterTransforms.push(dummy.matrix.clone());

      dummy.position.copy(p0);
      dummy.lookAt(p1);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capTransforms.push(dummy.matrix.clone());
    }
  }
  if (rafterTransforms.length > 0) {
    const rGeo = new THREE.BoxGeometry(0.072, 0.088, 1.0);
    const rMesh = new THREE.InstancedMesh(rGeo, matRafter, rafterTransforms.length);
    rafterTransforms.forEach((m, i) => rMesh.setMatrixAt(i, m));
    rMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(rMesh));

    const cGeo = new THREE.BoxGeometry(0.078, 0.094, 0.032);
    const cMesh = new THREE.InstancedMesh(cGeo, matFinial, capTransforms.length);
    capTransforms.forEach((m, i) => cMesh.setMatrixAt(i, m));
    cMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(cMesh));
  }

  // Helper: true concave U-shaped curved pan trough (recessed water channel between barrel ribs)
  const buildConcavePanGeo = (w, len) => {
    const segs = 6;
    const thick = 0.020;
    const depth = 0.042;
    const pos = [];
    const uvs = [];
    const idx = [];
    const profile = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = (t - 0.5) * w;
      const y = depth * Math.pow((t - 0.5) * 2, 2);
      profile.push([x, y]);
    }
    const n = profile.length;
    const pushVert = (x, y, z, u, v) => {
      pos.push(x, y, z);
      uvs.push(u, v);
    };
    const hz = len * 0.5;
    // Top surface (0..2n-1)
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] + thick * 0.5, -hz, i / (n - 1), 0);
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] + thick * 0.5, hz, i / (n - 1), 1);
    // Bottom surface (2n..4n-1)
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] - thick * 0.5, -hz, i / (n - 1), 0);
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] - thick * 0.5, hz, i / (n - 1), 1);
    for (let i = 0; i < n - 1; i++) {
      // Top (+Y normal)
      idx.push(i, n + i, n + i + 1);
      idx.push(i, n + i + 1, i + 1);
      // Bottom (-Y normal)
      idx.push(2 * n + i, 2 * n + i + 1, 3 * n + i + 1);
      idx.push(2 * n + i, 3 * n + i + 1, 3 * n + i);
      // Front edge (+Z)
      idx.push(n + i, 3 * n + i, 3 * n + i + 1);
      idx.push(n + i, 3 * n + i + 1, n + i + 1);
      // Back edge (-Z)
      idx.push(i, i + 1, 2 * n + i + 1);
      idx.push(i, 2 * n + i + 1, 2 * n + i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Helper: thin-walled tapered semicircular barrel arch shell (zero flat disc end-caps!)
  const buildBarrelArchGeo = (rTop, rBot, len, thick = 0.022, segs = 10) => {
    const pos = [];
    const uvs = [];
    const idx = [];
    const hz = len * 0.5;
    const n = segs + 1;
    const pushV = (x, y, z, u, v) => {
      pos.push(x, y, z);
      uvs.push(u, v);
    };
    const rTopIn = Math.max(0.005, rTop - thick);
    const rBotIn = Math.max(0.005, rBot - thick);
    // 0..n-1 outer lower (-hz), n..2n-1 outer upper (+hz)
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
    // 2n..3n-1 inner lower (-hz), 3n..4n-1 inner upper (+hz)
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
      // Outer arc (+Y outward)
      idx.push(oL0, oL1, oU1, oL0, oU1, oU0);
      // Inner arc (inward)
      idx.push(iL0, iU1, iL1, iL0, iU0, iU1);
      // Lower crescent lip (-Z outward)
      idx.push(oL0, iL0, iL1, oL0, iL1, oL1);
      // Upper crescent lip (+Z outward)
      idx.push(oU0, iU1, iU0, oU0, oU1, iU1);
    }
    // Bottom side edges (-Y outward)
    idx.push(n, 2 * n, 0, n, 3 * n, 2 * n);
    idx.push(n + segs, segs, 2 * n + segs, n + segs, 2 * n + segs, 3 * n + segs);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Helper: thin-walled bamboo barrel arch with 2 subtle raised node rings (zero flat disc caps!)
  const buildBambooBarrelGeo = (rMain, len, thick = 0.022, segs = 10) => {
    const pos = [];
    const uvs = [];
    const idx = [];
    const n = segs + 1;
    const zStops = [
      [-len * 0.5, 0.96],
      [-len * 0.24, 0.98],
      [-len * 0.18, 1.12],
      [-len * 0.12, 0.98],
      [len * 0.12, 0.98],
      [len * 0.18, 1.12],
      [len * 0.24, 0.98],
      [len * 0.5, 0.96],
    ];
    const m = zStops.length;
    const pushV = (x, y, z, u, v) => {
      pos.push(x, y, z);
      uvs.push(u, v);
    };
    // Outer rings: 0 .. m*n-1
    for (let r = 0; r < m; r++) {
      const [z, mult] = zStops[r];
      const rad = rMain * mult;
      const vCoord = r / (m - 1);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const th = t * Math.PI;
        pushV(Math.cos(th) * rad, Math.sin(th) * rad, z, t, vCoord);
      }
    }
    const inOff = m * n;
    // Inner rings: inOff .. 2*m*n-1
    for (let r = 0; r < m; r++) {
      const [z, mult] = zStops[r];
      const rad = Math.max(0.005, rMain * mult - thick);
      const vCoord = r / (m - 1);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const th = t * Math.PI;
        pushV(Math.cos(th) * rad, Math.sin(th) * rad, z, t, vCoord);
      }
    }
    for (let r = 0; r < m - 1; r++) {
      for (let i = 0; i < segs; i++) {
        const oL0 = r * n + i;
        const oL1 = oL0 + 1;
        const oU0 = (r + 1) * n + i;
        const oU1 = oU0 + 1;
        idx.push(oL0, oL1, oU1, oL0, oU1, oU0);

        const iL0 = inOff + oL0;
        const iL1 = inOff + oL1;
        const iU0 = inOff + oU0;
        const iU1 = inOff + oU1;
        idx.push(iL0, iU1, iL1, iL0, iU0, iU1);
      }
      // Bottom side edges (-Y outward)
      const oL0 = r * n;
      const oU0 = (r + 1) * n;
      idx.push(oU0, inOff + oL0, oL0, oU0, inOff + oU0, inOff + oL0);
      const oL1 = r * n + segs;
      const oU1 = (r + 1) * n + segs;
      idx.push(oU1, oL1, inOff + oL1, oU1, inOff + oL1, inOff + oU1);
    }
    // Lower (-Z) and upper (+Z) crescent lips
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
  };

  // Helper: fish-scale (uroko) overlapping shingle plate with rounded lower tip (-Z)
  const buildFishScaleGeo = (w, len, thick = 0.024) => {
    const hw = w * 0.5;
    const hl = len * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hl);
    shape.lineTo(hw, -hl);
    shape.lineTo(hw, hl - hw);
    shape.absarc(0, hl - hw, hw, 0, Math.PI, false);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI * 0.5);
    geo.translate(0, -thick * 0.5, 0);
    geo.computeVertexNormals();
    return geo;
  };

  // Helper: diamond lattice (lingxing) rhombic shingle plate
  const buildDiamondTileGeo = (w, len, thick = 0.024) => {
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
  };

  // Helper: authentic Japanese Sangawara S-wave interlocking tile
  const buildSangawaraGeo = (w, len) => {
    const segs = 10;
    const thick = 0.026;
    const pos = [];
    const uvs = [];
    const idx = [];
    const profile = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = (t - 0.5) * w;
      // Broad concave trough on left (0..0.68), smooth rounded crest on right (0.68..1.0)
      let y;
      if (t < 0.68) {
        const s = t / 0.68;
        y = 0.048 * Math.pow((s - 0.5) * 2, 2);
      } else {
        const s = (t - 0.68) / 0.32;
        y = 0.048 + 0.068 * Math.sin(s * Math.PI);
      }
      profile.push([x, y]);
    }
    const n = profile.length;
    const hz = len * 0.5;
    const pushVert = (x, y, z, u, v) => {
      pos.push(x, y, z);
      uvs.push(u, v);
    };
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] + thick * 0.5, -hz, i / (n - 1), 0);
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] + thick * 0.5, hz, i / (n - 1), 1);
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] - thick * 0.5, -hz, i / (n - 1), 0);
    for (let i = 0; i < n; i++) pushVert(profile[i][0], profile[i][1] - thick * 0.5, hz, i / (n - 1), 1);
    for (let i = 0; i < n - 1; i++) {
      idx.push(i, n + i, n + i + 1);
      idx.push(i, n + i + 1, i + 1);
      idx.push(2 * n + i, 2 * n + i + 1, 3 * n + i + 1);
      idx.push(2 * n + i, 3 * n + i + 1, 3 * n + i);
      idx.push(n + i, 3 * n + i, 3 * n + i + 1);
      idx.push(n + i, 3 * n + i + 1, n + i + 1);
      idx.push(i, i + 1, 2 * n + i + 1);
      idx.push(i, 2 * n + i + 1, 2 * n + i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Precompute front dormer footprint so main-roof tiles never poke through it
  const hasDormer = gableStyle && ridgeHalfX > 0.8;
  const dormerExp = 1.0 + curv * 1.45;
  const dormerW = Math.min(3.4, halfZ * 0.56);
  const dormerHW = dormerW * 0.5;
  const dormerH = Math.min(1.55, roofHeight * 0.42);
  const dormerVPos = 0.40;
  const dormerZFront = (1.0 - dormerVPos) * halfZ + 0.35;
  const dormerDepth = Math.min(Math.max(1.95, halfZ * 0.65), Math.max(1.2, dormerZFront - 0.08));
  const dormerYBase = yEave + roofHeight * Math.pow(dormerVPos, dormerExp) + 0.08;
  const dormerYPeak = dormerYBase + dormerH;

  const evalHalfSpan = (vVal, fidx) => evalPt(1.0, vVal, fidx).distanceTo(evalPt(-1.0, vVal, fidx)) * 0.5;

  // 3. Instanced 3D Ceramic Roof Tiles — constant-xOff columns & tangents for razor-straight alignment
  const densityScale = 1.0 / Math.max(0.45, Math.min(1.6, tileDensity));
  const colSp = style.tileColSpacing * densityScale;
  const rowSp = style.tileRowSpacing * densityScale;
  const jitterRad = 0.004;
  const jPos = 0.002;

  const barrelMatrices = [];
  const panMatrices = [];
  const endcapMatrices = [];
  const barrelColors = [];
  const panColors = [];

  const basisMat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const lapQuat = new THREE.Quaternion();
  const jitEuler = new THREE.Euler();
  const jitQuat = new THREE.Quaternion();
  const baseTileColor = new THREE.Color(0xffffff);
  const brocadeAccent =
    style.tile === 'tile_glazed_gold'
      ? new THREE.Color('#2a8c68')
      : style.tile === 'tile_glazed_jade'
        ? new THREE.Color('#e8b238')
        : new THREE.Color('#707985');

  const isStaggered = tilePattern === 'fish_scale' || tilePattern === 'diamond';
  const isSangawara = tilePattern === 'sangawara';
  const isFishScale = tilePattern === 'fish_scale';
  const isDiamond = tilePattern === 'diamond';
  const overlapPitch = isSangawara
    ? 0.040
    : isFishScale
      ? 0.045
      : isDiamond
        ? 0.035
        : 0.035;
  lapQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), overlapPitch);

  const dvTan = 0.02;
  const barrelNormalOff = isSangawara ? 0.014 : isStaggered ? 0.016 : 0.032;

  for (let fidx = 0; fidx < 4; fidx++) {
    const baseSpan = evalPt(1, 0, fidx).distanceTo(evalPt(-1, 0, fidx));
    const maxCols = Math.ceil((baseSpan * 0.5) / colSp) + 1;
    const slopeLen = evalPt(0, 1, fidx).distanceTo(evalPt(0, 0, fidx));
    const nRows = Math.max(4, Math.round(slopeLen / rowSp));

    for (let j = 0; j < nRows; j++) {
      const v = (j + 0.35) / nRows;
      if (v > 0.97) continue;
      const halfSpan = evalHalfSpan(v, fidx);
      if (halfSpan < 0.125) continue;
      const colShift = isStaggered && j % 2 === 1 ? 0.5 : 0.0;

      for (let ci = -maxCols; ci <= maxCols; ci++) {
        const xOff = (ci + colShift) * colSp;
        if (Math.abs(xOff) > halfSpan - colSp * 0.08) continue;
        const u = THREE.MathUtils.clamp(xOff / Math.max(0.01, halfSpan), -0.995, 0.995);

        const p = evalPt(u, v, fidx);

        // Skip tiles inside upper story footprint on multi-story skirt roofs
        if (
          innerCutout &&
          Math.abs(p.x) < innerCutout.halfX &&
          Math.abs(p.z) < innerCutout.halfZ
        ) {
          continue;
        }

        // Skip main-roof tiles inside the front chidori-hafu dormer footprint
        if (
          fidx === 0 &&
          hasDormer &&
          Math.abs(p.x) < dormerHW * 1.12 &&
          p.z < dormerZFront - 0.06 &&
          p.z > dormerZFront - dormerDepth - 0.25
        ) {
          const dt = Math.min(1.0, Math.abs(p.x) / (dormerHW * 1.18));
          const yDormerRoof = dormerYPeak - dormerH * Math.pow(dt, 1.16) + 0.10;
          if (p.y < yDormerRoof) {
            continue;
          }
        }

        // Compute tanY at CONSTANT xOff (fixes diagonal hip-roof tile twist!)
        let pA;
        let pB;
        if (v > dvTan) {
          const hsA = evalHalfSpan(v - dvTan, fidx);
          const uA = THREE.MathUtils.clamp(xOff / Math.max(0.01, hsA), -1, 1);
          pA = evalPt(uA, v - dvTan, fidx);
          pB = p;
        } else {
          const hsB = evalHalfSpan(v + dvTan, fidx);
          const uB = THREE.MathUtils.clamp(xOff / Math.max(0.01, hsB), -1, 1);
          pA = p;
          pB = evalPt(uB, v + dvTan, fidx);
        }
        const tanY = new THREE.Vector3().subVectors(pB, pA).normalize();

        // Compute tanX symmetrically along the eave row
        const uLt = THREE.MathUtils.clamp((xOff - 0.08) / Math.max(0.01, halfSpan), -1, 1);
        const uRt = THREE.MathUtils.clamp((xOff + 0.08) / Math.max(0.01, halfSpan), -1, 1);
        const tanX = new THREE.Vector3().subVectors(evalPt(uRt, v, fidx), evalPt(uLt, v, fidx)).normalize();

        const normal = new THREE.Vector3().crossVectors(tanY, tanX).normalize();
        if (normal.y < 0) normal.negate();
        const orthoX = new THREE.Vector3().crossVectors(normal, tanY).normalize();

        basisMat.makeBasis(orthoX, normal, tanY);
        quat.setFromRotationMatrix(basisMat);
        const capQuat = quat.clone();
        jitEuler.set(
          (rng() * 2 - 1) * jitterRad,
          (rng() * 2 - 1) * jitterRad * 0.5,
          (rng() * 2 - 1) * jitterRad
        );
        jitQuat.setFromEuler(jitEuler);
        quat.multiply(lapQuat).multiply(jitQuat);

        const loc = p.clone().addScaledVector(normal, barrelNormalOff + (rng() * 2 - 1) * jPos);
        dummy.position.copy(loc);
        dummy.quaternion.copy(quat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barrelMatrices.push(dummy.matrix.clone());

        const shade = 0.90 + rng() * 0.18;
        if (tilePattern === 'imperial_checker' && Math.abs(ci + j) % 2 === 1) {
          barrelColors.push(brocadeAccent.clone().multiplyScalar(shade));
        } else {
          barrelColors.push(baseTileColor.clone().multiplyScalar(shade));
        }

        // True concave pan troughs placed strictly ABOVE the roof deck between barrel columns
        if (!isStaggered && !isSangawara) {
          const xPan = xOff + colSp * 0.5;
          if (Math.abs(xPan) <= halfSpan - colSp * 0.06) {
            const uPan = THREE.MathUtils.clamp(xPan / Math.max(0.01, halfSpan), -0.995, 0.995);
            const pm = evalPt(uPan, v, fidx).addScaledVector(normal, 0.012);
            if (j === 0) pm.addScaledVector(tanY, 0.04);
            dummy.position.copy(pm);
            dummy.quaternion.copy(quat);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            panMatrices.push(dummy.matrix.clone());
            if (tilePattern === 'imperial_checker' && Math.abs(ci + j) % 2 === 0) {
              panColors.push(brocadeAccent.clone().multiplyScalar(0.86 + rng() * 0.18));
            } else {
              panColors.push(baseTileColor.clone().multiplyScalar(0.86 + rng() * 0.16));
            }
          }
        }

        // Unobstructed mitsudomoe/lotus medallion eave end-cap flush at barrel mouth or Sangawara crest
        if (j === 0 && !isStaggered) {
          if (isSangawara) {
            const capLoc = loc
              .clone()
              .addScaledVector(orthoX, colSp * 0.34)
              .addScaledVector(tanY, -rowSp * 0.56)
              .addScaledVector(normal, 0.055);
            dummy.position.copy(capLoc);
            dummy.quaternion.copy(capQuat);
            dummy.scale.setScalar(0.85);
            dummy.updateMatrix();
            endcapMatrices.push(dummy.matrix.clone());
          } else {
            const capLoc = loc
              .clone()
              .addScaledVector(tanY, -rowSp * 0.56)
              .addScaledVector(normal, 0.010);
            dummy.position.copy(capLoc);
            dummy.quaternion.copy(capQuat);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            endcapMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }
  }

  // Select 3D tile geometry matching tilePattern
  let bGeo;
  if (isSangawara) {
    bGeo = buildSangawaraGeo(colSp * 1.08, rowSp * 1.18);
  } else if (isFishScale) {
    bGeo = buildFishScaleGeo(colSp * 1.06, rowSp * 1.48);
  } else if (isDiamond) {
    bGeo = buildDiamondTileGeo(colSp * 1.06, rowSp * 2.15);
  } else if (tilePattern === 'bamboo') {
    bGeo = buildBambooBarrelGeo(colSp * 0.24, rowSp * 1.18);
  } else {
    // Authentic Hon-gawara thin-walled tapered barrel arch shell (wider at upper lap, narrower at lower mouth)
    bGeo = buildBarrelArchGeo(colSp * 0.245, colSp * 0.215, rowSp * 1.18);
  }

  if (barrelMatrices.length > 0) {
    const bMesh = new THREE.InstancedMesh(bGeo, matTile, barrelMatrices.length);
    for (let i = 0; i < barrelMatrices.length; i++) {
      bMesh.setMatrixAt(i, barrelMatrices[i]);
      bMesh.setColorAt(i, barrelColors[i]);
    }
    bMesh.instanceMatrix.needsUpdate = true;
    if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
    group.add(enableShadow(bMesh));
  }

  // Concave U-shaped pan trough geometry
  if (panMatrices.length > 0) {
    const pGeo = buildConcavePanGeo(colSp * 0.88, rowSp * 1.18);
    const pMesh = new THREE.InstancedMesh(pGeo, matTile, panMatrices.length);
    for (let i = 0; i < panMatrices.length; i++) {
      pMesh.setMatrixAt(i, panMatrices[i]);
      pMesh.setColorAt(i, panColors[i]);
    }
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    group.add(enableShadow(pMesh));
  }

  // Embossed mitsudomoe / lotus medallion eave end-caps
  const eGeo = new THREE.CylinderGeometry(colSp * 0.245, colSp * 0.245, 0.048, 18);
  eGeo.rotateX(Math.PI * 0.5);
  if (endcapMatrices.length > 0) {
    const eMesh = new THREE.InstancedMesh(eGeo, matEndcap, endcapMatrices.length);
    for (let i = 0; i < endcapMatrices.length; i++) {
      eMesh.setMatrixAt(i, endcapMatrices[i]);
    }
    eMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(eMesh));
  }

  // UV scaling helpers so ridge ceramic tile textures repeat crisply instead of stretching
  const scaleTubeUVs = (geo, repeatU, repeatV) => {
    const uv = geo.attributes.uv;
    if (!uv) return;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
    }
    uv.needsUpdate = true;
  };
  const scaleBoxUVs = (geo, w, h, d, tileSize = 0.42) => {
    const uv = geo.attributes.uv;
    if (!uv) return;
    // BoxGeometry face order: +X,-X (d×h), +Y,-Y (w×d), +Z,-Z (w×h) — 4 verts per face
    const faceScales = [
      [d / tileSize, h / tileSize],
      [d / tileSize, h / tileSize],
      [w / tileSize, d / tileSize],
      [w / tileSize, d / tileSize],
      [w / tileSize, h / tileSize],
      [w / tileSize, h / tileSize],
    ];
    for (let f = 0; f < 6; f++) {
      const [su, sv] = faceScales[f];
      for (let k = 0; k < 4; k++) {
        const idx = f * 4 + k;
        if (idx < uv.count) uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
      }
    }
    uv.needsUpdate = true;
  };

  // 4. Swept Corner Hip Ridges + 3D Saddle Cap Tiles + Unified Seated Zoushou + Connected Wind Bells
  const ridgeW = Math.max(0.16, colSp * 0.72);
  const ridgeH = Math.max(0.18, colSp * 0.85);
  const hipCapGeo = buildBarrelArchGeo(ridgeW * 0.60, ridgeW * 0.58, 0.24, 0.028, 10);
  const hipCapMatrices = [];
  const capDummy = new THREE.Object3D();

  for (let fidx = 0; fidx < 4; fidx++) {
    const pts = [];
    const bedPts = [];
    for (let k = 0; k <= 24; k++) {
      const basePt = evalPt(1.0, k / 24, fidx);
      if (
        innerCutout &&
        Math.abs(basePt.x) < innerCutout.halfX &&
        Math.abs(basePt.z) < innerCutout.halfZ
      ) {
        if (pts.length >= 2) break;
      }
      pts.push(basePt.clone().add(new THREE.Vector3(0, ridgeH * 0.28, 0)));
      bedPts.push(basePt.clone().add(new THREE.Vector3(0, ridgeH * 0.10, 0)));
    }
    if (bedPts.length >= 2) {
      const bedCurve = new THREE.CatmullRomCurve3(bedPts);
      const bedLen = bedCurve.getLength();
      const bedGeo = new THREE.TubeGeometry(bedCurve, Math.max(8, bedPts.length), ridgeW * 0.72, 8, false);
      scaleTubeUVs(bedGeo, Math.max(4, Math.round(bedLen / 0.32)), 2);
      group.add(enableShadow(new THREE.Mesh(bedGeo, matRidge)));
    }
    if (pts.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts);
      const curveLen = curve.getLength();
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(8, pts.length), ridgeW * 0.56, 8, false);
      scaleTubeUVs(tubeGeo, Math.max(4, Math.round(curveLen / 0.32)), 2);
      group.add(enableShadow(new THREE.Mesh(tubeGeo, matRidge)));

      // 3D curved ridge-cap saddle tiles along the hip ridge
      const nCaps = Math.max(3, Math.floor(curveLen / 0.32));
      for (let ci = 1; ci < nCaps; ci++) {
        const u = ci / nCaps;
        const cp = curve.getPointAt(u);
        const ct = curve.getTangentAt(u);
        capDummy.position.set(cp.x, cp.y + ridgeW * 0.08, cp.z);
        capDummy.lookAt(cp.x + ct.x, cp.y + ridgeW * 0.08 + ct.y, cp.z + ct.z);
        capDummy.scale.set(1, 1, 1);
        capDummy.updateMatrix();
        hipCapMatrices.push(capDummy.matrix.clone());
      }
    }

    const tip = pts[0].clone().add(new THREE.Vector3(0, ridgeH * 0.24, 0));
    const tipGeo = new THREE.BoxGeometry(ridgeW * 0.92, ridgeH * 1.10, ridgeW * 1.32);
    scaleBoxUVs(tipGeo, ridgeW * 0.92, ridgeH * 1.10, ridgeW * 1.32, 0.36);
    const tipMesh = new THREE.Mesh(tipGeo, matRidge);
    tipMesh.position.set(tip.x, tip.y, tip.z);
    tipMesh.rotation.set(0.25, Math.atan2(pts[0].x - pts[1].x, pts[0].z - pts[1].z), 0);
    group.add(enableShadow(tipMesh));

    // Single unified seated zoushou guardian figurine (zero floating cones!)
    if (style.name.startsWith('chinese')) {
      for (const idxZ of [2, 4, 6, 8]) {
        const zp = pts[idxZ];
        if (!zp) continue;
        const sz = idxZ === 2 ? 0.095 : 0.075;
        const seatY = zp.y + ridgeW * 0.44;
        const zProf = [
          [sz * 0.72, 0],
          [sz * 0.68, sz * 0.32],
          [sz * 0.48, sz * 0.48],
          [sz * 0.56, sz * 0.92],
          [sz * 0.34, sz * 1.35],
          [sz * 0.42, sz * 1.72],
          [sz * 0.26, sz * 2.10],
          [sz * 0.10, sz * 2.40],
        ];
        group.add(createLatheProfile(zProf, matFinial, 12, [zp.x, seatY, zp.z]));
      }
    }

    // Hanging bronze wind bells with continuous suspension AND clapper rods (zero floating vanes)
    if (hangingBells) {
      const corner = evalPt(1.0, 0.0, fidx);
      const bx = corner.x;
      const by = corner.y - deckThick * 0.5;
      const bz = corner.z;
      const bellTop = by - 0.22;
      group.add(createLatheProfile([[0.012, bellTop + 0.01], [0.012, by + 0.06]], matFinial, 8, [bx, 0, bz]));
      const bellProf = [
        [0.088, bellTop - 0.22],
        [0.072, bellTop - 0.14],
        [0.056, bellTop - 0.06],
        [0.042, bellTop],
        [0.024, bellTop + 0.03],
      ];
      group.add(createLatheProfile(bellProf, matFinial, 18, [bx, 0, bz]));
      group.add(createLatheProfile([[0.009, bellTop - 0.48], [0.009, bellTop - 0.14]], matFinial, 8, [bx, 0, bz]));
      group.add(createBox(0.095, 0.14, 0.014, matFinial, [bx, bellTop - 0.50, bz], [0, 0.78, 0]));
    }
  }
  if (hipCapMatrices.length > 0) {
    const hMesh = new THREE.InstancedMesh(hipCapGeo, matRidge, hipCapMatrices.length);
    hipCapMatrices.forEach((m, i) => hMesh.setMatrixAt(i, m));
    hMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(hMesh));
  }

  // 5. Main Horizontal Top Ridge + 3D Crown Ribs + Sculpted Chiwen Dragon-Tail Finials
  const ridgeY = yEave + roofHeight;
  if (ridgeHalfX > 0.08 && !innerCutout) {
    const mrW = ridgeW * 1.35;
    const mrH = ridgeH * 1.85;
    const mrLen = ridgeHalfX * 2.0 + mrW * 0.6;
    const crownLen = ridgeHalfX * 2.0 + mrW * 0.85;

    const mrGeo = new THREE.BoxGeometry(mrLen, mrH, mrW);
    scaleBoxUVs(mrGeo, mrLen, mrH, mrW, 0.42);
    const mrMesh = new THREE.Mesh(mrGeo, matRidge);
    mrMesh.position.set(0, ridgeY + mrH * 0.36, 0);
    group.add(enableShadow(mrMesh));

    const crGeo = new THREE.BoxGeometry(crownLen, mrH * 0.36, mrW * 0.74);
    scaleBoxUVs(crGeo, crownLen, mrH * 0.36, mrW * 0.74, 0.42);
    const crMesh = new THREE.Mesh(crGeo, matRidge);
    crMesh.position.set(0, ridgeY + mrH * 0.96, 0);
    group.add(enableShadow(crMesh));

    // Instanced 3D ridge-cap tile ribs across the top of the main ridge
    const ribSpacing = 0.22;
    const nRibs = Math.max(4, Math.floor(mrLen / ribSpacing));
    const mRibGeo = buildBarrelArchGeo(mrW * 0.40, mrW * 0.40, 0.14, 0.022, 10);
    mRibGeo.rotateY(Math.PI * 0.5);
    const mRibMesh = new THREE.InstancedMesh(mRibGeo, matRidge, nRibs);
    for (let ri = 0; ri < nRibs; ri++) {
      const rx = -mrLen * 0.48 + (mrLen * 0.96) * (ri / Math.max(1, nRibs - 1));
      capDummy.position.set(rx, ridgeY + mrH * 1.10, 0);
      capDummy.rotation.set(0, 0, 0);
      capDummy.scale.set(1, 1, 1);
      capDummy.updateMatrix();
      mRibMesh.setMatrixAt(ri, capDummy.matrix);
    }
    mRibMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(mRibMesh));

    // Sculpted S-curved Chiwen dragon-tail finials seated flush into both ends of the main ridge
    const buildChiwenGeo = (w, h, depth) => {
      const shape = new THREE.Shape();
      // Stepped lotus pedestal base
      shape.moveTo(-w * 0.48, 0);
      shape.lineTo(w * 0.48, 0);
      shape.lineTo(w * 0.48, h * 0.14);
      shape.lineTo(w * 0.40, h * 0.20);
      // Inner S-curved chest facing ridge center
      shape.bezierCurveTo(w * 0.52, h * 0.42, w * 0.30, h * 0.72, w * 0.08, h * 0.92);
      // Curled tail crest tip
      shape.bezierCurveTo(-w * 0.08, h * 1.06, -w * 0.34, h * 1.04, -w * 0.42, h * 0.86);
      shape.bezierCurveTo(-w * 0.26, h * 0.86, -w * 0.20, h * 0.76, -w * 0.26, h * 0.64);
      // Outer dorsal spine curving back down into pedestal
      shape.bezierCurveTo(-w * 0.48, h * 0.52, -w * 0.54, h * 0.30, -w * 0.42, h * 0.20);
      shape.lineTo(-w * 0.48, h * 0.14);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: depth * 0.16,
        bevelSize: w * 0.04,
        bevelSegments: 2,
        curveSegments: 12,
      });
      geo.translate(0, 0, -depth * 0.5);
      geo.computeVertexNormals();
      return geo;
    };

    const cwW = mrW * 1.45;
    const cwH = mrH * 2.25;
    const cwD = mrW * 0.78;
    const cwGeo = buildChiwenGeo(cwW, cwH, cwD);
    for (const sx of [-1, 1]) {
      const fx = sx * (ridgeHalfX + mrW * 0.24);
      const cw = new THREE.Mesh(cwGeo, matFinial);
      cw.position.set(fx, ridgeY + mrH * 0.04, 0);
      // Mirror so dragon chest bites the ridge center and tail curls outward
      cw.scale.x = sx > 0 ? -1 : 1;
      group.add(enableShadow(cw));
    }
  }

  // 6. Sealed front chidori-hafu ornamental dormer
  if (gableStyle && ridgeHalfX > 0.8) {
    const matWall = mats[style.wall];
    const dW = dormerW;
    const dHW = dormerHW;
    const dH = dormerH;
    const dDepth = dormerDepth;
    const zFront = dormerZFront;
    const yBaseD = dormerYBase;
    const yPeakD = dormerYPeak;

    const dShape = new THREE.Shape();
    dShape.moveTo(-dHW * 1.06, yBaseD - 0.38);
    for (let i = 8; i >= 0; i--) {
      const t = i / 8;
      dShape.lineTo(-dHW * 1.06 * t, yPeakD - dH * Math.pow(t, 1.16) - 0.02);
    }
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      dShape.lineTo(dHW * 1.06 * t, yPeakD - dH * Math.pow(t, 1.16) - 0.02);
    }
    dShape.lineTo(dHW * 1.06, yBaseD - 0.38);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: dDepth, bevelEnabled: false });
    const dMesh = new THREE.Mesh(dGeo, matWall);
    dMesh.position.set(0, 0, zFront - dDepth);
    group.add(enableShadow(dMesh));

    // Non-coplanar base tie beam, center king-post, gegyo pendant, and UV-scaled peak ridge beam
    group.add(createBox(dW * 1.14, 0.18, 0.16, matWood, [0, yBaseD + 0.06, zFront + 0.08]));
    group.add(createBox(0.16, dH * 0.94, 0.12, matWood, [0, yBaseD + dH * 0.47, zFront + 0.06]));
    group.add(createBox(0.28, 0.36, 0.10, matFinial, [0, yPeakD - 0.20, zFront + 0.14]));
    const dRidgeLen = dDepth + 0.62;
    const dRidgeGeo = new THREE.BoxGeometry(0.36, 0.32, dRidgeLen);
    scaleBoxUVs(dRidgeGeo, 0.36, 0.32, dRidgeLen, 0.42);
    const dRidgeMesh = new THREE.Mesh(dRidgeGeo, matRidge);
    dRidgeMesh.position.set(0, yPeakD + 0.14, zFront - dDepth * 0.42);
    group.add(enableShadow(dRidgeMesh));

    const dRibGeo = buildBarrelArchGeo(colSp * 0.22, colSp * 0.20, 1.0, 0.02, 8);
    dRibGeo.rotateY(Math.PI * 0.5);
    const dRibMatrices = [];
    const dRibZSpan = dDepth + 0.55;
    const dRibCount = Math.max(4, Math.round(dRibZSpan / Math.max(0.28, colSp)));
    const dRibZCenter = zFront - dDepth * 0.42;
    const dQuat = new THREE.Quaternion();
    const dEuler = new THREE.Euler();
    const dPos = new THREE.Vector3();
    const dScale = new THREE.Vector3();
    const dMat = new THREE.Matrix4();

    for (const sx of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const t0 = i / 8;
        const t1 = (i + 1) / 8;
        const x0 = sx * dHW * 1.18 * t0;
        const x1 = sx * dHW * 1.18 * t1;
        const yy0 = yPeakD - dH * Math.pow(t0, 1.16);
        const yy1 = yPeakD - dH * Math.pow(t1, 1.16);
        const len = Math.hypot(x1 - x0, yy1 - yy0) * 1.08;
        const slopeAng = Math.atan2(yy1 - yy0, Math.abs(x1 - x0));
        const rotZ = sx * slopeAng;
        const cx = (x0 + x1) * 0.5;
        const cy = (yy0 + yy1) * 0.5;
        group.add(createBox(len, 0.20, 0.26, matWood, [cx, cy, zFront + 0.12], [0, 0, rotZ]));
        const dBoardGeo = new THREE.BoxGeometry(len, 0.16, dRibZSpan);
        scaleBoxUVs(dBoardGeo, len, 0.16, dRibZSpan, 0.42);
        const dBoardMesh = new THREE.Mesh(dBoardGeo, matTile);
        dBoardMesh.position.set(cx, cy + 0.14, dRibZCenter);
        dBoardMesh.rotation.set(0, 0, rotZ);
        group.add(enableShadow(dBoardMesh));

        // 3D half-round tile ribs seated flush on top of the dormer roof board
        const nx = -Math.sin(rotZ);
        const ny = Math.cos(rotZ);
        dEuler.set(0, 0, rotZ);
        dQuat.setFromEuler(dEuler);
        dScale.set(len, 1, 1);
        for (let rk = 0; rk <= dRibCount; rk++) {
          const rz = dRibZCenter - dRibZSpan * 0.46 + (dRibZSpan * 0.92) * (rk / dRibCount);
          dPos.set(cx + nx * 0.08, cy + 0.14 + ny * 0.08, rz);
          dMat.compose(dPos, dQuat, dScale);
          dRibMatrices.push(dMat.clone());
        }
      }
    }
    if (dRibMatrices.length > 0) {
      const dRibMesh = new THREE.InstancedMesh(dRibGeo, matTile, dRibMatrices.length);
      dRibMatrices.forEach((m, idx) => dRibMesh.setMatrixAt(idx, m));
      dRibMesh.instanceMatrix.needsUpdate = true;
      group.add(enableShadow(dRibMesh));
    }
  }

  return { group, ridgeY };
}
