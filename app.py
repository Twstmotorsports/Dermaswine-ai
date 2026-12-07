"""
DermaSwine AI - Hugging Face Space (Gradio) entry point. V2 E1, Policy 2 by default.

The mobile app calls the JSON endpoint `predict_v2`
(POST /gradio_api/call/predict_v2). All decision logic lives in the shared
`dermaswine_core` package; this file only adapts it to Gradio.

Pre-V2 rollback: see legacy/app_pre_v2.py and ROLLBACK in backend/README.md.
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


def predict_v2(image_path, image_id="", pig_id="", capture_session_id=""):
    """JSON API used by the mobile app. Returns a result, rejection or error object."""
    if not image_path:
        return {"status": "error", "error": {"code": "INVALID_REQUEST", "message": "No image received."}}
    started = time.perf_counter()
    try:
        meta = {"image_id": image_id, "pig_id": pig_id, "capture_session_id": capture_session_id}
        return service.predict_bytes(_read(image_path), meta)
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


def _annotate(image_path, result):
    img = cv2.imread(image_path)
    if img is None or "detections" not in result:
        return None
    h, w = img.shape[:2]
    for det in result["detections"][:5]:
        b = det["box"]
        p1, p2 = (int(b["x1"] * w), int(b["y1"] * h)), (int(b["x2"] * w), int(b["y2"] * h))
        cv2.rectangle(img, p1, p2, (0, 160, 0), 2)
        cv2.putText(img, f"{det['class_name']} {det['confidence']:.2f}", (p1[0], max(12, p1[1] - 4)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 160, 0), 1)
    return np.ascontiguousarray(img[:, :, ::-1])


def ui_detect(image_path):
    if not image_path:
        return None, "Please upload an image.", {}
    result = predict_v2(image_path)
    return _annotate(image_path, result), _verdict_markdown(result), result


with gr.Blocks(title="DermaSwine AI") as demo:
    gr.Markdown(
        "# DermaSwine AI - swine skin screening (V2 E1)\n"
        "Possible conditions: Exudative Epidermitis, Sarcoptic Mange, Swine Pox. "
        "Results can be **Inconclusive**. Research/field-testing build; not a veterinary diagnosis."
    )
    inp = gr.Image(type="filepath", sources=["upload"], label="Image")
    btn = gr.Button("Analyze", variant="primary")
    out_img = gr.Image(label="Detections", type="numpy")
    out_md = gr.Markdown()
    out_json = gr.JSON(label="API result")
    btn.click(ui_detect, inputs=[inp], outputs=[out_img, out_md, out_json], api_name="detect")

    api_inp = gr.File(visible=False)
    api_id = gr.Textbox(visible=False)
    api_pig = gr.Textbox(visible=False)
    api_session = gr.Textbox(visible=False)
    api_out = gr.JSON(visible=False)
    api_btn = gr.Button(visible=False)
    api_btn.click(predict_v2, inputs=[api_inp, api_id, api_pig, api_session], outputs=api_out, api_name="predict_v2")

    health_btn = gr.Button("Health", visible=False)
    health_out = gr.JSON(visible=False)
    health_btn.click(service.health, inputs=None, outputs=health_out, api_name="health")

if __name__ == "__main__":
    demo.launch()
