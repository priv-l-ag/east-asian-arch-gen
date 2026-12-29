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
}) {
  const group = new THREE.Group();
  const rng = makeRng(seed);
  const matTile = mats[style.tile];
  const matRidge = mats[style.ridge];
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
  const dormerDepth = 1.95;
  const dormerVPos = 0.40;
  const dormerZFront = (1.0 - dormerVPos) * halfZ + 0.35;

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

        // Skip main-roof tiles inside the front chidori-hafu dormer footprint
        if (
          fidx === 0 &&
          hasDormer &&
          Math.abs(p.x) < dormerHW * 0.96 &&
          p.z < dormerZFront - 0.10 &&
          p.z > dormerZFront - dormerDepth - 0.25
        ) {
          continue;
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

  // 4. Swept Corner Hip Ridges + Imperial Zoushou Ridge Figurines + Connected Wind Bells
  const ridgeW = Math.max(0.16, colSp * 0.72);
  const ridgeH = Math.max(0.18, colSp * 0.85);
  for (let fidx = 0; fidx < 4; fidx++) {
    const pts = [];
    const bedPts = [];
    for (let k = 0; k <= 24; k++) {
      const basePt = evalPt(1.0, k / 24, fidx);
      pts.push(basePt.clone().add(new THREE.Vector3(0, ridgeH * 0.28, 0)));
      bedPts.push(basePt.clone().add(new THREE.Vector3(0, ridgeH * 0.10, 0)));
    }
    const bedCurve = new THREE.CatmullRomCurve3(bedPts);
    const bedGeo = new THREE.TubeGeometry(bedCurve, 24, ridgeW * 0.72, 8, false);
    group.add(enableShadow(new THREE.Mesh(bedGeo, matRidge)));

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, ridgeW * 0.56, 8, false);
    group.add(enableShadow(new THREE.Mesh(tubeGeo, matRidge)));

    const tip = pts[0].clone().add(new THREE.Vector3(0, ridgeH * 0.28, 0));
    group.add(
      createBox(
        ridgeW * 0.92,
        ridgeH * 1.15,
        ridgeW * 1.35,
        matRidge,
        [tip.x, tip.y, tip.z],
        [0.25, Math.atan2(pts[0].x - pts[1].x, pts[0].z - pts[1].z), 0]
      )
    );

    if (style.name.startsWith('chinese')) {
      for (const idxZ of [2, 4, 6, 8]) {
        const zp = pts[idxZ];
        const sz = idxZ === 2 ? 0.095 : 0.075;
        group.add(createBox(sz * 1.1, sz * 1.5, sz * 1.4, matFinial, [zp.x, zp.y + ridgeH * 0.65, zp.z]));
        group.add(createLatheProfile([[sz * 0.55, 0], [sz * 0.2, sz * 1.3]], matFinial, 10, [zp.x, zp.y + ridgeH * 1.2, zp.z]));
      }
    }

    // Hanging bronze wind bells with continuous suspension AND clapper rods (zero floating vanes)
    if (hangingBells) {
      const corner = evalPt(1.0, 0.0, fidx);
      const bx = corner.x;
      const by = corner.y - deckThick * 0.5;
      const bz = corner.z;
      const bellTop = by - 0.22;
      // Suspension rod directly from roof eave corner into bell crown
      group.add(createLatheProfile([[0.012, bellTop + 0.01], [0.012, by + 0.06]], matFinial, 8, [bx, 0, bz]));
      const bellProf = [
        [0.088, bellTop - 0.22],
        [0.072, bellTop - 0.14],
        [0.056, bellTop - 0.06],
        [0.042, bellTop],
        [0.024, bellTop + 0.03],
      ];
      group.add(createLatheProfile(bellProf, matFinial, 18, [bx, 0, bz]));
      // Continuous vertical clapper rod connecting inside bell directly into wind-catcher vane
      group.add(createLatheProfile([[0.009, bellTop - 0.48], [0.009, bellTop - 0.14]], matFinial, 8, [bx, 0, bz]));
      group.add(createBox(0.095, 0.14, 0.014, matFinial, [bx, bellTop - 0.50, bz], [0, 0.78, 0]));
    }
  }

  // 5. Main Horizontal Top Ridge + Finials
  const ridgeY = yEave + roofHeight;
  if (ridgeHalfX > 0.08) {
    const mrW = ridgeW * 1.35;
    const mrH = ridgeH * 1.85;
    group.add(createBox(ridgeHalfX * 2.0 + mrW * 0.6, mrH, mrW, matRidge, [0, ridgeY + mrH * 0.36, 0]));
    group.add(createBox(ridgeHalfX * 2.0 + mrW * 0.85, mrH * 0.38, mrW * 0.62, matRidge, [0, ridgeY + mrH * 0.95, 0]));
    for (const sx of [-1, 1]) {
      const fx = sx * (ridgeHalfX + mrW * 0.28);
      group.add(createBox(mrW * 0.85, mrH * 1.65, mrW * 1.25, matFinial, [fx, ridgeY + mrH * 0.88, 0]));
      group.add(
        createLatheProfile(
          [
            [mrW * 0.35, 0],
            [mrW * 0.22, mrH * 0.65],
            [mrW * 0.10, mrH * 1.25],
          ],
          matFinial,
          18,
          [fx + sx * 0.06, ridgeY + mrH * 1.5, 0],
          [0, 0, sx * -0.25]
        )
      );
    }
  }

  // 6. Tight Overhanging irimoya/xieshan gable hoods & sealed front chidori-hafu dormer
  if (gableStyle && ridgeHalfX > 0.2) {
    const matWall = mats[style.wall];
    const exp = 1.0 + curv * 1.45;
    const gableHZ = halfZ * 0.22;
    const vEdge = Math.max(0.25, 1.0 - gableHZ / Math.max(0.5, halfZ));
    const yTop = ridgeY + 0.08;
    const yBase = yEave + roofHeight * Math.pow(vEdge, exp) + 0.02;
    const hoodD = Math.min(0.55, Math.max(0.35, (halfX - ridgeHalfX) * 0.22));

    for (const sx of [-1, 1]) {
      const gxOut = sx * (ridgeHalfX + 0.14);
      const triShape = new THREE.Shape();
      triShape.moveTo(-gableHZ, yBase);
      triShape.lineTo(gableHZ, yBase);
      triShape.lineTo(0, yTop);
      triShape.closePath();
      const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: hoodD * 0.72, bevelEnabled: false });
      triGeo.rotateY(sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      const triMesh = new THREE.Mesh(triGeo, matWall);
      triMesh.position.set(gxOut - sx * (hoodD * 0.72), 0, 0);
      group.add(enableShadow(triMesh));

      const px = gxOut + sx * 0.14;
      group.add(createBox(0.08, 0.34, 0.26, matFinial, [px, yTop - 0.26, 0]));

      for (const sideZ of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8;
          const t1 = (i + 1) / 8;
          const z0 = sideZ * gableHZ * 1.06 * t0;
          const z1 = sideZ * gableHZ * 1.06 * t1;
          const v0 = Math.max(0, 1.0 - Math.abs(z0) / Math.max(0.5, halfZ));
          const v1 = Math.max(0, 1.0 - Math.abs(z1) / Math.max(0.5, halfZ));
          const yy0 = yEave + roofHeight * Math.pow(v0, exp) + 0.08;
          const yy1 = yEave + roofHeight * Math.pow(v1, exp) + 0.08;
          const len = Math.hypot(z1 - z0, yy1 - yy0) * 1.12;
          const ang = Math.atan2(yy1 - yy0, z1 - z0);
          group.add(
            createBox(hoodD + 0.16, 0.12, len, matTile, [gxOut - sx * (hoodD * 0.28), (yy0 + yy1) * 0.5 + 0.11, (z0 + z1) * 0.5], [-ang, 0, 0])
          );
          group.add(
            createBox(0.18, 0.18, len, matWood, [gxOut + sx * 0.08, (yy0 + yy1) * 0.5, (z0 + z1) * 0.5], [-ang, 0, 0])
          );
        }
      }
    }

    // Front chidori-hafu ornamental dormer — oversized backing triangle eliminates daylight slits
    if (ridgeHalfX > 0.8) {
      const dW = Math.min(3.4, halfZ * 0.56);
      const dHW = dW * 0.5;
      const dH = Math.min(1.55, roofHeight * 0.42);
      const dDepth = 1.95;
      const vPos = 0.40;
      const zFront = (1.0 - vPos) * halfZ + 0.35;
      const yBaseD = yEave + roofHeight * Math.pow(vPos, exp) + 0.08;
      const yPeakD = yBaseD + dH;

      const dShape = new THREE.Shape();
      dShape.moveTo(-dHW * 1.06, yBaseD - 0.12);
      for (let i = 8; i >= 0; i--) {
        const t = i / 8;
        dShape.lineTo(-dHW * 1.06 * t, yPeakD - dH * Math.pow(t, 1.16) + 0.04);
      }
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        dShape.lineTo(dHW * 1.06 * t, yPeakD - dH * Math.pow(t, 1.16) + 0.04);
      }
      dShape.lineTo(dHW * 1.06, yBaseD - 0.12);
      dShape.closePath();
      const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: dDepth, bevelEnabled: false });
      const dMesh = new THREE.Mesh(dGeo, matWall);
      dMesh.position.set(0, 0, zFront - dDepth);
      group.add(enableShadow(dMesh));

      group.add(createBox(dW * 1.10, 0.16, 0.18, matWood, [0, yBaseD + 0.08, zFront + 0.05]));
      group.add(createBox(0.16, dH * 0.96, 0.18, matWood, [0, yBaseD + dH * 0.48, zFront + 0.05]));
      group.add(createBox(0.28, 0.34, 0.10, matFinial, [0, yPeakD - 0.24, zFront + 0.15]));
      group.add(createBox(0.30, 0.28, dDepth + 0.60, matTile, [0, yPeakD + 0.18, zFront - dDepth * 0.42]));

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
          const t0 = i === 0 ? 0.03 : i / 8;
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
          group.add(createBox(len, 0.16, dRibZSpan, matTile, [cx, cy + 0.14, dRibZCenter], [0, 0, rotZ]));

          // 3D half-round tile ribs running down the dormer slope (normal ALWAYS upward +Y)
          const nx = -Math.sin(rotZ);
          const ny = Math.cos(rotZ);
          dEuler.set(0, 0, rotZ);
          dQuat.setFromEuler(dEuler);
          dScale.set(len, 1, 1);
          for (let rk = 0; rk <= dRibCount; rk++) {
            const rz = dRibZCenter - dRibZSpan * 0.46 + (dRibZSpan * 0.92) * (rk / dRibCount);
            dPos.set(cx + nx * 0.18, cy + 0.14 + ny * 0.18, rz);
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
  }

  return { group, ridgeY };
}
