"""Verify the encoded delivery file, not just the source timeline."""
from pathlib import Path
import json
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
VIDEO=ROOT/'out/DermaSwine_AI_Demo_3min.mp4'

def run(args):
    return subprocess.run(args,check=True,capture_output=True,text=True).stdout

metadata=json.loads(run(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(VIDEO)]))
v=next(s for s in metadata['streams'] if s['codec_type']=='video')
a=next(s for s in metadata['streams'] if s['codec_type']=='audio')
sub=next(s for s in metadata['streams'] if s['codec_type']=='subtitle')
assert (v['width'],v['height'])==(1920,1080)
assert v['codec_name']=='h264' and v['pix_fmt']=='yuv420p'
assert v['avg_frame_rate']=='30/1'
assert int(v['nb_read_frames'])==5400
assert abs(float(metadata['format']['duration'])-180)<.05
assert a['codec_name']=='aac' and int(a['sample_rate'])==48000 and a['channels']==2
assert sub['codec_name']=='mov_text'

decode=subprocess.run(['ffmpeg','-v','error','-i',str(VIDEO),'-map','0:v:0','-map','0:a:0','-f','null','-'],capture_output=True,text=True)
assert decode.returncode==0 and not decode.stderr.strip(),decode.stderr
levels=subprocess.run(['ffmpeg','-hide_banner','-i',str(VIDEO),'-af','loudnorm=I=-16:TP=-1:LRA=7:print_format=json','-vn','-sn','-f','null','-'],capture_output=True,text=True,check=True)
match=re.search(r'\{\s*"input_i".*?\}',levels.stderr,re.S)
assert match,levels.stderr[-1000:]
audio=json.loads(match.group())
assert -19<float(audio['input_i'])<-13,audio
assert float(audio['input_tp'])<=-.7,audio

sys.path.insert(0,str(ROOT/'vendor'))
from PIL import Image,ImageDraw,ImageFont
scenes=json.loads((ROOT/'scenes.json').read_text(encoding='utf-8'))
contact=Image.new('RGB',(1920,1080),'#FFFFFF')
keyframes=[]
for i,s in enumerate(scenes):
    t=s['start']+(s['end']-s['start'])*.68
    target=ROOT/'frames'/f'encoded-{i:02d}.png'
    run(['ffmpeg','-y','-v','error','-ss',str(t),'-i',str(VIDEO),'-frames:v','1',str(target)])
    img=Image.open(target)
    assert img.size==(1920,1080)
    contact.paste(img.resize((480,270)),((i%4)*480,(i//4)*360))
    ImageDraw.Draw(contact).text(((i%4)*480+16,(i//4)*360+286),f'{i+1:02d}  {s["chapter"]}',font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',21),fill='#166534')
    keyframes.append({'seconds':round(t,2),'path':str(target)})
contact.save(ROOT/'out/encoded-contact-sheet.jpg',quality=95)

captions=json.loads((ROOT/'out/captions.json').read_text(encoding='utf-8'))
assert len(captions)>20 and all(0<=c['start']<c['end']<=180 for c in captions)
assert all(x['end']<=y['start']+.001 for x,y in zip(captions,captions[1:]))
report={'file':str(VIDEO),'duration_seconds':float(metadata['format']['duration']),'width':v['width'],'height':v['height'],'fps':v['avg_frame_rate'],'decoded_video_frames':int(v['nb_read_frames']),'video_codec':v['codec_name'],'audio_codec':a['codec_name'],'sample_rate':a['sample_rate'],'audio_channels':a['channels'],'audio_measured':audio,'subtitle_cues':len(captions),'subtitle_stream':sub['codec_name'],'full_decode':'passed','bytes':VIDEO.stat().st_size,'keyframes':keyframes,'disclosure':'Source-based animation with reconstructed UI and illustrative data. No live inference, camera session, or cloud sync is demonstrated.'}
(ROOT/'out/verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k not in ['keyframes','file']},indent=2))
