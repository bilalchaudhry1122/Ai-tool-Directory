"""Uploaded pictures: only real pictures get in, they are resized and their hidden data is removed."""

from io import BytesIO

import pytest
from PIL import Image

from app.services.blog_media import MediaError, process_image


def _png(w: int, h: int, mode: str = "RGB", fmt: str = "PNG", **save) -> bytes:
    out = BytesIO()
    Image.new(mode, (w, h), (200, 30, 30, 128) if mode == "RGBA" else (200, 30, 30)).save(out, fmt, **save)
    return out.getvalue()


def test_large_photo_is_resized_to_jpeg():
    data, mime, w, h = process_image(_png(3200, 1800, fmt="JPEG"))
    assert mime == "image/jpeg" and (w, h) == (1600, 900)
    assert Image.open(BytesIO(data)).format == "JPEG"


def test_see_through_picture_stays_png():
    _, mime, w, h = process_image(_png(400, 300, mode="RGBA"))
    assert mime == "image/png" and (w, h) == (400, 300)


def test_camera_data_is_removed():
    exif = Image.Exif()
    exif[0x010F] = "SecretCam"  # camera maker
    data, *_ = process_image(_png(800, 600, fmt="JPEG", exif=exif.tobytes()))
    assert "SecretCam".encode() not in data
    assert not Image.open(BytesIO(data)).getexif()


@pytest.mark.parametrize("raw", [b"", b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", b"%PDF-1.4 hello"])
def test_non_pictures_are_refused(raw):
    with pytest.raises(MediaError):
        process_image(raw)


def test_tiny_picture_is_refused():
    with pytest.raises(MediaError, match="too small"):
        process_image(_png(50, 50))
