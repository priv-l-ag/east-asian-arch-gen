"""Traditional East Asian Garden Pavilion generator (Azumaya / Ting).

Features grounded stone plinth & stairs, 64-segment entasis corner pillars on carved
plinths, perimeter bench seating & railings with bronze giboshi caps, curved brackets,
double-tier rafters + bronze caps, curved 3D-tiled pyramidal roof, hanging bronze
wind bells (fūtaku), sculpted lotus finial, and flanking stone lanterns.
"""

from typing import Tuple

import bmesh
import bpy

from ..brackets import build_bracket_mesh, place_brackets_perimeter
from ..foundation import build_ishigaki_foundation, build_xumizuo_foundation
from ..geometry_utils import (
    add_box_to_bm,
    add_cylinder_to_bm,
    add_highpoly_pillar_to_bm,
    add_highpoly_plinth_to_bm,
    add_lathe_profile_to_bm,
    finalize_bmesh,
    get_or_create_collection,
)
from ..materials import create_material_library
from ..props import build_stone_lantern
from ..roof import build_curved_roof
from ..styles import get_style


def generate_pavilion(
    style_name: str = "japanese",
    width: float = 4.6,
    height: float = 3.2,
    tile_density: float = 0.85,
    weathering: float = 0.45,
    pillar_segments: int = 64,
    include_lanterns: bool = True,
    seed: int = 99,
) -> Tuple[bpy.types.Collection, float]:
    """Generate a high-detail traditional East Asian garden pavilion."""
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    coll = get_or_create_collection(f"Pavilion_{style.name}")

    mat_wood = mats[style.wood_primary_material]
    mat_dark = mats["wood_dark_timber"]
    mat_stone = mats[style.foundation_material]
    mat_metal = mats[style.finial_material]

    hw = width * 0.5
    found_w = width + 1.4
    found_h = 0.85

    if style.foundation_type == "ishigaki":
        cur_z = build_ishigaki_foundation(found_w, found_w, found_h, style, mats, coll, seed=seed)
    else:
        cur_z = build_xumizuo_foundation(found_w, found_w, found_h, style, mats, coll, tiers=1, include_balustrade=False)

    bm_wood = bmesh.new()
    bm_dark = bmesh.new()
    bm_plinth = bmesh.new()
    bm_metal = bmesh.new()

    # Timber floor deck
    add_box_to_bm(bm_dark, (width + 0.55, width + 0.55, 0.14), (0.0, 0.0, cur_z + 0.07), bevel=0.015, bevel_segments=2)
    z_floor = cur_z + 0.14
    z_top = z_floor + height

    # 4 high-poly corner pillars on carved stone plinths
    col_r = 0.20
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            px, py = sx * hw, sy * hw
            add_highpoly_plinth_to_bm(
                bm_plinth,
                col_radius=col_r,
                height=0.24,
                center=(px, py, z_floor + 0.12),
                segments=pillar_segments,
                style_type=style.foundation_type,
            )
            add_highpoly_pillar_to_bm(
                bm_wood,
                radius_bottom=col_r,
                radius_top=col_r * style.column_taper,
                height=height,
                center=(px, py, z_floor + height * 0.5),
                segments=pillar_segments,
                v_rings=24,
                entasis=0.045,
                collar_bands=True,
                seed=seed + int((sx + 2) * 10 + (sy + 2)),
            )

    # Perimeter tie beams & carved knee braces
    for side in (-1.0, 1.0):
        add_box_to_bm(bm_wood, (width + 0.36, 0.24, 0.24), (0.0, side * hw, z_top - 0.12), bevel=0.015, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.24, width + 0.36, 0.24), (side * hw, 0.0, z_top - 0.12), bevel=0.015, bevel_segments=2)

    # Perimeter built-in wooden bench seating & backrest railings (left, right, back)
    seat_h = 0.46
    rail_h = 0.96
    bench_d = 0.52
    for side_x in (-1.0, 1.0):
        bx = side_x * (hw - 0.02)
        add_box_to_bm(bm_wood, (bench_d, width - 0.36, 0.08), (bx - side_x * (bench_d * 0.38), 0.0, z_floor + seat_h), bevel=0.012, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.09, width - 0.24, 0.09), (bx, 0.0, z_floor + rail_h), bevel=0.014, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.07, width - 0.24, 0.07), (bx, 0.0, z_floor + seat_h + 0.26), bevel=0.01)
        for ky in (-0.34, 0.0, 0.34):
            add_cylinder_to_bm(bm_wood, 0.042, 0.040, rail_h, (bx, ky * width, z_floor + rail_h * 0.5), segments=20)

    # Back bench & railing (+Y)
    add_box_to_bm(bm_wood, (width - 0.36, bench_d, 0.08), (0.0, hw - bench_d * 0.38, z_floor + seat_h), bevel=0.012, bevel_segments=2)
    add_box_to_bm(bm_wood, (width - 0.24, 0.09, 0.09), (0.0, hw, z_floor + rail_h), bevel=0.014, bevel_segments=2)
    add_box_to_bm(bm_wood, (width - 0.24, 0.07, 0.07), (0.0, hw, z_floor + seat_h + 0.26), bevel=0.01)
    for kx in (-0.34, 0.0, 0.34):
        add_cylinder_to_bm(bm_wood, 0.042, 0.040, rail_h, (kx * width, hw, z_floor + rail_h * 0.5), segments=20)

    # Sculpted curved bronze giboshi caps on front railing terminations
    for sx in (-1.0, 1.0):
        px, py = sx * hw, -hw + 0.16
        add_cylinder_to_bm(bm_wood, 0.056, 0.052, rail_h + 0.06, (px, py, z_floor + rail_h * 0.5), segments=24)
        z0 = z_floor + rail_h + 0.03
        g_prof = [(0.052, z0), (0.068, z0 + 0.025), (0.050, z0 + 0.065), (0.062, z0 + 0.11), (0.026, z0 + 0.18), (0.006, z0 + 0.21)]
        add_lathe_profile_to_bm(bm_metal, g_prof, center=(px, py, 0.0), segments=28, cap_ends=True)

    # Solid dark interior attic ceiling core so sky never leaks between brackets
    add_box_to_bm(bm_dark, (width - 0.12, width - 0.12, 0.56), (0.0, 0.0, z_top + 0.22))

    # Curved brackets around all 4 eaves
    bracket_mesh = build_bracket_mesh(f"Bracket_Pavilion_{style.name}", 0.72, 0.68, 0.48, style.bracket_layers, mat_wood)
    place_brackets_perimeter(bracket_mesh, half_x=hw, half_y=hw, z_base=z_top, spacing=width * 0.5, coll=coll, prefix="Pav_Brk")

    # Sweeping curved pyramidal 3D-tiled roof with hanging bronze wind bells
    roof_h = 2.45
    ridge_z = build_curved_roof(
        half_x=hw + 1.85,
        half_y=hw + 1.85,
        ridge_half_x=0.0,
        roof_height=roof_h,
        z_eave=z_top + 0.38,
        style=style,
        mats=mats,
        coll=coll,
        prefix="Pav_Roof",
        seed=seed,
        tile_density=tile_density,
        hanging_bells=True,
    )

    # Sculpted bronze/gold lotus roof finial (hōju)
    fin_prof = [
        (0.46, ridge_z - 0.06),
        (0.42, ridge_z + 0.06),
        (0.28, ridge_z + 0.18),
        (0.32, ridge_z + 0.28),
        (0.22, ridge_z + 0.42),
        (0.28, ridge_z + 0.58),
        (0.18, ridge_z + 0.78),
        (0.06, ridge_z + 1.02),
        (0.01, ridge_z + 1.18),
    ]
    add_lathe_profile_to_bm(bm_metal, fin_prof, center=(0.0, 0.0, 0.0), segments=40, cap_ends=True)

    finalize_bmesh(bm_wood, "Pavilion_Timber_Structure", material=mat_wood, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_dark, "Pavilion_Deck_Timber", material=mat_dark, coll=coll, smooth=False, uv_scale=0.8)
    finalize_bmesh(bm_plinth, "Pavilion_Column_Plinths", material=mat_stone, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_metal, "Pavilion_Metal_Finials", material=mat_metal, coll=coll, smooth=True, uv_scale=2.0)

    if include_lanterns:
        build_stone_lantern((-hw - 1.55, -hw - 1.95, 0.0), mats, coll, name="Pavilion_Lantern_L", scale=1.05, glow=True)
        build_stone_lantern((hw + 1.55, -hw - 1.95, 0.0), mats, coll, name="Pavilion_Lantern_R", scale=1.05, glow=True)

    return coll, ridge_z + 1.25
