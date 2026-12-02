"""A fast, 59-second edit of the real app recordings, with 60 fps motion."""
from pathlib import Path
import argparse,hashlib,json,subprocess
import render_keynote as keynote
from PIL import Image
from concurrent.futures import ThreadPoolExecutor

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'out';EDIT=ROOT/'motion/dynamic';EDIT.mkdir(exist_ok=True)
SCENES=json.loads((ROOT/'dynamic.json').read_text(encoding='utf-8'))
RECORDS=json.loads((ROOT/'motion/manifest.json').read_text(encoding='utf-8'))
FPS=60;clock=0
for scene in SCENES:
    scene['start']=clock;clock+=scene['duration'];scene['end']=clock
    scene.update(size=96 if len(scene['title'])==2 else 108,y=260 if len(scene['title'])==2 else 220)
    assert sum(c[3] for c in scene['clips'])==scene['duration']
    assert all(0<=a<b and d<=b-a+.001 for _,a,b,d in scene['clips']),scene
assert clock==59
keynote.EDIT=EDIT;keynote.DESIGN=SCENES
def run(args):
    result=subprocess.run(args,capture_output=True,text=True)
    if result.returncode:raise RuntimeError(result.stderr)
    return result.stdout

def titles(i):
    s=SCENES[i];_,tx=keynote.positions(i)
    ink='#F4F8F5' if s['dark'] else '#112D1D'
    green='#65E393' if s['dark'] else '#188442'
    muted='#B6C9BC' if s['dark'] else '#536D5C'
    header=f'''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,Segoe UI,{s['size']},{keynote.ass_color(ink)},&H00000000,&H00000000,&H00000000,-1,0,0,0,100,100,-1,0,1,0,0,7,0,0,0,1
Style: Caption,Segoe UI,29,{keynote.ass_color(muted)},&H00000000,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
    events=[]
    def add(start,end,style,tags,text):
        events.append(f'Dialogue: 0,{keynote.stamp(start)},{keynote.stamp(end)},{style},,0,0,0,,{{{tags}}}'+text)
    for j,line in enumerate(s['title']):
        y=s['y']+j*s['size']*1.12
        color=green if j==len(s['title'])-1 else ink
        add(.04+j*.075,s['duration']+.2,'Title',f'\\move({tx+45},{y:.0f},{tx},{y:.0f},0,300)\\fad(160,80)\\1c{keynote.ass_color(color)}',line)
    add(.2,s['duration']+.2,'Caption',f'\\pos({tx},125)\\fs19\\fad(120,80)',f'{i+1:02d} / {len(SCENES):02d}     '+s['screen'].upper())
    if s.get('label'):
        add(.15,s['duration']+.2,'Caption',f'\\pos({tx},805)\\fs19\\fad(100,80)',s['label'])
    for cue in json.loads((OUT/'dynamic-captions.json').read_text(encoding='utf-8')):
        a=max(0,cue['start']-s['start']);b=min(s['duration'],cue['end']-s['start'])
        if b>a:
            text='\\N'.join(keynote.wrap(cue['text'],820,29))
            assert text.count('\\N')<=2
            add(a,b,'Caption',f'\\pos({tx},889)\\fad(40,50)',text)
    # A short progress rail makes the brisk chapter length clear.
    add(0,s['duration']+.2,'Caption',f'\\pos({tx},1000)\\p1\\1c{keynote.ass_color(green)}\\fscx0\\t(0,{round(s["duration"]*1000)},\\fscx100)','m 0 0 l 820 0 820 3 0 3')
    file=EDIT/f'scene-{i:02d}.ass';file.write_text(header+'\n'.join(events)+'\n',encoding='utf-8-sig')
    return file

def ui_clip(i,j,clip):
    source,a,b,d=clip;r=RECORDS[source]
    output=EDIT/f'ui-{i:02d}-{j:02d}.mp4'
    digest=hashlib.sha256((str(clip)+'60fps-mci-v1').encode()+Path(r['file']).read_bytes()).hexdigest()
    cache=output.with_suffix('.sha256')
    if output.exists() and cache.exists() and cache.read_text()==digest:return output
    # Trim waiting, speed up actions, and interpolate the 25 fps browser capture.
    # Scene-change detection preserves discrete UI changes instead of morphing them.
    graph=(f'crop=480:900:0:0,trim=duration={b-a},setpts=(PTS-STARTPTS)*{d/(b-a):.9f},'
           'minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:me=hexbs:search_param=16:vsbmc=1:scd=fdiff:scd_threshold=8,'
           f'tpad=stop_mode=clone:stop_duration=0.15,trim=duration={d},setpts=PTS-STARTPTS')
    run(['ffmpeg','-y','-v','error','-ss',str(r['offset']+a),'-i',r['file'],'-filter_threads','2','-vf',graph,'-frames:v',str(round(d*FPS)),'-an','-c:v','libx264','-preset','veryfast','-crf','17','-threads','4','-pix_fmt','yuv420p',str(output)])
    cache.write_text(digest)
    print(f'Smoothed action {i+1}.{j+1}: {b-a:.1f}s -> {d:.1f}s',flush=True)
    return output

def render(i):
    s=SCENES[i];output=EDIT/f'scene-{i:02d}.mp4'
    cache=output.with_suffix('.sha256')
    digest=hashlib.sha256(Path(__file__).read_bytes()+(ROOT/'dynamic.json').read_bytes()+(OUT/'dynamic-captions.json').read_bytes()).hexdigest()
    if output.exists() and cache.exists() and cache.read_text()==digest:return output
    clips=[ui_clip(i,j,c) for j,c in enumerate(s['clips'])]
    concat=EDIT/f'ui-{i:02d}.txt'
    concat.write_text('\n'.join("file '"+f.as_posix()+"'" for f in clips),encoding='utf-8')
    bg,body,mask=keynote.assets(i);titles(i)
    px,_=keynote.positions(i);ex=f'{px}+120*pow(max(0,1-t/0.38),3)';ey='45'
    length=s['duration']+(.2 if i<len(SCENES)-1 else 0)
    graph=(f'[1:v]scale=528:990:flags=lanczos,format=rgb24,tpad=stop_mode=clone:stop_duration=0.3[ui];'
           '[ui][3:v]alphamerge[screen];'
           f'[0:v][2:v]overlay=x=\'{ex}-20\':y={ey}-20:shortest=1[device];'
           f'[device][screen]overlay=x=\'{ex}\':y={ey}:shortest=1,ass=video/actual/motion/dynamic/scene-{i:02d}.ass,format=yuv420p[v]')
    cmd=['ffmpeg','-y','-v','error','-loop','1','-framerate',str(FPS),'-i',str(bg),'-f','concat','-safe','0','-i',str(concat),'-loop','1','-framerate',str(FPS),'-i',str(body),'-loop','1','-framerate',str(FPS),'-i',str(mask),'-filter_complex_threads','2','-filter_complex',graph,'-map','[v]','-an','-frames:v',str(round(length*FPS)),'-c:v','libx264','-preset','fast','-crf','19','-threads','6',str(output)]
    run(cmd);cache.write_text(digest)
    print(f'Rendered dynamic chapter {i+1}/{len(SCENES)}',flush=True)
    return output

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');args=parser.parse_args()
    if args.preview:
        for i in (1,3):
            file=render(i)
            run(['ffmpeg','-y','-v','error','-ss','2','-i',str(file),'-frames:v','1',str(OUT/f'dynamic-preview-{i}.jpg')])
        return
    with ThreadPoolExecutor(max_workers=2) as workers:
        files=list(workers.map(render,range(len(SCENES))))
    graph=';'.join(f'[{i}:v]settb=AVTB,setpts=PTS-STARTPTS[v{i}]' for i in range(len(files)))+';'
    previous='v0'
    for i in range(1,len(files)):
        effect='smoothleft' if i%2 else 'fade'
        graph+=f'[{previous}][v{i}]xfade=transition={effect}:duration=0.2:offset={SCENES[i]["start"]}[x{i}]'+(';' if i<len(files)-1 else '')
        previous=f'x{i}'
    final=OUT/'DermaSwine_AI_Dynamic_Demo_59s.mp4'
    cmd=['ffmpeg','-y','-v','error']
    for file in files:cmd+=['-i',str(file)]
    n=len(files)
    cmd+=['-i',str(OUT/'dynamic-natural-mix.wav'),'-i',str(OUT/'DermaSwine_AI_Dynamic_Demo.srt'),'-filter_complex_threads','2','-filter_complex',graph,'-map',f'[{previous}]','-map',f'{n}:a:0','-map',f'{n+1}:0','-c:v','libx264','-preset','fast','-crf','20','-threads','6','-pix_fmt','yuv420p','-r',str(FPS),'-frames:v',str(clock*FPS),'-c:a','aac','-b:a','192k','-af','loudnorm=I=-16:TP=-1:LRA=7','-ar','48000','-ac','2','-c:s','mov_text','-metadata','title=DermaSwine AI | Dynamic Demo','-metadata','comment=Actual app interaction recordings, trimmed and accelerated; motion interpolation from 25 fps capture. Sample screening records and prerecorded reference camera feed are labeled.','-metadata:s:s:0','language=eng','-t',str(clock),'-movflags','+faststart',str(final)]
    run(cmd);print('Rendered dynamic video:',final,flush=True)

if __name__=='__main__':main()
