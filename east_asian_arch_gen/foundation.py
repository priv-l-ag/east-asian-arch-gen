"""3D coursed stone foundations: Japanese ishigaki and Chinese xumizuo marble terraces."""

import math
from typing import Dict

import bmesh
import bpy

from .geometry_utils import add_box_to_bm, add_cylinder_to_bm, add_lathe_profile_to_bm, finalize_bmesh, make_rng
from .styles import StylePreset


def build_ishigaki_foundation(
    width_x: float,
    width_y: float,
    height: float,
    style: StylePreset,
    mats: Dict[str, bpy.types.Material],
    coll: bpy.types.Collection,
    seed: int = 42,
    include_stairs: bool = True,
) -> float:
    """Build a battered Japanese granite stone foundation with staggered 3D blocks.

    Returns the top Z elevation of the foundation deck.
    """
    rng = make_rng(seed)
    mat_stone = mats[style.foundation_material]
    mat_dark = mats["wood_dark_timber"]

    # Inner solid core slightly inset so no light leaks between stone courses
    batter = height * 0.16
    bm_core = bmesh.new()
    top_hx = width_x * 0.5
    top_hy = width_y * 0.5
    bot_hx = top_hx + batter
    bot_hy = top_hy + batter

    # Build battered frustum core
    v0 = bm_core.verts.new((-bot_hx, -bot_hy, 0.0))
    v1 = bm_core.verts.new((bot_hx, -bot_hy, 0.0))
    v2 = bm_core.verts.new((bot_hx, bot_hy, 0.0))
    v3 = bm_core.verts.new((-bot_hx, bot_hy, 0.0))
    v4 = bm_core.verts.new((-top_hx, -top_hy, height))
    v5 = bm_core.verts.new((top_hx, -top_hy, height))
    v6 = bm_core.verts.new((top_hx, top_hy, height))
    v7 = bm_core.verts.new((-top_hx, top_hy, height))
    bm_core.faces.new((v0, v3, v2, v1))
    bm_core.faces.new((v4, v5, v6, v7))
    bm_core.faces.new((v0, v1, v5, v4))
    bm_core.faces.new((v1, v2, v6, v5))
    bm_core.faces.new((v2, v3, v7, v6))
    bm_core.faces.new((v3, v0, v4, v7))
    finalize_bmesh(bm_core, "Foundation_Core", material=mat_stone, coll=coll, uv_scale=0.6)

    # Staggered 3D coursed stone blocks along all 4 battered faces
    bm_blocks = bmesh.new()
    courses = max(3, int(round(height / 0.34)))
    ch = height / courses
    slope_angle = math.atan2(batter, height)

    for c in range(courses):
        z_mid = (c + 0.5) * ch
        frac = 1.0 - (z_mid / height)
        hx = top_hx + batter * frac
        hy = top_hy + batter * frac
        stagger = 0.28 if (c % 2 == 1) else 0.0

        # Front & Back walls
        for side_y in (-1.0, 1.0):
            x = -hx - 0.06
            while x < hx + 0.06:
                bw = rng.uniform(0.46, 0.82)
                if x + bw > hx + 0.14:
                    bw = (hx + 0.14) - x
                if bw < 0.22:
                    break
                bx = x + bw * 0.5 + (stagger * 0.25 if x > -hx + 0.4 and x < hx - 0.6 else 0.0)
                bx = max(-hx - 0.02, min(hx + 0.02, bx))
                depth = rng.uniform(0.24, 0.34)
                bh = ch * rng.uniform(0.92, 0.99)
                tilt = slope_angle * (-side_y)
                add_box_to_bm(
                    bm_blocks,
                    size=(bw * 0.97, depth, bh),
                    center=(bx, side_y * (hy - 0.04 + rng.uniform(-0.02, 0.03)), z_mid),
                    rot_euler=(tilt, rng.uniform(-0.015, 0.015), rng.uniform(-0.015, 0.015)),
                    bevel=0.028,
                    bevel_segments=1,
                )
                x += bw

        # Left & Right walls
        for side_x in (-1.0, 1.0):
            y = -hy - 0.06
            while y < hy + 0.06:
                bw = rng.uniform(0.46, 0.82)
                if y + bw > hy + 0.14:
                    bw = (hy + 0.14) - y
                if bw < 0.22:
                    break
                by = y + bw * 0.5
                depth = rng.uniform(0.24, 0.34)
                bh = ch * rng.uniform(0.92, 0.99)
                tilt = slope_angle * side_x
                add_box_to_bm(
                    bm_blocks,
                    size=(depth, bw * 0.97, bh),
                    center=(side_x * (hx - 0.04 + rng.uniform(-0.02, 0.03)), by, z_mid),
                    rot_euler=(rng.uniform(-0.015, 0.015), tilt, rng.uniform(-0.015, 0.015)),
                    bevel=0.028,
                    bevel_segments=1,
                )
                y += bw

    # Top granite coping rim slab
    add_box_to_bm(
        bm_blocks,
        size=(width_x + 0.36, width_y + 0.36, 0.16),
        center=(0.0, 0.0, height + 0.08),
        bevel=0.022,
    )
    finalize_bmesh(bm_blocks, "Foundation_Ishigaki_Blocks", material=mat_stone, coll=coll, uv_scale=0.55)

    top_z = height + 0.16

    if include_stairs:
        _build_front_stairs(
            stair_width=min(width_x * 0.34, 3.2),
            front_y=-(top_hy + batter * 0.45),
            top_z=top_z,
            mat_stone=mat_stone,
            coll=coll,
        )

    # Perimeter timber sill frame (dodai) sitting cleanly on stone slab
    bm_sill = bmesh.new()
    sill_h = 0.12
    add_box_to_bm(bm_sill, (width_x - 0.18, 0.24, sill_h), (0.0, -top_hy + 0.20, top_z + sill_h * 0.5), bevel=0.01)
    add_box_to_bm(bm_sill, (width_x - 0.18, 0.24, sill_h), (0.0, top_hy - 0.20, top_z + sill_h * 0.5), bevel=0.01)
    add_box_to_bm(bm_sill, (0.24, width_y - 0.18, sill_h), (-top_hx + 0.20, 0.0, top_z + sill_h * 0.5), bevel=0.01)
    add_box_to_bm(bm_sill, (0.24, width_y - 0.18, sill_h), (top_hx - 0.20, 0.0, top_z + sill_h * 0.5), bevel=0.01)
    finalize_bmesh(bm_sill, "Foundation_Timber_Sill", material=mat_dark, coll=coll, uv_scale=1.0)

    return top_z


def build_xumizuo_foundation(
    width_x: float,
    width_y: float,
    height: float,
    style: StylePreset,
    mats: Dict[str, bpy.types.Material],
    coll: bpy.types.Collection,
    tiers: int = 1,
    include_balustrade: bool = True,
    include_stairs: bool = True,
) -> float:
    """Build a Chinese carved white marble xumizuo terrace plinth with optional balustrade."""
    mat_marble = mats[style.foundation_material]
    bm = bmesh.new()

    cur_z = 0.0
    tier_h = height / max(1, tiers)
    for t in range(tiers):
        shrink = t * 1.4
        wx = width_x + (tiers - 1 - t) * 1.6
        wy = width_y + (tiers - 1 - t) * 1.6

        # Lower projecting molding
        add_box_to_bm(bm, (wx + 0.52, wy + 0.52, tier_h * 0.22), (0.0, 0.0, cur_z + tier_h * 0.11), bevel=0.02)
        # Recessed waist (shu-yao)
        add_box_to_bm(bm, (wx, wy, tier_h * 0.50), (0.0, 0.0, cur_z + tier_h * 0.47), bevel=0.015)
        # Upper lotus cornice & deck slab
        add_box_to_bm(bm, (wx + 0.44, wy + 0.44, tier_h * 0.28), (0.0, 0.0, cur_z + tier_h * 0.86), bevel=0.022)
        cur_z += tier_h

        if include_balustrade and t == tiers - 1:
            _add_marble_balustrade(bm, wx + 0.16, wy + 0.16, cur_z, gap_front_width=min(width_x * 0.32, 3.0))

    finalize_bmesh(bm, "Foundation_Xumizuo_Marble", material=mat_marble, coll=coll, uv_scale=0.5)

    if include_stairs:
        stair_w = min(width_x * 0.32, 3.0)
        _build_front_stairs(
            stair_width=stair_w,
            front_y=-(width_y * 0.5 + 0.24),
            top_z=cur_z,
            mat_stone=mat_marble,
            coll=coll,
        )

    return cur_z


def _add_marble_balustrade(bm: bmesh.types.BMesh, wx: float, wy: float, base_z: float, gap_front_width: float) -> None:
    hx = wx * 0.5
    hy = wy * 0.5
    post_h = 0.88
    rail_h = 0.10
    panel_h = 0.52
    spacing = 1.35

    def add_post(x: float, y: float):
        add_box_to_bm(bm, (0.16, 0.16, post_h), (x, y, base_z + post_h * 0.5), bevel=0.012)
        add_box_to_bm(bm, (0.20, 0.20, 0.08), (x, y, base_z + post_h + 0.04), bevel=0.012, bevel_segments=2)
        z0 = base_z + post_h + 0.08
        lotus_prof = [
            (0.082, z0),
            (0.095, z0 + 0.03),
            (0.088, z0 + 0.06),
            (0.068, z0 + 0.09),
            (0.086, z0 + 0.13),
            (0.072, z0 + 0.17),
            (0.038, z0 + 0.21),
            (0.008, z0 + 0.24),
        ]
        add_lathe_profile_to_bm(bm, lotus_prof, center=(x, y, 0.0), segments=32, cap_ends=True)

    def add_span(p0, p1):
        dx = p1[0] - p0[0]
        dy = p1[1] - p0[1]
        length = math.hypot(dx, dy)
        if length < 0.25:
            return
        mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
        angle = math.atan2(dy, dx)
        # Carved infill panel
        add_box_to_bm(bm, (length - 0.12, 0.08, panel_h), (mx, my, base_z + panel_h * 0.5 + 0.06), (0.0, 0.0, angle), bevel=0.01)
        # Top handrail
        add_box_to_bm(bm, (length, 0.14, rail_h), (mx, my, base_z + panel_h + 0.16), (0.0, 0.0, angle), bevel=0.014)

    # Back (+Y)
    n_x = max(2, int(round(wx / spacing)))
    for i in range(n_x + 1):
        x = -hx + wx * (i / n_x)
        add_post(x, hy)
        if i < n_x:
            add_span((x, hy), (-hx + wx * ((i + 1) / n_x), hy))

    # Left (-X) and Right (+X)
    n_y = max(2, int(round(wy / spacing)))
    for j in range(n_y):
        y0 = -hy + wy * (j / n_y)
        y1 = -hy + wy * ((j + 1) / n_y)
        if j > 0:
            add_post(-hx, y0)
            add_post(hx, y0)
        add_span((-hx, y0), (-hx, y1))
        add_span((hx, y0), (hx, y1))

    # Front (-Y) with centered stair opening
    gap_h = gap_front_width * 0.5
    for side in (-1.0, 1.0):
        x_outer = side * hx
        x_inner = side * gap_h
        if abs(x_outer - x_inner) < 0.3:
            continue
        x_min, x_max = min(x_outer, x_inner), max(x_outer, x_inner)
        segs = max(1, int(round((x_max - x_min) / spacing)))
        for k in range(segs + 1):
            px = x_min + (x_max - x_min) * (k / segs)
            add_post(px, -hy)
            if k < segs:
                nx = x_min + (x_max - x_min) * ((k + 1) / segs)
                add_span((px, -hy), (nx, -hy))


def _build_front_stairs(
    stair_width: float,
    front_y: float,
    top_z: float,
    mat_stone: bpy.types.Material,
    coll: bpy.types.Collection,
) -> None:
    bm = bmesh.new()
    steps = max(4, int(round(top_z / 0.19)))
    step_h = top_z / steps
    step_d = 0.32
    total_run = steps * step_d

    for i in range(steps):
        cur_h = top_z - i * step_h
        y = front_y - (i + 0.5) * step_d
        add_box_to_bm(bm, (stair_width, step_d + 0.02, cur_h), (0.0, y, cur_h * 0.5), bevel=0.015)

    # Sloped stone cheek walls on both sides of the staircase
    cheek_len = math.hypot(total_run, top_z)
    cheek_angle = math.atan2(top_z, total_run)
    for side in (-1.0, 1.0):
        cx = side * (stair_width * 0.5 + 0.16)
        add_box_to_bm(
            bm,
            size=(0.30, cheek_len + 0.18, 0.42),
            center=(cx, front_y - total_run * 0.5, top_z * 0.5 + 0.10),
            rot_euler=(cheek_angle, 0.0, 0.0),
            bevel=0.02,
        )
        # Bottom stair post
        add_box_to_bm(bm, (0.34, 0.34, 0.72), (cx, front_y - total_run - 0.14, 0.36), bevel=0.02)

    finalize_bmesh(bm, "Foundation_Stairs", material=mat_stone, coll=coll, uv_scale=0.6)
