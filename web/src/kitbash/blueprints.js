const P = Math.PI;

export const BLUEPRINT_META = [
  { id: 'temple_hall', label: 'Temple Hall (3×2)', camHero: { pos: [11.5, 6.2, 14.5], target: [0, 3.0, 0.2] }, camDetail: { pos: [4.2, 4.4, 7.2], target: [0, 3.6, 1.8] } },
  { id: 'pagoda', label: 'Pagoda Tower (3-Story)', camHero: { pos: [12.0, 8.8, 15.5], target: [0, 6.6, 0] }, camDetail: { pos: [4.6, 5.4, 6.8], target: [0, 5.0, 0] } },
  { id: 'pavilion', label: 'Garden Pavilion (1×1)', camHero: { pos: [7.8, 4.4, 9.6], target: [0, 2.8, 0] }, camDetail: { pos: [3.2, 3.6, 4.6], target: [0, 3.4, 0] } },
  { id: 'shrine_courtyard', label: 'Shrine Courtyard', camHero: { pos: [13.5, 7.2, 20.5], target: [0, 2.8, 1.2] }, camDetail: { pos: [4.8, 3.6, 11.2], target: [0, 2.6, 3.2] } },
  { id: 'empty', label: 'Empty Base (5×5)', camHero: { pos: [11.0, 7.5, 13.0], target: [0, 0.5, 0] }, camDetail: { pos: [6.0, 3.5, 6.5], target: [0, 0.5, 0] } },
];

function buildTempleHallBlueprint() {
  const b = [];
  // Foundation terrace: 3×2 (gx: -1..1, gz: 0..1)
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 0; gz <= 1; gz++) {
      b.push({ type: 'foundation_block', gx, gz, level: 0, rot: 0, edge: 0 });
    }
  }
  // Front stairs (gz = 2)
  b.push({ type: 'foundation_stairs', gx: 0, gz: 2, level: 0, rot: 0, edge: 0 });
  // Balustrades on front sides & left/right terrace edges
  b.push({ type: 'foundation_balustrade', gx: -1, gz: 1, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'foundation_balustrade', gx: 1, gz: 1, level: 0, rot: 0, edge: 0 });
  for (let gz = 0; gz <= 1; gz++) {
    b.push({ type: 'foundation_balustrade', gx: -1, gz, level: 0, rot: -P * 0.5, edge: 3 });
    b.push({ type: 'foundation_balustrade', gx: 1, gz, level: 0, rot: P * 0.5, edge: 1 });
  }

  // Structure cores (3×2)
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 0; gz <= 1; gz++) {
      b.push({ type: 'hall_core', gx, gz, level: 0, rot: 0, edge: 0 });
    }
  }
  // Front (+Z, gz=1) door & windows
  b.push({ type: 'wall_window', gx: -1, gz: 1, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'wall_door', gx: 0, gz: 1, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'wall_window', gx: 1, gz: 1, level: 0, rot: 0, edge: 0 });
  // Back (-Z, gz=0) solid walls
  for (let gx = -1; gx <= 1; gx++) {
    b.push({ type: 'wall_solid', gx, gz: 0, level: 0, rot: P, edge: 2 });
  }
  // Side walls (left -X, right +X)
  b.push({ type: 'wall_window', gx: -1, gz: 1, level: 0, rot: -P * 0.5, edge: 3 });
  b.push({ type: 'wall_solid', gx: -1, gz: 0, level: 0, rot: -P * 0.5, edge: 3 });
  b.push({ type: 'wall_window', gx: 1, gz: 1, level: 0, rot: P * 0.5, edge: 1 });
  b.push({ type: 'wall_solid', gx: 1, gz: 0, level: 0, rot: P * 0.5, edge: 1 });

  // Modular roof layer (snaps flush on top of keta purlins!)
  b.push({ type: 'roof_hip_corner', gx: -1, gz: 1, level: 0, rot: -P * 0.5, edge: 0 });
  b.push({ type: 'roof_eave_straight', gx: 0, gz: 1, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'roof_hip_corner', gx: 1, gz: 1, level: 0, rot: 0, edge: 0 });

  b.push({ type: 'roof_hip_corner', gx: -1, gz: 0, level: 0, rot: P, edge: 0 });
  b.push({ type: 'roof_eave_straight', gx: 0, gz: 0, level: 0, rot: P, edge: 0 });
  b.push({ type: 'roof_hip_corner', gx: 1, gz: 0, level: 0, rot: P * 0.5, edge: 0 });

  // Approach flagstones & flanking lanterns
  for (let gz = 2; gz <= 4; gz++) {
    b.push({ type: 'flagstone_tile', gx: 0, gz, level: 0, rot: 0, edge: 0 });
  }
  b.push({ type: 'stone_lantern', gx: -1, gz: 3, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'stone_lantern', gx: 1, gz: 3, level: 0, rot: 0, edge: 0 });
  return b;
}

function buildPagodaBlueprint() {
  const b = [];
  b.push({ type: 'foundation_block', gx: 0, gz: 0, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'foundation_stairs', gx: 0, gz: 1, level: 0, rot: 0, edge: 0 });

  for (let lvl = 0; lvl < 3; lvl++) {
    b.push({ type: 'hall_core', gx: 0, gz: 0, level: lvl, rot: 0, edge: 0 });
    b.push({ type: lvl === 0 ? 'wall_door' : 'wall_window', gx: 0, gz: 0, level: lvl, rot: 0, edge: 0 });
    b.push({ type: 'wall_window', gx: 0, gz: 0, level: lvl, rot: P * 0.5, edge: 1 });
    b.push({ type: 'wall_window', gx: 0, gz: 0, level: lvl, rot: P, edge: 2 });
    b.push({ type: 'wall_window', gx: 0, gz: 0, level: lvl, rot: -P * 0.5, edge: 3 });

    if (lvl > 0) {
      for (let e = 0; e < 4; e++) {
        b.push({ type: 'balcony_rail', gx: 0, gz: 0, level: lvl, rot: e * P * 0.5, edge: e });
      }
    }
    if (lvl === 2) {
      b.push({ type: 'roof_pyramid_cap', gx: 0, gz: 0, level: lvl, rot: 0, edge: 0 });
    }
  }
  b.push({ type: 'flagstone_tile', gx: 0, gz: 2, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'stone_lantern', gx: -1, gz: 1, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'stone_lantern', gx: 1, gz: 1, level: 0, rot: 0, edge: 0 });
  return b;
}

function buildPavilionBlueprint() {
  return [
    { type: 'foundation_block', gx: 0, gz: 0, level: 0, rot: 0, edge: 0 },
    { type: 'foundation_stairs', gx: 0, gz: 1, level: 0, rot: 0, edge: 0 },
    { type: 'hall_core', gx: 0, gz: 0, level: 0, rot: 0, edge: 0 },
    { type: 'colonnade_open', gx: 0, gz: 0, level: 0, rot: 0, edge: 0 },
    { type: 'colonnade_open', gx: 0, gz: 0, level: 0, rot: P * 0.5, edge: 1 },
    { type: 'colonnade_open', gx: 0, gz: 0, level: 0, rot: P, edge: 2 },
    { type: 'colonnade_open', gx: 0, gz: 0, level: 0, rot: -P * 0.5, edge: 3 },
    { type: 'balcony_rail', gx: 0, gz: 0, level: 0, rot: P * 0.5, edge: 1 },
    { type: 'balcony_rail', gx: 0, gz: 0, level: 0, rot: P, edge: 2 },
    { type: 'balcony_rail', gx: 0, gz: 0, level: 0, rot: -P * 0.5, edge: 3 },
    { type: 'roof_pyramid_cap', gx: 0, gz: 0, level: 0, rot: 0, edge: 0 },
    { type: 'stone_lantern', gx: -1, gz: 1, level: 0, rot: 0, edge: 0 },
    { type: 'stone_lantern', gx: 1, gz: 1, level: 0, rot: 0, edge: 0 },
  ];
}

function buildShrineCourtyardBlueprint() {
  const b = [];
  // Torii gate + central flagstone approach
  b.push({ type: 'torii_gate', gx: 0, gz: 3, level: 0, rot: 0, edge: 0 });
  for (let gz = 0; gz <= 4; gz++) {
    b.push({ type: 'flagstone_tile', gx: 0, gz, level: 0, rot: 0, edge: 0 });
  }
  // Flanking shrine courtyard walls
  for (const gx of [-2, -1, 1, 2]) {
    b.push({ type: 'courtyard_wall', gx, gz: 3, level: 0, rot: 0, edge: 0 });
  }
  for (let gz = -1; gz <= 3; gz++) {
    b.push({ type: 'courtyard_wall', gx: -2, gz, level: 0, rot: -P * 0.5, edge: 3 });
    b.push({ type: 'courtyard_wall', gx: 2, gz, level: 0, rot: P * 0.5, edge: 1 });
  }
  // Lantern pairs along approach
  b.push({ type: 'stone_lantern', gx: -1, gz: 2, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'stone_lantern', gx: 1, gz: 2, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'stone_lantern', gx: -1, gz: 0, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'stone_lantern', gx: 1, gz: 0, level: 0, rot: 0, edge: 0 });

  // 3×1 Shrine Hall at back (gz = -1)
  for (let gx = -1; gx <= 1; gx++) {
    b.push({ type: 'foundation_block', gx, gz: -1, level: 0, rot: 0, edge: 0 });
    b.push({ type: 'hall_core', gx, gz: -1, level: 0, rot: 0, edge: 0 });
    b.push({ type: gx === 0 ? 'wall_door' : 'wall_window', gx, gz: -1, level: 0, rot: 0, edge: 0 });
    b.push({ type: 'wall_solid', gx, gz: -1, level: 0, rot: P, edge: 2 });
  }
  b.push({ type: 'wall_solid', gx: -1, gz: -1, level: 0, rot: -P * 0.5, edge: 3 });
  b.push({ type: 'wall_solid', gx: 1, gz: -1, level: 0, rot: P * 0.5, edge: 1 });
  b.push({ type: 'foundation_stairs', gx: 0, gz: 0, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'roof_ridge_end', gx: -1, gz: -1, level: 0, rot: P, edge: 0 });
  b.push({ type: 'roof_ridge_straight', gx: 0, gz: -1, level: 0, rot: 0, edge: 0 });
  b.push({ type: 'roof_ridge_end', gx: 1, gz: -1, level: 0, rot: 0, edge: 0 });
  return b;
}

function buildEmptyBaseBlueprint() {
  const b = [];
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      b.push({ type: 'flagstone_tile', gx, gz, level: 0, rot: 0, edge: 0 });
    }
  }
  return b;
}

export const BLUEPRINTS = {
  temple_hall: buildTempleHallBlueprint,
  pagoda: buildPagodaBlueprint,
  pavilion: buildPavilionBlueprint,
  shrine_courtyard: buildShrineCourtyardBlueprint,
  empty: buildEmptyBaseBlueprint,
};
