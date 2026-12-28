"""Parametric sculpted dougong / tokyo multi-tier timber bracket sets.

Includes tapered chamfered bearing blocks (masu / dou) with undercut necking,
curved boat-shaped bracket arms (hijiki / huagong), and sculpted projecting noses (kibana).
"""

from typing import Optional, Tuple

import bmesh
import bpy
from mathutils import Euler, Vector

from .geometry_utils import add_box_to_bm, create_instance, finalize_bmesh


def _add_bearing_block(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    width: float,
    depth: float,
    height: float,
    bev: float = 0.006,
) -> None:
    """Tapered traditional bearing block (masu / dou) with recessed lower necking."""
    cx, cy, cz = center
    # Lower undercut seat (sara / to-kuri)
    add_box_to_bm(bm, (width * 0.78, depth * 0.78, height * 0.36), (cx, cy, cz - height * 0.30), bevel=bev * 0.7)
    # Upper flared lip
    add_box_to_bm(bm, (width, depth, height * 0.64), (cx, cy, cz + height * 0.16), bevel=bev)


def _add_curved_arm(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    span: float,
    thickness: float,
    height: float,
    axis: str = 'X',
    bev: float = 0.006,
) -> None:
    """Curved boat-shaped hijiki / gong arm built with a stepped curved lower belly (kurigata)."""
    cx, cy, cz = center
    segs = 7
    seg_len = span / segs
    for i in range(segs):
        t = (i / max(1, segs - 1)) * 2.0 - 1.0  # -1 .. +1
        # Lower ends curve gracefully upward like a boat hull
        end_rise = (t * t) * height * 0.42
        local_h = height * (1.0 - 0.36 * (t * t))
        off = t * (span * 0.5 - seg_len * 0.5)
        if axis == 'X':
            add_box_to_bm(bm, (seg_len * 1.06, thickness, local_h), (cx + off, cy, cz + end_rise * 0.5), bevel=bev * 0.8)
        else:
            add_box_to_bm(bm, (thickness, seg_len * 1.06, local_h), (cx, cy + off, cz + end_rise * 0.5), bevel=bev * 0.8)


def build_bracket_mesh(
    name: str,
    width: float = 0.72,
    depth: float = 0.68,
    height: float = 0.48,
    layers: int = 3,
    material: Optional[bpy.types.Material] = None,
) -> bpy.types.Mesh:
    """Create a reusable sculpted dougong/tokyo bracket cluster mesh (origin at bottom center).

    Local +Y points outward from the building wall toward the eave.
    """
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    bev = 0.007
    layer_h = height / max(1, layers + 0.5)

    # Bottom capital block (daitou / ludou) with undercut collar
    _add_bearing_block(bm, (0.0, 0.0, layer_h * 0.42), width * 0.44, width * 0.44, layer_h * 0.84, bev=bev)

    for i in range(layers):
        t = (i + 1) / layers
        z_arm = layer_h * (0.90 + i * 0.92)
        arm_span_x = width * (0.76 + 0.40 * t)
        out_reach = depth * (0.30 + 0.62 * t)
        arm_t = width * 0.14
        arm_h = layer_h * 0.52

        # Curved transverse bracket arm (hijiki / gong) running parallel to wall
        _add_curved_arm(bm, (0.0, out_reach * 0.48, z_arm), arm_span_x, arm_t, arm_h, axis='X', bev=bev)
        # Curved forward cantilever arm (ang / taluki-arm) projecting outward (+Y)
        _add_curved_arm(bm, (0.0, out_reach * 0.42, z_arm), out_reach * 1.18, arm_t, arm_h, axis='Y', bev=bev)

        # Sculpted bearing blocks (masu / dou) at arm ends and center
        block_s = width * 0.19
        block_h = layer_h * 0.44
        for sx in (-1.0, 0.0, 1.0):
            _add_bearing_block(
                bm,
                (sx * (arm_span_x * 0.44), out_reach * 0.48, z_arm + arm_h * 0.78),
                block_s, block_s, block_h, bev=bev * 0.7,
            )
        # Forward-most bearing block on cantilever nose
        _add_bearing_block(
            bm,
            (0.0, out_reach * 0.94, z_arm + arm_h * 0.78),
            block_s, block_s, block_h, bev=bev * 0.7,
        )
        # Sculpted projecting beam nose (kibana) tip on top outer cantilever
        if i == layers - 1:
            add_box_to_bm(
                bm,
                size=(arm_t * 0.85, depth * 0.24, arm_h * 0.62),
                center=(0.0, out_reach * 1.08, z_arm + arm_h * 0.15),
                rot_euler=(0.24, 0.0, 0.0),
                bevel=bev * 0.8,
            )

    # Top purlin cradle beam
    z_top = layer_h * (0.90 + (layers - 1) * 0.92) + layer_h * 0.96
    add_box_to_bm(
        bm,
        size=(width * 1.16, width * 0.24, layer_h * 0.40),
        center=(0.0, depth * 0.82, z_top),
        bevel=bev,
    )

    obj = finalize_bmesh(bm, name, material=material, smooth=False, uv_scale=1.5)
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    return mesh


def place_brackets_perimeter(
    mesh: bpy.types.Mesh,
    half_x: float,
    half_y: float,
    z_base: float,
    spacing: float,
    coll: bpy.types.Collection,
    prefix: str = "Bracket",
    scale: Tuple[float, float, float] = (1.0, 1.0, 1.0),
) -> int:
    """Instance dougong/tokyo brackets evenly along all 4 walls facing outward."""
    count = 0
    nx = max(2, int(round((2.0 * half_x) / spacing)))
    ny = max(2, int(round((2.0 * half_y) / spacing)))

    for i in range(nx + 1):
        x = -half_x + (2.0 * half_x) * (i / nx)
        rot_f = Euler((0.0, 0.0, 3.14159265), 'XYZ').to_matrix()
        create_instance(f"{prefix}_F_{count}", mesh, Vector((x, -half_y, z_base)), rot_f, scale, coll)
        count += 1
        rot_b = Euler((0.0, 0.0, 0.0), 'XYZ').to_matrix()
        create_instance(f"{prefix}_B_{count}", mesh, Vector((x, half_y, z_base)), rot_b, scale, coll)
        count += 1

    for j in range(1, ny):
        y = -half_y + (2.0 * half_y) * (j / ny)
        rot_l = Euler((0.0, 0.0, 1.5707963), 'XYZ').to_matrix()
        create_instance(f"{prefix}_L_{count}", mesh, Vector((-half_x, y, z_base)), rot_l, scale, coll)
        count += 1
        rot_r = Euler((0.0, 0.0, -1.5707963), 'XYZ').to_matrix()
        create_instance(f"{prefix}_R_{count}", mesh, Vector((half_x, y, z_base)), rot_r, scale, coll)
        count += 1

    return count
