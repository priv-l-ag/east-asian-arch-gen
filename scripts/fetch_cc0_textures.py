#!/usr/bin/env python3
"""Fetch free CC0 photogrammetry PBR texture sets from Poly Haven into textures/<slot>/.

Usage:
    python3 scripts/fetch_cc0_textures.py --res 2k
    python3 scripts/fetch_cc0_textures.py --res 4k

You can also drop Quixel Megascans (free on Fab) texture folders directly into
`textures/<slot_name>/` — materials.py auto-detects both Poly Haven and Megascans
filenames (Albedo/BaseColor/Diffuse, Roughness, Normal/nor_gl, AO, Displacement).
"""

import argparse
import json
import os
import sys
import urllib.request

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_OUT = os.path.join(REPO_ROOT, "textures")

SLOT_MAP = {
    "wood_hinoki": "japanese_cedar_planks",
    "wood_dark_timber": "dark_wood",
    "plaster_shikkui": "grey_plaster_02",
    "tile_ibushi": "grey_roof_tiles_02",
    "stone_ishigaki": "japanese_stone_wall",
    "stone_marble": "marble_01",
    "ground_gravel": "gravel_stones",
}

CHANNEL_MAP = {
    "Diffuse": "albedo",
    "Rough": "roughness",
    "nor_gl": "normal",
    "AO": "ao",
    "Displacement": "disp",
}

HEADERS = {"User-Agent": "east-asian-arch-gen/0.2 (+https://github.com/priv-l-ag/east-asian-arch-gen)"}


def _fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _download(url: str, dest: str) -> int:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    with open(dest, "wb") as f:
        f.write(data)
    return len(data)


def fetch_slot(slot: str, asset_id: str, res: str, out_root: str) -> None:
    slot_dir = os.path.join(out_root, slot)
    os.makedirs(slot_dir, exist_ok=True)

    info = _fetch_json(f"https://api.polyhaven.com/files/{asset_id}")
    downloaded = []
    for ph_key, local_name in CHANNEL_MAP.items():
        if ph_key not in info:
            continue
        res_dict = info[ph_key].get(res) or info[ph_key].get("2k") or info[ph_key].get("1k")
        if not res_dict:
            continue
        fmt_dict = res_dict.get("jpg") or res_dict.get("png")
        if not fmt_dict or "url" not in fmt_dict:
            continue
        url = fmt_dict["url"]
        ext = os.path.splitext(url.split("?")[0])[1] or ".jpg"
        dest = os.path.join(slot_dir, f"{local_name}{ext}")
        if os.path.exists(dest) and os.path.getsize(dest) > 1024:
            downloaded.append(f"{local_name}{ext}(cached)")
            continue
        size = _download(url, dest)
        downloaded.append(f"{local_name}{ext}({size // 1024}KB)")

    print(f"[OK] {slot} <- {asset_id} ({res}): {', '.join(downloaded)}")


def main():
    p = argparse.ArgumentParser(description="Download CC0 photogrammetry PBR maps from Poly Haven.")
    p.add_argument("--res", choices=["1k", "2k", "4k"], default="2k")
    p.add_argument("--out", default=DEFAULT_OUT)
    args = p.parse_args()

    os.makedirs(args.out, exist_ok=True)
    failures = 0
    for slot, asset_id in SLOT_MAP.items():
        try:
            fetch_slot(slot, asset_id, args.res, args.out)
        except Exception as exc:
            print(f"[WARN] Failed {slot} ({asset_id}): {exc}", file=sys.stderr)
            failures += 1

    if failures == len(SLOT_MAP):
        sys.exit(1)
    print(f"Done. Textures ready in {args.out}")


if __name__ == "__main__":
    main()
