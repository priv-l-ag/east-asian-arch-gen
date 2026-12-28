"""Traditional East Asian Temple / Palace Hall generator (Hondō / Daxiong Baodian)."""

from typing import Dict, Tuple

import bmesh
import bpy

from ..brackets import build_bracket_mesh, place_brackets_perimeter
from ..foundation import build_ishigaki_foundation, build_xumizuo_foundation
from ..geometry_utils import (
    add_box_to_bm,
    add_highpoly_pillar_to_bm,
    add_highpoly_plinth_to_bm,
    finalize_bmesh,
    get_or_create_collection,
)
from ..materials import create_material_library
from ..roof import build_curved_roof
from ..styles import get_style


def generate_temple_hall(
    style_name: str = "chinese",
    bays_x: int = 5,
    bays_y: int = 3,
    bay_width: float = 2.6,
    wall_height: float = 4.0,
    double_eave: bool = False,
    tile_density: float = 0.85,
    weathering: float = 0.35,
    pillar_segments: int = 64,
    seed: int = 77,
) -> Tuple[bpy.types.Collection, float]:
    """Generate a photorealistic multi-bay Temple / Palace Hall with curved 3D-tiled hip roof."""
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    coll = get_or_create_collection(f"TempleHall_{style.name}_{bays_x}x{bays_y}")

    mat_wood = mats[style.wood_primary_material]
    mat_dark = mats["wood_dark_timber"]
    mat_wall = mats[style.wall_material]
    mat_shoji = mats[style.window_material]
    mat_stone = mats[style.foundation_material]

    w_x = bays_x * bay_width
    w_y = bays_y * bay_width
    hx = w_x * 0.5
    hy = w_y * 0.5

    # 1. Grounded terrace foundation
    pad_x = w_x + 3.4
    pad_y = w_y + 3.8
    found_h = 1.65 if style.foundation_type == "xumizuo" else 1.35
    if style.foundation_type == "xumizuo":
        cur_z = build_xumizuo_foundation(pad_x, pad_y, found_h, style, mats, coll, tiers=1, include_balustrade=True)
    else:
        cur_z = build_ishigaki_foundation(pad_x, pad_y, found_h, style, mats, coll, seed=seed)

    bm_wood = bmesh.new()
    bm_dark = bmesh.new()
    bm_wall = bmesh.new()
    bm_shoji = bmesh.new()
    bm_plinth = bmesh.new()

    # Porch floor deck
    add_box_to_bm(bm_dark, (w_x + 1.8, w_y + 2.2, 0.14), (0.0, 0.0, cur_z + 0.07), bevel=0.015, bevel_segments=2)
    z_floor = cur_z + 0.14
    z_top = z_floor + wall_height

    # Outer colonnade high-poly entasis columns on carved stone plinths
    col_r = 0.24
    for ix in range(bays_x + 1):
        x = -hx + ix * bay_width
        for iy in range(bays_y + 1):
            if 0 < ix < bays_x and 0 < iy < bays_y:
                continue
            y = -hy + iy * bay_width
            add_highpoly_plinth_to_bm(
                bm_plinth,
                col_radius=col_r,
                height=0.28,
                center=(x, y, z_floor + 0.14),
                segments=pillar_segments,
                style_type=style.foundation_type,
            )
            add_highpoly_pillar_to_bm(
                bm_wood,
                radius_bottom=col_r,
                radius_top=col_r * style.column_taper,
                height=wall_height,
                center=(x, y, z_floor + wall_height * 0.5),
                segments=pillar_segments,
                v_rings=28,
                entasis=0.045,
                collar_bands=True,
                seed=seed + ix * 10 + iy,
            )

    # Recessed inner sanctuary wall + glowing lattice doors on front (-Y)
    inner_hx = hx - 0.15
    inner_hy = hy - 0.55
    for ix in range(bays_x):
        cx = -hx + (ix + 0.5) * bay_width
        is_door = (abs(ix - bays_x // 2) <= 1) if bays_x >= 5 else (ix == bays_x // 2)

        # Front facade
        if is_door:
            # Lower carved door panel
            kh = wall_height * 0.26
            add_box_to_bm(bm_wood, (bay_width - 0.26, 0.10, kh), (cx, -inner_hy, z_floor + kh * 0.5), bevel=0.01, bevel_segments=2)
            # Glowing shoji/lattice window pane (tucked slightly behind muntins)
            sh_h = wall_height * 0.58
            sh_z = z_floor + kh + sh_h * 0.5
            add_box_to_bm(bm_shoji, (bay_width - 0.34, 0.03, sh_h), (cx, -inner_hy + 0.01, sh_z))
            # Fine lattice muntins on the front (-Y) face
            for mv in range(1, 5):
                mx = cx - (bay_width - 0.34) * 0.5 + (bay_width - 0.34) * (mv / 5.0)
                add_box_to_bm(bm_wood, (0.042, 0.055, sh_h), (mx, -inner_hy - 0.025, sh_z), bevel=0.004, bevel_segments=2)
            for mh in range(1, 6):
                mz = (z_floor + kh) + sh_h * (mh / 6.0)
                add_box_to_bm(bm_wood, (bay_width - 0.32, 0.055, 0.036), (cx, -inner_hy - 0.025, mz), bevel=0.004, bevel_segments=2)
            # Carved ranma openwork transom grille above door
            t_bot = z_floor + kh + sh_h
            t_h = (z_floor + wall_height) - t_bot
            if t_h > 0.04:
                tz = t_bot + t_h * 0.5
                add_box_to_bm(bm_wall, (bay_width - 0.16, 0.14, t_h), (cx, -inner_hy + 0.02, tz), bevel=0.006, bevel_segments=2)
                rw = bay_width - 0.34
                for ir in range(7):
                    rx = cx - rw * 0.5 + rw * ((ir + 0.5) / 7.0)
                    add_box_to_bm(bm_wood, (0.032, 0.055, t_h - 0.04), (rx, -inner_hy - 0.035, tz), bevel=0.003, bevel_segments=2)
                add_box_to_bm(bm_wood, (rw, 0.055, 0.030), (cx, -inner_hy - 0.035, tz), bevel=0.003, bevel_segments=2)
        else:
            add_box_to_bm(bm_wall, (bay_width - 0.22, 0.16, wall_height - 0.20), (cx, -inner_hy, z_floor + wall_height * 0.5), bevel=0.008, bevel_segments=2)

        # Back wall solid
        add_box_to_bm(bm_wall, (bay_width - 0.18, 0.18, wall_height - 0.12), (cx, hy - 0.05, z_floor + wall_height * 0.5), bevel=0.008)

    # Left and Right side walls
    for side in (-1.0, 1.0):
        add_box_to_bm(bm_wall, (0.18, w_y - 0.20, wall_height - 0.12), (side * hx, 0.0, z_floor + wall_height * 0.5), bevel=0.008)

    # Architrave / lintel ring beams + metallic kugikakushi nail covers at column joints
    bm_metal = bmesh.new()
    for side in (-1.0, 1.0):
        add_box_to_bm(bm_wood, (w_x + 0.48, 0.30, 0.32), (0.0, side * hy, z_top - 0.14), bevel=0.015, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.30, w_y + 0.48, 0.32), (side * hx, 0.0, z_top - 0.14), bevel=0.015, bevel_segments=2)
    for ix in range(bays_x + 1):
        kx = -hx + ix * bay_width
        add_box_to_bm(bm_metal, (0.11, 0.04, 0.11), (kx, -hy - 0.16, z_top - 0.14), bevel=0.015, bevel_segments=2)
    finalize_bmesh(bm_metal, "Hall_Metal_Fittings", material=mats[style.finial_material], coll=coll, smooth=True, uv_scale=2.0)

    # Painted frieze beam under brackets (distinctive Chinese imperial detail)
    frieze_mat = mats["wood_painted_teal"] if style.name == "chinese" else mat_dark
    bm_frieze = bmesh.new()
    for side in (-1.0, 1.0):
        add_box_to_bm(bm_frieze, (w_x + 0.34, 0.22, 0.36), (0.0, side * (hy + 0.04), z_top + 0.12), bevel=0.01)
        add_box_to_bm(bm_frieze, (0.22, w_y + 0.34, 0.36), (side * (hx + 0.04), 0.0, z_top + 0.12), bevel=0.01)
    finalize_bmesh(bm_frieze, "Hall_Painted_Frieze", material=frieze_mat, coll=coll, smooth=False, uv_scale=1.0)

    # Dougong / Tokyo bracket perimeter
    bracket_mesh = build_bracket_mesh(
        f"Bracket_Hall_{style.name}",
        width=0.78,
        depth=0.74,
        height=0.52,
        layers=style.bracket_layers,
        material=mat_wood,
    )
    place_brackets_perimeter(
        bracket_mesh,
        half_x=hx,
        half_y=hy,
        z_base=z_top + 0.02,
        spacing=bay_width * 0.5,
        coll=coll,
        prefix="Hall_Brk",
    )

    # Main sweeping curved hip roof with 3D instanced tiles
    overhang = 2.15
    roof_hx = hx + overhang
    roof_hy = hy + overhang
    ridge_hx = max(1.6, hx * 0.58)
    roof_h = max(3.2, w_y * 0.44)

    if double_eave:
        # Lower skirt eave
        build_curved_roof(
            half_x=roof_hx,
            half_y=roof_hy,
            ridge_half_x=ridge_hx * 1.15,
            roof_height=roof_h * 0.45,
            z_eave=z_top + 0.36,
            style=style,
            mats=mats,
            coll=coll,
            prefix="Hall_LowerRoof",
            seed=seed,
            tile_density=tile_density,
        )
        # Upper clerestory band
        up_hx = hx * 0.78
        up_hy = hy * 0.78
        up_bot = z_top + roof_h * 0.38
        up_h = 1.65
        add_box_to_bm(bm_wall, (up_hx * 2.0, up_hy * 2.0, up_h), (0.0, 0.0, up_bot + up_h * 0.5), bevel=0.015)
        place_brackets_perimeter(bracket_mesh, up_hx, up_hy, up_bot + up_h - 0.12, bay_width * 0.55, coll, prefix="Hall_UpBrk", scale=(0.82, 0.82, 0.82))
        ridge_z = build_curved_roof(
            half_x=up_hx + 1.85,
            half_y=up_hy + 1.85,
            ridge_half_x=max(1.2, up_hx * 0.62),
            roof_height=roof_h * 0.92,
            z_eave=up_bot + up_h + 0.24,
            style=style,
            mats=mats,
            coll=coll,
            prefix="Hall_UpperRoof",
            seed=seed + 51,
            tile_density=tile_density,
            gable_style=True,
            hanging_bells=True,
        )
    else:
        ridge_z = build_curved_roof(
            half_x=roof_hx,
            half_y=roof_hy,
            ridge_half_x=ridge_hx,
            roof_height=roof_h,
            z_eave=z_top + 0.38,
            style=style,
            mats=mats,
            coll=coll,
            prefix="Hall_Roof",
            seed=seed,
            tile_density=tile_density,
            gable_style=True,
            hanging_bells=True,
        )

    finalize_bmesh(bm_wood, "Hall_Timber_Structure", material=mat_wood, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_dark, "Hall_Deck_Timber", material=mat_dark, coll=coll, smooth=False, uv_scale=0.8)
    finalize_bmesh(bm_wall, "Hall_Walls", material=mat_wall, coll=coll, smooth=False, uv_scale=0.8)
    finalize_bmesh(bm_shoji, "Hall_Shoji_Screens", material=mat_shoji, coll=coll, smooth=False, uv_scale=1.0)
    finalize_bmesh(bm_plinth, "Hall_Column_Plinths", material=mat_stone, coll=coll, smooth=True, uv_scale=1.0)

    return coll, ridge_z + 0.9
