import io
import json
import re
import sys
import zipfile
from fnmatch import fnmatch
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

WEB = Path(__file__).parent
SIZE = 16
LEAF_GAP = 0.45
PLAINS = (51, 173)
BUSY_COST = 0.35
TEXTURES = "assets/minecraft/textures"

Color = tuple[int, int, int]
Setup = dict[str, dict]


def read_picture(pack: zipfile.ZipFile, name: str) -> Image.Image:
    return Image.open(io.BytesIO(pack.read(f"{TEXTURES}/{name}.png"))).convert("RGBA")


def read_tile(pack: zipfile.ZipFile, name: str) -> Image.Image:
    return read_picture(pack, f"block/{name}").crop((0, 0, SIZE, SIZE))


def read_tint(pack: zipfile.ZipFile, tint: str | list[int]) -> Color:
    if isinstance(tint, str):
        return read_picture(pack, f"colormap/{tint}").getpixel(PLAINS)[:3]
    return (tint[0], tint[1], tint[2])


def tinted(tile: Image.Image, tint: Color) -> Image.Image:
    return ImageChops.multiply(tile, Image.new("RGBA", tile.size, (*tint, 255)))


def fill_gaps(tile: Image.Image) -> Image.Image:
    average = ImageStat.Stat(tile.convert("RGB"), tile.getchannel("A").point(lambda alpha: 255 * (alpha > 0))).mean
    solid = Image.new("RGBA", tile.size, (*(round(part * LEAF_GAP) for part in average), 255))
    solid.alpha_composite(tile)
    return solid


def draw_tile(pack: zipfile.ZipFile, name: str, setup: Setup) -> Image.Image:
    recipe = setup["tiles"].get(name)
    if recipe is None:
        return fill_gaps(read_tile(pack, name))
    tile = read_tile(pack, recipe["texture"])
    tint = read_tint(pack, setup["tints"][recipe["tint"]])
    if "overlay" in recipe:
        tile.alpha_composite(tinted(read_tile(pack, recipe["overlay"]), tint))
        return tile
    if name == "sea":
        tile.putalpha(255)
    return fill_gaps(tinted(tile, tint))


def read_palette() -> dict[str, tuple[int, Color]]:
    source = (WEB.parent / "src" / "palette.gear").read_text(encoding="utf-8")
    names = re.search(r"let names = \[(.*?)\]", source, re.S)
    colors = re.search(r"let colors = \[(.*?)\n\]", source, re.S)
    if names is None or colors is None:
        raise SystemExit("palette.gear has no names or colors")
    parts = [tuple(map(int, row)) for row in re.findall(r"\[(\d+), (\d+), (\d+)\]", colors[1])]
    return {
        name: (number, (parts[number][0], parts[number][1], parts[number][2]))
        for number, name in enumerate(re.findall(r'"(\w+)"', names[1]))
    }


def to_lab(color: tuple[float, ...]) -> tuple[float, float, float]:
    r, g, b = (part / 3294.6 if part <= 10.31 else ((part / 255 + 0.055) / 1.055) ** 2.4 for part in color)
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089
    fx, fy, fz = (part ** (1 / 3) if part > 0.008856 else 7.787 * part + 16 / 116 for part in (x, y, z))
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))


def match_colors(pack: zipfile.ZipFile, colors: dict[str, Color], patterns: list[str]) -> dict[str, str]:
    prefix = f"{TEXTURES}/block/"
    names = [name[len(prefix) : -4] for name in pack.namelist() if name.startswith(prefix) and name.endswith(".png")]
    costs: list[tuple[float, str, str]] = []
    for name in names:
        if not any(fnmatch(name, pattern) for pattern in patterns):
            continue
        tile = read_tile(pack, name)
        if tile.getchannel("A").getextrema()[0] < 255:
            continue
        look = ImageStat.Stat(tile.convert("RGB"))
        busy = sum(look.stddev) / 3
        lab = to_lab(tuple(look.mean))
        for color, value in colors.items():
            far = sum((a - b) ** 2 for a, b in zip(lab, to_lab(value), strict=True)) ** 0.5
            costs.append((far + busy * BUSY_COST, color, name))
    chosen: dict[str, str] = {}
    for _, color, name in sorted(costs):
        if color not in chosen and name not in chosen.values():
            chosen[color] = name
    if len(chosen) < len(colors):
        raise SystemExit("the pack has too few materials for every color")
    return chosen


def build(source: Path, folder: Path, credit: str | None = None) -> None:
    setup = json.loads((WEB / "blocks.json").read_text(encoding="utf-8"))
    palette = read_palette()
    with zipfile.ZipFile(source) as pack:
        colors = {name: color for name, (number, color) in palette.items() if number and name not in setup["blocks"]}
        matched = match_colors(pack, colors, setup["materials"])
        tiles = {**setup["blocks"], **{color: [name] for color, name in matched.items()}}
        order = sorted({name for names in tiles.values() for name in names})
        column = Image.new("RGB", (SIZE, SIZE * len(order)))
        for row, name in enumerate(order):
            column.paste(draw_tile(pack, name, setup).convert("RGB"), (0, row * SIZE))
    for color, name in matched.items():
        print(f"{color}: {name}")
    blocks = [
        {"block": palette[block][0], "tiles": [order.index(name) for name in (names * 3)[:3]]}
        for block, names in tiles.items()
    ]
    folder.mkdir(exist_ok=True)
    column.save(folder / "textures.png", optimize=True)
    result = {"image": "textures.png", "credits": setup["credits"][credit] if credit else [], "blocks": blocks}
    (folder / "textures.json").write_text(json.dumps(result, indent=4) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    build(Path(sys.argv[1]), WEB / "public", sys.argv[2])
