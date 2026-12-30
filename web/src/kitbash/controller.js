import * as THREE from 'three';
import { disposeGroup } from '../generators/utils.js';
import { BLOCK_MAP, buildAutoRoofIsland, buildModularBlock } from './blocks.js';
import { cellToWorld, edgeToRotY, getLayerY, GRID_U, HALF_U, makeBlockKey, MAX_LEVEL, worldToCell, worldToEdge } from './grid.js';

const STRUCT_WALL_TYPES = new Set(['wall_solid', 'wall_window', 'wall_door', 'colonnade_open']);

export class KitbashController {
  constructor({ scene, camera, canvas, onChange, onSelect, onToast }) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.onChange = onChange || (() => {});
    this.onSelect = onSelect || (() => {});
    this.onToast = onToast || (() => {});

    this.root = new THREE.Group();
    this.root.name = 'KitbashAssembly';
    this.scene.add(this.root);

    this.roofIslandGroup = new THREE.Group();
    this.roofIslandGroup.name = 'AutoRoofIslands';
    this.root.add(this.roofIslandGroup);

    // Subtle ground snap grid aligned so block centers sit inside grid squares
    const gridCells = 18;
    this.gridHelper = new THREE.GridHelper(gridCells * GRID_U, gridCells, 0xd9a441, 0x5c5346);
    this.gridHelper.position.set(HALF_U, 0.015, HALF_U);
    if (Array.isArray(this.gridHelper.material)) {
      this.gridHelper.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.28;
      });
    } else {
      this.gridHelper.material.transparent = true;
      this.gridHelper.material.opacity = 0.28;
    }
    this.scene.add(this.gridHelper);

    this.ghostGroup = new THREE.Group();
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);
    this.ghostMatValid = new THREE.MeshBasicMaterial({ color: 0x38c97a, transparent: true, opacity: 0.34, depthWrite: false });
    this.ghostMatBlocked = new THREE.MeshBasicMaterial({ color: 0xe0483e, transparent: true, opacity: 0.36, depthWrite: false });

    this.selectionBox = null;
    this.blocks = new Map(); // uid -> entry
    this.slots = new Map(); // slotKey -> uid
    this.nextUid = 1;

    this.layerVisible = { foundation: true, structure: true, roof: true, props: true };
    this.mode = 'place'; // 'place' | 'select' | 'erase'
    this.activeBlockType = 'hall_core';
    this.activeLevel = 0;
    this.ghostRotSteps = 0;
    this.selectedUid = null;
    this.hoverState = null;

    this.undoStack = [];
    this.redoStack = [];
    this.styleCtx = null;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.downPos = { x: 0, y: 0, button: -1 };
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this._bindEvents();
  }

  setStyleContext(ctx) {
    this.styleCtx = ctx;
  }

  _bindEvents() {
    this._onPointerMove = (e) => this.handlePointerMove(e);
    this._onPointerDown = (e) => {
      this.downPos = { x: e.clientX, y: e.clientY, button: e.button };
    };
    this._onPointerUp = (e) => {
      if (this.downPos.button !== 0 || e.button !== 0) return;
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      if (dist > 5) return; // Orbit drag — ignore click!
      this.handleCanvasClick(e);
    };
    this._onPointerLeave = () => {
      this.ghostGroup.visible = false;
    };
    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        this.redo();
        return;
      }
      if (k === '1') this.setMode('place');
      else if (k === '2') this.setMode('select');
      else if (k === '3') this.setMode('erase');
      else if (k === 'r') this.rotateAction();
      else if (k === 'g') this.toggleGrid();
      else if (k === '[') this.stepLevel(-1);
      else if (k === ']') this.stepLevel(1);
      else if (k === 'delete' || k === 'backspace') this.deleteSelected();
    };

    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
    window.addEventListener('keydown', this._onKeyDown);
  }

  dispose() {
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    window.removeEventListener('keydown', this._onKeyDown);
    this.clearSelection();
    this.clearGhost();
    this.clearAll(false);
    this.ghostMatValid.dispose();
    this.ghostMatBlocked.dispose();
  }

  _slotKeyFor(meta, gx, gz, level, edge) {
    const keyLayer =
      meta.id === 'roof_spire'
        ? 'roof_spire'
        : meta.id === 'roof_dormer'
          ? 'roof_dormer'
          : meta.layer;
    return makeBlockKey(meta.slotType, gx, gz, level, edge, keyLayer);
  }

  _hasCoreAt(gx, gz, level) {
    const key = makeBlockKey('cell', gx, gz, level, 0, 'structure');
    const uid = this.slots.get(key);
    if (!uid) return false;
    const entry = this.blocks.get(uid);
    return Boolean(entry && entry.type === 'hall_core');
  }

  _getCoreNeighbors(gx, gz, level) {
    return {
      n: this._hasCoreAt(gx, gz - 1, level),
      s: this._hasCoreAt(gx, gz + 1, level),
      e: this._hasCoreAt(gx + 1, gz, level),
      w: this._hasCoreAt(gx - 1, gz, level),
    };
  }

  _getEdgeNeighbors(gx, gz, level, edge) {
    const e = ((edge % 4) + 4) % 4;
    if (e === 0) return { left: this._hasCoreAt(gx - 1, gz, level), right: this._hasCoreAt(gx + 1, gz, level) };
    if (e === 1) return { left: this._hasCoreAt(gx, gz + 1, level), right: this._hasCoreAt(gx, gz - 1, level) };
    if (e === 2) return { left: this._hasCoreAt(gx + 1, gz, level), right: this._hasCoreAt(gx - 1, gz, level) };
    return { left: this._hasCoreAt(gx, gz - 1, level), right: this._hasCoreAt(gx, gz + 1, level) };
  }

  _hasBalustradeAt(gx, gz, level, edge) {
    const key = makeBlockKey('edge', gx, gz, level, edge, 'foundation');
    const uid = this.slots.get(key);
    if (!uid) return false;
    const entry = this.blocks.get(uid);
    return Boolean(entry && entry.type === 'foundation_balustrade');
  }

  _getBalustradeNeighbors(gx, gz, level, edge) {
    const e = ((edge % 4) + 4) % 4;
    if (e === 0) {
      const left = this._hasBalustradeAt(gx - 1, gz, level, 0);
      const right = this._hasBalustradeAt(gx + 1, gz, level, 0);
      const cornerLeft = this._hasBalustradeAt(gx, gz, level, 3);
      const cornerRight = this._hasBalustradeAt(gx, gz, level, 1);
      return { left, right, cornerLeft, cornerRight, skipLeftPost: false, skipRightPost: right, isSideEdge: false };
    }
    if (e === 2) {
      const left = this._hasBalustradeAt(gx + 1, gz, level, 2);
      const right = this._hasBalustradeAt(gx - 1, gz, level, 2);
      const cornerLeft = this._hasBalustradeAt(gx, gz, level, 1);
      const cornerRight = this._hasBalustradeAt(gx, gz, level, 3);
      return { left, right, cornerLeft, cornerRight, skipLeftPost: false, skipRightPost: right, isSideEdge: false };
    }
    if (e === 1) {
      const left = this._hasBalustradeAt(gx, gz + 1, level, 1);
      const right = this._hasBalustradeAt(gx, gz - 1, level, 1);
      const cornerLeft = this._hasBalustradeAt(gx, gz, level, 0);
      const cornerRight = this._hasBalustradeAt(gx, gz, level, 2);
      return {
        left,
        right,
        cornerLeft,
        cornerRight,
        skipLeftPost: cornerLeft,
        skipRightPost: right || cornerRight,
        isSideEdge: true,
      };
    }
    const left = this._hasBalustradeAt(gx, gz - 1, level, 3);
    const right = this._hasBalustradeAt(gx, gz + 1, level, 3);
    const cornerLeft = this._hasBalustradeAt(gx, gz, level, 2);
    const cornerRight = this._hasBalustradeAt(gx, gz, level, 0);
    return {
      left,
      right,
      cornerLeft,
      cornerRight,
      skipLeftPost: cornerLeft,
      skipRightPost: right || cornerRight,
      isSideEdge: true,
    };
  }

  _rebuildStructureEntry(entry) {
    if (!this.styleCtx) return;
    const parent = entry.group.parent;
    this.root.remove(entry.group);
    disposeGroup(entry.group);
    const group = buildModularBlock(entry.type, {
      ...this.styleCtx,
      seed: 42 + entry.uid * 13,
      neighbors: this._getCoreNeighbors(entry.gx, entry.gz, entry.level),
      edgeNeighbors: this._getEdgeNeighbors(entry.gx, entry.gz, entry.level, entry.edge),
      balustradeNeighbors: this._getBalustradeNeighbors(entry.gx, entry.gz, entry.level, entry.edge),
    });
    const meta = BLOCK_MAP[entry.type];
    group.position.copy(cellToWorld(entry.gx, entry.gz, getLayerY(meta.layer, entry.level)));
    group.rotation.set(0, entry.rot, 0);
    group.visible = this.layerVisible[meta.layer] !== false;
    entry.group = group;
    if (parent || true) this.root.add(group);
  }

  _refreshNeighborsAround(level) {
    for (const entry of this.blocks.values()) {
      if (entry.level !== level) continue;
      if (entry.type === 'hall_core' || STRUCT_WALL_TYPES.has(entry.type) || entry.type === 'foundation_balustrade') {
        this._rebuildStructureEntry(entry);
      }
    }
  }

  _clearRoofIslands() {
    while (this.roofIslandGroup.children.length > 0) {
      const ch = this.roofIslandGroup.children.pop();
      disposeGroup(ch);
    }
  }

  /** Group all `roof_auto` blocks per level into 4-connected islands and rebuild seamless curved roofs. */
  rebuildAutoRoofs() {
    this._clearRoofIslands();
    if (!this.styleCtx) return;

    const roofByLevel = new Map();
    const spiresByLevel = new Map();
    const dormersByLevel = new Map();

    for (const entry of this.blocks.values()) {
      if (entry.type === 'roof_auto') {
        if (!roofByLevel.has(entry.level)) roofByLevel.set(entry.level, []);
        roofByLevel.get(entry.level).push(entry);
      } else if (entry.type === 'roof_spire') {
        if (!spiresByLevel.has(entry.level)) spiresByLevel.set(entry.level, new Set());
        spiresByLevel.get(entry.level).add(`${entry.gx}:${entry.gz}`);
      } else if (entry.type === 'roof_dormer') {
        if (!dormersByLevel.has(entry.level)) dormersByLevel.set(entry.level, new Set());
        dormersByLevel.get(entry.level).add(`${entry.gx}:${entry.gz}`);
      }
    }

    let seedIdx = 0;
    for (const [level, list] of roofByLevel.entries()) {
      const cellMap = new Map(list.map((c) => [`${c.gx}:${c.gz}`, c]));
      const visited = new Set();
      const spires = spiresByLevel.get(level) || new Set();
      const dormers = dormersByLevel.get(level) || new Set();

      for (const start of list) {
        const sKey = `${start.gx}:${start.gz}`;
        if (visited.has(sKey)) continue;
        const queue = [start];
        const island = [];
        visited.add(sKey);
        let hasSpire = false;
        let hasDormer = false;

        while (queue.length > 0) {
          const cur = queue.shift();
          island.push(cur);
          const ck = `${cur.gx}:${cur.gz}`;
          if (spires.has(ck)) hasSpire = true;
          if (dormers.has(ck)) hasDormer = true;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nk = `${cur.gx + dx}:${cur.gz + dz}`;
            if (!visited.has(nk) && cellMap.has(nk)) {
              visited.add(nk);
              queue.push(cellMap.get(nk));
            }
          }
        }

        const isLowerTier = island.some((c) => this._hasCoreAt(c.gx, c.gz, level + 1));
        const roofMesh = buildAutoRoofIsland(island, {
          ...this.styleCtx,
          seed: 100 + level * 47 + seedIdx * 19,
          hasSpire,
          hasDormer,
          isLowerTier,
        });
        roofMesh.position.y = getLayerY('roof', level);
        this.roofIslandGroup.add(roofMesh);
        seedIdx += 1;
      }
    }

    this.roofIslandGroup.visible = this.layerVisible.roof !== false;
  }

  /** One-click Auto-Roof: place `roof_auto` on every exposed `hall_core` (no core directly above it). */
  autoRoofAll() {
    let added = 0;
    this._pushUndo();
    for (const entry of Array.from(this.blocks.values())) {
      if (entry.type !== 'hall_core') continue;
      if (this._hasCoreAt(entry.gx, entry.gz, entry.level + 1)) continue;
      const rKey = makeBlockKey('cell', entry.gx, entry.gz, entry.level, 0, 'roof');
      if (this.slots.has(rKey)) continue;
      this.addBlock({ type: 'roof_auto', gx: entry.gx, gz: entry.gz, level: entry.level, rot: 0, edge: 0 }, false);
      added += 1;
    }
    this.rebuildAutoRoofs();
    this.onChange();
    this.onToast(added > 0 ? `Auto-roofed ${added} bay${added > 1 ? 's' : ''}` : 'All exposed bays already roofed');
  }

  _updateRay(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'place') this.ghostGroup.visible = false;
    if (mode !== 'select') this.clearSelection();
    this.onChange();
  }

  _updateGridElevation() {
    const meta = BLOCK_MAP[this.activeBlockType];
    const y = meta ? getLayerY(meta.layer, this.activeLevel) : 0;
    this.gridHelper.position.y = y + 0.015;
  }

  setActiveBlock(type) {
    if (!BLOCK_MAP[type]) return;
    this.activeBlockType = type;
    this._updateGridElevation();
    this.rebuildGhost();
    this.onChange();
  }

  setActiveLevel(level) {
    this.activeLevel = Math.max(0, Math.min(MAX_LEVEL, Math.floor(level)));
    this._updateGridElevation();
    this.onChange();
  }

  stepLevel(delta) {
    this.setActiveLevel(this.activeLevel + delta);
  }

  toggleGrid(force) {
    this.gridHelper.visible = typeof force === 'boolean' ? force : !this.gridHelper.visible;
    this.onChange();
  }

  setLayerVisibility(layer, visible) {
    this.layerVisible[layer] = Boolean(visible);
    for (const entry of this.blocks.values()) {
      const meta = BLOCK_MAP[entry.type];
      if (meta && meta.layer === layer) {
        entry.group.visible = this.layerVisible[layer];
      }
    }
    if (layer === 'roof') {
      this.roofIslandGroup.visible = this.layerVisible.roof;
    }
    this.onChange();
  }

  clearGhost() {
    while (this.ghostGroup.children.length > 0) {
      const child = this.ghostGroup.children.pop();
      disposeGroup(child);
    }
  }

  rebuildGhost() {
    this.clearGhost();
    if (!this.styleCtx || !BLOCK_MAP[this.activeBlockType]) return;
    let preview;
    if (this.activeBlockType === 'roof_auto') {
      preview = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(GRID_U * 0.96, 0.36, GRID_U * 0.96), this.ghostMatValid);
      box.position.set(0, 0.18, 0);
      preview.add(box);
    } else if (this.activeBlockType === 'roof_spire') {
      preview = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.4, 12), this.ghostMatValid);
      cone.position.set(0, 0.7, 0);
      preview.add(cone);
    } else if (this.activeBlockType === 'roof_dormer') {
      preview = new THREE.Group();
      const tri = new THREE.Shape();
      tri.moveTo(-GRID_U * 0.42, 0);
      tri.lineTo(GRID_U * 0.42, 0);
      tri.lineTo(0, 0.95);
      tri.closePath();
      const geo = new THREE.ExtrudeGeometry(tri, { depth: GRID_U * 0.55, bevelEnabled: false });
      geo.translate(0, 0.15, -GRID_U * 0.275);
      preview.add(new THREE.Mesh(geo, this.ghostMatValid));
    } else {
      preview = buildModularBlock(this.activeBlockType, this.styleCtx);
      preview.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.material = this.ghostMatValid;
        }
      });
    }
    this.ghostGroup.add(preview);
  }

  _setGhostValid(isValid) {
    const mat = isValid ? this.ghostMatValid : this.ghostMatBlocked;
    this.ghostGroup.traverse((obj) => {
      if (obj.isMesh) obj.material = mat;
    });
  }

  _findHitCore(e) {
    this._updateRay(e);
    const meshes = [];
    for (const entry of this.blocks.values()) {
      if (entry.type !== 'hall_core' || !entry.group.visible) continue;
      entry.group.traverse((obj) => {
        if (obj.isMesh) {
          obj.userData.__kitbashUid = entry.uid;
          meshes.push(obj);
        }
      });
    }
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    return this.blocks.get(hits[0].object.userData.__kitbashUid) || null;
  }

  handlePointerMove(e) {
    if (this.mode !== 'place' || !this.styleCtx) {
      this.ghostGroup.visible = false;
      return;
    }
    const meta = BLOCK_MAP[this.activeBlockType];
    if (!meta) return;
    if (this.ghostGroup.children.length === 0) this.rebuildGhost();

    let gx;
    let gz;
    let level = this.activeLevel;
    let snapY = getLayerY(meta.layer, level);
    let edge = 0;
    let rot = this.ghostRotSteps * (Math.PI * 0.5);

    // Smart snapping: hovering a hall_core with roof or edge-wall blocks snaps directly to that story!
    if (meta.id === 'roof_auto' || meta.id === 'roof_spire' || meta.id === 'roof_dormer') {
      const hitCore = this._findHitCore(e);
      if (hitCore) {
        gx = hitCore.gx;
        gz = hitCore.gz;
        level = hitCore.level;
        snapY = getLayerY('roof', level);
      }
    } else if (meta.slotType === 'edge' && meta.layer === 'structure') {
      this._updateRay(e);
      const coreMeshes = [];
      for (const entry of this.blocks.values()) {
        if (entry.type !== 'hall_core' || !entry.group.visible) continue;
        entry.group.traverse((obj) => {
          if (obj.isMesh) {
            obj.userData.__kitbashUid = entry.uid;
            coreMeshes.push(obj);
          }
        });
      }
      const coreHits = this.raycaster.intersectObjects(coreMeshes, false);
      if (coreHits.length > 0) {
        const hitCore = this.blocks.get(coreHits[0].object.userData.__kitbashUid);
        if (hitCore) {
          gx = hitCore.gx;
          gz = hitCore.gz;
          level = hitCore.level;
          snapY = getLayerY('structure', level);
          const pt = coreHits[0].point;
          const res = worldToEdge(pt.x, pt.z, gx, gz);
          edge = res.edge;
          rot = res.rot;
        }
      }
    }

    if (gx === undefined) {
      this._updateRay(e);
      this.dragPlane.constant = -snapY;
      const hitPt = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        this.ghostGroup.visible = false;
        return;
      }
      const cell = worldToCell(hitPt.x, hitPt.z);
      gx = cell.gx;
      gz = cell.gz;
      if (Math.abs(gx) > 8 || Math.abs(gz) > 8) {
        this.ghostGroup.visible = false;
        return;
      }
      if (meta.slotType === 'edge') {
        const res = worldToEdge(hitPt.x, hitPt.z, gx, gz);
        edge = res.edge;
        rot = res.rot;
      }
    }

    const worldPos = cellToWorld(gx, gz, snapY);
    this.ghostGroup.position.copy(worldPos);
    this.ghostGroup.rotation.set(0, rot, 0);
    this.ghostGroup.visible = true;

    const slotKey = this._slotKeyFor(meta, gx, gz, level, edge);
    const valid = !this.slots.has(slotKey);
    this._setGhostValid(valid);
    this.hoverState = { type: meta.id, gx, gz, level, rot, edge, valid, slotKey };
  }

  _findHitBlock(e) {
    this._updateRay(e);
    const meshes = [];
    for (const entry of this.blocks.values()) {
      if (!entry.group.visible) continue;
      entry.group.traverse((obj) => {
        if (obj.isMesh) {
          obj.userData.__kitbashUid = entry.uid;
          meshes.push(obj);
        }
      });
    }
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const uid = hits[0].object.userData.__kitbashUid;
    return this.blocks.get(uid) || null;
  }

  handleCanvasClick(e) {
    if (this.mode === 'place') {
      this.handlePointerMove(e);
      if (!this.hoverState || !this.hoverState.valid) {
        if (this.hoverState && !this.hoverState.valid) this.onToast('Slot already occupied — try Erase or another cell');
        return;
      }
      this._pushUndo();
      this.addBlock(this.hoverState, true);
      this.onChange();
      return;
    }

    const hit = this._findHitBlock(e);
    if (this.mode === 'erase') {
      if (!hit) return;
      this._pushUndo();
      this.removeBlock(hit.uid, true);
      this.onChange();
      return;
    }

    if (this.mode === 'select') {
      if (!hit) {
        this.clearSelection();
        return;
      }
      this.selectBlock(hit.uid);
    }
  }

  selectBlock(uid) {
    this.clearSelection();
    const entry = this.blocks.get(uid);
    if (!entry) return;
    this.selectedUid = uid;
    this.selectionBox = new THREE.BoxHelper(entry.group, 0xf2c14e);
    this.scene.add(this.selectionBox);
    this.onSelect(entry);
  }

  clearSelection() {
    this.selectedUid = null;
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox.geometry.dispose();
      this.selectionBox.material.dispose();
      this.selectionBox = null;
    }
    this.onSelect(null);
  }

  rotateAction() {
    if (this.mode === 'select' && this.selectedUid !== null) {
      const entry = this.blocks.get(this.selectedUid);
      if (!entry) return;
      const meta = BLOCK_MAP[entry.type];
      this._pushUndo();
      if (meta.slotType === 'edge') {
        const nextEdge = (entry.edge + 1) % 4;
        const nextKey = makeBlockKey('edge', entry.gx, entry.gz, entry.level, nextEdge, meta.layer);
        if (this.slots.has(nextKey)) {
          this.onToast('Cannot rotate — edge occupied');
          return;
        }
        const oldKey = makeBlockKey('edge', entry.gx, entry.gz, entry.level, entry.edge, meta.layer);
        this.slots.delete(oldKey);
        entry.edge = nextEdge;
        entry.rot = edgeToRotY(nextEdge);
        this.slots.set(nextKey, entry.uid);
        if (STRUCT_WALL_TYPES.has(entry.type)) {
          this._rebuildStructureEntry(entry);
        }
      } else {
        entry.rot = (entry.rot + Math.PI * 0.5) % (Math.PI * 2);
        entry.group.rotation.y = entry.rot;
      }
      if (this.selectionBox) this.selectionBox.update();
      this.onChange();
      return;
    }
    this.ghostRotSteps = (this.ghostRotSteps + 1) % 4;
    if (this.ghostGroup.visible) {
      this.ghostGroup.rotation.y = this.ghostRotSteps * (Math.PI * 0.5);
    }
  }

  deleteSelected() {
    if (this.selectedUid === null) return;
    this._pushUndo();
    const uid = this.selectedUid;
    this.clearSelection();
    this.removeBlock(uid, true);
    this.onChange();
  }

  addBlock({ type, gx, gz, level = 0, rot = 0, edge = 0 }, refresh = true) {
    const meta = BLOCK_MAP[type];
    if (!meta || !this.styleCtx) return null;
    const slotKey = this._slotKeyFor(meta, gx, gz, level, edge);
    if (this.slots.has(slotKey)) return null;

    const uid = this.nextUid++;
    const group = buildModularBlock(type, {
      ...this.styleCtx,
      seed: 42 + uid * 13,
      neighbors: this._getCoreNeighbors(gx, gz, level),
      edgeNeighbors: this._getEdgeNeighbors(gx, gz, level, edge),
      balustradeNeighbors: this._getBalustradeNeighbors(gx, gz, level, edge),
    });
    const y = getLayerY(meta.layer, level);
    group.position.copy(cellToWorld(gx, gz, y));
    group.rotation.set(0, rot, 0);
    group.visible = this.layerVisible[meta.layer] !== false;
    this.root.add(group);

    const entry = { uid, type, gx, gz, level, rot, edge, slotKey, group };
    this.blocks.set(uid, entry);
    this.slots.set(slotKey, uid);

    if (refresh) {
      if (type === 'hall_core' || type === 'foundation_balustrade') this._refreshNeighborsAround(level);
      if (type === 'hall_core' || type === 'roof_auto' || type === 'roof_spire' || type === 'roof_dormer') this.rebuildAutoRoofs();
    }
    return entry;
  }

  removeBlock(uid, refresh = true) {
    const entry = this.blocks.get(uid);
    if (!entry) return;
    this.root.remove(entry.group);
    disposeGroup(entry.group);
    this.blocks.delete(uid);
    this.slots.delete(entry.slotKey);
    if (this.selectedUid === uid) this.clearSelection();

    if (refresh) {
      if (entry.type === 'hall_core' || entry.type === 'foundation_balustrade') this._refreshNeighborsAround(entry.level);
      if (entry.type === 'hall_core' || entry.type === 'roof_auto' || entry.type === 'roof_spire' || entry.type === 'roof_dormer') this.rebuildAutoRoofs();
    }
  }

  clearAll(recordUndo = true) {
    if (recordUndo && this.blocks.size > 0) this._pushUndo();
    this.clearSelection();
    this._clearRoofIslands();
    for (const entry of this.blocks.values()) {
      this.root.remove(entry.group);
      disposeGroup(entry.group);
    }
    this.blocks.clear();
    this.slots.clear();
    this.onChange();
  }

  serialize() {
    return Array.from(this.blocks.values()).map(({ type, gx, gz, level, rot, edge }) => ({
      type,
      gx,
      gz,
      level,
      rot,
      edge,
    }));
  }

  loadEntries(entries, recordUndo = false) {
    if (recordUndo) this._pushUndo();
    this.clearAll(false);
    for (const item of entries || []) {
      this.addBlock(item, false);
    }
    const levels = new Set(Array.from(this.blocks.values()).map((b) => b.level));
    for (const lvl of levels) this._refreshNeighborsAround(lvl);
    this.rebuildAutoRoofs();
    this.onChange();
  }

  rebuildAllMeshes() {
    if (!this.styleCtx) return;
    const saved = this.serialize();
    this.loadEntries(saved, false);
    this.rebuildGhost();
  }

  _pushUndo() {
    this.undoStack.push(JSON.stringify(this.serialize()));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo() {
    if (this.undoStack.length === 0) return;
    this.redoStack.push(JSON.stringify(this.serialize()));
    const snap = JSON.parse(this.undoStack.pop());
    this.loadEntries(snap, false);
    this.onToast('Undid last action');
  }

  redo() {
    if (this.redoStack.length === 0) return;
    this.undoStack.push(JSON.stringify(this.serialize()));
    const snap = JSON.parse(this.redoStack.pop());
    this.loadEntries(snap, false);
    this.onToast('Redid action');
  }

  getStats() {
    let tris = 0;
    let meshes = 0;
    this.root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.visible || obj.userData.isHitProxy) return;
      meshes += 1;
      const count = obj.geometry.index
        ? obj.geometry.index.count / 3
        : obj.geometry.attributes.position
          ? obj.geometry.attributes.position.count / 3
          : 0;
      const mult = obj.isInstancedMesh ? obj.count : 1;
      tris += count * mult;
    });
    return { blocks: this.blocks.size, tris: Math.round(tris), meshes };
  }
}
