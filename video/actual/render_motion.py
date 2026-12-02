"""Edit real app recordings, including a moving close-up from the same footage."""
from pathlib import Path
import argparse,hashlib,json,subprocess,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
from PIL import Image,ImageDraw,ImageFont
RAW=ROOT/'motion';OUT=ROOT/'out';EDIT=RAW/'edit';EDIT.mkdir(exist_ok=True)
SCENES=json.loads((ROOT/'voiceover.json').read_text(encoding='utf-8'))
TITLES=[('A closer look','Notice a change. Take a closer look.'),('Meet DermaSwine AI','Screen, understand, and keep a record.'),('Register the farm and pig','Watch the actual forms being completed.'),('Review and give consent','Read the notice, then choose to continue.'),('Choose a clear photo','Select the animal and upload an image.'),('Review a sample result','Explore the class, confidence, and alternatives.'),('Read the guidance','Scroll through the reference information.'),('Return to the same pig','Review and update the animal record.'),('Reopen a saved screening','Scroll through history and open the result.'),('Explore the overview','Review the real dashboard and charts.'),('Use the camera controls','Pause, resume, and open history.'),('Screen. Understand. Track.','DermaSwine AI')]
CROP_Y=[.20,.26,.59,.48,.38,.33,.48,.60,.35,.45,.78,.22]
FONT=Path('C:/Windows/Fonts')
def font(size,bold=False):return ImageFont.truetype(str(FONT/('segoeuib.ttf' if bold else 'segoeui.ttf')),size)
def wrap(d,value,width,size,bold=False):
    rows=[];row=''
    for word in value.split():
        new=(row+' '+word).strip()
        if row and d.textlength(new,font=font(size,bold))>width:rows.append(row);row=word
        else:row=new
    return rows+[row]
def base(index):
    im=Image.new('RGB',(1920,1080),'#F8FAF7');d=ImageDraw.Draw(im)
    d.rectangle((1050,0,1920,1080),fill='#E8F2E9')
    d.text((112,68),'DermaSwine AI',font=font(34,True),fill='#166534')
    d.text((112,210),f'{index+1:02d} / 12   RECORDED APP INTERACTIONS',font=font(18,True),fill='#5F7266')
    y=260
    for row in wrap(d,TITLES[index][0],870,65,True):d.text((108,y),row,font=font(65,True),fill='#12301F');y+=80
    for row in wrap(d,TITLES[index][1],840,28):d.text((112,y+24),row,font=font(28),fill='#5F7266');y+=38
    d.text((112,514),'MOVING SCREEN DETAIL',font=font(17,True),fill='#5F7266')
    d.rounded_rectangle((102,545,962,875),radius=18,fill='#DBE9DD')
    d.rounded_rectangle((1230,33,1782,1047),radius=27,fill='#12301F')
    label='REAL APP RECORDING'
    if 4<=index<=9:label+='  ·  SAMPLE RECORDS'
    if index==10:label+='  ·  PRERECORDED REFERENCE FEED'
    d.text((112,892),label,font=font(17,True),fill='#166534')
    d.rectangle((112,1041,1808,1045),fill='#D5E4D8')
    d.rectangle((112,1041,112+round(1696*SCENES[index]['start']/180),1045),fill='#166534')
    path=EDIT/f'background-{index:02d}.png';im.save(path);return path
def run(args):return subprocess.run(args,check=True,capture_output=True,text=True)
def ass_stamp(t):
    cs=round(t*100);h,cs=divmod(cs,360000);m,cs=divmod(cs,6000);s,cs=divmod(cs,100)
    return f'{h}:{m:02d}:{s:02d}.{cs:02d}'
def make_ass(records):
    header='''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Segoe UI,27,&H001F3012,&H001F3012,&H00F7FAF8,&H00F7FAF8,0,0,0,0,100,100,0,0,1,0,0,7,112,990,930,1
Style: Tap,Segoe UI,62,&H005EC522,&H005EC522,&H005EC522,&H005EC522,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
    d=ImageDraw.Draw(Image.new('RGB',(1,1)));events=[]
    captions=json.loads((OUT/'captions.json').read_text(encoding='utf-8'))
    for cue in captions:
        rows=wrap(d,cue['text'],830,27)
        assert len(rows)<=3
        text='\\N'.join(rows)
        events.append(f'Dialogue: 0,{ass_stamp(cue["start"])},{ass_stamp(cue["end"])},Caption,,0,0,0,,{{\\pos(112,930)\\fad(80,100)}}'+text)
    for record in records:
        index=record['scene'];target=record['targetDuration'];factor=target/record['duration']
        for e in record['events']:
            if e['kind']!='tap':continue
            start=SCENES[index]['start']+e['time']*factor
            x=1242+e['x']*528/480;y=45+e['y']*990/900
            events.append(f'Dialogue: 1,{ass_stamp(start)},{ass_stamp(min(start+.5,SCENES[index]["end"]))},Tap,,0,0,0,,{{\\pos({x:.0f},{y:.0f})\\fad(30,380)}}○')
    (OUT/'motion-captions.ass').write_text(header+'\n'.join(events)+'\n',encoding='utf-8-sig')

def render(record):
    i=record['scene'];source=Path(record['file']);target=record['targetDuration']
    digest=hashlib.sha256(Path(__file__).read_bytes()+source.read_bytes()).hexdigest()
    video=EDIT/f'scene-{i:02d}.mp4';stamp=EDIT/f'scene-{i:02d}.sha256'
    if video.exists() and stamp.exists() and stamp.read_text()==digest:return video
    metadata=json.loads(run(['ffprobe','-v','error','-show_entries','format=duration','-of','json',str(source)]).stdout)
    available=min(record['duration'],float(metadata['format']['duration'])-record['offset']-.02)
    assert available>target*.9,(i,available,target)
    factor=target/available
    bg=base(i);cy=round(CROP_Y[i]*900/2)*2
    graph=(f'[1:v]crop=480:900:0:0,trim=duration={available:.6f},setpts=(PTS-STARTPTS)*{factor:.8f},split=2[full][crop];'
           '[full]scale=528:990:flags=lanczos[main];'
           f'[crop]crop=442:164:18:{cy},scale=840:310:flags=lanczos[detail];'
           '[0:v][main]overlay=1242:45:shortest=1[base];'
           f'[base][detail]overlay=112:555:shortest=1,fps=30,tpad=stop_mode=clone:stop_duration=0.2,trim=duration={target},fade=t=in:st=0:d=0.2,fade=t=out:st={target-.2}:d=0.2[v]')
    command=['ffmpeg','-y','-v','error','-loop','1','-framerate','30','-i',str(bg),'-ss',str(record['offset']),'-i',str(source),'-filter_complex',graph,'-map','[v]','-an','-frames:v',str(target*30),'-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p',str(video)]
    result=subprocess.run(command,capture_output=True,text=True)
    if result.returncode:raise RuntimeError(result.stderr)
    stamp.write_text(digest)
    print(f'Edited moving scene {i+1}/12',flush=True)
    return video

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--partial',action='store_true');args=parser.parse_args()
    records=json.loads((RAW/'manifest.json').read_text(encoding='utf-8'))
    files=[render(record) for record in records]
    if args.partial:return
    assert [r['scene'] for r in records]==list(range(12))
    assert sum(r['targetDuration'] for r in records)==180
    make_ass(records)
    # ffconcat paths are relative and generated only from the twelve known local clips.
    (EDIT/'concat.txt').write_text(''.join(f"file 'scene-{i:02d}.mp4'\n" for i in range(12)),encoding='utf-8')
    silent=OUT/'motion-silent.mp4'
    run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',str(EDIT/'concat.txt'),'-c','copy',str(silent)])
    final=OUT/'DermaSwine_AI_Moving_Demo_3min.mp4'
    # ASS path is relative to cwd to avoid Windows drive-colon escaping in filters.
    ass='video/actual/out/motion-captions.ass'
    run(['ffmpeg','-y','-v','error','-i',str(silent),'-i',str(OUT/'natural-mix.wav'),'-i',str(OUT/'DermaSwine_AI_Actual_Screens_3min.srt'),'-vf',f'ass={ass}','-map','0:v:0','-map','1:a:0','-map','2:0','-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-af','loudnorm=I=-16:TP=-1:LRA=7','-ar','48000','-ac','2','-c:s','mov_text','-metadata','title=DermaSwine AI | Moving App Demo','-metadata','comment=Real app interaction recordings: typing, scrolling, navigation and camera controls. Sample records and prerecorded camera feed are disclosed.','-metadata:s:s:0','language=eng','-t','180','-movflags','+faststart',str(final)])
    print('Rendered moving app video:',final,flush=True)

if __name__=='__main__':main()
