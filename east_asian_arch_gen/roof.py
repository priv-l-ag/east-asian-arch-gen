"""Mathematical curved East Asian roofs with instanced 3D ceramic tiles, sculpted 8-petal
lotus eave end-caps, crescent nokihira drip aprons, stacked hip-ridge tiles, and double-tier
fanning rafters with metallic bronze/gold end-caps (taruki-kibana).
"""

import math
from typing import Dict, List, Optional, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

from .geometry_utils import (
    add_box_to_bm,
    add_cylinder_to_bm,
    build_basis_matrix,
    create_instance,
    finalize_bmesh,
    make_rng,
)
from .styles import StylePreset


def _create_barrel_tile_mesh(
    name: str,
    width: float,
    length: float,
    material: bpy.types.Material,
) -> bpy.types.Mesh:
    """Create a high-poly semi-cylindrical barrel cover tile (marugawara / tongwa) along local +Y."""
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    segs = 16
    r_outer = width * 0.5
    thickness = width * 0.14
    r_inner = max(0.01, r_outer - thickness)
    y0, y1 = -length * 0.54, length * 0.54

    outer_a, outer_b = [], []
    inner_a, inner_b = [], []
    for i in range(segs + 1):
        ang = math.pi * (i / segs)
        ca, sa = math.cos(ang), math.sin(ang)
        outer_a.append(bm.verts.new((ca * r_outer, y0, sa * r_outer)))
        outer_b.append(bm.verts.new((ca * r_outer, y1, sa * r_outer)))
        inner_a.append(bm.verts.new((ca * r_inner, y0, sa * r_inner)))
        inner_b.append(bm.verts.new((ca * r_inner, y1, sa * r_inner)))

    for i in range(segs):
        bm.faces.new((outer_a[i], outer_a[i + 1], outer_b[i + 1], outer_b[i]))
        bm.faces.new((inner_b[i], inner_b[i + 1], inner_a[i + 1], inner_a[i]))
        bm.faces.new((outer_a[i], inner_a[i], inner_a[i + 1], outer_a[i + 1]))
        bm.faces.new((outer_b[i + 1], inner_b[i + 1], inner_b[i], outer_b[i]))

    bm.faces.new((outer_a[0], outer_b[0], inner_b[0], inner_a[0]))
    bm.faces.new((outer_b[-1], outer_a[-1], inner_a[-1], inner_b[-1]))

    obj = finalize_bmesh(bm, name, material=material, smooth=True, uv_scale=2.0)
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    return mesh


def _create_pan_tile_mesh(
    name: str,
    width: float,
    length: float,
    material: bpy.types.Material,
) -> bpy.types.Mesh:
    """Create a high-poly concave pan tile (hiragawara / banwa) resting under barrel cover tiles."""
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    segs = 10
    hw = width * 0.52
    sag = width * 0.11
    thickness = 0.022
    y0, y1 = -length * 0.54, length * 0.54

    top_a, top_b, bot_a, bot_b = [], [], [], []
    for i in range(segs + 1):
        t = (i / segs) * 2.0 - 1.0
        x = t * hw
        z = sag * (t * t)
        top_a.append(bm.verts.new((x, y0, z + thickness)))
        top_b.append(bm.verts.new((x, y1, z + thickness)))
        bot_a.append(bm.verts.new((x, y0, z)))
        bot_b.append(bm.verts.new((x, y1, z)))

    for i in range(segs):
        bm.faces.new((top_a[i], top_a[i + 1], top_b[i + 1], top_b[i]))
        bm.faces.new((bot_b[i], bot_b[i + 1], bot_a[i + 1], bot_a[i]))
    bm.faces.new((top_a[0], bot_a[0], bot_b[0], top_b[0]))
    bm.faces.new((top_b[-1], bot_b[-1], bot_a[-1], top_a[-1]))
    bm.faces.new((top_a[0], top_a[-1], bot_a[-1], bot_a[0]))
    bm.faces.new((top_b[-1], top_b[0], bot_b[0], bot_b[-1]))

    obj = finalize_bmesh(bm, name, material=material, smooth=True, uv_scale=2.0)
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    return mesh


def _create_pan_apron_mesh(
    name: str,
    width: float,
    material: bpy.types.Material,
) -> bpy.types.Mesh:
    """Create a crescent nokihira / dishui eave drip apron under each bottom-row pan tile."""
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    segs = 12
    hw = width * 0.48
    thick = 0.032
    top_f, bot_f, top_b, bot_b = [], [], [], []
    for i in range(segs + 1):
        t = (i / segs) * 2.0 - 1.0
        x = t * hw
        z_top = width * 0.10 * (t * t) + 0.020
        # Graceful scalloped crescent downward drop
        drop = 0.068 * (1.0 - t * t) + 0.018
        top_f.append(bm.verts.new((x, -thick * 0.5, z_top)))
        bot_f.append(bm.verts.new((x, -thick * 0.5, z_top - drop)))
        top_b.append(bm.verts.new((x, thick * 0.5, z_top)))
        bot_b.append(bm.verts.new((x, thick * 0.5, z_top - drop)))

    for i in range(segs):
        bm.faces.new((top_f[i], bot_f[i], bot_f[i + 1], top_f[i + 1]))
        bm.faces.new((top_b[i + 1], bot_b[i + 1], bot_b[i], top_b[i]))
        bm.faces.new((top_f[i], top_f[i + 1], top_b[i + 1], top_b[i]))
        bm.faces.new((bot_f[i + 1], bot_f[i], bot_b[i], bot_b[i + 1]))
    bm.faces.new((top_f[0], top_b[0], bot_b[0], bot_f[0]))
    bm.faces.new((top_b[-1], top_f[-1], bot_f[-1], bot_b[-1]))

    obj = finalize_bmesh(bm, name, material=material, smooth=True, uv_scale=2.5)
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    return mesh


def _create_endcap_mesh(
    name: str,
    radius: float,
    material: bpy.types.Material,
) -> bpy.types.Mesh:
    """Create a sculpted 8-petal lotus + 12-bead medallion eave end-cap (nokimaru / wadang)."""
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    cz = radius * 0.50
    # Outer beveled rim collar (36 segments)
    add_cylinder_to_bm(bm, radius, radius * 0.96, 0.048, (0.0, 0.0, cz), segments=36, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    # Recessed inner medallion dish
    add_cylinder_to_bm(bm, radius * 0.84, radius * 0.82, 0.036, (0.0, -0.008, cz), segments=36, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    # Inner bead-border ring
    add_cylinder_to_bm(bm, radius * 0.66, radius * 0.63, 0.048, (0.0, -0.011, cz), segments=32, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    # 12 raised perimeter pearl beads
    bead_r = radius * 0.072
    bead_ring_r = radius * 0.78
    for i in range(12):
        ang = (2.0 * math.pi * i) / 12.0
        bx = math.cos(ang) * bead_ring_r
        bz = cz + math.sin(ang) * bead_ring_r
        add_cylinder_to_bm(bm, bead_r, bead_r * 0.78, 0.022, (bx, -0.026, bz), segments=10, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    # 8 sculpted radial lotus petals
    petal_ring_r = radius * 0.42
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        px = math.cos(ang) * petal_ring_r
        pz = cz + math.sin(ang) * petal_ring_r
        add_box_to_bm(
            bm,
            size=(radius * 0.34, 0.024, radius * 0.145),
            center=(px, -0.026, pz),
            rot_euler=(0.0, -ang, 0.0),
            bevel=radius * 0.05,
            bevel_segments=2,
        )

    # Central raised lotus seedpod boss
    add_cylinder_to_bm(bm, radius * 0.20, radius * 0.16, 0.030, (0.0, -0.028, cz), segments=24, rot_euler=(math.pi * 0.5, 0.0, 0.0))

    obj = finalize_bmesh(bm, name, material=material, smooth=True, uv_scale=2.5)
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    return mesh


def _create_ridge_tile_mesh(
    name: str,
    width: float,
    length: float,
    material: bpy.types.Material,
) -> bpy.types.Mesh:
    """Create a curved overlapping ridge cap tile for stacked corner hip ridges."""
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    segs = 12
    r_outer = width * 0.52
    thickness = width * 0.16
    r_inner = max(0.012, r_outer - thickness)
    y0, y1 = -length * 0.58, length * 0.58

    outer_a, outer_b, inner_a, inner_b = [], [], [], []
    for i in range(segs + 1):
        ang = math.pi * (i / segs)
        ca, sa = math.cos(ang), math.sin(ang)
        outer_a.append(bm.verts.new((ca * r_outer, y0, sa * r_outer * 0.72)))
        outer_b.append(bm.verts.new((ca * r_outer, y1, sa * r_outer * 0.72)))
        inner_a.append(bm.verts.new((ca * r_inner, y0, sa * r_inner * 0.72)))
        inner_b.append(bm.verts.new((ca * r_inner, y1, sa * r_inner * 0.72)))

    for i in range(segs):
        bm.faces.new((outer_a[i], outer_a[i + 1], outer_b[i + 1], outer_b[i]))
        bm.faces.new((inner_b[i], inner_b[i + 1], inner_a[i + 1], inner_a[i]))
        bm.faces.new((outer_a[i], inner_a[i], inner_a[i + 1], outer_a[i + 1]))
        bm.faces.new((outer_b[i + 1], inner_b[i + 1], inner_b[i], outer_b[i]))
    bm.faces.new((outer_a[0], outer_b[0], inner_b[0], inner_a[0]))
    bm.faces.new((outer_b[-1], outer_a[-1], inner_a[-1], inner_b[-1]))

    obj = finalize_bmesh(bm, name, material=material, smooth=True, uv_scale=2.0)
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    return mesh


def roof_surface_point(
    side_u: float,
    slope_v: float,
    half_x: float,
    half_y: float,
    ridge_half_x: float,
    roof_height: float,
    curvature: float,
    corner_upturn: float,
    face_index: int,
) -> Vector:
    """Evaluate a point on a 4-sided curved East Asian hip or pyramidal roof."""
    exp = 1.0 + curvature * 1.45
    z_slope = roof_height * (slope_v ** exp)

    corner_factor = (abs(side_u) ** 2.8) * ((1.0 - slope_v) ** 1.6)
    z_upturn = corner_upturn * corner_factor

    flare = 1.0 + 0.045 * (abs(side_u) ** 3.0) * ((1.0 - slope_v) ** 2.0)

    if face_index == 0:  # Front (-Y)
        x = side_u * ((1.0 - slope_v) * half_x + slope_v * ridge_half_x) * flare
        y = -(1.0 - slope_v) * half_y * flare
    elif face_index == 2:  # Back (+Y)
        x = -side_u * ((1.0 - slope_v) * half_x + slope_v * ridge_half_x) * flare
        y = (1.0 - slope_v) * half_y * flare
    elif face_index == 1:  # Right (+X)
        y = side_u * ((1.0 - slope_v) * half_y) * flare
        x = ((1.0 - slope_v) * half_x + slope_v * ridge_half_x) * flare
    else:  # Left (-X)
        y = -side_u * ((1.0 - slope_v) * half_y) * flare
        x = -((1.0 - slope_v) * half_x + slope_v * ridge_half_x) * flare

    return Vector((x, y, z_slope + z_upturn))


def build_curved_roof(
    half_x: float,
    half_y: float,
    ridge_half_x: float,
    roof_height: float,
    z_eave: float,
    style: StylePreset,
    mats: Dict[str, bpy.types.Material],
    coll: bpy.types.Collection,
    prefix: str = "Roof",
    seed: int = 100,
    tile_density: float = 1.0,
    gable_style: bool = False,
) -> float:
    """Build a complete AAA-detail curved roof with deck, double-tier rafters + metallic caps,
    instanced 3D tiles, sculpted lotus end-caps, crescent drip aprons, and stacked hip-ridge tiles.
    """
    rng = make_rng(seed)
    mat_tile = mats[style.tile_material]
    mat_ridge = mats[style.ridge_material]
    mat_rafter = mats[style.wood_rafter_material]
    mat_wood = mats[style.wood_primary_material]
    mat_finial = mats[style.finial_material]

    curv = style.roof_curvature
    upturn = style.corner_upturn * max(0.7, min(1.5, min(half_x, half_y) / 3.5))

    bm_deck = bmesh.new()
    bm_fascia = bmesh.new()
    bm_rafters = bmesh.new()
    bm_rafter_caps = bmesh.new()
    bm_ridges = bmesh.new()

    nu = 40
    nv = 20
    deck_thick = 0.14

    def eval_pt(u: float, v: float, fidx: int) -> Vector:
        p = roof_surface_point(u, v, half_x, half_y, ridge_half_x, roof_height, curv, upturn, fidx)
        p.z += z_eave
        return p

    for fidx in range(4):
        top_grid = []
        bot_grid = []
        for j in range(nv + 1):
            v = j / nv
            row_t, row_b = [], []
            for i in range(nu + 1):
                u = (i / nu) * 2.0 - 1.0
                p = eval_pt(u, v, fidx)
                row_t.append(bm_deck.verts.new(p))
                row_b.append(bm_deck.verts.new(p - Vector((0.0, 0.0, deck_thick))))
            top_grid.append(row_t)
            bot_grid.append(row_b)

        for j in range(nv):
            for i in range(nu):
                bm_deck.faces.new((top_grid[j][i], top_grid[j][i + 1], top_grid[j + 1][i + 1], top_grid[j + 1][i]))
                bm_deck.faces.new((bot_grid[j + 1][i], bot_grid[j + 1][i + 1], bot_grid[j][i + 1], bot_grid[j][i]))

        # Eave edge fascia strip
        for i in range(nu):
            bm_fascia.faces.new((
                bm_fascia.verts.new(top_grid[0][i].co),
                bm_fascia.verts.new(bot_grid[0][i].co),
                bm_fascia.verts.new(bot_grid[0][i + 1].co),
                bm_fascia.verts.new(top_grid[0][i + 1].co),
            ))

        # Double-tier fanning rafters (futaenoki): lower primary + upper flying rafters + bronze caps
        eave_len = (eval_pt(1.0, 0.0, fidx) - eval_pt(-1.0, 0.0, fidx)).length
        n_rafters = max(8, int(round(eave_len / 0.30)))
        for k in range(1, n_rafters):
            u = (k / n_rafters) * 2.0 - 1.0
            # Lower primary rafter (jitaruki)
            lp0 = eval_pt(u, 0.14, fidx) - Vector((0.0, 0.0, deck_thick + 0.115))
            lp1 = eval_pt(u, 0.48, fidx) - Vector((0.0, 0.0, deck_thick + 0.115))
            lvec = lp1 - lp0
            if lvec.length > 0.05:
                ld = lvec.normalized()
                lyaw = math.atan2(ld.y, ld.x) - math.pi * 0.5
                lpitch = math.asin(max(-0.99, min(0.99, ld.z)))
                lmid = (lp0 + lp1) * 0.5
                add_box_to_bm(bm_rafters, (0.068, lvec.length, 0.082), (lmid.x, lmid.y, lmid.z), (lpitch, 0.0, lyaw), bevel=0.008)

            # Upper projecting flying rafter (hien-daruki) + metallic end-cap (taruki-kibana)
            up0 = eval_pt(u, 0.015, fidx) - Vector((0.0, 0.0, deck_thick + 0.036))
            up1 = eval_pt(u, 0.24, fidx) - Vector((0.0, 0.0, deck_thick + 0.036))
            uvec = up1 - up0
            if uvec.length > 0.05:
                ud = uvec.normalized()
                uyaw = math.atan2(ud.y, ud.x) - math.pi * 0.5
                upitch = math.asin(max(-0.99, min(0.99, ud.z)))
                umid = (up0 + up1) * 0.5
                add_box_to_bm(bm_rafters, (0.064, uvec.length, 0.072), (umid.x, umid.y, umid.z), (upitch, 0.0, uyaw), bevel=0.007)
                # Bronze/gold protective end-cap on the exposed front tip
                cap_pos = up0 - ud * 0.008
                add_box_to_bm(bm_rafter_caps, (0.070, 0.022, 0.078), (cap_pos.x, cap_pos.y, cap_pos.z), (upitch, 0.0, uyaw), bevel=0.005)

    finalize_bmesh(bm_deck, f"{prefix}_Deck", material=mat_rafter, coll=coll, smooth=True, uv_scale=0.8)
    finalize_bmesh(bm_fascia, f"{prefix}_Fascia", material=mat_wood, coll=coll, smooth=False, uv_scale=1.2)
    finalize_bmesh(bm_rafters, f"{prefix}_Rafters", material=mat_rafter, coll=coll, smooth=False, uv_scale=1.5)
    finalize_bmesh(bm_rafter_caps, f"{prefix}_RafterCaps", material=mat_finial, coll=coll, smooth=False, uv_scale=2.0)

    # 2. Instanced 3D Tiles (barrel cover + concave pan + sculpted lotus end-cap + crescent drip apron)
    col_sp = style.tile_col_spacing / max(0.35, tile_density)
    row_sp = style.tile_row_spacing / max(0.35, tile_density)

    barrel_mesh = _create_barrel_tile_mesh(
        f"Tile_Barrel_{style.name}",
        width=col_sp * 0.52,
        length=row_sp * 1.18,
        material=mat_tile,
    )
    pan_mesh = _create_pan_tile_mesh(
        f"Tile_Pan_{style.name}",
        width=col_sp * 0.96,
        length=row_sp * 1.16,
        material=mat_tile,
    )
    apron_mesh = _create_pan_apron_mesh(
        f"Tile_Apron_{style.name}",
        width=col_sp * 0.92,
        material=mat_tile,
    )
    endcap_mesh = _create_endcap_mesh(
        f"Tile_Endcap_{style.name}",
        radius=col_sp * 0.24,
        material=mat_tile,
    )
    ridge_tile_mesh = _create_ridge_tile_mesh(
        f"Tile_RidgeCap_{style.name}",
        width=max(0.18, col_sp * 0.66),
        length=row_sp * 0.72,
        material=mat_ridge,
    )

    jitter_rad = math.radians(style.tile_jitter_deg)
    jpos = style.tile_jitter_pos

    for fidx in range(4):
        slope_len = (eval_pt(0.0, 1.0, fidx) - eval_pt(0.0, 0.0, fidx)).length
        n_rows = max(4, int(round(slope_len / row_sp)))
        for j in range(n_rows):
            v = (j + 0.35) / n_rows
            if v > 0.97:
                continue
            row_left = eval_pt(-0.98, v, fidx)
            row_right = eval_pt(0.98, v, fidx)
            row_span = (row_right - row_left).length
            n_cols = max(3, int(round(row_span / col_sp)))
            if row_span < 0.25:
                continue

            for i in range(n_cols + 1):
                u = ((i / max(1, n_cols)) * 2.0 - 1.0) * 0.96
                p = eval_pt(u, v, fidx)
                p_up = eval_pt(u, min(1.0, v + 0.025), fidx)
                p_rt = eval_pt(min(1.0, u + 0.025), v, fidx)

                tan_y = p_up - p
                tan_x = p_rt - p
                if tan_y.length < 1e-5 or tan_x.length < 1e-5:
                    continue
                tan_y.normalize()
                tan_x.normalize()
                normal = tan_x.cross(tan_y)
                if normal.length < 1e-5:
                    continue
                normal.normalize()
                if normal.z < 0:
                    normal = -normal

                basis = build_basis_matrix(tan_x, tan_y, normal)
                jit_rot = Euler((
                    rng.uniform(-jitter_rad, jitter_rad),
                    rng.uniform(-jitter_rad, jitter_rad),
                    rng.uniform(-jitter_rad * 0.6, jitter_rad * 0.6),
                ), 'XYZ').to_matrix()
                rot = basis @ jit_rot
                loc = p + normal * rng.uniform(-jpos * 0.4, jpos)

                # Barrel cover tile
                create_instance(f"{prefix}_BT_{fidx}_{j}_{i}", barrel_mesh, loc, rot, (1.0, 1.0, 1.0), coll)

                # Pan tile tucked between consecutive barrel tiles + crescent drip apron on bottom row
                if i < n_cols:
                    u_mid = u + (0.96 / max(1, n_cols))
                    pm = eval_pt(u_mid, v, fidx)
                    pm_loc = pm + normal * (-0.012 + rng.uniform(-jpos * 0.3, jpos * 0.3))
                    create_instance(f"{prefix}_PT_{fidx}_{j}_{i}", pan_mesh, pm_loc, rot, (1.0, 1.0, 1.0), coll)
                    if j == 0:
                        tile_up = Vector((rot[0][1], rot[1][1], rot[2][1])).normalized()
                        ap_loc = pm_loc - tile_up * (row_sp * 0.56)
                        create_instance(f"{prefix}_AP_{fidx}_{i}", apron_mesh, ap_loc, rot, (1.0, 1.0, 1.0), coll)

                # Sculpted 8-petal lotus eave end-cap sealing barrel mouth dead-center
                if j == 0:
                    tile_up = Vector((rot[0][1], rot[1][1], rot[2][1])).normalized()
                    cap_loc = loc - tile_up * (row_sp * 0.56)
                    create_instance(f"{prefix}_EC_{fidx}_{i}", endcap_mesh, cap_loc, rot, (1.0, 1.0, 1.0), coll)

    # 3. Seamless Continuous Curved Corner Hip Ridges (chuiji) + Stacked Individual Ridge Cap Tiles
    ridge_w = max(0.16, col_sp * 0.72)
    ridge_h = max(0.18, col_sp * 0.85)
    ridge_segs = 32
    rw_half = ridge_w * 0.5
    rw_top = ridge_w * 0.34
    ridge_profile = [
        (-rw_half, -0.04),
        (rw_half, -0.04),
        (rw_half, ridge_h * 0.68),
        (rw_top, ridge_h * 0.74),
        (rw_top, ridge_h * 1.00),
        (-rw_top, ridge_h * 1.00),
        (-rw_top, ridge_h * 0.74),
        (-rw_half, ridge_h * 0.68),
    ]
    for fidx in range(4):
        pts = [eval_pt(1.0, j / ridge_segs, fidx) for j in range(ridge_segs + 1)]
        rings = []
        up_world = Vector((0.0, 0.0, 1.0))
        for k, pt in enumerate(pts):
            if k == 0:
                tangent = (pts[1] - pts[0]).normalized()
            elif k == len(pts) - 1:
                tangent = (pts[-1] - pts[-2]).normalized()
            else:
                tangent = (pts[k + 1] - pts[k - 1]).normalized()
            side = tangent.cross(up_world)
            if side.length < 1e-5:
                side = Vector((1.0, 0.0, 0.0))
            else:
                side.normalize()
            normal = side.cross(tangent).normalized()
            if normal.z < 0:
                normal = -normal
            ring = [bm_ridges.verts.new(pt + side * sx + normal * sz) for sx, sz in ridge_profile]
            rings.append(ring)

            # Stacked overlapping individual ridge cap tile along the hip spine
            if 1 <= k < len(pts) - 1 and k % 2 == 1:
                basis = build_basis_matrix(side, tangent, normal)
                rt_loc = pt + normal * (ridge_h * 0.94)
                create_instance(f"{prefix}_RC_{fidx}_{k}", ridge_tile_mesh, rt_loc, basis, (1.0, 1.0, 1.0), coll)

        pn = len(ridge_profile)
        for k in range(len(rings) - 1):
            ra, rb = rings[k], rings[k + 1]
            for s in range(pn):
                sn = (s + 1) % pn
                try:
                    bm_ridges.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                except ValueError:
                    pass
        try:
            bm_ridges.faces.new(list(reversed(rings[0])))
            bm_ridges.faces.new(rings[-1])
        except ValueError:
            pass

        # Upturned corner tip ornament (smooth beveled finial)
        tip = pts[0] + Vector((0.0, 0.0, ridge_h * 0.62))
        out_dir = (pts[0] - pts[1]).normalized()
        tip_yaw = math.atan2(out_dir.y, out_dir.x) - math.pi * 0.5
        add_box_to_bm(
            bm_ridges,
            size=(ridge_w * 0.92, ridge_w * 1.45, ridge_h * 1.25),
            center=(tip.x, tip.y, tip.z),
            rot_euler=(0.35, 0.0, tip_yaw),
            bevel=0.03,
            bevel_segments=2,
        )

    # 4. Main Horizontal Top Ridge (zhengji / o-mune) if hip roof
    ridge_z = z_eave + roof_height
    if ridge_half_x > 0.08:
        mr_w = ridge_w * 1.35
        mr_h = ridge_h * 1.85
        add_box_to_bm(
            bm_ridges,
            size=(ridge_half_x * 2.0 + mr_w * 0.6, mr_w, mr_h),
            center=(0.0, 0.0, ridge_z + mr_h * 0.36),
            bevel=0.03,
            bevel_segments=2,
        )
        add_box_to_bm(
            bm_ridges,
            size=(ridge_half_x * 2.0 + mr_w * 0.85, mr_w * 0.62, mr_h * 0.38),
            center=(0.0, 0.0, ridge_z + mr_h * 0.95),
            bevel=0.02,
            bevel_segments=2,
        )

        # End finials (onigawara / chiwen / shachihoko)
        bm_finial = bmesh.new()
        for sx in (-1.0, 1.0):
            fx = sx * (ridge_half_x + mr_w * 0.28)
            add_box_to_bm(
                bm_finial,
                size=(mr_w * 0.85, mr_w * 1.25, mr_h * 1.65),
                center=(fx, 0.0, ridge_z + mr_h * 0.88),
                bevel=0.03,
                bevel_segments=2,
            )
            add_cylinder_to_bm(
                bm_finial,
                radius_bottom=mr_w * 0.35,
                radius_top=mr_w * 0.12,
                height=mr_h * 1.15,
                center=(fx + sx * 0.06, 0.0, ridge_z + mr_h * 1.95),
                segments=32,
                rot_euler=(0.0, sx * -0.25, 0.0),
            )
        finalize_bmesh(bm_finial, f"{prefix}_Finials", material=mat_finial, coll=coll, smooth=True, uv_scale=1.5)

    finalize_bmesh(bm_ridges, f"{prefix}_Ridges", material=mat_ridge, coll=coll, smooth=True, uv_scale=1.2)
    return ridge_z
