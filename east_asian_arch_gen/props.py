"""Traditional East Asian temple & garden props:
- High-poly carved stone lanterns (tōrō) with open hexagonal firebox & warm glow
- Tiled courtyard enclosure walls with stone plinth & coping roof tiles
- Staggered 3D beveled granite flagstone pathways (nobedan)
"""

import math
from typing import Dict, Tuple

import bmesh
import bpy
from mathutils import Euler, Vector

from .geometry_utils import (
    add_box_to_bm,
    add_cylinder_to_bm,
    add_lathe_profile_to_bm,
    create_instance,
    finalize_bmesh,
    make_rng,
)
from .styles import StylePreset


def build_stone_lantern(
    location: Tuple[float, float, float],
    mats: Dict[str, bpy.types.Material],
    coll: bpy.types.Collection,
    name: str = "StoneLantern",
    scale: float = 1.0,
    glow: bool = True,
) -> None:
    """Build a high-poly carved granite tōrō stone lantern with warm glowing firebox."""
    mat_stone = mats["stone_ishigaki"]
    mat_glow = mats["shoji_paper"]

    bm_stone = bmesh.new()
    bm_glow = bmesh.new()

    lx, ly, lz = location
    s = scale

    # 1. Stepped hexagonal base (kiso)
    add_cylinder_to_bm(bm_stone, 0.56 * s, 0.54 * s, 0.14 * s, (lx, ly, lz + 0.07 * s), segments=6)
    add_cylinder_to_bm(bm_stone, 0.44 * s, 0.36 * s, 0.16 * s, (lx, ly, lz + 0.22 * s), segments=6)

    # 2. Lathed tapered shaft (sao) with center band ring (fushi)
    z_sao = lz + 0.30 * s
    h_sao = 0.78 * s
    sao_prof = [
        (0.22 * s, z_sao),
        (0.17 * s, z_sao + h_sao * 0.14),
        (0.15 * s, z_sao + h_sao * 0.44),
        (0.185 * s, z_sao + h_sao * 0.48),
        (0.195 * s, z_sao + h_sao * 0.52),
        (0.185 * s, z_sao + h_sao * 0.56),
        (0.145 * s, z_sao + h_sao * 0.60),
        (0.16 * s, z_sao + h_sao * 0.88),
        (0.20 * s, z_sao + h_sao),
    ]
    add_lathe_profile_to_bm(bm_stone, sao_prof, center=(lx, ly, 0.0), segments=32, cap_ends=True)

    # 3. Hexagonal lotus middle platform (chūdai)
    z_mid = z_sao + h_sao
    add_cylinder_to_bm(bm_stone, 0.24 * s, 0.39 * s, 0.14 * s, (lx, ly, z_mid + 0.07 * s), segments=6)
    add_cylinder_to_bm(bm_stone, 0.42 * s, 0.40 * s, 0.08 * s, (lx, ly, z_mid + 0.18 * s), segments=6)

    # 4. Open hexagonal firebox (hibukuro) with 6 slender pillars & inner glowing core
    z_fire = z_mid + 0.22 * s
    h_fire = 0.44 * s
    fire_r = 0.27 * s
    for i in range(6):
        ang = (2.0 * math.pi * i) / 6.0
        px = lx + math.cos(ang) * fire_r
        py = ly + math.sin(ang) * fire_r
        add_cylinder_to_bm(bm_stone, 0.036 * s, 0.032 * s, h_fire, (px, py, z_fire + h_fire * 0.5), segments=10)
        # Small horizontal crossbar between adjacent corner pillars
        ang_next = (2.0 * math.pi * (i + 1)) / 6.0
        mx = lx + math.cos((ang + ang_next) * 0.5) * (fire_r * 0.866)
        my = ly + math.sin((ang + ang_next) * 0.5) * (fire_r * 0.866)
        yaw = (ang + ang_next) * 0.5 + math.pi * 0.5
        add_box_to_bm(bm_stone, (fire_r * 0.96, 0.032 * s, 0.032 * s), (mx, my, z_fire + h_fire * 0.16), (0.0, 0.0, yaw), bevel=0.004 * s)
        add_box_to_bm(bm_stone, (fire_r * 0.96, 0.032 * s, 0.032 * s), (mx, my, z_fire + h_fire * 0.84), (0.0, 0.0, yaw), bevel=0.004 * s)

    if glow:
        add_cylinder_to_bm(bm_glow, 0.16 * s, 0.16 * s, h_fire * 0.78, (lx, ly, z_fire + h_fire * 0.5), segments=6)

    # 5. Curved pagoda-style 6-sided umbrella roof (kasa) with upturned corner scrolls (warabite)
    z_kasa = z_fire + h_fire
    kasa_prof = [
        (0.68 * s, z_kasa),
        (0.64 * s, z_kasa + 0.06 * s),
        (0.50 * s, z_kasa + 0.16 * s),
        (0.32 * s, z_kasa + 0.28 * s),
        (0.18 * s, z_kasa + 0.37 * s),
        (0.12 * s, z_kasa + 0.40 * s),
    ]
    add_lathe_profile_to_bm(bm_stone, kasa_prof, center=(lx, ly, 0.0), segments=6, cap_ends=True)
    for i in range(6):
        ang = (2.0 * math.pi * i) / 6.0
        sx = lx + math.cos(ang) * (0.64 * s)
        sy = ly + math.sin(ang) * (0.64 * s)
        add_cylinder_to_bm(bm_stone, 0.055 * s, 0.038 * s, 0.095 * s, (sx, sy, z_kasa + 0.085 * s), segments=12)

    # 6. Lathed lotus-bud finial jewel (hōju)
    z_fin = z_kasa + 0.39 * s
    hoju_prof = [
        (0.125 * s, z_fin),
        (0.140 * s, z_fin + 0.04 * s),
        (0.105 * s, z_fin + 0.08 * s),
        (0.125 * s, z_fin + 0.14 * s),
        (0.095 * s, z_fin + 0.20 * s),
        (0.045 * s, z_fin + 0.26 * s),
        (0.008 * s, z_fin + 0.31 * s),
    ]
    add_lathe_profile_to_bm(bm_stone, hoju_prof, center=(lx, ly, 0.0), segments=32, cap_ends=True)

    finalize_bmesh(bm_stone, f"{name}_Stone", material=mat_stone, coll=coll, smooth=False, uv_scale=1.2)
    if glow:
        finalize_bmesh(bm_glow, f"{name}_Glow", material=mat_glow, coll=coll, smooth=False, uv_scale=1.0)


def build_courtyard_wall(
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    height: float,
    style: StylePreset,
    mats: Dict[str, bpy.types.Material],
    coll: bpy.types.Collection,
    name: str = "CourtyardWall",
    seed: int = 10,
) -> None:
    """Build a traditional tiled courtyard enclosure wall with stone base, trim & coping roof."""
    dx = p1[0] - p0[0]
    dy = p1[1] - p0[1]
    length = math.hypot(dx, dy)
    if length < 0.5:
        return
    mx = (p0[0] + p1[0]) * 0.5
    my = (p0[1] + p1[1]) * 0.5
    yaw = math.atan2(dy, dx)

    mat_stone = mats[style.foundation_material]
    mat_wall = mats[style.wall_material]
    mat_wood = mats[style.wood_primary_material]
    mat_tile = mats[style.tile_material]

    bm_stone = bmesh.new()
    bm_wall = bmesh.new()
    bm_wood = bmesh.new()
    bm_roof = bmesh.new()

    base_h = 0.58
    wall_t = 0.42
    wall_h = max(1.2, height - base_h)

    # Stone foundation plinth
    add_box_to_bm(bm_stone, (length + 0.24, wall_t + 0.22, base_h), (mx, my, base_h * 0.5), (0.0, 0.0, yaw), bevel=0.025)
    # Main plastered / vermilion wall body
    add_box_to_bm(bm_wall, (length, wall_t, wall_h), (mx, my, base_h + wall_h * 0.5), (0.0, 0.0, yaw), bevel=0.015)

    # Timber framing pilasters & horizontal rails every ~3.2m
    n_bays = max(2, int(round(length / 3.2)))
    for i in range(n_bays + 1):
        t = (i / n_bays) - 0.5
        px = mx + math.cos(yaw) * (t * length)
        py = my + math.sin(yaw) * (t * length)
        add_box_to_bm(bm_wood, (0.18, wall_t + 0.10, wall_h + 0.12), (px, py, base_h + wall_h * 0.5), (0.0, 0.0, yaw), bevel=0.012)
    add_box_to_bm(bm_wood, (length + 0.16, wall_t + 0.14, 0.14), (mx, my, base_h + wall_h - 0.04), (0.0, 0.0, yaw), bevel=0.012)
    add_box_to_bm(bm_wood, (length + 0.16, wall_t + 0.12, 0.10), (mx, my, base_h + 0.08), (0.0, 0.0, yaw), bevel=0.01)

    # Overhanging double-sloped coping roof
    z_roof = base_h + wall_h + 0.04
    slope_w = 0.62
    slope_ang = 0.36
    for side in (-1.0, 1.0):
        ox = -math.sin(yaw) * side * (slope_w * 0.44)
        oy = math.cos(yaw) * side * (slope_w * 0.44)
        add_box_to_bm(
            bm_roof,
            size=(length + 0.64, slope_w, 0.12),
            center=(mx + ox, my + oy, z_roof + 0.12),
            rot_euler=(side * -slope_ang, 0.0, yaw),
            bevel=0.015,
        )
    # Main top ridge beam
    add_box_to_bm(bm_roof, (length + 0.72, 0.22, 0.24), (mx, my, z_roof + 0.28), (0.0, 0.0, yaw), bevel=0.02)

    # Rhythmic instanced barrel ridge ribs along the wall coping roof
    n_ribs = max(6, int(round(length / 0.42)))
    for i in range(n_ribs + 1):
        t = (i / n_ribs) - 0.5
        rx = mx + math.cos(yaw) * (t * (length + 0.32))
        ry = my + math.sin(yaw) * (t * (length + 0.32))
        for side in (-1.0, 1.0):
            ox = -math.sin(yaw) * side * (slope_w * 0.46)
            oy = math.cos(yaw) * side * (slope_w * 0.46)
            add_cylinder_to_bm(
                bm_roof,
                0.055,
                0.055,
                slope_w * 1.02,
                (rx + ox, ry + oy, z_roof + 0.19),
                segments=10,
                rot_euler=(math.pi * 0.5 + side * -slope_ang, 0.0, yaw),
            )

    finalize_bmesh(bm_stone, f"{name}_Base", material=mat_stone, coll=coll, uv_scale=0.6)
    finalize_bmesh(bm_wall, f"{name}_Body", material=mat_wall, coll=coll, uv_scale=0.6)
    finalize_bmesh(bm_wood, f"{name}_Timber", material=mat_wood, coll=coll, uv_scale=1.0)
    finalize_bmesh(bm_roof, f"{name}_CopingRoof", material=mat_tile, coll=coll, smooth=True, uv_scale=1.0)


def build_flagstone_path(
    y_start: float,
    y_end: float,
    width: float,
    mats: Dict[str, bpy.types.Material],
    coll: bpy.types.Collection,
    name: str = "FlagstonePath",
    seed: int = 20,
) -> None:
    """Build a staggered 3D granite flagstone pathway (nobedan) with subtle organic jitter."""
    rng = make_rng(seed)
    mat_stone = mats["stone_ishigaki"]
    bm = bmesh.new()

    y_min, y_max = min(y_start, y_end), max(y_start, y_end)
    cur_y = y_min
    row = 0
    while cur_y < y_max:
        row_d = rng.uniform(0.62, 0.92)
        if cur_y + row_d > y_max:
            row_d = y_max - cur_y
        if row_d < 0.25:
            break
        n_cols = 3 if row % 2 == 0 else 4
        col_w = width / n_cols
        for c in range(n_cols):
            sx = -width * 0.5 + (c + 0.5) * col_w
            sy = cur_y + row_d * 0.5
            sw = col_w * rng.uniform(0.91, 0.96)
            sd = row_d * rng.uniform(0.90, 0.96)
            sh = rng.uniform(0.065, 0.082)
            add_box_to_bm(
                bm,
                size=(sw, sd, sh),
                center=(sx, sy, sh * 0.42),
                rot_euler=(rng.uniform(-0.008, 0.008), rng.uniform(-0.008, 0.008), rng.uniform(-0.015, 0.015)),
                bevel=0.016,
                bevel_segments=2,
            )
        cur_y += row_d
        row += 1

    # Stone border curbing strips
    path_len = y_max - y_min
    mid_y = (y_min + y_max) * 0.5
    for side in (-1.0, 1.0):
        add_box_to_bm(
            bm,
            size=(0.18, path_len + 0.1, 0.09),
            center=(side * (width * 0.5 + 0.14), mid_y, 0.04),
            bevel=0.015,
        )

    finalize_bmesh(bm, name, material=mat_stone, coll=coll, uv_scale=0.5)
