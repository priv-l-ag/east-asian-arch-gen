"""Complete traditional East Asian Temple Courtyard complex generator.

Assembles:
- Main 5-bay Temple Hall with irimoya/xieshan gables, front chidori-hafu dormer & wind bells
- Entrance Gate (Myōjin Torii for Japanese, Paifang for Chinese) along the central axis
- Staggered 3D beveled granite flagstone pathway (nobedan)
- 4 carved glowing stone lanterns (tōrō) flanking the approach
- Tiled courtyard enclosure walls framing the temple precinct
"""

from typing import Tuple

import bpy
from mathutils import Vector

from ..geometry_utils import get_or_create_collection
from ..materials import create_material_library
from ..props import build_courtyard_wall, build_flagstone_path, build_stone_lantern
from ..styles import get_style
from .gate import generate_gate
from .temple_hall import generate_temple_hall


def _shift_collection(coll: bpy.types.Collection, offset: Vector) -> None:
    for obj in coll.objects:
        obj.location = obj.location + offset


def generate_courtyard(
    style_name: str = "japanese",
    tile_density: float = 0.72,
    weathering: float = 0.45,
    pillar_segments: int = 64,
    seed: int = 108,
) -> Tuple[bpy.types.Collection, float]:
    """Generate a complete historic East Asian temple precinct scene."""
    style = get_style(style_name)
    mats = create_material_library(weathering=weathering, shoji_emission=style.shoji_emission)
    master = get_or_create_collection(f"Courtyard_{style.name}")

    # 1. Main 5-bay Temple Hall shifted back along +Y
    hall_coll, hall_h = generate_temple_hall(
        style_name=style_name,
        bays_x=5,
        bays_y=3,
        tile_density=tile_density,
        weathering=weathering,
        pillar_segments=pillar_segments,
        seed=seed,
    )
    _shift_collection(hall_coll, Vector((0.0, 3.5, 0.0)))

    # 2. Entrance Gate along the central approach axis
    gate_style = "japanese_shrine" if style.name.startswith("japanese") else style_name
    gate_coll, _ = generate_gate(
        style_name=gate_style,
        width=5.4,
        height=6.0,
        tile_density=tile_density * 0.85,
        weathering=weathering,
        pillar_segments=pillar_segments,
        seed=seed + 5,
    )
    _shift_collection(gate_coll, Vector((0.0, -12.5, 0.0)))

    # 3. Staggered 3D granite flagstone pathway connecting gate to hall stairs
    build_flagstone_path(y_start=-16.0, y_end=-4.8, width=3.1, mats=mats, coll=master, name="Courtyard_Path", seed=seed + 11)

    # 4. Four carved glowing stone lanterns (tōrō) flanking the approach
    lantern_positions = [
        (-2.65, -9.8, 0.0),
        (2.65, -9.8, 0.0),
        (-2.65, -5.8, 0.0),
        (2.65, -5.8, 0.0),
    ]
    for idx, pos in enumerate(lantern_positions):
        build_stone_lantern(pos, mats, master, name=f"Courtyard_Lantern_{idx}", scale=1.08, glow=True)

    # 5. Tiled courtyard enclosure walls framing left, right, back, and front wings
    wall_h = 2.95
    build_courtyard_wall((-13.5, -12.5), (-3.8, -12.5), wall_h, style, mats, master, name="Wall_Front_L", seed=seed + 21)
    build_courtyard_wall((3.8, -12.5), (13.5, -12.5), wall_h, style, mats, master, name="Wall_Front_R", seed=seed + 22)
    build_courtyard_wall((-13.5, -12.5), (-13.5, 13.5), wall_h, style, mats, master, name="Wall_Left", seed=seed + 23)
    build_courtyard_wall((13.5, -12.5), (13.5, 13.5), wall_h, style, mats, master, name="Wall_Right", seed=seed + 24)
    build_courtyard_wall((-13.5, 13.5), (13.5, 13.5), wall_h, style, mats, master, name="Wall_Back", seed=seed + 25)

    return master, hall_h
