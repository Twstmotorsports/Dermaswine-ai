"""Render the scripted male narration, preserving the timing of each beat."""
import asyncio
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'voice-vendor'))
import edge_tts

VOICE = 'en-US-AndrewNeural'
RATE = 48000
CAMERA = '--camera' in sys.argv
SCENES = json.loads((ROOT / ('camera-scenes.json' if CAMERA else 'scenes.json')).read_text(encoding='utf-8'))
AUDIO = ROOT / ('audio-camera' if CAMERA else 'audio')
AUDIO.mkdir(exist_ok=True)


async def narrate(scene):
    digest = hashlib.sha256((VOICE + scene['line']).encode()).hexdigest()[:12]
    source = AUDIO / f"{scene['id']}-{digest}.mp3"
    if not source.exists() or not source.stat().st_size:
        tts = edge_tts.Communicate(scene['line'], VOICE, connect_timeout=15, receive_timeout=25)
        try:
            await tts.save(str(source))
        except Exception:
            source.unlink(missing_ok=True)
            raise
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(source), '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'])
    return pcm


async def main():
    duration = sum(s['duration'] for s in SCENES)
    master = bytearray(duration * RATE * 2)
    timing = []
    clock = 0
    recordings = await asyncio.gather(*(narrate(scene) for scene in SCENES))
    for scene, pcm in zip(SCENES, recordings):
        seconds = len(pcm) / (RATE * 2)
        start = clock + scene['cue']
        print(f"{scene['id']} {seconds:.2f}s / {scene['duration']}s", flush=True)
        if start + seconds > clock + scene['duration']:
            raise ValueError(f"The {scene['id']} narration exceeds its scene")
        offset = round(start * RATE) * 2
        master[offset:offset + len(pcm)] = pcm
        timing.append({'id': scene['id'], 'start': start, 'end': start + seconds, 'text': scene['line']})
        clock += scene['duration']
    with wave.open(str(AUDIO / 'narration.wav'), 'wb') as wav:
        wav.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        wav.writeframes(master)
    (AUDIO / 'timings.json').write_text(json.dumps(timing, indent=2), encoding='utf-8')


if __name__ == '__main__':
    asyncio.run(main())
