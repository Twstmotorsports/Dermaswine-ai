"""Centralized, integrity-checked configuration for the active model package.

``models/<package>/model_config.json`` (Policy 2) and ``rollback_config.json``
(Policy 1) are the single source of truth for inference parameters and
decision thresholds. Policy is selected with ``DERMASWINE_POLICY`` (policy2 by
default); both policies use the same checkpoint, so switching is config-only.
"""

from __future__ import annotations

import hashlib
import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List

from .decision import CLASSES, INCONCLUSIVE_ID, validate_policy_config

ROOT = Path(__file__).resolve().parent.parent

EXPECTED_V2_E1_SHA256 = "fa35a5e8bf21af22e75dd03ee066f37c80927c61d17c7a148c78bf3662305f8f"
EXPECTED_ULTRALYTICS = "8.4.212"

POLICY_FILES = {
    "policy2": "model_config.json",
    "policy1": "rollback_config.json",
}

# Exact inference settings required by the V2 evaluation protocol.
REQUIRED_INFERENCE = {
    "imgsz": 320,
    "inference_conf": 0.001,
    "nms_iou": 0.7,
    "max_det": 300,
}


class IntegrityError(RuntimeError):
    """Raised when the checkpoint does not match the package manifest/config."""


class ConfigError(RuntimeError):
    pass


def sha256_file(path: Path, chunk: int = 1024 * 1024) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(chunk), b""):
            digest.update(block)
    return digest.hexdigest()


def _read_json(path: Path) -> Dict[str, Any]:
    try:
        with open(path, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError as exc:
        raise ConfigError(f"Missing configuration file: {path.name}") from exc
    except json.JSONDecodeError as exc:
        raise ConfigError(f"Invalid JSON in {path.name}: {exc}") from exc


@dataclass
class ModelPackage:
    directory: Path
    policy_name: str
    config: Dict[str, Any]
    policies: Dict[str, Dict[str, Any]]
    manifest: Dict[str, Any]
    quality: Dict[str, Any]
    checkpoint_path: Path
    expected_sha256: str
    mismatches: List[str] = field(default_factory=list)

    @property
    def model_version(self) -> str:
        return self.config["model_version"]

    @property
    def policy_version(self) -> str:
        return self.config["policy_version"]

    def predict_kwargs(self) -> Dict[str, Any]:
        """Keyword arguments for ``YOLO.predict`` (from model_config.json only)."""
        return {
            "imgsz": int(self.config["imgsz"]),
            "conf": float(self.config["inference_conf"]),
            "iou": float(self.config["nms_iou"]),
            "max_det": int(self.config["max_det"]),
            "agnostic_nms": False,
            "rect": False,
            "augment": False,
            "half": False,
            "verbose": False,
        }


def models_dir() -> Path:
    return Path(os.getenv("DERMASWINE_MODELS_DIR", str(ROOT / "models")))


def selected_policy() -> str:
    name = os.getenv("DERMASWINE_POLICY", "policy2").strip().lower()
    if name not in POLICY_FILES:
        raise ConfigError(f"Unknown DERMASWINE_POLICY '{name}'. Use one of {sorted(POLICY_FILES)}.")
    return name


def load_package(
    package: str | None = None,
    policy: str | None = None,
    *,
    verify_checkpoint: bool = True,
) -> ModelPackage:
    package = package or os.getenv("DERMASWINE_MODEL_PACKAGE", "v2_e1")
    policy = (policy or selected_policy()).lower()
    if policy not in POLICY_FILES:
        raise ConfigError(f"Unknown policy '{policy}'.")

    directory = models_dir() / package
    policies = {name: _read_json(directory / filename) for name, filename in POLICY_FILES.items()}
    manifest = _read_json(directory / "manifest.json")
    config = policies[policy]

    quality_path = Path(os.getenv("DERMASWINE_QUALITY_CONFIG", str(directory / "quality_config.json")))
    quality = _read_json(quality_path) if quality_path.exists() else {}

    mismatches: List[str] = []

    # Class mapping must be preserved exactly.
    expected_classes = {str(k): v for k, v in CLASSES.items()}
    expected_classes[str(INCONCLUSIVE_ID)] = "Inconclusive"
    for name, cfg in policies.items():
        if cfg.get("classes") != expected_classes:
            raise ConfigError(f"{name}: class mapping differs from the required class IDs.")
        validate_policy_config(cfg)
        for key, required in REQUIRED_INFERENCE.items():
            if cfg.get(key) != required:
                mismatches.append(f"{name}.{key}={cfg.get(key)!r} (required {required!r})")
        if cfg.get("score_calibration", "none") != "none":
            mismatches.append(f"{name}.score_calibration must be 'none'")

    # Policy 1 and Policy 2 must share identical weights.
    if policies["policy1"].get("checkpoint_sha256") != policies["policy2"].get("checkpoint_sha256"):
        raise IntegrityError("Policy 1 and Policy 2 reference different checkpoints.")

    expected_sha = str(config.get("checkpoint_sha256", "")).lower()
    manifest_sha = str(manifest.get("files", {}).get("best.pt", {}).get("sha256", "")).lower()
    if package == "v2_e1" and expected_sha != EXPECTED_V2_E1_SHA256:
        raise IntegrityError("Configured checkpoint SHA-256 does not match the approved V2 E1 hash.")
    if not expected_sha or expected_sha != manifest_sha:
        raise IntegrityError("model_config.json checkpoint hash does not match manifest.json.")

    checkpoint_path = Path(os.getenv("MODEL_PATH", str(directory / config.get("checkpoint", "best.pt"))))
    if verify_checkpoint:
        if not checkpoint_path.is_file():
            raise IntegrityError(f"Checkpoint not found: {checkpoint_path}")
        actual = sha256_file(checkpoint_path)
        if actual != expected_sha:
            raise IntegrityError(
                f"Checkpoint SHA-256 mismatch (expected {expected_sha[:12]}..., got {actual[:12]}...). "
                "Model replacement aborted."
            )

    return ModelPackage(
        directory=directory,
        policy_name=policy,
        config=config,
        policies=policies,
        manifest=manifest,
        quality=quality,
        checkpoint_path=checkpoint_path,
        expected_sha256=expected_sha,
        mismatches=mismatches,
    )
