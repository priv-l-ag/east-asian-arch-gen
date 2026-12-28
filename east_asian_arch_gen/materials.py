"""Photorealistic Cycles/EEVEE PBR procedural material library (Blender 4.0+ Principled BSDF)."""

from typing import Dict, Tuple

import bpy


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
    out.location = (700, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (380, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf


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
    ao.location = (-160, 260)

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (20, 260)
    ramp.color_ramp.elements[0].position = 0.15
    ramp.color_ramp.elements[0].color = (0.18, 0.16, 0.14, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(ao.outputs["AO"], ramp.inputs["Fac"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs["Factor"].default_value = factor
    mix.location = (180, 160)
    nt.links.new(base_socket, mix.inputs[6])
    nt.links.new(ramp.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])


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

    # Per-instance random tonal variation (critical for realistic tiled roofs!)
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

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-540, -140)
    vor.inputs["Scale"].default_value = 18.0
    nt.links.new(vec, vor.inputs["Vector"])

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


def create_material_library(weathering: float = 0.45, shoji_emission: float = 1.6) -> Dict[str, bpy.types.Material]:
    """Build and cache the full photorealistic procedural PBR material library."""
    return {
        "wood_hinoki": _build_wood(
            "wood_hinoki",
            color_dark=(0.14, 0.075, 0.042),
            color_light=(0.30, 0.175, 0.095),
            roughness=0.64,
            bump_strength=0.18,
            weathering=weathering,
        ),
        "wood_dark_timber": _build_wood(
            "wood_dark_timber",
            color_dark=(0.048, 0.030, 0.020),
            color_light=(0.115, 0.072, 0.045),
            roughness=0.68,
            bump_strength=0.18,
            weathering=weathering,
        ),
        "wood_vermilion": _build_wood(
            "wood_vermilion",
            color_dark=(0.28, 0.028, 0.016),
            color_light=(0.56, 0.058, 0.032),
            roughness=0.38,
            coat=0.45,
            coat_roughness=0.22,
            bump_strength=0.07,
            weathering=weathering,
        ),
        "wood_painted_teal": _build_wood(
            "wood_painted_teal",
            color_dark=(0.055, 0.14, 0.11),
            color_light=(0.11, 0.28, 0.22),
            roughness=0.48,
            coat=0.20,
            coat_roughness=0.30,
            bump_strength=0.08,
            weathering=weathering,
        ),
        "tile_ibushi": _build_tile(
            "tile_ibushi",
            color_a=(0.055, 0.060, 0.068),
            color_b=(0.145, 0.152, 0.165),
            roughness=0.42,
            metallic=0.28,
            coat=0.22,
            coat_roughness=0.28,
            moss_tint=True,
            weathering=weathering,
        ),
        "tile_glazed_gold": _build_tile(
            "tile_glazed_gold",
            color_a=(0.58, 0.34, 0.04),
            color_b=(0.86, 0.56, 0.08),
            roughness=0.18,
            metallic=0.08,
            coat=0.85,
            coat_roughness=0.08,
            moss_tint=False,
            weathering=weathering,
        ),
        "tile_glazed_jade": _build_tile(
            "tile_glazed_jade",
            color_a=(0.04, 0.20, 0.14),
            color_b=(0.09, 0.36, 0.25),
            roughness=0.20,
            metallic=0.06,
            coat=0.82,
            coat_roughness=0.09,
            moss_tint=False,
            weathering=weathering,
        ),
        "plaster_shikkui": _build_stone(
            "plaster_shikkui",
            color_a=(0.70, 0.67, 0.61),
            color_b=(0.84, 0.81, 0.75),
            roughness=0.82,
            bump_strength=0.08,
            moss_up=False,
            weathering=weathering,
        ),
        "stone_ishigaki": _build_stone(
            "stone_ishigaki",
            color_a=(0.16, 0.16, 0.15),
            color_b=(0.36, 0.35, 0.32),
            roughness=0.84,
            bump_strength=0.35,
            moss_up=True,
            weathering=weathering,
        ),
        "stone_marble": _build_stone(
            "stone_marble",
            color_a=(0.66, 0.63, 0.58),
            color_b=(0.85, 0.82, 0.77),
            roughness=0.48,
            bump_strength=0.08,
            moss_up=False,
            weathering=weathering * 0.5,
        ),
        "shoji_paper": _build_shoji_paper("shoji_paper", emission_strength=shoji_emission),
        "metal_bronze_patina": _build_metal(
            "metal_bronze_patina",
            color=(0.24, 0.19, 0.12),
            roughness=0.44,
            patina=True,
        ),
        "metal_gold_leaf": _build_metal(
            "metal_gold_leaf",
            color=(0.88, 0.66, 0.18),
            roughness=0.22,
            patina=False,
        ),
        "ground_gravel": _build_stone(
            "ground_gravel",
            color_a=(0.22, 0.21, 0.19),
            color_b=(0.36, 0.34, 0.30),
            roughness=0.92,
            bump_strength=0.42,
            moss_up=False,
            weathering=0.3,
        ),
    }
