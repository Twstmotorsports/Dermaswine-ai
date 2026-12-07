"""Shadow-only aggregation study across all 710 validation images + SP03.jpg.

Compares max-confidence (baseline) against multi-detection / area / spatial-overlap
aggregation methods under frozen Policy 2 thresholds (0.20 / 0.85 / 0.20 / 0.05).
"""

import ast
import csv
import json
from collections import Counter
from pathlib import Path

from dermaswine_core import decision as D
from dermaswine_core.engine import InferenceService
from dermaswine_core.preprocess import letterbox_rgb
from dermaswine_core.quality import load_image

PARITY_DIR = Path(".parity_tmp")
IMG_DIR = PARITY_DIR / "images"
OUT_DIR = Path("qa/v2_eval")
OUT_DIR.mkdir(parents=True, exist_ok=True)

P2 = {"disease_threshold": 0.20, "healthy_threshold": 0.85, "disease_veto": 0.20, "ambiguity_margin": 0.05}


def box_area(b):
    return max(0.0, b["x2"] - b["x1"]) * max(0.0, b["y2"] - b["y1"])


def center_inside(small, big):
    cx = (small["x1"] + small["x2"]) * 0.5
    cy = (small["y1"] + small["y2"]) * 0.5
    return big["x1"] <= cx <= big["x2"] and big["y1"] <= cy <= big["y2"]


def agg_max(dets):
    sc = {0: 0.0, 1: 0.0, 2: 0.0, 3: 0.0}
    for d in dets:
        c = d["class_id"]
        if c in sc and d["confidence"] > sc[c]:
            sc[c] = d["confidence"]
    return sc


def agg_noisy_or_top3(dets):
    by_c = {0: [], 1: [], 2: [], 3: []}
    for d in dets:
        if d["class_id"] in by_c:
            by_c[d["class_id"]].append(d["confidence"])
    sc = {}
    for c, vals in by_c.items():
        vals.sort(reverse=True)
        if c == 1:
            sc[c] = vals[0] if vals else 0.0
        else:
            top = [v for v in vals[:3] if v >= 0.05]
            if not top:
                sc[c] = vals[0] if vals else 0.0
            else:
                prod = 1.0
                for v in top:
                    prod *= 1.0 - v
                sc[c] = 1.0 - prod
    return sc


def agg_top2_boost(dets):
    by_c = {0: [], 1: [], 2: [], 3: []}
    for d in dets:
        if d["class_id"] in by_c:
            by_c[d["class_id"]].append(d["confidence"])
    sc = {}
    for c, vals in by_c.items():
        vals.sort(reverse=True)
        if c == 1 or len(vals) < 2 or vals[1] < 0.05:
            sc[c] = vals[0] if vals else 0.0
        else:
            sc[c] = min(1.0, vals[0] + 0.5 * vals[1])
    return sc


def agg_area_penalty(dets):
    sc = {0: 0.0, 1: 0.0, 2: 0.0, 3: 0.0}
    for d in dets:
        c = d["class_id"]
        if c not in sc:
            continue
        conf = d["confidence"]
        if c in (0, 2, 3) and box_area(d["box"]) > 0.60:
            conf *= 0.75
        if conf > sc[c]:
            sc[c] = conf
    return sc


def agg_lesion_inside_boost(dets):
    sc = agg_max(dets)
    large_boxes = [d for d in dets if d["class_id"] in (0, 2, 3) and box_area(d["box"]) > 0.50]
    if not large_boxes:
        return sc
    for target_c in (0, 2, 3):
        small_inside = [
            d["confidence"]
            for d in dets
            if d["class_id"] == target_c
            and d["confidence"] >= 0.05
            and box_area(d["box"]) < 0.15
            and any(lb["class_id"] != target_c and center_inside(d["box"], lb["box"]) for lb in large_boxes)
        ]
        if len(small_inside) >= 2:
            small_inside.sort(reverse=True)
            prod = 1.0
            for v in small_inside[:4]:
                prod *= 1.0 - v
            sc[target_c] = max(sc[target_c], 1.0 - prod)
    return sc


METHODS = {
    "max_conf_baseline": agg_max,
    "noisy_or_top3": agg_noisy_or_top3,
    "top2_boost": agg_top2_boost,
    "area_penalty_075": agg_area_penalty,
    "lesion_inside_boost": agg_lesion_inside_boost,
}


def evaluate_method(all_dets, gts, fn):
    tp, fp, fn_c = Counter(), Counter(), Counter()
    summary = Counter()
    for dets, gt in zip(all_dets, gts):
        sc = fn(dets)
        pred = D.decide(sc, P2)
        is_h = gt == [1]
        if pred == -1:
            summary["Inconclusive"] += 1
        elif pred == 1:
            summary["Correct Healthy" if is_h else "False Healthy"] += 1
        elif pred in gt:
            summary["Correct Disease"] += 1
        elif is_h:
            summary["False Disease Alert"] += 1
        else:
            summary["Wrong Disease"] += 1

        for c in (0, 1, 2, 3):
            in_gt = c in gt
            if pred == c and in_gt:
                tp[c] += 1
            elif pred == c and not in_gt:
                fp[c] += 1
            elif pred != c and in_gt:
                fn_c[c] += 1

    per_class = {}
    for c in (0, 1, 2, 3):
        p = tp[c] / max(1, tp[c] + fp[c])
        r = tp[c] / max(1, tp[c] + fn_c[c])
        f1 = 2 * p * r / max(1e-9, p + r)
        per_class[D.CLASSES[c]] = {
            "precision": round(p * 100, 2),
            "recall": round(r * 100, 2),
            "f1": round(f1 * 100, 2),
        }

    return {
        "correct_disease": summary["Correct Disease"],
        "correct_healthy": summary["Correct Healthy"],
        "wrong_disease": summary["Wrong Disease"],
        "false_healthy": summary["False Healthy"],
        "false_disease_alert": summary["False Disease Alert"],
        "inconclusive": summary["Inconclusive"],
        "inconclusive_pct": round(summary["Inconclusive"] / len(gts) * 100, 2),
        "overall_correct_pct": round((summary["Correct Disease"] + summary["Correct Healthy"]) / len(gts) * 100, 2),
        "per_class": per_class,
    }


def main():
    svc = InferenceService()
    svc.load()
    with open(PARITY_DIR / "reference_decisions.csv", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    gts = [ast.literal_eval(r["True Classes"]) for r in rows]
    all_dets = []
    for r in rows:
        img = load_image((IMG_DIR / r["Image"]).read_bytes())
        canvas, meta = letterbox_rgb(img.rgb, 320)
        res = svc.model.predict(source=canvas, **svc.package.predict_kwargs())[0]
        all_dets.append(svc._extract_detections(res, meta))

    # Also extract SP03.jpg detections
    sp03_img = load_image(Path("external_eval_dataset/supported/swine_pox/SP03.jpg").read_bytes())
    sp03_canvas, sp03_meta = letterbox_rgb(sp03_img.rgb, 320)
    sp03_dets = svc._extract_detections(svc.model.predict(source=sp03_canvas, **svc.package.predict_kwargs())[0], sp03_meta)

    report = {}
    for name, fn in METHODS.items():
        m_eval = evaluate_method(all_dets, gts, fn)
        sp_sc = fn(sp03_dets)
        m_eval["SP03_prediction"] = D.class_name(D.decide(sp_sc, P2))
        m_eval["SP03_scores"] = {D.CLASSES[k]: round(v, 4) for k, v in sp_sc.items()}
        report[name] = m_eval

    (OUT_DIR / "aggregation_study.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
