"""Copy the verified keynote export to the stable local delivery filenames."""
from pathlib import Path
import hashlib
import json
import shutil
import argparse

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'out'
DESTINATION = ROOT.parent / 'out'
parser=argparse.ArgumentParser()
parser.add_argument('--dynamic',action='store_true')
args=parser.parse_args()
report_name='dynamic-verification.json' if args.dynamic else 'keynote-verification.json'
report = json.loads((SOURCE / report_name).read_text(encoding='utf-8'))
assert report['full_decode'] == 'passed'
assert report['moving_app_chapters' if args.dynamic else 'moving_app_scenes'] == (8 if args.dynamic else 12)
assert report['duration_seconds'] == (59 if args.dynamic else 180)
master = SOURCE / ('DermaSwine_AI_Dynamic_Demo_59s.mp4' if args.dynamic else 'DermaSwine_AI_Keynote_Demo_3min.mp4')
assert master.stat().st_size == report['bytes']
previous = DESTINATION / 'DermaSwine_AI_Demo_3min.mp4'
archive = DESTINATION / 'DermaSwine_AI_Still_Capture_Draft_superseded.mp4'
if not args.dynamic and previous.exists() and not archive.exists():
    shutil.copy2(previous, archive)
files = {
    master.name: previous.name,
    'DermaSwine_AI_Keynote_Demo_share.mp4': 'DermaSwine_AI_Demo_3min_share.mp4',
    'DermaSwine_AI_Actual_Screens_3min.srt': 'DermaSwine_AI_Demo_3min.srt',
    'DermaSwine_Keynote_Thumbnail.jpg': 'DermaSwine_AI_Thumbnail.jpg',
    'keynote-verified-storyboard.jpg': 'storyboard-contact-sheet.jpg',
    'keynote-verification.json': 'verification.json',
}
if args.dynamic:
    files={
        master.name:master.name,
        'DermaSwine_AI_Dynamic_Demo_light.mp4':'DermaSwine_AI_Dynamic_Demo_light.mp4',
        'DermaSwine_AI_Dynamic_Demo.srt':'DermaSwine_AI_Dynamic_Demo.srt',
        'DermaSwine_Dynamic_Thumbnail.jpg':'DermaSwine_AI_Thumbnail.jpg',
        'dynamic-verified-storyboard.jpg':'storyboard-contact-sheet.jpg',
        report_name:'verification.json',
    }
for source, destination in files.items():
    shutil.copy2(SOURCE / source, DESTINATION / destination)
    assert hashlib.sha256((SOURCE / source).read_bytes()).digest() == hashlib.sha256((DESTINATION / destination).read_bytes()).digest()
    print(destination)
