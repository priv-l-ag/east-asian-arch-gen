"""Multi-tier traditional East Asian Pagoda generator (Gojunoto / Chinese Ta)."""

import math
from typing import Dict, Tuple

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
from ..roof import build_curved_roof
from ..styles import get_style


def _add_giboshi_cap(bm: bmesh.types.BMesh, x: float, y: float, z_top: float, radius: float = 0.055) -> None:
    """Sculpted bronze/wood giboshi onion-bud post finial cap."""
    profile = [
        (radius * 0.92, z_top),
        (radius * 1.15, z_top + 0.02),
        (radius * 1.08, z_top + 0.05),
        (radius * 0.86, z_top + 0.07),
        (radius * 1.06, z_top + 0.11),
        (radius * 0.88, z_top + 0.16),
        (radius * 0.42, z_top + 0.21),
        (radius * 0.06, z_top + 0.24),
    ]
    add_lathe_profile_to_bm(bm, profile, center=(x, y, 0.0), segments=28, cap_ends=True)


def _add_balcony_ring(
    bm_wood: bmesh.types.BMesh,
    half_x: float,
    half_y: float,
    z_floor: float,
    depth: float = 0.52,
    rail_h: float = 0.56,
) -> None:
    hx = half_x + depth
    hy = half_y + depth
    # Deck planks perimeter
    add_box_to_bm(bm_wood, (hx * 2.0, hy * 2.0, 0.12), (0.0, 0.0, z_floor - 0.06), bevel=0.012, bevel_segments=2)
    # Outer railing beams (kōran / wangban)
    for side in (-1.0, 1.0):
        # Front/back rails
        add_box_to_bm(bm_wood, (hx * 2.0 + 0.14, 0.088, 0.088), (0.0, side * hy, z_floor + rail_h), bevel=0.016, bevel_segments=2)
        add_box_to_bm(bm_wood, (hx * 2.0, 0.068, 0.058), (0.0, side * hy, z_floor + rail_h * 0.52), bevel=0.01, bevel_segments=2)
        # Left/right rails
        add_box_to_bm(bm_wood, (0.088, hy * 2.0 + 0.14, 0.088), (side * hx, 0.0, z_floor + rail_h), bevel=0.016, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.068, hy * 2.0, 0.058), (side * hx, 0.0, z_floor + rail_h * 0.52), bevel=0.01, bevel_segments=2)

    # Smooth 24-segment rounded balusters & corner posts with giboshi finial caps
    n_posts = max(4, int(round((hx * 2.0) / 0.85)))
    post_r = 0.044
    for i in range(n_posts + 1):
        t = (i / n_posts) * 2.0 - 1.0
        is_corner = (i == 0 or i == n_posts)
        for side in (-1.0, 1.0):
            px, py = t * hx, side * hy
            pr = post_r * (1.18 if is_corner else 1.0)
            add_cylinder_to_bm(bm_wood, pr, pr * 0.96, rail_h + 0.08, (px, py, z_floor + rail_h * 0.5), segments=24)
            if is_corner:
                _add_giboshi_cap(bm_wood, px, py, z_floor + rail_h + 0.04, radius=pr * 1.12)
            if 0 < i < n_posts:
                add_cylinder_to_bm(bm_wood, pr, pr * 0.96, rail_h + 0.08, (side * hx, t * hy, z_floor + rail_h * 0.5), segments=24)


def _add_shoji_wall_side(
    bm_wall: bmesh.types.BMesh,
    bm_frame: bmesh.types.BMesh,
    bm_shoji: bmesh.types.BMesh,
    half_span: float,
    offset_dist: float,
    z_bot: float,
    height: float,
    bays: int,
    side_axis: str,
    side_sign: float,
) -> None:
    """Add paneled plaster wall + centered glowing shoji/lattice doors with solid transom."""
    bay_w = (half_span * 2.0) / bays
    z_mid = z_bot + height * 0.5

    def place_box(bm, w, t, h, along, out, z, bev=0.006):
        if side_axis == 'Y':
            add_box_to_bm(bm, (w, t, h), (along, side_sign * out, z), bevel=bev, bevel_segments=2)
        else:
            add_box_to_bm(bm, (t, w, h), (side_sign * out, along, z), bevel=bev, bevel_segments=2)

    for b in range(bays):
        cx = -half_span + (b + 0.5) * bay_w
        is_center = (b == bays // 2) or (bays >= 5 and abs(b - bays // 2) == 1)

        if is_center:
            # Lower solid timber kick panel
            kick_h = height * 0.24
            place_box(bm_frame, bay_w - 0.14, 0.08, kick_h, cx, offset_dist, z_bot + kick_h * 0.5, 0.006)
            # Glowing translucent shoji paper backing
            sh_h = height * 0.62
            sh_z = z_bot + kick_h + sh_h * 0.5
            place_box(bm_shoji, bay_w - 0.20, 0.03, sh_h - 0.04, cx, offset_dist - 0.02, sh_z, 0.0)
            # Fine vertical & horizontal kumiko mullions
            n_v = 4
            for iv in range(1, n_v):
                mx = cx - (bay_w - 0.20) * 0.5 + (bay_w - 0.20) * (iv / n_v)
                place_box(bm_frame, 0.035, 0.055, sh_h, mx, offset_dist + 0.015, sh_z, 0.003)
            n_h = 5
            for ih in range(1, n_h):
                mz = (z_bot + kick_h) + sh_h * (ih / n_h)
                place_box(bm_frame, bay_w - 0.18, 0.055, 0.032, cx, offset_dist + 0.015, mz, 0.003)
            # Outer door frame
            place_box(bm_frame, bay_w - 0.12, 0.09, 0.07, cx, offset_dist + 0.01, z_bot + kick_h + sh_h, 0.005)
            # Solid transom/ranma infill panel closing gap between door top and upper beam
            transom_bot = z_bot + kick_h + sh_h
            transom_top = z_bot + height - 0.06
            transom_h = transom_top - transom_bot
            if transom_h > 0.01:
                place_box(bm_wall, bay_w - 0.10, 0.12, transom_h + 0.04, cx, offset_dist - 0.02, transom_bot + transom_h * 0.5, 0.004)
        else:
            # Solid lime plaster / lacquered panel
            place_box(bm_wall, bay_w - 0.12, 0.12, height - 0.08, cx, offset_dist - 0.02, z_mid, 0.005)
            # Horizontal decorative waist rail (nageshi)
            place_box(bm_frame, bay_w, 0.09, 0.075, cx, offset_dist + 0.04, z_bot + height * 0.34, 0.006)

        # Upper lintel transom beam (kabuki / kashiranuki)
        place_box(bm_frame, bay_w, 0.12, 0.11, cx, offset_dist + 0.04, z_bot + height - 0.06, 0.008)


def _build_sorin_spire(
    z_base: float,
    spire_height: float,
    mat_metal: bpy.types.Material,
    coll: bpy.types.Collection,
) -> float:
    """Build an authentic high-poly multi-ring pagoda finial spire (sōrin / shā)."""
    bm = bmesh.new()
    # Square dew basin (roban)
    add_box_to_bm(bm, (0.92, 0.92, 0.24), (0.0, 0.0, z_base + 0.12), bevel=0.02, bevel_segments=2)
    add_box_to_bm(bm, (0.68, 0.68, 0.18), (0.0, 0.0, z_base + 0.33), bevel=0.02, bevel_segments=2)
    # Inverted bowl (fukubachi)
    add_cylinder_to_bm(bm, 0.38, 0.16, 0.34, (0.0, 0.0, z_base + 0.59), segments=48)
    # Central tapered bronze shaft (satsu)
    add_cylinder_to_bm(bm, 0.11, 0.055, spire_height, (0.0, 0.0, z_base + spire_height * 0.5), segments=48)
    # Nine sacred rings (kurin)
    ring_start = z_base + spire_height * 0.24
    ring_span = spire_height * 0.50
    for i in range(9):
        t = i / 8.0
        rz = ring_start + t * ring_span
        rr = 0.31 * (1.0 - 0.28 * t)
        add_cylinder_to_bm(bm, rr, rr * 0.92, 0.095, (0.0, 0.0, rz), segments=48)
    # Flame finial & sacred jewel (hōju)
    top_z = z_base + spire_height
    add_cylinder_to_bm(bm, 0.22, 0.08, 0.32, (0.0, 0.0, top_z - 0.22), segments=48)
    add_cylinder_to_bm(bm, 0.08, 0.20, 0.22, (0.0, 0.0, top_z + 0.04), segments=48)
    add_cylinder_to_bm(bm, 0.20, 0.01, 0.42, (0.0, 0.0, top_z + 0.36), segments=48)

    finalize_bmesh(bm, "Pagoda_Sorin_Spire", material=mat_metal, coll=coll, smooth=True, uv_scale=1.5)
    return top_z + 0.55


def generate_pagoda(
    style_name: str = "japanese",
    tiers: int = 5,
    base_width: float = 5.4,
    tile_density: float = 0.85,
    weathering: float = 0.45,
    pillar_segments: int = 64,
    seed: int = 42,
) -> Tuple[bpy.types.Collection, float]:
    """Generate a full photorealistic multi-tier East Asian pagoda.

    Returns (collection, total_height).
    """
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    coll = get_or_create_collection(f"Pagoda_{style.name}_{tiers}T")

    mat_wood = mats[style.wood_primary_material]
    mat_dark = mats["wood_dark_timber"]
    mat_wall = mats[style.wall_material]
    mat_shoji = mats[style.window_material]
    mat_stone = mats[style.foundation_material]
    mat_finial = mats[style.finial_material]

    # 1. Grounded 3D stone foundation
    found_w = base_width + 2.4
    found_h = 1.45 if style.foundation_type == "ishigaki" else 1.25
    if style.foundation_type == "ishigaki":
        cur_z = build_ishigaki_foundation(found_w, found_w, found_h, style, mats, coll, seed=seed)
    else:
        cur_z = build_xumizuo_foundation(found_w, found_w, found_h, style, mats, coll, tiers=1)

    bm_wood = bmesh.new()
    bm_wall = bmesh.new()
    bm_shoji = bmesh.new()
    bm_plinth = bmesh.new()

    bracket_mesh = build_bracket_mesh(
        f"Bracket_{style.name}",
        width=0.68,
        depth=0.64,
        height=0.46,
        layers=style.bracket_layers,
        material=mat_wood,
    )

    tiers = max(2, min(9, int(tiers)))
    base_story_h = 2.65
    taper_ratio = 0.87

    for t in range(tiers):
        scale_t = taper_ratio ** t
        w = base_width * scale_t
        hw = w * 0.5
        story_h = base_story_h * (0.94 ** t)
        bays = 3

        # Balcony ring on tiers 1+ (and low veranda on tier 0)
        balc_depth = 0.56 if t == 0 else 0.48 * scale_t
        _add_balcony_ring(bm_wood, hw, hw, cur_z + 0.08, depth=balc_depth, rail_h=0.58 * max(0.7, scale_t))

        z_wall_bot = cur_z + 0.12
        z_wall_top = z_wall_bot + story_h

        # High-poly entasis columns + carved stone plinth bases
        col_r = max(0.11, 0.19 * scale_t)
        for ix in range(bays + 1):
            x = -hw + w * (ix / bays)
            for iy in range(bays + 1):
                if 0 < ix < bays and 0 < iy < bays:
                    continue
                y = -hw + w * (iy / bays)
                # Carved stone plinth pad (soseki / zhuchu) on ground floor
                if t == 0:
                    add_highpoly_plinth_to_bm(
                        bm_plinth,
                        col_radius=col_r,
                        height=0.22,
                        center=(x, y, z_wall_bot + 0.09),
                        segments=pillar_segments,
                        style_type=style.foundation_type,
                    )
                # High-poly lathed column with entasis & collar moldings
                add_highpoly_pillar_to_bm(
                    bm_wood,
                    radius_bottom=col_r,
                    radius_top=col_r * style.column_taper,
                    height=story_h,
                    center=(x, y, z_wall_bot + story_h * 0.5),
                    segments=pillar_segments,
                    v_rings=24,
                    entasis=0.04,
                    collar_bands=True,
                    seed=seed + t * 100 + ix * 10 + iy,
                )

        # Perimeter tie beams (head beam & mid rail) + solid interior ceiling core so sky never peeks between brackets
        for side in (-1.0, 1.0):
            add_box_to_bm(bm_wood, (w + 0.24, 0.22 * max(0.7, scale_t), 0.22 * max(0.7, scale_t)), (0.0, side * hw, z_wall_top - 0.08), bevel=0.012, bevel_segments=2)
            add_box_to_bm(bm_wood, (0.22 * max(0.7, scale_t), w + 0.24, 0.22 * max(0.7, scale_t)), (side * hw, 0.0, z_wall_top - 0.08), bevel=0.012, bevel_segments=2)
        add_box_to_bm(bm_wood, (w - 0.12, w - 0.12, 0.72 * max(0.7, scale_t)), (0.0, 0.0, z_wall_top + 0.18 * max(0.7, scale_t)))

        # Wall panels & glowing shoji/lattice screens
        for axis, sgn in (('Y', -1.0), ('Y', 1.0), ('X', -1.0), ('X', 1.0)):
            _add_shoji_wall_side(bm_wall, bm_wood, bm_shoji, hw, hw, z_wall_bot, story_h, bays, axis, sgn)

        # Dougong / Tokyo bracket clusters around all 4 eaves
        b_scale = max(0.62, scale_t * 0.92)
        place_brackets_perimeter(
            bracket_mesh,
            half_x=hw,
            half_y=hw,
            z_base=z_wall_top - 0.02,
            spacing=max(0.85, w / bays),
            coll=coll,
            prefix=f"Pagoda_T{t}_Brk",
            scale=(b_scale, b_scale, b_scale),
        )

        # Deep sweeping curved roof with instanced 3D tiles
        overhang = (1.65 + (0.25 if t == 0 else 0.0)) * max(0.68, scale_t ** 0.72)
        roof_half = hw + overhang
        is_top = (t == tiers - 1)
        roof_h = (2.65 if is_top else 1.55) * max(0.68, scale_t ** 0.65)
        z_eave = z_wall_top + 0.34 * b_scale

        # Slightly higher tile density on lower hero tiers
        t_dens = tile_density * (0.95 if t < 3 else 0.80)
        ridge_z = build_curved_roof(
            half_x=roof_half,
            half_y=roof_half,
            ridge_half_x=0.0,  # Square pyramidal pagoda roof
            roof_height=roof_h,
            z_eave=z_eave,
            style=style,
            mats=mats,
            coll=coll,
            prefix=f"Pagoda_T{t}_Roof",
            seed=seed + t * 37,
            tile_density=t_dens,
        )

        if is_top:
            top_z = _build_sorin_spire(ridge_z - 0.12, spire_height=4.4 * max(0.7, base_width / 5.4), mat_metal=mat_finial, coll=coll)
            cur_z = top_z
        else:
            # Next tier rises naturally out of the upper roof slope so there are zero floating gaps
            cur_z = z_eave + roof_h * 0.56

    finalize_bmesh(bm_wood, "Pagoda_Timber_Structure", material=mat_wood, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_wall, "Pagoda_Walls", material=mat_wall, coll=coll, smooth=False, uv_scale=0.8)
    finalize_bmesh(bm_shoji, "Pagoda_Shoji_Screens", material=mat_shoji, coll=coll, smooth=False, uv_scale=1.0)
    finalize_bmesh(bm_plinth, "Pagoda_Column_Plinths", material=mat_stone, coll=coll, smooth=True, uv_scale=1.0)

    return coll, cur_z
