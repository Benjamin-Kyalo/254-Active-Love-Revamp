"""Prepare publication-ready brand assets from the supplied black-background logo.

Run from the backend folder:
    ..\\.venv\\Scripts\\python.exe scripts\\prepare_brand_assets.py

The original upload is kept as ``logo-original-black.png`` and
``favicon-original-black.png`` inside ``backend/media/brand/``. Generated files:

* logo.png          transparent, cropped wordmark in deep-green ink + gold mark
* logo-footer.png   same wordmark with white text for the dark footer
* favicon.png       rounded deep-green tile with the gold mark
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "media" / "brand"

MARK = (193, 160, 88, 255)
INK = (33, 63, 54, 255)
WHITE = (252, 252, 252, 255)
DEEP_GREEN = (33, 63, 54, 255)
PADDING = 18


def load_source(filename: str, backup_name: str) -> Image.Image:
    backup = BRAND / backup_name
    if backup.exists():
        return Image.open(backup).convert("RGBA")
    source = Image.open(BRAND / filename).convert("RGBA")
    source.save(backup)
    return source


def isolate(source: Image.Image, text_color: tuple[int, int, int, int], green_only=False) -> Image.Image:
    width, height = source.size
    pixels = source.load()
    result = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    target = result.load()

    for y in range(height):
        for x in range(width):
            r, g, b, _ = pixels[x, y]
            strength = max(r, g, b)
            if strength < 8:
                continue
            is_green = g > 140 and g > r * 1.6 and g > b * 1.6
            if green_only and not is_green:
                continue
            color = MARK if is_green else text_color
            target[x, y] = (color[0], color[1], color[2], min(255, strength))

    return result


def trim(image: Image.Image) -> Image.Image:
    bbox = image.getbbox()
    if not bbox:
        raise RuntimeError("No visible artwork found in the supplied logo.")
    left, top, right, bottom = bbox
    return image.crop(
        (
            max(0, left - PADDING),
            max(0, top - PADDING),
            min(image.width, right + PADDING),
            min(image.height, bottom + PADDING),
        )
    )


def build_favicon(source: Image.Image) -> None:
    mark = trim(isolate(source, INK, green_only=True))
    size = 128
    inner = size - 40
    ratio = min(inner / mark.width, inner / mark.height)
    mark = mark.resize((max(1, round(mark.width * ratio)), max(1, round(mark.height * ratio))), Image.Resampling.LANCZOS)

    tile = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(tile)
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=28, fill=DEEP_GREEN)
    left = (size - mark.width) // 2
    top = (size - mark.height) // 2
    tile.alpha_composite(mark, (left, top))
    tile.save(BRAND / "favicon.png")


def main() -> None:
    source = load_source("logo.png", "logo-original-black.png")
    load_source("favicon.png", "favicon-original-black.png")

    header = trim(isolate(source, INK))
    header.save(BRAND / "logo.png")

    footer = trim(isolate(source, WHITE))
    footer.save(BRAND / "logo-footer.png")

    build_favicon(source)
    print(f"logo.png {header.size}, logo-footer.png {footer.size}, favicon.png (128, 128)")


if __name__ == "__main__":
    main()
