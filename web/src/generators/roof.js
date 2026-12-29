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

  const curv = style.roofCurvature;
  const upturn = style.cornerUpturn * Math.max(0.7, Math.min(1.5, Math.min(halfX, halfZ) / 3.5));
  const deckThick = 0.14;

  const evalPt = (u, v, fidx) => {
    const p = roofSurfacePoint(u, v, halfX, halfZ, ridgeHalfX, roofHeight, curv, upturn, fidx);
    p.y += yEave;
    return p;
  };

  // 1. Curved roof deck + fascia
  const nu = 28;
  const nv = 14;
  const deckPositions = [];
  const deckIndices = [];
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
        rT.push(vOffset++);
        deckPositions.push(p.x, p.y - deckThick, p.z);
        rB.push(vOffset++);
      }
      topIdx.push(rT);
      botIdx.push(rB);
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        // Top face
        deckIndices.push(topIdx[j][i], topIdx[j][i + 1], topIdx[j + 1][i + 1]);
        deckIndices.push(topIdx[j][i], topIdx[j + 1][i + 1], topIdx[j + 1][i]);
        // Bottom face
        deckIndices.push(botIdx[j + 1][i], botIdx[j + 1][i + 1], botIdx[j][i + 1]);
        deckIndices.push(botIdx[j + 1][i], botIdx[j][i + 1], botIdx[j][i]);
      }
    }
    // Eave edge fascia
    for (let i = 0; i < nu; i++) {
      deckIndices.push(topIdx[0][i], botIdx[0][i], botIdx[0][i + 1]);
      deckIndices.push(topIdx[0][i], botIdx[0][i + 1], topIdx[0][i + 1]);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3));
  deckGeo.setIndex(deckIndices);
  deckGeo.computeVertexNormals();
  group.add(enableShadow(new THREE.Mesh(deckGeo, matRafter)));

  // 2. Instanced rafters + metallic end-caps along all 4 eaves
  const rafterTransforms = [];
  const capTransforms = [];
  const dummy = new THREE.Object3D();
  const upWorld = new THREE.Vector3(0, 1, 0);

  for (let fidx = 0; fidx < 4; fidx++) {
    const eaveLen = evalPt(1, 0, fidx).distanceTo(evalPt(-1, 0, fidx));
    const nRaf = Math.max(8, Math.round(eaveLen / 0.36));
    for (let k = 1; k < nRaf; k++) {
      const u = (k / nRaf) * 2 - 1;
      const p0 = evalPt(u, 0.0, fidx).add(new THREE.Vector3(0, -deckThick - 0.075, 0));
      const p1 = evalPt(u, 0.36, fidx).add(new THREE.Vector3(0, -deckThick - 0.075, 0));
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
    const rGeo = new THREE.BoxGeometry(0.07, 0.085, 1.0);
    const rMesh = new THREE.InstancedMesh(rGeo, matRafter, rafterTransforms.length);
    rafterTransforms.forEach((m, i) => rMesh.setMatrixAt(i, m));
    rMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(rMesh));

    const cGeo = new THREE.BoxGeometry(0.076, 0.09, 0.032);
    const cMesh = new THREE.InstancedMesh(cGeo, matFinial, capTransforms.length);
    capTransforms.forEach((m, i) => cMesh.setMatrixAt(i, m));
    cMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(cMesh));
  }

  // 3. Instanced 3D Ceramic Roof Tiles (barrel cover tiles + pan tiles + lotus eave end-caps)
  const densityScale = 1.0 / Math.max(0.45, Math.min(1.6, tileDensity));
  const colSp = style.tileColSpacing * densityScale;
  const rowSp = style.tileRowSpacing * densityScale;
  const jitterRad = (style.tileJitterDeg * Math.PI) / 180;
  const jPos = style.tileJitterPos;

  const barrelMatrices = [];
  const panMatrices = [];
  const endcapMatrices = [];
  const barrelColors = [];
  const panColors = [];

  const basisMat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const jitEuler = new THREE.Euler();
  const jitQuat = new THREE.Quaternion();
  const baseTileColor = new THREE.Color(style.tile === 'tile_glazed_gold' ? 0xffffff : 0xf4f4f4);

  for (let fidx = 0; fidx < 4; fidx++) {
    const slopeLen = evalPt(0, 1, fidx).distanceTo(evalPt(0, 0, fidx));
    const nRows = Math.max(4, Math.round(slopeLen / rowSp));
    for (let j = 0; j < nRows; j++) {
      const v = (j + 0.35) / nRows;
      if (v > 0.97) continue;
      const rowL = evalPt(-0.98, v, fidx);
      const rowR = evalPt(0.98, v, fidx);
      const rowSpan = rowL.distanceTo(rowR);
      if (rowSpan < 0.25) continue;
      const nCols = Math.max(3, Math.round(rowSpan / colSp));

      for (let i = 0; i <= nCols; i++) {
        const u = ((i / Math.max(1, nCols)) * 2 - 1) * 0.96;
        const p = evalPt(u, v, fidx);
        const pUp = evalPt(u, Math.min(1.0, v + 0.025), fidx);
        const pRt = evalPt(Math.min(1.0, u + 0.025), v, fidx);

        const tanY = new THREE.Vector3().subVectors(pUp, p).normalize();
        const tanX = new THREE.Vector3().subVectors(pRt, p).normalize();
        const normal = new THREE.Vector3().crossVectors(tanY, tanX).normalize();
        if (normal.y < 0) normal.negate();
        const orthoX = new THREE.Vector3().crossVectors(normal, tanY).normalize();

        basisMat.makeBasis(orthoX, normal, tanY);
        quat.setFromRotationMatrix(basisMat);
        jitEuler.set(
          (rng() * 2 - 1) * jitterRad,
          (rng() * 2 - 1) * jitterRad * 0.6,
          (rng() * 2 - 1) * jitterRad
        );
        jitQuat.setFromEuler(jitEuler);
        quat.multiply(jitQuat);

        const loc = p.clone().addScaledVector(normal, 0.025 + (rng() * 2 - 1) * jPos * 0.6);
        dummy.position.copy(loc);
        dummy.quaternion.copy(quat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barrelMatrices.push(dummy.matrix.clone());

        const shade = 0.86 + rng() * 0.26;
        barrelColors.push(baseTileColor.clone().multiplyScalar(shade));

        if (i < nCols) {
          const uMid = u + 0.96 / Math.max(1, nCols);
          const pm = evalPt(uMid, v, fidx).addScaledVector(normal, 0.008);
          dummy.position.copy(pm);
          dummy.quaternion.copy(quat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          panMatrices.push(dummy.matrix.clone());
          panColors.push(baseTileColor.clone().multiplyScalar(0.84 + rng() * 0.24));
        }

        if (j === 0) {
          const capLoc = loc.clone().addScaledVector(tanY, -rowSp * 0.56);
          dummy.position.copy(capLoc);
          dummy.quaternion.copy(quat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          endcapMatrices.push(dummy.matrix.clone());
        }
      }
    }
  }

  // Barrel cover tile geometry (half-cylinder along local Z)
  const bGeo = new THREE.CylinderGeometry(colSp * 0.24, colSp * 0.22, rowSp * 1.12, 8, 1, false, 0, Math.PI);
  bGeo.rotateZ(Math.PI * 0.5);
  bGeo.rotateY(Math.PI * 0.5);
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

  // Pan tile geometry
  const pGeo = new THREE.BoxGeometry(colSp * 0.80, 0.032, rowSp * 1.10);
  if (panMatrices.length > 0) {
    const pMesh = new THREE.InstancedMesh(pGeo, matTile, panMatrices.length);
    for (let i = 0; i < panMatrices.length; i++) {
      pMesh.setMatrixAt(i, panMatrices[i]);
      pMesh.setColorAt(i, panColors[i]);
    }
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    group.add(enableShadow(pMesh));
  }

  // Sculpted circular lotus eave end-cap medallion
  const eGeo = new THREE.CylinderGeometry(colSp * 0.25, colSp * 0.25, 0.048, 12);
  eGeo.rotateX(Math.PI * 0.5);
  if (endcapMatrices.length > 0) {
    const eMesh = new THREE.InstancedMesh(eGeo, matRidge, endcapMatrices.length);
    for (let i = 0; i < endcapMatrices.length; i++) {
      eMesh.setMatrixAt(i, endcapMatrices[i]);
    }
    eMesh.instanceMatrix.needsUpdate = true;
    group.add(enableShadow(eMesh));
  }

  // 4. Swept Corner Hip Ridges + Imperial Zoushou Ridge Figurines
  const ridgeW = Math.max(0.16, colSp * 0.72);
  const ridgeH = Math.max(0.18, colSp * 0.85);
  for (let fidx = 0; fidx < 4; fidx++) {
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      pts.push(evalPt(1.0, k / 24, fidx).add(new THREE.Vector3(0, ridgeH * 0.42, 0)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, ridgeW * 0.42, 8, false);
    group.add(enableShadow(new THREE.Mesh(tubeGeo, matRidge)));

    // Upturned corner tip ornament
    const tip = pts[0].clone().add(new THREE.Vector3(0, ridgeH * 0.28, 0));
    group.add(createBox(ridgeW * 0.92, ridgeH * 1.15, ridgeW * 1.35, matRidge, [tip.x, tip.y, tip.z], [0.25, Math.atan2(pts[0].x - pts[1].x, pts[0].z - pts[1].z), 0]));

    // Imperial zoushou figurines on Chinese roofs
    if (style.name.startsWith('chinese')) {
      for (const idxZ of [2, 4, 6, 8]) {
        const zp = pts[idxZ];
        const sz = idxZ === 2 ? 0.095 : 0.075;
        group.add(createBox(sz * 1.1, sz * 1.5, sz * 1.4, matFinial, [zp.x, zp.y + ridgeH * 0.65, zp.z]));
        group.add(createLatheProfile([[sz * 0.55, 0], [sz * 0.2, sz * 1.3]], matFinial, 10, [zp.x, zp.y + ridgeH * 1.2, zp.z]));
      }
    }

    // Hanging bronze wind bells beneath all 4 corners
    if (hangingBells) {
      const corner = evalPt(1.0, 0.0, fidx);
      const bx = corner.x;
      const by = corner.y - deckThick - 0.02;
      const bz = corner.z;
      group.add(createLatheProfile([[0.012, -0.22], [0.012, 0]], matFinial, 8, [bx, by, bz]));
      const bellTop = by - 0.20;
      const bellProf = [
        [0.088, bellTop - 0.22],
        [0.072, bellTop - 0.14],
        [0.056, bellTop - 0.06],
        [0.042, bellTop],
        [0.024, bellTop + 0.03],
      ];
      group.add(createLatheProfile(bellProf, matFinial, 18, [bx, 0, bz]));
      group.add(createBox(0.095, 0.14, 0.012, matFinial, [bx, bellTop - 0.48, bz], [0, 0.78, 0]));
    }
  }

  // 5. Main Horizontal Top Ridge + Finials (chiwen / onigawara)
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

  // 6. Overhanging irimoya/xieshan gable hoods & front chidori-hafu dormer
  if (gableStyle && ridgeHalfX > 0.2) {
    const matWall = mats[style.wall];
    const exp = 1.0 + curv * 1.45;
    const gableHZ = halfZ * 0.24;
    const vEdge = Math.max(0.25, 1.0 - gableHZ / Math.max(0.5, halfZ));
    const yTop = ridgeY + 0.08;
    const yBase = yEave + roofHeight * Math.pow(vEdge, exp) + 0.02;
    const gableH = Math.max(0.45, yTop - yBase);
    const hoodD = Math.min(0.85, Math.max(0.45, (halfX - ridgeHalfX) * 0.28));

    for (const sx of [-1, 1]) {
      const gxOut = sx * (ridgeHalfX + 0.14);
      const triShape = new THREE.Shape();
      triShape.moveTo(-gableHZ, yBase);
      triShape.lineTo(gableHZ, yBase);
      triShape.lineTo(0, yTop);
      triShape.closePath();
      const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: hoodD * 0.65, bevelEnabled: false });
      triGeo.rotateY(sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      const triMesh = new THREE.Mesh(triGeo, matWall);
      triMesh.position.set(gxOut - sx * (hoodD * 0.65), 0, 0);
      group.add(enableShadow(triMesh));

      // Gegyo bronze pendant at peak
      const px = gxOut + sx * 0.14;
      group.add(createBox(0.08, 0.34, 0.26, matFinial, [px, yTop - 0.26, 0]));

      // Swept tiled gable hood matching concave slope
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
            createBox(hoodD + 0.22, 0.12, len, matTile, [gxOut - sx * (hoodD * 0.34), (yy0 + yy1) * 0.5 + 0.11, (z0 + z1) * 0.5], [-ang, 0, 0])
          );
          group.add(
            createBox(0.20, 0.18, len, matWood, [gxOut + sx * 0.10, (yy0 + yy1) * 0.5, (z0 + z1) * 0.5], [-ang, 0, 0])
          );
        }
      }
    }

    // Front chidori-hafu ornamental dormer on +Z slope
    if (ridgeHalfX > 0.8) {
      const dW = Math.min(3.4, halfZ * 0.56);
      const dHW = dW * 0.5;
      const dH = Math.min(1.55, roofHeight * 0.42);
      const dDepth = 1.65;
      const vPos = 0.40;
      const zFront = (1.0 - vPos) * halfZ + 0.35;
      const yBaseD = yEave + roofHeight * Math.pow(vPos, exp) + 0.16;
      const yPeakD = yBaseD + dH;

      const dShape = new THREE.Shape();
      dShape.moveTo(-dHW, yBaseD);
      dShape.lineTo(dHW, yBaseD);
      dShape.lineTo(0, yPeakD);
      dShape.closePath();
      const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: dDepth, bevelEnabled: false });
      const dMesh = new THREE.Mesh(dGeo, matWall);
      dMesh.position.set(0, 0, zFront - dDepth);
      group.add(enableShadow(dMesh));

      group.add(createBox(dW * 1.06, 0.14, 0.16, matWood, [0, yBaseD + 0.06, zFront + 0.04]));
      group.add(createBox(0.14, dH * 0.88, 0.16, matWood, [0, yBaseD + dH * 0.46, zFront + 0.04]));
      group.add(createBox(0.28, 0.34, 0.10, matFinial, [0, yPeakD - 0.30, zFront + 0.14]));
      group.add(createBox(0.24, 0.24, dDepth + 0.65, matTile, [0, yPeakD + 0.20, zFront - dDepth * 0.40]));

      for (const sx of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const t0 = i / 8;
          const t1 = (i + 1) / 8;
          const x0 = sx * dHW * 1.18 * t0;
          const x1 = sx * dHW * 1.18 * t1;
          const yy0 = yPeakD - dH * Math.pow(t0, 1.16);
          const yy1 = yPeakD - dH * Math.pow(t1, 1.16);
          const len = Math.hypot(x1 - x0, yy1 - yy0) * 1.12;
          const ang = Math.atan2(yy1 - yy0, x1 - x0);
          group.add(createBox(len, 0.18, 0.24, matWood, [(x0 + x1) * 0.5, (yy0 + yy1) * 0.5, zFront + 0.12], [0, 0, ang]));
          group.add(createBox(len, 0.14, dDepth + 0.55, matTile, [(x0 + x1) * 0.5, (yy0 + yy1) * 0.5 + 0.14, zFront - dDepth * 0.42], [0, 0, ang]));
        }
      }
    }
  }

  return { group, ridgeY };
}
