# East Asian Arch Gen

A **photorealistic procedural Chinese & Japanese architecture 3D mesh generator** for **Blender 4.0+** built specifically for final Cycles/EEVEE renders — no melted AI diffusion meshes, no flat-plane roofs.

## Rendered Previews (Cycles)
| Japanese 5-Tier Pagoda | Eave, 3D Tile & *Tokyō* Bracket Detail |
| :---: | :---: |
| ![Japanese Pagoda](renders/pagoda_japanese_hero.png) | ![Eave Detail](renders/pagoda_japanese_detail.png) |

| Chinese Imperial Temple Hall | Japanese *Myōjin Torii* Gate |
| :---: | :---: |
| ![Chinese Temple Hall](renders/temple_chinese_hero.png) | ![Japanese Torii Gate](renders/gate_japanese_torii.png) |

## What Makes It Look Photorealistic
- **True Concave Roof Math (*Sori* / *Juzhe*):** Parabolic/catenary roof sweeps with upturned corner eaves (*feiyan*), fascia boards, and exposed flying rafters (*taruki*).
- **Instanced 3D Ceramic Roof Tiles:** Individual barrel cover tiles (*marugawara* / *tongwa*), concave pan tiles (*hiragawara* / *banwa*), and circular eave end-caps (*nokimaru* / *wadang*) placed along roof surface normals with deterministic micro-jitter and per-tile random color variation.
- **Parametric *Dougong* / *Tokyō* Brackets:** Multi-tier beveled timber bracket clusters supporting every roof eave.
- **3D Coursed Stone Foundations:** Battered Japanese *ishigaki* granite walls built from staggered beveled stone blocks, and Chinese *xumizuo* white marble terraces with lotus-capped balustrades and stairs.
- **Blender 4.0+ Procedural PBR Shaders:** Aged *hinoki* cedar, cinnabar vermilion lacquer, smoked *ibushi-kawara* tiles, glossy glazed imperial gold/jade ceramic tiles, lime *shikkui* plaster, mossy granite, warm glowing *shoji* paper screens, and patina bronze/gold finials with Ambient Occlusion crevice darkening.
- **Clean Export:** `.glb` (glTF 2.0), `.fbx`, and `.blend`.

## Archetypes & Styles
| Archetype | Details |
| :--- | :--- |
| **Pagoda** | 2–9 tiers, progressive taper, balconies & railings, *shoji*/lattice screens, curved 3D-tiled roofs, multi-ring *sōrin* spire |
| **Temple / Palace Hall** | 3–9 bays wide, stone terrace & stairs, colonnade, painted frieze, single or double-eave curved hip roof |
| **Gate** | Japanese *Myōjin Torii* (battered pillars, curved *kasagi* lintel, gilded tablet) or Chinese *Paifang* gate |

Built-in style presets: `japanese`, `japanese_shrine`, `chinese`, `chinese_jade`.

## Headless CLI Usage
```bash
# 5-tier Japanese Pagoda + close-up eave detail + GLB export
blender --background --python scripts/generate.py -- \
  --archetype pagoda --style japanese --tiers 5 \
  --render renders/pagoda_japanese_hero.png \
  --detail-render renders/pagoda_japanese_detail.png \
  --export exports/pagoda_japanese.glb

# 5-bay Chinese Imperial Temple Hall
blender --background --python scripts/generate.py -- \
  --archetype temple_hall --style chinese --bays-x 5 --bays-y 3 \
  --render renders/temple_chinese_hero.png

# Japanese Myojin Torii Gate
blender --background --python scripts/generate.py -- \
  --archetype gate --style japanese_shrine \
  --render renders/gate_japanese_torii.png
```

## Photogrammetry PBR Textures (Poly Haven CC0 & Quixel Megascans)
For Forza/AAA-level close-up wood grain, plaster patina, stone relief, and roof tile weathering, drop real PBR maps into `textures/<slot>/`. [`materials.py`](east_asian_arch_gen/materials.py) auto-detects both **Poly Haven** and **Quixel Megascans (free on Fab)** filenames (`Albedo`/`BaseColor`/`Diffuse`, `Roughness`, `Normal`/`nor_gl`, `AO`, `Displacement`), falling back to procedural shaders if a slot is empty.

```bash
# Download 7 free CC0 photogrammetry PBR sets from Poly Haven (2k or 4k)
python3 scripts/fetch_cc0_textures.py --res 2k
```

Slots: `wood_hinoki`, `wood_dark_timber`, `plaster_shikkui`, `tile_ibushi`, `stone_ishigaki`, `stone_marble`, `ground_gravel`.

## Blender Add-on Installation
1. Zip the `east_asian_arch_gen` folder (or copy it into Blender's add-ons directory).
2. In Blender: **Edit → Preferences → Add-ons → Install** and enable **East Asian Arch Gen**.
3. Open **3D View → Sidebar (`N`) → East Asian Arch**.
