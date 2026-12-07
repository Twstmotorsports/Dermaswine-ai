"""Policy decision engine (disease_priority) for DermaSwine V2 E1.

``decide`` is the exact reference implementation supplied with the V2 package.
No epsilon is applied: comparisons use plain float ``>=`` / ``<`` exactly as the
evaluated reference did, so e.g. ``0.25 - 0.20`` (= 0.04999999999999999) does
not satisfy a 0.05 ambiguity margin. Scores are passed through unrounded.

``-1`` (Inconclusive) is an application outcome, never a trained model class.
"""

from __future__ import annotations

import math
from typing import Any, Dict, Iterable, List, Mapping, Tuple

CLASSES: Dict[int, str] = {
    0: "Exudative Epidermitis",
    1: "Healthy",
    2: "Sarcoptic Mange",
    3: "Swine Pox",
}
INCONCLUSIVE_ID = -1
INCONCLUSIVE_NAME = "Inconclusive"

CLASS_KEYS: Dict[int, str] = {
    0: "exudative_epidermitis",
    1: "healthy",
    2: "sarcoptic_mange",
    3: "swine_pox",
}
KEY_TO_ID: Dict[str, int] = {v: k for k, v in CLASS_KEYS.items()}

DISEASE_IDS: List[int] = [0, 2, 3]
HEALTHY_ID = 1

_REQUIRED_POLICY_KEYS = (
    "disease_threshold",
    "healthy_threshold",
    "disease_veto",
    "ambiguity_margin",
)


def decide(scores: Mapping[int, float], config: Mapping[str, Any]) -> int:
    """Exact Policy decision. ``scores`` must contain ids 0..3."""
    ranked = sorted(DISEASE_IDS, key=lambda class_id: scores[class_id], reverse=True)

    top_class = ranked[0]
    top_score = scores[top_class]
    second_score = scores[ranked[1]]
    gap = top_score - second_score

    if top_score >= config["disease_threshold"] and gap >= config["ambiguity_margin"]:
        return top_class

    if scores[1] >= config["healthy_threshold"] and top_score < config["disease_veto"]:
        return 1

    return -1


def validate_policy_config(config: Mapping[str, Any]) -> None:
    for key in _REQUIRED_POLICY_KEYS:
        value = config.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError(f"Policy config key '{key}' must be a finite number, got {value!r}")
        if not 0.0 <= value <= 1.0:
            raise ValueError(f"Policy config key '{key}' must be within [0, 1], got {value!r}")


def _coerce_class_id(key: Any):
    if isinstance(key, bool):
        return None
    if isinstance(key, int):
        return key if key in CLASSES else None
    if isinstance(key, str):
        text = key.strip().lower()
        if text in KEY_TO_ID:
            return KEY_TO_ID[text]
        if text.lstrip("-").isdigit():
            number = int(text)
            return number if number in CLASSES else None
    return None


def sanitize_scores(raw: Mapping[Any, Any] | None) -> Tuple[Dict[int, float], List[str]]:
    """Build a complete {0..3: float} score map.

    Missing classes become 0.0. Invalid values (None, non-numeric, bool, NaN,
    infinite, negative, or > 1) are treated as 0.0 - never as evidence for any
    class - and reported in ``issues``.
    """
    scores: Dict[int, float] = {class_id: 0.0 for class_id in CLASSES}
    issues: List[str] = []
    for key, value in (raw or {}).items():
        class_id = _coerce_class_id(key)
        if class_id is None:
            issues.append(f"unknown_class:{key!r}")
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            issues.append(f"invalid_score:{CLASS_KEYS[class_id]}")
            continue
        number = float(value)
        if not math.isfinite(number) or number < 0.0 or number > 1.0:
            issues.append(f"invalid_score:{CLASS_KEYS[class_id]}")
            continue
        scores[class_id] = max(scores[class_id], number)
    return scores, issues


def scores_from_detections(detections: Iterable[Tuple[Any, Any]]) -> Tuple[Dict[int, float], List[str]]:
    """Maximum surviving confidence per class; missing classes are 0.0."""
    best: Dict[int, float] = {}
    issues: List[str] = []
    for class_id, confidence in detections:
        key = _coerce_class_id(class_id)
        if key is None:
            issues.append(f"unknown_class:{class_id!r}")
            continue
        if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
            issues.append(f"invalid_score:{CLASS_KEYS[key]}")
            continue
        number = float(confidence)
        if not math.isfinite(number) or number < 0.0 or number > 1.0:
            issues.append(f"invalid_score:{CLASS_KEYS[key]}")
            continue
        if number > best.get(key, 0.0):
            best[key] = number
    return sanitize_scores(best)[0], issues


def evaluate(
    scores: Mapping[int, float],
    config: Mapping[str, Any],
    issues: Iterable[str] | None = None,
) -> Dict[str, Any]:
    """Run ``decide`` and report the intermediate values used to reach it.

    When ``issues`` is non-empty (malformed or non-finite inference scores),
    score integrity cannot be established: never accept Healthy or a disease;
    return Inconclusive (-1) with ``invalid_inference_scores``.
    """
    validate_policy_config(config)
    issue_list = list(issues or [])
    ranked = sorted(DISEASE_IDS, key=lambda class_id: scores[class_id], reverse=True)
    top_score = scores[ranked[0]]
    second_score = scores[ranked[1]]
    gap = top_score - second_score

    if issue_list:
        return {
            "predicted_class_id": INCONCLUSIVE_ID,
            "top_disease_id": ranked[0],
            "top_disease_score": top_score,
            "second_disease_score": second_score,
            "ambiguity_gap": gap,
            "uncertainty_reasons": ["invalid_inference_scores"],
        }

    predicted = decide(scores, config)

    reasons: List[str] = []
    if predicted == INCONCLUSIVE_ID:
        if top_score == 0.0 and scores[HEALTHY_ID] == 0.0:
            reasons.append("no_detections")
        if top_score >= config["disease_threshold"] and gap < config["ambiguity_margin"]:
            reasons.append("ambiguous_between_diseases")
        elif 0.0 < top_score < config["disease_threshold"]:
            reasons.append("disease_score_below_threshold")
        if scores[HEALTHY_ID] >= config["healthy_threshold"] and top_score >= config["disease_veto"]:
            reasons.append("healthy_blocked_by_disease_evidence")
        elif 0.0 < scores[HEALTHY_ID] < config["healthy_threshold"] and top_score < config["disease_threshold"]:
            reasons.append("healthy_score_below_threshold")

    return {
        "predicted_class_id": predicted,
        "top_disease_id": ranked[0],
        "top_disease_score": top_score,
        "second_disease_score": second_score,
        "ambiguity_gap": gap,
        "uncertainty_reasons": reasons,
    }


def outcome_status(class_id: int) -> str:
    if class_id == INCONCLUSIVE_ID:
        return "inconclusive"
    if class_id == HEALTHY_ID:
        return "no_visible_signs"
    return "possible_disease"


def class_name(class_id: int) -> str:
    return INCONCLUSIVE_NAME if class_id == INCONCLUSIVE_ID else CLASSES[class_id]
