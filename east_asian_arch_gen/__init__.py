"""Photorealistic procedural Chinese & Japanese architecture generator for Blender."""

bl_info = {
    "name": "East Asian Arch Gen",
    "author": "east-asian-arch-gen contributors",
    "version": (0, 1, 0),
    "blender": (4, 0, 0),
    "location": "View3D > Sidebar > East Asian Arch",
    "description": "Photorealistic procedural Chinese & Japanese architecture with instanced 3D tiles, dougong/tokyo brackets, and Cycles PBR materials",
    "category": "Add Mesh",
}

import bpy
from bpy.props import BoolProperty, EnumProperty, FloatProperty, IntProperty, StringProperty

from .archetypes import generate_courtyard, generate_gate, generate_pagoda, generate_pavilion, generate_temple_hall
from .exporter import export_fbx, export_glb
from .lighting import setup_ground_plane, setup_world_lighting


class EAARCH_Properties(bpy.types.PropertyGroup):
    archetype: EnumProperty(
        name="Archetype",
        items=[
            ("PAGODA", "Pagoda", "Multi-tier traditional pagoda with sorin spire and wind bells"),
            ("TEMPLE_HALL", "Temple Hall", "Multi-bay temple or palace hall with irimoya/xieshan gables"),
            ("PAVILION", "Garden Pavilion", "Square garden pavilion with bench seating, wind bells & stone lanterns"),
            ("GATE", "Gate", "Japanese Myojin Torii or Chinese Paifang gate"),
            ("COURTYARD", "Temple Courtyard", "Full precinct: hall, gate, flagstone path, lanterns & tiled walls"),
        ],
        default="COURTYARD",
    )
    style: EnumProperty(
        name="Style",
        items=[
            ("japanese", "Japanese (Cedar & Ibushi)", "Weathered hinoki cedar, dark ibushi tiles, ishigaki stone base"),
            ("japanese_shrine", "Japanese Shrine (Vermilion)", "Vermilion lacquer, dark tiles, gold accents"),
            ("chinese", "Chinese Imperial (Gold)", "Vermilion pillars, glazed yellow tiles, white marble xumizuo terrace"),
            ("chinese_jade", "Chinese Garden (Jade)", "Vermilion wood, glazed jade tiles, white plaster walls"),
        ],
        default="japanese",
    )
    tiers: IntProperty(name="Tiers", default=5, min=2, max=9)
    bays_x: IntProperty(name="Bays (Width)", default=5, min=3, max=9)
    bays_y: IntProperty(name="Bays (Depth)", default=3, min=1, max=5)
    double_eave: BoolProperty(name="Double Eave Roof", default=False)
    tile_density: FloatProperty(name="Tile Density", default=0.85, min=0.4, max=1.4)
    pillar_segments: IntProperty(name="Pillar Segments", default=64, min=32, max=128)
    weathering: FloatProperty(name="Weathering & Moss", default=0.45, min=0.0, max=1.0)
    lighting_preset: EnumProperty(
        name="Lighting",
        items=[
            ("golden_hour", "Golden Hour", "Low warm Nishita physical sun"),
            ("afternoon", "Afternoon", "Bright clear daylight"),
            ("twilight", "Twilight", "Low dusk sky highlighting warm shoji screens"),
        ],
        default="golden_hour",
    )
    seed: IntProperty(name="Seed", default=42, min=0)
    export_path: StringProperty(name="Export Path", default="//arch_export.glb", subtype='FILE_PATH')


class EAARCH_OT_Generate(bpy.types.Operator):
    bl_idname = "eaarch.generate"
    bl_label = "Generate Architecture"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        p = context.scene.eaarch_props
        if p.archetype == "PAGODA":
            generate_pagoda(
                style_name=p.style,
                tiers=p.tiers,
                tile_density=p.tile_density,
                weathering=p.weathering,
                pillar_segments=p.pillar_segments,
                seed=p.seed,
            )
        elif p.archetype == "TEMPLE_HALL":
            generate_temple_hall(
                style_name=p.style,
                bays_x=p.bays_x,
                bays_y=p.bays_y,
                double_eave=p.double_eave,
                tile_density=p.tile_density,
                weathering=p.weathering,
                pillar_segments=p.pillar_segments,
                seed=p.seed,
            )
        elif p.archetype == "PAVILION":
            generate_pavilion(
                style_name=p.style,
                tile_density=p.tile_density,
                weathering=p.weathering,
                pillar_segments=p.pillar_segments,
                seed=p.seed,
            )
        elif p.archetype == "COURTYARD":
            generate_courtyard(
                style_name=p.style,
                tile_density=p.tile_density,
                weathering=p.weathering,
                pillar_segments=p.pillar_segments,
                seed=p.seed,
            )
        else:
            generate_gate(
                style_name=p.style,
                tile_density=p.tile_density,
                weathering=p.weathering,
                pillar_segments=p.pillar_segments,
                seed=p.seed,
            )
        setup_ground_plane()
        setup_world_lighting(p.lighting_preset)
        return {"FINISHED"}


class EAARCH_OT_ExportGLB(bpy.types.Operator):
    bl_idname = "eaarch.export_glb"
    bl_label = "Export GLB"

    def execute(self, context):
        path = bpy.path.abspath(context.scene.eaarch_props.export_path)
        export_glb(path)
        self.report({"INFO"}, f"Exported GLB to {path}")
        return {"FINISHED"}


class EAARCH_OT_ExportFBX(bpy.types.Operator):
    bl_idname = "eaarch.export_fbx"
    bl_label = "Export FBX"

    def execute(self, context):
        path = bpy.path.abspath(context.scene.eaarch_props.export_path)
        if path.lower().endswith(".glb"):
            path = path[:-4] + ".fbx"
        export_fbx(path)
        self.report({"INFO"}, f"Exported FBX to {path}")
        return {"FINISHED"}


class EAARCH_PT_Panel(bpy.types.Panel):
    bl_label = "East Asian Arch Gen"
    bl_idname = "EAARCH_PT_Panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "East Asian Arch"

    def draw(self, context):
        layout = self.layout
        p = context.scene.eaarch_props
        layout.prop(p, "archetype")
        layout.prop(p, "style")
        if p.archetype == "PAGODA":
            layout.prop(p, "tiers")
        elif p.archetype == "TEMPLE_HALL":
            layout.prop(p, "bays_x")
            layout.prop(p, "bays_y")
            layout.prop(p, "double_eave")
        layout.prop(p, "tile_density")
        layout.prop(p, "pillar_segments")
        layout.prop(p, "weathering")
        layout.prop(p, "lighting_preset")
        layout.prop(p, "seed")
        layout.operator("eaarch.generate", icon="MOD_BUILD")
        layout.separator()
        layout.prop(p, "export_path")
        row = layout.row(align=True)
        row.operator("eaarch.export_glb", icon="EXPORT")
        row.operator("eaarch.export_fbx", icon="EXPORT")


CLASSES = (
    EAARCH_Properties,
    EAARCH_OT_Generate,
    EAARCH_OT_ExportGLB,
    EAARCH_OT_ExportFBX,
    EAARCH_PT_Panel,
)


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Scene.eaarch_props = bpy.props.PointerProperty(type=EAARCH_Properties)


def unregister():
    if hasattr(bpy.types.Scene, "eaarch_props"):
        del bpy.types.Scene.eaarch_props
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)
