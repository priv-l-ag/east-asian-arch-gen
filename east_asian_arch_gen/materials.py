"""Photorealistic Cycles/EEVEE PBR material library (Blender 4.0+ Principled BSDF).

Automatically detects and wires real photogrammetry PBR image texture sets
(Poly Haven CC0 and Quixel Megascans / Fab naming conventions) from `textures/<slot>/`,
falling back seamlessly to rich procedural shaders if maps are absent.
"""

import math
import os
from typing import Dict, Optional, Tuple

import bpy

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_TEXTURE_DIR = os.path.join(REPO_ROOT, "textures")
IMAGE_EXTS = (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".exr")


def _set_input(node: bpy.types.Node, name: str, value) -> None:
    if name in node.inputs:
        node.inputs[name].default_value = value


def _new_material(name: str):
    if name in bpy.data.materials:
        return bpy.data.materials[name], None, None
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (760, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (420, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf


def _find_pbr_maps(slot_name: str, texture_dir: Optional[str] = None) -> Dict[str, str]:
    """Auto-detect PBR maps supporting both Poly Haven and Quixel Megascans filenames."""
    base_dir = texture_dir or DEFAULT_TEXTURE_DIR
    slot_dir = os.path.join(base_dir, slot_name)
    if not os.path.isdir(slot_dir):
        return {}

    files = [
        f for f in os.listdir(slot_dir)
        if os.path.isfile(os.path.join(slot_dir, f)) and f.lower().endswith(IMAGE_EXTS)
    ]
    found: Dict[str, str] = {}
    patterns = {
        "albedo": ("albedo", "basecolor", "diff", "diffuse", "_col", "color"),
        "roughness": ("roughness", "rough"),
        "normal": ("nor_gl", "normal", "_nrm", "nrm"),
        "ao": ("_ao", "ao.", "ambient"),
        "disp": ("disp", "height", "bump"),
    }
    for fname in sorted(files):
        low = fname.lower()
        for channel, keys in patterns.items():
            if channel in found:
                continue
            if any(k in low for k in keys):
                found[channel] = os.path.join(slot_dir, fname)
    return found


def _load_image_node(nt: bpy.types.NodeTree, filepath: str, non_color: bool, loc: Tuple[int, int]):
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.location = loc
    img = bpy.data.images.load(filepath, check_existing=True)
    if non_color:
        try:
            img.colorspace_settings.name = 'Non-Color'
        except Exception:
            pass
    tex.image = img
    return tex


def _add_uv_mapping(nt: bpy.types.NodeTree, scale=(1.0, 1.0, 1.0), rot_z: float = 0.0):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-1080, 0)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-880, 0)
    mp.inputs["Scale"].default_value = scale
    if rot_z != 0.0:
        mp.inputs["Rotation"].default_value = (0.0, 0.0, rot_z)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def _add_tex_coord(nt: bpy.types.NodeTree, scale=(1.0, 1.0, 1.0)):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-950, 0)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-760, 0)
    mp.inputs["Scale"].default_value = scale
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def _add_ao_darken(nt: bpy.types.NodeTree, base_socket, bsdf, distance: float = 0.45, factor: float = 0.52):
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = distance
    ao.location = (-120, 300)

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (60, 300)
    ramp.color_ramp.elements[0].position = 0.14
    ramp.color_ramp.elements[0].color = (0.16, 0.14, 0.12, 1.0)
    ramp.color_ramp.elements[1].position = 0.88
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(ao.outputs["AO"], ramp.inputs["Fac"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs["Factor"].default_value = factor
    mix.location = (220, 180)
    nt.links.new(base_socket, mix.inputs[6])
    nt.links.new(ramp.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])


def _build_image_pbr_material(
    name: str,
    maps: Dict[str, str],
    uv_scale: Tuple[float, float, float] = (1.0, 1.0, 1.0),
    tint: Optional[Tuple[float, float, float]] = None,
    tint_factor: float = 0.0,
    roughness_mult: float = 1.0,
    normal_strength: float = 1.0,
    metallic: float = 0.0,
    coat: float = 0.0,
    coat_roughness: float = 0.22,
    ao_factor: float = 0.50,
    per_object_variation: bool = False,
    bump_strength: float = 0.14,
    desaturate_albedo: float = 0.0,
    uv_rot_z: float = 0.0,
    albedo_contrast: float = 1.0,
    edge_wear: float = 0.0,
    ground_grime: float = 0.0,
    moss_up: float = 0.0,
    macro_breakup: float = 0.0,
) -> bpy.types.Material:
    mat, nt, bsdf = _new_material(name)
    if nt is None:
        return mat

    vec = _add_uv_mapping(nt, scale=uv_scale, rot_z=uv_rot_z)

    # Albedo
    albedo_tex = _load_image_node(nt, maps["albedo"], non_color=False, loc=(-620, 220))
    nt.links.new(vec, albedo_tex.inputs["Vector"])
    color_out = albedo_tex.outputs["Color"]

    # Optional desaturation before tinting so lacquered wood & granite inherit scanned luminance grain cleanly
    if desaturate_albedo > 0.0:
        desat = nt.nodes.new("ShaderNodeHueSaturation")
        desat.location = (-460, 220)
        desat.inputs["Saturation"].default_value = max(0.0, min(1.0, 1.0 - desaturate_albedo))
        nt.links.new(color_out, desat.inputs["Color"])
        color_out = desat.outputs["Color"]

    # Soften extreme grain contrast for painted/lacquered finishes while keeping organic wood pores
    if albedo_contrast < 0.999:
        c_mix = nt.nodes.new("ShaderNodeMix")
        c_mix.data_type = 'RGBA'
        c_mix.blend_type = 'MIX'
        c_mix.inputs["Factor"].default_value = max(0.0, min(1.0, 1.0 - albedo_contrast))
        c_mix.location = (-400, 220)
        nt.links.new(color_out, c_mix.inputs[6])
        c_mix.inputs[7].default_value = (0.85, 0.85, 0.85, 1.0)
        color_out = c_mix.outputs[2]

    # Optional multiply tint (e.g. rich aged cedar or vermilion lacquer over scanned wood pores)
    if tint is not None and tint_factor > 0.0:
        t_mix = nt.nodes.new("ShaderNodeMix")
        t_mix.data_type = 'RGBA'
        t_mix.blend_type = 'MULTIPLY'
        t_mix.inputs["Factor"].default_value = tint_factor
        t_mix.location = (-340, 240)
        nt.links.new(color_out, t_mix.inputs[6])
        t_mix.inputs[7].default_value = (*tint, 1.0)
        color_out = t_mix.outputs[2]

    # Shared world-space geometry node for Forza weathering layers
    geom = None
    if edge_wear > 0.0 or ground_grime > 0.0 or moss_up > 0.0 or macro_breakup > 0.0:
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        geom.location = (-980, 560)

    # World-space macro breakup to eliminate visible texture tiling on large grounds/walls
    macro_noise_out = None
    if macro_breakup > 0.0 and geom is not None:
        m_noise = nt.nodes.new("ShaderNodeTexNoise")
        m_noise.location = (-740, 680)
        m_noise.inputs["Scale"].default_value = 0.35
        m_noise.inputs["Detail"].default_value = 5.0
        m_noise.inputs["Roughness"].default_value = 0.6
        nt.links.new(geom.outputs["Position"], m_noise.inputs["Vector"])
        macro_noise_out = m_noise.outputs["Fac"]

        m_val = nt.nodes.new("ShaderNodeMapRange")
        m_val.location = (-520, 680)
        m_val.inputs["To Min"].default_value = 1.0 - 0.16 * macro_breakup
        m_val.inputs["To Max"].default_value = 1.0 + 0.14 * macro_breakup
        nt.links.new(macro_noise_out, m_val.inputs["Value"])

        m_hsv = nt.nodes.new("ShaderNodeHueSaturation")
        m_hsv.location = (-280, 420)
        nt.links.new(m_val.outputs["Result"], m_hsv.inputs["Value"])
        nt.links.new(color_out, m_hsv.inputs["Color"])
        color_out = m_hsv.outputs["Color"]

    # Ground rain-splash grime & damp darkening near z = 0..1.35m
    if ground_grime > 0.0 and geom is not None:
        g_sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        g_sep.location = (-760, 480)
        nt.links.new(geom.outputs["Position"], g_sep.inputs["Vector"])

        g_map = nt.nodes.new("ShaderNodeMapRange")
        g_map.clamp = True
        g_map.location = (-580, 480)
        g_map.inputs["From Min"].default_value = 0.0
        g_map.inputs["From Max"].default_value = 1.35
        g_map.inputs["To Min"].default_value = 1.0
        g_map.inputs["To Max"].default_value = 0.0
        nt.links.new(g_sep.outputs["Z"], g_map.inputs["Value"])

        g_noise = nt.nodes.new("ShaderNodeTexNoise")
        g_noise.location = (-760, 340)
        g_noise.inputs["Scale"].default_value = 4.0
        g_noise.inputs["Detail"].default_value = 6.0
        nt.links.new(geom.outputs["Position"], g_noise.inputs["Vector"])

        g_mul = nt.nodes.new("ShaderNodeMath")
        g_mul.operation = 'MULTIPLY'
        g_mul.use_clamp = True
        g_mul.location = (-400, 480)
        nt.links.new(g_map.outputs["Result"], g_mul.inputs[0])
        nt.links.new(g_noise.outputs["Fac"], g_mul.inputs[1])

        g_scale = nt.nodes.new("ShaderNodeMath")
        g_scale.operation = 'MULTIPLY'
        g_scale.use_clamp = True
        g_scale.location = (-240, 480)
        g_scale.inputs[1].default_value = ground_grime
        nt.links.new(g_mul.outputs["Value"], g_scale.inputs[0])

        g_mix = nt.nodes.new("ShaderNodeMix")
        g_mix.data_type = 'RGBA'
        g_mix.blend_type = 'MULTIPLY'
        g_mix.location = (-80, 420)
        nt.links.new(g_scale.outputs["Value"], g_mix.inputs["Factor"])
        nt.links.new(color_out, g_mix.inputs[6])
        g_mix.inputs[7].default_value = (0.38, 0.35, 0.30, 1.0)
        color_out = g_mix.outputs[2]

    # Subtle upward-facing moss on horizontal stone ledges & damp ground edges
    if moss_up > 0.0 and geom is not None:
        n_sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        n_sep.location = (-760, 820)
        nt.links.new(geom.outputs["Normal"], n_sep.inputs["Vector"])

        n_map = nt.nodes.new("ShaderNodeMapRange")
        n_map.clamp = True
        n_map.location = (-580, 820)
        n_map.inputs["From Min"].default_value = 0.50
        n_map.inputs["From Max"].default_value = 0.85
        n_map.inputs["To Min"].default_value = 0.0
        n_map.inputs["To Max"].default_value = 1.0
        nt.links.new(n_sep.outputs["Z"], n_map.inputs["Value"])

        ms_noise = nt.nodes.new("ShaderNodeTexNoise")
        ms_noise.location = (-760, 960)
        ms_noise.inputs["Scale"].default_value = 5.5
        ms_noise.inputs["Detail"].default_value = 8.0
        nt.links.new(geom.outputs["Position"], ms_noise.inputs["Vector"])

        ms_mul = nt.nodes.new("ShaderNodeMath")
        ms_mul.operation = 'MULTIPLY'
        ms_mul.use_clamp = True
        ms_mul.location = (-400, 860)
        nt.links.new(n_map.outputs["Result"], ms_mul.inputs[0])
        nt.links.new(ms_noise.outputs["Fac"], ms_mul.inputs[1])

        ms_scale = nt.nodes.new("ShaderNodeMath")
        ms_scale.operation = 'MULTIPLY'
        ms_scale.use_clamp = True
        ms_scale.location = (-240, 860)
        ms_scale.inputs[1].default_value = moss_up
        nt.links.new(ms_mul.outputs["Value"], ms_scale.inputs[0])

        ms_mix = nt.nodes.new("ShaderNodeMix")
        ms_mix.data_type = 'RGBA'
        ms_mix.location = (-40, 620)
        nt.links.new(ms_scale.outputs["Value"], ms_mix.inputs["Factor"])
        nt.links.new(color_out, ms_mix.inputs[6])
        ms_mix.inputs[7].default_value = (0.055, 0.105, 0.038, 1.0)
        color_out = ms_mix.outputs[2]

    # Pointiness edge wear on beveled timber/lacquer corners
    edge_mask_out = None
    if edge_wear > 0.0 and geom is not None:
        ew_ramp = nt.nodes.new("ShaderNodeValToRGB")
        ew_ramp.location = (-560, 1080)
        ew_ramp.color_ramp.elements[0].position = 0.51
        ew_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        ew_ramp.color_ramp.elements[1].position = 0.58
        ew_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
        nt.links.new(geom.outputs["Pointiness"], ew_ramp.inputs["Fac"])

        ew_noise = nt.nodes.new("ShaderNodeTexNoise")
        ew_noise.location = (-560, 1240)
        ew_noise.inputs["Scale"].default_value = 18.0
        ew_noise.inputs["Detail"].default_value = 8.0
        nt.links.new(geom.outputs["Position"], ew_noise.inputs["Vector"])

        ew_mul = nt.nodes.new("ShaderNodeMath")
        ew_mul.operation = 'MULTIPLY'
        ew_mul.use_clamp = True
        ew_mul.location = (-320, 1120)
        nt.links.new(ew_ramp.outputs["Color"], ew_mul.inputs[0])
        nt.links.new(ew_noise.outputs["Fac"], ew_mul.inputs[1])

        ew_scale = nt.nodes.new("ShaderNodeMath")
        ew_scale.operation = 'MULTIPLY'
        ew_scale.use_clamp = True
        ew_scale.location = (-160, 1120)
        ew_scale.inputs[1].default_value = edge_wear
        nt.links.new(ew_mul.outputs["Value"], ew_scale.inputs[0])
        edge_mask_out = ew_scale.outputs["Value"]

        ew_hsv = nt.nodes.new("ShaderNodeHueSaturation")
        ew_hsv.location = (-20, 420)
        ew_hsv.inputs["Saturation"].default_value = 0.65
        ew_hsv.inputs["Value"].default_value = 1.28
        nt.links.new(color_out, ew_hsv.inputs["Color"])

        ew_mix = nt.nodes.new("ShaderNodeMix")
        ew_mix.data_type = 'RGBA'
        ew_mix.location = (80, 420)
        nt.links.new(edge_mask_out, ew_mix.inputs["Factor"])
        nt.links.new(color_out, ew_mix.inputs[6])
        nt.links.new(ew_hsv.outputs["Color"], ew_mix.inputs[7])
        color_out = ew_mix.outputs[2]

    # Per-instance brightness jitter (essential for realistic instanced ceramic roof tiles)
    if per_object_variation:
        obj_info = nt.nodes.new("ShaderNodeObjectInfo")
        obj_info.location = (-620, 460)
        val_map = nt.nodes.new("ShaderNodeMapRange")
        val_map.location = (-400, 460)
        val_map.inputs["To Min"].default_value = 0.72
        val_map.inputs["To Max"].default_value = 1.24
        nt.links.new(obj_info.outputs["Random"], val_map.inputs["Value"])

        hsv = nt.nodes.new("ShaderNodeHueSaturation")
        hsv.location = (-160, 220)
        nt.links.new(val_map.outputs["Result"], hsv.inputs["Value"])
        nt.links.new(color_out, hsv.inputs["Color"])
        color_out = hsv.outputs["Color"]

    # Baked AO map multiply if present
    if "ao" in maps:
        ao_tex = _load_image_node(nt, maps["ao"], non_color=True, loc=(-620, 40))
        nt.links.new(vec, ao_tex.inputs["Vector"])
        ao_mix = nt.nodes.new("ShaderNodeMix")
        ao_mix.data_type = 'RGBA'
        ao_mix.blend_type = 'MULTIPLY'
        ao_mix.inputs["Factor"].default_value = 0.65
        ao_mix.location = (-220, 120)
        nt.links.new(color_out, ao_mix.inputs[6])
        nt.links.new(ao_tex.outputs["Color"], ao_mix.inputs[7])
        color_out = ao_mix.outputs[2]

    _add_ao_darken(nt, color_out, bsdf, distance=0.45, factor=ao_factor)

    # Roughness (with optional macro breakup & edge-wear scuff)
    if "roughness" in maps:
        r_tex = _load_image_node(nt, maps["roughness"], non_color=True, loc=(-620, -140))
        nt.links.new(vec, r_tex.inputs["Vector"])
        r_sock = r_tex.outputs["Color"]
        if abs(roughness_mult - 1.0) > 0.01:
            r_mul = nt.nodes.new("ShaderNodeMath")
            r_mul.operation = 'MULTIPLY'
            r_mul.use_clamp = True
            r_mul.inputs[1].default_value = roughness_mult
            r_mul.location = (-280, -140)
            nt.links.new(r_sock, r_mul.inputs[0])
            r_sock = r_mul.outputs["Value"]
        if macro_noise_out is not None:
            r_mac = nt.nodes.new("ShaderNodeMapRange")
            r_mac.location = (-120, -240)
            r_mac.inputs["To Min"].default_value = -0.14 * macro_breakup
            r_mac.inputs["To Max"].default_value = 0.14 * macro_breakup
            nt.links.new(macro_noise_out, r_mac.inputs["Value"])
            r_add = nt.nodes.new("ShaderNodeMath")
            r_add.operation = 'ADD'
            r_add.use_clamp = True
            r_add.location = (60, -180)
            nt.links.new(r_sock, r_add.inputs[0])
            nt.links.new(r_mac.outputs["Result"], r_add.inputs[1])
            r_sock = r_add.outputs["Value"]
        if edge_mask_out is not None:
            r_ew = nt.nodes.new("ShaderNodeMath")
            r_ew.operation = 'MULTIPLY_ADD'
            r_ew.use_clamp = True
            r_ew.location = (220, -180)
            r_ew.inputs[1].default_value = 0.22
            nt.links.new(edge_mask_out, r_ew.inputs[0])
            nt.links.new(r_sock, r_ew.inputs[2])
            r_sock = r_ew.outputs["Value"]
        nt.links.new(r_sock, bsdf.inputs["Roughness"])

    # Normal map (+ optional displacement micro-bump)
    norm_socket = None
    if "normal" in maps:
        n_tex = _load_image_node(nt, maps["normal"], non_color=True, loc=(-620, -380))
        nt.links.new(vec, n_tex.inputs["Vector"])
        n_map = nt.nodes.new("ShaderNodeNormalMap")
        n_map.location = (-260, -360)
        n_map.inputs["Strength"].default_value = normal_strength
        nt.links.new(n_tex.outputs["Color"], n_map.inputs["Color"])
        norm_socket = n_map.outputs["Normal"]

    if "disp" in maps and bump_strength > 0.0:
        d_tex = _load_image_node(nt, maps["disp"], non_color=True, loc=(-620, -620))
        nt.links.new(vec, d_tex.inputs["Vector"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.location = (80, -380)
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.012
        nt.links.new(d_tex.outputs["Color"], bump.inputs["Height"])
        if norm_socket is not None:
            nt.links.new(norm_socket, bump.inputs["Normal"])
        norm_socket = bump.outputs["Normal"]

    if norm_socket is not None:
        nt.links.new(norm_socket, bsdf.inputs["Normal"])

    _set_input(bsdf, "Metallic", metallic)
    _set_input(bsdf, "Specular IOR Level", 0.52)
    _set_input(bsdf, "Coat Weight", coat)
    _set_input(bsdf, "Coat Roughness", coat_roughness)
    return mat


def _build_wood(
    name: str,
    color_dark: Tuple[float, float, float],
    color_light: Tuple[float, float, float],
    roughness: float = 0.62,
    coat: float = 0.0,
    coat_roughness: float = 0.25,
    bump_strength: float = 0.14,
    weathering: float = 0.45,
) -> bpy.types.Material:
    mat, nt, bsdf = _new_material(name)
    if nt is None:
        return mat

    vec = _add_tex_coord(nt, scale=(16.0, 16.0, 1.4))
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-540, 120)
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.65
    noise.inputs["Distortion"].default_value = 1.1
    nt.links.new(vec, noise.inputs["Vector"])

    fine = nt.nodes.new("ShaderNodeTexNoise")
    fine.location = (-540, -140)
    fine.inputs["Scale"].default_value = 42.0
    fine.inputs["Detail"].default_value = 6.0
    nt.links.new(vec, fine.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-260, 140)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*color_dark, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (*color_light, 1.0)
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])

    _add_ao_darken(nt, ramp.outputs["Color"], bsdf, distance=0.5, factor=0.35 + 0.35 * weathering)

    rough_ramp = nt.nodes.new("ShaderNodeMapRange")
    rough_ramp.location = (-40, -80)
    rough_ramp.inputs["To Min"].default_value = max(0.18, roughness - 0.14)
    rough_ramp.inputs["To Max"].default_value = min(0.95, roughness + 0.16)
    nt.links.new(noise.outputs["Fac"], rough_ramp.inputs["Value"])
    nt.links.new(rough_ramp.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (140, -240)
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.008
    nt.links.new(fine.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    _set_input(bsdf, "Specular IOR Level", 0.45)
    _set_input(bsdf, "Coat Weight", coat)
    _set_input(bsdf, "Coat Roughness", coat_roughness)
    return mat


def _build_tile(
    name: str,
    color_a: Tuple[float, float, float],
    color_b: Tuple[float, float, float],
    roughness: float,
    metallic: float = 0.0,
    coat: float = 0.0,
    coat_roughness: float = 0.12,
    moss_tint: bool = False,
    weathering: float = 0.45,
) -> bpy.types.Material:
    mat, nt, bsdf = _new_material(name)
    if nt is None:
        return mat

    obj_info = nt.nodes.new("ShaderNodeObjectInfo")
    obj_info.location = (-760, 260)

    vec = _add_tex_coord(nt, scale=(3.5, 3.5, 3.5))
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-540, -20)
    noise.inputs["Scale"].default_value = 14.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.62
    nt.links.new(vec, noise.inputs["Vector"])

    mix_rand = nt.nodes.new("ShaderNodeMath")
    mix_rand.operation = 'MULTIPLY_ADD'
    mix_rand.location = (-440, 220)
    mix_rand.inputs[1].default_value = 0.65
    nt.links.new(obj_info.outputs["Random"], mix_rand.inputs[0])
    nt.links.new(noise.outputs["Fac"], mix_rand.inputs[2])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-240, 180)
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = (*color_a, 1.0)
    ramp.color_ramp.elements[1].position = 1.15
    ramp.color_ramp.elements[1].color = (*color_b, 1.0)
    nt.links.new(mix_rand.outputs["Value"], ramp.inputs["Fac"])

    color_out = ramp.outputs["Color"]

    if moss_tint and weathering > 0.15:
        moss_mix = nt.nodes.new("ShaderNodeMix")
        moss_mix.data_type = 'RGBA'
        moss_mix.location = (-20, 180)
        moss_ramp = nt.nodes.new("ShaderNodeValToRGB")
        moss_ramp.location = (-260, 40)
        moss_ramp.color_ramp.elements[0].position = 0.62 - 0.12 * weathering
        moss_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        moss_ramp.color_ramp.elements[1].position = 0.85
        moss_ramp.color_ramp.elements[1].color = (0.35 * weathering, 0.35 * weathering, 0.35 * weathering, 1.0)
        nt.links.new(noise.outputs["Fac"], moss_ramp.inputs["Fac"])
        nt.links.new(moss_ramp.outputs["Color"], moss_mix.inputs["Factor"])
        nt.links.new(color_out, moss_mix.inputs[6])
        moss_mix.inputs[7].default_value = (0.08, 0.11, 0.055, 1.0)
        color_out = moss_mix.outputs[2]

    _add_ao_darken(nt, color_out, bsdf, distance=0.22, factor=0.52)

    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.location = (-40, -100)
    rough_map.inputs["To Min"].default_value = max(0.08, roughness - 0.10)
    rough_map.inputs["To Max"].default_value = min(0.92, roughness + 0.14)
    nt.links.new(noise.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (140, -240)
    bump.inputs["Strength"].default_value = 0.10
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    _set_input(bsdf, "Metallic", metallic)
    _set_input(bsdf, "Specular IOR Level", 0.58)
    _set_input(bsdf, "Coat Weight", coat)
    _set_input(bsdf, "Coat Roughness", coat_roughness)
    return mat


def _build_stone(
    name: str,
    color_a: Tuple[float, float, float],
    color_b: Tuple[float, float, float],
    roughness: float = 0.78,
    bump_strength: float = 0.28,
    moss_up: bool = True,
    weathering: float = 0.45,
) -> bpy.types.Material:
    mat, nt, bsdf = _new_material(name)
    if nt is None:
        return mat

    vec = _add_tex_coord(nt, scale=(1.5, 1.5, 1.5))
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-540, 120)
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 10.0
    noise.inputs["Roughness"].default_value = 0.72
    nt.links.new(vec, noise.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-280, 140)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*color_a, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (*color_b, 1.0)
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])

    color_out = ramp.outputs["Color"]

    if moss_up and weathering > 0.1:
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        geom.location = (-760, 380)
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        sep.location = (-560, 380)
        nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])

        moss_mul = nt.nodes.new("ShaderNodeMath")
        moss_mul.operation = 'MULTIPLY'
        moss_mul.location = (-360, 360)
        nt.links.new(sep.outputs["Z"], moss_mul.inputs[0])
        nt.links.new(noise.outputs["Fac"], moss_mul.inputs[1])

        moss_ramp = nt.nodes.new("ShaderNodeValToRGB")
        moss_ramp.location = (-180, 360)
        moss_ramp.color_ramp.elements[0].position = 0.42 - 0.10 * weathering
        moss_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        moss_ramp.color_ramp.elements[1].position = 0.68
        moss_ramp.color_ramp.elements[1].color = (0.65 * weathering, 0.65 * weathering, 0.65 * weathering, 1.0)
        nt.links.new(moss_mul.outputs["Value"], moss_ramp.inputs["Fac"])

        mix_moss = nt.nodes.new("ShaderNodeMix")
        mix_moss.data_type = 'RGBA'
        mix_moss.location = (20, 260)
        nt.links.new(moss_ramp.outputs["Color"], mix_moss.inputs["Factor"])
        nt.links.new(color_out, mix_moss.inputs[6])
        mix_moss.inputs[7].default_value = (0.09, 0.14, 0.06, 1.0)
        color_out = mix_moss.outputs[2]

    _add_ao_darken(nt, color_out, bsdf, distance=0.45, factor=0.55)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (140, -220)
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.015
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    _set_input(bsdf, "Roughness", roughness)
    _set_input(bsdf, "Specular IOR Level", 0.42)
    return mat


def _build_shoji_paper(name: str, emission_strength: float = 1.6) -> bpy.types.Material:
    mat, nt, bsdf = _new_material(name)
    if nt is None:
        return mat

    vec = _add_tex_coord(nt, scale=(8.0, 8.0, 8.0))
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-460, 0)
    noise.inputs["Scale"].default_value = 28.0
    noise.inputs["Detail"].default_value = 6.0
    nt.links.new(vec, noise.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-200, 80)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.86, 0.78, 0.62, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (0.96, 0.90, 0.78, 1.0)
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    _set_input(bsdf, "Roughness", 0.82)
    _set_input(bsdf, "Subsurface Weight", 0.45)
    _set_input(bsdf, "Emission Color", (1.0, 0.68, 0.34, 1.0))
    _set_input(bsdf, "Emission Strength", emission_strength)
    return mat


def _build_metal(
    name: str,
    color: Tuple[float, float, float],
    roughness: float = 0.30,
    patina: bool = False,
) -> bpy.types.Material:
    mat, nt, bsdf = _new_material(name)
    if nt is None:
        return mat

    vec = _add_tex_coord(nt, scale=(4.0, 4.0, 4.0))
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.location = (-480, 0)
    noise.inputs["Scale"].default_value = 12.0
    noise.inputs["Detail"].default_value = 6.0
    nt.links.new(vec, noise.inputs["Vector"])

    if patina:
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.location = (-200, 120)
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = (*color, 1.0)
        ramp.color_ramp.elements[1].position = 0.80
        ramp.color_ramp.elements[1].color = (0.14, 0.24, 0.19, 1.0)
        nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        _add_ao_darken(nt, ramp.outputs["Color"], bsdf, distance=0.25, factor=0.45)
    else:
        _set_input(bsdf, "Base Color", (*color, 1.0))

    rough_map = nt.nodes.new("ShaderNodeMapRange")
    rough_map.location = (-40, -100)
    rough_map.inputs["To Min"].default_value = max(0.12, roughness - 0.10)
    rough_map.inputs["To Max"].default_value = min(0.75, roughness + 0.18)
    nt.links.new(noise.outputs["Fac"], rough_map.inputs["Value"])
    nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

    _set_input(bsdf, "Metallic", 0.92 if not patina else 0.78)
    return mat


def create_material_library(
    weathering: float = 0.45,
    shoji_emission: float = 1.6,
    texture_dir: Optional[str] = None,
) -> Dict[str, bpy.types.Material]:
    """Build and cache the PBR material library, using real scanned maps when available."""
    mats: Dict[str, bpy.types.Material] = {}

    hinoki_maps = _find_pbr_maps("wood_hinoki", texture_dir)
    if "albedo" in hinoki_maps:
        mats["wood_hinoki"] = _build_image_pbr_material(
            "wood_hinoki", hinoki_maps, uv_scale=(1.1, 1.1, 1.1),
            uv_rot_z=0.0, tint=(0.86, 0.66, 0.48), tint_factor=0.35, roughness_mult=0.95,
            normal_strength=1.10, ao_factor=0.52, bump_strength=0.10,
        )
    else:
        mats["wood_hinoki"] = _build_wood(
            "wood_hinoki", (0.14, 0.075, 0.042), (0.30, 0.175, 0.095),
            roughness=0.64, bump_strength=0.18, weathering=weathering,
        )

    dark_maps = _find_pbr_maps("wood_dark_timber", texture_dir)
    if "albedo" in dark_maps:
        mats["wood_dark_timber"] = _build_image_pbr_material(
            "wood_dark_timber", dark_maps, uv_scale=(1.1, 1.1, 1.1),
            uv_rot_z=math.pi * 0.5, tint=(0.60, 0.48, 0.38), tint_factor=0.45, roughness_mult=1.0,
            normal_strength=1.10, ao_factor=0.58, bump_strength=0.10,
        )
    else:
        mats["wood_dark_timber"] = _build_wood(
            "wood_dark_timber", (0.048, 0.030, 0.020), (0.115, 0.072, 0.045),
            roughness=0.68, bump_strength=0.18, weathering=weathering,
        )

    if "albedo" in hinoki_maps:
        mats["wood_vermilion"] = _build_image_pbr_material(
            "wood_vermilion", hinoki_maps, uv_scale=(0.85, 0.85, 0.85),
            uv_rot_z=0.0, desaturate_albedo=0.90, albedo_contrast=0.42,
            tint=(0.62, 0.052, 0.022), tint_factor=0.98,
            roughness_mult=0.58, normal_strength=0.75, coat=0.46, coat_roughness=0.20,
            ao_factor=0.50, bump_strength=0.06,
            edge_wear=0.35, ground_grime=0.45, macro_breakup=0.22,
        )
        mats["wood_painted_teal"] = _build_image_pbr_material(
            "wood_painted_teal", hinoki_maps, uv_scale=(0.85, 0.85, 0.85),
            uv_rot_z=0.0, desaturate_albedo=0.90, albedo_contrast=0.48,
            tint=(0.07, 0.28, 0.22), tint_factor=0.96,
            roughness_mult=0.68, normal_strength=0.65, coat=0.24, coat_roughness=0.26,
            ao_factor=0.50, bump_strength=0.05,
        )
    else:
        mats["wood_vermilion"] = _build_wood(
            "wood_vermilion", (0.28, 0.028, 0.016), (0.56, 0.058, 0.032),
            roughness=0.38, coat=0.45, coat_roughness=0.22, bump_strength=0.07, weathering=weathering,
        )
        mats["wood_painted_teal"] = _build_wood(
            "wood_painted_teal", (0.055, 0.14, 0.11), (0.11, 0.28, 0.22),
            roughness=0.48, coat=0.20, coat_roughness=0.30, bump_strength=0.08, weathering=weathering,
        )

    black_wood_maps = dark_maps if "albedo" in dark_maps else hinoki_maps
    black_wood_rot = math.pi * 0.5 if "albedo" in dark_maps else 0.0
    if "albedo" in black_wood_maps:
        mats["wood_black_lacquer"] = _build_image_pbr_material(
            "wood_black_lacquer", black_wood_maps, uv_scale=(0.9, 0.9, 0.9),
            uv_rot_z=black_wood_rot, desaturate_albedo=0.85, albedo_contrast=0.50,
            tint=(0.032, 0.029, 0.028), tint_factor=0.92,
            roughness_mult=0.56, normal_strength=0.85, coat=0.38, coat_roughness=0.20,
            ao_factor=0.54, bump_strength=0.07,
            edge_wear=0.40, ground_grime=0.40, macro_breakup=0.20,
        )
    else:
        mats["wood_black_lacquer"] = _build_wood(
            "wood_black_lacquer", (0.025, 0.022, 0.020), (0.065, 0.058, 0.052),
            roughness=0.44, coat=0.30, coat_roughness=0.24, bump_strength=0.14, weathering=weathering,
        )

    tile_maps = _find_pbr_maps("tile_ibushi", texture_dir)
    if "albedo" in tile_maps:
        mats["tile_ibushi"] = _build_image_pbr_material(
            "tile_ibushi", tile_maps, uv_scale=(0.8, 0.8, 0.8),
            tint=(0.62, 0.65, 0.70), tint_factor=0.55, roughness_mult=0.72,
            normal_strength=1.1, metallic=0.26, coat=0.28, coat_roughness=0.26,
            ao_factor=0.55, per_object_variation=True, bump_strength=0.12,
        )
    else:
        mats["tile_ibushi"] = _build_tile(
            "tile_ibushi", (0.055, 0.060, 0.068), (0.145, 0.152, 0.165),
            roughness=0.42, metallic=0.28, coat=0.22, coat_roughness=0.28,
            moss_tint=True, weathering=weathering,
        )

    mats["tile_glazed_gold"] = _build_tile(
        "tile_glazed_gold", (0.58, 0.34, 0.04), (0.86, 0.56, 0.08),
        roughness=0.18, metallic=0.08, coat=0.85, coat_roughness=0.08,
        moss_tint=False, weathering=weathering,
    )
    mats["tile_glazed_jade"] = _build_tile(
        "tile_glazed_jade", (0.04, 0.20, 0.14), (0.09, 0.36, 0.25),
        roughness=0.20, metallic=0.06, coat=0.82, coat_roughness=0.09,
        moss_tint=False, weathering=weathering,
    )

    plaster_maps = _find_pbr_maps("plaster_shikkui", texture_dir)
    if "albedo" in plaster_maps:
        mats["plaster_shikkui"] = _build_image_pbr_material(
            "plaster_shikkui", plaster_maps, uv_scale=(0.8, 0.8, 0.8),
            tint=(1.0, 0.96, 0.88), tint_factor=0.35, roughness_mult=1.05,
            normal_strength=0.95, ao_factor=0.55, bump_strength=0.12,
        )
    else:
        mats["plaster_shikkui"] = _build_stone(
            "plaster_shikkui", (0.70, 0.67, 0.61), (0.84, 0.81, 0.75),
            roughness=0.82, bump_strength=0.08, moss_up=False, weathering=weathering,
        )

    stone_maps = _find_pbr_maps("stone_ishigaki", texture_dir)
    if "albedo" in stone_maps:
        mats["stone_ishigaki"] = _build_image_pbr_material(
            "stone_ishigaki", stone_maps, uv_scale=(0.75, 0.75, 0.75),
            roughness_mult=1.0, normal_strength=1.35, ao_factor=0.60, bump_strength=0.18,
            moss_up=0.45, ground_grime=0.45, macro_breakup=0.25,
        )
    else:
        mats["stone_ishigaki"] = _build_stone(
            "stone_ishigaki", (0.16, 0.16, 0.15), (0.36, 0.35, 0.32),
            roughness=0.84, bump_strength=0.35, moss_up=True, weathering=weathering,
        )

    marble_maps = _find_pbr_maps("stone_marble", texture_dir)
    if "albedo" in marble_maps:
        mats["stone_marble"] = _build_image_pbr_material(
            "stone_marble", marble_maps, uv_scale=(0.6, 0.6, 0.6),
            tint=(0.98, 0.95, 0.89), tint_factor=0.28, roughness_mult=0.85,
            normal_strength=0.95, ao_factor=0.52, bump_strength=0.09,
            ground_grime=0.36, edge_wear=0.25, macro_breakup=0.24,
        )
        mats["stone_granite"] = _build_image_pbr_material(
            "stone_granite", marble_maps, uv_scale=(1.2, 1.2, 1.2),
            desaturate_albedo=0.75, tint=(0.28, 0.28, 0.26), tint_factor=0.82,
            roughness_mult=1.25, normal_strength=1.45, ao_factor=0.62, bump_strength=0.26,
            moss_up=0.55, ground_grime=0.55, macro_breakup=0.28,
        )
    else:
        mats["stone_marble"] = _build_stone(
            "stone_marble", (0.66, 0.63, 0.58), (0.85, 0.82, 0.77),
            roughness=0.48, bump_strength=0.08, moss_up=False, weathering=weathering * 0.5,
        )
        mats["stone_granite"] = _build_stone(
            "stone_granite", (0.24, 0.24, 0.22), (0.44, 0.43, 0.40),
            roughness=0.86, bump_strength=0.35, moss_up=True, weathering=weathering,
        )

    mats["shoji_paper"] = _build_shoji_paper("shoji_paper", emission_strength=shoji_emission)
    mats["metal_bronze_patina"] = _build_metal("metal_bronze_patina", (0.28, 0.21, 0.12), roughness=0.38, patina=True)
    mats["metal_gold_leaf"] = _build_metal("metal_gold_leaf", (0.90, 0.68, 0.18), roughness=0.22, patina=False)
    mats["straw_shimenawa"] = _build_wood(
        "straw_shimenawa", (0.30, 0.22, 0.11), (0.52, 0.40, 0.20),
        roughness=0.86, bump_strength=0.28, weathering=weathering,
    )
    mats["paper_shide"] = _build_shoji_paper("paper_shide", emission_strength=0.0)
    mats["foliage_cedar"] = _build_stone(
        "foliage_cedar", (0.035, 0.072, 0.032), (0.075, 0.125, 0.052),
        roughness=0.78, bump_strength=0.25, moss_up=False, weathering=0.2,
    )

    gravel_maps = _find_pbr_maps("ground_gravel", texture_dir)
    if "albedo" in gravel_maps:
        mats["ground_gravel"] = _build_image_pbr_material(
            "ground_gravel", gravel_maps, uv_scale=(24.0, 24.0, 24.0),
            roughness_mult=1.05, normal_strength=1.35, ao_factor=0.45, bump_strength=0.20,
            macro_breakup=0.48, moss_up=0.18,
        )
    else:
        mats["ground_gravel"] = _build_stone(
            "ground_gravel", (0.22, 0.21, 0.19), (0.36, 0.34, 0.30),
            roughness=0.92, bump_strength=0.42, moss_up=False, weathering=0.3,
        )

    return mats
