"""External field evaluation for DermaSwine V2 E1 (sole neural network, OOD shadow-only).

Evaluates:
1. Feature-space OOD (Mahalanobis & Cosine on E1 SPPF layer 9) across:
   - non_pig/ (non-pig detection rate)
   - unsupported_diseases/ (unsupported-condition detection rate)
   - supported/* + valid_pig_closeups/ (valid pig false-rejection rate)
2. Head-to-head V1 (best.pt) vs V2 (models/v2_e1/best.pt) on independent supported/* images.
3. Optional SHA-256 + 64-bit perceptual dHash overlap check against an original V1 dataset dir.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import statistics
import time
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from PIL import Image
from ultralytics import YOLO

from dermaswine_core import decision as D
from dermaswine_core.engine import InferenceService
from dermaswine_core.ood import FeatureOODDetector
from dermaswine_core.preprocess import letterbox_rgb
from dermaswine_core.quality import load_image

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
SUPPORTED_MAP = {
    "exudative_epidermitis": 0,
    "healthy": 1,
    "sarcoptic_mange": 2,
    "swine_pox": 3,
}


def iter_images(folder: Path) -> List[Path]:
    if not folder.is_dir():
        return []
    return sorted(p for p in folder.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTS)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def dhash64(rgb: np.ndarray) -> int:
    """64-bit difference hash (perceptual hash) for near-duplicate detection."""
    gray = Image.fromarray(rgb).convert("L").resize((9, 8), Image.Resampling.BILINEAR)
    arr = np.asarray(gray, dtype=np.int16)
    bits = (arr[:, 1:] > arr[:, :-1]).flatten()
    val = 0
    for b in bits:
        val = (val << 1) | int(b)
    return val


def hamming64(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def index_dataset_hashes(root: Path) -> Tuple[set[str], List[Tuple[str, int]]]:
    shas: set[str] = set()
    dhashes: List[Tuple[str, int]] = []
    for p in iter_images(root):
        raw = p.read_bytes()
        shas.add(sha256_bytes(raw))
        try:
            rgb = np.asarray(Image.open(p).convert("RGB"), dtype=np.uint8)
            dhashes.append((str(p), dhash64(rgb)))
        except Exception:
            continue
    return shas, dhashes


def main() -> None:
    parser = argparse.ArgumentParser(description="Run external OOD & V1-vs-V2 evaluation.")
    parser.add_argument("--dataset-dir", type=Path, default=Path("external_eval_dataset"))
    parser.add_argument("--ood-stats", type=Path, default=Path("qa/v2_eval/ood_stats_fit60.json"))
    parser.add_argument("--out-dir", type=Path, default=Path("qa/v2_eval"))
    parser.add_argument("--v1-dataset-dir", type=Path, default=None, help="Optional original V1 dataset for overlap check.")
    parser.add_argument("--mahal-p95", type=float, default=58.047)
    parser.add_argument("--mahal-p99", type=float, default=68.839)
    parser.add_argument("--cos-p95", type=float, default=0.3001)
    parser.add_argument("--cos-p99", type=float, default=0.4268)
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    ds: Path = args.dataset_dir

    # Collect images by category
    items: List[Tuple[str, int | None, Path]] = []
    for cls_key, cls_id in SUPPORTED_MAP.items():
        for p in iter_images(ds / "supported" / cls_key):
            items.append((f"supported/{cls_key}", cls_id, p))
    for cat in ("valid_pig_closeups", "non_pig", "unsupported_diseases"):
        for p in iter_images(ds / cat):
            items.append((cat, None, p))

    if not items:
        print(f"No images found under {ds}. Populate folders per {ds / 'README.md'} and re-run.")
        return

    svc = InferenceService()
    svc.load()
    assert svc.ready, svc.load_error
    p2_cfg = svc.package.policies["policy2"]

    ood = FeatureOODDetector(args.ood_stats, auto_reject=False)
    assert ood.ready, f"Missing OOD stats at {args.ood_stats}"

    captured: Dict[str, np.ndarray] = {}

    def hook(_m, _inp, out):
        captured["feat"] = out.detach().mean(dim=(2, 3)).squeeze(0).cpu().numpy()

    handle = svc.model.predictor.model.model.model[9].register_forward_hook(hook)

    # Optional V1 dataset overlap index
    v1_shas, v1_dhashes = (set(), [])
    if args.v1_dataset_dir and args.v1_dataset_dir.is_dir():
        v1_shas, v1_dhashes = index_dataset_hashes(args.v1_dataset_dir)

    # Run V2 E1 + SPPF OOD
    per_image = []
    latencies_ms = []
    ood_latencies_ms = []
    overlap_exact = 0
    overlap_near = 0

    for cat, gt_id, path in items:
        raw = path.read_bytes()
        img = load_image(raw)
        canvas, meta = letterbox_rgb(img.rgb, 320)

        t0 = time.perf_counter()
        results = svc.model.predict(source=canvas, **svc.package.predict_kwargs())
        inf_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(inf_ms)

        dets = svc._extract_detections(results[0], meta)
        scores, _ = D.scores_from_detections((d["class_id"], d["confidence"]) for d in dets)
        pred_id = D.decide(scores, p2_cfg)

        ood_res = ood.score(captured["feat"].copy())
        ood_latencies_ms.append(ood_res["latency_ms"])

        exact_dup = False
        near_dup = False
        if v1_shas:
            exact_dup = sha256_bytes(raw) in v1_shas
            dh = dhash64(img.rgb)
            near_dup = any(hamming64(dh, vh) <= 4 for _, vh in v1_dhashes)
            overlap_exact += int(exact_dup)
            overlap_near += int(near_dup)

        per_image.append({
            "category": cat,
            "file": path.name,
            "gt_class_id": gt_id if gt_id is not None else "",
            "v2_pred_id": pred_id,
            "v2_pred_name": D.class_name(pred_id),
            "v2_ee": round(scores[0], 4),
            "v2_healthy": round(scores[1], 4),
            "v2_mange": round(scores[2], 4),
            "v2_pox": round(scores[3], 4),
            "mahal": ood_res["mahalanobis_distance"],
            "cosine": ood_res["cosine_distance"],
            "flag_m_p95": ood_res["mahalanobis_distance"] > args.mahal_p95,
            "flag_m_p99": ood_res["mahalanobis_distance"] > args.mahal_p99,
            "flag_c_p95": ood_res["cosine_distance"] > args.cos_p95,
            "flag_c_p99": ood_res["cosine_distance"] > args.cos_p99,
            "inf_ms": round(inf_ms, 2),
            "v1_exact_overlap": exact_dup,
            "v1_near_overlap": near_dup,
        })
    handle.remove()

    # Head-to-head V1 vs V2 on supported/* images
    supported_rows = [r for r in per_image if r["category"].startswith("supported/")]
    v1_summary = {}
    if supported_rows and Path("best.pt").is_file():
        v1_model = YOLO("best.pt")
        v1_counts = Counter()
        v2_counts = Counter()
        for row, (_, gt_id, path) in zip(supported_rows, [it for it in items if it[0].startswith("supported/")]):
            img = load_image(path.read_bytes())
            canvas, _ = letterbox_rgb(img.rgb, 320)
            res = v1_model.predict(
                source=canvas, imgsz=320, conf=0.001, iou=0.7, max_det=300,
                agnostic_nms=False, rect=False, augment=False, half=False, verbose=False
            )[0]
            dets = [(int(c), float(cf)) for c, cf in zip(res.boxes.cls.tolist(), res.boxes.conf.tolist())] if res.boxes is not None and len(res.boxes) else []
            sc1, _ = D.scores_from_detections(dets)
            p1 = D.decide(sc1, p2_cfg)
            for tag, pred, cnt in (("v1", p1, v1_counts), ("v2", row["v2_pred_id"], v2_counts)):
                is_h = gt_id == 1
                if pred == -1:
                    cnt["Inconclusive"] += 1
                elif pred == 1:
                    cnt["Correct Healthy" if is_h else "False Healthy"] += 1
                elif pred == gt_id:
                    cnt["Correct Disease"] += 1
                elif is_h:
                    cnt["False Disease Alert"] += 1
                else:
                    cnt["Wrong Disease"] += 1
        v1_summary = {"v1_policy2_counts": dict(v1_counts), "v2_policy2_counts": dict(v2_counts)}

    def rate(subset, key):
        return round(sum(1 for r in subset if r[key]) / len(subset) * 100, 2) if subset else None

    valid_pigs = [r for r in per_image if r["category"].startswith("supported/") or r["category"] == "valid_pig_closeups"]
    non_pigs = [r for r in per_image if r["category"] == "non_pig"]
    unsupported = [r for r in per_image if r["category"] == "unsupported_diseases"]

    report = {
        "counts": {
            "total": len(per_image),
            "valid_pigs": len(valid_pigs),
            "non_pig": len(non_pigs),
            "unsupported_diseases": len(unsupported),
        },
        "thresholds": {
            "mahal_p95": args.mahal_p95,
            "mahal_p99": args.mahal_p99,
            "cos_p95": args.cos_p95,
            "cos_p99": args.cos_p99,
        },
        "ood_metrics_pct": {
            "non_pig_detection_rate": {k: rate(non_pigs, k) for k in ("flag_m_p95", "flag_m_p99", "flag_c_p95", "flag_c_p99")},
            "unsupported_detection_rate": {k: rate(unsupported, k) for k in ("flag_m_p95", "flag_m_p99", "flag_c_p95", "flag_c_p99")},
            "valid_pig_false_rejection_rate": {k: rate(valid_pigs, k) for k in ("flag_m_p95", "flag_m_p99", "flag_c_p95", "flag_c_p99")},
        },
        "latency_ms": {
            "e1_mean": round(statistics.mean(latencies_ms), 2),
            "ood_mean": round(statistics.mean(ood_latencies_ms), 3),
        },
        "v1_vs_v2_supported": v1_summary,
        "v1_dataset_overlap": {
            "checked": bool(v1_shas),
            "exact_sha256_matches": overlap_exact,
            "near_dhash_matches": overlap_near,
        },
    }

    with open(args.out_dir / "external_eval_per_image.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(per_image[0].keys()))
        w.writeheader()
        w.writerows(per_image)

    (args.out_dir / "external_eval_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
