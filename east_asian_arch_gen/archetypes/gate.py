"""Traditional East Asian Gates: Japanese Myōjin Torii and Chinese Paifang."""

import math
from typing import Tuple

import bmesh
import bpy

from ..brackets import build_bracket_mesh
from ..geometry_utils import (
    add_box_to_bm,
    add_cylinder_to_bm,
    add_highpoly_pillar_to_bm,
    add_lathe_profile_to_bm,
    bevel_bm,
    create_instance,
    finalize_bmesh,
    get_or_create_collection,
)
from ..materials import create_material_library
from ..roof import build_curved_roof
from ..styles import get_style
from mathutils import Euler, Vector


def generate_gate(
    style_name: str = "japanese_shrine",
    width: float = 5.2,
    height: float = 6.2,
    tile_density: float = 0.85,
    weathering: float = 0.40,
    pillar_segments: int = 64,
    seed: int = 12,
) -> Tuple[bpy.types.Collection, float]:
    """Generate a Japanese Myōjin Torii gate (for japanese*) or Chinese Paifang gate (for chinese*)."""
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    coll = get_or_create_collection(f"Gate_{style.name}")

    if style.name.startswith("chinese"):
        return _build_paifang(width, height, style, mats, coll, tile_density, pillar_segments, seed)
    return _build_torii(width, height, style, mats, coll, pillar_segments)


def _build_torii(width: float, height: float, style, mats, coll, pillar_segments: int = 64) -> Tuple[bpy.types.Collection, float]:
    mat_vermilion = mats["wood_vermilion"]
    mat_dark = mats["wood_dark_timber"]
    mat_stone = mats["stone_ishigaki"]
    mat_gold = mats["metal_gold_leaf"]

    bm_red = bmesh.new()
    bm_cap = bmesh.new()
    bm_stone = bmesh.new()
    bm_gold = bmesh.new()

    hx = width * 0.5
    pillar_r = 0.28
    inward_tilt = 0.065  # Authentic battered pillar lean (korobi)

    # Lathed stone bases (kamebara) + black lower wrap (nemaki) + high-poly entasis red pillars (hashira)
    for sx in (-1.0, 1.0):
        px = sx * hx
        kamebara_prof = [
            (pillar_r * 1.72, 0.0),
            (pillar_r * 1.66, 0.14),
            (pillar_r * 1.54, 0.30),
            (pillar_r * 1.40, 0.44),
            (pillar_r * 1.24, 0.50),
        ]
        add_lathe_profile_to_bm(bm_stone, kamebara_prof, center=(px, 0.0, 0.0), segments=pillar_segments, cap_ends=True)

        nemaki_prof = [
            (pillar_r * 1.15, 0.44),
            (pillar_r * 1.14, 0.80),
            (pillar_r * 1.10, 1.15),
            (pillar_r * 1.07, 1.24),
            (pillar_r * 1.02, 1.28),
        ]
        add_lathe_profile_to_bm(bm_cap, nemaki_prof, center=(px, 0.0, 0.0), segments=pillar_segments, cap_ends=True)

        top_x = px - sx * (height * inward_tilt)
        mid_x = (px + top_x) * 0.5
        add_highpoly_pillar_to_bm(
            bm_red,
            radius_bottom=pillar_r,
            radius_top=pillar_r * 0.84,
            height=height,
            center=(mid_x, 0.0, height * 0.5 + 0.20),
            segments=pillar_segments,
            v_rings=28,
            entasis=0.035,
            collar_bands=False,
            rot_euler=(0.0, -sx * inward_tilt, 0.0),
        )
        # Molded pillar collar ring (daiwa) at top
        daiwa_prof = [
            (pillar_r * 0.90, -0.09),
            (pillar_r * 1.08, -0.06),
            (pillar_r * 1.10, 0.02),
            (pillar_r * 1.04, 0.09),
        ]
        add_lathe_profile_to_bm(bm_cap, daiwa_prof, center=(top_x, 0.0, height - 0.12), segments=pillar_segments, cap_ends=True)

    # Lower tie beam (nuki) + locking wedges (kusabi)
    nuki_z = height * 0.78
    add_box_to_bm(bm_red, (width + 1.85, 0.22, 0.34), (0.0, 0.0, nuki_z), bevel=0.018, bevel_segments=2)
    for sx in (-1.0, 1.0):
        nx = sx * (hx - (nuki_z * inward_tilt))
        add_box_to_bm(bm_cap, (0.76, 0.30, 0.12), (nx, 0.0, nuki_z + 0.20), bevel=0.01, bevel_segments=2)

    # Central plaque strut (gakuzuka) + gilded tablet frame
    add_box_to_bm(bm_red, (0.28, 0.22, height * 0.20), (0.0, 0.0, (nuki_z + height) * 0.5), bevel=0.015, bevel_segments=2)
    add_box_to_bm(bm_cap, (0.68, 0.26, 0.92), (0.0, 0.0, (nuki_z + height) * 0.5), bevel=0.02, bevel_segments=2)
    add_box_to_bm(bm_gold, (0.50, 0.28, 0.72), (0.0, 0.0, (nuki_z + height) * 0.5), bevel=0.015, bevel_segments=2)

    # Smooth continuous 64-segment curved upper lintel (shimaki + dark kasagi cap) with beveled edges
    span_top = width + 3.4
    segs = 64

    def _add_curved_beam(bm_target, z_off: float, depth_y: float, thick_z: float):
        rings = []
        for i in range(segs + 1):
            t = (i / segs) * 2.0 - 1.0
            x = t * span_top * 0.5
            curve = 0.68 * (abs(t) ** 2.4)
            z_bot = height + z_off + curve
            z_top = z_bot + thick_z
            hy = depth_y * 0.5
            v0 = bm_target.verts.new((x, -hy, z_bot))
            v1 = bm_target.verts.new((x, hy, z_bot))
            v2 = bm_target.verts.new((x, hy, z_top))
            v3 = bm_target.verts.new((x, -hy, z_top))
            rings.append((v0, v1, v2, v3))
        for i in range(segs):
            a, b = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm_target.faces.new((a[k], a[kn], b[kn], b[k]))
        bm_target.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
        bm_target.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))

    bm_shimaki = bmesh.new()
    _add_curved_beam(bm_shimaki, z_off=-0.10, depth_y=0.44, thick_z=0.30)
    bevel_bm(bm_shimaki, offset=0.015, segments=2)
    finalize_bmesh(bm_shimaki, "Torii_Shimaki", material=mat_vermilion, coll=coll, smooth=True, uv_scale=0.8)

    bm_kasagi = bmesh.new()
    _add_curved_beam(bm_kasagi, z_off=0.20, depth_y=0.64, thick_z=0.28)
    bevel_bm(bm_kasagi, offset=0.015, segments=2)
    finalize_bmesh(bm_kasagi, "Torii_Kasagi", material=mat_dark, coll=coll, smooth=True, uv_scale=1.0)

    finalize_bmesh(bm_red, "Torii_Vermilion", material=mat_vermilion, coll=coll, smooth=True, uv_scale=0.8)
    finalize_bmesh(bm_cap, "Torii_DarkCap", material=mat_dark, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_stone, "Torii_StoneBases", material=mat_stone, coll=coll, smooth=True, uv_scale=0.8)
    finalize_bmesh(bm_gold, "Torii_TabletGold", material=mat_gold, coll=coll, smooth=False, uv_scale=1.2)

    return coll, height + 1.2


def _build_paifang(width: float, height: float, style, mats, coll, tile_density: float, pillar_segments: int, seed: int) -> Tuple[bpy.types.Collection, float]:
    mat_wood = mats[style.wood_primary_material]
    mat_stone = mats[style.foundation_material]
    mat_frieze = mats["wood_painted_teal"]

    bm_wood = bmesh.new()
    bm_stone = bmesh.new()
    bm_frieze = bmesh.new()

    center_span = width * 0.52
    side_span = width * 0.34
    xs = [-(center_span * 0.5 + side_span), -center_span * 0.5, center_span * 0.5, center_span * 0.5 + side_span]
    hs = [height * 0.78, height, height, height * 0.78]

    for idx, (x, h) in enumerate(zip(xs, hs)):
        # Drum-style carved stone base (baogushi)
        add_box_to_bm(bm_stone, (0.72, 1.35, 0.85), (x, 0.0, 0.425), bevel=0.035, bevel_segments=2)
        add_highpoly_pillar_to_bm(
            bm_wood,
            radius_bottom=0.22,
            radius_top=0.19,
            height=h,
            center=(x, 0.0, h * 0.5),
            segments=pillar_segments,
            v_rings=24,
            entasis=0.035,
            collar_bands=True,
            seed=seed + idx,
        )

    # Crossbeams & painted plaques
    add_box_to_bm(bm_wood, (center_span + 0.4, 0.28, 0.34), (0.0, 0.0, height * 0.80), bevel=0.015)
    add_box_to_bm(bm_frieze, (center_span - 0.5, 0.20, 0.62), (0.0, 0.0, height * 0.90), bevel=0.012)
    for sx in (-1.0, 1.0):
        cx = sx * (center_span * 0.5 + side_span * 0.5)
        add_box_to_bm(bm_wood, (side_span + 0.3, 0.24, 0.28), (cx, 0.0, height * 0.66), bevel=0.012)
        add_box_to_bm(bm_frieze, (side_span - 0.3, 0.18, 0.48), (cx, 0.0, height * 0.73), bevel=0.01)

    bracket_mesh = build_bracket_mesh(f"Bracket_Paifang_{style.name}", 0.58, 0.54, 0.38, 2, mat_wood)
    for x in (xs[1], xs[2]):
        create_instance(f"PF_Brk_F_{x:.1f}", bracket_mesh, Vector((x, -0.22, height - 0.10)), Euler((0, 0, math.pi)).to_matrix(), (0.85, 0.85, 0.85), coll)
        create_instance(f"PF_Brk_B_{x:.1f}", bracket_mesh, Vector((x, 0.22, height - 0.10)), Euler((0, 0, 0)).to_matrix(), (0.85, 0.85, 0.85), coll)

    # Main central curved glazed mini-roof
    ridge_z = build_curved_roof(
        half_x=center_span * 0.5 + 1.25,
        half_y=1.45,
        ridge_half_x=center_span * 0.42,
        roof_height=1.55,
        z_eave=height + 0.14,
        style=style,
        mats=mats,
        coll=coll,
        prefix="Paifang_MainRoof",
        seed=seed,
        tile_density=tile_density,
    )

    finalize_bmesh(bm_wood, "Paifang_Timber", material=mat_wood, coll=coll, smooth=True, uv_scale=0.8)
    finalize_bmesh(bm_stone, "Paifang_StoneBases", material=mat_stone, coll=coll, smooth=False, uv_scale=0.8)
    finalize_bmesh(bm_frieze, "Paifang_Frieze", material=mat_frieze, coll=coll, smooth=False, uv_scale=1.0)
    return coll, ridge_z + 0.6
