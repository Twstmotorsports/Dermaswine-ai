# Retrain DermaSwine AI in Google Colab

**Download from Roboflow as `YOLOv8` / `YOLOv8 PyTorch TXT` (`yolov8`), using the Object Detection project with regular bounding boxes. Choose Download ZIP.** The ZIP should contain `data.yaml` and the `images/` and `labels/` folders for each split. This is the input for Colab. The output the app server needs is a PyTorch `best.pt` checkpoint. [Roboflow’s YOLOv8 export guide](https://roboflow.com/integration/yolov8)

## 1. Verify the dataset before exporting

The previous notebook downloaded version **1** of workspace `johns-workspace-ls2gm`, project `1-derma-ai-2`. Use that version to reproduce the old run. Use a new, recorded version for corrected labels or added images. Save the Roboflow version, preprocessing settings, augmentation settings, and the final split counts with the run. The notebook output shows 224 px source images in its training size check. It does not establish which Roboflow preprocessing or augmentations produced them.

| YOLO ID | Name in the previous dataset and checkpoint | App key |
| --- | --- | --- |
| 0 | Exudative Epidermitis | `exudative_epidermitis` |
| 1 | Healthy | `healthy` |
| 2 | Sarcoptic Mange | `sarcoptic_mange` |
| 3 | Swine Pox | `swine_pox` |

Keep the same class IDs for a direct comparison with the old checkpoint. Each box has one line of `class_id x_center y_center width height`, normalized to image dimensions. If an export uses a different class order, remap the IDs in the label files and update `data.yaml` together. Changing the display names alone can silently swap classes. A background image may have an empty or absent label file. `Healthy` is a labeled class in this project. Keep clearly out-of-scope photos separate from healthy skin. [Ultralytics detection dataset format](https://docs.ultralytics.com/datasets/detect)

### Before generating a version

- Group photos by pig and capture session. Keep frames from the same video, crops, duplicates, and augmented copies in one split. If enough farms are represented, reserve entire farms for a field test. Check older splits for leakage before treating the old score as a fair baseline.
- Keep separate training, validation, and test sets with examples of all four classes. Train on `train`, choose settings and thresholds on `valid`, and leave `test` untouched until evaluation. Apply augmentation to training images only.
- Review Swine Pox and Sarcoptic Mange side by side at the box level. Have a qualified reviewer check ambiguous labels and verify consistent box placement on both lesions and healthy skin. Keep unresolved examples in a review set.
- Include representative phone images across lighting, distance, blur, and skin tones. Add reviewed background negatives where appropriate and hold out a challenge set of non-pig, poor-quality, and out-of-scope inputs for testing the app’s rejection behavior. Never leave a known in-scope lesion unlabeled in a training image.

### Expected ZIP layout

```text
data.yaml
train/images/    train/labels/
valid/images/    valid/labels/
test/images/     test/labels/
```

## 2. What the previous run used

The checked-in `Derma_AI_YOLOv8_v3%20%281%29.ipynb` contains training and evaluation output. The local [`best.pt`](best.pt) metadata independently confirms a YOLO detection checkpoint initialized from `yolov8s.pt` with `imgsz=320` and batch `16`. Its SHA-256 is `15b6bc92fa21b0e2f60cdfd7c3042742542700b12d161b529f49f8b6f95d7060`. The checkpoint and notebook are local evidence. The deployed Space’s active checkpoint and revision could not be verified.

| Setting | Recorded value |
| --- | --- |
| Model | Ultralytics YOLOv8s, axis-aligned object detection, initialized from pretrained `yolov8s.pt` |
| Tools | Colab Tesla T4, Ultralytics `8.4.212`, Python `3.13.16`, PyTorch `2.14.1+cu130`. Roboflow SDK for downloading, PyYAML for paths, OpenCV for image inspection and previews |
| Network input | `imgsz=320`. The notebook detected 224 px source images and applied a minimum training size of 320 |
| Run | Up to 100 epochs, `patience=25`, batch 16, two workers, cosine LR, plots enabled. The notebook could retry CUDA OOM with batch 8 then 4 |
| Optimizer | `optimizer=auto` selected AdamW, learning rate 0.00125, momentum 0.9, and 0.0005 weight decay on the decayed weight group |
| Checkpoint selection | Best validation checkpoint at epoch 25. The run stopped at epoch 50 and wrote `/content/runs/derma/weights/best.pt` |

| Split | Images | Boxes | Exudative | Healthy | Mange | Pox |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 3,426 | 6,281 | 1,071 | 1,708 | 1,080 | 2,422 |
| Validation | 412 | 690 | 123 | 193 | 118 | 256 |
| Test | 410 | 739 | 152 | 195 | 136 | 256 |

### Recorded metrics

The notebook revalidated the best checkpoint on the validation split and then evaluated the held-out test split. The validation line below is the notebook’s rounded revalidation output. The local checkpoint’s embedded training metrics are a separate snapshot (P `0.4356`, R `0.47324`, mAP50 `0.41952`, mAP50–95 `0.28097`).

| Split | Precision | Recall | F1 | mAP50 | mAP50–95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Validation, best checkpoint | 0.427 | 0.478 | — | 0.419 | 0.281 |
| Test, best checkpoint | 0.4147 | 0.4421 | 0.4280 | 0.3917 | 0.2753 |

| Test class | Boxes | Precision | Recall | F1 | AP50 | AP50–95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Exudative Epidermitis | 152 | 0.361 | 0.342 | 0.3514 | 0.281 | 0.203 |
| Healthy | 195 | 0.671 | 0.595 | 0.6306 | 0.682 | 0.503 |
| Sarcoptic Mange | 136 | 0.308 | 0.404 | 0.3499 | 0.290 | 0.201 |
| Swine Pox | 256 | 0.318 | 0.427 | 0.3647 | 0.314 | 0.193 |

**How to read the scores.** IoU measures overlap between a predicted box and its ground-truth box. Precision is `TP / (TP + FP)` and recall is `TP / (TP + FN)` for matched detections. F1 is `2 × P × R / (P + R)`. The notebook’s overall F1 uses the reported mean P and R. Its per-class F1 values come from Ultralytics’ per-class output. AP summarizes the precision–recall curve. mAP averages AP across classes, using IoU 0.50 for mAP50 and 0.50 through 0.95 in 0.05 steps for mAP50–95. [Ultralytics metrics reference](https://docs.ultralytics.com/guides/yolo-performance-metrics)

The app’s How It Works screen lists accuracy, but the notebook did not measure image-level accuracy. For the app, report top-1 accuracy on reviewed images with one expected label, coverage (accepted ÷ eligible images), accuracy among accepted images, and false acceptance of out-of-scope photos. Count valid rejections and wrong accepted labels separately. Compare these alongside detection mAP, per-class recall, and the confusion matrix. A confidence shown on an individual scan is a model score.

## 3. Run these cells in Colab

Create a notebook and select **Runtime → Change runtime type → GPU**. Use a T4 if available. Upload your Roboflow ZIP to Drive under `MyDrive/dermaswine/dermaswine-yolov8.zip`. You can also upload the ZIP into Colab’s Files panel and change `ZIP` to `/content/dermaswine-yolov8.zip`. Save run outputs to Drive before the runtime ends. [Google Colab GPU and runtime limits](https://research.google.com/colaboratory/faq.html?hl=en)

### Cell 1 — Install and check GPU

```python
%pip install -q ultralytics==8.4.212

import torch, ultralytics
assert torch.cuda.is_available(), "Select a Colab GPU runtime and run this cell again."
print(torch.cuda.get_device_name(0), torch.__version__, ultralytics.__version__)
```

The Ultralytics pin matches the previous notebook. With a ZIP, you do not need a Roboflow API key. When using the Roboflow API instead, keep the key in Colab Secrets. The old notebook warns that a previous key was exposed, so rotate it if that was not already done. [Ultralytics version used by the baseline](https://pypi.org/project/ultralytics/8.4.212/)

### Cell 2 — Extract the dataset and check the labels

```python
from collections import Counter
from pathlib import Path
from tempfile import mkdtemp
from zipfile import ZipFile
from google.colab import drive
import yaml

drive.mount('/content/drive')
ZIP = Path('/content/drive/MyDrive/dermaswine/dermaswine-yolov8.zip')
extract_dir = Path(mkdtemp(prefix='dermaswine-', dir='/content'))
with ZipFile(ZIP) as archive:
    archive.extractall(extract_dir)

yaml_files = list(extract_dir.rglob('data.yaml'))
assert len(yaml_files) == 1, 'Expected exactly one data.yaml in the ZIP.'
root = yaml_files[0].parent
cfg = yaml.safe_load(yaml_files[0].read_text())
names = cfg['names']
names = dict(enumerate(names)) if isinstance(names, list) else {int(k): v for k, v in names.items()}
expected = dict(enumerate(['Exudative Epidermitis', 'Healthy', 'Sarcoptic Mange', 'Swine Pox']))
assert names == expected, f'Check class names and box IDs before training: {names}'

val_folder = 'valid' if (root / 'valid' / 'images').is_dir() else 'val'
cfg = {'path': str(root), 'train': 'train/images', 'val': f'{val_folder}/images',
       'test': 'test/images', 'names': names}
extensions = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'}
for split in ('train', 'val', 'test'):
    image_dir = root / cfg[split]
    label_dir = image_dir.parent / 'labels'
    assert image_dir.is_dir() and label_dir.is_dir(), f'Missing images/ or labels/ for {split}'
    images = {img.stem for img in image_dir.iterdir() if img.is_file() and img.suffix.lower() in extensions}
    assert images, f'No images in {split}'
    counts = Counter()
    for label in sorted(label_dir.glob('*.txt')):
        assert label.stem in images, f'Label has no matching image: {label}'
        for line in label.read_text().splitlines():
            if not line.strip():
                continue
            parts = line.split()
            assert len(parts) == 5, f'Expected a regular detection box: {label}: {line}'
            cls, *coords = parts
            x, y, w, h = map(float, coords)
            assert int(cls) in names and 0 <= x <= 1 and 0 <= y <= 1 and 0 < w <= 1 and 0 < h <= 1, (label, line)
            counts[int(cls)] += 1
    print(split, len(images), 'images', {name: counts[i] for i, name in names.items()})
    assert all(counts[i] for i in names), f'One or more classes are missing from {split}'

data_yaml = root / 'data.colab.yaml'
data_yaml.write_text(yaml.safe_dump(cfg, sort_keys=False))
```

This cell checks file layout and basic annotation structure. Review image and box overlays and do the group/duplicate checks in section 1 before treating the split as independent. If the export has no independent test split, create one before comparing models. The old notebook could fall back to using test as validation, which would invalidate an independent test score.

### Cell 3 — Train and save checkpoints

```python
from datetime import datetime, timezone
from shutil import copy2
from ultralytics import YOLO

run_name = 'dermaswine-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
run_root = Path('/content/drive/MyDrive/dermaswine/runs')
model = YOLO('yolov8s.pt')
model.train(
    data=str(data_yaml), epochs=100, imgsz=320, batch=16, patience=25,
    device=0, workers=2, cos_lr=True, optimizer='auto', seed=0,
    plots=True, project=str(run_root), name=run_name,
)
best_path = Path(model.trainer.best)
copy2(data_yaml, best_path.parent.parent / 'data.colab.yaml')
print('Best weights:', best_path)
```

Start with the previous size and pretrained YOLOv8s weights so the dataset change is easier to assess. For a quick setup check, run one epoch in its own run and then start the full run afresh. If GPU memory runs out, try batch 8, then 4, and record the change. For a second experiment, try `imgsz=640` with an export that retains higher-resolution source images. Compare on validation before choosing a candidate. `weights/last.pt` is for resuming the same run. If Colab resets, re-create the dataset at the path recorded in `args.yaml` before resuming. [Ultralytics training options and outputs](https://docs.ultralytics.com/modes/train)

### Cell 4 — Evaluate the candidate and checkout baseline on the same images

Upload the repo’s existing `best.pt` to Drive as `MyDrive/dermaswine/baseline-best.pt` before running the comparison. Use both checkpoints with identical evaluation settings and one test set. The older notebook numbers above are for its own dataset version. Scores from a different test set cannot establish improvement on their own.

```python
baseline = Path('/content/drive/MyDrive/dermaswine/baseline-best.pt')
assert baseline.is_file(), f'Upload the existing checkpoint to {baseline}'
for label, weights in [('baseline', baseline), ('candidate', best_path)]:
    detector = YOLO(str(weights))
    assert detector.task == 'detect' and detector.names == names
    result = detector.val(
        data=str(data_yaml), split='test', imgsz=320, batch=8, device=0,
        plots=True, project=str(best_path.parent.parent), name=f'test-{label}',
    )
    box = result.box
    p, r = float(box.mp), float(box.mr)
    print(label, dict(precision=p, recall=r, f1=2*p*r/max(p+r, 1e-12),
                      map50=float(box.map50), map50_95=float(box.map)))
    for row, cls in enumerate(box.ap_class_index):
        print(names[int(cls)], dict(precision=float(box.p[row]), recall=float(box.r[row]),
                                   f1=float(box.f1[row]), ap50=float(box.ap50[row]), ap50_95=float(box.ap[row])))
```

For a higher-resolution experiment, report a matched-size comparison and separately test the candidate at its intended serving size. Read the confusion matrix for Pox ↔ Mange mix-ups and diseased skin predicted as Healthy. Keep `best.pt`, `last.pt`, `args.yaml`, `results.csv`, training curves, both evaluation folders, the dataset version and YAML, and a short report of the threshold, image counts, class counts, and metrics. Measure median and tail inference latency on the target host. [Ultralytics validation and plots](https://docs.ultralytics.com/modes/val)

## 4. Check app behavior before replacing the served weights

| Component | What the current checkout does |
| --- | --- |
| [Expo inference client](src/services/YOLOService.js) | Uses `EXPO_PUBLIC_INFERENCE_URL` when set. Otherwise calls Gradio on the configured Space or the default `johnnysins123/DdermaAI`. Uses the highest confidence for each normalized class, then ranks classes by confidence. |
| [Gradio Space app](app.py) | Loads root `best.pt`, uses YOLO and NumPy, and returns an annotated image, a markdown verdict, and detection details. The app and Space both default to a confidence threshold of `0.50`; Expo’s `EXPO_PUBLIC_HF_THRESHOLD` is clamped to `0.20–0.95`. A second pass at `0.10` only supplies a low-confidence hint when no box was accepted. The current Space code leaves YOLO inference image size implicit. |
| [Optional FastAPI service](backend/main.py) | Loads `backend/models/best.pt` or `MODEL_PATH`. `GET /health` reports model-load status. `POST /predict` accepts a multipart `file` image up to 10 MiB and returns ranked classes and scores with normalized boxes when available. The YOLO call leaves confidence and image size implicit. |
| [App screening checks](src/services/sampleValidator.js) | Where image metadata is available, upload checks include a 160 px minimum short side, maximum aspect ratio `2.6`, and minimum file size 4,096 bytes. The capture flows reject scores below `0.55`. When an alternative is available, a top score below `0.78` with a lead under `0.14` is considered ambiguous. A serving threshold can filter alternatives before this check sees them. |

1. Deploy a candidate to a test Space using its `best.pt` and the model’s tested package versions, or point the optional FastAPI service at the checkpoint using `MODEL_PATH`. Record the serving revision, checkpoint hash, inference image size and threshold. Check the Space’s model diagnostics or FastAPI `/health` before testing photos.
2. Run reviewed, held-out phone photos through the actual app upload and camera paths. Check the displayed label, returned confidence and alternatives, boxes, annotation, and reject behavior. Include all four classes, hard Pox/Mange cases, poor-quality inputs, and non-pig images. Demo sample scores are not measurements of the new checkpoint.
3. Compare old and new results under the same search thresholds, using validation to tune any deployment threshold. Before release, confirm that improvements in overall mAP do not conceal worse disease recall or more false Healthy results. Save the old checkpoint and service revision for rollback. Keep the app’s output framed as preliminary screening for veterinary confirmation.

To start, bring the Roboflow ZIP, dataset version and split information, and the previous `best.pt` for comparison. Keep the new `best.pt`, the baseline and candidate results on the same test set, and the training settings when the run is done.
