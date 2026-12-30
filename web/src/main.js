import { exportGroupToGLB, saveCanvasPNG } from './exporter.js';
import { BLOCK_CATEGORIES, BLOCK_CATALOG, BLOCK_MAP } from './kitbash/blocks.js';
import { BLUEPRINT_META, BLUEPRINTS } from './kitbash/blueprints.js';
import { KitbashController } from './kitbash/controller.js';
import { createMaterialLibrary, disposeMaterialLibrary } from './materials.js';
import { createStudioScene } from './scene.js';
import { getStyle } from './styles.js';

const canvas = document.getElementById('viewport-canvas');
const studio = createStudioScene(canvas);

const el = {
  statBlocks: document.getElementById('stat-blocks'),
  statTris: document.getElementById('stat-tris'),
  statObjects: document.getElementById('stat-objects'),
  toolPlace: document.getElementById('tool-place'),
  toolSelect: document.getElementById('tool-select'),
  toolErase: document.getElementById('tool-erase'),
  toolRotate: document.getElementById('tool-rotate'),
  toolUndo: document.getElementById('tool-undo'),
  toolRedo: document.getElementById('tool-redo'),
  toolGrid: document.getElementById('tool-grid'),
  toolAutoRoof: document.getElementById('tool-auto-roof'),
  btnLevelDown: document.getElementById('btn-level-down'),
  valLevel: document.getElementById('val-level'),
  btnLevelUp: document.getElementById('btn-level-up'),
  paletteTabs: document.getElementById('palette-tabs'),
  paletteList: document.getElementById('palette-list'),
  blueprint: document.getElementById('select-blueprint'),
  btnClearAll: document.getElementById('btn-clear-all'),
  selectedPanel: document.getElementById('selected-panel'),
  selectedName: document.getElementById('selected-name'),
  btnSelRotate: document.getElementById('btn-sel-rotate'),
  btnSelDelete: document.getElementById('btn-sel-delete'),
  style: document.getElementById('select-style'),
  tilePattern: document.getElementById('select-tile-pattern'),
  tiles: document.getElementById('range-tiles'),
  valTiles: document.getElementById('val-tiles'),
  lighting: document.getElementById('select-lighting'),
  layerFoundation: document.getElementById('layer-foundation'),
  layerStructure: document.getElementById('layer-structure'),
  layerRoof: document.getElementById('layer-roof'),
  layerProps: document.getElementById('layer-props'),
  btnExport: document.getElementById('btn-export-glb'),
  btnSaveJson: document.getElementById('btn-save-json'),
  btnLoadJson: document.getElementById('btn-load-json'),
  inputLoadJson: document.getElementById('input-load-json'),
  btnPng: document.getElementById('btn-save-png'),
  inspector: document.getElementById('inspector'),
  btnToggle: document.getElementById('btn-toggle-panel'),
  btnOpen: document.getElementById('btn-open-panel'),
  camHero: document.getElementById('cam-hero'),
  camDetail: document.getElementById('cam-detail'),
  camTop: document.getElementById('cam-top'),
  camOrbit: document.getElementById('cam-orbit'),
  toast: document.getElementById('status-toast'),
};

let currentMats = null;
let activeCategory = 'structure';
let toastTimer = null;

function showToast(msg, ms = 2200) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), ms);
}

const controller = new KitbashController({
  scene: studio.scene,
  camera: studio.camera,
  canvas,
  onToast: showToast,
  onChange: () => syncUIState(),
  onSelect: (entry) => {
    if (!entry) {
      el.selectedPanel.classList.add('hidden');
      return;
    }
    const meta = BLOCK_MAP[entry.type];
    el.selectedName.textContent = `${meta ? meta.name : entry.type} (${entry.gx}, ${entry.gz} · L${entry.level + 1})`;
    el.selectedPanel.classList.remove('hidden');
  },
});

function refreshMaterials(rebuild = true) {
  const styleName = el.style.value;
  const style = getStyle(styleName);
  const tilePattern = el.tilePattern.value;
  const tileDensity = parseFloat(el.tiles.value);
  el.valTiles.textContent = tileDensity.toFixed(2);

  if (currentMats) disposeMaterialLibrary(currentMats);
  currentMats = createMaterialLibrary(style.weathering, style.shojiEmission, tilePattern);
  studio.ground.material = currentMats.ground_gravel;

  controller.setStyleContext({
    style,
    mats: currentMats,
    tilePattern,
    tileDensity,
    pillarSegments: 32,
  });
  if (rebuild) controller.rebuildAllMeshes();
}

function renderPalette() {
  el.paletteTabs.innerHTML = '';
  for (const cat of BLOCK_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tab-btn${cat.id === activeCategory ? ' active' : ''}`;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      activeCategory = cat.id;
      renderPalette();
    });
    el.paletteTabs.appendChild(btn);
  }

  el.paletteList.innerHTML = '';
  const items = BLOCK_CATALOG.filter((b) => b.category === activeCategory);
  for (const item of items) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `block-card${controller.activeBlockType === item.id ? ' active' : ''}`;
    card.innerHTML = `
      <div class="block-card-top">
        <span class="block-name">${item.name}</span>
        <span class="block-badge${item.slotType === 'edge' ? ' edge' : ''}">${item.slotType}</span>
      </div>
      <div class="block-hint">${item.hint}</div>
    `;
    card.addEventListener('click', () => {
      controller.setActiveBlock(item.id);
      if (controller.mode !== 'place') controller.setMode('place');
      renderPalette();
    });
    el.paletteList.appendChild(card);
  }
}

function syncUIState() {
  const stats = controller.getStats();
  el.statBlocks.textContent = `${stats.blocks} blocks`;
  el.statTris.textContent = `${stats.tris.toLocaleString()} tris`;
  el.statObjects.textContent = `${stats.meshes.toLocaleString()} meshes`;

  el.toolPlace.classList.toggle('active', controller.mode === 'place');
  el.toolSelect.classList.toggle('active', controller.mode === 'select');
  el.toolErase.classList.toggle('active', controller.mode === 'erase');
  el.toolGrid.classList.toggle('active', controller.gridHelper.visible);
  el.valLevel.textContent = `Floor ${controller.activeLevel + 1}`;
}

function getBlueprintCam() {
  const meta = BLUEPRINT_META.find((m) => m.id === el.blueprint.value) || BLUEPRINT_META[0];
  return {
    hero: meta.camHero,
    detail: meta.camDetail,
    top: { pos: [0, 24, 15], target: [0, 1.5, 0] },
  };
}

function setActiveCamBtn(btn) {
  [el.camHero, el.camDetail, el.camTop].forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function loadBlueprint(id, moveCam = true) {
  const fn = BLUEPRINTS[id];
  if (!fn) return;
  controller.loadEntries(fn(), false);
  if (moveCam) {
    const cam = getBlueprintCam().hero;
    studio.setCameraPreset(cam.pos, cam.target);
    setActiveCamBtn(el.camHero);
  }
  showToast(`Loaded ${id.replace('_', ' ')} blueprint`);
}

// Tool dock events
el.toolPlace.addEventListener('click', () => controller.setMode('place'));
el.toolSelect.addEventListener('click', () => controller.setMode('select'));
el.toolErase.addEventListener('click', () => controller.setMode('erase'));
el.toolRotate.addEventListener('click', () => controller.rotateAction());
el.toolUndo.addEventListener('click', () => controller.undo());
el.toolRedo.addEventListener('click', () => controller.redo());
el.toolGrid.addEventListener('click', () => controller.toggleGrid());
el.toolAutoRoof.addEventListener('click', () => controller.autoRoofAll());

el.btnLevelDown.addEventListener('click', () => controller.stepLevel(-1));
el.btnLevelUp.addEventListener('click', () => controller.stepLevel(1));
el.blueprint.addEventListener('change', () => loadBlueprint(el.blueprint.value, true));
el.btnClearAll.addEventListener('click', () => {
  controller.clearAll(true);
  showToast('Cleared all blocks (Ctrl+Z to undo)');
});
el.btnSelRotate.addEventListener('click', () => controller.rotateAction());
el.btnSelDelete.addEventListener('click', () => controller.deleteSelected());

// Style & material events
el.style.addEventListener('change', () => refreshMaterials(true));
el.tilePattern.addEventListener('change', () => refreshMaterials(true));
el.tiles.addEventListener('change', () => refreshMaterials(true));
el.tiles.addEventListener('input', () => {
  el.valTiles.textContent = parseFloat(el.tiles.value).toFixed(2);
});
el.lighting.addEventListener('change', () => studio.applyLighting(el.lighting.value));

// Layer visibility toggles
el.layerFoundation.addEventListener('change', () => controller.setLayerVisibility('foundation', el.layerFoundation.checked));
el.layerStructure.addEventListener('change', () => controller.setLayerVisibility('structure', el.layerStructure.checked));
el.layerRoof.addEventListener('change', () => controller.setLayerVisibility('roof', el.layerRoof.checked));
el.layerProps.addEventListener('change', () => controller.setLayerVisibility('props', el.layerProps.checked));

// Export / JSON / Snapshot
el.btnExport.addEventListener('click', async () => {
  try {
    showToast('Exporting modular .GLB...');
    await exportGroupToGLB(controller.root, `kitbash_${el.blueprint.value}.glb`);
    showToast('Saved .GLB model');
  } catch (err) {
    console.error(err);
    showToast('Export failed — see console');
  }
});

el.btnSaveJson.addEventListener('click', () => {
  const payload = JSON.stringify({
    version: 1,
    style: el.style.value,
    tilePattern: el.tilePattern.value,
    blocks: controller.serialize(),
  }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kitbash_${el.blueprint.value}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Saved blueprint .JSON');
});

el.btnLoadJson.addEventListener('click', () => el.inputLoadJson.click());
el.inputLoadJson.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.style) el.style.value = data.style;
    if (data.tilePattern) el.tilePattern.value = data.tilePattern;
    refreshMaterials(false);
    controller.loadEntries(Array.isArray(data.blocks) ? data.blocks : [], true);
    showToast('Loaded blueprint .JSON');
  } catch (err) {
    console.error(err);
    showToast('Invalid JSON blueprint');
  }
  el.inputLoadJson.value = '';
});

el.btnPng.addEventListener('click', () => {
  saveCanvasPNG(studio.renderer, `kitbash_${el.blueprint.value}.png`);
  showToast('Saved PNG snapshot');
});

// Inspector collapse
el.btnToggle.addEventListener('click', () => {
  el.inspector.classList.add('collapsed');
  el.btnOpen.classList.remove('hidden');
});
el.btnOpen.addEventListener('click', () => {
  el.inspector.classList.remove('collapsed');
  el.btnOpen.classList.add('hidden');
});

// Camera presets
el.camHero.addEventListener('click', () => {
  const p = getBlueprintCam().hero;
  studio.setCameraPreset(p.pos, p.target);
  setActiveCamBtn(el.camHero);
});
el.camDetail.addEventListener('click', () => {
  const p = getBlueprintCam().detail;
  studio.setCameraPreset(p.pos, p.target);
  setActiveCamBtn(el.camDetail);
});
el.camTop.addEventListener('click', () => {
  const p = getBlueprintCam().top;
  studio.setCameraPreset(p.pos, p.target);
  setActiveCamBtn(el.camTop);
});
el.camOrbit.addEventListener('click', () => {
  studio.controls.autoRotate = !studio.controls.autoRotate;
  studio.controls.autoRotateSpeed = 0.85;
  el.camOrbit.classList.toggle('active', studio.controls.autoRotate);
});

// Initial bootstrap
refreshMaterials(false);
renderPalette();
loadBlueprint('temple_hall', true);

let prev = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  studio.update(dt);
}
requestAnimationFrame(animate);
