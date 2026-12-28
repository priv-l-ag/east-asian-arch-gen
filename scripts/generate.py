"""Headless Blender CLI generator for East Asian Arch Gen.

Usage:
    blender --background --python scripts/generate.py -- \
        --archetype pagoda --style japanese --tiers 5 \
        --render renders/pagoda_japanese_hero.png \
        --export exports/pagoda_japanese.glb
"""

import argparse
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

import bpy

from east_asian_arch_gen.archetypes import generate_gate, generate_pagoda, generate_temple_hall
from east_asian_arch_gen.exporter import export_fbx, export_glb, save_blend
from east_asian_arch_gen.geometry_utils import clear_scene
from east_asian_arch_gen.lighting import (
    configure_cycles_render,
    create_aimed_camera,
    setup_ground_plane,
    setup_world_lighting,
)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []

    p = argparse.ArgumentParser(description="Generate photorealistic East Asian architecture in Blender.")
    p.add_argument("--archetype", choices=["pagoda", "temple_hall", "gate"], default="pagoda")
    p.add_argument("--style", default="japanese")
    p.add_argument("--tiers", type=int, default=5)
    p.add_argument("--bays-x", type=int, default=5)
    p.add_argument("--bays-y", type=int, default=3)
    p.add_argument("--double-eave", action="store_true")
    p.add_argument("--tile-density", type=float, default=0.85)
    p.add_argument("--weathering", type=float, default=0.45)
    p.add_argument("--lighting", choices=["golden_hour", "afternoon", "twilight"], default="golden_hour")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--camera", choices=["hero", "detail"], default="hero")
    p.add_argument("--width", type=int, default=1280)
    p.add_argument("--height", type=int, default=960)
    p.add_argument("--samples", type=int, default=40)
    p.add_argument("--render", default=None)
    p.add_argument("--detail-render", default=None)
    p.add_argument("--export", default=None)
    p.add_argument("--save-blend", default=None)
    return p.parse_args(argv)


def main():
    args = parse_args()
    clear_scene()

    if args.archetype == "pagoda":
        coll, total_h = generate_pagoda(
            style_name=args.style,
            tiers=args.tiers,
            tile_density=args.tile_density,
            weathering=args.weathering,
            seed=args.seed,
        )
        hero_cam = ((19.5, -29.0, total_h * 0.34), (0.0, 0.0, total_h * 0.48), 34.0)
        detail_cam = ((5.6, -7.2, 4.6), (1.4, -2.0, 5.1), 50.0)
    elif args.archetype == "temple_hall":
        coll, total_h = generate_temple_hall(
            style_name=args.style,
            bays_x=args.bays_x,
            bays_y=args.bays_y,
            double_eave=args.double_eave,
            tile_density=args.tile_density,
            weathering=args.weathering,
            seed=args.seed,
        )
        hero_cam = ((18.5, -26.5, total_h * 0.54), (0.0, 0.0, total_h * 0.42), 34.0)
        detail_cam = ((6.8, -8.5, 5.0), (1.5, -2.2, 5.4), 50.0)
    else:
        coll, total_h = generate_gate(
            style_name=args.style,
            tile_density=args.tile_density,
            weathering=args.weathering,
            seed=args.seed,
        )
        hero_cam = ((8.0, -14.5, total_h * 0.44), (0.0, 0.0, total_h * 0.46), 36.0)
        detail_cam = ((3.4, -5.2, total_h * 0.72), (0.0, 0.0, total_h * 0.78), 48.0)

    setup_ground_plane(size=450.0, z=0.0)
    setup_world_lighting(args.lighting)

    cam_cfg = detail_cam if args.camera == "detail" else hero_cam
    create_aimed_camera("HeroCamera", cam_cfg[0], cam_cfg[1], cam_cfg[2])

    if args.export:
        ext = os.path.splitext(args.export)[1].lower()
        if ext == ".fbx":
            export_fbx(args.export)
        else:
            export_glb(args.export)
        print(f"EXPORTED: {args.export}")

    if args.save_blend:
        save_blend(args.save_blend)
        print(f"SAVED_BLEND: {args.save_blend}")

    if args.render:
        out_dir = os.path.dirname(os.path.abspath(args.render))
        os.makedirs(out_dir, exist_ok=True)
        configure_cycles_render(width=args.width, height=args.height, samples=args.samples)
        bpy.context.scene.render.filepath = os.path.abspath(args.render)
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED: {args.render}")

    if args.detail_render:
        out_dir = os.path.dirname(os.path.abspath(args.detail_render))
        os.makedirs(out_dir, exist_ok=True)
        create_aimed_camera("DetailCamera", detail_cam[0], detail_cam[1], detail_cam[2])
        configure_cycles_render(width=args.width, height=args.height, samples=args.samples)
        bpy.context.scene.render.filepath = os.path.abspath(args.detail_render)
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED_DETAIL: {args.detail_render}")


if __name__ == "__main__":
    main()
