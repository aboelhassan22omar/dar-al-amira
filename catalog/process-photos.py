"""
Prepares a product's photos for the store (owner products, 2026-12-09).

    python catalog/process-photos.py catalog/<slug>

Reads catalog/<slug>/photos/<file>.(jpg|jpeg|png|webp) for every photo listed in product.json and writes
apps/storefront/public/products/<slug>/<file>.webp plus manifest.json for import-product.ts.

Each photo: upright (phone rotation), a light colour and contrast lift, gentle sharpening, at most
1600 px tall, WebP. A photo with "hide" boxes ([left, top, right, bottom] in source pixels) gets those
areas softly blurred into their surroundings: for the text of the group's other shop pages.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

folder = Path(sys.argv[1]).resolve()
spec = json.loads((folder / "product.json").read_text(encoding="utf-8"))
out_dir = folder.parent.parent / "apps" / "storefront" / "public" / "products" / spec["slug"]
out_dir.mkdir(parents=True, exist_ok=True)


def never_shipped(name: str) -> bool:
    """Chroma-key sources (_CHROMA_SOURCE_*_DO_NOT_UPLOAD*) only feed generate-photos.mjs: never the store."""
    return name.startswith("_CHROMA_SOURCE_") or "DO_NOT_UPLOAD" in name


def find(stem: str, sub: str = "photos") -> Path:
    for ext in ("jpg", "jpeg", "png", "webp", "JPG", "JPEG", "PNG"):
        candidate = folder / sub / f"{stem}.{ext}"
        if candidate.exists():
            return candidate
    raise SystemExit(f"Missing photo {stem} in {folder / sub}")


def hide(image: Image.Image, box: list[int]) -> Image.Image:
    """Blurs one area so the text in it disappears, with a feathered edge."""
    left, top, right, bottom = box
    pad = 18
    region = (max(0, left - pad), max(0, top - pad), min(image.width, right + pad), min(image.height, bottom + pad))
    patch = image.crop(region).filter(ImageFilter.GaussianBlur(28))
    mask = Image.new("L", patch.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((pad // 2, pad // 2, patch.width - pad // 2, patch.height - pad // 2), radius=pad, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(pad / 2))
    image.paste(patch, region[:2], mask)
    return image


# Source photos with another shop's watermark (owner, 2026-12-12): references only, never the store.
watermarked = set(spec.get("watermarked", []))

manifest = []
for photo in spec["photos"]:
    if never_shipped(photo["file"]):
        raise SystemExit(f"{photo['file']} is a chroma-key source and is never put in the store")
    if photo["file"] in watermarked:
        raise SystemExit(f"{photo['file']} carries another shop's watermark and is never put in the store")
    source = find(photo["file"], photo.get("dir", "photos"))
    image = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
    for box in photo.get("hide", []):
        image = hide(image, box)
    # Small photos (forwarded through WhatsApp) are enlarged first, so the card is not blurry on a phone.
    # Generated studio photos are already clean: no contrast or sharpening pass on them.
    generated = photo.get("dir") == "generated"
    if image.width < 600:
        image = image.resize((image.width * 2, image.height * 2), Image.LANCZOS)
    if not generated:
        image = ImageOps.autocontrast(image, cutoff=0.4)
        image = ImageEnhance.Color(image).enhance(1.05)
        image = image.filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=3))
    if image.height > 1600:
        image = image.resize((round(image.width * 1600 / image.height), 1600), Image.LANCZOS)
    name = f"{photo['file']}.webp"
    image.save(out_dir / name, "WEBP", quality=86, method=6)
    manifest.append({
        "url": f"/products/{spec['slug']}/{name}",
        "width": image.width,
        "height": image.height,
        "color": photo.get("color"),
        "alt": photo["alt"],
    })

(out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"{len(manifest)} photos ready for {spec['slug']}")
