"""
DermaSwine AI - Hugging Face Space (Gradio) entry point. V2 E1, Policy 2 by default.

Endpoints:
- `predict_v2` (POST /gradio_api/call/predict_v2): V2 JSON API used by the updated mobile app.
- `detect` (POST /gradio_api/call/detect): Legacy 2-input / 3-output compatibility wrapper
  for pre-V2 mobile builds. Uses the same single-pass V2 E1 Policy 2 engine; the legacy
  `threshold` argument is accepted for signature compatibility but cannot override Policy 2.
- `health` (POST /gradio_api/call/health): Loaded model/policy versions & integrity status.

Pre-V2 rollback: see legacy/app_pre_v2.py and scripts/rollback_hf_space.py.
"""

import time

import cv2
import gradio as gr
import numpy as np

from dermaswine_core.engine import InferenceService, ModelUnavailable, rejection_payload
from dermaswine_core.quality import ImageRejected

service = InferenceService()
service.load()  # once per worker; never raises


def _read(path):
    with open(path, "rb") as handle:
        return handle.read()


def predict_v2(image_path, image_id="", pig_id="", capture_session_id="", subject_confirmed=False):
    """JSON API used by the V2 mobile app. Returns a result, rejection, subject_uncertain, or error object."""
    if not image_path:
        return {"status": "error", "error": {"code": "INVALID_REQUEST", "message": "No image received."}}
    started = time.perf_counter()
    try:
        meta = {"image_id": image_id, "pig_id": pig_id, "capture_session_id": capture_session_id}
        return service.predict_bytes(_read(image_path), meta, skip_subject_check=bool(subject_confirmed))
    except ImageRejected as exc:
        return rejection_payload(exc)
    except ModelUnavailable:
        return {"status": "error", "error": {"code": "MODEL_UNAVAILABLE", "message": "The AI model is not available."}}
    except Exception:  # noqa: BLE001
        return {
            "status": "error",
            "error": {"code": "INFERENCE_ERROR", "message": "The analysis failed on the server. Please try again."},
            "processing_time_ms": round((time.perf_counter() - started) * 1000, 1),
        }


def _verdict_markdown(result):
    status = result.get("status")
    if status == "subject_uncertain":
        msg = result.get("subject_check", {}).get("message", "Could not verify that the image shows a pig.")
        return f"## Result: Unspecified\n\n{msg}", ""

    if status in ("rejected", "error"):
        err = result.get("error", {})
        return f"## {status.title()}\n\n{err.get('message', '')}\n\n{err.get('retake_instructions', '')}"
    scores = result["class_scores"]
    lines = "\n".join(f"- {k.replace('_', ' ').title()}: {v:.3f}" for k, v in scores.items())
    if status == "possible_disease":
        head = f"## Possible condition: {result['predicted_class_name']}"
    elif status == "no_visible_signs":
        head = "## No visible signs of supported diseases detected"
    else:
        head = "## Inconclusive"
    return (
        f"{head}\n\nModel {result['model_version']} / {result['policy_version']}\n\n"
        f"Raw model scores (not calibrated probabilities):\n{lines}\n\n"
        "Screening aid only - confirm with a licensed veterinarian."
    )


def _legacy_verdict_and_details(result):
    """Format V2 Policy 2 output for the pre-V2 3-output `/detect` contract."""
    status = result.get("status")
    if status in ("possible_disease", "no_visible_signs"):
        top_name = result["predicted_class_name"]
        scores = result["class_scores"]
        top_key = top_name.lower().replace(" ", "_")
        top_score = float(scores.get(top_key, result.get("top_disease_score", 0.0)))
        verdict = f"## Result: {top_name} ({top_score:.0%})"
        others = [
            (k.replace("_", " ").title(), float(v))
            for k, v in scores.items()
            if k != top_key and float(v) > 0.0
        ]
        others.sort(key=lambda item: item[1], reverse=True)
        if others:
            verdict += "\n\nAlso detected: " + ", ".join(name for name, _ in others)
        details_lines = [f"{top_name}: {top_score:.4f}"] + [
            f"{name}: {score:.4f}" for name, score in others
        ]
        return verdict, "\n".join(details_lines)

    if status == "subject_uncertain":
        msg = result.get("subject_check", {}).get("message", "Could not verify that the image shows a pig.")
        return f"## Result: Unspecified\n\n{msg}", ""

    if status in ("rejected", "error"):
        msg = result.get("error", {}).get("message", "Image could not be analyzed.")
        return f"## Result: Unspecified\n\n{msg}", ""

    return (
        "## Result: Unspecified\n\nInconclusive under Policy 2. Retake a clear close-up in good light.",
        "",
    )


def _annotate(image_path, result):
    img = cv2.imread(image_path)
    if img is None or "detections" not in result:
        return None
    h, w = img.shape[:2]
    for det in result["detections"][:5]:
        b = det["box"]
        p1, p2 = (int(b["x1"] * w), int(b["y1"] * h)), (int(b["x2"] * w), int(b["y2"] * h))
        cv2.rectangle(img, p1, p2, (0, 160, 0), 2)
        cv2.putText(
            img,
            f"{det['class_name']} {det['confidence']:.2f}",
            (p1[0], max(12, p1[1] - 4)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (0, 160, 0),
            1,
        )
    return np.ascontiguousarray(img[:, :, ::-1])


def detect_legacy(image_path, threshold=0.50):
    """Legacy 2-input / 3-output `/detect` handler backed by V2 E1 Policy 2."""
    _ = threshold  # Preserved for signature compatibility; Policy 2 thresholds are frozen.
    if not image_path:
        return None, "Please upload an image or take a photo.", ""
    result = predict_v2(image_path)
    verdict, details = _legacy_verdict_and_details(result)
    return _annotate(image_path, result), verdict, details


with gr.Blocks(title="DermaSwine AI") as demo:
    gr.Markdown(
        "# DermaSwine AI - swine skin screening (V2 E1)\n"
        "Possible conditions: Exudative Epidermitis, Sarcoptic Mange, Swine Pox. "
        "Results can be **Inconclusive**. Research/field-testing build; not a veterinary diagnosis."
    )
    with gr.Row():
        with gr.Column():
            inp = gr.File(label="Image")
            thr = gr.Slider(
                0.20,
                0.95,
                value=0.50,
                step=0.05,
                label="Legacy threshold (ignored by V2 Policy 2)",
            )
            btn = gr.Button("Analyze", variant="primary")
        with gr.Column():
            out_img = gr.Image(label="Detections", type="numpy")
            out_md = gr.Markdown("The result will appear here.")
            out_txt = gr.Textbox(label="Details", lines=5)
    btn.click(detect_legacy, inputs=[inp, thr], outputs=[out_img, out_md, out_txt], api_name="detect")

    api_inp = gr.File(visible=False)
    api_id = gr.Textbox(visible=False)
    api_pig = gr.Textbox(visible=False)
    api_session = gr.Textbox(visible=False)
    api_confirmed = gr.Checkbox(value=False, visible=False)
    api_out = gr.JSON(visible=False)
    api_btn = gr.Button(visible=False)
    api_btn.click(
        predict_v2,
        inputs=[api_inp, api_id, api_pig, api_session, api_confirmed],
        outputs=api_out,
        api_name="predict_v2",
    )

    health_btn = gr.Button("Health", visible=False)
    health_out = gr.JSON(visible=False)
    health_btn.click(service.health, inputs=None, outputs=health_out, api_name="health")

if __name__ == "__main__":
    demo.launch()
