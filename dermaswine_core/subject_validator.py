"""Stage 1 lightweight pig / non-pig subject validator using MobileNetV3-Small (ImageNet-1K).

Uses verified ImageNet-1K class ranges:
- Pig superclass: 341 (hog), 342 (wild boar), 343 (warthog)
- Domestic dog superclass: 151..268 (Chihuahua through Mexican hairless)
- Domestic cat superclass: 281..285 (tabby, tiger cat, Persian cat, Siamese cat, Egyptian cat)

Decision flow:
- Confident pig (pig_prob >= pig_threshold or top-1 in PIG_IMAGENET_IDS) -> "pig"
- Confident non-pig (max(top1_prob, dog_prob, cat_prob) >= non_pig_threshold and pig_prob < 0.05)
  -> "non_pig" (Invalid Sample; blocked before E1)
- Otherwise -> "uncertain" (Unable to Verify Sample; blocked from auto-reaching E1 until verified)
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, Optional

import numpy as np

log = logging.getLogger("dermaswine.subject")

PIG_IMAGENET_IDS = {341, 342, 343}
DOG_IMAGENET_IDS = set(range(151, 269))  # 151..268 inclusive
CAT_IMAGENET_IDS = set(range(281, 286))  # 281..285 inclusive

DEFAULT_NON_PIG_THRESHOLD = 0.95
DEFAULT_PIG_THRESHOLD = 0.05

MSG_INVALID_SAMPLE = "This image does not appear to show a pig. Upload or take a clear photo of a pig."
MSG_UNABLE_TO_VERIFY = (
    "The system could not verify that the image shows a pig. "
    "Take another photo that clearly shows the pig or its skin."
)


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
        dog_prob = float(sum(float(probs[i]) for i in DOG_IMAGENET_IDS))
        cat_prob = float(sum(float(probs[i]) for i in CAT_IMAGENET_IDS))
        top_prob, top_idx = torch.max(probs, dim=0)
        top_prob_f = float(top_prob)
        top_idx_i = int(top_idx)
        top_label = self.categories[top_idx_i] if top_idx_i < len(self.categories) else str(top_idx_i)
        non_pig_score = max(top_prob_f if top_idx_i not in PIG_IMAGENET_IDS else 0.0, dog_prob, cat_prob)
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)

        if pig_prob >= self.pig_threshold or top_idx_i in PIG_IMAGENET_IDS:
            status = "pig"
            message = ""
        elif non_pig_score >= self.non_pig_threshold and pig_prob < 0.05:
            status = "non_pig"
            message = MSG_INVALID_SAMPLE
        else:
            status = "uncertain"
            message = MSG_UNABLE_TO_VERIFY

        return {
            "status": status,
            "message": message,
            "model": "mobilenet_v3_small_imagenet1k",
            "pig_probability": round(pig_prob, 4),
            "dog_superclass_probability": round(dog_prob, 4),
            "cat_superclass_probability": round(cat_prob, 4),
            "non_pig_score": round(non_pig_score, 4),
            "top_imagenet_label": top_label,
            "top_imagenet_prob": round(top_prob_f, 4),
            "latency_ms": latency_ms,
        }
