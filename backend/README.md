# DermaSwine AI Inference Service (V2 E1)

Single-model YOLOv8s (`imgsz=320`, `conf=0.001`, `iou=0.7`, `max_det=300`) with
Policy 2 (`disease_priority`) by default.

## Staging deployment

Build from the **repository root** so `dermaswine_core/` and `models/v2_e1/` are included:

```bash
docker build -f backend/Dockerfile -t dermaswine-api:v2-e1-staging .
docker run -p 8000:8000 \
  -e DERMASWINE_POLICY=policy2 \
  -e DERMASWINE_EVAL_LOG=/tmp/dermaswine_eval.jsonl \
  dermaswine-api:v2-e1-staging
```

Check `GET /health` — verify `model_loaded: true`, `checkpoint_verified: true`,
`model_version: "DermaSwine-V2-E1"`, `policy_version: "DermaSwine-V2-E1-Policy2"`,
and `config_mismatches: []`.

Point the staging mobile build at the staging endpoint without modifying production:

```bash
EXPO_PUBLIC_INFERENCE_URL=https://<staging-host>/predict
```

For Hugging Face Spaces (Gradio), `app.py` at the repository root exposes
`predict_v2` and `health` using the same `dermaswine_core` engine.

## Rollback

### 1. Policy 2 -> Policy 1 (config-only, same V2 E1 weights)

Set `DERMASWINE_POLICY=policy1` and restart the service. No checkpoint replacement
or retraining is required (`rollback_config.json` is loaded).

### 2. Policy 1 -> Policy 2

Set `DERMASWINE_POLICY=policy2` and restart.

### 3. Restore pre-V2 model and serving configuration

Pre-V2 artifacts are preserved in `best.pt` (root), `legacy/app_pre_v2.py`,
`legacy/backend_main_pre_v2.py`, `models/pre_v2/serving_config.json`, and git tag
`pre-v2-baseline`:

```bash
git checkout pre-v2-baseline
```
