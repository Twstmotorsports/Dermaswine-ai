"""Image-quality validation and letterbox preprocessing tests."""

import io

import numpy as np
import pytest
from PIL import Image

from conftest import jpeg_bytes, textured
from dermaswine_core.preprocess import letterbox_rgb, unletterbox_box
from dermaswine_core.quality import ImageRejected, assess_quality, load_image


def test_corrupted_image_rejected():
    with pytest.raises(ImageRejected) as exc:
        load_image(b"\xff\xd8\xff\xe0" + b"garbage" * 400)
    assert exc.value.code == "CORRUPT_IMAGE" and exc.value.retake


def test_truncated_jpeg_rejected(good_jpeg):
    with pytest.raises(ImageRejected) as exc:
        load_image(good_jpeg[: len(good_jpeg) // 3])
    assert exc.value.code == "CORRUPT_IMAGE"


def test_empty_file():
    with pytest.raises(ImageRejected) as exc:
        load_image(b"")
    assert exc.value.code == "EMPTY_FILE" and exc.value.status_code == 400


def test_unsupported_format_gif():
    buf = io.BytesIO()
    Image.fromarray(textured(200, 200)).save(buf, "GIF")
    with pytest.raises(ImageRejected) as exc:
        load_image(buf.getvalue() + b"\0" * 2000)
    assert exc.value.code == "UNSUPPORTED_FORMAT"


def test_png_and_webp_accepted():
    for fmt in ("PNG", "WEBP"):
        buf = io.BytesIO()
        Image.fromarray(textured(300, 300)).save(buf, fmt)
        assert load_image(buf.getvalue()).format == fmt


def test_low_resolution_rejected():
    img = load_image(jpeg_bytes(textured(96, 96)))
    with pytest.raises(ImageRejected) as exc:
        assess_quality(img)
    assert exc.value.code == "LOW_RESOLUTION"


def test_blank_image_rejected():
    img = load_image(jpeg_bytes(np.full((400, 400, 3), 128, np.uint8)))
    with pytest.raises(ImageRejected) as exc:
        assess_quality(img)
    assert exc.value.code == "BLANK_IMAGE"


def test_black_and_white_rejected():
    rng = np.random.default_rng(1)
    dark = np.clip(rng.normal(2, 4, (400, 400, 3)), 0, 255).astype(np.uint8)
    with pytest.raises(ImageRejected) as exc:
        assess_quality(load_image(jpeg_bytes(dark)))
    assert exc.value.code == "UNDEREXPOSED"
    bright = np.clip(rng.normal(254, 3, (400, 400, 3)), 0, 255).astype(np.uint8)
    with pytest.raises(ImageRejected) as exc:
        assess_quality(load_image(jpeg_bytes(bright)))
    assert exc.value.code == "OVEREXPOSED"


def test_dim_image_warns_but_is_not_rejected():
    dim = (textured() * 0.22).astype(np.uint8)
    q = assess_quality(load_image(jpeg_bytes(dim)))
    assert q["status"] == "warning"
    assert "DARK" in [r["code"] for r in q["reasons"]]
    assert q["experimental"] is True


def test_blurry_image_warns_not_rejected():
    import cv2

    blurred = cv2.GaussianBlur(textured(), (0, 0), 12)
    q = assess_quality(load_image(jpeg_bytes(blurred)))
    assert "POSSIBLE_BLUR" in [r["code"] for r in q["reasons"]]


def test_small_distant_image_warns_only():
    q = assess_quality(load_image(jpeg_bytes(textured(200, 260))))
    assert q["status"] == "warning"
    assert "SMALL_IMAGE" in [r["code"] for r in q["reasons"]]


def test_good_image_ok(good_jpeg):
    q = assess_quality(load_image(good_jpeg))
    assert q["status"] == "ok" and q["reasons"] == []


def test_exif_orientation_applied():
    arr = textured(300, 500)  # landscape pixels
    data = jpeg_bytes(arr, exif_orientation=6)  # rotate 90 -> portrait
    img = load_image(data)
    assert (img.width, img.height) == (300, 500)


# ----------------------------------------------------------------- letterbox
@pytest.mark.parametrize("h,w", [(480, 640), (640, 480), (320, 320), (1000, 300), (100, 900)])
def test_letterbox_square_aspect_preserved(h, w):
    rgb = textured(max(h, 64), max(w, 64))[:h, :w]
    out, meta = letterbox_rgb(rgb, 320)
    assert out.shape == (320, 320, 3)
    assert abs(meta.new_w / meta.new_h - w / h) < 0.02 * max(1, w / h)
    assert max(meta.new_w, meta.new_h) == 320
    # padding is 114 outside the content (not stretched, not cropped)
    if meta.pad_left > 1:
        assert (out[:, : meta.pad_left - 1] == 114).all()
    if meta.pad_top > 1:
        assert (out[: meta.pad_top - 1] == 114).all()


def test_letterbox_box_roundtrip_covers_full_image():
    rgb = textured(480, 640)
    _, meta = letterbox_rgb(rgb, 320)
    x1, y1, x2, y2 = unletterbox_box(
        (meta.pad_left, meta.pad_top, meta.pad_left + meta.new_w, meta.pad_top + meta.new_h), meta
    )
    assert (round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)) == (0.0, 0.0, 1.0, 1.0)


def test_letterbox_bgr_channel_order():
    rgb = np.zeros((320, 320, 3), np.uint8)
    rgb[..., 0] = 200  # red in RGB
    out, _ = letterbox_rgb(rgb, 320)
    assert out[160, 160, 2] == 200 and out[160, 160, 0] == 0  # BGR
