# Quality Rejection Report (V2 E1 — 710 Validation Images)

- **Quality config:** `models/v2_e1/quality_config.json` + `dermaswine_core/quality.py` (experimental)
- **Images evaluated:** 710

## Rejection Summary
- **Rejected images:** `0 / 710` (`0.00%`)
- **Impact on Policy 2 counts:** None (identical counts with and without quality checks enabled: Correct Disease `336`, Correct Healthy `47`, Wrong Disease `177`, False Healthy `0`, False Disease Alert `38`, Inconclusive `112`).

## Non-Blocking Warnings Summary
| Warning Code | Count | Notes |
| --- | ---: | --- |
| `SMALL_IMAGE` | 710 | Validation images are pre-resized below `min_side_warn_px` (320 px); warning only, never blocks inference. |
| `POSSIBLE_BLUR` | 32 | Laplacian variance below `25.0`; warning only. |
| `CLIPPED_LIGHTING` | 24 | Dark/bright pixel fraction above `0.35`; warning only. |
| `BRIGHT` | 3 | Mean luminance above `210.0`; warning only. |
