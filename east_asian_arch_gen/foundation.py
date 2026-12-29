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
    """Build a palace-grade Chinese carved marble xumizuo terrace with 7 stepped moldings,
    waist pilasters, openwork balustrades, chishou water spouts, and danbi dragon-ramp stairs.
    """
    mat_marble = mats[style.foundation_material]
    bm = bmesh.new()

    cur_z = 0.0
    tier_h = height / max(1, tiers)
    for t in range(tiers):
        wx = width_x + (tiers - 1 - t) * 1.6
        wy = width_y + (tiers - 1 - t) * 1.6

        # 7-tier stepped xumizuo molding profile
        h1 = tier_h * 0.16  # Base plinth
        h2 = tier_h * 0.08  # Lower chamfer step
        h3 = tier_h * 0.08  # Lower lotus molding
        h4 = tier_h * 0.40  # Recessed waist (shu-yao)
        h5 = tier_h * 0.08  # Upper lotus molding
        h6 = tier_h * 0.11  # Upper cornice
        h7 = tier_h * 0.09  # Coping deck rim

        z = cur_z
        add_box_to_bm(bm, (wx + 0.56, wy + 0.56, h1), (0.0, 0.0, z + h1 * 0.5), bevel=0.020)
        z += h1
        add_box_to_bm(bm, (wx + 0.42, wy + 0.42, h2), (0.0, 0.0, z + h2 * 0.5), bevel=0.018)
        z += h2
        add_box_to_bm(bm, (wx + 0.28, wy + 0.28, h3), (0.0, 0.0, z + h3 * 0.5), bevel=0.020, bevel_segments=2)
        z += h3

        waist_z = z + h4 * 0.5
        add_box_to_bm(bm, (wx, wy, h4), (0.0, 0.0, waist_z), bevel=0.014)
        # Carved vertical pilaster ribs around all 4 waist faces creating recessed masonry panels
        hx_w, hy_w = wx * 0.5, wy * 0.5
        pil_sp = 1.35
        nx_p = max(2, int(round(wx / pil_sp)))
        for i in range(nx_p + 1):
            px = -hx_w + wx * (i / nx_p)
            for sy in (-1.0, 1.0):
                add_box_to_bm(bm, (0.16, 0.10, h4 * 0.94), (px, sy * (hy_w + 0.025), waist_z), bevel=0.012)
        ny_p = max(2, int(round(wy / pil_sp)))
        for j in range(1, ny_p):
            py = -hy_w + wy * (j / ny_p)
            for sx in (-1.0, 1.0):
                add_box_to_bm(bm, (0.10, 0.16, h4 * 0.94), (sx * (hx_w + 0.025), py, waist_z), bevel=0.012)
        z += h4

        add_box_to_bm(bm, (wx + 0.26, wy + 0.26, h5), (0.0, 0.0, z + h5 * 0.5), bevel=0.020, bevel_segments=2)
        z += h5
        add_box_to_bm(bm, (wx + 0.44, wy + 0.44, h6), (0.0, 0.0, z + h6 * 0.5), bevel=0.022, bevel_segments=2)
        z += h6
        add_box_to_bm(bm, (wx + 0.48, wy + 0.48, h7), (0.0, 0.0, z + h7 * 0.5), bevel=0.018)
        cur_z += tier_h

        if include_balustrade and t == tiers - 1:
            _add_marble_balustrade(bm, wx + 0.18, wy + 0.18, cur_z, gap_front_width=min(width_x * 0.38, 3.8))

    finalize_bmesh(bm, "Foundation_Xumizuo_Marble", material=mat_marble, coll=coll, uv_scale=0.5)

    if include_stairs:
        stair_w = min(width_x * 0.38, 3.8)
        _build_front_stairs(
            stair_width=stair_w,
            front_y=-(width_y * 0.5 + 0.24),
            top_z=cur_z,
            mat_stone=mat_marble,
            coll=coll,
            imperial_ramp=True,
        )

    return cur_z


def _add_marble_balustrade(bm: bmesh.types.BMesh, wx: float, wy: float, base_z: float, gap_front_width: float) -> None:
    hx = wx * 0.5
    hy = wy * 0.5
    post_h = 0.88
    spacing = 1.35

    def add_post(x: float, y: float, out_dir=(0.0, 0.0)):
        # Stepped square plinth base + beveled post shaft + collar cap + 32-seg lotus wangzhu finial
        add_box_to_bm(bm, (0.22, 0.22, 0.08), (x, y, base_z + 0.04), bevel=0.012)
        add_box_to_bm(bm, (0.16, 0.16, post_h - 0.06), (x, y, base_z + 0.08 + (post_h - 0.06) * 0.5), bevel=0.014, bevel_segments=2)
        add_box_to_bm(bm, (0.21, 0.21, 0.08), (x, y, base_z + post_h + 0.04), bevel=0.012, bevel_segments=2)
        z0 = base_z + post_h + 0.08
        lotus_prof = [
            (0.082, z0),
            (0.098, z0 + 0.03),
            (0.088, z0 + 0.06),
            (0.066, z0 + 0.095),
            (0.088, z0 + 0.14),
            (0.072, z0 + 0.18),
            (0.038, z0 + 0.22),
            (0.008, z0 + 0.25),
        ]
        add_lathe_profile_to_bm(bm, lotus_prof, center=(x, y, 0.0), segments=32, cap_ends=True)

        # Carved marble chishou dragon-head water spout projecting outward from the cornice
        ox, oy = out_dir
        if abs(ox) + abs(oy) > 0.1:
            yaw = math.atan2(oy, ox)
            sp_x = x + ox * 0.28
            sp_y = y + oy * 0.28
            sp_z = base_z - 0.14
            add_box_to_bm(bm, (0.36, 0.11, 0.11), (sp_x, sp_y, sp_z), (0.0, 0.0, yaw), bevel=0.016, bevel_segments=2)
            # Tapered snout + upturned crest
            add_box_to_bm(bm, (0.16, 0.085, 0.085), (x + ox * 0.48, y + oy * 0.48, sp_z - 0.015), (0.0, 0.0, yaw), bevel=0.014)
            add_box_to_bm(bm, (0.09, 0.065, 0.08), (x + ox * 0.40, y + oy * 0.40, sp_z + 0.065), (0.0, 0.0, yaw), bevel=0.012)

    def add_span(p0, p1):
        dx = p1[0] - p0[0]
        dy = p1[1] - p0[1]
        length = math.hypot(dx, dy)
        if length < 0.25:
            return
        mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
        angle = math.atan2(dy, dx)
        clear_l = max(0.18, length - 0.16)
        ux, uy = dx / length, dy / length

        # Bottom curb rail
        add_box_to_bm(bm, (clear_l + 0.04, 0.12, 0.09), (mx, my, base_z + 0.045), (0.0, 0.0, angle), bevel=0.010)
        # Lower recessed dado slab + projecting carved center medallion relief frame
        add_box_to_bm(bm, (clear_l, 0.075, 0.24), (mx, my, base_z + 0.21), (0.0, 0.0, angle), bevel=0.008)
        add_box_to_bm(bm, (clear_l * 0.58, 0.11, 0.15), (mx, my, base_z + 0.21), (0.0, 0.0, angle), bevel=0.012)
        # Middle horizontal waist rail
        add_box_to_bm(bm, (clear_l + 0.04, 0.11, 0.07), (mx, my, base_z + 0.365), (0.0, 0.0, angle), bevel=0.010)

        # Upper openwork yunkong fretwork: carved balusters + central diamond medallion with open air gaps
        op_z = base_z + 0.51
        op_h = 0.22
        n_bal = 3 if clear_l < 1.05 else 4
        for ib in range(n_bal):
            frac = (ib + 0.5) / n_bal - 0.5
            bx = mx + ux * (frac * clear_l * 0.86)
            by = my + uy * (frac * clear_l * 0.86)
            add_box_to_bm(bm, (0.065, 0.075, op_h), (bx, by, op_z), (0.0, 0.0, angle), bevel=0.009)
        # Central carved diamond stone medallion suspended in the openwork bay
        add_box_to_bm(bm, (0.14, 0.088, 0.14), (mx, my, op_z), (0.0, math.pi * 0.25, angle), bevel=0.012)

        # Molded two-step top handrail (inset slightly narrower than 0.16 post shaft to prevent z-fighting)
        add_box_to_bm(bm, (clear_l + 0.04, 0.14, 0.09), (mx, my, base_z + 0.665), (0.0, 0.0, angle), bevel=0.014, bevel_segments=2)
        add_box_to_bm(bm, (clear_l, 0.10, 0.04), (mx, my, base_z + 0.725), (0.0, 0.0, angle), bevel=0.010)

    # Back (+Y)
    n_x = max(2, int(round(wx / spacing)))
    for i in range(n_x + 1):
        x = -hx + wx * (i / n_x)
        add_post(x, hy, out_dir=(0.0, 1.0))
        if i < n_x:
            add_span((x, hy), (-hx + wx * ((i + 1) / n_x), hy))

    # Left (-X) and Right (+X)
    n_y = max(2, int(round(wy / spacing)))
    for j in range(n_y):
        y0 = -hy + wy * (j / n_y)
        y1 = -hy + wy * ((j + 1) / n_y)
        if j > 0:
            add_post(-hx, y0, out_dir=(-1.0, 0.0))
            add_post(hx, y0, out_dir=(1.0, 0.0))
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
            add_post(px, -hy, out_dir=(0.0, -1.0))
            if k < segs:
                nx = x_min + (x_max - x_min) * ((k + 1) / segs)
                add_span((px, -hy), (nx, -hy))


def _build_front_stairs(
    stair_width: float,
    front_y: float,
    top_z: float,
    mat_stone: bpy.types.Material,
    coll: bpy.types.Collection,
    imperial_ramp: bool = False,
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
        # Molded sloped cap rail along cheek wall
        add_box_to_bm(
            bm,
            size=(0.36, cheek_len + 0.24, 0.09),
            center=(cx, front_y - total_run * 0.5, top_z * 0.5 + 0.33),
            rot_euler=(cheek_angle, 0.0, 0.0),
            bevel=0.018,
            bevel_segments=2,
        )
        # Bottom stair newel post with stepped plinth + carved lotus-bud wangzhu finial
        py_post = front_y - total_run - 0.14
        add_box_to_bm(bm, (0.40, 0.40, 0.12), (cx, py_post, 0.06), bevel=0.016)
        add_box_to_bm(bm, (0.32, 0.32, 0.64), (cx, py_post, 0.44), bevel=0.020, bevel_segments=2)
        add_box_to_bm(bm, (0.38, 0.38, 0.09), (cx, py_post, 0.80), bevel=0.015, bevel_segments=2)
        if imperial_ramp:
            z0 = 0.84
            lotus_prof = [
                (0.115, z0),
                (0.135, z0 + 0.04),
                (0.120, z0 + 0.08),
                (0.092, z0 + 0.12),
                (0.125, z0 + 0.18),
                (0.100, z0 + 0.24),
                (0.052, z0 + 0.30),
                (0.010, z0 + 0.35),
            ]
            add_lathe_profile_to_bm(bm, lotus_prof, center=(cx, py_post, 0.0), segments=32, cap_ends=True)

    # Central carved imperial danbi dragon-ramp slab running down the middle of the grand staircase
    if imperial_ramp:
        ramp_w = min(1.05, stair_width * 0.30)
        ramp_y = front_y - total_run * 0.5
        ramp_z = top_z * 0.5 + 0.14
        add_box_to_bm(
            bm,
            size=(ramp_w, cheek_len + 0.08, 0.18),
            center=(0.0, ramp_y, ramp_z),
            rot_euler=(cheek_angle, 0.0, 0.0),
            bevel=0.018,
            bevel_segments=2,
        )
        # Raised outer border moldings along the danbi ramp
        for s_r in (-1.0, 1.0):
            add_box_to_bm(
                bm,
                size=(0.11, cheek_len + 0.10, 0.24),
                center=(s_r * (ramp_w * 0.5 - 0.04), ramp_y, ramp_z + 0.03),
                rot_euler=(cheek_angle, 0.0, 0.0),
                bevel=0.014,
            )
        # 5 stepped sculpted 3D relief cloud/dragon ridge bands across the sloped face
        for ri in range(5):
            frac = (ri + 0.5) / 5.0 - 0.5
            ry = ramp_y + frac * total_run * 0.82
            rz = ramp_z + frac * top_z * 0.82 + 0.095
            add_box_to_bm(
                bm,
                size=(ramp_w - 0.22, 0.22, 0.06),
                center=(0.0, ry, rz),
                rot_euler=(cheek_angle, 0.0, 0.0),
                bevel=0.016,
                bevel_segments=2,
            )
            add_box_to_bm(
                bm,
                size=(ramp_w * 0.36, 0.14, 0.085),
                center=(0.0, ry, rz + 0.018),
                rot_euler=(cheek_angle, 0.0, 0.0),
                bevel=0.016,
                bevel_segments=2,
            )

    finalize_bmesh(bm, "Foundation_Stairs", material=mat_stone, coll=coll, uv_scale=0.6)
