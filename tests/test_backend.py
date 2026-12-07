"""Backend, integrity, configuration, policy-switch and rollback tests."""

import json
import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import dermaswine_core.config as C
from conftest import ROOT, jpeg_bytes, textured
from dermaswine_core import decision as D
from dermaswine_core.engine import InferenceService

PKG_DIR = ROOT / "models" / "v2_e1"
SCHEMA_KEYS = {
    "prediction_id", "model_version", "policy_version", "predicted_class_id", "predicted_class_name",
    "status", "class_scores", "top_disease_score", "second_disease_score", "ambiguity_gap",
    "detections", "image_quality", "processing_time_ms",
}


class FakeBoxes:
    def __init__(self, rows):
        self.rows = rows
        self.cls = _L([r[0] for r in rows])
        self.conf = _L([r[1] for r in rows])
        self.xyxy = _L([r[2] for r in rows])

    def __len__(self):
        return len(self.rows)


class _L:
    def __init__(self, v):
        self.v = v

    def tolist(self):
        return self.v


class FakeResult:
    def __init__(self, rows):
        self.boxes = FakeBoxes(rows) if rows else None


class FakeModel:
    names = dict(D.CLASSES)

    def __init__(self, rows=()):
        self.rows = list(rows)
        self.calls = []

    def predict(self, source=None, **kw):
        self.calls.append((source, kw))
        return [FakeResult(self.rows)]


def fake_service(rows=(), policy="policy2"):
    pkg = C.load_package(policy=policy, verify_checkpoint=False)
    return InferenceService(pkg, FakeModel(rows))


# --------------------------------------------------------- real model + API
@pytest.fixture(scope="module")
def client():
    import backend.main as main

    main.service = InferenceService()
    with TestClient(main.app) as c:
        yield c


def test_health_reports_loaded_versions(client):
    body = client.get("/health").json()
    assert body["model_loaded"] is True
    assert body["model_version"] == "DermaSwine-V2-E1"
    assert body["policy_version"] == "DermaSwine-V2-E1-Policy2"
    assert body["checkpoint_verified"] is True
    assert body["checkpoint_sha256_expected"] == C.EXPECTED_V2_E1_SHA256
    assert body["inference"] == {
        "imgsz": 320, "conf": 0.001, "iou": 0.7, "max_det": 300, "agnostic_nms": False,
        "rect": False, "augment": False, "half": False, "verbose": False,
    }
    assert body["production_approved"] is False
    assert body["ultralytics_version"] == C.EXPECTED_ULTRALYTICS
    assert body["config_mismatches"] == []


def test_valid_image_response_schema_and_policy_parity(client, good_jpeg):
    # Synthetic noise without subject confirmation is stopped at subject_uncertain
    r_unc = client.post("/predict", files={"file": ("a.jpg", good_jpeg, "image/jpeg")})
    assert r_unc.status_code == 200 and r_unc.json()["status"] == "subject_uncertain"

    r = client.post(
        "/predict",
        files={"file": ("a.jpg", good_jpeg, "image/jpeg")},
        data={"image_id": "img-1", "pig_id": "P-7", "capture_session_id": "S-1", "subject_confirmed": "true"},
    )
    assert r.status_code == 200
    body = r.json()
    assert SCHEMA_KEYS <= set(body)
    assert body["policy_version"] == "DermaSwine-V2-E1-Policy2"
    assert set(body["class_scores"]) == {"exudative_epidermitis", "healthy", "sarcoptic_mange", "swine_pox"}
    assert body["capture"] == {"image_id": "img-1", "pig_id": "P-7", "capture_session_id": "S-1"}
    assert body["processing_time_ms"] > 0
    # decision re-derived from the returned scores must equal the backend decision
    scores, _ = D.sanitize_scores(body["class_scores"])
    cfg = {"disease_threshold": 0.20, "healthy_threshold": 0.85, "disease_veto": 0.20, "ambiguity_margin": 0.05}
    assert D.decide(scores, cfg) == body["predicted_class_id"]
    assert body["predicted_class_id"] in (-1, 0, 1, 2, 3)
    assert (body["predicted_class_id"] == -1) == (body["status"] == "inconclusive")
    assert body["subject_check"]["status"] == "user_confirmed"


def test_real_reference_photos_run_end_to_end(client, reference_images):
    assert reference_images, "reference photos missing"
    for path in reference_images:
        r = client.post("/predict", files={"file": (path.name, path.read_bytes(), "image/jpeg")})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["predicted_class_id"] in (-1, 0, 1, 2, 3)
        for det in body["detections"]:
            b = det["box"]
            assert 0 <= b["x1"] <= b["x2"] <= 1 and 0 <= b["y1"] <= b["y2"] <= 1


def test_corrupted_image_returns_rejection_not_inference(client):
    r = client.post("/predict", files={"file": ("x.jpg", b"\xff\xd8\xff" + b"zz" * 2000, "image/jpeg")})
    assert r.status_code == 422
    body = r.json()
    assert body["status"] == "rejected" and body["error"]["code"] == "CORRUPT_IMAGE"
    assert body["error"]["retake_instructions"]
    assert "predicted_class_id" not in body


def test_text_file_rejected(client):
    r = client.post("/predict", files={"file": ("x.txt", b"hello" * 500, "text/plain")})
    assert r.status_code in (415, 422) and r.json()["status"] == "rejected"


def test_empty_upload_is_invalid_request(client):
    r = client.post("/predict", files={"file": ("x.jpg", b"", "image/jpeg")})
    assert r.status_code == 400 and r.json()["status"] == "rejected"


def test_missing_file_field_invalid_request(client):
    r = client.post("/predict", data={"foo": "bar"})
    assert r.status_code == 400
    assert r.json()["status"] == "error" and r.json()["error"]["code"] == "INVALID_REQUEST"


def test_low_resolution_rejected_via_api(client):
    r = client.post("/predict", files={"file": ("s.jpg", jpeg_bytes(textured(90, 90)), "image/jpeg")})
    assert r.status_code == 422 and r.json()["error"]["code"] == "LOW_RESOLUTION"


def test_server_error_does_not_leak_internals(client, monkeypatch, good_jpeg):
    import backend.main as main

    def boom(*_a, **_k):
        raise RuntimeError("secret-internal-path C:\\x")

    monkeypatch.setattr(main.service, "predict_bytes", boom)
    r = client.post("/predict", files={"file": ("a.jpg", good_jpeg, "image/jpeg")})
    assert r.status_code == 500
    assert "secret" not in r.text and r.json()["error"]["code"] == "INFERENCE_ERROR"


def test_request_timeout_returns_504(client, monkeypatch, good_jpeg):
    import backend.main as main

    monkeypatch.setattr(main, "REQUEST_TIMEOUT_S", 0.2)
    monkeypatch.setattr(main.service, "predict_bytes", lambda *a, **k: time.sleep(1.0))
    r = client.post("/predict", files={"file": ("a.jpg", good_jpeg, "image/jpeg")})
    assert r.status_code == 504 and r.json()["error"]["code"] == "INFERENCE_TIMEOUT"


def test_model_unavailable_returns_503(client, monkeypatch, good_jpeg):
    import backend.main as main

    monkeypatch.setattr(main, "service", InferenceService())  # never loaded
    r = client.post("/predict", files={"file": ("a.jpg", good_jpeg, "image/jpeg")})
    assert r.status_code == 503 and r.json()["error"]["code"] == "MODEL_UNAVAILABLE"
    assert client.get("/health").json()["model_loaded"] is False


# --------------------------------------------------- fake-model pipeline tests
def test_single_inference_pass_with_exact_kwargs(good_jpeg):
    svc = fake_service([(2, 0.60, (10, 10, 100, 100)), (3, 0.10, (20, 20, 90, 90))])
    out = svc.predict_bytes(good_jpeg)
    assert len(svc.model.calls) == 1  # no second-pass inference
    source, kw = svc.model.calls[0]
    assert source.shape == (320, 320, 3)  # letterboxed square, no crop/stretch
    assert kw == {"imgsz": 320, "conf": 0.001, "iou": 0.7, "max_det": 300, "agnostic_nms": False,
                  "rect": False, "augment": False, "half": False, "verbose": False}
    assert out["predicted_class_id"] == 2 and out["status"] == "possible_disease"


def test_max_score_per_class_and_competing_diseases_preserved(good_jpeg):
    svc = fake_service([(2, 0.30, (0, 0, 50, 50)), (2, 0.55, (0, 0, 60, 60)), (3, 0.52, (0, 0, 40, 40)),
                        (1, 0.90, (0, 0, 30, 30))])
    out = svc.predict_bytes(good_jpeg)
    assert out["class_scores"]["sarcoptic_mange"] == pytest.approx(0.55)
    assert out["class_scores"]["swine_pox"] == pytest.approx(0.52)
    assert out["predicted_class_id"] == -1  # gap 0.03 < 0.05: ambiguous, never forced
    assert "ambiguous_between_diseases" in out["uncertainty_reasons"]
    assert len(out["detections"]) == 4  # competing detections are not suppressed


def test_no_detections_is_inconclusive_not_healthy(good_jpeg):
    out = fake_service([]).predict_bytes(good_jpeg)
    assert out["predicted_class_id"] == -1 and out["status"] == "inconclusive"
    assert out["class_scores"]["healthy"] == 0.0
    assert out["retake_instructions"]


def test_malformed_model_score_blocks_healthy_via_service(good_jpeg):
    svc = fake_service([(1, 0.96, (0, 0, 320, 320)), (3, float("nan"), (10, 10, 80, 80))])
    out = svc.predict_bytes(good_jpeg)
    assert out["predicted_class_id"] == -1
    assert out["status"] == "inconclusive"
    assert out["uncertainty_reasons"] == ["invalid_inference_scores"]
    assert out["score_issues"] == ["invalid_score:swine_pox"]
    assert out["shadow_policy_decisions"]["policy1"]["predicted_class_id"] == -1
    assert out["shadow_policy_decisions"]["policy2"]["predicted_class_id"] == -1


def test_healthy_requires_explicit_healthy_detection(good_jpeg):
    out = fake_service([(1, 0.90, (0, 0, 320, 320))]).predict_bytes(good_jpeg)
    assert out["predicted_class_id"] == 1 and out["status"] == "no_visible_signs"
    out = fake_service([(1, 0.80, (0, 0, 320, 320))]).predict_bytes(good_jpeg)
    assert out["predicted_class_id"] == -1


def test_policy_switch_same_scores_no_second_pass(good_jpeg):
    rows = [(3, 0.17, (0, 0, 80, 80))]
    p2 = fake_service(rows, "policy2").predict_bytes(good_jpeg)
    p1 = fake_service(rows, "policy1").predict_bytes(good_jpeg)
    assert p2["policy_version"].endswith("Policy2") and p2["predicted_class_id"] == -1
    assert p1["policy_version"].endswith("Policy1") and p1["predicted_class_id"] == 3
    # one stored response carries both decisions
    sh = p2["shadow_policy_decisions"]
    assert sh["policy1"]["predicted_class_id"] == 3 and sh["policy2"]["predicted_class_id"] == -1


def test_box_mapped_to_original_image_coordinates():
    svc = fake_service([(3, 0.5, (0, 40, 320, 280))])  # 640x480 -> content area y 40..280
    out = svc.predict_bytes(jpeg_bytes(textured(480, 640)))
    b = out["detections"][0]["box"]
    assert (round(b["x1"], 2), round(b["y1"], 2), round(b["x2"], 2), round(b["y2"], 2)) == (0.0, 0.0, 1.0, 1.0)


def test_eval_log_written_without_image_data(tmp_path, monkeypatch, good_jpeg):
    log = tmp_path / "eval.jsonl"
    monkeypatch.setenv("DERMASWINE_EVAL_LOG", str(log))
    fake_service([(3, 0.5, (0, 0, 9, 9))]).predict_bytes(good_jpeg, {"image_id": "i1", "pig_id": "p1"})
    rec = json.loads(log.read_text().splitlines()[0])
    assert rec["capture"]["pig_id"] == "p1" and rec["model_version"] == "DermaSwine-V2-E1"
    assert "class_scores" in rec and rec["processing_time_ms"] > 0


# ------------------------------------------- integrity / config / rollback
def test_supplied_checkpoint_matches_expected_hash():
    assert C.sha256_file(PKG_DIR / "best.pt") == C.EXPECTED_V2_E1_SHA256
    manifest = json.loads((PKG_DIR / "manifest.json").read_text())
    assert manifest["files"]["best.pt"]["sha256"] == C.EXPECTED_V2_E1_SHA256
    assert manifest["production_approved"] is False


def test_all_manifest_files_match_hashes():
    manifest = json.loads((PKG_DIR / "manifest.json").read_text())
    for rel, meta in manifest["files"].items():
        p = PKG_DIR / rel
        assert p.exists(), rel
        assert C.sha256_file(p) == meta["sha256"], rel


def _copy_pkg(tmp_path) -> Path:
    dst = tmp_path / "models" / "v2_e1"
    dst.mkdir(parents=True)
    for name in ("model_config.json", "rollback_config.json", "manifest.json"):
        shutil.copy(PKG_DIR / name, dst / name)
    return dst


def test_tampered_checkpoint_aborts(tmp_path, monkeypatch):
    dst = _copy_pkg(tmp_path)
    raw = (PKG_DIR / "best.pt").read_bytes()
    (dst / "best.pt").write_bytes(raw[:-1] + bytes([raw[-1] ^ 0xFF]))
    monkeypatch.setenv("DERMASWINE_MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.delenv("MODEL_PATH", raising=False)
    with pytest.raises(C.IntegrityError):
        C.load_package()
    svc = InferenceService()
    svc.load()
    assert not svc.ready and "IntegrityError" in svc.load_error
    assert svc.health()["status"] == "degraded"


def test_missing_checkpoint_aborts(tmp_path, monkeypatch):
    _copy_pkg(tmp_path)
    monkeypatch.setenv("DERMASWINE_MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.delenv("MODEL_PATH", raising=False)
    with pytest.raises(C.IntegrityError):
        C.load_package()


def test_config_hash_not_matching_manifest_aborts(tmp_path, monkeypatch):
    dst = _copy_pkg(tmp_path)
    cfg = json.loads((dst / "model_config.json").read_text())
    cfg["checkpoint_sha256"] = "0" * 64
    (dst / "model_config.json").write_text(json.dumps(cfg))
    monkeypatch.setenv("DERMASWINE_MODELS_DIR", str(tmp_path / "models"))
    with pytest.raises(C.IntegrityError):
        C.load_package(verify_checkpoint=False)


def test_configuration_mismatch_detected(tmp_path, monkeypatch):
    dst = _copy_pkg(tmp_path)
    cfg = json.loads((dst / "model_config.json").read_text())
    cfg["imgsz"] = 640
    cfg["inference_conf"] = 0.5
    (dst / "model_config.json").write_text(json.dumps(cfg))
    monkeypatch.setenv("DERMASWINE_MODELS_DIR", str(tmp_path / "models"))
    pkg = C.load_package(verify_checkpoint=False)
    assert any("imgsz" in m for m in pkg.mismatches) and any("inference_conf" in m for m in pkg.mismatches)


def test_class_mapping_change_rejected(tmp_path, monkeypatch):
    dst = _copy_pkg(tmp_path)
    cfg = json.loads((dst / "model_config.json").read_text())
    cfg["classes"]["1"], cfg["classes"]["2"] = cfg["classes"]["2"], cfg["classes"]["1"]
    (dst / "model_config.json").write_text(json.dumps(cfg))
    monkeypatch.setenv("DERMASWINE_MODELS_DIR", str(tmp_path / "models"))
    with pytest.raises(C.ConfigError):
        C.load_package(verify_checkpoint=False)


def test_policy_env_switch_and_unknown_policy(monkeypatch):
    monkeypatch.setenv("DERMASWINE_POLICY", "policy1")
    pkg = C.load_package(verify_checkpoint=False)
    assert pkg.policy_version == "DermaSwine-V2-E1-Policy1" and pkg.config["disease_threshold"] == 0.15
    monkeypatch.setenv("DERMASWINE_POLICY", "policy2")
    pkg = C.load_package(verify_checkpoint=False)
    assert pkg.policy_version == "DermaSwine-V2-E1-Policy2" and pkg.config["disease_threshold"] == 0.20
    monkeypatch.setenv("DERMASWINE_POLICY", "policy9")
    with pytest.raises(C.ConfigError):
        C.load_package(verify_checkpoint=False)


def test_policy1_and_policy2_share_weights():
    p1 = C.load_package(policy="policy1", verify_checkpoint=False)
    p2 = C.load_package(policy="policy2", verify_checkpoint=False)
    assert p1.expected_sha256 == p2.expected_sha256 == C.EXPECTED_V2_E1_SHA256
    assert p1.checkpoint_path == p2.checkpoint_path


def test_pre_v2_model_and_config_preserved():
    legacy_app = (ROOT / "legacy" / "app_pre_v2.py").read_text(encoding="utf-8")
    legacy_api = (ROOT / "legacy" / "backend_main_pre_v2.py").read_text(encoding="utf-8")
    assert "DEFAULT_THRESHOLD = 0.50" in legacy_app and "FastAPI" in legacy_api
    serving = json.loads((ROOT / "models" / "pre_v2" / "serving_config.json").read_text())
    pre = ROOT / serving["checkpoint"]
    assert pre.exists() and C.sha256_file(pre) == serving["checkpoint_sha256"]
    assert serving["checkpoint_sha256"] != C.EXPECTED_V2_E1_SHA256  # distinct from V2
