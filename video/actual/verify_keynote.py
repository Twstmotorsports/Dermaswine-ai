"""Verify the keynote export, including real app movement at each layout position."""
from pathlib import Path
import json,re,subprocess,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
sys.path.insert(0,str(ROOT))
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from render_keynote import positions,DESIGN
OUT=ROOT/'out';VIDEO=OUT/'DermaSwine_AI_Keynote_Demo_3min.mp4'
def run(args):return subprocess.run(args,capture_output=True,check=True)
metadata=json.loads(run(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(VIDEO)]).stdout)
v=next(s for s in metadata['streams'] if s['codec_type']=='video')
a=next(s for s in metadata['streams'] if s['codec_type']=='audio')
assert (v['width'],v['height'],v['avg_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',5400)
assert abs(float(metadata['format']['duration'])-180)<.05
assert a['channels']==2 and int(a['sample_rate'])==48000
assert any(s['codec_type']=='subtitle' for s in metadata['streams'])
decode=run(['ffmpeg','-v','error','-i',str(VIDEO),'-map','0:v:0','-map','0:a:0','-f','null','-'])
assert not decode.stderr.strip(),decode.stderr
scenes=json.loads((ROOT/'voiceover.json').read_text(encoding='utf-8'))
motion=[]
for i,s in enumerate(scenes):
    px,_=positions(i)
    data=run(['ffmpeg','-v','error','-ss',str(s['start']+2),'-i',str(VIDEO),'-t',str(s['end']-s['start']-4),'-vf',f'crop=440:840:{px+44}:90,scale=240:450,fps=0.5','-pix_fmt','rgb24','-f','rawvideo','pipe:1']).stdout
    frames=np.frombuffer(data,np.uint8).reshape(-1,450,240,3)
    assert len(frames)>=2
    delta=np.abs(frames[1:].astype(np.float32)-frames[:-1].astype(np.float32))
    metric={'scene':i,'sampled_frames':len(frames),'max_mean_change':round(float(delta.mean(axis=(1,2,3)).max()),3),'max_changed_fraction':round(float((delta.mean(axis=3)>12).mean(axis=(1,2)).max()),4)}
    assert metric['max_mean_change']>.6 and metric['max_changed_fraction']>.01,metric
    motion.append(metric)
    print('Verified moving app in keynote scene',i+1,flush=True)
audio=run(['ffmpeg','-hide_banner','-i',str(VIDEO),'-af','loudnorm=I=-16:TP=-1:LRA=7:print_format=json','-vn','-sn','-f','null','-']).stderr.decode()
levels=json.loads(re.search(r'\{\s*"input_i".*?\}',audio,re.S).group())
assert -19<float(levels['input_i'])<-13 and float(levels['input_tp'])<-.7
contact=Image.new('RGB',(1920,1080),'white')
for i,s in enumerate(scenes):
    at=s['start']+(s['end']-s['start'])*.50
    file=OUT/f'keynote-verified-{i:02d}.jpg'
    run(['ffmpeg','-y','-v','error','-ss',str(at),'-i',str(VIDEO),'-frames:v','1',str(file)])
    contact.paste(Image.open(file).resize((480,270)),((i%4)*480,(i//4)*360))
    ImageDraw.Draw(contact).text(((i%4)*480+12,(i//4)*360+285),f'{i+1:02d} {s["screen"]}',font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',21),fill='#166534')
contact.save(OUT/'keynote-verified-storyboard.jpg',quality=95)
run(['ffmpeg','-y','-v','error','-ss','12','-i',str(VIDEO),'-frames:v','1',str(OUT/'DermaSwine_Keynote_Thumbnail.jpg')])
report={'file':str(VIDEO),'duration_seconds':float(metadata['format']['duration']),'width':1920,'height':1080,'fps':30,'decoded_frames':5400,'full_decode':'passed','moving_app_scenes':len(motion),'movement':motion,'design':'Single moving app window, animated headlines, floating device, light and dark keynote stages, dissolves; no duplicated detail inset.','loudness_lufs':levels['input_i'],'true_peak_dbtp':levels['input_tp'],'audio_sample_rate':48000,'audio_channels':2,'bytes':VIDEO.stat().st_size,'disclosures':'Sample screening records; prerecorded reference camera feed; actual app interactions.'}
(OUT/'keynote-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k!='movement'},indent=2))
