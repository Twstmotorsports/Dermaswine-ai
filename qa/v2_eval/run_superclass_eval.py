"""Evaluate MobileNetV3-Small with cat (281-285) and dog (151-268) superclass aggregation at 0.90 vs 0.95."""

import json
from pathlib import Path

import numpy as np
from PIL import Image

from dermaswine_core.subject_validator import SubjectValidator

sv = SubjectValidator(non_pig_threshold=0.90)
sv.load()
assert sv.ready

exts = {".jpg", ".jpeg", ".png", ".webp"}
val_710 = sorted(p for p in Path(".parity_tmp/images").iterdir() if p.suffix.lower() in exts)
ext_pigs = sorted(p for p in Path("external_eval_dataset/supported").rglob("*") if p.is_file() and p.suffix.lower() in exts)
ext_closeups = sorted(p for p in Path("external_eval_dataset/valid_pig_closeups").rglob("*") if p.is_file() and p.suffix.lower() in exts)
ext_nonpig = sorted(p for p in Path("external_eval_dataset/non_pig").rglob("*") if p.is_file() and p.suffix.lower() in exts)


def collect(paths):
    return [sv.validate_rgb(np.asarray(Image.open(p).convert("RGB"), dtype=np.uint8)) | {"file": p.name} for p in paths]


r_val, r_ep, r_cl, r_np = collect(val_710), collect(ext_pigs), collect(ext_closeups), collect(ext_nonpig)

print("=== NON-PIG SUPERCLASS SCORES (n=7) ===")
for r in r_np:
    print(
        f"  {r['file']}: pig={r['pig_probability']}, dog={r['dog_superclass_probability']}, "
        f"cat={r['cat_superclass_probability']}, non_pig_score={r['non_pig_score']} ({r['top_imagenet_label']})"
    )

out = []
for thr in (0.90, 0.95):
    def agg(rows):
        pig = unc = rej = 0
        for r in rows:
            if r["pig_probability"] >= 0.15 or r["status"] == "pig":
                pig += 1
            elif r["non_pig_score"] >= thr and r["pig_probability"] < 0.05:
                rej += 1
            else:
                unc += 1
        return {"pig": pig, "uncertain": unc, "non_pig_rejected": rej, "n": len(rows)}

    c_val, c_ep, c_cl, c_np = agg(r_val), agg(r_ep), agg(r_cl), agg(r_np)
    out.append({
        "threshold": thr,
        "non_pig_rejected_pct": round(c_np["non_pig_rejected"] / c_np["n"] * 100, 1),
        "non_pig": c_np,
        "val710_pig_accept_pct": round(c_val["pig"] / c_val["n"] * 100, 2),
        "val710_verify_pct": round(c_val["uncertain"] / c_val["n"] * 100, 2),
        "val710_false_reject_pct": round(c_val["non_pig_rejected"] / c_val["n"] * 100, 2),
        "val710": c_val,
        "ext_supported_false_reject_pct": round(c_ep["non_pig_rejected"] / c_ep["n"] * 100, 1),
        "ext_closeups_false_reject_pct": round(c_cl["non_pig_rejected"] / c_cl["n"] * 100, 1),
    })

Path("qa/v2_eval/subject_superclass_eval.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print(json.dumps(out, indent=2))
