"""Clean BMesh helpers, micro-bevels, box UV projection, and collection management."""

import math
import random
from typing import Iterable, Optional, Sequence, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def clear_scene() -> None:
    """Remove all objects, meshes, materials, and orphaned collections."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name: str, parent: Optional[bpy.types.Collection] = None) -> bpy.types.Collection:
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    coll = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(coll)
    else:
        parent.children.link(coll)
    return coll


def link_to_collection(obj: bpy.types.Object, coll: bpy.types.Collection) -> None:
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    coll.objects.link(obj)


def apply_box_uv(bm: bmesh.types.BMesh, scale: float = 1.0) -> None:
    """Simple cubic projection UVs so procedural/image textures never stretch."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x, co.y
            elif ax >= ay and ax >= az:
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            loop[uv_layer].uv = (u * scale, v * scale)


def bevel_bm(bm: bmesh.types.BMesh, offset: float = 0.012, segments: int = 2) -> None:
    """Micro-bevel sharp edges so light catches realistic highlights in Cycles."""
    if offset <= 0.0 or not bm.edges:
        return
    sharp_edges = [e for e in bm.edges if len(e.link_faces) == 2]
    if not sharp_edges:
        return
    bmesh.ops.bevel(
        bm,
        geom=sharp_edges,
        offset=offset,
        segments=segments,
        affect='EDGES',
        clamp_overlap=True,
        profile=0.5,
    )


def set_smooth_shading(mesh: bpy.types.Mesh, auto_smooth: bool = True) -> None:
    for poly in mesh.polygons:
        poly.use_smooth = auto_smooth


def finalize_bmesh(
    bm: bmesh.types.BMesh,
    name: str,
    material: Optional[bpy.types.Material] = None,
    coll: Optional[bpy.types.Collection] = None,
    smooth: bool = False,
    uv_scale: float = 1.0,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        set_smooth_shading(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    if material is not None:
        if len(obj.data.materials) == 0:
            obj.data.materials.append(material)
        else:
            obj.data.materials[0] = material
    if coll is None:
        bpy.context.scene.collection.objects.link(obj)
    else:
        coll.objects.link(obj)
    return obj


def add_box_to_bm(
    bm: bmesh.types.BMesh,
    size: Tuple[float, float, float],
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot_euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0,
    bevel_segments: int = 1,
) -> None:
    """Append a beveled rectangular box into an existing BMesh."""
    temp = bmesh.new()
    bmesh.ops.create_cube(temp, size=1.0)
    scale_mat = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.transform(temp, matrix=scale_mat, verts=temp.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            temp,
            geom=list(temp.edges),
            offset=min(bevel, min(size) * 0.25),
            segments=bevel_segments,
            affect='EDGES',
            clamp_overlap=True,
        )
    rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    trans_mat = Matrix.Translation(Vector(center))
    bmesh.ops.transform(temp, matrix=trans_mat @ rot_mat, verts=temp.verts)

    vert_map = {}
    for v in temp.verts:
        vert_map[v] = bm.verts.new(v.co)
    for f in temp.faces:
        try:
            bm.faces.new([vert_map[v] for v in f.verts])
        except ValueError:
            pass
    temp.free()


def add_cylinder_to_bm(
    bm: bmesh.types.BMesh,
    radius_bottom: float,
    radius_top: float,
    height: float,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    segments: int = 16,
    rot_euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    cap_ends: bool = True,
) -> None:
    """Append a tapered cylinder (column, plinth, finial ring) into a BMesh."""
    temp = bmesh.new()
    bmesh.ops.create_cone(
        temp,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=height,
    )
    rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    trans_mat = Matrix.Translation(Vector(center))
    bmesh.ops.transform(temp, matrix=trans_mat @ rot_mat, verts=temp.verts)

    vert_map = {v: bm.verts.new(v.co) for v in temp.verts}
    for f in temp.faces:
        try:
            bm.faces.new([vert_map[v] for v in f.verts])
        except ValueError:
            pass
    temp.free()


def create_instance(
    name: str,
    mesh: bpy.types.Mesh,
    location: Vector,
    rotation_matrix: Optional[Matrix] = None,
    scale: Tuple[float, float, float] = (1.0, 1.0, 1.0),
    coll: Optional[bpy.types.Collection] = None,
) -> bpy.types.Object:
    """Create a lightweight linked mesh instance (crucial for thousands of 3D roof tiles)."""
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    if rotation_matrix is not None:
        obj.rotation_euler = rotation_matrix.to_euler()
    obj.scale = scale
    if coll is None:
        bpy.context.scene.collection.objects.link(obj)
    else:
        coll.objects.link(obj)
    return obj


def build_basis_matrix(tangent_x: Vector, tangent_y: Vector, normal: Vector) -> Matrix:
    """Build a 3x3 orthonormal rotation matrix whose columns are (X, Y, Z)."""
    x = tangent_x.normalized()
    z = normal.normalized()
    y = z.cross(x)
    if y.length < 1e-6:
        y = tangent_y.normalized()
    else:
        y.normalize()
    x = y.cross(z).normalized()
    return Matrix((
        (x.x, y.x, z.x),
        (x.y, y.y, z.y),
        (x.z, y.z, z.z),
    ))


def make_rng(seed: int) -> random.Random:
    return random.Random(seed)
