"""Run 710-image reference parity and quality-check verification."""

import ast
import csv
import json
import statistics
import time
from collections import Counter
from pathlib import Path

from dermaswine_core import config as C
from dermaswine_core import decision as D
from dermaswine_core.engine import InferenceService
from dermaswine_core.preprocess import letterbox_rgb
from dermaswine_core.quality import ImageRejected, assess_quality, load_image

PARITY_DIR = Path(".parity_tmp")
IMG_DIR = PARITY_DIR / "images"
OUT_DIR = Path("qa/v2_parity")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def classify_outcome(pred_id: int, gt: list[int]) -> str:
    is_healthy_gt = gt == [1]
    if pred_id == -1:
        return "Inconclusive"
    if pred_id == 1:
        return "Correct Healthy" if is_healthy_gt else "False Healthy"
    if pred_id in gt:
        return "Correct Disease"
    if is_healthy_gt:
        return "False Disease Alert"
    return "Wrong Disease"


def main():
    svc = InferenceService()
    svc.load()
    assert svc.ready, svc.load_error
    pkg = svc.package
    p1_cfg = pkg.policies["policy1"]
    p2_cfg = pkg.policies["policy2"]

    with open(PARITY_DIR / "reference_decisions.csv", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    conf_rows = []
    pred_rows = []
    mismatches_p1 = []
    mismatches_p2 = []
    quality_rejections = []
    quality_warnings = Counter()

    diffs = {0: [], 1: [], 2: [], 3: []}
    p1_agree = 0
    p2_agree = 0
    p2_counts = Counter()
    p2_counts_with_quality = Counter()
    t_start = time.perf_counter()

    for idx, row in enumerate(rows, 1):
        img_name = row["Image"]
        img_path = IMG_DIR / img_name
        raw_bytes = img_path.read_bytes()
        gt = ast.literal_eval(row["True Classes"])

        ref_sc = {
            0: float(row["EE_score"]),
            1: float(row["Healthy_score"]),
            2: float(row["Mange_score"]),
            3: float(row["Pox_score"]),
        }
        ref_p1_name = row["Original Prediction"]
        ref_p2_name = row["Optimized Prediction"]

        # Quality check (separate pass on loaded bytes)
        q_status = "ok"
        q_code = ""
        q_reasons = []
        img = load_image(raw_bytes, svc._quality_cfg)
        try:
            q_res = assess_quality(img, svc._quality_cfg)
            q_status = q_res["status"]
            q_reasons = [r["code"] for r in q_res["reasons"]]
            for c in q_reasons:
                quality_warnings[c] += 1
        except ImageRejected as exc:
            q_status = "rejected"
            q_code = exc.code
            quality_rejections.append(
                {
                    "image": img_name,
                    "true_classes": row["True Classes"],
                    "code": exc.code,
                    "message": exc.message,
                    "width": img.width,
                    "height": img.height,
                    "ref_p2": ref_p2_name,
                }
            )

        # Inference WITHOUT quality rejection (same preprocessing + model.predict as InferenceService)
        canvas, meta = letterbox_rgb(img.rgb, int(pkg.config["imgsz"]))
        results = svc.model.predict(source=canvas, **pkg.predict_kwargs())
        raw_dets = svc._extract_detections(results[0], meta)
        act_sc, _ = D.scores_from_detections((d["class_id"], d["confidence"]) for d in raw_dets)

        act_p1_id = D.decide(act_sc, p1_cfg)
        act_p2_id = D.decide(act_sc, p2_cfg)
        act_p1_name = D.class_name(act_p1_id)
        act_p2_name = D.class_name(act_p2_id)

        for cid in (0, 1, 2, 3):
            diffs[cid].append(abs(act_sc[cid] - ref_sc[cid]))

        p1_same = act_p1_name == ref_p1_name
        p2_same = act_p2_name == ref_p2_name
        if p1_same:
            p1_agree += 1
        else:
            mismatches_p1.append(
                {
                    "image": img_name,
                    "true_classes": row["True Classes"],
                    "ref_p1": ref_p1_name,
                    "act_p1": act_p1_name,
                    "ref_scores": ref_sc,
                    "act_scores": act_sc,
                    "w": img.width,
                    "h": img.height,
                }
            )
        if p2_same:
            p2_agree += 1
        else:
            mismatches_p2.append(
                {
                    "image": img_name,
                    "true_classes": row["True Classes"],
                    "ref_p2": ref_p2_name,
                    "act_p2": act_p2_name,
                    "ref_scores": ref_sc,
                    "act_scores": act_sc,
                    "w": img.width,
                    "h": img.height,
                }
            )

        p2_outcome = classify_outcome(act_p2_id, gt)
        p2_counts[p2_outcome] += 1
        if q_status == "rejected":
            p2_counts_with_quality["Quality Rejected"] += 1
        else:
            p2_counts_with_quality[p2_outcome] += 1

        conf_rows.append(
            {
                "image": img_name,
                "true_classes": row["True Classes"],
                "ref_ee": ref_sc[0],
                "act_ee": act_sc[0],
                "abs_diff_ee": abs(act_sc[0] - ref_sc[0]),
                "ref_healthy": ref_sc[1],
                "act_healthy": act_sc[1],
                "abs_diff_healthy": abs(act_sc[1] - ref_sc[1]),
                "ref_mange": ref_sc[2],
                "act_mange": act_sc[2],
                "abs_diff_mange": abs(act_sc[2] - ref_sc[2]),
                "ref_pox": ref_sc[3],
                "act_pox": act_sc[3],
                "abs_diff_pox": abs(act_sc[3] - ref_sc[3]),
            }
        )

        pred_rows.append(
            {
                "image": img_name,
                "true_classes": row["True Classes"],
                "ref_policy1": ref_p1_name,
                "act_policy1": act_p1_name,
                "policy1_match": p1_same,
                "ref_policy2": ref_p2_name,
                "act_policy2": act_p2_name,
                "policy2_match": p2_same,
                "policy2_eval_outcome": p2_outcome,
                "quality_status": q_status,
                "quality_reject_code": q_code,
                "quality_warnings": "|".join(q_reasons),
            }
        )

    elapsed = time.perf_counter() - t_start

    with open(OUT_DIR / "reference_confidence_comparison.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(conf_rows[0].keys()))
        w.writeheader()
        w.writerows(conf_rows)

    with open(OUT_DIR / "per_image_prediction_comparison.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(pred_rows[0].keys()))
        w.writeheader()
        w.writerows(pred_rows)

    summary = {
        "total_images": len(rows),
        "elapsed_s": round(elapsed, 2),
        "policy1_agreement": f"{p1_agree}/{len(rows)} ({p1_agree/len(rows)*100:.2f}%)",
        "policy2_agreement": f"{p2_agree}/{len(rows)} ({p2_agree/len(rows)*100:.2f}%)",
        "mismatches_p1_count": len(mismatches_p1),
        "mismatches_p2_count": len(mismatches_p2),
        "per_class_abs_diff": {
            D.CLASSES[c]: {
                "mean": round(statistics.mean(diffs[c]), 6),
                "max": round(max(diffs[c]), 6),
                "exact_zero_count": sum(1 for d in diffs[c] if d == 0.0),
                "le_1e_4_count": sum(1 for d in diffs[c] if d <= 1e-4),
            }
            for c in (0, 1, 2, 3)
        },
        "policy2_counts_no_quality_rejection": dict(p2_counts),
        "policy2_counts_with_quality_rejection": dict(p2_counts_with_quality),
        "quality_rejections_count": len(quality_rejections),
        "quality_rejections": quality_rejections,
        "quality_warnings": dict(quality_warnings),
        "mismatches_p1": mismatches_p1[:20],
        "mismatches_p2": mismatches_p2[:20],
    }
    (OUT_DIR / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k not in ("mismatches_p1", "mismatches_p2")}, indent=2))


if __name__ == "__main__":
    main()
