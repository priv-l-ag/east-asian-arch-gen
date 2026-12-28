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
from ..props import build_courtyard_wall, build_flagstone_path, build_stone_lantern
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
    shrine_approach: bool = False,
) -> Tuple[bpy.types.Collection, float]:
    """Generate a Japanese Myōjin Torii gate (for japanese*) or Chinese Paifang gate (for chinese*)."""
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    coll = get_or_create_collection(f"Gate_{style.name}")

    if style.name.startswith("chinese"):
        return _build_paifang(width, height, style, mats, coll, tile_density, pillar_segments, seed)
    return _build_torii(width, height, style, mats, coll, pillar_segments, shrine_approach=shrine_approach, seed=seed)


def _build_torii(
    width: float,
    height: float,
    style,
    mats,
    coll,
    pillar_segments: int = 64,
    shrine_approach: bool = False,
    seed: int = 12,
) -> Tuple[bpy.types.Collection, float]:
    mat_vermilion = mats["wood_vermilion"]
    mat_black = mats["wood_black_lacquer"]
    mat_stone = mats["stone_granite"]
    mat_bronze = mats["metal_bronze_patina"]
    mat_gold = mats["metal_gold_leaf"]

    bm_red = bmesh.new()
    bm_cap = bmesh.new()
    bm_stone = bmesh.new()
    bm_bronze = bmesh.new()
    bm_gold = bmesh.new()

    hx = width * 0.5
    pillar_r = 0.28
    inward_tilt = 0.065  # Authentic battered pillar lean (korobi)

    # Stepped granite daiza + kamebara bases, tilted nemaki wraps, bronze collars, & high-poly entasis red pillars
    for sx in (-1.0, 1.0):
        px = sx * hx
        tilt_rot = (0.0, -sx * inward_tilt, 0.0)

        # Beveled octagonal granite base slab (daiza)
        daiza_prof = [
            (pillar_r * 2.05, 0.0),
            (pillar_r * 2.02, 0.04),
            (pillar_r * 1.95, 0.13),
            (pillar_r * 1.88, 0.16),
        ]
        add_lathe_profile_to_bm(bm_stone, daiza_prof, center=(px, 0.0, 0.0), segments=8, rot_euler=(0.0, 0.0, math.pi / 8.0), cap_ends=True)

        # Smooth carved granite pedestal (kamebara)
        kamebara_prof = [
            (pillar_r * 1.76, 0.14),
            (pillar_r * 1.70, 0.26),
            (pillar_r * 1.56, 0.39),
            (pillar_r * 1.38, 0.50),
            (pillar_r * 1.22, 0.56),
        ]
        add_lathe_profile_to_bm(bm_stone, kamebara_prof, center=(px, 0.0, 0.0), segments=pillar_segments, cap_ends=True)

        # Tilted black-lacquer lower protective wrap (nemaki) aligned seamlessly to pillar axis
        nemaki_z0 = 0.44
        nemaki_x0 = px - sx * (nemaki_z0 * inward_tilt)
        nemaki_prof = [
            (pillar_r * 1.13, 0.0),
            (pillar_r * 1.12, 0.38),
            (pillar_r * 1.09, 0.72),
            (pillar_r * 1.06, 0.85),
            (pillar_r * 1.03, 0.90),
        ]
        add_lathe_profile_to_bm(bm_cap, nemaki_prof, center=(nemaki_x0, 0.0, nemaki_z0), segments=pillar_segments, rot_euler=tilt_rot, cap_ends=True)

        # Bronze collar ring sealing the top lip of the nemaki wrap
        nemaki_ring_prof = [
            (pillar_r * 1.03, 0.88),
            (pillar_r * 1.09, 0.89),
            (pillar_r * 1.09, 0.94),
            (pillar_r * 1.01, 0.95),
        ]
        add_lathe_profile_to_bm(bm_bronze, nemaki_ring_prof, center=(nemaki_x0, 0.0, nemaki_z0), segments=pillar_segments, rot_euler=tilt_rot, cap_ends=True)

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
            rot_euler=tilt_rot,
        )

        # Molded pillar top collar ring (daiwa) + thin bronze trim band
        daiwa_z = height - 0.12
        daiwa_x = px - sx * (daiwa_z * inward_tilt)
        daiwa_prof = [
            (pillar_r * 0.90, -0.10),
            (pillar_r * 1.08, -0.07),
            (pillar_r * 1.11, 0.02),
            (pillar_r * 1.05, 0.09),
        ]
        add_lathe_profile_to_bm(bm_cap, daiwa_prof, center=(daiwa_x, 0.0, daiwa_z), segments=pillar_segments, cap_ends=True)
        daiwa_trim_prof = [
            (pillar_r * 1.06, -0.12),
            (pillar_r * 1.11, -0.11),
            (pillar_r * 1.11, -0.07),
            (pillar_r * 1.06, -0.06),
        ]
        add_lathe_profile_to_bm(bm_bronze, daiwa_trim_prof, center=(daiwa_x, 0.0, daiwa_z), segments=pillar_segments, cap_ends=True)

    # Lower tie beam (nuki) + opposing tapered wedges (kusabi) + bronze end-cap sleeves
    bm_nuki = bmesh.new()
    nuki_z = height * 0.78
    nuki_span = width + 1.85
    add_box_to_bm(bm_nuki, (nuki_span, 0.22, 0.34), (0.0, 0.0, nuki_z), bevel=0.018, bevel_segments=2)
    finalize_bmesh(bm_nuki, "Torii_Nuki", material=mat_vermilion, coll=coll, smooth=True, uv_scale=0.8, uv_rotate_90=True)
    for sx in (-1.0, 1.0):
        nx = sx * (hx - (nuki_z * inward_tilt))
        # Upper and lower kusabi locking wedges clamping the nuki at each pillar
        add_box_to_bm(bm_cap, (0.78, 0.31, 0.10), (nx, 0.0, nuki_z + 0.19), bevel=0.012, bevel_segments=2)
        add_box_to_bm(bm_cap, (0.72, 0.30, 0.08), (nx, 0.0, nuki_z - 0.19), bevel=0.010, bevel_segments=2)
        # Bronze end-cap sleeve wrapping outer ends of nuki
        add_box_to_bm(bm_bronze, (0.14, 0.245, 0.365), (sx * (nuki_span * 0.5 - 0.05), 0.0, nuki_z), bevel=0.012, bevel_segments=2)

    # Central plaque strut (gakuzuka) running seamlessly from nuki into shimaki (zero gap)
    gakuzuka_h = (height - 0.04) - nuki_z
    add_box_to_bm(bm_red, (0.28, 0.22, gakuzuka_h), (0.0, 0.0, nuki_z + gakuzuka_h * 0.5), bevel=0.015, bevel_segments=2)

    # Detailed hengaku shrine plaque seated on a stepped black-lacquer dai pedestal (zero notch under plaque)
    frame_w, frame_d, frame_h = 0.78, 0.28, 1.00
    add_box_to_bm(bm_cap, (0.86, 0.30, 0.10), (0.0, 0.0, nuki_z + 0.195), bevel=0.012, bevel_segments=2)
    plaque_z = min(height - 0.12 - frame_h * 0.5, nuki_z + 0.24 + frame_h * 0.5)
    add_box_to_bm(bm_cap, (frame_w, frame_d, frame_h), (0.0, 0.0, plaque_z), bevel=0.022, bevel_segments=2)
    for sy in (-1.0, 1.0):
        fy = sy * (frame_d * 0.5 + 0.008)
        # Recessed dark inner panel
        add_box_to_bm(bm_cap, (0.58, 0.02, 0.80), (0.0, fy, plaque_z), bevel=0.006, bevel_segments=1)
        # Raised gold perimeter border strips
        add_box_to_bm(bm_gold, (0.64, 0.028, 0.045), (0.0, fy + sy * 0.006, plaque_z + 0.42), bevel=0.006, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.64, 0.028, 0.045), (0.0, fy + sy * 0.006, plaque_z - 0.42), bevel=0.006, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.045, 0.028, 0.88), (-0.30, fy + sy * 0.006, plaque_z), bevel=0.006, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.045, 0.028, 0.88), (0.30, fy + sy * 0.006, plaque_z), bevel=0.006, bevel_segments=1)
        # 4 decorative bronze corner brackets
        for cx_s in (-1.0, 1.0):
            for cz_s in (-1.0, 1.0):
                add_box_to_bm(
                    bm_bronze,
                    (0.16, 0.036, 0.16),
                    (cx_s * (frame_w * 0.5 - 0.06), fy + sy * 0.010, plaque_z + cz_s * (frame_h * 0.5 - 0.06)),
                    bevel=0.008,
                    bevel_segments=1,
                )
        # Stylized 3D embossed vertical gold calligraphy strokes
        cy = fy + sy * 0.014
        add_box_to_bm(bm_gold, (0.042, 0.024, 0.58), (0.0, cy, plaque_z + 0.02), bevel=0.005, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.28, 0.024, 0.042), (0.0, cy, plaque_z + 0.22), bevel=0.005, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.22, 0.024, 0.038), (0.0, cy, plaque_z + 0.04), bevel=0.005, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.30, 0.024, 0.040), (0.0, cy, plaque_z - 0.14), bevel=0.005, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.036, 0.024, 0.18), (-0.11, cy, plaque_z + 0.04), bevel=0.004, bevel_segments=1)
        add_box_to_bm(bm_gold, (0.036, 0.024, 0.18), (0.11, cy, plaque_z + 0.04), bevel=0.004, bevel_segments=1)

    # Smooth continuous 64-segment curved upper lintels (shimaki + peaked pentagonal kasagi + bronze ridge cap)
    span_top = width + 3.4
    span_kasagi = span_top + 0.45
    segs = 64

    def _add_curved_profile(bm_target, span: float, profile_yz, z_off: float, curve_amp: float = 0.68):
        rings = []
        pn = len(profile_yz)
        for i in range(segs + 1):
            t = (i / segs) * 2.0 - 1.0
            x = t * span * 0.5
            curve = curve_amp * (abs(t) ** 2.4)
            z_base = height + z_off + curve
            ring = [bm_target.verts.new((x, py, z_base + pz)) for py, pz in profile_yz]
            rings.append(ring)
        for i in range(segs):
            a, b = rings[i], rings[i + 1]
            for k in range(pn):
                kn = (k + 1) % pn
                bm_target.faces.new((a[k], a[kn], b[kn], b[k]))
        bm_target.faces.new(list(reversed(rings[0])))
        bm_target.faces.new(rings[-1])

    # Vermilion shimaki sub-lintel
    shimaki_prof = [(-0.22, 0.0), (0.22, 0.0), (0.22, 0.30), (-0.22, 0.30)]
    bm_shimaki = bmesh.new()
    _add_curved_profile(bm_shimaki, span_top, shimaki_prof, z_off=-0.10, curve_amp=0.68)
    bevel_bm(bm_shimaki, offset=0.015, segments=2)
    finalize_bmesh(bm_shimaki, "Torii_Shimaki", material=mat_vermilion, coll=coll, smooth=True, uv_scale=0.8, uv_rotate_90=True)

    # Peaked 6-vertex pitched roof kasagi cap in black lacquer
    kasagi_prof = [
        (-0.26, 0.0),
        (0.26, 0.0),
        (0.38, 0.06),
        (0.38, 0.15),
        (0.0, 0.34),
        (-0.38, 0.15),
        (-0.38, 0.06),
    ]
    bm_kasagi = bmesh.new()
    _add_curved_profile(bm_kasagi, span_kasagi, kasagi_prof, z_off=0.20, curve_amp=0.68 * ((span_kasagi / span_top) ** 2.4))
    bevel_bm(bm_kasagi, offset=0.012, segments=2)
    finalize_bmesh(bm_kasagi, "Torii_Kasagi", material=mat_black, coll=coll, smooth=True, uv_scale=1.0, uv_rotate_90=True)

    # Swept bronze/copper ridge crest crowning the kasagi peak
    ridge_prof = [
        (-0.075, 0.31),
        (0.075, 0.31),
        (0.055, 0.385),
        (0.0, 0.415),
        (-0.055, 0.385),
    ]
    bm_ridge = bmesh.new()
    _add_curved_profile(bm_ridge, span_kasagi + 0.04, ridge_prof, z_off=0.20, curve_amp=0.68 * ((span_kasagi / span_top) ** 2.4))
    bevel_bm(bm_ridge, offset=0.008, segments=1)
    finalize_bmesh(bm_ridge, "Torii_RidgeCrest", material=mat_bronze, coll=coll, smooth=True, uv_scale=1.2)

    # Sacred braided shimenawa straw rope + 3 hanging tassels + 4 zigzag white shide paper streamers
    bm_straw = bmesh.new()
    bm_shide = bmesh.new()
    rope_segs = 48
    ring_segs = 14
    x_attach = hx - (nuki_z * inward_tilt) - pillar_r * 0.72
    z_attach = nuki_z - 0.19
    sag = 0.42
    rope_rings = []
    for i in range(rope_segs + 1):
        t = i / rope_segs
        u = t * 2.0 - 1.0  # -1..1
        rx = u * x_attach
        rz = z_attach - sag * (1.0 - u * u)
        # Tapered twisted rope profile (swells from 0.045m at ends to 0.115m at center)
        base_r = 0.045 + 0.070 * (1.0 - u * u)
        slope = (2.0 * sag * u) / max(0.2, x_attach)
        tangent = Vector((1.0, 0.0, slope)).normalized()
        normal_z = Vector((-tangent.z, 0.0, tangent.x)).normalized()
        side_y = Vector((0.0, 1.0, 0.0))
        ring = []
        for s in range(ring_segs):
            theta = (2.0 * math.pi * s) / ring_segs
            rad = base_r * (1.0 + 0.12 * math.sin(3.0 * theta + 18.0 * t))
            pt = Vector((rx, -0.02, rz)) + side_y * (math.cos(theta) * rad) + normal_z * (math.sin(theta) * rad)
            ring.append(bm_straw.verts.new(pt))
        rope_rings.append(ring)
    for i in range(rope_segs):
        ra, rb = rope_rings[i], rope_rings[i + 1]
        for s in range(ring_segs):
            sn = (s + 1) % ring_segs
            bm_straw.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
    bm_straw.faces.new(list(reversed(rope_rings[0])))
    bm_straw.faces.new(rope_rings[-1])

    # 3 hanging tapered straw tassels
    for u_t in (-0.48, 0.0, 0.48):
        tx = u_t * x_attach
        tz = z_attach - sag * (1.0 - u_t * u_t) - 0.06
        add_cylinder_to_bm(bm_straw, 0.018, 0.046, 0.30, (tx, -0.02, tz - 0.15), segments=12)

    # 4 hanging white zigzag shide paper streamers
    for u_s in (-0.70, -0.24, 0.24, 0.70):
        sx_p = u_s * x_attach
        sz_top = z_attach - sag * (1.0 - u_s * u_s) - 0.05
        for k_s in range(4):
            off_x = (0.045 if k_s % 2 == 0 else -0.045)
            add_box_to_bm(
                bm_shide,
                size=(0.095, 0.010, 0.145),
                center=(sx_p + off_x * 0.65, -0.03, sz_top - 0.08 - k_s * 0.115),
                rot_euler=(0.08 * (-1 if k_s % 2 == 0 else 1), 0.34 * (1 if k_s % 2 == 0 else -1), 0.0),
                bevel=0.002,
                bevel_segments=1,
            )

    finalize_bmesh(bm_straw, "Torii_Shimenawa", material=mats["straw_shimenawa"], coll=coll, smooth=True, uv_scale=1.8)
    finalize_bmesh(bm_shide, "Torii_Shide", material=mats["paper_shide"], coll=coll, smooth=False, uv_scale=1.0)

    finalize_bmesh(bm_red, "Torii_Vermilion", material=mat_vermilion, coll=coll, smooth=True, uv_scale=0.8)
    finalize_bmesh(bm_cap, "Torii_DarkCap", material=mat_black, coll=coll, smooth=True, uv_scale=1.0)
    finalize_bmesh(bm_stone, "Torii_StoneBases", material=mat_stone, coll=coll, smooth=True, uv_scale=0.8)
    finalize_bmesh(bm_bronze, "Torii_BronzeHardware", material=mat_bronze, coll=coll, smooth=True, uv_scale=1.5)
    finalize_bmesh(bm_gold, "Torii_TabletGold", material=mat_gold, coll=coll, smooth=False, uv_scale=1.2)

    if shrine_approach:
        build_flagstone_path(
            y_start=-12.0, y_end=18.0, width=3.2,
            mats=mats, coll=coll, name="Torii_SandoPath", seed=seed + 3,
        )
        lantern_positions = (
            (-3.35, -4.8, 0.0),
            (3.35, -4.8, 0.0),
            (-3.15, 5.5, 0.0),
            (3.15, 5.5, 0.0),
            (-3.05, 12.5, 0.0),
            (3.05, 12.5, 0.0),
        )
        for idx, lpos in enumerate(lantern_positions):
            build_stone_lantern(lpos, mats, coll, name=f"Torii_Lantern_{idx}", scale=1.05, glow=True)
        build_courtyard_wall((-18.0, 0.6), (-3.85, 0.6), 1.95, style, mats, coll, name="Torii_WingWall_L", seed=seed + 21)
        build_courtyard_wall((3.85, 0.6), (18.0, 0.6), 1.95, style, mats, coll, name="Torii_WingWall_R", seed=seed + 22)

    return coll, height + 1.25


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
