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

    # Recessed inner sanctuary wall + 4-leaf imperial geshan doors + carved zhichuang windows (zero blank walls)
    bm_metal = bmesh.new()
    bm_gold = bmesh.new()
    gold_mat = mats["metal_gold_leaf"] if style.name.startswith("chinese") else mats["metal_bronze_patina"]

    def _add_rect_trim(bm_target, cx: float, cy: float, cz: float, w: float, h: float, thick: float, depth: float, axis: str = 'Y'):
        if axis == 'Y':
            add_box_to_bm(bm_target, (w, depth, thick), (cx, cy, cz + h * 0.5), bevel=0.004, bevel_segments=1)
            add_box_to_bm(bm_target, (w, depth, thick), (cx, cy, cz - h * 0.5), bevel=0.004, bevel_segments=1)
            add_box_to_bm(bm_target, (thick, depth, h + thick), (cx - w * 0.5, cy, cz), bevel=0.004, bevel_segments=1)
            add_box_to_bm(bm_target, (thick, depth, h + thick), (cx + w * 0.5, cy, cz), bevel=0.004, bevel_segments=1)
        else:
            add_box_to_bm(bm_target, (depth, w, thick), (cx, cy, cz + h * 0.5), bevel=0.004, bevel_segments=1)
            add_box_to_bm(bm_target, (depth, w, thick), (cx, cy, cz - h * 0.5), bevel=0.004, bevel_segments=1)
            add_box_to_bm(bm_target, (depth, thick, h + thick), (cx, cy - w * 0.5, cz), bevel=0.004, bevel_segments=1)
            add_box_to_bm(bm_target, (depth, thick, h + thick), (cx, cy + w * 0.5, cz), bevel=0.004, bevel_segments=1)

    def _add_zhichuang_window(cx: float, cy: float, cz: float, win_w: float, win_h: float, out_sign: float, axis: str = 'Y'):
        if axis == 'Y':
            # Glowing shoji backing pane recessed slightly inside outer muntins
            add_box_to_bm(bm_shoji, (win_w, 0.03, win_h), (cx, cy - out_sign * 0.01, cz))
            out_pos = cy + out_sign * 0.032
            # Outer beveled timber frame
            _add_rect_trim(bm_wood, cx, out_pos, cz, win_w, win_h, 0.068, 0.08, axis='Y')
            # Grid muntins (in front of shoji)
            for mv in range(1, 4):
                mx = cx - win_w * 0.5 + win_w * (mv / 4.0)
                add_box_to_bm(bm_wood, (0.034, 0.048, win_h), (mx, out_pos, cz), bevel=0.004, bevel_segments=1)
            for mh in range(1, 4):
                mz = cz - win_h * 0.5 + win_h * (mh / 4.0)
                add_box_to_bm(bm_wood, (win_w, 0.048, 0.034), (cx, out_pos, mz), bevel=0.004, bevel_segments=1)
            # Diagonal diamond linghua lattice crossbars centered in window
            diag_len = min(win_w, win_h) * 0.58
            for ang in (0.785, -0.785):
                add_box_to_bm(bm_wood, (diag_len, 0.052, 0.032), (cx, out_pos + out_sign * 0.006, cz), (0.0, ang, 0.0), bevel=0.004, bevel_segments=1)
            # Gold corner brackets
            for sx_c in (-1.0, 1.0):
                for sz_c in (-1.0, 1.0):
                    add_box_to_bm(
                        bm_gold, (0.11, 0.025, 0.11),
                        (cx + sx_c * (win_w * 0.5 - 0.04), out_pos + out_sign * 0.032, cz + sz_c * (win_h * 0.5 - 0.04)),
                        bevel=0.005, bevel_segments=1,
                    )
        else:
            add_box_to_bm(bm_shoji, (0.03, win_w, win_h), (cx - out_sign * 0.01, cy, cz))
            out_pos = cx + out_sign * 0.032
            _add_rect_trim(bm_wood, out_pos, cy, cz, win_w, win_h, 0.068, 0.08, axis='X')
            for mv in range(1, 4):
                my = cy - win_w * 0.5 + win_w * (mv / 4.0)
                add_box_to_bm(bm_wood, (0.048, 0.034, win_h), (out_pos, my, cz), bevel=0.004, bevel_segments=1)
            for mh in range(1, 4):
                mz = cz - win_h * 0.5 + win_h * (mh / 4.0)
                add_box_to_bm(bm_wood, (0.048, win_w, 0.034), (out_pos, cy, mz), bevel=0.004, bevel_segments=1)
            diag_len = min(win_w, win_h) * 0.58
            for ang in (0.785, -0.785):
                add_box_to_bm(bm_wood, (0.052, diag_len, 0.032), (out_pos + out_sign * 0.006, cy, cz), (ang, 0.0, 0.0), bevel=0.004, bevel_segments=1)
            for sy_c in (-1.0, 1.0):
                for sz_c in (-1.0, 1.0):
                    add_box_to_bm(
                        bm_gold, (0.025, 0.11, 0.11),
                        (out_pos + out_sign * 0.032, cy + sy_c * (win_w * 0.5 - 0.04), cz + sz_c * (win_h * 0.5 - 0.04)),
                        bevel=0.005, bevel_segments=1,
                    )

    def _add_wainscot_wall_bay(cx: float, cy: float, bay_w: float, out_sign: float, axis: str = 'Y', has_window: bool = False):
        sk_h = 0.78
        if axis == 'Y':
            # Solid wall backing + carved stone kanqiang wainscot base + projecting sill ledge
            add_box_to_bm(bm_wall, (bay_w - 0.18, 0.16, wall_height - 0.16), (cx, cy, z_floor + wall_height * 0.5), bevel=0.008, bevel_segments=2)
            add_box_to_bm(bm_plinth, (bay_w - 0.16, 0.22, sk_h), (cx, cy + out_sign * 0.02, z_floor + sk_h * 0.5), bevel=0.015, bevel_segments=2)
            add_box_to_bm(bm_plinth, (bay_w - 0.12, 0.28, 0.09), (cx, cy + out_sign * 0.06, z_floor + sk_h + 0.03), bevel=0.014, bevel_segments=2)
            # Framed wall molding & dado rail
            add_box_to_bm(bm_wood, (bay_w - 0.20, 0.06, 0.08), (cx, cy + out_sign * 0.085, z_floor + sk_h + 0.11), bevel=0.006)
            if has_window:
                win_w = bay_w * 0.62
                win_h = 1.65
                win_z = z_floor + sk_h + 0.24 + win_h * 0.5
                _add_zhichuang_window(cx, cy + out_sign * 0.08, win_z, win_w, win_h, out_sign=out_sign, axis='Y')
            else:
                _add_rect_trim(bm_wood, cx, cy + out_sign * 0.085, z_floor + sk_h + (wall_height - sk_h - 0.30) * 0.5 + 0.06, bay_w - 0.56, wall_height - sk_h - 0.64, 0.055, 0.045, axis='Y')
        else:
            add_box_to_bm(bm_wall, (0.16, bay_w - 0.18, wall_height - 0.16), (cx, cy, z_floor + wall_height * 0.5), bevel=0.008, bevel_segments=2)
            add_box_to_bm(bm_plinth, (0.22, bay_w - 0.16, sk_h), (cx + out_sign * 0.02, cy, z_floor + sk_h * 0.5), bevel=0.015, bevel_segments=2)
            add_box_to_bm(bm_plinth, (0.28, bay_w - 0.12, 0.09), (cx + out_sign * 0.06, cy, z_floor + sk_h + 0.03), bevel=0.014, bevel_segments=2)
            add_box_to_bm(bm_wood, (0.06, bay_w - 0.20, 0.08), (cx + out_sign * 0.085, cy, z_floor + sk_h + 0.11), bevel=0.006)
            if has_window:
                win_w = bay_w * 0.62
                win_h = 1.65
                win_z = z_floor + sk_h + 0.24 + win_h * 0.5
                _add_zhichuang_window(cx + out_sign * 0.08, cy, win_z, win_w, win_h, out_sign=out_sign, axis='X')
            else:
                _add_rect_trim(bm_wood, cx + out_sign * 0.085, cy, z_floor + sk_h + (wall_height - sk_h - 0.30) * 0.5 + 0.06, bay_w - 0.56, wall_height - sk_h - 0.64, 0.055, 0.045, axis='X')

    inner_hx = hx - 0.15
    inner_hy = hy - 0.55
    for ix in range(bays_x):
        cx = -hx + (ix + 0.5) * bay_width
        is_door = (abs(ix - bays_x // 2) <= 1) if bays_x >= 5 else (ix == bays_x // 2)

        # Front facade (-Y)
        if is_door:
            bay_w = bay_width - 0.24
            # Raised dark timber threshold beam
            add_box_to_bm(bm_dark, (bay_w + 0.08, 0.22, 0.12), (cx, -inner_hy - 0.02, z_floor + 0.06), bevel=0.010)
            door_bot = z_floor + 0.12
            door_h = wall_height * 0.84 - 0.12
            qunban_h = door_h * 0.30
            waist_h = door_h * 0.12
            sash_h = door_h * 0.58
            leaf_w = bay_w / 4.0

            # Glowing shoji backing pane strictly behind muntins
            sash_z = door_bot + qunban_h + waist_h + sash_h * 0.5
            add_box_to_bm(bm_shoji, (bay_w - 0.10, 0.03, sash_h - 0.04), (cx, -inner_hy + 0.015, sash_z))

            # 4 distinct vertical geshan palace door leaves
            for li in range(4):
                lx = cx - bay_w * 0.5 + (li + 0.5) * leaf_w
                lw = leaf_w - 0.028
                # Lower solid carved wainscot panel (qunban) + gold inner frame + embossed boss stud
                qb_z = door_bot + qunban_h * 0.5
                add_box_to_bm(bm_wood, (lw, 0.095, qunban_h), (lx, -inner_hy - 0.005, qb_z), bevel=0.008, bevel_segments=2)
                _add_rect_trim(bm_gold, lx, -inner_hy - 0.056, qb_z, lw * 0.70, qunban_h * 0.64, 0.022, 0.018, axis='Y')
                add_box_to_bm(bm_metal, (0.065, 0.028, 0.065), (lx, -inner_hy - 0.062, qb_z), bevel=0.010, bevel_segments=2)
                # Middle taohuan waist rail
                wt_z = door_bot + qunban_h + waist_h * 0.5
                add_box_to_bm(bm_wood, (lw, 0.105, waist_h), (lx, -inner_hy - 0.012, wt_z), bevel=0.008)
                _add_rect_trim(bm_gold, lx, -inner_hy - 0.068, wt_z, lw * 0.72, waist_h * 0.50, 0.014, 0.014, axis='Y')
                # Upper linghua lattice sash: outer stiles, grid muntins, & diagonal diamond crossbars
                _add_rect_trim(bm_wood, lx, -inner_hy - 0.032, sash_z, lw - 0.02, sash_h - 0.02, 0.044, 0.058, axis='Y')
                add_box_to_bm(bm_wood, (0.024, 0.048, sash_h - 0.04), (lx, -inner_hy - 0.032, sash_z), bevel=0.003, bevel_segments=1)
                for mh in (1, 2, 3):
                    mz = door_bot + qunban_h + waist_h + sash_h * (mh / 4.0)
                    add_box_to_bm(bm_wood, (lw - 0.04, 0.048, 0.024), (lx, -inner_hy - 0.032, mz), bevel=0.003, bevel_segments=1)
                # Diagonal linghua diamond crossbars
                d_len = min(lw * 0.76, sash_h * 0.38)
                for ang in (0.785, -0.785):
                    add_box_to_bm(bm_wood, (d_len, 0.052, 0.022), (lx, -inner_hy - 0.038, sash_z), (0.0, ang, 0.0), bevel=0.003, bevel_segments=1)

            # Carved hengpi / ranma openwork transom grille above door with gold accent bar
            t_bot = door_bot + door_h
            t_h = (z_floor + wall_height) - t_bot
            if t_h > 0.04:
                tz = t_bot + t_h * 0.5
                add_box_to_bm(bm_wall, (bay_width - 0.16, 0.14, t_h), (cx, -inner_hy + 0.02, tz), bevel=0.006, bevel_segments=2)
                rw = bay_width - 0.34
                for ir in range(9):
                    rx = cx - rw * 0.5 + rw * ((ir + 0.5) / 9.0)
                    add_box_to_bm(bm_wood, (0.028, 0.055, t_h - 0.04), (rx, -inner_hy - 0.035, tz), bevel=0.003, bevel_segments=1)
                add_box_to_bm(bm_gold, (rw, 0.062, 0.028), (cx, -inner_hy - 0.040, tz), bevel=0.004, bevel_segments=1)
        else:
            # Outer front bays: stone kanqiang wainscot + carved zhichuang palace window
            _add_wainscot_wall_bay(cx, -inner_hy, bay_width, out_sign=-1.0, axis='Y', has_window=True)

        # Back wall (+Y): wainscot + recessed panel frame (no flat blank slab)
        _add_wainscot_wall_bay(cx, hy - 0.05, bay_width, out_sign=1.0, axis='Y', has_window=False)

    # Left (-X) and Right (+X) side walls: stone kanqiang wainscot + carved zhichuang window on middle bay(s)
    for side in (-1.0, 1.0):
        for iy in range(bays_y):
            cy = -hy + (iy + 0.5) * bay_width
            is_mid = (0 < iy < bays_y - 1) if bays_y >= 3 else True
            _add_wainscot_wall_bay(side * hx, cy, bay_width, out_sign=side, axis='X', has_window=is_mid)

    # Architrave / lintel ring beams, carved quesi spandrel brackets & metallic kugikakushi nail covers
    for side in (-1.0, 1.0):
        add_box_to_bm(bm_wood, (w_x + 0.48, 0.30, 0.32), (0.0, side * hy, z_top - 0.14), bevel=0.015, bevel_segments=2)
        add_box_to_bm(bm_wood, (0.30, w_y + 0.48, 0.32), (side * hx, 0.0, z_top - 0.14), bevel=0.015, bevel_segments=2)

    # Stepped carved quesi openwork spandrel brackets under front & side architrave beams
    for ix in range(bays_x):
        cx = -hx + (ix + 0.5) * bay_width
        for sx_q in (-1.0, 1.0):
            qx = cx + sx_q * (bay_width * 0.5 - 0.36)
            for sy in (-1.0, 1.0):
                add_box_to_bm(bm_wood, (0.34, 0.12, 0.18), (qx, sy * hy, z_top - 0.38), bevel=0.010)
                add_box_to_bm(bm_gold, (0.28, 0.135, 0.036), (qx, sy * hy, z_top - 0.35), bevel=0.005)
    for iy in range(bays_y):
        cy = -hy + (iy + 0.5) * bay_width
        for sy_q in (-1.0, 1.0):
            qy = cy + sy_q * (bay_width * 0.5 - 0.36)
            for sx in (-1.0, 1.0):
                add_box_to_bm(bm_wood, (0.12, 0.34, 0.18), (sx * hx, qy, z_top - 0.38), bevel=0.010)
                add_box_to_bm(bm_gold, (0.135, 0.28, 0.036), (sx * hx, qy, z_top - 0.35), bevel=0.005)

    for ix in range(bays_x + 1):
        kx = -hx + ix * bay_width
        add_box_to_bm(bm_metal, (0.11, 0.04, 0.11), (kx, -hy - 0.16, z_top - 0.14), bevel=0.015, bevel_segments=2)
    finalize_bmesh(bm_metal, "Hall_Metal_Fittings", material=mats[style.finial_material], coll=coll, smooth=True, uv_scale=2.0)

    # Painted frieze beam under brackets with gold-leaf molding trim & rhythmic hecai cartouche frames
    frieze_mat = mats["wood_painted_teal"] if style.name == "chinese" else mat_dark
    bm_frieze = bmesh.new()
    for side in (-1.0, 1.0):
        fy = side * (hy + 0.04)
        fx = side * (hx + 0.04)
        add_box_to_bm(bm_frieze, (w_x + 0.34, 0.22, 0.36), (0.0, fy, z_top + 0.12), bevel=0.01)
        add_box_to_bm(bm_frieze, (0.22, w_y + 0.34, 0.36), (fx, 0.0, z_top + 0.12), bevel=0.01)
        # Upper and lower gold-leaf molding strips
        for dz_g in (-0.16, 0.16):
            add_box_to_bm(bm_gold, (w_x + 0.38, 0.25, 0.036), (0.0, fy, z_top + 0.12 + dz_g), bevel=0.005)
            add_box_to_bm(bm_gold, (0.25, w_y + 0.38, 0.036), (fx, 0.0, z_top + 0.12 + dz_g), bevel=0.005)
    for ix in range(bays_x):
        cx = -hx + (ix + 0.5) * bay_width
        _add_rect_trim(bm_gold, cx, -(hy + 0.16), z_top + 0.12, bay_width * 0.62, 0.20, 0.024, 0.022, axis='Y')
    for iy in range(bays_y):
        cy = -hy + (iy + 0.5) * bay_width
        for sx in (-1.0, 1.0):
            _add_rect_trim(bm_gold, sx * (hx + 0.16), cy, z_top + 0.12, bay_width * 0.62, 0.20, 0.024, 0.022, axis='X')
    finalize_bmesh(bm_frieze, "Hall_Painted_Frieze", material=frieze_mat, coll=coll, smooth=False, uv_scale=1.0)

    # Hanging Imperial Bian'e Hall Plaque centered above the middle front bay
    pl_y = -hy - 0.24
    pl_z = z_top - 0.34
    pl_tilt = (0.20, 0.0, 0.0)
    add_box_to_bm(bm_wood, (1.62, 0.14, 0.80), (0.0, pl_y, pl_z), pl_tilt, bevel=0.018, bevel_segments=2)
    add_box_to_bm(bm_gold, (1.50, 0.155, 0.68), (0.0, pl_y - 0.008, pl_z), pl_tilt, bevel=0.012, bevel_segments=2)
    add_box_to_bm(bm_dark, (1.36, 0.165, 0.54), (0.0, pl_y - 0.014, pl_z), pl_tilt, bevel=0.008)
    # 3 stylized embossed gold calligraphy glyphs across the bian'e tablet
    for gx_c in (-0.40, 0.0, 0.40):
        add_box_to_bm(bm_gold, (0.22, 0.022, 0.042), (gx_c, pl_y - 0.105, pl_z + 0.12), pl_tilt, bevel=0.004)
        add_box_to_bm(bm_gold, (0.042, 0.022, 0.32), (gx_c, pl_y - 0.105, pl_z), pl_tilt, bevel=0.004)
        add_box_to_bm(bm_gold, (0.20, 0.022, 0.036), (gx_c, pl_y - 0.105, pl_z - 0.10), pl_tilt, bevel=0.004)
    finalize_bmesh(bm_gold, "Hall_Gold_Ornament", material=gold_mat, coll=coll, smooth=True, uv_scale=2.0)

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
