"""Local validation:
1) Healthy threshold sweep (0.60..0.85) on 710 validation images (shadow).
2) V1 (root best.pt) vs V2 (models/v2_e1/best.pt) on identical 710 images (especially Healthy).
3) Stage 1 MobileNetV3-Small subject validation: latency, RAM, valid-pig false rejection, non-pig rejection.
4) Feature-space OOD (Mahalanobis + Cosine on E1 SPPF layer 9): fit shadow stats, latency, ID vs OOD separation.
"""

import ast
import csv
import json
import os
import statistics
import time
from collections import Counter
from pathlib import Path

import numpy as np
import psutil
import torch
from PIL import Image
from ultralytics import YOLO

from dermaswine_core import decision as D
from dermaswine_core.engine import InferenceService
from dermaswine_core.ood import FeatureOODDetector
from dermaswine_core.preprocess import letterbox_rgb
from dermaswine_core.quality import load_image
from dermaswine_core.subject_validator import SubjectValidator

PARITY_DIR = Path(".parity_tmp")
IMG_DIR = PARITY_DIR / "images"
OUT_DIR = Path("qa/v2_eval")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def eval_counts(scores_list, gts, cfg):
    counts = Counter()
    for sc, gt in zip(scores_list, gts):
        pred = D.decide(sc, cfg)
        is_h = gt == [1]
        if pred == -1:
            counts["Inconclusive"] += 1
        elif pred == 1:
            counts["Correct Healthy" if is_h else "False Healthy"] += 1
        elif pred in gt:
            counts["Correct Disease"] += 1
        elif is_h:
            counts["False Disease Alert"] += 1
        else:
            counts["Wrong Disease"] += 1
    cd = counts["Correct Disease"]
    ch = counts["Correct Healthy"]
    wd = counts["Wrong Disease"]
    fh = counts["False Healthy"]
    fda = counts["False Disease Alert"]
    inc = counts["Inconclusive"]
    total_disease_gt = sum(1 for gt in gts if gt != [1])
    total_disease_pred = cd + wd + fda
    return {
        "healthy_threshold": cfg["healthy_threshold"],
        "correct_healthy": ch,
        "false_healthy": fh,
        "correct_disease": cd,
        "wrong_disease": wd,
        "false_disease_alert": fda,
        "inconclusive": inc,
        "inconclusive_rate_pct": round(inc / len(gts) * 100, 2),
        "disease_recall_pct": round(cd / total_disease_gt * 100, 2),
        "disease_precision_pct": round(cd / max(1, total_disease_pred) * 100, 2),
        "overall_correct_pct": round((cd + ch) / len(gts) * 100, 2),
    }


def main():
    proc = psutil.Process(os.getpid())
    with open(PARITY_DIR / "reference_decisions.csv", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    gts = [ast.literal_eval(r["True Classes"]) for r in rows]
    v2_scores = [
        {
            0: float(r["EE_score"]),
            1: float(r["Healthy_score"]),
            2: float(r["Mange_score"]),
            3: float(r["Pox_score"]),
        }
        for r in rows
    ]

    # 1. Healthy threshold sweep (0.60 .. 0.85)
    sweep = []
    for ht in [0.60, 0.65, 0.70, 0.75, 0.80, 0.85]:
        cfg = {"disease_threshold": 0.20, "healthy_threshold": ht, "disease_veto": 0.20, "ambiguity_margin": 0.05}
        sweep.append(eval_counts(v2_scores, gts, cfg))

    # 2. V1 vs V2 on identical 710 images (especially 135 Healthy samples)
    v1_model = YOLO("best.pt")
    v1_scores = []
    for r in rows:
        img = load_image((IMG_DIR / r["Image"]).read_bytes())
        canvas, _ = letterbox_rgb(img.rgb, 320)
        res = v1_model.predict(
            source=canvas, imgsz=320, conf=0.001, iou=0.7, max_det=300,
            agnostic_nms=False, rect=False, augment=False, half=False, verbose=False
        )[0]
        dets = []
        if res.boxes is not None and len(res.boxes) > 0:
            for c, cf in zip(res.boxes.cls.tolist(), res.boxes.conf.tolist()):
                dets.append((int(c), float(cf)))
        sc, _ = D.scores_from_detections(dets)
        v1_scores.append(sc)
    del v1_model

    p2_cfg = {"disease_threshold": 0.20, "healthy_threshold": 0.85, "disease_veto": 0.20, "ambiguity_margin": 0.05}
    v1_eval = eval_counts(v1_scores, gts, p2_cfg)
    v2_eval = eval_counts(v2_scores, gts, p2_cfg)
    h_idx = [i for i, gt in enumerate(gts) if gt == [1]]
    v1_h_scores = [v1_scores[i][1] for i in h_idx]
    v2_h_scores = [v2_scores[i][1] for i in h_idx]

    # 3. Stage 1 MobileNetV3-Small subject validator
    rss_before_sv = proc.memory_info().rss / (1024 * 1024)
    sv = SubjectValidator()
    sv.load()
    rss_after_sv = proc.memory_info().rss / (1024 * 1024)

    sv_counts = Counter()
    sv_latencies = []
    non_pig_false_rejects = []
    for r in rows:
        img = load_image((IMG_DIR / r["Image"]).read_bytes())
        out = sv.validate_rgb(img.rgb)
        sv_counts[out["status"]] += 1
        if "latency_ms" in out:
            sv_latencies.append(out["latency_ms"])
        if out["status"] == "non_pig":
            non_pig_false_rejects.append((r["Image"], out["top_imagenet_label"], out["top_imagenet_prob"]))

    # Representative non-pig assets (app icons/splash + synthetic noise)
    non_pig_samples = []
    for p in sorted(Path("assets").glob("*.png")):
        arr = np.asarray(Image.open(p).convert("RGB"), dtype=np.uint8)
        out = sv.validate_rgb(arr)
        non_pig_samples.append({"file": p.name, "status": out["status"], "top": out.get("top_imagenet_label"), "prob": out.get("top_imagenet_prob")})

    # 4. Feature-space OOD on E1 SPPF layer 9
    svc = InferenceService()
    svc.load()
    captured = {}

    def hook(_module, _inp, output):
        captured["feat"] = output.detach().mean(dim=(2, 3)).squeeze(0).cpu().numpy()

    handle = svc.model.predictor.model.model.model[9].register_forward_hook(hook)
    feats_by_class = {0: [], 1: [], 2: [], 3: []}
    all_feats = []
    for r, gt in zip(rows, gts):
        img = load_image((IMG_DIR / r["Image"]).read_bytes())
        canvas, _ = letterbox_rgb(img.rgb, 320)
        svc.model.predict(source=canvas, **svc.package.predict_kwargs())
        f = captured["feat"].copy()
        all_feats.append(f)
        feats_by_class[gt[0]].append(f)

    ood_stats_path = Path("models/v2_e1/ood_stats.json")
    fit_info = FeatureOODDetector.fit_and_save(feats_by_class, ood_stats_path)
    ood = FeatureOODDetector(ood_stats_path, auto_reject=False)

    id_mahal, id_cos, ood_lats = [], [], []
    for f in all_feats:
        sc = ood.score(f)
        id_mahal.append(sc["mahalanobis_distance"])
        id_cos.append(sc["cosine_distance"])
        ood_lats.append(sc["latency_ms"])

    non_pig_ood = []
    for p in sorted(Path("assets").glob("*.png")):
        arr = np.asarray(Image.open(p).convert("RGB"), dtype=np.uint8)
        canvas, _ = letterbox_rgb(arr, 320)
        svc.model.predict(source=canvas, **svc.package.predict_kwargs())
        sc = ood.score(captured["feat"].copy())
        non_pig_ood.append({"file": p.name, "mahal": sc["mahalanobis_distance"], "cos": sc["cosine_distance"], "flagged": sc["possible_unsupported_condition"]})
    handle.remove()

    report = {
        "healthy_threshold_sweep": sweep,
        "v1_vs_v2": {
            "v1_policy2_eval": v1_eval,
            "v2_policy2_eval": v2_eval,
            "healthy_gt_count": len(h_idx),
            "v1_healthy_score_median": round(statistics.median(v1_h_scores), 4),
            "v2_healthy_score_median": round(statistics.median(v2_h_scores), 4),
            "v1_healthy_ge_085": sum(1 for x in v1_h_scores if x >= 0.85),
            "v2_healthy_ge_085": sum(1 for x in v2_h_scores if x >= 0.85),
        },
        "subject_validator": {
            "ready": sv.ready,
            "rss_delta_mb": round(rss_after_sv - rss_before_sv, 1),
            "cpu_latency_ms_mean": round(statistics.mean(sv_latencies), 2) if sv_latencies else None,
            "cpu_latency_ms_p95": round(sorted(sv_latencies)[int(len(sv_latencies) * 0.95)], 2) if sv_latencies else None,
            "valid_pig_710_outcomes": dict(sv_counts),
            "valid_pig_false_rejection_rate_pct": round(sv_counts["non_pig"] / len(rows) * 100, 2),
            "sample_false_rejects": non_pig_false_rejects[:10],
            "non_pig_asset_tests": non_pig_samples,
        },
        "ood_feature_space": {
            "fit_info": fit_info,
            "latency_ms_mean": round(statistics.mean(ood_lats), 3),
            "id_mahal_median": round(statistics.median(id_mahal), 3),
            "id_cos_median": round(statistics.median(id_cos), 4),
            "non_pig_asset_ood": non_pig_ood,
        },
    }
    (OUT_DIR / "eval_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
