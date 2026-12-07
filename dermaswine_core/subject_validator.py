"""Stage 1 lightweight pig / non-pig subject validator using MobileNetV3-Small (ImageNet-1K).

- Confident non-pig (e.g. dogs, cats, objects with top-1 prob >= non_pig_threshold and pig prob < 0.05)
  -> status="non_pig" (rejected before E1; triggers Invalid Sample Modal).
- Confident pig (ImageNet classes 341 hog, 342 wild boar, 343 warthog combined >= pig_threshold)
  -> status="pig" (proceeds to E1).
- Uncertain (typical for tight close-up pig skin patches)
  -> status="uncertain" (triggers Subject Verification Modal so legitimate close-ups are not
     falsely rejected; user confirmation proceeds to E1).
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, Optional

import numpy as np

log = logging.getLogger("dermaswine.subject")

PIG_IMAGENET_IDS = {341, 342, 343}  # hog, wild boar, warthog
DEFAULT_NON_PIG_THRESHOLD = 0.55
DEFAULT_PIG_THRESHOLD = 0.15


class SubjectValidator:
    def __init__(
        self,
        non_pig_threshold: float = DEFAULT_NON_PIG_THRESHOLD,
        pig_threshold: float = DEFAULT_PIG_THRESHOLD,
    ):
        self.non_pig_threshold = non_pig_threshold
        self.pig_threshold = pig_threshold
        self.model = None
        self.preprocess = None
        self.categories: list[str] = []
        self.load_error: Optional[str] = None

    def load(self) -> None:
        try:
            import torch
            from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

            weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1
            self.preprocess = weights.transforms()
            self.categories = list(weights.meta.get("categories", []))
            model = mobilenet_v3_small(weights=weights)
            model.eval()
            self.model = model
            self.load_error = None
            # One-time warmup
            with torch.inference_mode():
                self.model(torch.zeros(1, 3, 224, 224))
        except Exception as exc:  # noqa: BLE001
            self.model = None
            self.load_error = f"{type(exc).__name__}: {exc}"
            log.warning("SubjectValidator unavailable: %s", self.load_error)

    @property
    def ready(self) -> bool:
        return self.model is not None and self.preprocess is not None

    def validate_rgb(self, rgb: np.ndarray) -> Dict[str, Any]:
        if not self.ready:
            return {
                "status": "not_evaluated",
                "note": self.load_error or "Subject validator not loaded.",
            }
        import torch
        from PIL import Image

        t0 = time.perf_counter()
        pil_img = Image.fromarray(rgb)
        tensor = self.preprocess(pil_img).unsqueeze(0)
        with torch.inference_mode():
            logits = self.model(tensor)[0]
            probs = torch.softmax(logits, dim=0)

        pig_prob = float(sum(float(probs[i]) for i in PIG_IMAGENET_IDS))
        top_prob, top_idx = torch.max(probs, dim=0)
        top_prob_f = float(top_prob)
        top_idx_i = int(top_idx)
        top_label = self.categories[top_idx_i] if top_idx_i < len(self.categories) else str(top_idx_i)
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)

        if pig_prob >= self.pig_threshold or top_idx_i in PIG_IMAGENET_IDS:
            status = "pig"
        elif top_prob_f >= self.non_pig_threshold and pig_prob < 0.05:
            status = "non_pig"
        else:
            status = "uncertain"

        return {
            "status": status,
            "model": "mobilenet_v3_small_imagenet1k",
            "pig_probability": round(pig_prob, 4),
            "top_imagenet_label": top_label,
            "top_imagenet_prob": round(top_prob_f, 4),
            "latency_ms": latency_ms,
        }
