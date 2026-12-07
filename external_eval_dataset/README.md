# External Field Evaluation Dataset (Local Only — Images Gitignored)

Place independently collected `.jpg`, `.jpeg`, `.png`, or `.webp` images into the folders below.
Do **not** reuse images from the V1 or V2 training/validation splits.

## Recommended Minimum Counts & Guidelines

| Folder | Target Count | Guidelines |
| --- | ---: | --- |
| `supported/exudative_epidermitis/` | 25+ | Confirmed or vet-reviewed greasy pig disease cases, varied lighting/angles. |
| `supported/healthy/` | 30+ | Healthy pigs (whole-body + torso/flank views, varied lighting and pen backgrounds). |
| `supported/sarcoptic_mange/` | 25+ | Confirmed or vet-reviewed mange/scabies cases (ears, flanks, crusts). |
| `supported/swine_pox/` | 25+ | Confirmed or vet-reviewed swine pox vesicles/papules/scabs. |
| `valid_pig_closeups/` | 30+ | Tight 15–30 cm close-ups of healthy and diseased pig skin (tests false-rejection safety). |
| `non_pig/` | 50+ | Real non-pig photos: dogs, cats, cattle, poultry, people, barn walls/floors, equipment, food. |
| `unsupported_diseases/` | 25+ | Real pigs with out-of-scope skin conditions (e.g., erysipelas, ringworm, sunburn, dermatitis, necrotic ear). |

## Run Evaluation

```powershell
$env:PYTHONPATH='.'
.\.venv-test\Scripts\python.exe scripts\run_external_eval.py
```

Optional V1 dataset overlap check (SHA-256 + perceptual dHash):

```powershell
$env:PYTHONPATH='.'
.\.venv-test\Scripts\python.exe scripts\run_external_eval.py --v1-dataset-dir "C:\path\to\original_v1_dataset"
```
