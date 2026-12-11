"""Pictures uploaded in the blog editor (featured images, social images, pictures in the text).

Every upload is opened with Pillow, so only real pictures get in. It is turned the right way up,
made at most 1600 px wide (2000 px tall), and saved again without its hidden data (camera, GPS
position). Pictures with see-through parts stay PNG; everything else becomes JPEG.
"""

from __future__ import annotations

from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_WIDTH, MAX_HEIGHT = 1600, 2000
MIN_WIDTH, MIN_HEIGHT = 200, 100
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
Image.MAX_IMAGE_PIXELS = 40_000_000  # a "decompression bomb" is refused, not opened


class MediaError(ValueError):
    """A message the admin sees in the upload box."""


def process_image(raw: bytes) -> tuple[bytes, str, int, int]:
    """Return (stored bytes, mime type, width, height), or raise MediaError."""
    if not raw:
        raise MediaError("The file is empty.")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise MediaError("The picture is larger than 5 MB. Make it smaller and try again.")
    try:
        img = Image.open(BytesIO(raw))
        fmt = img.format
        img.load()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise MediaError("This file is not a picture that can be used. Upload a JPG, PNG, WebP or GIF.") from exc
    if fmt not in ALLOWED_FORMATS:
        raise MediaError("Upload a JPG, PNG, WebP or GIF picture.")

    img = ImageOps.exif_transpose(img)  # phone photos: turn them the right way up first
    if img.width < MIN_WIDTH or img.height < MIN_HEIGHT:
        raise MediaError(f"The picture is too small ({img.width}×{img.height}). Use one at least "
                         f"{MIN_WIDTH} px wide and {MIN_HEIGHT} px tall.")
    img.thumbnail((MAX_WIDTH, MAX_HEIGHT), Image.Resampling.LANCZOS)

    see_through = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
    out = BytesIO()
    if see_through:
        img.convert("RGBA").save(out, "PNG", optimize=True)
        mime = "image/png"
    else:
        img.convert("RGB").save(out, "JPEG", quality=85, optimize=True, progressive=True)
        mime = "image/jpeg"
    # Saved fresh: no EXIF or text chunks are copied over.
    return out.getvalue(), mime, img.width, img.height
