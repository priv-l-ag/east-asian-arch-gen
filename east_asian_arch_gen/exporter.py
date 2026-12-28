"""Export helpers for GLB (glTF 2.0), FBX, and Blender .blend files."""

import os
from typing import Optional

import bpy


def _ensure_parent_dir(path: str) -> None:
    parent = os.path.dirname(os.path.abspath(path))
    if parent:
        os.makedirs(parent, exist_ok=True)


def export_glb(filepath: str, selected_only: bool = False) -> str:
    _ensure_parent_dir(filepath)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=selected_only,
        export_apply=True,
        export_yup=True,
    )
    return filepath


def export_fbx(filepath: str, selected_only: bool = False) -> str:
    _ensure_parent_dir(filepath)
    bpy.ops.export_scene.fbx(
        filepath=filepath,
        use_selection=selected_only,
        apply_scale_options='FBX_SCALE_ALL',
        use_mesh_modifiers=True,
    )
    return filepath


def save_blend(filepath: str) -> str:
    _ensure_parent_dir(filepath)
    bpy.ops.wm.save_as_mainfile(filepath=filepath)
    return filepath
