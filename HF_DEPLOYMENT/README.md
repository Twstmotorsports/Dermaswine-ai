---
title: DermaSwine AI V2 Staging
emoji: 🐷
colorFrom: green
colorTo: blue
sdk: gradio
sdk_version: 6.33.0
app_file: app.py
pinned: false
---

# DermaSwine AI V2 — Staging Space (`DermaSwine-V2-E1` / `Policy2`)

Staging inference service for **DermaSwine V2 E1** (`YOLOv8s`, `imgsz=320`, `conf=0.001`, `iou=0.7`, `max_det=300`).
**`production_approved: false` — independent field validation is pending.**

## Endpoints
- `predict_v2` (`POST /gradio_api/call/predict_v2`): accepts `(image_file, image_id, pig_id, capture_session_id)` and returns the Policy 2 (or Policy 1) JSON result, quality rejection, or explicit error.
- `health` (`POST /gradio_api/call/health`): returns loaded model/policy versions, checkpoint SHA-256 verification status, and config diagnostics.

## Environment Variables
- `DERMASWINE_POLICY`: `policy2` (default) or `policy1` (rollback; same weights).
- `DERMASWINE_SUBJECT_VALIDATION`: `1` (default, MobileNetV3-Small `non_pig_threshold=0.95`, `pig_threshold=0.05`) or `0` (instant rollback to YOLOv8s-only).
- `DERMASWINE_EVAL_LOG`: optional path to write JSONL evaluation logs.
