"""A single-device keynote edit of the actual app interaction recordings."""
from pathlib import Path
import argparse,hashlib,json,math,subprocess,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
RAW=ROOT/'motion';OUT=ROOT/'out';EDIT=RAW/'keynote';EDIT.mkdir(exist_ok=True)
SCENES=json.loads((ROOT/'voiceover.json').read_text(encoding='utf-8'))
FONT=Path('C:/Windows/Fonts')
DESIGN=[
 {'title':['A closer','look.'],'sub':'A clearer next step for swine skin screening.','dark':True,'side':'right','size':124,'y':260},
 {'title':['Meet','DermaSwine AI.'],'sub':'Screen. Understand. Keep a record.','dark':False,'side':'left','size':96,'y':275},
 {'title':['Every pig.','A clear record.'],'sub':'Give each screening its context.','dark':True,'side':'right','size':108,'y':260},
 {'title':["You’re",'in control.'],'sub':'Review the notice. Choose to continue.','dark':False,'side':'right','size':120,'y':260},
 {'title':['Choose.','Upload.','Review.'],'sub':'One connected screening workflow.','dark':True,'side':'right','size':112,'y':215},
 {'title':['Insight.','With context.'],'sub':'Review a sample result in the actual app.','dark':True,'side':'left','size':114,'y':265},
 {'title':['Understand','the next step.'],'sub':'Reference guidance for the next conversation.','dark':False,'side':'right','size':104,'y':265},
 {'title':['One pig.','One history.'],'sub':'Keep the animal and its records connected.','dark':True,'side':'left','size':118,'y':260},
 {'title':['Pick up','where you','left off.'],'sub':'Open the details whenever you need them.','dark':False,'side':'right','size':110,'y':215},
 {'title':['See the','bigger picture.'],'sub':'A clear overview of your saved screenings.','dark':True,'side':'left','size':108,'y':260},
 {'title':['A different','point of view.'],'sub':'The actual camera. Controls that respond.','dark':True,'side':'left','size':108,'y':260},
 {'title':['Screen.','Understand.','Track.'],'sub':'DermaSwine AI','dark':False,'side':'right','size':116,'y':205},
]
def font(size,bold=False):return ImageFont.truetype(str(FONT/('segoeuib.ttf' if bold else 'segoeui.ttf')),size)
def wrap(value,width,size,bold=False):
    d=ImageDraw.Draw(Image.new('RGB',(1,1)));rows=[];row=''
    for word in value.split():
        new=(row+' '+word).strip()
        if row and d.textlength(new,font=font(size,bold))>width:rows.append(row);row=word
        else:row=new
    return rows+[row]
def ass_color(value):
    value=value.lstrip('#');return '&H00'+value[4:6]+value[2:4]+value[0:2]
def stamp(t):
    cs=round(t*100);h,cs=divmod(cs,360000);m,cs=divmod(cs,6000);s,cs=divmod(cs,100)
    return f'{h}:{m:02d}:{s:02d}.{cs:02d}'
def run(args):return subprocess.run(args,check=True,capture_output=True,text=True)
def positions(i):
    left=DESIGN[i]['side']=='left'
    return (180 if left else 1210),(840 if left else 120)
def assets(i):
    spec=DESIGN[i];px,tx=positions(i)
    x=np.arange(1920,dtype=np.float32)[None,:];y=np.arange(1080,dtype=np.float32)[:,None]
    glow=np.exp(-(((x-(px+264))/710)**2+((y-550)/690)**2))[...,None]
    if spec['dark']:
        a=np.array([5,10,8],np.float32);b=np.array([12,43,25],np.float32)
        pixels=a+glow*b
    else:
        a=np.array([248,250,247],np.float32);b=np.array([18,2,11],np.float32)
        pixels=a-glow*b
    im=Image.fromarray(np.clip(pixels,0,255).astype('uint8'));d=ImageDraw.Draw(im)
    ink='#F4F8F5' if spec['dark'] else '#122A1D'
    muted='#A7B7AB' if spec['dark'] else '#69796C'
    d.text((tx,66),'DermaSwine AI',font=font(28,True),fill=ink)
    # Diffuse physical shadow below a single floating app window.
    shadow=Image.new('RGBA',im.size);sd=ImageDraw.Draw(shadow)
    sd.ellipse((px-65,1007,px+595,1091),fill=(0,0,0,130 if spec['dark'] else 28))
    shadow=shadow.filter(ImageFilter.GaussianBlur(24));im=Image.alpha_composite(im.convert('RGBA'),shadow).convert('RGB')
    bg=EDIT/f'background-{i:02d}.png';im.save(bg)
    frame=Image.new('RGBA',(568,1030));fd=ImageDraw.Draw(frame)
    fd.rounded_rectangle((0,0,567,1029),radius=49,fill='#111814',outline='#5D7564' if spec['dark'] else '#8B9C8E',width=2)
    fd.rounded_rectangle((8,8,559,1021),radius=42,outline='#24392B',width=2)
    body=EDIT/f'device-{i:02d}.png';frame.save(body)
    mask=Image.new('L',(528,990));md=ImageDraw.Draw(mask);md.rounded_rectangle((0,0,527,989),radius=24,fill=255)
    maskpath=EDIT/f'screen-mask-{i:02d}.png';mask.save(maskpath)
    return bg,body,maskpath
def subtitles(i,record,factor,target):
    spec=DESIGN[i];px,tx=positions(i)
    ink='#F4F8F5' if spec['dark'] else '#112D1D'
    accent='#65E393' if spec['dark'] else '#188442'
    muted='#AFC1B4' if spec['dark'] else '#64796B'
    header=f'''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,Segoe UI,{spec['size']},{ass_color(ink)},{ass_color(ink)},{ass_color(ink)},{ass_color(ink)},-1,0,0,0,100,100,-2,0,1,0,0,7,0,0,0,1
Style: Body,Segoe UI,30,{ass_color(muted)},{ass_color(muted)},{ass_color(muted)},{ass_color(muted)},0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Caption,Segoe UI,25,{ass_color(muted)},{ass_color(muted)},{ass_color(muted)},{ass_color(muted)},0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Tap,Segoe UI,60,&H0065E393,&H0065E393,&H0065E393,&H0065E393,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
    events=[]
    for line,text in enumerate(spec['title']):
        begin=.15+line*.13;y=spec['y']+line*spec['size']*1.10
        color=accent if line==len(spec['title'])-1 else ink
        events.append(f'Dialogue: 0,{stamp(begin)},{stamp(target)},Title,,0,0,0,,{{\\move({tx},{y+28:.0f},{tx},{y:.0f},0,650)\\fad(420,300)\\1c{ass_color(color)}}}'+text)
    by=spec['y']+len(spec['title'])*spec['size']*1.10+42
    for line,text in enumerate(wrap(spec['sub'],870,30)):
        events.append(f'Dialogue: 0,{stamp(.65)},{stamp(target)},Body,,0,0,0,,{{\\pos({tx},{by+line*42:.0f})\\fad(500,250)}}'+text)
    label=''
    if 4<=i<=9:label='SAMPLE SCREENING RECORDS'
    if i==10:label='PRERECORDED REFERENCE CAMERA FEED'
    if label:events.append(f'Dialogue: 0,0:00:00.50,{stamp(target)},Caption,,0,0,0,,{{\\pos({tx},857)\\fs16\\fad(300,200)}}'+label)
    if i==11:events.append(f'Dialogue: 0,0:00:01.00,{stamp(target)},Body,,0,0,0,,{{\\pos({tx},760)\\fs23\\fad(500,200)}}Confirm findings with a licensed veterinarian.')
    for cue in json.loads((OUT/'captions.json').read_text(encoding='utf-8')):
        start=max(0,cue['start']-SCENES[i]['start']);end=min(target,cue['end']-SCENES[i]['start'])
        if end<=start:continue
        text='\\N'.join(wrap(cue['text'],850,25));assert text.count('\\N')<=2
        events.append(f'Dialogue: 0,{stamp(start)},{stamp(end)},Caption,,0,0,0,,{{\\pos({tx},929)\\fad(80,100)}}'+text)
    for e in record['events']:
        if e['kind']!='tap':continue
        time=e['time']*factor
        entry=90*max(0,1-time/.9)**3
        floaty=6*math.sin(time*.55)+24*max(0,1-time/.9)**3
        cx=px+entry+e['x']*528/480;cy=45+floaty+e['y']*990/900
        events.append(f'Dialogue: 2,{stamp(time)},{stamp(min(target,time+.45))},Tap,,0,0,0,,{{\\pos({cx:.0f},{cy:.0f})\\fad(30,350)}}○')
    file=EDIT/f'scene-{i:02d}.ass';file.write_text(header+'\n'.join(events)+'\n',encoding='utf-8-sig');return file
def render(record):
    i=record['scene'];source=Path(record['file']);target=record['targetDuration']
    digest=hashlib.sha256(Path(__file__).read_bytes()+source.read_bytes()).hexdigest()
    output=EDIT/f'scene-{i:02d}.mp4';cache=EDIT/f'scene-{i:02d}.sha256'
    if output.exists() and cache.exists() and cache.read_text()==digest:return output
    meta=json.loads(run(['ffprobe','-v','error','-show_entries','format=duration','-of','json',str(source)]).stdout)
    available=min(record['duration'],float(meta['format']['duration'])-record['offset']-.02)
    factor=target/available;assert available>target*.9
    bg,body,mask=assets(i);subtitles(i,record,factor,target)
    px,tx=positions(i);length=target+(.4 if i<11 else 0)
    ex=f'{px}+90*pow(max(0,1-t/0.9),3)';ey='45+6*sin(t*0.55)+24*pow(max(0,1-t/0.9),3)'
    ass=f'video/actual/motion/keynote/scene-{i:02d}.ass'
    graph=(f'[1:v]crop=480:900:0:0,trim=duration={available:.6f},setpts=(PTS-STARTPTS)*{factor:.8f},scale=528:990:flags=lanczos,format=rgb24,fps=30,tpad=stop_mode=clone:stop_duration=0.6[ui];'
           '[ui][3:v]alphamerge[screen];'
           f'[0:v][2:v]overlay=x=\'{ex}-20\':y=\'{ey}-20\':shortest=1[device];'
           f'[device][screen]overlay=x=\'{ex}\':y=\'{ey}\':shortest=1,ass={ass},fps=30,trim=duration={length}[v]')
    cmd=['ffmpeg','-y','-v','error','-loop','1','-framerate','30','-i',str(bg),'-ss',str(record['offset']),'-i',str(source),'-loop','1','-framerate','30','-i',str(body),'-loop','1','-framerate','30','-i',str(mask),'-filter_complex_threads','2','-filter_complex',graph,'-map','[v]','-an','-frames:v',str(round(length*30)),'-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p',str(output)]
    result=subprocess.run(cmd,capture_output=True,text=True)
    if result.returncode:raise RuntimeError(result.stderr)
    cache.write_text(digest);print(f'Rendered keynote scene {i+1}/12',flush=True);return output
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');args=parser.parse_args()
    records=json.loads((RAW/'manifest.json').read_text(encoding='utf-8'))
    assert [r['scene'] for r in records]==list(range(12))
    chosen=[records[i] for i in (0,1,5,8)] if args.preview else records
    files=[render(r) for r in chosen]
    if args.preview:
        contact=Image.new('RGB',(1920,1080))
        for j,(r,file) in enumerate(zip(chosen,files)):
            image=EDIT/f'preview-{r["scene"]:02d}.jpg'
            run(['ffmpeg','-y','-v','error','-ss','3','-i',str(file),'-frames:v','1',str(image)])
            contact.paste(Image.open(image).resize((960,540)),((j%2)*960,(j//2)*540))
        contact.save(OUT/'keynote-preview.jpg',quality=95);return
    graph=';'.join(f'[{i}:v]settb=AVTB,setpts=PTS-STARTPTS[v{i}]' for i in range(12))+';'
    previous='v0'
    for i in range(1,12):
        graph+=f'[{previous}][v{i}]xfade=transition=fade:duration=0.4:offset={SCENES[i]["start"]}[x{i}]'+(';' if i<11 else '')
        previous=f'x{i}'
    final=OUT/'DermaSwine_AI_Keynote_Demo_3min.mp4'
    cmd=['ffmpeg','-y','-v','error']
    for file in files:cmd+=['-i',str(file)]
    cmd+=['-i',str(OUT/'natural-mix.wav'),'-i',str(OUT/'DermaSwine_AI_Actual_Screens_3min.srt'),'-filter_complex_threads','2','-filter_complex',graph,'-map',f'[{previous}]','-map','12:a:0','-map','13:0','-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p','-r','30','-frames:v','5400','-c:a','aac','-b:a','192k','-af','loudnorm=I=-16:TP=-1:LRA=7','-ar','48000','-ac','2','-c:s','mov_text','-metadata','title=DermaSwine AI | Keynote Demo','-metadata','comment=One actual app interaction recording per scene, cinematic keynote design, no duplicated screen-detail inset. Sample records and reference camera feed are labeled.','-metadata:s:s:0','language=eng','-t','180','-movflags','+faststart',str(final)]
    run(cmd);print('Rendered keynote video:',final,flush=True)
if __name__=='__main__':main()
