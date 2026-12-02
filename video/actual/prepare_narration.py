"""Prepare conversational neural narration independently of screen capture."""
from pathlib import Path
import asyncio
import json
import hashlib
import subprocess
import sys
import wave
import argparse

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'voice-vendor'))
import edge_tts

parser=argparse.ArgumentParser()
parser.add_argument('--dynamic',action='store_true')
args=parser.parse_args()
SCENES=json.loads((ROOT/('dynamic.json' if args.dynamic else 'voiceover.json')).read_text(encoding='utf-8'))
if args.dynamic:
    clock=0
    for scene in SCENES:
        scene['start']=clock;clock+=scene['duration'];scene['end']=clock
PREFIX='dynamic-' if args.dynamic else ''
DURATION=SCENES[-1]['end']
AUDIO=ROOT/'audio'
OUT=ROOT/'out'
AUDIO.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)

async def main():
    assert SCENES[0]['start']==0 and DURATION>0
    assert all(a['end']==b['start'] for a,b in zip(SCENES,SCENES[1:]))
    rate=48000
    track=bytearray(round(DURATION*rate)*2)
    timing=[]
    for index,scene in enumerate(SCENES):
        mp3=AUDIO/f'{PREFIX}voice-{index:02d}.mp3'
        digest=hashlib.sha256(scene['voice'].encode()).hexdigest()
        stamp=AUDIO/f'{PREFIX}voice-{index:02d}.sha256'
        if not mp3.exists() or not stamp.exists() or stamp.read_text()!=digest:
            speech=edge_tts.Communicate(scene['voice'],voice='en-US-AriaNeural',rate='+0%',pitch='+0Hz',connect_timeout=15,receive_timeout=25)
            await speech.save(str(mp3))
            stamp.write_text(digest)
        wav=AUDIO/f'{PREFIX}voice-{index:02d}.wav'
        subprocess.run(['ffmpeg','-y','-v','error','-i',str(mp3),'-ar',str(rate),'-ac','1',str(wav)],check=True)
        with wave.open(str(wav),'rb') as f:
            assert f.getframerate()==rate and f.getsampwidth()==2 and f.getnchannels()==1
            data=f.readframes(f.getnframes())
        duration=len(data)/(rate*2)
        available=scene['end']-scene['start']-(.65 if args.dynamic else 1.1)
        if duration>available:
            # Keep the narration natural; report scenes needing a different edit.
            raise ValueError(f'Scene {index} speech is {duration:.2f}s, longer than the available {available:.2f}s. Shorten the script before rendering.')
        onset=.25 if args.dynamic else .5
        offset=round((scene['start']+onset)*rate)*2
        track[offset:offset+len(data)]=data
        timing.append({'scene':index,'voice':'en-US-AriaNeural','seconds':round(duration,3),'start':scene['start']+onset})
        print(f'Prepared scene {index:02d}: {duration:.2f}s',flush=True)
    combined=OUT/(PREFIX+'DermaSwine_natural_narration.wav')
    with wave.open(str(combined),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(track)
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(combined),'-af','loudnorm=I=-16:TP=-1:LRA=7','-c:a','libmp3lame','-b:a','192k',str(OUT/(PREFIX+'DermaSwine_natural_narration.mp3'))],check=True)
    (OUT/(PREFIX+'narration-timing.json')).write_text(json.dumps(timing,indent=2),encoding='utf-8')
    print(f'Prepared {DURATION}-second natural narration track.',flush=True)

if __name__=='__main__':
    asyncio.run(main())
