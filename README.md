# East Asian Arch Gen

A **photorealistic procedural Chinese & Japanese architecture 3D mesh generator** for **Blender 4.0+** built specifically for final Cycles/EEVEE renders — no melted AI diffusion meshes, no flat-plane roofs.

## Rendered Previews (Cycles)
| Japanese 5-Tier Pagoda | Eave, 3D Tile & *Tokyō* Bracket Detail |
| :---: | :---: |
| ![Japanese Pagoda](renders/pagoda_japanese_hero.png) | ![Eave Detail](renders/pagoda_japanese_detail.png) |

| Chinese Imperial Temple Hall | Japanese *Myōjin Torii* Gate |
| :---: | :---: |
| ![Chinese Temple Hall](renders/temple_chinese_hero.png) | ![Japanese Torii Gate](renders/gate_japanese_torii.png) |

| Full Japanese Temple Courtyard | Japanese Garden Pavilion |
| :---: | :---: |
| ![Japanese Temple Courtyard](renders/courtyard_japanese_hero.png) | ![Japanese Garden Pavilion](renders/pavilion_japanese_hero.png) |

## What Makes It Look Photorealistic
- **True Concave Roof Math (*Sori* / *Juzhe*):** Parabolic/catenary roof sweeps with upturned corner eaves (*feiyan*), *irimoya*/*xieshan* gable hoods with bronze *gegyo* pendants, front *chidori-hafu* ornamental dormers, double-tier fanning rafters (*futaenoki*) with metallic end-caps, and hanging bronze wind bells (*fūtaku*/*fengling*).
- **Instanced 3D Ceramic Roof Tiles:** Individual barrel cover tiles (*marugawara* / *tongwa*), concave pan tiles (*hiragawara* / *banwa*), crescent drip aprons (*nokihira*), sculpted 8-petal lotus eave end-caps (*nokimaru* / *wadang*), stacked ridge cap tiles, and imperial *zoushou* ridge figurines (Chinese styles).
- **High-Poly Lathe Pillars & Carved Details:** 64-segment entasis pillars with astragal collar moldings and carved *soseki*/*zhuchu* stone plinths, hexagonal *kugikakushi* nail-head covers, carved *ranma* openwork transoms, and stepped *koshi-gumi* balcony brackets.
- **Parametric *Dougong* / *Tokyō* Brackets:** Multi-tier curved boat-shaped *hijiki* bracket clusters supporting every roof eave.
- **3D Coursed Stone Foundations & Courtyard Props:** Battered Japanese *ishigaki* granite walls, Chinese *xumizuo* white marble terraces with lotus-capped balustrades, carved hexagonal *tōrō* stone lanterns with glowing fireboxes, tiled courtyard enclosure walls, and staggered beveled granite *nobedan* flagstone paths.
- **Blender 4.0+ Photogrammetry & Procedural PBR Shaders:** Real 2K CC0 Poly Haven (and Quixel Megascans compatible) maps with procedural fallback, Ambient Occlusion crevice darkening, and Nishita physical sky lighting.
- **Clean Export:** `.glb` (glTF 2.0), `.fbx`, and `.blend`.

## Standalone Three.js Web App (`web/`)
Run the interactive 3D studio directly in your browser (no Blender required) with live archetype switching, procedural PBR textures, physical sky lighting presets, camera presets, PNG snapshots, and one-click binary `.glb` export:

```bash
cd web
npm install
npm run dev      # http://localhost:5173
# npm run build  # static production bundle in web/dist/
```

## Archetypes & Styles
| Archetype | Details |
| :--- | :--- |
| **Temple Courtyard** | Full enclosed complex: 5-bay hall + *Torii*/gate + flagstone path + 4 glowing *tōrō* stone lanterns + tiled enclosure walls |
| **Garden Pavilion** | Open square pavilion on stone plinths with railings, carved *tōrō* lanterns, curved tiled roof, bronze *sōrin* finial & corner wind bells |
| **Pagoda** | 2–9 tiers, progressive taper, balconies & railings, *shoji*/lattice screens, curved 3D-tiled roofs, hanging wind bells, multi-ring *sōrin* spire |
| **Temple / Palace Hall** | 3–9 bays wide, stone terrace & stairs, colonnade, painted frieze, single or double-eave curved hip roof with gable hoods & front dormer |
| **Gate** | Japanese *Myōjin Torii* (battered pillars, curved *kasagi* lintel, gilded tablet) or Chinese *Paifang* gate |

Built-in style presets: `japanese`, `japanese_shrine`, `chinese`, `chinese_jade`.

## Headless CLI Usage
```bash
# Full Japanese Temple Courtyard
blender --background --python scripts/generate.py -- \
  --archetype courtyard --style japanese \
  --render renders/courtyard_japanese_hero.png

# Japanese Garden Pavilion with Stone Lanterns
blender --background --python scripts/generate.py -- \
  --archetype pavilion --style japanese \
  --render renders/pavilion_japanese_hero.png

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
