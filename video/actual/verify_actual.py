from pathlib import Path
import json,re,subprocess,sys
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'out'
VIDEO=OUT/'DermaSwine_AI_Actual_Screens_3min.mp4'
def run(args):return subprocess.run(args,capture_output=True,text=True,check=True)
metadata=json.loads(run(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(VIDEO)]).stdout)
video=next(x for x in metadata['streams'] if x['codec_type']=='video')
audio=next(x for x in metadata['streams'] if x['codec_type']=='audio')
subtitle=next(x for x in metadata['streams'] if x['codec_type']=='subtitle')
assert (video['width'],video['height'])==(1920,1080)
assert video['avg_frame_rate']=='30/1' and int(video['nb_read_frames'])==5400
assert abs(float(metadata['format']['duration'])-180)<.05
assert int(audio['sample_rate'])==48000 and audio['channels']==2
assert subtitle['codec_name']=='mov_text'
decoded=run(['ffmpeg','-v','error','-i',str(VIDEO),'-map','0:v:0','-map','0:a:0','-f','null','-'])
assert not decoded.stderr.strip(),decoded.stderr
levels=run(['ffmpeg','-hide_banner','-i',str(VIDEO),'-af','loudnorm=I=-16:TP=-1:LRA=7:print_format=json','-vn','-sn','-f','null','-']).stderr
measured=json.loads(re.search(r'\{\s*"input_i".*?\}',levels,re.S).group())
assert -19<float(measured['input_i'])<-13
assert float(measured['input_tp'])<=-.7
sys.path.insert(0,str(ROOT.parent/'vendor'))
from PIL import Image,ImageDraw,ImageFont
scenes=json.loads((ROOT/'voiceover.json').read_text(encoding='utf-8'))
contact=Image.new('RGB',(1920,1080),'white')
for i,scene in enumerate(scenes):
    at=scene['start']+(scene['end']-scene['start'])*.65
    target=OUT/f'verified-{i:02d}.jpg'
    run(['ffmpeg','-y','-v','error','-ss',str(at),'-i',str(VIDEO),'-frames:v','1',str(target)])
    contact.paste(Image.open(target).resize((480,270)),((i%4)*480,(i//4)*360))
    ImageDraw.Draw(contact).text(((i%4)*480+12,(i//4)*360+286),f'{i+1:02d} {scene["screen"]}',font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',21),fill='#166534')
contact.save(OUT/'verified-actual-storyboard.jpg',quality=95)
provenance=json.loads((OUT/'capture-provenance.json').read_text(encoding='utf-8'))
assert len(provenance)>=18
report={'file':str(VIDEO),'duration_seconds':float(metadata['format']['duration']),'width':video['width'],'height':video['height'],'fps':video['avg_frame_rate'],'decoded_frames':int(video['nb_read_frames']),'full_decode':'passed','sample_rate':int(audio['sample_rate']),'audio_channels':audio['channels'],'loudness_lufs':measured['input_i'],'true_peak_dbtp':measured['input_tp'],'subtitle_stream':subtitle['codec_name'],'captured_screen_states':len(provenance),'bytes':VIDEO.stat().st_size,'provenance':'Actual unmodified app screenshots. Staged local screening records and prerecorded reference camera feed are disclosed.'}
(OUT/'verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
