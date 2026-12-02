"""Check duration, frame cadence, real app movement, key frames, and sound."""
from pathlib import Path
import json,re,subprocess,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
import numpy as np
from PIL import Image,ImageDraw,ImageFont
SCENES=json.loads((ROOT/'dynamic.json').read_text(encoding='utf-8'))
OUT=ROOT/'out';VIDEO=OUT/'DermaSwine_AI_Dynamic_Demo_59s.mp4'
def run(args):
    result=subprocess.run(args,capture_output=True,check=True)
    return result.stdout,result.stderr

raw,_=run(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(VIDEO)])
metadata=json.loads(raw)
v=next(s for s in metadata['streams'] if s['codec_type']=='video')
a=next(s for s in metadata['streams'] if s['codec_type']=='audio')
assert (v['width'],v['height'],v['avg_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'60/1',3540)
assert abs(float(metadata['format']['duration'])-59)<.05
assert a['channels']==2 and int(a['sample_rate'])==48000
assert any(s['codec_type']=='subtitle' for s in metadata['streams'])
_,error=run(['ffmpeg','-v','error','-i',str(VIDEO),'-map','0:v:0','-map','0:a:0','-f','null','-'])
assert not error.strip(),error
raw,_=run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=best_effort_timestamp_time','-of','json',str(VIDEO)])
times=np.array([float(f['best_effort_timestamp_time']) for f in json.loads(raw)['frames']])
assert len(times)==3540 and np.max(np.abs(np.diff(times)-1/60))<.00001
movement=[];start=0
contact=Image.new('RGB',(1920,700),'white')
for i,s in enumerate(SCENES):
    px=180 if s['side']=='left' else 1210
    raw,_=run(['ffmpeg','-v','error','-ss',str(start+.7),'-i',str(VIDEO),'-t',str(s['duration']-1),'-vf',f'crop=440:840:{px+44}:90,scale=240:450,fps=4','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
    frames=np.frombuffer(raw,np.uint8).reshape(-1,450,240,3)
    delta=np.abs(frames[1:].astype(np.float32)-frames[:-1].astype(np.float32)).mean(axis=(1,2,3))
    assert delta.max()>.6, (i,delta.max())
    hold=longest=0
    for value in delta:
        hold=hold+.25 if value<.25 else 0
        longest=max(longest,hold)
    assert longest<=3.5,(i,longest)
    movement.append({'chapter':i+1,'screen':s['screen'],'max_mean_change':round(float(delta.max()),3),'longest_near_static_hold_seconds':longest})
    file=OUT/f'dynamic-verified-{i:02d}.jpg'
    run(['ffmpeg','-y','-v','error','-ss',str(start+s['duration']*.5),'-i',str(VIDEO),'-frames:v','1',str(file)])
    contact.paste(Image.open(file).resize((480,270)),((i%4)*480,(i//4)*350))
    ImageDraw.Draw(contact).text(((i%4)*480+12,(i//4)*350+282),s['screen'],font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',21),fill='#166534')
    start+=s['duration']
    print(f'Checked dynamic chapter {i+1}/8',flush=True)
contact.save(OUT/'dynamic-verified-storyboard.jpg',quality=95)
run(['ffmpeg','-y','-v','error','-ss','2','-i',str(VIDEO),'-frames:v','1',str(OUT/'DermaSwine_Dynamic_Thumbnail.jpg')])
_,error=run(['ffmpeg','-hide_banner','-i',str(VIDEO),'-af','loudnorm=I=-16:TP=-1:LRA=7:print_format=json','-vn','-sn','-f','null','-'])
levels=json.loads(re.search(r'\{\s*"input_i".*?\}',error.decode(),re.S).group())
assert -19<float(levels['input_i'])<-13 and float(levels['input_tp'])<-.7
report={'file':str(VIDEO),'duration_seconds':59,'width':1920,'height':1080,'fps':60,'decoded_frames':3540,'frame_cadence':'constant 1/60 second','full_decode':'passed','moving_app_chapters':len(movement),'movement':movement,'loudness_lufs':levels['input_i'],'true_peak_dbtp':levels['input_tp'],'bytes':VIDEO.stat().st_size,'editing':'18 action segments, no slowed clips, 0.2 second transitions, no duplicate detail inset; 25 fps source recordings interpolated for the 60 fps edit.','disclosures':'Sample screening records and prerecorded reference camera feed are labeled.'}
(OUT/'dynamic-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
