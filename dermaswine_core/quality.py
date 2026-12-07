"""Input validation (technical image quality), separate from the disease decision.

EXPERIMENTAL: thresholds are unvalidated starting points and must be tuned on
field samples. Only technically unusable inputs are *rejected* (corrupt,
unsupported format, tiny, blank/near-black/near-white). Everything else that
looks suboptimal (blur, dim/bright light, small/distant subject, odd framing)
is reported as a *warning* and never blocks inference or changes the decision.

No check here can confirm that a pig is present (see subject_check).
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

SUPPORTED_FORMATS = ("JPEG", "PNG", "WEBP")

DEFAULT_QUALITY: Dict[str, Any] = {
    "experimental": True,
    "max_upload_bytes": 15 * 1024 * 1024,
    "max_pixels": 50_000_000,
    "min_side_reject_px": 128,
    "min_side_warn_px": 320,
    "min_file_bytes": 1024,
    "uniform_std_reject": 3.0,
    "mean_luma_reject_low": 8.0,
    "mean_luma_reject_high": 248.0,
    "mean_luma_warn_low": 50.0,
    "mean_luma_warn_high": 210.0,
    "clipped_fraction_warn": 0.35,
    "blur_laplacian_var_warn": 25.0,
    "max_aspect_ratio_warn": 3.0,
    "analysis_max_side": 512,
}

RETAKE = {
    "CORRUPT_IMAGE": "The file could not be read. Take the photo again or choose a different image.",
    "UNSUPPORTED_FORMAT": "Use a JPEG, PNG or WebP photo (HEIC is not supported by the server).",
    "IMAGE_TOO_LARGE": "The image is too large. Use the original camera photo at normal resolution.",
    "LOW_RESOLUTION": "The photo is too small. Retake it at the camera's normal resolution.",
    "BLANK_IMAGE": "The photo looks blank or fully covered. Uncover the lens and retake it.",
    "UNDEREXPOSED": "The photo is almost black. Retake it in brighter, even light.",
    "OVEREXPOSED": "The photo is almost white. Retake it away from direct glare.",
    "EMPTY_FILE": "No image data was received. Try again.",
    "DARK": "The photo is dim. Retake it in brighter, even daylight if possible.",
    "BRIGHT": "The photo is very bright. Reduce glare and retake it if possible.",
    "CLIPPED_LIGHTING": "Large parts are very dark or very bright. Avoid harsh shadows and glare.",
    "POSSIBLE_BLUR": "The photo may be blurry. Hold steady and let the camera focus before capturing.",
    "SMALL_IMAGE": "The photo is lower resolution than the model input. Move closer to the skin area.",
    "UNUSUAL_FRAMING": "The photo has an unusual shape. Frame the pig's skin area in a normal photo.",
}


class ImageRejected(Exception):
    def __init__(self, code: str, message: str, status_code: int = 422):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.retake = RETAKE.get(code, "")

    def as_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "message": self.message, "retake_instructions": self.retake}


@dataclass
class LoadedImage:
    rgb: np.ndarray  # H x W x 3, uint8, EXIF-orientation applied
    width: int
    height: int
    format: str
    byte_size: int


def merged_quality_config(overrides: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    cfg = dict(DEFAULT_QUALITY)
    for key, value in (overrides or {}).items():
        if key in cfg:
            cfg[key] = value
    return cfg


def load_image(data: bytes, cfg: Optional[Dict[str, Any]] = None) -> LoadedImage:
    cfg = cfg or DEFAULT_QUALITY
    if not data:
        raise ImageRejected("EMPTY_FILE", "The uploaded file is empty.", 400)
    if len(data) > cfg["max_upload_bytes"]:
        raise ImageRejected("IMAGE_TOO_LARGE", "The uploaded image exceeds the size limit.", 413)
    if len(data) < cfg["min_file_bytes"]:
        raise ImageRejected("CORRUPT_IMAGE", "The uploaded file is too small to be a photo.")

    Image.MAX_IMAGE_PIXELS = None  # we enforce our own limit below
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = (probe.format or "").upper()
            width, height = probe.size
            if fmt not in SUPPORTED_FORMATS:
                raise ImageRejected("UNSUPPORTED_FORMAT", f"Image format '{fmt or 'unknown'}' is not supported.", 415)
            if width * height > cfg["max_pixels"]:
                raise ImageRejected("IMAGE_TOO_LARGE", "The image has too many pixels.", 413)
            probe.load()
            oriented = ImageOps.exif_transpose(probe)
            rgb = np.asarray(oriented.convert("RGB"), dtype=np.uint8)
    except ImageRejected:
        raise
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ImageRejected("CORRUPT_IMAGE", "The image file could not be decoded.") from exc

    h, w = rgb.shape[:2]
    return LoadedImage(rgb=np.ascontiguousarray(rgb), width=w, height=h, format=fmt, byte_size=len(data))


def _laplacian_variance(gray: np.ndarray) -> float:
    import cv2

    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def assess_quality(image: LoadedImage, cfg: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Return {status, reasons, metrics, experimental}. Raises ImageRejected for unusable input."""
    cfg = cfg or DEFAULT_QUALITY
    h, w = image.height, image.width
    min_side, max_side = min(h, w), max(h, w)

    if min_side < cfg["min_side_reject_px"]:
        raise ImageRejected(
            "LOW_RESOLUTION", f"The image ({w}x{h}px) is below the minimum usable size."
        )

    import cv2

    scale = cfg["analysis_max_side"] / float(max_side)
    small = image.rgb if scale >= 1 else cv2.resize(
        image.rgb, (max(1, round(w * scale)), max(1, round(h * scale))), interpolation=cv2.INTER_AREA
    )
    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
    mean = float(gray.mean())
    std = float(gray.std())
    dark_fraction = float((gray < 25).mean())
    bright_fraction = float((gray > 235).mean())
    lap_var = _laplacian_variance(gray)

    metrics = {
        "width": w,
        "height": h,
        "format": image.format,
        "mean_luminance": round(mean, 2),
        "luminance_std": round(std, 2),
        "dark_fraction": round(dark_fraction, 4),
        "bright_fraction": round(bright_fraction, 4),
        "laplacian_variance": round(lap_var, 2),
    }

    if mean < cfg["mean_luma_reject_low"]:
        raise ImageRejected("UNDEREXPOSED", "The image is almost completely black.")
    if mean > cfg["mean_luma_reject_high"]:
        raise ImageRejected("OVEREXPOSED", "The image is almost completely white.")
    if std < cfg["uniform_std_reject"]:
        raise ImageRejected("BLANK_IMAGE", "The image has almost no detail.")

    warnings: List[Dict[str, str]] = []

    def warn(code: str, message: str) -> None:
        warnings.append({"code": code, "message": message, "retake_instructions": RETAKE[code]})

    if min_side < cfg["min_side_warn_px"]:
        warn("SMALL_IMAGE", f"Image shorter side is {min_side}px (model input is 320px).")
    if mean < cfg["mean_luma_warn_low"]:
        warn("DARK", "Image appears dim.")
    elif mean > cfg["mean_luma_warn_high"]:
        warn("BRIGHT", "Image appears very bright.")
    if max(dark_fraction, bright_fraction) > cfg["clipped_fraction_warn"]:
        warn("CLIPPED_LIGHTING", "Large areas are very dark or very bright.")
    if lap_var < cfg["blur_laplacian_var_warn"]:
        warn("POSSIBLE_BLUR", "Image sharpness is low.")
    if max_side / float(min_side) > cfg["max_aspect_ratio_warn"]:
        warn("UNUSUAL_FRAMING", "Image aspect ratio is unusual.")

    return {
        "status": "warning" if warnings else "ok",
        "reasons": warnings,
        "metrics": metrics,
        "experimental": True,
    }


SUBJECT_CHECK = {
    "status": "not_evaluated",
    "note": (
        "The model has four trained classes and is not a pig-presence detector. "
        "Pig presence is not verified; dedicated input validation is pending."
    ),
}
