"""DermaSwine AI shared inference core (V2 E1, Policy 2 by default)."""

from .decision import (  # noqa: F401
    CLASS_KEYS,
    CLASSES,
    DISEASE_IDS,
    INCONCLUSIVE_ID,
    decide,
    evaluate,
    sanitize_scores,
    scores_from_detections,
)
