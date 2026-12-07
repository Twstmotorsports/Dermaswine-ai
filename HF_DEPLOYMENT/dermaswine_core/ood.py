"""Feature-space OOD detector using E1's penultimate SPPF backbone features.

Zero extra neural network weights: attaches a forward hook to layer 9 (SPPF)
during the existing single E1 inference pass, global-average-pools the feature
map, and computes both Mahalanobis distance and Cosine distance to the 4-class
in-distribution feature statistics.

Shadow-only by default (`auto_reject_enabled=False`): never overrides Policy 2
until calibrated and validated on real out-of-scope swine skin conditions.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np


class FeatureOODDetector:
    def __init__(self, stats_path: Optional[Path] = None, auto_reject: bool = False):
        self.stats_path = stats_path
        self.auto_reject = auto_reject
        self.means: Optional[np.ndarray] = None  # (C, D)
        self.cov_inv: Optional[np.ndarray] = None  # (D, D)
        self.norm_means: Optional[np.ndarray] = None  # (C, D)
        self.mahal_threshold: Optional[float] = None
        self.cosine_threshold: Optional[float] = None
        if stats_path and stats_path.is_file():
            self.load_stats(stats_path)

    def load_stats(self, path: Path) -> None:
        data = json.loads(path.read_text(encoding="utf-8"))
        self.means = np.asarray(data["class_means"], dtype=np.float32)
        self.cov_inv = np.asarray(data["shared_cov_inv"], dtype=np.float32)
        norms = np.linalg.norm(self.means, axis=1, keepdims=True) + 1e-8
        self.norm_means = self.means / norms
        self.mahal_threshold = float(data.get("mahal_p95", 0.0)) or None
        self.cosine_threshold = float(data.get("cosine_p95", 0.0)) or None

    @property
    def ready(self) -> bool:
        return self.means is not None and self.cov_inv is not None

    @staticmethod
    def fit_and_save(features_by_class: Dict[int, list[np.ndarray]], out_path: Path) -> Dict[str, Any]:
        class_ids = sorted(features_by_class.keys())
        means = []
        centered = []
        for cid in class_ids:
            arr = np.stack(features_by_class[cid], axis=0).astype(np.float64)
            mu = arr.mean(axis=0)
            means.append(mu)
            centered.append(arr - mu)
        means_arr = np.stack(means, axis=0)
        all_centered = np.concatenate(centered, axis=0)
        cov = (all_centered.T @ all_centered) / max(1, len(all_centered) - 1)
        # Ledoit-style shrinkage / ridge regularization for numerical stability
        reg = 1e-2 * np.trace(cov) / cov.shape[0]
        cov_inv = np.linalg.inv(cov + reg * np.eye(cov.shape[0]))

        norm_means = means_arr / (np.linalg.norm(means_arr, axis=1, keepdims=True) + 1e-8)
        mahal_vals, cos_vals = [], []
        for cid in class_ids:
            for feat in features_by_class[cid]:
                f64 = feat.astype(np.float64)
                diffs = f64[None, :] - means_arr
                md = np.sqrt(np.min(np.einsum("ij,jk,ik->i", diffs, cov_inv, diffs)))
                cd = 1.0 - float(np.max(norm_means @ (f64 / (np.linalg.norm(f64) + 1e-8))))
                mahal_vals.append(float(md))
                cos_vals.append(float(cd))

        payload = {
            "class_ids": class_ids,
            "feature_dim": int(means_arr.shape[1]),
            "mahal_p95": float(np.percentile(mahal_vals, 95)),
            "cosine_p95": float(np.percentile(cos_vals, 95)),
            "class_means": means_arr.astype(np.float32).tolist(),
            "shared_cov_inv": cov_inv.astype(np.float32).tolist(),
        }
        out_path.write_text(json.dumps(payload), encoding="utf-8")
        return {
            "feature_dim": payload["feature_dim"],
            "mahal_p95": round(payload["mahal_p95"], 4),
            "cosine_p95": round(payload["cosine_p95"], 4),
        }

    def score(self, feature: np.ndarray) -> Dict[str, Any]:
        if not self.ready:
            return {"status": "not_evaluated", "auto_reject_enabled": self.auto_reject}
        t0 = time.perf_counter()
        f = feature.astype(np.float32)
        diffs = f[None, :] - self.means
        mahal = float(np.sqrt(max(0.0, float(np.min(np.einsum("ij,jk,ik->i", diffs, self.cov_inv, diffs))))))
        f_norm = f / (float(np.linalg.norm(f)) + 1e-8)
        cosine_dist = float(1.0 - float(np.max(self.norm_means @ f_norm)))
        flagged = bool(
            (self.mahal_threshold and mahal > self.mahal_threshold)
            or (self.cosine_threshold and cosine_dist > self.cosine_threshold)
        )
        return {
            "status": "shadow_evaluated",
            "mahalanobis_distance": round(mahal, 4),
            "cosine_distance": round(cosine_dist, 4),
            "mahal_threshold_p95": round(self.mahal_threshold, 4) if self.mahal_threshold else None,
            "cosine_threshold_p95": round(self.cosine_threshold, 4) if self.cosine_threshold else None,
            "possible_unsupported_condition": flagged,
            "auto_reject_enabled": self.auto_reject,
            "latency_ms": round((time.perf_counter() - t0) * 1000, 3),
        }
