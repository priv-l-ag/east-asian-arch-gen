"""Style presets and architectural proportion parameters for East Asian architecture."""

from dataclasses import dataclass, field
from typing import Dict, Tuple


@dataclass
class StylePreset:
    """Visual and proportional configuration for a traditional architectural style."""

    name: str
    display_name: str
    # Palette (linear RGB tuples roughly tuned for Blender 4.0 Principled BSDF)
    wood_primary_color: Tuple[float, float, float]
    wood_secondary_color: Tuple[float, float, float]
    wood_primary_material: str  # 'wood_hinoki' | 'wood_vermilion'
    wood_rafter_material: str
    tile_material: str  # 'tile_ibushi' | 'tile_glazed_gold' | 'tile_glazed_jade'
    ridge_material: str
    wall_material: str  # 'plaster_shikkui' | 'wood_vermilion'
    window_material: str  # 'shoji_paper'
    foundation_type: str  # 'ishigaki' | 'xumizuo'
    foundation_material: str  # 'stone_ishigaki' | 'stone_marble'
    finial_material: str  # 'metal_bronze_patina' | 'metal_gold_leaf'
    accent_material: str
    # Roof geometry character
    roof_curvature: float = 0.42  # Higher = stronger concave sori/juzhe sweep
    corner_upturn: float = 0.28   # Corner eave upturn (feiyan / sori)
    eave_overhang_ratio: float = 0.36
    roof_pitch: float = 0.56
    # Tile sizing (meters)
    tile_col_spacing: float = 0.24
    tile_row_spacing: float = 0.26
    tile_jitter_deg: float = 1.4
    tile_jitter_pos: float = 0.008
    # Structural details
    column_taper: float = 0.86
    bracket_layers: int = 3
    shoji_emission: float = 1.4
    weathering: float = 0.45
    extra: Dict[str, float] = field(default_factory=dict)


STYLES: Dict[str, StylePreset] = {
    "japanese": StylePreset(
        name="japanese",
        display_name="Japanese (Weathered Cedar & Ibushi Tiles)",
        wood_primary_color=(0.24, 0.14, 0.08),
        wood_secondary_color=(0.13, 0.075, 0.045),
        wood_primary_material="wood_hinoki",
        wood_rafter_material="wood_dark_timber",
        tile_material="tile_ibushi",
        ridge_material="tile_ibushi",
        wall_material="plaster_shikkui",
        window_material="shoji_paper",
        foundation_type="ishigaki",
        foundation_material="stone_ishigaki",
        finial_material="metal_bronze_patina",
        accent_material="wood_dark_timber",
        roof_curvature=0.46,
        corner_upturn=0.28,
        eave_overhang_ratio=0.38,
        roof_pitch=0.58,
        tile_col_spacing=0.25,
        tile_row_spacing=0.27,
        tile_jitter_deg=1.5,
        tile_jitter_pos=0.009,
        column_taper=0.88,
        bracket_layers=3,
        shoji_emission=1.8,
        weathering=0.55,
    ),
    "japanese_shrine": StylePreset(
        name="japanese_shrine",
        display_name="Japanese Shrine (Vermilion & Dark Tile)",
        wood_primary_color=(0.48, 0.055, 0.032),
        wood_secondary_color=(0.11, 0.065, 0.04),
        wood_primary_material="wood_vermilion",
        wood_rafter_material="wood_dark_timber",
        tile_material="tile_ibushi",
        ridge_material="tile_ibushi",
        wall_material="plaster_shikkui",
        window_material="shoji_paper",
        foundation_type="ishigaki",
        foundation_material="stone_ishigaki",
        finial_material="metal_gold_leaf",
        accent_material="wood_dark_timber",
        roof_curvature=0.44,
        corner_upturn=0.26,
        eave_overhang_ratio=0.36,
        roof_pitch=0.56,
        tile_col_spacing=0.25,
        tile_row_spacing=0.27,
        tile_jitter_deg=1.2,
        tile_jitter_pos=0.007,
        column_taper=0.88,
        bracket_layers=3,
        shoji_emission=1.6,
        weathering=0.35,
    ),
    "chinese": StylePreset(
        name="chinese",
        display_name="Chinese Imperial (Vermilion & Glazed Gold)",
        wood_primary_color=(0.45, 0.045, 0.025),
        wood_secondary_color=(0.12, 0.16, 0.12),
        wood_primary_material="wood_vermilion",
        wood_rafter_material="wood_painted_teal",
        tile_material="tile_glazed_gold",
        ridge_material="tile_glazed_gold",
        wall_material="wood_vermilion",
        window_material="shoji_paper",
        foundation_type="xumizuo",
        foundation_material="stone_marble",
        finial_material="metal_gold_leaf",
        accent_material="metal_gold_leaf",
        roof_curvature=0.42,
        corner_upturn=0.34,
        eave_overhang_ratio=0.35,
        roof_pitch=0.55,
        tile_col_spacing=0.24,
        tile_row_spacing=0.26,
        tile_jitter_deg=1.0,
        tile_jitter_pos=0.006,
        column_taper=0.86,
        bracket_layers=3,
        shoji_emission=1.2,
        weathering=0.28,
    ),
    "chinese_jade": StylePreset(
        name="chinese_jade",
        display_name="Chinese Garden (Vermilion & Jade Tile)",
        wood_primary_color=(0.36, 0.06, 0.035),
        wood_secondary_color=(0.14, 0.08, 0.05),
        wood_primary_material="wood_vermilion",
        wood_rafter_material="wood_dark_timber",
        tile_material="tile_glazed_jade",
        ridge_material="tile_glazed_jade",
        wall_material="plaster_shikkui",
        window_material="shoji_paper",
        foundation_type="xumizuo",
        foundation_material="stone_marble",
        finial_material="metal_bronze_patina",
        accent_material="wood_dark_timber",
        roof_curvature=0.44,
        corner_upturn=0.34,
        eave_overhang_ratio=0.36,
        roof_pitch=0.55,
        tile_col_spacing=0.24,
        tile_row_spacing=0.26,
        tile_jitter_deg=1.2,
        tile_jitter_pos=0.007,
        column_taper=0.87,
        bracket_layers=3,
        shoji_emission=1.3,
        weathering=0.40,
    ),
}


def get_style(name: str) -> StylePreset:
    key = name.lower().strip()
    if key not in STYLES:
        raise ValueError(f"Unknown style '{name}'. Available: {list(STYLES.keys())}")
    return STYLES[key]
