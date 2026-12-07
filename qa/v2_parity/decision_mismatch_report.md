# Decision Mismatch & Reference Parity Report (V2 E1)

- **Dataset:** `DermaSwine_Reference_Parity.zip` (710 validation images)
- **Model:** `DermaSwine-V2-E1` (`models/v2_e1/best.pt`, SHA-256 `fa35a5e8bf21af22e75dd03ee066f37c80927c61d17c7a148c78bf3662305f8f`)
- **Inference settings:** `imgsz=320`, `conf=0.001`, `iou=0.7`, `max_det=300`, `agnostic_nms=False`, `rect=False`, `augment=False`, `half=False`

## 1. Stored Reference Score Parity
Feeding `reference_confidence_scores.csv` directly into `dermaswine_core.decision.decide`:
- **Policy 1 agreement:** `710 / 710` (`100.00%`)
- **Policy 2 agreement:** `710 / 710` (`100.00%`)

## 2. Full Image Inference Parity (No Quality Rejection)
Running all 710 raw images through `load_image -> letterbox_rgb -> model.predict -> scores_from_detections -> decide`:
- **Total elapsed:** `46.24 s` on CPU
- **Policy 1 decision agreement:** `710 / 710` (`100.00%`), **0 mismatches**
- **Policy 2 decision agreement:** `710 / 710` (`100.00%`), **0 mismatches**

### Per-Class Absolute Confidence Differences
| Class | Mean Abs Diff | Max Abs Diff | Exact `0.0` Diffs | `<= 1e-4` |
| --- | ---: | ---: | ---: | ---: |
| Exudative Epidermitis | 0.000000 | 0.000002 | 183 / 710 | 710 / 710 |
| Healthy | 0.000000 | 0.000002 | 220 / 710 | 710 / 710 |
| Sarcoptic Mange | 0.000000 | 0.000002 | 278 / 710 | 710 / 710 |
| Swine Pox | 0.000000 | 0.000003 | 118 / 710 | 710 / 710 |

*(Sub-`3e-6` differences reflect CPU vs. reference GPU float32 arithmetic; no preprocessing, RGB/BGR, letterbox, or NMS discrepancies were observed.)*

### Aggregate Policy 2 Validation Metrics
- **Correct Disease:** 336
- **Correct Healthy:** 47
- **Wrong Disease:** 177
- **False Healthy:** 0
- **False Disease Alert:** 38
- **Inconclusive:** 112
- **Correct Disease Recall:** `336 / 575` (`58.43%`)
- **Disease Prediction Precision:** `336 / 551` (`60.98%`)
- **Overall Correct Decision Rate:** `383 / 710` (`53.94%`)
