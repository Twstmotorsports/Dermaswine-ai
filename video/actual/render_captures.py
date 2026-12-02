"""Animate real app captures; never reconstruct or replace their UI."""
from pathlib import Path
import argparse
import hashlib
import json
import math
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'vendor'))
from PIL import Image,ImageDraw,ImageFont,ImageOps

W,H,FPS=1920,1080,30
SCENES=json.loads((ROOT/'voiceover.json').read_text(encoding='utf-8'))
CAPTURES=ROOT/'captures'
OUT=ROOT/'out'
FONT=Path('C:/Windows/Fonts')
FONTS={}
CAPTIONS=json.loads((OUT/'captions.json').read_text(encoding='utf-8')) if (OUT/'captions.json').exists() else []

# Each entry requires a screenshot of the real state, not a rendered substitute.
SHOTS=[['home'],['home','diseases'],['farm-form','pig-form','farms'],
       ['consent','consent-checked'],['detection-linked','upload-processing'],
       ['results'],['result-guidance'],['farm-updated'],['history','history-details'],
       ['analytics','analytics-detail'],['camera-ready','camera-paused'],['home']]
HEADINGS=[('A closer look','When a skin change needs attention.'),
          ('Meet DermaSwine AI','Screen an image. Keep the context.'),
          ('Start with your farm','Give the screening a pig ID.'),
          ('Before you begin','Review how your image will be used.'),
          ('Choose a clear photo','Link the farm and pig, then upload.'),
          ('Review a sample result','Look at the class and model confidence.'),
          ('Understand the next step','Guidance to review with a veterinarian.'),
          ('Follow the same pig','The screening stays connected.'),
          ('Come back to the details','Saved screenings, in one place.'),
          ('See the wider view','A summary of your saved records.'),
          ('Try the live camera','Capture, pause, and review.'),
          ('Screen. Understand. Track.','DermaSwine AI')]

def font(size,bold=False):
    if (size,bold) not in FONTS:
        FONTS[size,bold]=ImageFont.truetype(str(FONT/('segoeuib.ttf' if bold else 'segoeui.ttf')),size)
    return FONTS[size,bold]

def wrapped(draw,xy,value,width,size,color,bold=False):
    result=[];line=''
    for word in value.split():
        trial=(line+' '+word).strip()
        if line and draw.textlength(trial,font=font(size,bold))>width:
            result.append(line);line=word
        else:line=trial
    result.append(line)
    for i,line in enumerate(result):draw.text((xy[0],xy[1]+i*size*1.25),line,font=font(size,bold),fill=color)
    return xy[1]+len(result)*size*1.25

def verify_inputs():
    assert SCENES[0]['start']==0 and SCENES[-1]['end']==180
    assert all(a['end']==b['start'] for a,b in zip(SCENES,SCENES[1:]))
    manifest=json.loads((CAPTURES/'manifest.json').read_text(encoding='utf-8'))
    records={x['name']:x for x in manifest}
    missing=sorted({name for group in SHOTS for name in group if name not in records})
    if missing:raise ValueError('Actual screenshot states still needed: '+', '.join(missing))
    images={};proof=[]
    for name in sorted({name for group in SHOTS for name in group}):
        entry=records[name]
        if not entry['url'].startswith('http://localhost:8082/'):
            raise ValueError('Capture came from an unapproved origin: '+name)
        source=Path(entry['file']).resolve()
        source.relative_to(CAPTURES.resolve())
        images[name]=Image.open(source).convert('RGB')
        proof.append({'name':name,'source':str(source),'sha256':hashlib.sha256(source.read_bytes()).hexdigest()})
    narration=OUT/'DermaSwine_natural_narration.mp3'
    if not narration.exists():raise FileNotFoundError(narration)
    return images,proof,narration

def render_frame(t,images):
    index=next(i for i,s in enumerate(SCENES) if s['start']<=t<s['end'])
    scene=SCENES[index];local=t-scene['start'];duration=scene['end']-scene['start']
    names=SHOTS[index];slot=min(len(names)-1,int(local/duration*len(names)))
    im=Image.new('RGB',(W,H),'#F8FAF7');d=ImageDraw.Draw(im)
    d.rectangle((1050,0,W,H),fill='#E8F2E9')
    d.text((116,78),'DermaSwine AI',font=font(34,True),fill='#166534')
    d.text((116,242),f'{index+1:02d} / 12',font=font(22,True),fill='#5F7266')
    y=wrapped(d,(110,280),HEADINGS[index][0],815,72,'#12301F',True)
    wrapped(d,(116,y+35),HEADINGS[index][1],790,31,'#5F7266')
    source=images[names[slot]]
    since_change=local-slot*duration/len(names)
    if slot and since_change<.4:
        source=Image.blend(images[names[slot-1]],source,max(0,since_change/.4))
    # All transformations are uniform image scaling and translation. UI pixels
    # remain from the running project; there is no generated app content.
    scale=min(830/source.width,935/source.height)
    scale*=1+.012*math.sin(local*.25)
    size=(round(source.width*scale),round(source.height*scale))
    screenshot=source.resize(size,Image.Resampling.LANCZOS)
    x=round(1450-size[0]/2);y=round(535-size[1]/2)
    d.rounded_rectangle((x-10,y-10,x+size[0]+10,y+size[1]+10),radius=28,fill='#12301F')
    im.paste(screenshot,(x,y))
    if index==5:
        crop=source.crop((round(source.width*.033),round(source.height*.278),round(source.width*.968),round(source.height*.416)))
        detail=ImageOps.contain(crop,(800,215),Image.Resampling.LANCZOS)
        d.text((116,590),'A CLOSER LOOK AT THE ACTUAL SCREEN',font=font(17,True),fill='#5F7266')
        im.paste(detail,(116,630))
    badge='ACTUAL APP SCREENS'
    if 5<=index<=9:badge+='  ·  SAMPLE RECORDS'
    if index==10:badge+='  ·  REFERENCE CAMERA FEED'
    d.text((116,878),badge,font=font(17,True),fill='#166534')
    caption=next((c['text'] for c in CAPTIONS if c['start']<=t<c['end']),None)
    if caption:
        wrapped(d,(116,911),caption,800,26,'#12301F')
    d.rectangle((116,1025,1804,1029),fill='#DAE6DC')
    d.rectangle((116,1025,116+round(1688*t/180),1029),fill='#166534')
    fade=min(1,local/.35,(duration-local)/.25)
    if fade<1:im=Image.blend(Image.new('RGB',(W,H),'#F8FAF7'),im,max(0,fade))
    return im

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');args=parser.parse_args()
    images,proof,narration=verify_inputs()
    OUT.mkdir(exist_ok=True)
    for i,s in enumerate(SCENES):render_frame(s['start']+(s['end']-s['start'])*.55,images).save(OUT/f'actual-scene-{i:02d}.jpg',quality=95)
    contact=Image.new('RGB',(1920,1080),'#FFFFFF')
    for i in range(12):
        scene=Image.open(OUT/f'actual-scene-{i:02d}.jpg').resize((480,270),Image.Resampling.LANCZOS)
        contact.paste(scene,((i%4)*480,(i//4)*360))
        ImageDraw.Draw(contact).text(((i%4)*480+14,(i//4)*360+285),f'{i+1:02d}  {SCENES[i]["screen"]}',font=font(21,True),fill='#166534')
    contact.save(OUT/'actual-storyboard.jpg',quality=95)
    render_frame(12,images).save(OUT/'DermaSwine_Actual_Thumbnail.jpg',quality=95)
    if args.preview:return
    silent=OUT/'actual-silent.mp4'
    with (OUT/'actual-encode.log').open('wb') as log:
        proc=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','30','-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-threads','6',str(silent)],stdin=subprocess.PIPE,stderr=log)
        try:
            for i in range(5400):
                proc.stdin.write(render_frame(i/FPS,images).tobytes())
                if i%300==0:print(f'Rendered {i//30}/180 seconds',flush=True)
            proc.stdin.close()
            if proc.wait():raise RuntimeError((OUT/'actual-encode.log').read_text())
        except BaseException:proc.kill();proc.wait();raise
    target=OUT/'DermaSwine_AI_Actual_Screens_3min.mp4'
    mixed=OUT/'natural-mix.wav'
    subtitle=OUT/'DermaSwine_AI_Actual_Screens_3min.srt'
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(silent),'-i',str(mixed),'-i',str(subtitle),'-map','0:v:0','-map','1:a:0','-map','2:0','-c:v','copy','-c:a','aac','-b:a','192k','-af','loudnorm=I=-16:TP=-1:LRA=7','-ar','48000','-ac','2','-c:s','mov_text','-metadata','title=DermaSwine AI | Actual App Screens','-metadata','comment=Captured from the unmodified app. Staged local screening records; prerecorded reference camera feed. Reference photo: Wiki-Znachor, CC0, Wikimedia Commons.','-metadata:s:s:0','language=eng','-t','180','-movflags','+faststart',str(target)],check=True)
    (OUT/'capture-provenance.json').write_text(json.dumps(proof,indent=2),encoding='utf-8')
    print(target,flush=True)

if __name__=='__main__':main()
