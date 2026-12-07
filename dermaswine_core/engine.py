"""Single-model inference service (one YOLOv8s pass per valid scan)."""

from __future__ import annotations

import json
import logging
import os
import threading
import time
import uuid
from typing import Any, Dict, List, Optional

import numpy as np

from . import decision as D
from .config import (
    EXPECTED_ULTRALYTICS,
    IntegrityError,
    ModelPackage,
    load_package,
)
from .preprocess import letterbox_rgb, unletterbox_box
from .quality import SUBJECT_CHECK, ImageRejected, assess_quality, load_image, merged_quality_config
from .subject_validator import SubjectValidator

log = logging.getLogger("dermaswine")

RETAKE_INCONCLUSIVE = [
    "Fill the frame with the affected skin area, 15-30 cm from the pig.",
    "Use bright, even daylight and avoid harsh shadows or glare.",
    "Hold steady so the photo is sharp, then scan again.",
]


class ModelUnavailable(RuntimeError):
    pass


class InferenceService:
    def __init__(self, package: Optional[ModelPackage] = None, model: Any = None):
        self._package = package
        self.model = model
        self.load_error: Optional[str] = None
        self.checkpoint_verified = False
        self.ultralytics_version: Optional[str] = None
        self.config_mismatches: List[str] = []
        self.cold_start_ms: Optional[float] = None
        self._lock = threading.Lock()
        self._quality_cfg: Dict[str, Any] = merged_quality_config(package.quality if package else None)
        self.subject_validator: Optional[SubjectValidator] = None
        if package is not None and model is not None:
            self.config_mismatches = list(package.mismatches)

    # ------------------------------------------------------------------ load
    def load(self) -> None:
        """Verify integrity, then load the checkpoint once. Never raises."""
        started = time.perf_counter()
        try:
            self._package = self._package or load_package(verify_checkpoint=True)
            self.checkpoint_verified = True
            self._quality_cfg = merged_quality_config(self._package.quality)
            self.config_mismatches = list(self._package.mismatches)

            import ultralytics
            from ultralytics import YOLO

            self.ultralytics_version = ultralytics.__version__
            if self.ultralytics_version != EXPECTED_ULTRALYTICS:
                self.config_mismatches.append(
                    f"ultralytics {self.ultralytics_version} (package built with {EXPECTED_ULTRALYTICS})"
                )
            model = YOLO(str(self._package.checkpoint_path))
            names = getattr(model, "names", {})
            expected = {k: v for k, v in D.CLASSES.items()}
            if {int(k): v for k, v in dict(names).items()} != expected:
                self.config_mismatches.append("checkpoint class names differ from required class IDs")
                raise IntegrityError("Checkpoint class mapping does not match the required class IDs.")
            self.model = model
            self.load_error = None
            # One-time warm-up on a blank canvas so the first user request is not the first forward pass.
            blank = np.full((320, 320, 3), 114, dtype=np.uint8)
            self.model.predict(source=blank, **self._package.predict_kwargs())
            if os.getenv("DERMASWINE_SUBJECT_VALIDATION", "1").strip() != "0":
                sv = SubjectValidator()
                sv.load()
                if sv.ready:
                    self.subject_validator = sv
        except Exception as exc:  # noqa: BLE001 - startup must never crash the server
            self.model = None
            self.load_error = f"{type(exc).__name__}: {exc}"
            log.error("Model load failed: %s", self.load_error)
        finally:
            self.cold_start_ms = round((time.perf_counter() - started) * 1000, 1)

    @property
    def package(self) -> ModelPackage:
        if self._package is None:
            raise ModelUnavailable(self.load_error or "Model package not configured.")
        return self._package

    @property
    def ready(self) -> bool:
        return self.model is not None and self._package is not None

    # ---------------------------------------------------------------- health
    def health(self) -> Dict[str, Any]:
        pkg = self._package
        status = "ok" if self.ready and not self.config_mismatches else ("degraded" if not self.ready else "ok_with_warnings")
        return {
            "status": status,
            "model_loaded": self.ready,
            "model_version": pkg.model_version if pkg else None,
            "policy_version": pkg.policy_version if pkg else None,
            "policy": pkg.policy_name if pkg else None,
            "decision_policy": pkg.config.get("decision_policy") if pkg else None,
            "thresholds": {
                k: pkg.config[k]
                for k in ("disease_threshold", "healthy_threshold", "disease_veto", "ambiguity_margin")
            }
            if pkg
            else None,
            "inference": pkg.predict_kwargs() if pkg else None,
            "checkpoint_sha256_expected": pkg.expected_sha256 if pkg else None,
            "checkpoint_verified": self.checkpoint_verified,
            "ultralytics_version": self.ultralytics_version,
            "config_mismatches": self.config_mismatches,
            "production_approved": False,
            "subject_validation_enabled": bool(self.subject_validator and self.subject_validator.ready),
            "subject_non_pig_threshold": self.subject_validator.non_pig_threshold if self.subject_validator else None,
            "field_validation": pkg.config.get("field_validation", "pending") if pkg else "pending",
            "cold_start_ms": self.cold_start_ms,
            "detail": self.load_error,
        }

    # --------------------------------------------------------------- predict
    def predict_bytes(
        self,
        data: bytes,
        client_meta: Optional[Dict[str, Any]] = None,
        *,
        skip_subject_check: bool = False,
    ) -> Dict[str, Any]:
        """Run validation + subject check + one inference pass. Raises ImageRejected / ModelUnavailable."""
        if not self.ready:
            raise ModelUnavailable(self.load_error or "The model is not loaded on this server.")
        pkg = self.package
        t0 = time.perf_counter()

        image = load_image(data, self._quality_cfg)
        quality = assess_quality(image, self._quality_cfg)  # raises ImageRejected when unusable
        t_decode = time.perf_counter()

        subject_check = SUBJECT_CHECK
        if self.subject_validator and self.subject_validator.ready:
            sv_res = self.subject_validator.validate_rgb(image.rgb)
            subject_check = sv_res
            if sv_res["status"] == "non_pig":
                # Confident non-pig rejection can NEVER be bypassed by subject_confirmed.
                raise ImageRejected("NON_PIG_SUBJECT", sv_res["message"], 422)
            if sv_res["status"] == "uncertain":
                if skip_subject_check:
                    subject_check = {
                        **sv_res,
                        "status": "user_confirmed",
                        "note": "Confirmed by user via Subject Verification Modal.",
                    }
                else:
                    return {
                        "status": "subject_uncertain",
                        "prediction_id": None,
                        "model_version": pkg.model_version,
                        "policy_version": pkg.policy_version,
                        "subject_check": sv_res,
                        "image_quality": {k: quality[k] for k in ("status", "reasons", "metrics", "experimental") if k in quality},
                        "processing_time_ms": round((time.perf_counter() - t0) * 1000, 1),
                    }

        canvas, meta = letterbox_rgb(image.rgb, int(pkg.config["imgsz"]))
        t_pre = time.perf_counter()

        with self._lock:
            results = self.model.predict(source=canvas, **pkg.predict_kwargs())
        t_inf = time.perf_counter()

        raw_detections = self._extract_detections(results[0], meta)
        scores, issues = D.scores_from_detections((d["class_id"], d["confidence"]) for d in raw_detections)
        response = self.build_response(scores, raw_detections, quality, issues, subject_check=subject_check)
        t_end = time.perf_counter()

        response["processing_time_ms"] = round((t_end - t0) * 1000, 1)
        response["timings_ms"] = {
            "decode_and_quality": round((t_decode - t0) * 1000, 1),
            "preprocess": round((t_pre - t_decode) * 1000, 1),
            "inference": round((t_inf - t_pre) * 1000, 1),
            "postprocess": round((t_end - t_inf) * 1000, 1),
        }
        response["input"] = {"width": image.width, "height": image.height, "bytes": image.byte_size}
        response["capture"] = {k: v for k, v in (client_meta or {}).items() if v}
        self._write_eval_log(response)
        return response

    @staticmethod
    def _extract_detections(result: Any, meta) -> List[Dict[str, Any]]:
        boxes = getattr(result, "boxes", None)
        if boxes is None or len(boxes) == 0:
            return []
        out = []
        for cls, conf, xyxy in zip(boxes.cls.tolist(), boxes.conf.tolist(), boxes.xyxy.tolist()):
            x1, y1, x2, y2 = unletterbox_box(xyxy, meta)
            out.append(
                {
                    "class_id": int(cls),
                    "confidence": float(conf),
                    "box": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
                }
            )
        return out

    def build_response(
        self,
        scores: Dict[int, float],
        raw_detections: List[Dict[str, Any]],
        quality: Dict[str, Any],
        issues: Optional[List[str]] = None,
        policy_name: Optional[str] = None,
        subject_check: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        pkg = self.package
        cfg = pkg.policies[policy_name] if policy_name else pkg.config
        verdict = D.evaluate(scores, cfg, issues=issues)
        predicted = verdict["predicted_class_id"]
        status = D.outcome_status(predicted)

        # Same stored scores, both policies: no second model pass.
        # If score integrity failed, both policies must stay Inconclusive.
        shadow = {
            name: (D.INCONCLUSIVE_ID if issues else D.decide(scores, pcfg))
            for name, pcfg in pkg.policies.items()
        }

        detections = []
        for det in sorted(raw_detections, key=lambda d: d["confidence"], reverse=True)[:20]:
            detections.append(
                {
                    "class_id": det["class_id"],
                    "class_name": D.CLASSES.get(det["class_id"], "Unknown"),
                    "label": D.CLASS_KEYS.get(det["class_id"]),
                    "confidence": det["confidence"],
                    "box": det["box"],
                }
            )

        response: Dict[str, Any] = {
            "prediction_id": uuid.uuid4().hex,
            "model_version": pkg.model_version,
            "policy_version": cfg["policy_version"],
            "predicted_class_id": predicted,
            "predicted_class_name": D.class_name(predicted),
            "status": status,
            "class_scores": {D.CLASS_KEYS[i]: scores[i] for i in sorted(D.CLASSES)},
            "top_disease_score": verdict["top_disease_score"],
            "second_disease_score": verdict["second_disease_score"],
            "ambiguity_gap": verdict["ambiguity_gap"],
            "uncertainty_reasons": verdict["uncertainty_reasons"],
            "detections": detections,
            "image_quality": {k: quality[k] for k in ("status", "reasons", "metrics", "experimental") if k in quality},
            "subject_check": subject_check if subject_check is not None else SUBJECT_CHECK,
            "score_note": "Raw model confidence scores; not calibrated probabilities.",
            "shadow_policy_decisions": {
                name: {"predicted_class_id": cid, "predicted_class_name": D.class_name(cid)}
                for name, cid in shadow.items()
            },
            "thresholds": {
                k: cfg[k]
                for k in ("disease_threshold", "healthy_threshold", "disease_veto", "ambiguity_margin")
            },
            "processing_time_ms": None,
        }
        if issues:
            response["score_issues"] = issues
        if predicted == D.INCONCLUSIVE_ID:
            response["retake_instructions"] = RETAKE_INCONCLUSIVE + [
                r["retake_instructions"] for r in quality.get("reasons", [])
            ]
        return response

    def _write_eval_log(self, response: Dict[str, Any]) -> None:
        path = os.getenv("DERMASWINE_EVAL_LOG")
        if not path:
            return
        record = {
            "ts": time.time(),
            "prediction_id": response["prediction_id"],
            "model_version": response["model_version"],
            "policy_version": response["policy_version"],
            "class_scores": response["class_scores"],
            "predicted_class_id": response["predicted_class_id"],
            "quality_status": response["image_quality"]["status"],
            "quality_reasons": [r["code"] for r in response["image_quality"]["reasons"]],
            "processing_time_ms": response["processing_time_ms"],
            "capture": response.get("capture", {}),
            "shadow": response["shadow_policy_decisions"],
        }
        try:
            with open(path, "a", encoding="utf-8") as handle:
                handle.write(json.dumps(record) + "\n")
        except OSError as exc:
            log.warning("Could not write evaluation log: %s", exc)


def rejection_payload(exc: ImageRejected) -> Dict[str, Any]:
    return {
        "status": "rejected",
        "prediction_id": None,
        "error": exc.as_dict(),
        "image_quality": {"status": "rejected", "reasons": [exc.as_dict()]},
    }
