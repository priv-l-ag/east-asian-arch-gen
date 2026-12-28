"""Multi-tier traditional East Asian Pagoda generator (Gojunoto / Chinese Ta).

Includes 64-segment entasis pillars, carved plinths, stepped balcony support brackets
(koshi-gumi), metallic bronze giboshi caps & kugikakushi fittings, carved ranma
openwork transoms, curved dougong/tokyo brackets, AAA-detail roofs, and sorin spire.
"""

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
    """Sculpted metallic bronze/gold giboshi onion-bud post finial cap."""
    profile = [
        (radius * 0.92, z_top),
        (radius * 1.18, z_top + 0.022),
        (radius * 1.10, z_top + 0.052),
        (radius * 0.84, z_top + 0.072),
        (radius * 1.08, z_top + 0.115),
        (radius * 0.88, z_top + 0.165),
        (radius * 0.42, z_top + 0.215),
        (radius * 0.06, z_top + 0.245),
    ]
    add_lathe_profile_to_bm(bm, profile, center=(x, y, 0.0), segments=32, cap_ends=True)


def _add_kugikakushi(
    bm_metal: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    side_axis: str,
    size: float = 0.068,
) -> None:
    """Ornamental hexagonal bronze nail-head cover (kugikakushi) mounted on rails/beams."""
    cx, cy, cz = center
    rot = (math.pi * 0.5, 0.0, 0.0) if side_axis == 'Y' else (0.0, math.pi * 0.5, 0.0)
    add_cylinder_to_bm(bm_metal, size, size * 0.92, 0.024, (cx, cy, cz), segments=6, rot_euler=rot)
    add_cylinder_to_bm(bm_metal, size * 0.45, size * 0.22, 0.038, (cx, cy, cz), segments=12, rot_euler=rot)


def _add_balcony_ring(
    bm_wood: bmesh.types.BMesh,
    bm_metal: bmesh.types.BMesh,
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
        add_box_to_bm(bm_wood, (hx * 2.0 + 0.14, 0.092, 0.092), (0.0, side * hy, z_floor + rail_h), bevel=0.016, bevel_segments=2)
        add_box_to_bm(bm_wood, (hx * 2.0, 0.070, 0.060), (0.0, side * hy, z_floor + rail_h * 0.52), bevel=0.01, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.092, hy * 2.0 + 0.14, 0.092), (side * hx, 0.0, z_floor + rail_h), bevel=0.016, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.070, hy * 2.0, 0.060), (side * hx, 0.0, z_floor + rail_h * 0.52), bevel=0.01, bevel_segments=2)

    # Stepped balcony support brackets (koshi-gumi) beneath the deck perimeter
    n_supp = max(5, int(round((hx * 2.0) / 0.65)))
    for i in range(1, n_supp):
        t = (i / n_supp) * 2.0 - 1.0
        for side in (-1.0, 1.0):
            # Front/back cantilevers
            px = t * hx * 0.94
            add_box_to_bm(bm_wood, (0.09, depth * 1.08, 0.09), (px, side * (half_y + depth * 0.42), z_floor - 0.16), bevel=0.008)
            add_box_to_bm(bm_wood, (0.08, depth * 0.72, 0.08), (px, side * (half_y + depth * 0.28), z_floor - 0.24), bevel=0.008)
            # Left/right cantilevers
            py = t * hy * 0.94
            add_box_to_bm(bm_wood, (depth * 1.08, 0.09, 0.09), (side * (half_x + depth * 0.42), py, z_floor - 0.16), bevel=0.008)
            add_box_to_bm(bm_wood, (depth * 0.72, 0.08, 0.08), (side * (half_x + depth * 0.28), py, z_floor - 0.24), bevel=0.008)

    # Smooth 24-segment rounded balusters & corner posts with metallic bronze giboshi caps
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
                # Metallic bronze giboshi cap on corner posts
                _add_giboshi_cap(bm_metal, px, py, z_floor + rail_h + 0.04, radius=pr * 1.15)
            if 0 < i < n_posts:
                add_cylinder_to_bm(bm_wood, pr, pr * 0.96, rail_h + 0.08, (side * hx, t * hy, z_floor + rail_h * 0.5), segments=24)


def _add_shoji_wall_side(
    bm_wall: bmesh.types.BMesh,
    bm_frame: bmesh.types.BMesh,
    bm_shoji: bmesh.types.BMesh,
    bm_metal: bmesh.types.BMesh,
    half_span: float,
    offset_dist: float,
    z_bot: float,
    height: float,
    bays: int,
    side_axis: str,
    side_sign: float,
) -> None:
    """Add plaster wall + glowing shoji doors + carved ranma transom + bronze kugikakushi."""
    bay_w = (half_span * 2.0) / bays
    z_mid = z_bot + height * 0.5

    def place_box(bm, w, t, h, along, out, z, bev=0.006, rot_along=0.0):
        if side_axis == 'Y':
            add_box_to_bm(bm, (w, t, h), (along, side_sign * out, z), rot_euler=(0.0, rot_along, 0.0), bevel=bev, bevel_segments=2)
        else:
            add_box_to_bm(bm, (t, w, h), (side_sign * out, along, z), rot_euler=(rot_along, 0.0, 0.0), bevel=bev, bevel_segments=2)

    for b in range(bays):
        cx = -half_span + (b + 0.5) * bay_w
        is_center = (b == bays // 2) or (bays >= 5 and abs(b - bays // 2) == 1)

        if is_center:
            # Lower solid timber kick panel with raised trim moldings
            kick_h = height * 0.24
            place_box(bm_frame, bay_w - 0.14, 0.085, kick_h, cx, offset_dist, z_bot + kick_h * 0.5, 0.006)
            place_box(bm_frame, bay_w - 0.10, 0.115, 0.045, cx, offset_dist + 0.015, z_bot + kick_h, 0.006)
            # Outer recessed door jambs
            for sx in (-1.0, 1.0):
                place_box(bm_frame, 0.055, 0.11, height * 0.86, cx + sx * (bay_w * 0.5 - 0.095), offset_dist + 0.01, z_bot + height * 0.43, 0.005)
            # Glowing translucent shoji paper backing
            sh_h = height * 0.58
            sh_z = z_bot + kick_h + sh_h * 0.5
            place_box(bm_shoji, bay_w - 0.20, 0.03, sh_h - 0.03, cx, offset_dist - 0.02, sh_z, 0.0)
            # Fine vertical & horizontal kumiko mullions
            n_v = 4
            for iv in range(1, n_v):
                mx = cx - (bay_w - 0.20) * 0.5 + (bay_w - 0.20) * (iv / n_v)
                place_box(bm_frame, 0.034, 0.058, sh_h, mx, offset_dist + 0.015, sh_z, 0.003)
            n_h = 5
            for ih in range(1, n_h):
                mz = (z_bot + kick_h) + sh_h * (ih / n_h)
                place_box(bm_frame, bay_w - 0.18, 0.058, 0.030, cx, offset_dist + 0.015, mz, 0.003)
            # Outer door head beam
            place_box(bm_frame, bay_w - 0.10, 0.11, 0.068, cx, offset_dist + 0.012, z_bot + kick_h + sh_h, 0.006)

            # Carved ranma openwork transom grille above shoji door
            transom_bot = z_bot + kick_h + sh_h + 0.02
            transom_top = z_bot + height - 0.06
            transom_h = transom_top - transom_bot
            if transom_h > 0.04:
                tz = transom_bot + transom_h * 0.5
                # Solid recessed plaster backing behind carved grille
                place_box(bm_wall, bay_w - 0.10, 0.10, transom_h + 0.04, cx, offset_dist - 0.03, tz, 0.004)
                # Carved vertical & diagonal fretwork slats
                n_r = 7
                rw = bay_w - 0.20
                for ir in range(n_r):
                    rx = cx - rw * 0.5 + rw * ((ir + 0.5) / n_r)
                    place_box(bm_frame, 0.028, 0.052, transom_h, rx, offset_dist + 0.012, tz, 0.003)
                # Center horizontal bar in ranma
                place_box(bm_frame, rw, 0.048, 0.026, cx, offset_dist + 0.014, tz, 0.003)
                # Small bronze decorative boss at ranma center
                k_pos = (cx, side_sign * (offset_dist + 0.042), tz) if side_axis == 'Y' else (side_sign * (offset_dist + 0.042), cx, tz)
                _add_kugikakushi(bm_metal, k_pos, side_axis, size=0.050)
        else:
            # Solid lime plaster / lacquered panel
            place_box(bm_wall, bay_w - 0.12, 0.12, height - 0.08, cx, offset_dist - 0.02, z_mid, 0.005)
            # Horizontal decorative waist rail (nageshi) with bronze kugikakushi nail covers
            z_rail = z_bot + height * 0.34
            place_box(bm_frame, bay_w, 0.095, 0.082, cx, offset_dist + 0.04, z_rail, 0.006)
            for off_f in (-0.32, 0.0, 0.32):
                kx = cx + off_f * bay_w
                k_pos = (kx, side_sign * (offset_dist + 0.088), z_rail) if side_axis == 'Y' else (side_sign * (offset_dist + 0.088), kx, z_rail)
                _add_kugikakushi(bm_metal, k_pos, side_axis, size=0.052)

        # Upper lintel transom beam (kabuki / kashiranuki) with end bronze fitting
        z_lint = z_bot + height - 0.06
        place_box(bm_frame, bay_w, 0.125, 0.115, cx, offset_dist + 0.042, z_lint, 0.008)
        k_pos = (cx, side_sign * (offset_dist + 0.106), z_lint) if side_axis == 'Y' else (side_sign * (offset_dist + 0.106), cx, z_lint)
        _add_kugikakushi(bm_metal, k_pos, side_axis, size=0.058)


def _build_sorin_spire(
    z_base: float,
    spire_height: float,
    mat_metal: bpy.types.Material,
    coll: bpy.types.Collection,
) -> float:
    """Build an authentic high-poly multi-ring pagoda finial spire (sōrin / shā)."""
    bm = bmesh.new()
    add_box_to_bm(bm, (0.92, 0.92, 0.24), (0.0, 0.0, z_base + 0.12), bevel=0.02, bevel_segments=2)
    add_box_to_bm(bm, (0.68, 0.68, 0.18), (0.0, 0.0, z_base + 0.33), bevel=0.02, bevel_segments=2)
    add_cylinder_to_bm(bm, 0.38, 0.16, 0.34, (0.0, 0.0, z_base + 0.59), segments=48)
    add_cylinder_to_bm(bm, 0.11, 0.055, spire_height, (0.0, 0.0, z_base + spire_height * 0.5), segments=48)
    ring_start = z_base + spire_height * 0.24
    ring_span = spire_height * 0.50
    for i in range(9):
        t = i / 8.0
        rz = ring_start + t * ring_span
        rr = 0.31 * (1.0 - 0.28 * t)
        add_cylinder_to_bm(bm, rr, rr * 0.92, 0.095, (0.0, 0.0, rz), segments=48)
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
    """Generate a full photorealistic multi-tier East Asian pagoda."""
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    coll = get_or_create_collection(f"Pagoda_{style.name}_{tiers}T")

    mat_wood = mats[style.wood_primary_material]
    mat_wall = mats[style.wall_material]
    mat_shoji = mats[style.window_material]
    mat_stone = mats[style.foundation_material]
    mat_finial = mats[style.finial_material]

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
    bm_metal = bmesh.new()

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

        balc_depth = 0.56 if t == 0 else 0.48 * scale_t
        _add_balcony_ring(bm_wood, bm_metal, hw, hw, cur_z + 0.08, depth=balc_depth, rail_h=0.58 * max(0.7, scale_t))

        z_wall_bot = cur_z + 0.12
        z_wall_top = z_wall_bot + story_h

        col_r = max(0.11, 0.19 * scale_t)
        for ix in range(bays + 1):
            x = -hw + w * (ix / bays)
            for iy in range(bays + 1):
                if 0 < ix < bays and 0 < iy < bays:
                    continue
                y = -hw + w * (iy / bays)
                if t == 0:
                    add_highpoly_plinth_to_bm(
                        bm_plinth,
                        col_radius=col_r,
                        height=0.22,
                        center=(x, y, z_wall_bot + 0.09),
                        segments=pillar_segments,
                        style_type=style.foundation_type,
                    )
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

        for side in (-1.0, 1.0):
            add_box_to_bm(bm_wood, (w + 0.24, 0.22 * max(0.7, scale_t), 0.22 * max(0.7, scale_t)), (0.0, side * hw, z_wall_top - 0.08), bevel=0.012, bevel_segments=2)
            add_box_to_bm(bm_wood, (0.22 * max(0.7, scale_t), w + 0.24, 0.22 * max(0.7, scale_t)), (side * hw, 0.0, z_wall_top - 0.08), bevel=0.012, bevel_segments=2)
        add_box_to_bm(bm_wood, (w - 0.12, w - 0.12, 0.72 * max(0.7, scale_t)), (0.0, 0.0, z_wall_top + 0.18 * max(0.7, scale_t)))

        for axis, sgn in (('Y', -1.0), ('Y', 1.0), ('X', -1.0), ('X', 1.0)):
            _add_shoji_wall_side(bm_wall, bm_wood, bm_shoji, bm_metal, hw, hw, z_wall_bot, story_h, bays, axis, sgn)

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

        overhang = (1.65 + (0.25 if t == 0 else 0.0)) * max(0.68, scale_t ** 0.72)
        roof_half = hw + overhang
        is_top = (t == tiers - 1)
        roof_h = (2.65 if is_top else 1.55) * max(0.68, scale_t ** 0.65)
        z_eave = z_wall_top + 0.34 * b_scale

        t_dens = tile_density * (0.95 if t < 3 else 0.80)
        ridge_z = build_curved_roof(
            half_x=roof_half,
            half_y=roof_half,
            ridge_half_x=0.0,
            roof_height=roof_h,
            z_eave=z_eave,
            style=style,
            mats=mats,
            coll=coll,
            prefix=f"Pagoda_T{t}_Roof",
            seed=seed + t * 37,
            tile_density=t_dens,
            hanging_bells=True,
        )

        if is_top:
            top_z = _build_sorin_spire(ridge_z - 0.12, spire_height=4.4 * max(0.7, base_width / 5.4), mat_metal=mat_finial, coll=coll)
            cur_z = top_z
        else:
            cur_z = z_eave + roof_h * 0.56

    finalize_bmesh(bm_wood, "Pagoda_Timber_Structure", material=mat_wood, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_wall, "Pagoda_Walls", material=mat_wall, coll=coll, smooth=False, uv_scale=0.8)
    finalize_bmesh(bm_shoji, "Pagoda_Shoji_Screens", material=mat_shoji, coll=coll, smooth=False, uv_scale=1.0)
    finalize_bmesh(bm_plinth, "Pagoda_Column_Plinths", material=mat_stone, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_metal, "Pagoda_Metal_Fittings", material=mat_finial, coll=coll, smooth=True, uv_scale=2.0)

    return coll, cur_z
