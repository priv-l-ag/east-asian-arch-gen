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

from east_asian_arch_gen.archetypes import (
    generate_courtyard,
    generate_gate,
    generate_pagoda,
    generate_pavilion,
    generate_temple_hall,
)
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
    p.add_argument("--archetype", choices=["pagoda", "temple_hall", "gate", "pavilion", "courtyard"], default="pagoda")
    p.add_argument("--style", default="japanese")
    p.add_argument("--tiers", type=int, default=5)
    p.add_argument("--bays-x", type=int, default=5)
    p.add_argument("--bays-y", type=int, default=3)
    p.add_argument("--double-eave", action="store_true")
    p.add_argument("--tile-density", type=float, default=0.85)
    p.add_argument("--pillar-segments", type=int, default=64)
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
            pillar_segments=args.pillar_segments,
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
            pillar_segments=args.pillar_segments,
            seed=args.seed,
        )
        hero_cam = ((18.5, -26.5, total_h * 0.54), (0.0, 0.0, total_h * 0.46), 34.0)
        detail_cam = ((8.5, -11.5, 3.2), (0.8, -1.8, 2.8), 38.0)
    elif args.archetype == "pavilion":
        coll, total_h = generate_pavilion(
            style_name=args.style,
            tile_density=args.tile_density,
            weathering=args.weathering,
            pillar_segments=args.pillar_segments,
            seed=args.seed,
        )
        hero_cam = ((10.5, -14.8, total_h * 0.46), (0.0, -0.4, total_h * 0.40), 35.0)
        detail_cam = ((4.6, -6.4, 3.8), (0.6, -1.2, 4.0), 48.0)
    elif args.archetype == "courtyard":
        coll, total_h = generate_courtyard(
            style_name=args.style,
            tile_density=args.tile_density,
            weathering=args.weathering,
            pillar_segments=args.pillar_segments,
            seed=args.seed,
        )
        hero_cam = ((18.5, -31.5, 9.8), (0.0, -1.5, 3.8), 32.0)
        detail_cam = ((4.8, -14.5, 3.4), (0.0, 2.5, 4.8), 40.0)
    else:
        coll, total_h = generate_gate(
            style_name=args.style,
            tile_density=args.tile_density,
            weathering=args.weathering,
            pillar_segments=args.pillar_segments,
            seed=args.seed,
            shrine_approach=True,
        )
        hero_cam = ((4.6, -13.6, 2.35), (0.0, 0.5, 3.35), 34.0)
        detail_cam = ((3.4, -5.2, total_h * 0.72), (0.0, 0.0, total_h * 0.78), 48.0)

    # Report evaluated polygon/vertex counts for verification
    total_verts = 0
    total_polys = 0
    for obj in coll.objects:
        if obj.type == 'MESH' and obj.data is not None:
            v = len(obj.data.vertices)
            f = len(obj.data.polygons)
            total_verts += v
            total_polys += f
            if any(k in obj.name for k in ("Timber_Structure", "Column_Plinths", "Torii_Vermilion", "Torii_StoneBases", "Sorin_Spire")):
                print(f"MESH_STATS {obj.name}: verts={v:,} polys={f:,}")
    print(f"COLLECTION_STATS {coll.name}: objects={len(coll.objects):,} total_verts={total_verts:,} total_polys={total_polys:,}")

    setup_ground_plane(size=450.0, z=0.0)
    setup_world_lighting(args.lighting)

    cam_cfg = detail_cam if args.camera == "detail" else hero_cam
    use_dof = args.archetype == "gate" and args.camera == "hero"
    create_aimed_camera("HeroCamera", cam_cfg[0], cam_cfg[1], cam_cfg[2], use_dof=use_dof, fstop=5.6)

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
