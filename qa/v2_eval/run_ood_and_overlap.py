"""Split-separated E1 feature-space OOD evaluation + V1/V2 overlap investigation.

- Separates the 710 validation images into stratified 60% fit / 20% calibration / 20% holdout splits.
- Evaluates held-out in-distribution false-flag rate at p95 and p99, plus unseen assets/disease-reference/*.jpg
  and non-pig assets/*.png.
- Inspects V1 (best.pt) vs V2 (models/v2_e1/best.pt) checkpoint metadata for training-split overlap clues.
"""

import ast
import csv
import json
import random
import statistics
from collections import defaultdict
from pathlib import Path

import numpy as np
import torch
from PIL import Image

from dermaswine_core import decision as D
from dermaswine_core.engine import InferenceService
from dermaswine_core.ood import FeatureOODDetector
from dermaswine_core.preprocess import letterbox_rgb
from dermaswine_core.quality import load_image

PARITY_DIR = Path(".parity_tmp")
IMG_DIR = PARITY_DIR / "images"
OUT_DIR = Path("qa/v2_eval")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def inspect_ckpt(path: Path):
    ckpt = torch.load(str(path), map_location="cpu", weights_only=False)
    args = ckpt.get("train_args", {}) or {}
    return {
        "file": str(path),
        "epoch": ckpt.get("epoch"),
        "date": ckpt.get("date"),
        "version": ckpt.get("version"),
        "data": args.get("data"),
        "imgsz": args.get("imgsz"),
        "epochs": args.get("epochs"),
        "model": args.get("model"),
    }


def main():
    v1_meta = inspect_ckpt(Path("best.pt"))
    v2_meta = inspect_ckpt(Path("models/v2_e1/best.pt"))

    with open(PARITY_DIR / "reference_decisions.csv", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    svc = InferenceService()
    svc.load()
    captured = {}

    def hook(_m, _inp, out):
        captured["feat"] = out.detach().mean(dim=(2, 3)).squeeze(0).cpu().numpy()

    handle = svc.model.predictor.model.model.model[9].register_forward_hook(hook)

    by_class = defaultdict(list)
    for r in rows:
        gt = ast.literal_eval(r["True Classes"])
        img = load_image((IMG_DIR / r["Image"]).read_bytes())
        canvas, _ = letterbox_rgb(img.rgb, 320)
        svc.model.predict(source=canvas, **svc.package.predict_kwargs())
        by_class[gt[0]].append((r["Image"], captured["feat"].copy()))

    rng = random.Random(42)
    fit_feats = {c: [] for c in sorted(by_class)}
    cal_feats, eval_feats = [], []
    for c, items in by_class.items():
        items = list(items)
        rng.shuffle(items)
        n = len(items)
        n_fit = int(n * 0.60)
        n_cal = int(n * 0.20)
        fit_feats[c] = [f for _, f in items[:n_fit]]
        cal_feats.extend([f for _, f in items[n_fit : n_fit + n_cal]])
        eval_feats.extend([f for _, f in items[n_fit + n_cal :]])

    stats_path = OUT_DIR / "ood_stats_fit60.json"
    FeatureOODDetector.fit_and_save(fit_feats, stats_path)
    ood = FeatureOODDetector(stats_path, auto_reject=False)

    cal_m = [ood.score(f)["mahalanobis_distance"] for f in cal_feats]
    cal_c = [ood.score(f)["cosine_distance"] for f in cal_feats]
    m_p95, m_p99 = float(np.percentile(cal_m, 95)), float(np.percentile(cal_m, 99))
    c_p95, c_p99 = float(np.percentile(cal_c, 95)), float(np.percentile(cal_c, 99))

    eval_m = [ood.score(f)["mahalanobis_distance"] for f in eval_feats]
    eval_c = [ood.score(f)["cosine_distance"] for f in eval_feats]

    ref_pig = []
    for p in sorted(Path("assets/disease-reference").glob("*.jpg")):
        img = load_image(p.read_bytes())
        canvas, _ = letterbox_rgb(img.rgb, 320)
        svc.model.predict(source=canvas, **svc.package.predict_kwargs())
        sc = ood.score(captured["feat"].copy())
        ref_pig.append({
            "file": p.name,
            "mahal": sc["mahalanobis_distance"],
            "cos": sc["cosine_distance"],
            "flag_m_p95": sc["mahalanobis_distance"] > m_p95,
            "flag_m_p99": sc["mahalanobis_distance"] > m_p99,
        })

    non_pig = []
    for p in sorted(Path("assets").glob("*.png")):
        arr = np.asarray(Image.open(p).convert("RGB"), dtype=np.uint8)
        canvas, _ = letterbox_rgb(arr, 320)
        svc.model.predict(source=canvas, **svc.package.predict_kwargs())
        sc = ood.score(captured["feat"].copy())
        non_pig.append({
            "file": p.name,
            "mahal": sc["mahalanobis_distance"],
            "cos": sc["cosine_distance"],
            "flag_m_p95": sc["mahalanobis_distance"] > m_p95,
            "flag_m_p99": sc["mahalanobis_distance"] > m_p99,
        })
    handle.remove()

    report = {
        "v1_metadata": v1_meta,
        "v2_metadata": v2_meta,
        "ood_split_protocol": {
            "fit_count": sum(len(v) for v in fit_feats.values()),
            "cal_count": len(cal_feats),
            "holdout_eval_count": len(eval_feats),
            "calibrated_thresholds": {
                "mahal_p95": round(m_p95, 3),
                "mahal_p99": round(m_p99, 3),
                "cos_p95": round(c_p95, 4),
                "cos_p99": round(c_p99, 4),
            },
            "holdout_id_false_flag_rate": {
                "mahal_p95_pct": round(sum(1 for x in eval_m if x > m_p95) / len(eval_m) * 100, 2),
                "mahal_p99_pct": round(sum(1 for x in eval_m if x > m_p99) / len(eval_m) * 100, 2),
                "cos_p95_pct": round(sum(1 for x in eval_c if x > c_p95) / len(eval_c) * 100, 2),
                "cos_p99_pct": round(sum(1 for x in eval_c if x > c_p99) / len(eval_c) * 100, 2),
            },
            "unseen_pig_reference_4": ref_pig,
            "non_pig_assets_6": non_pig,
        },
    }
    (OUT_DIR / "ood_and_overlap_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
