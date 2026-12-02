"""Render the camera chapters into the same phone stage as the espresso cut."""

from concurrent.futures import ThreadPoolExecutor
import json

from finish import ROOT, WORK, make_mix, phone_assets, render


def main():
    capture_folder = ROOT / 'capture-camera'
    audio_folder = ROOT / 'audio-camera'
    capture = json.loads((capture_folder / 'timeline.json').read_text(encoding='utf-8'))
    scenes = json.loads((ROOT / 'camera-scenes.json').read_text(encoding='utf-8'))
    timing = json.loads((audio_folder / 'timings.json').read_text(encoding='utf-8'))
    assert [item['id'] for item in scenes] == [item['id'] for item in capture['chapters']]

    starts = {}
    clock = 0
    for scene, cue in zip(scenes, timing):
        starts[scene['id']] = clock
        scene['timing'] = cue
        clock += scene['duration']
    make_mix([starts[event['scene']] + event['time'] for event in capture['events']],
             audio_folder / 'narration.wav', WORK / 'camera-mix.wav', starts.values())

    pad = phone_assets()
    with ThreadPoolExecutor(max_workers=2) as pool:
        jobs = [pool.submit(render, i + 8, scene, {**chapter, 'file': capture_folder / 'app.mp4'},
                            starts[scene['id']], pad, [])
                for i, (scene, chapter) in enumerate(zip(scenes, capture['chapters']))]
        for job in jobs:
            job.result()


if __name__ == '__main__':
    main()
