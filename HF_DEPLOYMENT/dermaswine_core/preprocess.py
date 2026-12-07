"""Letterbox preprocessing matching the evaluation protocol (rect=False).

The image is scaled by min(imgsz/h, imgsz/w), centered on an imgsz x imgsz
canvas filled with 114 (Ultralytics default). Aspect ratio is preserved: no
stretching, no center cropping, no enhancement, no re-compression.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Tuple

import numpy as np


@dataclass(frozen=True)
class LetterboxMeta:
    scale: float
    pad_left: int
    pad_top: int
    new_w: int
    new_h: int
    orig_w: int
    orig_h: int
    size: int


def letterbox_rgb(rgb: np.ndarray, size: int = 320, color: int = 114) -> Tuple[np.ndarray, LetterboxMeta]:
    """Return (BGR uint8 size x size x 3 array, meta). Input is RGB."""
    import cv2

    h, w = rgb.shape[:2]
    scale = min(size / h, size / w)
    new_w, new_h = int(round(w * scale)), int(round(h * scale))
    bgr = rgb[:, :, ::-1]
    if (new_w, new_h) != (w, h):
        interp = cv2.INTER_LINEAR if scale >= 1 else cv2.INTER_AREA
        resized = cv2.resize(np.ascontiguousarray(bgr), (new_w, new_h), interpolation=interp)
    else:
        resized = np.ascontiguousarray(bgr)

    dw, dh = (size - new_w) / 2.0, (size - new_h) / 2.0
    top, bottom = int(round(dh - 0.1)), int(round(dh + 0.1))
    left, right = int(round(dw - 0.1)), int(round(dw + 0.1))
    canvas = cv2.copyMakeBorder(
        resized, top, bottom, left, right, cv2.BORDER_CONSTANT, value=(color, color, color)
    )
    assert canvas.shape[0] == size and canvas.shape[1] == size, canvas.shape
    meta = LetterboxMeta(scale, left, top, new_w, new_h, w, h, size)
    return np.ascontiguousarray(canvas), meta


def unletterbox_box(xyxy, meta: LetterboxMeta) -> Tuple[float, float, float, float]:
    """Map a box from letterboxed pixels to normalized original-image coordinates."""
    x1, y1, x2, y2 = [float(v) for v in xyxy]
    x1 = (x1 - meta.pad_left) / meta.scale / meta.orig_w
    x2 = (x2 - meta.pad_left) / meta.scale / meta.orig_w
    y1 = (y1 - meta.pad_top) / meta.scale / meta.orig_h
    y2 = (y2 - meta.pad_top) / meta.scale / meta.orig_h
    clamp = lambda v: min(1.0, max(0.0, v))
    return clamp(x1), clamp(y1), clamp(x2), clamp(y2)
