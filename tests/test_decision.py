"""Decision engine tests (exact Policy 2 / Policy 1 reference behavior)."""

import math

import pytest

from dermaswine_core.decision import (
    decide,
    evaluate,
    sanitize_scores,
    scores_from_detections,
    validate_policy_config,
)

P2 = {"disease_threshold": 0.20, "healthy_threshold": 0.85, "disease_veto": 0.20, "ambiguity_margin": 0.05}
P1 = {"disease_threshold": 0.15, "healthy_threshold": 0.85, "disease_veto": 0.15, "ambiguity_margin": 0.05}


def s(ee=0.0, healthy=0.0, mange=0.0, pox=0.0):
    return {0: ee, 1: healthy, 2: mange, 3: pox}


def test_disease_score_equal_threshold_accepts():
    assert decide(s(mange=0.20), P2) == 2


def test_disease_score_below_threshold_not_disease():
    assert decide(s(mange=0.1999999), P2) == -1


def test_healthy_equal_threshold_accepts():
    assert decide(s(healthy=0.85), P2) == 1


def test_healthy_below_threshold_inconclusive():
    assert decide(s(healthy=0.8499999), P2) == -1


def test_gap_clearly_above_margin():
    assert decide(s(mange=0.60, pox=0.54), P2) == 2


def test_gap_equal_margin_exact_arithmetic():
    # Margin 0.0625 and scores are exactly representable, so gap == margin exactly.
    cfg = dict(P2, ambiguity_margin=0.0625)
    assert 0.5 - 0.4375 == 0.0625
    assert decide(s(pox=0.5, mange=0.4375), cfg) == 3


def test_gap_below_margin_ambiguous_inconclusive():
    assert decide(s(pox=0.50, mange=0.47), P2) == -1


def test_gap_float_boundary_follows_reference_no_epsilon():
    # Reference uses plain float subtraction: 0.25 - 0.20 == 0.04999999999999999 < 0.05
    assert (0.25 - 0.20) < 0.05
    assert decide(s(mange=0.25, pox=0.20), P2) == -1
    # and 0.75 - 0.70 == 0.05000000000000004 >= 0.05
    assert (0.75 - 0.70) >= 0.05
    assert decide(s(mange=0.75, pox=0.70), P2) == 2


def test_disease_veto_boundary_blocks_healthy():
    # top disease == veto (0.20) blocks Healthy; but then ambiguity/threshold path applies first
    assert decide(s(healthy=0.95, mange=0.20, pox=0.19), P2) == -1  # gap 0.01 -> no disease, veto blocks healthy
    assert decide(s(healthy=0.95, mange=0.1999), P2) == 1  # below veto: healthy allowed


def test_policy1_vs_policy2_threshold_difference():
    scores = s(pox=0.17)
    assert decide(scores, P1) == 3
    assert decide(scores, P2) == -1


def test_policy1_healthy_veto_is_0_15():
    scores = s(healthy=0.9, mange=0.16, pox=0.15)  # gap < margin
    assert decide(scores, P1) == -1
    assert decide(scores, P2) == 1


def test_multiple_competing_diseases_top_two_gap_used():
    assert decide(s(ee=0.62, mange=0.60, pox=0.10), P2) == -1
    assert decide(s(ee=0.70, mange=0.60, pox=0.10), P2) == 0


def test_high_healthy_with_competing_disease_prefers_disease_when_clear():
    assert decide(s(healthy=0.97, pox=0.45), P2) == 3


def test_high_healthy_with_ambiguous_disease_is_inconclusive_not_healthy():
    assert decide(s(healthy=0.97, pox=0.46, mange=0.44), P2) == -1


def test_no_detections_is_inconclusive_never_healthy():
    scores, issues = scores_from_detections([])
    assert scores == s() and issues == []
    assert decide(scores, P2) == -1
    assert evaluate(scores, P2)["uncertainty_reasons"] == ["no_detections"]


def test_missing_classes_default_to_zero():
    scores, _ = sanitize_scores({"swine_pox": 0.4})
    assert scores == s(pox=0.4)
    assert decide(scores, P2) == 3


def test_max_confidence_per_class():
    scores, _ = scores_from_detections([(2, 0.3), (2, 0.7), (3, 0.1), (1, 0.2)])
    assert scores == s(mange=0.7, pox=0.1, healthy=0.2)


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), -0.1, 1.5, None, "0.9", True, [0.9]])
def test_invalid_confidence_values_never_become_evidence(bad):
    scores, issues = sanitize_scores({"healthy": bad, "swine_pox": bad})
    assert scores == s()
    assert len(issues) == 2
    assert decide(scores, P2) == -1


def test_invalid_detection_confidence_ignored():
    scores, issues = scores_from_detections([(2, float("nan")), (3, 0.5), ("bogus", 0.9), (7, 0.9)])
    assert scores == s(pox=0.5)
    assert len(issues) == 3
    res = evaluate(scores, P2, issues=issues)
    assert res["predicted_class_id"] == -1
    assert res["uncertainty_reasons"] == ["invalid_inference_scores"]


def test_malformed_disease_score_cannot_allow_healthy_acceptance():
    scores, issues = scores_from_detections([(1, 0.95), (3, float("nan"))])
    assert scores == s(healthy=0.95)
    assert issues == ["invalid_score:swine_pox"]
    res = evaluate(scores, P2, issues=issues)
    assert res["predicted_class_id"] == -1
    assert res["uncertainty_reasons"] == ["invalid_inference_scores"]


def test_invalid_policy_config_rejected():
    with pytest.raises(ValueError):
        validate_policy_config(dict(P2, disease_threshold=float("nan")))
    with pytest.raises(ValueError):
        validate_policy_config(dict(P2, healthy_threshold=1.5))
    with pytest.raises(ValueError):
        validate_policy_config({k: v for k, v in P2.items() if k != "disease_veto"})


def test_decision_never_returns_model_remap():
    # outputs only in {-1,0,1,2,3}
    import itertools

    grid = [0.0, 0.1, 0.2, 0.3, 0.6, 0.86, 1.0]
    for ee, h, m, p in itertools.product(grid, repeat=4):
        assert decide(s(ee, h, m, p), P2) in (-1, 0, 1, 2, 3)


def test_exhaustive_grid_matches_independent_reimplementation():
    import itertools

    def ref(sc, c):
        d = sorted([0, 2, 3], key=lambda i: sc[i], reverse=True)
        top, sec = sc[d[0]], sc[d[1]]
        if top >= c["disease_threshold"] and top - sec >= c["ambiguity_margin"]:
            return d[0]
        if sc[1] >= c["healthy_threshold"] and top < c["disease_veto"]:
            return 1
        return -1

    grid = [0.0, 0.05, 0.14, 0.15, 0.19, 0.2, 0.25, 0.3, 0.84, 0.85, 0.9]
    for ee, h, m, p in itertools.product(grid, repeat=4):
        for cfg in (P1, P2):
            assert decide(s(ee, h, m, p), cfg) == ref(s(ee, h, m, p), cfg)
