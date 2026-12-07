"""Restore johnnysins123/DdermaAI to the pre-V2 baseline (754ba5486c5bb3ce2ff4b6cb5dacb4d0398a2a26).

Creates a single reviewed commit via Hugging Face Hub API:
- Restores the exact 8 original files from the local backup (excluding .cache).
- Deletes only files introduced by the V2 deployment (dermaswine_core/, models/).
- Never force-pushes or rewrites repository history.
- Verifies original best.pt SHA-256 (15b6bc92...) before committing.

Usage:
    python scripts/rollback_hf_space.py --dry-run
    python scripts/rollback_hf_space.py --apply
"""

from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

from huggingface_hub import CommitOperationAdd, CommitOperationDelete, HfApi

REPO_ID = "johnnysins123/DdermaAI"
REPO_TYPE = "space"
EXPECTED_PRE_V2_SHA256 = "15b6bc92fa21b0e2f60cdfd7c3042742542700b12d161b529f49f8b6f95d7060"
DEFAULT_BACKUP_DIR = Path(r"C:\Users\g11ar\Downloads\DermaAI_PreV2_Backup")

ORIGINAL_FILES = (
    ".gitattributes",
    "app.py",
    "best.pt",
    "Derma_AI_YOLOv8_v3 (1).ipynb",
    "packages.txt",
    "README.md",
    "requirements.txt",
    "test_space.py",
)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description="Rollback HF Space to pre-V2 baseline.")
    parser.add_argument("--backup-dir", type=Path, default=DEFAULT_BACKUP_DIR)
    parser.add_argument("--apply", action="store_true", help="Actually create the rollback commit.")
    parser.add_argument("--dry-run", action="store_true", help="Print planned operations without modifying HF.")
    args = parser.parse_args()

    if not args.apply:
        args.dry_run = True

    backup_dir: Path = args.backup_dir
    best_pt = backup_dir / "best.pt"
    if not best_pt.is_file():
        raise SystemExit(f"Missing backup checkpoint: {best_pt}")
    actual_sha = sha256_file(best_pt)
    if actual_sha != EXPECTED_PRE_V2_SHA256:
        raise SystemExit(f"Backup best.pt SHA-256 mismatch: {actual_sha} != {EXPECTED_PRE_V2_SHA256}")

    operations = []
    for rel in ORIGINAL_FILES:
        src = backup_dir / rel
        if not src.is_file():
            raise SystemExit(f"Missing original file in backup: {src}")
        operations.append(CommitOperationAdd(path_in_repo=rel, path_or_fileobj=str(src)))

    api = HfApi()
    remote_files = api.list_repo_files(repo_id=REPO_ID, repo_type=REPO_TYPE)
    v2_only = [
        f for f in remote_files
        if f.startswith("dermaswine_core/") or f.startswith("models/")
    ]
    for rel in v2_only:
        operations.append(CommitOperationDelete(path_in_repo=rel))

    print(f"Target Space: {REPO_ID} (dry_run={args.dry_run})")
    print(f"Verified backup best.pt SHA-256: {actual_sha}")
    print(f"Restore operations ({len(ORIGINAL_FILES)} files): {list(ORIGINAL_FILES)}")
    print(f"Delete V2-only files ({len(v2_only)} files): {v2_only}")

    if args.dry_run:
        print("DRY RUN: no changes made on Hugging Face.")
        return

    commit = api.create_commit(
        repo_id=REPO_ID,
        repo_type=REPO_TYPE,
        operations=operations,
        commit_message="Rollback to pre-V2 baseline (754ba5486c5bb3ce2ff4b6cb5dacb4d0398a2a26)",
    )
    print("Rollback commit created:", commit.commit_url)


if __name__ == "__main__":
    main()
