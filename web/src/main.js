import { exportGroupToGLB, saveCanvasPNG } from './exporter.js';
import {
  generateCourtyard,
  generateGate,
  generatePagoda,
  generatePavilion,
  generateTempleHall,
} from './generators/archetypes.js';
import { disposeGroup } from './generators/utils.js';
import { createMaterialLibrary, disposeMaterialLibrary } from './materials.js';
import { createStudioScene } from './scene.js';
import { getStyle } from './styles.js';

const canvas = document.getElementById('viewport-canvas');
const studio = createStudioScene(canvas);

const el = {
  archetype: document.getElementById('select-archetype'),
  style: document.getElementById('select-style'),
  bays: document.getElementById('range-bays'),
  valBays: document.getElementById('val-bays'),
  doubleEave: document.getElementById('chk-double-eave'),
  tiers: document.getElementById('range-tiers'),
  valTiers: document.getElementById('val-tiers'),
  tilePattern: document.getElementById('select-tile-pattern'),
  tiles: document.getElementById('range-tiles'),
  valTiles: document.getElementById('val-tiles'),
  pillars: document.getElementById('range-pillars'),
  valPillars: document.getElementById('val-pillars'),
  seed: document.getElementById('input-seed'),
  btnRandom: document.getElementById('btn-random-seed'),
  lighting: document.getElementById('select-lighting'),
  btnExport: document.getElementById('btn-export-glb'),
  btnPng: document.getElementById('btn-save-png'),
  groupBays: document.getElementById('group-bays'),
  groupDoubleEave: document.getElementById('group-double-eave'),
  groupTiers: document.getElementById('group-tiers'),
  statTris: document.getElementById('stat-tris'),
  statObjects: document.getElementById('stat-objects'),
  inspector: document.getElementById('inspector'),
  btnToggle: document.getElementById('btn-toggle-panel'),
  btnOpen: document.getElementById('btn-open-panel'),
  camHero: document.getElementById('cam-hero'),
  camDetail: document.getElementById('cam-detail'),
  camTop: document.getElementById('cam-top'),
  camOrbit: document.getElementById('cam-orbit'),
  toast: document.getElementById('status-toast'),
};

let currentGroup = null;
let currentMats = null;
let currentMeta = { totalHeight: 8, radius: 10 };
let toastTimer = null;

function showToast(msg, ms = 2400) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), ms);
}

function syncConditionalControls() {
  const arch = el.archetype.value;
  const isHall = arch === 'temple_hall';
  const isPagoda = arch === 'pagoda';
  el.groupBays.classList.toggle('hidden', !isHall);
  el.groupDoubleEave.classList.toggle('hidden', !isHall);
  el.groupTiers.classList.toggle('hidden', !isPagoda);
}

function countSceneStats(root) {
  let tris = 0;
  let meshes = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    meshes += 1;
    const count = obj.geometry.index
      ? obj.geometry.index.count / 3
      : obj.geometry.attributes.position
        ? obj.geometry.attributes.position.count / 3
        : 0;
    const mult = obj.isInstancedMesh ? obj.count : 1;
    tris += count * mult;
  });
  return { tris: Math.round(tris), meshes };
}

function getCameraPresets() {
  const arch = el.archetype.value;
  const h = currentMeta.totalHeight;
  const r = currentMeta.radius;
  if (arch === 'gate') {
    return {
      hero: { pos: [4.6, 2.5, 13.6], target: [0, 3.2, -0.4] },
      detail: { pos: [2.6, 4.9, 6.2], target: [0, 5.0, 0] },
      top: { pos: [0, 22, 16], target: [0, 1.5, -1] },
    };
  }
  if (arch === 'pagoda') {
    return {
      hero: { pos: [14.5, h * 0.42, 22.0], target: [0, h * 0.46, 0] },
      detail: { pos: [5.4, 4.8, 7.6], target: [0.5, 4.8, 0] },
      top: { pos: [12, h * 1.15, 16], target: [0, h * 0.42, 0] },
    };
  }
  if (arch === 'courtyard') {
    return {
      hero: { pos: [17.5, 10.5, 29.0], target: [0, 3.4, 1.2] },
      detail: { pos: [6.0, 4.2, 14.8], target: [0, 3.4, -2.5] },
      top: { pos: [0, 36, 22], target: [0, 1.0, 0] },
    };
  }
  if (arch === 'pavilion') {
    return {
      hero: { pos: [9.5, 4.6, 13.2], target: [0, 3.2, 0] },
      detail: { pos: [4.2, 3.4, 6.4], target: [0, 3.6, 0] },
      top: { pos: [0, 15, 11], target: [0, 2.0, 0] },
    };
  }
  // temple_hall
  return {
    hero: { pos: [16.0, h * 0.62, 21.5], target: [0, h * 0.42, 0] },
    detail: { pos: [8.0, 3.2, 10.6], target: [0.8, 2.7, 1.8] },
    top: { pos: [0, r * 2.1, r * 1.35], target: [0, 2.2, 0] },
  };
}

function setActiveCamBtn(btn) {
  [el.camHero, el.camDetail, el.camTop].forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function rebuildArchitecture(resetCamera = true) {
  syncConditionalControls();

  if (currentGroup) {
    studio.scene.remove(currentGroup);
    disposeGroup(currentGroup);
  }
  if (currentMats) {
    disposeMaterialLibrary(currentMats);
  }

  const arch = el.archetype.value;
  const styleName = el.style.value;
  const style = getStyle(styleName);
  const tilePattern = el.tilePattern.value;
  const tileDensity = parseFloat(el.tiles.value);
  const pillarSegments = parseInt(el.pillars.value, 10);
  const seed = parseInt(el.seed.value, 10) || 42;
  const baysX = parseInt(el.bays.value, 10);
  const tiers = parseInt(el.tiers.value, 10);
  const doubleEave = el.doubleEave.checked;

  el.valBays.textContent = `${baysX} × 3`;
  el.valTiers.textContent = `${tiers}`;
  el.valTiles.textContent = tileDensity.toFixed(2);
  el.valPillars.textContent = `${pillarSegments}`;

  currentMats = createMaterialLibrary(style.weathering, style.shojiEmission, tilePattern);
  studio.ground.material = currentMats.ground_gravel;

  let built;
  if (arch === 'pagoda') {
    built = generatePagoda({ styleName, tiers, tileDensity, tilePattern, pillarSegments, seed, mats: currentMats });
  } else if (arch === 'gate') {
    built = generateGate({ styleName, tileDensity, tilePattern, pillarSegments, seed, shrineApproach: true, mats: currentMats });
  } else if (arch === 'pavilion') {
    built = generatePavilion({ styleName, tileDensity, tilePattern, pillarSegments, seed, mats: currentMats });
  } else if (arch === 'courtyard') {
    built = generateCourtyard({ styleName, tileDensity, tilePattern, pillarSegments, seed, mats: currentMats });
  } else {
    built = generateTempleHall({ styleName, baysX, baysZ: 3, doubleEave, tileDensity, tilePattern, pillarSegments, seed, mats: currentMats });
  }

  currentGroup = built.group;
  currentMeta = { totalHeight: built.totalHeight, radius: built.radius };
  studio.scene.add(currentGroup);

  const stats = countSceneStats(currentGroup);
  el.statTris.textContent = `${stats.tris.toLocaleString()} tris`;
  el.statObjects.textContent = `${stats.meshes.toLocaleString()} meshes`;

  if (resetCamera) {
    const preset = getCameraPresets().hero;
    studio.setCameraPreset(preset.pos, preset.target);
    setActiveCamBtn(el.camHero);
  }
}

// Event listeners
el.archetype.addEventListener('change', () => {
  if (el.archetype.value === 'gate' && el.style.value === 'chinese') {
    el.style.value = 'japanese_shrine';
  }
  rebuildArchitecture(true);
});
el.style.addEventListener('change', () => rebuildArchitecture(false));
el.tilePattern.addEventListener('change', () => rebuildArchitecture(false));
el.bays.addEventListener('input', () => rebuildArchitecture(false));
el.doubleEave.addEventListener('change', () => rebuildArchitecture(false));
el.tiers.addEventListener('input', () => rebuildArchitecture(false));
el.tiles.addEventListener('input', () => rebuildArchitecture(false));
el.pillars.addEventListener('input', () => rebuildArchitecture(false));
el.seed.addEventListener('change', () => rebuildArchitecture(false));
el.btnRandom.addEventListener('click', () => {
  el.seed.value = String(Math.floor(Math.random() * 9000) + 100);
  rebuildArchitecture(false);
});
el.lighting.addEventListener('change', () => {
  studio.applyLighting(el.lighting.value);
});

el.btnExport.addEventListener('click', async () => {
  if (!currentGroup) return;
  try {
    showToast('Exporting binary .GLB...');
    await exportGroupToGLB(currentGroup, `${el.archetype.value}_${el.style.value}.glb`);
    showToast('Saved .GLB model');
  } catch (err) {
    console.error(err);
    showToast('Export failed — see console');
  }
});

el.btnPng.addEventListener('click', () => {
  saveCanvasPNG(studio.renderer, `${el.archetype.value}_${el.style.value}.png`);
  showToast('Saved PNG snapshot');
});

el.btnToggle.addEventListener('click', () => {
  el.inspector.classList.add('collapsed');
  el.btnOpen.classList.remove('hidden');
});
el.btnOpen.addEventListener('click', () => {
  el.inspector.classList.remove('collapsed');
  el.btnOpen.classList.add('hidden');
});

el.camHero.addEventListener('click', () => {
  const p = getCameraPresets().hero;
  studio.setCameraPreset(p.pos, p.target);
  setActiveCamBtn(el.camHero);
});
el.camDetail.addEventListener('click', () => {
  const p = getCameraPresets().detail;
  studio.setCameraPreset(p.pos, p.target);
  setActiveCamBtn(el.camDetail);
});
el.camTop.addEventListener('click', () => {
  const p = getCameraPresets().top;
  studio.setCameraPreset(p.pos, p.target);
  setActiveCamBtn(el.camTop);
});
el.camOrbit.addEventListener('click', () => {
  studio.controls.autoRotate = !studio.controls.autoRotate;
  studio.controls.autoRotateSpeed = 0.85;
  el.camOrbit.classList.toggle('active', studio.controls.autoRotate);
});

// Initial build & render loop
rebuildArchitecture(true);

let prev = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  studio.update(dt);
}
requestAnimationFrame(animate);
