"""Check that both source recordings and the finished app area actually change."""
from pathlib import Path
import argparse,json,re,subprocess,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
import numpy as np
from PIL import Image,ImageDraw,ImageFont
OUT=ROOT/'out';RAW=ROOT/'motion';VIDEO=OUT/'DermaSwine_AI_Moving_Demo_3min.mp4'
def run(args):return subprocess.run(args,capture_output=True,check=True)
def frames(file,crop,offset=0,duration=None):
    command=['ffmpeg','-v','error','-ss',str(offset),'-i',str(file)]
    if duration:command+=['-t',str(duration)]
    command+=['-vf',crop+',scale=240:450,fps=0.5','-pix_fmt','rgb24','-f','rawvideo','pipe:1']
    data=run(command).stdout
    assert len(data)%(240*450*3)==0
    return np.frombuffer(data,np.uint8).reshape(-1,450,240,3)
def motion(images):
    assert len(images)>=2
    difference=np.abs(images[1:].astype(np.float32)-images[:-1].astype(np.float32))
    return {'sampled_frames':len(images),'max_mean_pixel_change':round(float(difference.mean(axis=(1,2,3)).max()),3),'max_changed_pixel_fraction':round(float((difference.mean(axis=3)>12).mean(axis=(1,2)).max()),4)}
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--sources-only',action='store_true');args=parser.parse_args()
    manifest=json.loads((RAW/'manifest.json').read_text(encoding='utf-8'))
    proof=[]
    for record in manifest:
        raw=frames(record['file'],'crop=480:900:0:0',record['offset'],record['duration'])
        metric=motion(raw)
        assert metric['max_mean_pixel_change']>1 and metric['max_changed_pixel_fraction']>.02,(record['scene'],metric)
        proof.append({'scene':record['scene'],**metric,'source':record['file'],'interactions':len(record['events'])})
        print('Confirmed real source movement:',record['scene']+1,metric,flush=True)
    (OUT/'source-motion-proof.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
    if args.sources_only:return
    assert [r['scene'] for r in manifest]==list(range(12))
    metadata=json.loads(run(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(VIDEO)]).stdout)
    video=next(x for x in metadata['streams'] if x['codec_type']=='video')
    audio=next(x for x in metadata['streams'] if x['codec_type']=='audio')
    assert (video['width'],video['height'],video['avg_frame_rate'],int(video['nb_read_frames']))==(1920,1080,'30/1',5400)
    assert abs(float(metadata['format']['duration'])-180)<.05
    assert audio['channels']==2 and int(audio['sample_rate'])==48000
    assert any(x['codec_type']=='subtitle' for x in metadata['streams'])
    decoded=run(['ffmpeg','-v','error','-i',str(VIDEO),'-map','0:v:0','-map','0:a:0','-f','null','-'])
    assert not decoded.stderr.strip(),decoded.stderr
    actual=frames(VIDEO,'crop=528:990:1242:45')
    scenes=json.loads((ROOT/'voiceover.json').read_text(encoding='utf-8'))
    encoded=[]
    for i,scene in enumerate(scenes):
        # fps=0.5 samples the center of each two-second interval: 1, 3, 5, ...
        chosen=[image for k,image in enumerate(actual) if scene['start']+.5<1+k*2<scene['end']-.5]
        metric=motion(np.array(chosen))
        assert metric['max_mean_pixel_change']>.7 and metric['max_changed_pixel_fraction']>.015,(i,metric)
        encoded.append({'scene':i,**metric})
    levels=run(['ffmpeg','-hide_banner','-i',str(VIDEO),'-af','loudnorm=I=-16:TP=-1:LRA=7:print_format=json','-vn','-sn','-f','null','-']).stderr.decode()
    measure=json.loads(re.search(r'\{\s*"input_i".*?\}',levels,re.S).group())
    assert -19<float(measure['input_i'])<-13 and float(measure['input_tp'])<-.7
    contact=Image.new('RGB',(1920,1080),'white')
    for i,scene in enumerate(scenes):
        at=scene['start']+(scene['end']-scene['start'])*.55
        image=OUT/f'moving-verified-{i:02d}.jpg'
        run(['ffmpeg','-y','-v','error','-ss',str(at),'-i',str(VIDEO),'-frames:v','1',str(image)])
        contact.paste(Image.open(image).resize((480,270)),((i%4)*480,(i//4)*360))
        ImageDraw.Draw(contact).text(((i%4)*480+12,(i//4)*360+286),f'{i+1:02d} {scene["screen"]}',font=ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',21),fill='#166534')
    contact.save(OUT/'moving-verified-storyboard.jpg',quality=95)
    report={'file':str(VIDEO),'duration_seconds':180,'width':1920,'height':1080,'fps':30,'decoded_frames':5400,'full_decode':'passed','source_recording_scenes':len(proof),'moving_scenes_confirmed_in_encoded_app_area':len(encoded),'source_motion':proof,'encoded_motion':encoded,'loudness_lufs':measure['input_i'],'true_peak_dbtp':measure['input_tp'],'audio_channels':2,'audio_sample_rate':48000,'bytes':VIDEO.stat().st_size,'disclosures':'Staged screening records and prerecorded reference camera feed; real app interaction recordings, not still screenshots.'}
    (OUT/'motion-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps({k:v for k,v in report.items() if k not in ['source_motion','encoded_motion']},indent=2))
if __name__=='__main__':main()
