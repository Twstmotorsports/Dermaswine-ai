"""
DermaSwine AI inference API (FastAPI) - V2 E1, Policy 2 by default.

Run from the repository root:
    uvicorn backend.main:app --host 0.0.0.0 --port 8000

Endpoints
    GET  /health    loaded model/policy versions, integrity + config diagnostics
    POST /predict   multipart `file` (+ optional image_id, pig_id,
                    capture_session_id) -> Policy decision + per-class scores

The backend is authoritative for the final prediction; clients must not apply
their own confidence thresholds. Technically invalid images return
status="rejected" (HTTP 4xx) and are distinct from successful inference
outcomes (possible_disease / no_visible_signs / inconclusive).
"""

import asyncio
import logging
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import FastAPI, File, Form, Request, UploadFile  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from starlette.concurrency import run_in_threadpool  # noqa: E402

from dermaswine_core.engine import (  # noqa: E402
    InferenceService,
    ModelUnavailable,
    rejection_payload,
)
from dermaswine_core.quality import DEFAULT_QUALITY, ImageRejected  # noqa: E402

log = logging.getLogger("dermaswine.api")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "*").split(",")
    if origin.strip()
]
REQUEST_TIMEOUT_S = float(os.getenv("DERMASWINE_REQUEST_TIMEOUT_S", "60"))

service = InferenceService()


def _error(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"status": "error", "prediction_id": None, "error": {"code": code, "message": message}},
    )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Model is loaded once per worker; blocking work stays off the event loop.
    await run_in_threadpool(service.load)
    yield


app = FastAPI(title="DermaSwine AI Inference API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def _validation_handler(_request: Request, _exc: RequestValidationError):
    return _error(400, "INVALID_REQUEST", "Send the photo as multipart form field 'file'.")


@app.get("/health")
async def health():
    return service.health()


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    image_id: str = Form(""),
    pig_id: str = Form(""),
    capture_session_id: str = Form(""),
    subject_confirmed: bool = Form(False),
):
    if not service.ready:
        return _error(503, "MODEL_UNAVAILABLE", "The AI model is not available on this server.")

    limit = int(DEFAULT_QUALITY["max_upload_bytes"])
    data = await file.read(limit + 1)
    meta = {
        "image_id": image_id.strip()[:120],
        "pig_id": pig_id.strip()[:120],
        "capture_session_id": capture_session_id.strip()[:120],
    }

    try:
        result = await asyncio.wait_for(
            run_in_threadpool(service.predict_bytes, data, meta, skip_subject_check=subject_confirmed),
            timeout=REQUEST_TIMEOUT_S,
        )
    except ImageRejected as exc:
        return JSONResponse(status_code=exc.status_code, content=rejection_payload(exc))
    except ModelUnavailable:
        return _error(503, "MODEL_UNAVAILABLE", "The AI model is not available on this server.")
    except asyncio.TimeoutError:
        return _error(504, "INFERENCE_TIMEOUT", "The analysis took too long. Please try again.")
    except Exception:  # noqa: BLE001
        log.exception("Inference failed")
        return _error(500, "INFERENCE_ERROR", "The analysis failed on the server. Please try again.")

    return result


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
