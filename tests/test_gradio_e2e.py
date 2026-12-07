"""End-to-end Gradio Space verification using a real local Gradio server and gradio_client."""

import json
import socket
import subprocess
from pathlib import Path

import pytest
from gradio_client import Client, handle_file

from conftest import ROOT, jpeg_bytes, textured
from dermaswine_core.config import EXPECTED_V2_E1_SHA256


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@pytest.fixture(scope="module")
def gradio_url():
    import app as gradio_app

    _, local_url, _ = gradio_app.demo.launch(
        server_name="127.0.0.1",
        server_port=_free_port(),
        prevent_thread_lock=True,
        quiet=True,
        ssr_mode=False,
    )
    try:
        yield local_url
    finally:
        gradio_app.demo.close()


def test_gradio_health_and_checkpoint_path(gradio_url):
    import app as gradio_app

    assert gradio_app.service.package.checkpoint_path.resolve() == (ROOT / "models" / "v2_e1" / "best.pt").resolve()
    assert gradio_app.service.package.checkpoint_path.resolve() != (ROOT / "best.pt").resolve()

    client = Client(gradio_url, verbose=False)
    health = client.predict(api_name="/health")
    assert health["model_loaded"] is True
    assert health["model_version"] == "DermaSwine-V2-E1"
    assert health["policy_version"] == "DermaSwine-V2-E1-Policy2"
    assert health["checkpoint_verified"] is True
    assert health["checkpoint_sha256_expected"] == EXPECTED_V2_E1_SHA256
    assert health["production_approved"] is False


def test_gradio_predict_v2_and_frontend_parser_parity(gradio_url):
    client = Client(gradio_url, verbose=False)
    sample = ROOT / "assets" / "disease-reference" / "sarcoptic-mange.jpg"
    res = client.predict(
        handle_file(str(sample)),
        "img-gradio-1",
        "PIG-42",
        "cs-gradio-1",
        api_name="/predict_v2",
    )
    assert res["model_version"] == "DermaSwine-V2-E1"
    assert res["policy_version"] == "DermaSwine-V2-E1-Policy2"
    assert res["subject_check"]["status"] == "pig"
    assert set(res["shadow_policy_decisions"]) == {"policy1", "policy2"}
    assert res["capture"] == {
        "image_id": "img-gradio-1",
        "pig_id": "PIG-42",
        "capture_session_id": "cs-gradio-1",
    }

    # Verify the actual frontend normalizePayload() parses the serialized Gradio response cleanly
    node_code = (
        "import { normalizePayload } from './src/services/scanResult.js';"
        "const p = JSON.parse(process.argv[1]);"
        "const out = normalizePayload(p);"
        "console.log(JSON.stringify({ outcome: out.outcome, label: out.label, modelVersion: out.modelVersion, policyVersion: out.policyVersion }));"
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", node_code, json.dumps(res)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    parsed = json.loads(proc.stdout.strip())
    assert parsed["modelVersion"] == "DermaSwine-V2-E1"
    assert parsed["policyVersion"] == "DermaSwine-V2-E1-Policy2"
    assert parsed["outcome"] in ("possible_disease", "no_visible_signs", "inconclusive")


def test_gradio_predict_v2_error_and_rejection_handling(gradio_url, tmp_path):
    client = Client(gradio_url, verbose=False)
    bad = tmp_path / "corrupt.jpg"
    bad.write_bytes(b"\xff\xd8\xff\xe0" + b"garbage" * 400)
    res = client.predict(handle_file(str(bad)), "", "", "", api_name="/predict_v2")
    assert res["status"] == "rejected"
    assert res["error"]["code"] == "CORRUPT_IMAGE"

    # Empty image path via direct call returns explicit error
    import app as gradio_app

    err = gradio_app.predict_v2("")
    assert err["status"] == "error" and err["error"]["code"] == "INVALID_REQUEST"


def test_gradio_non_pig_irrelevant_input_routed_to_subject_verification(gradio_url, tmp_path):
    from PIL import Image

    client = Client(gradio_url, verbose=False)
    # Synthetic checkerboard / non-pig pattern -> subject_uncertain (blocked before E1)
    img_path = tmp_path / "non_pig_checker.jpg"
    arr = textured(320, 320, seed=99)
    Image.fromarray(arr).save(img_path, "JPEG", quality=95)
    res = client.predict(handle_file(str(img_path)), "", "", "", api_name="/predict_v2")
    assert res["status"] == "subject_uncertain"
    assert res["subject_check"]["status"] == "uncertain"
    assert "predicted_class_id" not in res

    # Real cat image (if present in external_eval_dataset) -> rejected as NON_PIG_SUBJECT
    # even when subject_confirmed=True (confident non-pig can never be bypassed)
    cat = ROOT / "external_eval_dataset" / "non_pig" / "NP01_chelsea.png"
    if cat.is_file():
        res_cat = client.predict(handle_file(str(cat)), "", "", "", False, api_name="/predict_v2")
        assert res_cat["status"] == "rejected"
        assert res_cat["error"]["code"] == "NON_PIG_SUBJECT"
        res_cat_bypass = client.predict(handle_file(str(cat)), "", "", "", True, api_name="/predict_v2")
        assert res_cat_bypass["status"] == "rejected"
        assert res_cat_bypass["error"]["code"] == "NON_PIG_SUBJECT"


def test_gradio_legacy_detect_compatibility_and_frozen_policy(gradio_url):
    client = Client(gradio_url, verbose=False)
    sample = ROOT / "assets" / "disease-reference" / "sarcoptic-mange.jpg"
    # Legacy 2-input /detect call: (image, threshold) -> (annotated, verdict_md, details_txt)
    annotated, verdict, details = client.predict(handle_file(str(sample)), 0.95, api_name="/detect")
    assert annotated is not None
    assert verdict.startswith("## Result:")
    # Threshold 0.95 must NOT override Policy 2 (Exudative Epidermitis / Sarcoptic Mange still accepted)
    assert "Exudative Epidermitis" in verdict or "Sarcoptic Mange" in verdict or "Swine Pox" in verdict
    assert ":" in details


def test_gradio_legacy_detect_corrupt_image_returns_unspecified(gradio_url, tmp_path):
    client = Client(gradio_url, verbose=False)
    bad = tmp_path / "corrupt_legacy.jpg"
    bad.write_bytes(b"\xff\xd8\xff\xe0" + b"garbage" * 400)
    annotated, verdict, details = client.predict(handle_file(str(bad)), 0.50, api_name="/detect")
    assert annotated is None
    assert "Unspecified" in verdict
    assert details == ""
