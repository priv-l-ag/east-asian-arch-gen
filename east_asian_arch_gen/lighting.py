"""Cycles photorealistic Nishita sky lighting, gravel courtyard ground, and camera framing."""

import math
from typing import Tuple

import bpy
from mathutils import Vector

from .geometry_utils import get_or_create_collection
from .materials import create_material_library


LIGHTING_PRESETS = {
    "golden_hour": {"sun_elev_deg": 11.5, "sun_rot_deg": 116.0, "strength": 0.44, "air": 2.0, "dust": 2.4, "exposure": -2.15},
    "afternoon": {"sun_elev_deg": 38.0, "sun_rot_deg": 135.0, "strength": 0.42, "air": 1.1, "dust": 1.0, "exposure": -2.9},
    "twilight": {"sun_elev_deg": 5.5, "sun_rot_deg": 118.0, "strength": 0.35, "air": 2.4, "dust": 2.5, "exposure": -1.3},
}


def setup_ground_plane(size: float = 120.0, z: float = 0.0) -> bpy.types.Object:
    mats = create_material_library()
    coll = get_or_create_collection("Environment")
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0.0, 0.0, z))
    ground = bpy.context.active_object
    ground.name = "Ground_Courtyard"
    ground.data.materials.append(mats["ground_gravel"])
    for c in list(ground.users_collection):
        c.objects.unlink(ground)
    coll.objects.link(ground)
    return ground


def setup_world_lighting(preset: str = "golden_hour") -> None:
    cfg = LIGHTING_PRESETS.get(preset, LIGHTING_PRESETS["golden_hour"])
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("ArchWorld")
    world = scene.world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (400, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (180, 0)
    bg.inputs["Strength"].default_value = cfg["strength"]

    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.location = (-120, 0)
    sky.sky_type = 'NISHITA'
    sky.sun_disc = True
    sky.sun_size = math.radians(0.65)
    sky.sun_intensity = 1.0
    sky.sun_elevation = math.radians(cfg["sun_elev_deg"])
    sky.sun_rotation = math.radians(cfg["sun_rot_deg"])
    if "air_density" in sky.inputs:
        sky.inputs["air_density"].default_value = cfg["air"]
    else:
        sky.air_density = cfg["air"]
    if "dust_density" in sky.inputs:
        sky.inputs["dust_density"].default_value = cfg["dust"]
    else:
        sky.dust_density = cfg["dust"]

    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # AgX / Filmic tone mapping
    try:
        scene.view_settings.view_transform = 'AgX'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.view_settings.exposure = cfg["exposure"]


def create_aimed_camera(
    name: str,
    location: Tuple[float, float, float],
    target: Tuple[float, float, float],
    lens_mm: float = 38.0,
    use_dof: bool = False,
    fstop: float = 5.6,
) -> bpy.types.Object:
    coll = get_or_create_collection("Environment")
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens_mm
    cam_data.clip_end = 500.0
    if use_dof:
        cam_data.dof.use_dof = True
        cam_data.dof.focus_distance = (Vector(target) - Vector(location)).length
        cam_data.dof.aperture_fstop = fstop
    cam_obj = bpy.data.objects.new(name, cam_data)
    cam_obj.location = Vector(location)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    coll.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj
    return cam_obj


def configure_cycles_render(
    width: int = 1280,
    height: int = 960,
    samples: int = 48,
) -> None:
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4

    # Enable denoising only if compiled into this Blender build
    try:
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        scene.cycles.use_denoising = False

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
