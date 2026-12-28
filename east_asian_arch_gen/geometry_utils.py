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


def apply_box_uv(bm: bmesh.types.BMesh, scale: float = 1.0, rotate_90: bool = False) -> None:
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
            if rotate_90:
                loop[uv_layer].uv = (v * scale, u * scale)
            else:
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
    uv_rotate_90: bool = False,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm, scale=uv_scale, rotate_90=uv_rotate_90)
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
    bevel_segments: int = 2,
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
    segments: int = 32,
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


def add_lathe_profile_to_bm(
    bm: bmesh.types.BMesh,
    profile_rz: Sequence[Tuple[float, float]],
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    segments: int = 64,
    rot_euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    radial_noise: float = 0.0,
    seed: int = 0,
    cap_ends: bool = True,
) -> None:
    """Revolve a list of (radius, z_local) profile points around local Z with clean quad rings."""
    if len(profile_rz) < 2:
        return
    rng = random.Random(seed) if radial_noise > 0.0 else None
    rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    trans_mat = Matrix.Translation(Vector(center))
    xform = trans_mat @ rot_mat

    rings = []
    for r, z_loc in profile_rz:
        r_safe = max(0.0005, r)
        ring = []
        for s in range(segments):
            ang = (2.0 * math.pi * s) / segments
            dr = rng.uniform(-radial_noise, radial_noise) if rng is not None else 0.0
            rad = max(0.0005, r_safe + dr)
            co = xform @ Vector((math.cos(ang) * rad, math.sin(ang) * rad, z_loc))
            ring.append(bm.verts.new(co))
        rings.append(ring)

    for i in range(len(rings) - 1):
        ra = rings[i]
        rb = rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            try:
                bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
            except ValueError:
                pass

    if cap_ends:
        bot_z = profile_rz[0][1]
        top_z = profile_rz[-1][1]
        v_bot = bm.verts.new(xform @ Vector((0.0, 0.0, bot_z)))
        v_top = bm.verts.new(xform @ Vector((0.0, 0.0, top_z)))
        r_bot = rings[0]
        r_top = rings[-1]
        for s in range(segments):
            sn = (s + 1) % segments
            try:
                bm.faces.new((r_bot[sn], r_bot[s], v_bot))
            except ValueError:
                pass
            try:
                bm.faces.new((r_top[s], r_top[sn], v_top))
            except ValueError:
                pass


def add_highpoly_pillar_to_bm(
    bm: bmesh.types.BMesh,
    radius_bottom: float,
    radius_top: float,
    height: float,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    segments: int = 64,
    v_rings: int = 28,
    entasis: float = 0.045,
    collar_bands: bool = True,
    rot_euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    radial_noise: float = 0.0,
    seed: int = 0,
) -> None:
    """Build a museum-grade high-poly East Asian pillar with entasis curve and collar moldings.

    Origin is at the vertical center of the pillar, matching add_cylinder_to_bm.
    """
    z_min = -height * 0.5
    profile = []

    if collar_bands:
        # Lower molded collar / astragal band
        profile.extend([
            (radius_bottom * 1.07, z_min),
            (radius_bottom * 1.10, z_min + height * 0.015),
            (radius_bottom * 1.08, z_min + height * 0.032),
            (radius_bottom * 1.02, z_min + height * 0.044),
        ])

    t_start = 0.048 if collar_bands else 0.0
    t_end = 0.942 if collar_bands else 1.0

    for i in range(v_rings + 1):
        u = i / v_rings
        t = t_start + u * (t_end - t_start)
        z = z_min + t * height
        # Linear taper + authentic convex entasis (dōbari / juansha) peaking near t=0.30
        r_lin = radius_bottom + (radius_top - radius_bottom) * t
        swell = entasis * radius_bottom * math.sin(math.pi * (t ** 0.72))
        # Subtle necking near the very top below the capital collar
        neck = -0.025 * radius_top * (max(0.0, (t - 0.86) / 0.14) ** 2.0)
        profile.append((r_lin + swell + neck, z))

    if collar_bands:
        # Upper necking astragal and flared capital seat band
        z_max = height * 0.5
        profile.extend([
            (radius_top * 0.97, z_min + height * 0.952),
            (radius_top * 1.06, z_min + height * 0.964),
            (radius_top * 1.08, z_min + height * 0.980),
            (radius_top * 1.04, z_max),
        ])

    add_lathe_profile_to_bm(
        bm,
        profile_rz=profile,
        center=center,
        segments=segments,
        rot_euler=rot_euler,
        radial_noise=radial_noise,
        seed=seed,
        cap_ends=True,
    )


def add_highpoly_plinth_to_bm(
    bm: bmesh.types.BMesh,
    col_radius: float,
    height: float,
    center: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    segments: int = 64,
    style_type: str = "japanese",
) -> None:
    """Build a 64-segment carved stone column base (soseki / Chinese zhuchu lotus drum)."""
    cx, cy, cz = center
    z_bot = cz - height * 0.5

    # Beveled square stone sub-pad
    pad_h = height * 0.26
    pad_w = col_radius * 3.15
    add_box_to_bm(
        bm,
        size=(pad_w, pad_w, pad_h),
        center=(cx, cy, z_bot + pad_h * 0.5),
        bevel=min(0.02, pad_h * 0.22),
        bevel_segments=2,
    )

    drum_z0 = z_bot + pad_h * 0.85
    dh = height - pad_h * 0.85
    if style_type == "xumizuo":
        # Chinese carved lotus drum (zhuchu) with ogee belly and recessed collar
        profile = [
            (col_radius * 1.56, drum_z0),
            (col_radius * 1.60, drum_z0 + dh * 0.14),
            (col_radius * 1.50, drum_z0 + dh * 0.28),
            (col_radius * 1.56, drum_z0 + dh * 0.48),
            (col_radius * 1.44, drum_z0 + dh * 0.68),
            (col_radius * 1.24, drum_z0 + dh * 0.84),
            (col_radius * 1.28, drum_z0 + dh * 0.92),
            (col_radius * 1.16, drum_z0 + dh),
        ]
    else:
        # Japanese granite soseki with chamfered drum and flat seat
        profile = [
            (col_radius * 1.52, drum_z0),
            (col_radius * 1.50, drum_z0 + dh * 0.22),
            (col_radius * 1.42, drum_z0 + dh * 0.48),
            (col_radius * 1.32, drum_z0 + dh * 0.72),
            (col_radius * 1.18, drum_z0 + dh * 0.90),
            (col_radius * 1.12, drum_z0 + dh),
        ]

    add_lathe_profile_to_bm(bm, profile_rz=profile, center=(cx, cy, 0.0), segments=segments, cap_ends=True)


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
