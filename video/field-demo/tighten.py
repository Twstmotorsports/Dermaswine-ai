"""Remove narration gaps from the espresso edit while keeping the app actions in sync."""

from pathlib import Path
import json
import math
import subprocess
import sys
import wave


ROOT = Path(__file__).resolve().parent
EDIT = ROOT / 'edit-espresso'
FPS = 60
TRANSITION = 12
# Local scene frame ranges. Keep the first tap, the complete spoken line,
# and enough time for the last meaningful UI action in each scene.
CUTS = [(0, 440), (15, 401), (15, 430), (18, 475),
        (18, 561), (12, 465), (8, 446), (11, 414)]
STARTS = [0, 9, 19, 29, 39, 51, 61, 70]
EFFECTS = ['smoothleft', 'fade', 'smoothright', 'smoothup', 'fade', 'smoothleft', 'smoothdown']


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-hide_banner', '-y', '-v', 'error', *map(str, args)], check=True)


def verify_narration_track(plan, tracks, output):
    with wave.open(str(output), 'wb') as new:
        for i, (_, track, start, first, last) in enumerate(plan):
            with wave.open(str(tracks[track]), 'rb') as original:
                if i == 0:
                    new.setparams(original.getparams())
                assert original.getframerate() % FPS == 0
                samples = original.getframerate() // FPS
                original.setpos((start * FPS + first) * samples)
                new.writeframes(original.readframes((last - first) * samples))


def main():
    camera = '--with-camera' in sys.argv
    plan = [(i, 0, start, first, last) for i, (start, (first, last)) in enumerate(zip(STARTS, CUTS))]
    mixes = [EDIT / 'mix.wav']
    narration = [ROOT / 'audio/narration.wav']
    if camera:
        scenes = json.loads((ROOT / 'camera-scenes.json').read_text(encoding='utf-8'))
        timing = json.loads((ROOT / 'audio-camera/timings.json').read_text(encoding='utf-8'))
        clock = 0
        camera_plan = []
        for i, (scene, cue) in enumerate(zip(scenes, timing)):
            last = min(scene['duration'] * FPS, math.ceil((cue['end'] - clock + .12) * FPS))
            camera_plan.append((i + 8, 1, clock, 0, last))
            clock += scene['duration']
        plan[3:3] = camera_plan
        mixes.append(EDIT / 'camera-mix.wav')
        narration.append(ROOT / 'audio-camera/narration.wav')
    sources = [arg for shot, *_ in plan for arg in ('-threads','2','-i',EDIT / f'scene-{shot}.mp4')]
    audio_sources = [arg for mix in mixes for arg in ('-i', mix)]
    graph = []
    elapsed = 0
    previous = 'v0'
    for i, (_, track, section, first, last) in enumerate(plan):
        length = (last - first) / FPS
        is_final = i == len(plan) - 1
        video_end = last + (0 if is_final else TRANSITION)
        fade = f',fade=t=out:st={length - .68:.6f}:d=0.68' if is_final else ''
        graph.append(f'[{i}:v]trim=start_frame={first}:end_frame={video_end},settb=1/{FPS},setpts=PTS-STARTPTS{fade}[v{i}]')
        audio_start = section + first / FPS
        audio_end = section + last / FPS
        tail = .54 if is_final else .067
        graph.append(f'[{len(plan)+track}:a]atrim=start={audio_start:.6f}:end={audio_end:.6f},asetpts=PTS-STARTPTS,afade=t=in:d=0.035,afade=t=out:st={length-tail:.6f}:d={tail}[a{i}]')
        if i:
            joined = f'joined{i}'
            effect = EFFECTS[(i - 1) % len(EFFECTS)]
            graph.append(f'[{previous}][v{i}]xfade=transition={effect}:duration={TRANSITION / FPS}:offset={elapsed / FPS:.6f}[{joined}]')
            previous = joined
        elapsed += last - first
    assert elapsed <= 90 * FPS
    graph.append(''.join(f'[a{i}]' for i in range(len(plan))) + f'concat=n={len(plan)}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=8[audio]')
    suffix = 'Camera' if camera else 'Tight'
    ffmpeg(*sources, *audio_sources, '-filter_complex_threads','2', '-filter_complex',';'.join(graph),
           '-map', f'[{previous}]', '-map','[audio]', '-c:v','libx264','-preset','fast','-crf','19',
           '-pix_fmt','yuv420p','-threads','6','-profile:v','high','-level:v','4.2', '-r',FPS,
           '-c:a','aac','-ar','48000','-b:a','192k','-t',f'{elapsed / FPS:.6f}', '-movflags','+faststart',
           ROOT / f'DermaSwine_AI_Espresso_{suffix}_60fps.mp4')
    verify_narration_track(plan, narration, EDIT / f'{suffix.lower()}-narration.wav')
    print(f'Expected runtime {elapsed / FPS:.3f}s, {elapsed} frames', flush=True)


if __name__ == '__main__':
    main()
