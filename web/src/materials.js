import * as THREE from 'three';

function hash2D(x, y, seed = 1) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x, y, periodX = 16, periodY = 16, seed = 1) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm2D(u, v, baseX, baseY, octaves = 4, seed = 1) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseX;
  let fy = baseY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(u * fx, v * fy, fx, fy, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function makeCanvas(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function configureTexture(canvas, { repeatX = 1, repeatY = 1, isColor = true, rotate90 = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (rotate90) {
    tex.center.set(0.5, 0.5);
    tex.rotation = Math.PI * 0.5;
  }
  tex.needsUpdate = true;
  return tex;
}

function createWoodTextures(colorDark, colorLight, size = 256, seed = 11, subtle = false) {
  const cAlbedo = makeCanvas(size);
  const cBump = makeCanvas(size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless fine solid wood grain running vertically along V (zero plank seams)
      const warp = fbm2D(u, v, 4, 2, 3, seed) * 0.14;
      const fiber = fbm2D(u + warp * 0.4, v, 32, 4, 4, seed + 5);
      const pore = fbm2D(u, v, 64, 8, 2, seed + 23);
      const grain = subtle
        ? 0.55 + (fiber - 0.5) * 0.42 + (pore - 0.5) * 0.18
        : fiber * 0.72 + pore * 0.28;
      const t = Math.max(0, Math.min(1, grain));
      const idx = (y * size + x) * 4;
      imgA.data[idx] = Math.round(colorDark[0] + (colorLight[0] - colorDark[0]) * t);
      imgA.data[idx + 1] = Math.round(colorDark[1] + (colorLight[1] - colorDark[1]) * t);
      imgA.data[idx + 2] = Math.round(colorDark[2] + (colorLight[2] - colorDark[2]) * t);
      imgA.data[idx + 3] = 255;

      const bv = Math.round((0.35 + t * 0.65) * 255);
      imgB.data[idx] = bv;
      imgB.data[idx + 1] = bv;
      imgB.data[idx + 2] = bv;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return { cAlbedo, cBump };
}

function createStoneTextures(colorA, colorB, size = 256, seed = 41, veined = false) {
  const cAlbedo = makeCanvas(size);
  const cBump = makeCanvas(size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let t;
      if (veined) {
        const n = fbm2D(u, v, 4, 4, 4, seed);
        const vein = Math.abs(Math.sin((u * 2.0 + v * 1.0 + n * 1.8) * Math.PI * 2));
        t = Math.max(0, Math.min(1, 0.25 + 0.55 * n + 0.20 * Math.pow(vein, 0.35)));
      } else {
        const n1 = fbm2D(u, v, 6, 6, 4, seed);
        const n2 = fbm2D(u, v, 24, 24, 2, seed + 19);
        t = Math.max(0, Math.min(1, n1 * 0.7 + n2 * 0.3));
      }
      const idx = (y * size + x) * 4;
      imgA.data[idx] = Math.round(colorA[0] + (colorB[0] - colorA[0]) * t);
      imgA.data[idx + 1] = Math.round(colorA[1] + (colorB[1] - colorA[1]) * t);
      imgA.data[idx + 2] = Math.round(colorA[2] + (colorB[2] - colorA[2]) * t);
      imgA.data[idx + 3] = 255;

      const bv = Math.round(t * 255);
      imgB.data[idx] = bv;
      imgB.data[idx + 1] = bv;
      imgB.data[idx + 2] = bv;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return { cAlbedo, cBump };
}

function createGravelTextures(size = 512, seed = 99) {
  const cAlbedo = makeCanvas(size);
  const cBump = makeCanvas(size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxA.fillStyle = '#3a3630';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, size, size);

  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967295;
  };

  for (let i = 0; i < 4200; i++) {
    const px = rnd() * size;
    const py = rnd() * size;
    const rx = 1.6 + rnd() * 4.5;
    const ry = 1.2 + rnd() * 3.8;
    const ang = rnd() * Math.PI;
    const shade = 44 + Math.floor(rnd() * 68);
    const warm = Math.floor(rnd() * 14);
    ctxA.fillStyle = `rgb(${shade + warm},${shade + Math.floor(warm * 0.55)},${shade - 4})`;
    ctxB.fillStyle = `rgb(${120 + Math.floor(rnd() * 130)},${120 + Math.floor(rnd() * 130)},${120 + Math.floor(rnd() * 130)})`;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (px + ox < -10 || px + ox > size + 10 || py + oy < -10 || py + oy > size + 10) continue;
        ctxA.beginPath();
        ctxA.ellipse(px + ox, py + oy, rx, ry, ang, 0, Math.PI * 2);
        ctxA.fill();
        ctxB.beginPath();
        ctxB.ellipse(px + ox, py + oy, rx, ry, ang, 0, Math.PI * 2);
        ctxB.fill();
      }
    }
  }
  return { cAlbedo, cBump };
}

function createTilePatternTextures(patternName = 'traditional', baseHex = '#d89a2a', accentHex = '#9e6c16', size = 256) {
  const cAlbedo = makeCanvas(size);
  const cBump = makeCanvas(size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxA.fillStyle = baseHex;
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  if (patternName === 'fish_scale') {
    const r = size / 8;
    for (let row = -1; row <= 9; row++) {
      const y = row * r * 0.9;
      const xOff = row % 2 === 0 ? 0 : r;
      for (let col = -1; col <= 5; col++) {
        const x = col * r * 2 + xOff;
        const gradA = ctxA.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
        gradA.addColorStop(0, baseHex);
        gradA.addColorStop(1, accentHex);
        ctxA.fillStyle = gradA;
        ctxA.beginPath();
        ctxA.arc(x, y, r * 0.96, 0, Math.PI * 2);
        ctxA.fill();
        ctxA.strokeStyle = 'rgba(0,0,0,0.22)';
        ctxA.lineWidth = 3;
        ctxA.stroke();

        const gradB = ctxB.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
        gradB.addColorStop(0, '#ffffff');
        gradB.addColorStop(1, '#303030');
        ctxB.fillStyle = gradB;
        ctxB.beginPath();
        ctxB.arc(x, y, r * 0.96, 0, Math.PI * 2);
        ctxB.fill();
      }
    }
  } else if (patternName === 'diamond') {
    const step = size / 4;
    for (let y = -step; y <= size + step; y += step) {
      for (let x = -step; x <= size + step; x += step) {
        ctxA.beginPath();
        ctxA.moveTo(x, y - step * 0.5);
        ctxA.lineTo(x + step * 0.5, y);
        ctxA.lineTo(x, y + step * 0.5);
        ctxA.lineTo(x - step * 0.5, y);
        ctxA.closePath();
        ctxA.fillStyle = ((Math.round(x / step) + Math.round(y / step)) % 2 === 0) ? baseHex : accentHex;
        ctxA.fill();
        ctxA.strokeStyle = 'rgba(0,0,0,0.28)';
        ctxA.lineWidth = 4;
        ctxA.stroke();

        ctxB.beginPath();
        ctxB.moveTo(x, y - step * 0.46);
        ctxB.lineTo(x + step * 0.46, y);
        ctxB.lineTo(x, y + step * 0.46);
        ctxB.lineTo(x - step * 0.46, y);
        ctxB.closePath();
        ctxB.fillStyle = '#dcdcdc';
        ctxB.fill();
        ctxB.strokeStyle = '#303030';
        ctxB.lineWidth = 6;
        ctxB.stroke();
      }
    }
  } else if (patternName === 'bamboo') {
    const cols = 4;
    const cw = size / cols;
    for (let c = 0; c < cols; c++) {
      const gA = ctxA.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      gA.addColorStop(0, accentHex);
      gA.addColorStop(0.5, baseHex);
      gA.addColorStop(1, accentHex);
      ctxA.fillStyle = gA;
      ctxA.fillRect(c * cw, 0, cw, size);

      const gB = ctxB.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      gB.addColorStop(0, '#3a3a3a');
      gB.addColorStop(0.5, '#f0f0f0');
      gB.addColorStop(1, '#3a3a3a');
      ctxB.fillStyle = gB;
      ctxB.fillRect(c * cw, 0, cw, size);
    }
    // Horizontal bamboo node rings
    for (let y = size / 4; y < size; y += size / 2) {
      ctxA.fillStyle = 'rgba(0,0,0,0.22)';
      ctxA.fillRect(0, y - 5, size, 10);
      ctxA.fillStyle = 'rgba(255,255,255,0.14)';
      ctxA.fillRect(0, y - 10, size, 4);
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, y - 6, size, 12);
    }
  } else if (patternName === 'imperial_checker') {
    const step = size / 4;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctxA.fillStyle = (r + c) % 2 === 0 ? baseHex : accentHex;
        ctxA.fillRect(c * step, r * step, step, step);
        ctxA.strokeStyle = 'rgba(255,240,190,0.22)';
        ctxA.lineWidth = 3;
        ctxA.strokeRect(c * step + 4, r * step + 4, step - 8, step - 8);
        ctxB.fillStyle = (r + c) % 2 === 0 ? '#e0e0e0' : '#a8a8a8';
        ctxB.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
      }
    }
  } else {
    // Traditional subtle fluted ceramic glaze ribs
    const ribs = 6;
    const rw = size / ribs;
    for (let i = 0; i < ribs; i++) {
      const gA = ctxA.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
      gA.addColorStop(0, accentHex);
      gA.addColorStop(0.5, baseHex);
      gA.addColorStop(1, accentHex);
      ctxA.fillStyle = gA;
      ctxA.fillRect(i * rw, 0, rw, size);

      const gB = ctxB.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
      gB.addColorStop(0, '#505050');
      gB.addColorStop(0.5, '#e8e8e8');
      gB.addColorStop(1, '#505050');
      ctxB.fillStyle = gB;
      ctxB.fillRect(i * rw, 0, rw, size);
    }
    // Faint horizontal overlap line
    ctxA.fillStyle = 'rgba(0,0,0,0.16)';
    ctxA.fillRect(0, size * 0.5 - 2, size, 4);
    ctxB.fillStyle = '#383838';
    ctxB.fillRect(0, size * 0.5 - 3, size, 6);
  }
  return { cAlbedo, cBump };
}

function createLotusMedallionTextures(baseHex = '#d89a2a', accentHex = '#9e6c16', size = 256) {
  const cAlbedo = makeCanvas(size);
  const cBump = makeCanvas(size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.48;

  ctxA.fillStyle = accentHex;
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, size, size);

  // Outer raised rim
  ctxA.strokeStyle = baseHex;
  ctxA.lineWidth = 14;
  ctxA.beginPath();
  ctxA.arc(cx, cy, R * 0.88, 0, Math.PI * 2);
  ctxA.stroke();
  ctxB.strokeStyle = '#ffffff';
  ctxB.lineWidth = 14;
  ctxB.beginPath();
  ctxB.arc(cx, cy, R * 0.88, 0, Math.PI * 2);
  ctxB.stroke();

  // 12 outer pearl beads
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12;
    const bx = cx + Math.cos(a) * R * 0.72;
    const by = cy + Math.sin(a) * R * 0.72;
    ctxA.fillStyle = baseHex;
    ctxA.beginPath();
    ctxA.arc(bx, by, 7, 0, Math.PI * 2);
    ctxA.fill();
    ctxB.fillStyle = '#f0f0f0';
    ctxB.beginPath();
    ctxB.arc(bx, by, 7, 0, Math.PI * 2);
    ctxB.fill();
  }

  // 8 sculpted lotus petals
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    ctxA.save();
    ctxA.translate(cx, cy);
    ctxA.rotate(a);
    ctxA.fillStyle = baseHex;
    ctxA.beginPath();
    ctxA.ellipse(R * 0.36, 0, R * 0.22, R * 0.095, 0, 0, Math.PI * 2);
    ctxA.fill();
    ctxA.restore();

    ctxB.save();
    ctxB.translate(cx, cy);
    ctxB.rotate(a);
    ctxB.fillStyle = '#ffffff';
    ctxB.beginPath();
    ctxB.ellipse(R * 0.36, 0, R * 0.22, R * 0.095, 0, 0, Math.PI * 2);
    ctxB.fill();
    ctxB.restore();
  }

  // Center seed boss
  ctxA.fillStyle = baseHex;
  ctxA.beginPath();
  ctxA.arc(cx, cy, R * 0.16, 0, Math.PI * 2);
  ctxA.fill();
  ctxB.fillStyle = '#ffffff';
  ctxB.beginPath();
  ctxB.arc(cx, cy, R * 0.16, 0, Math.PI * 2);
  ctxB.fill();
  return { cAlbedo, cBump };
}

function createMitsudomoeMedallionTextures(baseHex = '#6d7682', accentHex = '#2a2f35', size = 256) {
  const cAlbedo = makeCanvas(size);
  const cBump = makeCanvas(size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.48;

  ctxA.fillStyle = accentHex;
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#383838';
  ctxB.fillRect(0, 0, size, size);

  // Outer sculpted rim
  ctxA.strokeStyle = baseHex;
  ctxA.lineWidth = 18;
  ctxA.beginPath();
  ctxA.arc(cx, cy, R * 0.88, 0, Math.PI * 2);
  ctxA.stroke();
  ctxB.strokeStyle = '#ffffff';
  ctxB.lineWidth = 18;
  ctxB.beginPath();
  ctxB.arc(cx, cy, R * 0.88, 0, Math.PI * 2);
  ctxB.stroke();

  // Inner bead ring (16 raised pearl beads matching Photo 1)
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16;
    const bx = cx + Math.cos(a) * R * 0.70;
    const by = cy + Math.sin(a) * R * 0.70;
    ctxA.fillStyle = baseHex;
    ctxA.beginPath();
    ctxA.arc(bx, by, 6.2, 0, Math.PI * 2);
    ctxA.fill();
    ctxB.fillStyle = '#f2f2f2';
    ctxB.beginPath();
    ctxB.arc(bx, by, 6.2, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Thin inner ring framing the mitsudomoe
  ctxA.strokeStyle = baseHex;
  ctxA.lineWidth = 5;
  ctxA.beginPath();
  ctxA.arc(cx, cy, R * 0.54, 0, Math.PI * 2);
  ctxA.stroke();
  ctxB.strokeStyle = '#e0e0e0';
  ctxB.lineWidth = 5;
  ctxB.beginPath();
  ctxB.arc(cx, cy, R * 0.54, 0, Math.PI * 2);
  ctxB.stroke();

  // Classic 3-comma mitsudomoe swirl
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * 2 * i) / 3;
    ctxA.save();
    ctxA.translate(cx, cy);
    ctxA.rotate(a);
    ctxA.fillStyle = baseHex;
    ctxA.beginPath();
    ctxA.arc(R * 0.24, 0, R * 0.17, 0, Math.PI * 2);
    ctxA.fill();
    ctxA.lineWidth = R * 0.16;
    ctxA.strokeStyle = baseHex;
    ctxA.lineCap = 'round';
    ctxA.beginPath();
    ctxA.arc(0, 0, R * 0.24, 0, Math.PI * 0.58);
    ctxA.stroke();
    ctxA.restore();

    ctxB.save();
    ctxB.translate(cx, cy);
    ctxB.rotate(a);
    ctxB.fillStyle = '#ffffff';
    ctxB.beginPath();
    ctxB.arc(R * 0.24, 0, R * 0.17, 0, Math.PI * 2);
    ctxB.fill();
    ctxB.lineWidth = R * 0.16;
    ctxB.strokeStyle = '#ffffff';
    ctxB.lineCap = 'round';
    ctxB.beginPath();
    ctxB.arc(0, 0, R * 0.24, 0, Math.PI * 0.58);
    ctxB.stroke();
    ctxB.restore();
  }

  return { cAlbedo, cBump };
}

function createRidgeTileTextures(baseHex, darkHex, size = 256) {
  const cAlbedo = makeCanvas(size, size);
  const cBump = makeCanvas(size, size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');

  // Base glazed ceramic tone
  ctxA.fillStyle = baseHex;
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#8a8a8a';
  ctxB.fillRect(0, 0, size, size);

  // Subtle horizontal ceramic glaze gradient bands
  const g = ctxA.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.18, 'rgba(0,0,0,0.12)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.10)');
  g.addColorStop(0.82, 'rgba(0,0,0,0.16)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.22)');
  ctxA.fillStyle = g;
  ctxA.fillRect(0, 0, size, size);

  // Crisp vertical ceramic ridge-block mortar seams (4 blocks per tile)
  const blocks = 4;
  const bw = size / blocks;
  for (let i = 0; i < blocks; i++) {
    const x = i * bw;
    ctxA.fillStyle = darkHex;
    ctxA.globalAlpha = 0.55;
    ctxA.fillRect(x, 0, 3, size);
    ctxA.globalAlpha = 1.0;

    ctxA.fillStyle = 'rgba(255,255,255,0.16)';
    ctxA.fillRect(x + 3, 0, 2, size);

    ctxB.fillStyle = '#262626';
    ctxB.fillRect(x, 0, 4, size);
    ctxB.fillStyle = '#d4d4d4';
    ctxB.fillRect(x + 4, 0, 3, size);

    // Subtle carved lotus/cloud relief diamond medallion inside each ridge block
    const cx = x + bw * 0.5;
    const cy = size * 0.5;
    const rw = bw * 0.30;
    const rh = size * 0.16;
    ctxA.strokeStyle = darkHex;
    ctxA.lineWidth = 2.5;
    ctxA.globalAlpha = 0.42;
    ctxA.beginPath();
    ctxA.moveTo(cx, cy - rh);
    ctxA.lineTo(cx + rw, cy);
    ctxA.lineTo(cx, cy + rh);
    ctxA.lineTo(cx - rw, cy);
    ctxA.closePath();
    ctxA.stroke();
    ctxA.globalAlpha = 1.0;

    ctxB.strokeStyle = '#ececec';
    ctxB.lineWidth = 4;
    ctxB.beginPath();
    ctxB.moveTo(cx, cy - rh);
    ctxB.lineTo(cx + rw, cy);
    ctxB.lineTo(cx, cy + rh);
    ctxB.lineTo(cx - rw, cy);
    ctxB.closePath();
    ctxB.stroke();
  }

  // Raised horizontal bead moldings along top & bottom edges
  for (const frac of [0.14, 0.24, 0.76, 0.86]) {
    const y = Math.round(size * frac);
    ctxA.fillStyle = darkHex;
    ctxA.globalAlpha = 0.48;
    ctxA.fillRect(0, y - 3, size, 3);
    ctxA.globalAlpha = 1.0;
    ctxA.fillStyle = 'rgba(255,255,255,0.22)';
    ctxA.fillRect(0, y, size, 4);

    ctxB.fillStyle = '#383838';
    ctxB.fillRect(0, y - 3, size, 3);
    ctxB.fillStyle = '#f0f0f0';
    ctxB.fillRect(0, y, size, 5);
  }

  // Fine micro-grain speckle for natural ceramic patina
  for (let i = 0; i < 650; i++) {
    const px = hash2D(i, 1, 311) * size;
    const py = hash2D(i, 2, 311) * size;
    ctxA.fillStyle = hash2D(i, 3, 311) > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctxA.fillRect(px, py, 2, 2);
  }

  return { cAlbedo, cBump };
}

export function createMaterialLibrary(weathering = 0.4, shojiEmission = 1.0, tilePattern = 'traditional') {
  const textures = [];
  const track = (t) => {
    textures.push(t);
    return t;
  };

  // Vermilion shrine lacquer over fine solid timber grain (vertical & horizontal variants)
  const verm = createWoodTextures([138, 22, 16], [192, 42, 26], 256, 11, true);
  const vermMap = track(configureTexture(verm.cAlbedo, { repeatX: 1.4, repeatY: 1.4 }));
  const vermBump = track(configureTexture(verm.cBump, { repeatX: 1.4, repeatY: 1.4, isColor: false }));
  const vermMapH = track(configureTexture(verm.cAlbedo, { repeatX: 1.4, repeatY: 1.4, rotate90: true }));
  const vermBumpH = track(configureTexture(verm.cBump, { repeatX: 1.4, repeatY: 1.4, isColor: false, rotate90: true }));

  // Natural hinoki cedar
  const hinoki = createWoodTextures([88, 52, 32], [148, 96, 60], 256, 17, false);
  const hinokiMap = track(configureTexture(hinoki.cAlbedo, { repeatX: 1.5, repeatY: 1.5 }));
  const hinokiBump = track(configureTexture(hinoki.cBump, { repeatX: 1.5, repeatY: 1.5, isColor: false }));

  // Dark aged timber
  const darkW = createWoodTextures([34, 23, 17], [68, 46, 32], 256, 23, false);
  const darkMap = track(configureTexture(darkW.cAlbedo, { repeatX: 1.5, repeatY: 1.5 }));
  const darkBump = track(configureTexture(darkW.cBump, { repeatX: 1.5, repeatY: 1.5, isColor: false }));

  // Charcoal-ebony black lacquer
  const blkW = createWoodTextures([26, 24, 23], [52, 46, 44], 256, 29, true);
  const blkMap = track(configureTexture(blkW.cAlbedo, { repeatX: 1.2, repeatY: 1.2 }));
  const blkBump = track(configureTexture(blkW.cBump, { repeatX: 1.2, repeatY: 1.2, isColor: false }));

  // Shikkui plaster
  const plaster = createStoneTextures([178, 168, 150], [216, 206, 188], 256, 41, false);
  const plasterMap = track(configureTexture(plaster.cAlbedo, { repeatX: 1.2, repeatY: 1.2 }));
  const plasterBump = track(configureTexture(plaster.cBump, { repeatX: 1.2, repeatY: 1.2, isColor: false }));

  // Marble & Granite
  const marble = createStoneTextures([192, 182, 166], [234, 226, 210], 256, 53, true);
  const marbleMap = track(configureTexture(marble.cAlbedo, { repeatX: 0.65, repeatY: 0.65 }));
  const marbleBump = track(configureTexture(marble.cBump, { repeatX: 0.65, repeatY: 0.65, isColor: false }));

  const granite = createStoneTextures([92, 90, 84], [148, 144, 134], 256, 61, false);
  const graniteMap = track(configureTexture(granite.cAlbedo, { repeatX: 1.0, repeatY: 1.0 }));
  const graniteBump = track(configureTexture(granite.cBump, { repeatX: 1.0, repeatY: 1.0, isColor: false }));

  // Courtyard gravel
  const gravel = createGravelTextures(512, 99);
  const gravelMap = track(configureTexture(gravel.cAlbedo, { repeatX: 38, repeatY: 38 }));
  const gravelBump = track(configureTexture(gravel.cBump, { repeatX: 38, repeatY: 38, isColor: false }));

  // Braided straw shimenawa
  const straw = createWoodTextures([122, 92, 46], [196, 156, 86], 256, 73, false);
  const strawMap = track(configureTexture(straw.cAlbedo, { repeatX: 3.0, repeatY: 2.0 }));
  const strawBump = track(configureTexture(straw.cBump, { repeatX: 3.0, repeatY: 2.0, isColor: false }));

  const mats = {
    wood_vermilion: new THREE.MeshPhysicalMaterial({
      map: vermMap,
      bumpMap: vermBump,
      bumpScale: 0.014,
      roughness: 0.36 + weathering * 0.14,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
    }),
    wood_vermilion_h: new THREE.MeshPhysicalMaterial({
      map: vermMapH,
      bumpMap: vermBumpH,
      bumpScale: 0.014,
      roughness: 0.36 + weathering * 0.14,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
    }),
    wood_hinoki: new THREE.MeshStandardMaterial({
      map: hinokiMap,
      bumpMap: hinokiBump,
      bumpScale: 0.025,
      roughness: 0.68 + weathering * 0.12,
      metalness: 0.02,
    }),
    wood_dark_timber: new THREE.MeshStandardMaterial({
      map: darkMap,
      bumpMap: darkBump,
      bumpScale: 0.022,
      roughness: 0.64 + weathering * 0.12,
      metalness: 0.02,
    }),
    wood_black_lacquer: new THREE.MeshPhysicalMaterial({
      map: blkMap,
      bumpMap: blkBump,
      bumpScale: 0.012,
      roughness: 0.34 + weathering * 0.12,
      metalness: 0.08,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
    }),
    wood_painted_teal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d5b4a'),
      bumpMap: vermBump,
      bumpScale: 0.01,
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.2,
      clearcoatRoughness: 0.3,
    }),
    // Patterned roof tiles & embossed lotus eave medallions
    tile_ibushi: (() => {
      const tp = createTilePatternTextures(tilePattern, '#545b64', '#2e3338', 256);
      const map = track(configureTexture(tp.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(tp.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.038,
        roughness: 0.42,
        metalness: 0.24,
        clearcoat: 0.28,
        clearcoatRoughness: 0.26,
      });
    })(),
    tile_glazed_gold: (() => {
      const tp = createTilePatternTextures(tilePattern, '#e2a830', '#9e6814', 256);
      const map = track(configureTexture(tp.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(tp.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.032,
        roughness: 0.20,
        metalness: 0.12,
        clearcoat: 0.85,
        clearcoatRoughness: 0.10,
      });
    })(),
    tile_glazed_jade: (() => {
      const tp = createTilePatternTextures(tilePattern, '#24805f', '#104a36', 256);
      const map = track(configureTexture(tp.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(tp.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.032,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.82,
        clearcoatRoughness: 0.12,
      });
    })(),
    tile_endcap_ibushi: (() => {
      const lm = createMitsudomoeMedallionTextures('#727b87', '#272c32', 256);
      const map = track(configureTexture(lm.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(lm.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.048, roughness: 0.40, metalness: 0.28, clearcoat: 0.3 });
    })(),
    tile_endcap_gold: (() => {
      const lm = createLotusMedallionTextures('#f0bd42', '#9e6814', 256);
      const map = track(configureTexture(lm.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(lm.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.042, roughness: 0.20, metalness: 0.18, clearcoat: 0.85 });
    })(),
    tile_endcap_jade: (() => {
      const lm = createLotusMedallionTextures('#32a079', '#104a36', 256);
      const map = track(configureTexture(lm.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(lm.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.042, roughness: 0.22, metalness: 0.14, clearcoat: 0.82 });
    })(),
    tile_ridge_gold: (() => {
      const rt = createRidgeTileTextures('#dda22b', '#87570d', 256);
      const map = track(configureTexture(rt.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(rt.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.042, roughness: 0.24, metalness: 0.14, clearcoat: 0.82, clearcoatRoughness: 0.12 });
    })(),
    tile_ridge_jade: (() => {
      const rt = createRidgeTileTextures('#217859', '#0e412f', 256);
      const map = track(configureTexture(rt.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(rt.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.042, roughness: 0.25, metalness: 0.10, clearcoat: 0.78, clearcoatRoughness: 0.14 });
    })(),
    tile_ridge_ibushi: (() => {
      const rt = createRidgeTileTextures('#565d66', '#23272c', 256);
      const map = track(configureTexture(rt.cAlbedo, { repeatX: 1, repeatY: 1 }));
      const bump = track(configureTexture(rt.cBump, { repeatX: 1, repeatY: 1, isColor: false }));
      return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.045, roughness: 0.42, metalness: 0.26, clearcoat: 0.30, clearcoatRoughness: 0.28 });
    })(),
    plaster_shikkui: new THREE.MeshStandardMaterial({
      map: plasterMap,
      bumpMap: plasterBump,
      bumpScale: 0.024,
      roughness: 0.86,
      metalness: 0.0,
    }),
    stone_ishigaki: new THREE.MeshStandardMaterial({
      map: graniteMap,
      bumpMap: graniteBump,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.02,
    }),
    stone_marble: new THREE.MeshStandardMaterial({
      map: marbleMap,
      bumpMap: marbleBump,
      bumpScale: 0.022,
      roughness: 0.56,
      metalness: 0.02,
    }),
    stone_granite: new THREE.MeshStandardMaterial({
      map: graniteMap,
      bumpMap: graniteBump,
      bumpScale: 0.045,
      color: new THREE.Color('#b6b2a8'),
      roughness: 0.82,
      metalness: 0.02,
    }),
    shoji_paper: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7eed6'),
      emissive: new THREE.Color('#ffaa55'),
      emissiveIntensity: shojiEmission * 0.65,
      roughness: 0.80,
      metalness: 0.0,
    }),
    metal_bronze_patina: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a4630'),
      roughness: 0.36,
      metalness: 0.84,
    }),
    metal_gold_leaf: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e8b83a'),
      roughness: 0.22,
      metalness: 0.92,
    }),
    straw_shimenawa: new THREE.MeshStandardMaterial({
      map: strawMap,
      bumpMap: strawBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0.0,
    }),
    paper_shide: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f5f1e8'),
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    ground_gravel: new THREE.MeshStandardMaterial({
      map: gravelMap,
      bumpMap: gravelBump,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.0,
    }),
  };

  mats.__textures = textures;
  return mats;
}

export function disposeMaterialLibrary(mats) {
  if (!mats) return;
  if (Array.isArray(mats.__textures)) {
    for (const t of mats.__textures) {
      t.dispose();
    }
  }
  for (const [k, m] of Object.entries(mats)) {
    if (k !== '__textures' && m && typeof m.dispose === 'function') {
      m.dispose();
    }
  }
}
