"""Parametric dougong / tokyo multi-tier timber bracket sets."""

from typing import Optional, Tuple

import bmesh
import bpy
from mathutils import Euler, Vector

from .geometry_utils import add_box_to_bm, create_instance, finalize_bmesh


def build_bracket_mesh(
    name: str,
    width: float = 0.72,
    depth: float = 0.68,
    height: float = 0.48,
    layers: int = 3,
    material: Optional[bpy.types.Material] = None,
) -> bpy.types.Mesh:
    """Create a reusable beveled dougong/tokyo bracket cluster mesh (origin at bottom center).

    Local +Y points outward from the building wall toward the eave.
    """
    if name in bpy.data.meshes:
        return bpy.data.meshes[name]

    bm = bmesh.new()
    bev = 0.008
    layer_h = height / max(1, layers + 0.5)

    # Bottom cap block (daitou / ludou)
    add_box_to_bm(
        bm,
        size=(width * 0.42, width * 0.42, layer_h * 0.72),
        center=(0.0, 0.0, layer_h * 0.36),
        bevel=bev,
    )
    # Tapered bottom collar under bearing block
    add_box_to_bm(
        bm,
        size=(width * 0.32, width * 0.32, layer_h * 0.25),
        center=(0.0, 0.0, layer_h * 0.12),
        bevel=bev * 0.6,
    )

    for i in range(layers):
        t = (i + 1) / layers
        z_arm = layer_h * (0.85 + i * 0.92)
        arm_span_x = width * (0.72 + 0.38 * t)
        out_reach = depth * (0.28 + 0.62 * t)
        arm_t = width * 0.14
        arm_h = layer_h * 0.48

        # Transverse bracket arm (hijiki / gong) running parallel to wall
        add_box_to_bm(
            bm,
            size=(arm_span_x, arm_t, arm_h),
            center=(0.0, out_reach * 0.48, z_arm),
            bevel=bev,
        )
        # Forward cantilever arm (ang / taluki-arm) projecting outward (+Y)
        add_box_to_bm(
            bm,
            size=(arm_t, out_reach * 1.15, arm_h),
            center=(0.0, out_reach * 0.40, z_arm),
            bevel=bev,
        )

        # Small bearing blocks (masu / dou) at arm ends and center
        block_s = width * 0.18
        block_h = layer_h * 0.42
        for sx in (-1.0, 0.0, 1.0):
            add_box_to_bm(
                bm,
                size=(block_s, block_s, block_h),
                center=(sx * (arm_span_x * 0.43), out_reach * 0.48, z_arm + arm_h * 0.80),
                bevel=bev * 0.7,
            )
        # Forward-most bearing block on cantilever
        add_box_to_bm(
            bm,
            size=(block_s, block_s, block_h),
            center=(0.0, out_reach * 0.92, z_arm + arm_h * 0.80),
            bevel=bev * 0.7,
        )

    # Top purlin cradle beam
    z_top = layer_h * (0.85 + (layers - 1) * 0.92) + layer_h * 0.95
    add_box_to_bm(
        bm,
        size=(width * 1.12, width * 0.22, layer_h * 0.38),
        center=(0.0, depth * 0.80, z_top),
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

    # Front (-Y, facing -Y) and Back (+Y, facing +Y)
    for i in range(nx + 1):
        x = -half_x + (2.0 * half_x) * (i / nx)
        # Front (-Y) -> rotate Z by pi so local +Y faces -Y
        rot_f = Euler((0.0, 0.0, 3.14159265), 'XYZ').to_matrix()
        create_instance(f"{prefix}_F_{count}", mesh, Vector((x, -half_y, z_base)), rot_f, scale, coll)
        count += 1
        # Back (+Y) -> local +Y faces +Y
        rot_b = Euler((0.0, 0.0, 0.0), 'XYZ').to_matrix()
        create_instance(f"{prefix}_B_{count}", mesh, Vector((x, half_y, z_base)), rot_b, scale, coll)
        count += 1

    # Left (-X, facing -X) and Right (+X, facing +X), skip exact corners to avoid double-stacking
    for j in range(1, ny):
        y = -half_y + (2.0 * half_y) * (j / ny)
        # Left (-X) -> rotate Z by +pi/2 so local +Y faces -X
        rot_l = Euler((0.0, 0.0, 1.5707963), 'XYZ').to_matrix()
        create_instance(f"{prefix}_L_{count}", mesh, Vector((-half_x, y, z_base)), rot_l, scale, coll)
        count += 1
        # Right (+X) -> rotate Z by -pi/2 so local +Y faces +X
        rot_r = Euler((0.0, 0.0, -1.5707963), 'XYZ').to_matrix()
        create_instance(f"{prefix}_R_{count}", mesh, Vector((half_x, y, z_base)), rot_r, scale, coll)
        count += 1

    return count
