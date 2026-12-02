from pathlib import Path
import json
import sys
import wave
import argparse
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
import numpy as np
OUT=ROOT/'out'
parser=argparse.ArgumentParser()
parser.add_argument('--dynamic',action='store_true')
args=parser.parse_args()
PREFIX='dynamic-' if args.dynamic else ''
scenes=json.loads((ROOT/('dynamic.json' if args.dynamic else 'voiceover.json')).read_text(encoding='utf-8'))
if args.dynamic:
    clock=0
    for scene in scenes:
        scene['start']=clock;clock+=scene['duration'];scene['end']=clock
DURATION=scenes[-1]['end']
rate=48000
with wave.open(str(OUT/(PREFIX+'DermaSwine_natural_narration.wav')),'rb') as f:
    assert f.getframerate()==rate and f.getnchannels()==1 and f.getsampwidth()==2
    voice=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').astype(np.float32)/32768
assert len(voice)==DURATION*rate
music=np.zeros_like(voice)
chords=[(130.813,164.814,195.998),(110,130.813,164.814),(87.307,130.813,174.614),(97.999,146.832,195.998)]
for k in range((DURATION+11)//12):
    start=k*12*rate;end=min(len(voice),(k+1)*12*rate)
    t=np.arange(end-start,dtype=np.float32)/rate
    envelope=np.minimum(1,t/2.5)*np.minimum(1,((end-start)/rate-t)/2.5)
    for j,hz in enumerate(chords[k%4]):
        music[start:end]+=.004*envelope*np.sin(2*np.pi*hz*t+j*.9)
        music[start:end]+=.001*envelope*np.sin(2*np.pi*hz*2*t)
if args.dynamic:
    rng=np.random.default_rng(42)
    t=np.arange(round(.35*rate),dtype=np.float32)/rate
    for beat in range(DURATION*2):
        start=round(beat*.5*rate);end=min(len(music),start+len(t));bt=t[:end-start]
        root=chords[(beat//8)%4][beat%3]*2
        pulse=.011*np.sin(2*np.pi*root*bt)*np.exp(-bt*14)
        pulse+=.025*np.sin(2*np.pi*(52*bt+1.4*(1-np.exp(-25*bt))))*np.exp(-bt*24)
        pulse+=.0025*rng.normal(size=len(bt))*np.exp(-bt*70)
        music[start:end]+=pulse
timeline=np.arange(len(voice),dtype=np.float32)/rate
fade=np.minimum(1,timeline/(.4 if args.dynamic else 3))*np.minimum(1,(DURATION-timeline)/(1.2 if args.dynamic else 4))
stereo=np.stack((voice+music*fade,voice+np.roll(music,200)*fade),axis=1)
with wave.open(str(OUT/(PREFIX+'natural-mix.wav')),'wb') as f:
    f.setnchannels(2);f.setsampwidth(2);f.setframerate(rate)
    f.writeframes((np.clip(stereo,-.98,.98)*32767).astype('<i2').tobytes())
timing=json.loads((OUT/(PREFIX+'narration-timing.json')).read_text(encoding='utf-8'))
captions=[]
for s,clock in zip(scenes,timing):
    chunks=[];words=[]
    for word in s['voice'].split():
        words.append(word)
        if len(' '.join(words))>63 or (len(words)>6 and word.endswith(('.', '?', ':'))):chunks.append(' '.join(words));words=[]
    if words:chunks.append(' '.join(words))
    total=sum(len(x) for x in chunks);start=clock['start']
    for chunk in chunks:
        end=start+clock['seconds']*len(chunk)/total
        captions.append({'start':start,'end':end,'text':chunk});start=end
def stamp(value):
    ms=round(value*1000);h,ms=divmod(ms,3600000);m,ms=divmod(ms,60000);s,ms=divmod(ms,1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'
assert all(0<=x['start']<x['end']<=DURATION for x in captions)
(OUT/(PREFIX+'captions.json')).write_text(json.dumps(captions,indent=2),encoding='utf-8')
subtitle='DermaSwine_AI_Dynamic_Demo.srt' if args.dynamic else 'DermaSwine_AI_Actual_Screens_3min.srt'
(OUT/subtitle).write_text('\n\n'.join(f'{i+1}\n{stamp(x["start"])} --> {stamp(x["end"])}\n{x["text"]}' for i,x in enumerate(captions))+'\n',encoding='utf-8')
print(f'Prepared original score and {len(captions)} subtitle cues for {DURATION} seconds.')
