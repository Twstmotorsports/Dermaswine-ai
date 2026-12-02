"""Compose the chapter captures, motion graphics, music, and narration."""
from concurrent.futures import ThreadPoolExecutor
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'vendor'))
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import numpy as np

SCENES = json.loads((ROOT / 'scenes.json').read_text(encoding='utf-8'))
TIMING = json.loads((ROOT / 'audio/timings.json').read_text(encoding='utf-8'))
WORK = ROOT / 'edit-studio'
WORK.mkdir(exist_ok=True)
FONTS = ROOT / 'studio-fonts'
BRAND = ROOT.parents[1] / 'assets'
TOTAL = sum(scene['duration'] for scene in SCENES)
WIDTH, HEIGHT, FPS = 1920, 1080, 60
SCREEN_W, SCREEN_H = 432, 886
TRANSITION = 14 / FPS
MARGIN_X, MARGIN_Y = 18, 30
RATE = 48000
DARK = ('#090D16', '#0F223B', '#F6F9FF', '#72DDF0', '#B9CBE1')
LIGHT = ('#F4F7FB', '#DBEDF8', '#0F172A', '#066D86', '#405670')
REVIEW = ('#0B101C', '#2F2623', '#F6F9FF', '#FFD08B', '#CCD7E6')
PALETTES = [DARK, LIGHT, LIGHT, LIGHT, REVIEW, LIGHT, LIGHT, DARK]
TITLES = [
    ('When one pig', 'looks different.'), ('Start with the', 'right pig.'),
    ('Take a moment', 'for consent.'), ('Run a linked', 'skin screening.'),
    ('Read the result', 'with context.'), ('Go back to', 'the evidence.'),
    ('See patterns', 'across the herd.'), ('DermaSwine AI', 'Bring the record.'),
]
PILLS = [
    ('Field rounds', 'Swine skin', 'Follow-up'), ('Farm record', 'PIG-014', 'Demo Mode'),
    ('Consent', 'Live camera', 'Gallery photo'), ('Linked farm', 'Linked pig', 'Sample photo'),
    ('Preliminary', 'Low confidence', 'Veterinary review'), ('Saved photo', 'Pig ID search', 'Sample record'),
    ('Screening totals', 'Result breakdown', 'Trends'), ('Field notes', 'Screening record', 'Veterinary follow-up'),
]


def ffmpeg(*args):
    command = ['ffmpeg', '-hide_banner', '-y', '-v', 'error', *map(str, args)]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr)


def assets(index, phone_x, ink, accent):
    base, glow, *_ = PALETTES[index]
    stage_width, stage_height = WIDTH + 120, HEIGHT + 96
    x, y = np.meshgrid(np.linspace(0, 1, stage_width, dtype=np.float32), np.linspace(0, 1, stage_height, dtype=np.float32))
    spotlight = np.exp(-3.9 * ((x - phone_x / WIDTH - .13) ** 2 + (y - .39) ** 2)) * .93
    def rgb(value):
        return [int(value[c:c + 2], 16) for c in (1, 3, 5)]
    background = np.array(rgb(base)) + spotlight[..., None] * (np.array(rgb(glow)) - np.array(rgb(base)))
    background += np.random.default_rng(index).normal(0, .40, (stage_height, stage_width, 1))
    Image.fromarray(np.clip(background, 0, 255).astype('uint8')).save(WORK / f'background-{index}.png')
    layer = Image.new('RGBA', (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(layer)
    cx, cy = phone_x + 232, 505
    for size, opacity in ((364, 66), (502, 43), (718, 29)):
        draw.ellipse((cx-size, cy-size, cx+size, cy+size), outline=(*rgb(accent), opacity), width=2)
    layer.save(WORK / f'midground-{index}.png')
    foreground = Image.new('RGBA', (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(foreground)
    edge = 40 if index % 2 == 0 else 1790
    draw.line((edge - 210, 650, edge + 690, 1200), fill=(*rgb(accent), 96), width=4)
    draw.line((edge - 310, 715, edge + 610, 1200), fill=(*rgb(accent), 45), width=9)
    foreground.filter(ImageFilter.GaussianBlur(5)).save(WORK / f'foreground-{index}.png')
    chrome = Image.new('RGBA', (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(chrome)
    draw.line((115, 105, 1805, 105), fill=(*rgb(ink), 47), width=1)
    draw.rounded_rectangle((1430, 32, 1805, 83), radius=24, fill=(*rgb(accent), 21), outline=(*rgb(accent), 100), width=1)
    mark = Image.open(BRAND / 'icon.png').convert('RGBA').resize((46, 46), Image.Resampling.LANCZOS)
    mask = Image.new('L', mark.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 45, 45), 11, fill=255)
    mark.putalpha(mask)
    chrome.alpha_composite(mark, (115, 34))
    chrome.save(WORK / f'chrome-{index}.png')


def phone_assets():
    body_w = SCREEN_W + MARGIN_X * 2
    body_h = SCREEN_H + MARGIN_Y * 2
    pad = 58
    w, h = body_w + pad * 2, body_h + pad * 2
    phone = Image.new('RGBA', (w, h))
    shadow = Image.new('RGBA', (w, h))
    ImageDraw.Draw(shadow).rounded_rectangle((pad + 3, pad + 11, pad + body_w + 9, pad + body_h + 11), 61, fill=(0, 0, 0, 132))
    phone.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(22)))
    draw = ImageDraw.Draw(phone)
    draw.rounded_rectangle((pad, pad, pad + body_w, pad + body_h), 61, fill='#49403c', outline='#aea39a', width=2)
    draw.rounded_rectangle((pad+5, pad+5, pad+body_w-5, pad+body_h-5), 57, fill='#161312', outline='#786b64', width=2)
    draw.rounded_rectangle((pad + 10, pad + 11, pad + body_w - 10, pad + body_h - 11), 51, fill='#0e0c0b', outline='#302923', width=2)
    draw.rounded_rectangle((w/2-27, pad+16, w/2+22, pad+20), 3, fill='#3c3835')
    draw.ellipse((w/2+28, pad+14, w/2+35, pad+21), fill='#4a515c')
    for offset, length in ((160, 53), (230, 54)):
        draw.rounded_rectangle((pad-4, pad+offset, pad+1, pad+offset+length), 2, fill='#726862')
    draw.rounded_rectangle((pad+body_w-1, pad+205, pad+body_w+5, pad+293), 2, fill='#726862')
    phone.save(WORK / 'phone.png')
    mask = Image.new('L', (SCREEN_W, SCREEN_H), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, SCREEN_W-1, SCREEN_H-1), 39, fill=255)
    mask.save(WORK / 'mask.png')
    return pad


def stamp(value, srt=False):
    precision = 1000 if srt else 100
    seconds, fraction = divmod(round(value * precision), precision)
    minutes, seconds = divmod(seconds, 60)
    return f'00:{minutes:02d}:{seconds:02d}{"," if srt else "."}{fraction:0{3 if srt else 2}d}'


def wrap(text, max_width, font_size):
    font = ImageFont.truetype(str(BRAND / 'fonts/Satoshi-Regular.ttf'), font_size)
    lines, line = [], ''
    for word in text.split():
        candidate = f'{line} {word}'.strip()
        if line and font.getlength(candidate) > max_width:
            lines.append(line)
            line = word
        else:
            line = candidate
    return lines + [line]


def ass_color(value):
    return f'&H{value[5:7]}{value[3:5]}{value[1:3]}&'


def titles(index, scene, start, x, phone_x, ink, accent, subtle, tap_times):
    header = '''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Copy,Satoshi,36,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
    entries = []
    duration = scene['duration']
    def event(a, b, tags, text):
        entries.append(f'Dialogue: 0,{stamp(a)},{stamp(b)},Copy,,0,0,0,,{{{tags}}}{text}')
    stop = duration + TRANSITION
    event(0, stop, rf'\pos(177,42)\fs29\b1\1c{ass_color(ink)}', 'DermaSwine AI')
    event(0, stop, rf'\an8\pos(1617,43)\fs21\b1\fsp2\1c{ass_color(accent)}', f'{index+1:02d} / {scene["topic"].upper()}')
    def headline(lines, began, end):
        for i, line in enumerate(lines):
            y = (260, 376)[i]
            color = ink if i == 0 else accent
            font = r'\fnSatoshi\b1\fs100\fsp-3' if i == 0 else r'\fnInstrument Serif\i1\fs128\fsp-2'
            event(began + .07 + i * .075, end, rf'\move({x},{y+18},{x},{y},0,360){font}\1c{ass_color(color)}\fad(260,100)', line)
    headline(TITLES[index], 0, 4.9 if index == 0 else stop)
    if index == 0:
        headline(('DermaSwine AI', 'A closer look.'), 4.9, stop)
    bold = ImageFont.truetype(str(BRAND / 'fonts/Satoshi-Bold.ttf'), 22)
    left = x
    for i, label in enumerate(PILLS[index]):
        width = round(bold.getlength(label) + 34)
        if index == 0:
            began = .8 + i*.18
            y = 565 + i * 51
        else:
            began = .22 + i*.075
            y = 552
        end = 4.9 if index == 0 else stop
        radius = 18
        shape = f'm {radius} 0 l {width-radius} 0 b {width+6} 0 {width+6} 38 {width-radius} 38 l {radius} 38 b -6 38 -6 0 {radius} 0'
        event(began, end, rf'\pos({left},{y})\an7\p1\1c{ass_color(accent)}\alpha&HCD&\fad(240,95)', shape)
        event(began, end, rf'\pos({left+17},{y+5})\fs22\b1\1c{ass_color(subtle)}\fad(240,95)', label)
        if index != 0:
            left += width + 13
    if scene.get('demo'):
        event(.15, duration, rf'\pos({x},630)\fs22\b1\fsp2\1c{ass_color(accent)}\fad(140,80)', 'SAMPLE SCREENING')
    if scene['id'] == 'close':
        event(.15, duration, rf'\pos({x},630)\fs27\b1\1c{ass_color(subtle)}\fad(200,80)', 'Discuss findings with your veterinarian')
    cue = TIMING[index]
    chunks = wrap(cue['text'], 690, 38)
    groups = [chunks[i:i+2] for i in range(0, len(chunks), 2)]
    elapsed = cue['start'] - start
    chars = sum(map(len, chunks))
    for lines in groups:
        end = elapsed + sum(map(len, lines)) / chars * (cue['end'] - cue['start'])
        event(elapsed, end, rf'\pos({x},788)\fs37\1c{ass_color(ink)}\fad(130,95)', '\\N'.join(lines))
        elapsed = end
    event(0, duration + TRANSITION, rf'\pos({x},987)\1c{ass_color(accent)}\alpha&H55&\p1', 'm 0 0 l 690 0 690 2 0 2')
    event(0, duration + TRANSITION, rf'\pos({x},987)\1c{ass_color(accent)}\p1\fscx0\t(0,{duration*1000},\fscx100)', 'm 0 0 l 690 0 690 4 0 4')
    if scene['id'] == 'scan' and tap_times:
        began = tap_times[-1]
        event(began, began + .54, rf'\move({phone_x+15},166,{phone_x+15},950,0,540)\p1\1c&HFFE77B&\alpha&H28&\blur1.5\fad(70,110)', f'm 0 0 l {SCREEN_W-30} 0 {SCREEN_W-30} 4 0 4')
    (WORK / f'scene-{index}.ass').write_text(header + '\n'.join(entries), encoding='utf-8-sig')


def make_mix(events):
    with wave.open(str(ROOT / 'audio/narration.wav'), 'rb') as wav:
        voice = np.frombuffer(wav.readframes(wav.getnframes()), dtype='<i2').astype(np.float32) / 32768
    assert len(voice) == TOTAL * RATE
    music = np.zeros(len(voice), dtype=np.float32)
    effects = np.zeros(len(voice), dtype=np.float32)
    rng = np.random.default_rng(17)
    chord = [(110, 130.81, 164.81), (87.31, 110, 130.81), (65.41, 98, 130.81), (98, 123.47, 146.83)]
    def place(track, offset, note):
        start = round(offset * RATE)
        length = min(len(note), len(track) - start)
        if length > 0:
            track[start:start + length] += note[:length]
    beat = .60
    t = np.arange(round(.68 * RATE)) / RATE
    for i in range(math.ceil(TOTAL / beat)):
        notes = chord[(i // 8) % len(chord)]
        hz = notes[[0, 2, 1, 2][i % 4]] * (1 if i % 4 == 0 else 2)
        note = (.017 * np.sin(2*np.pi*hz*t) + .003*np.sin(4*np.pi*hz*t)) * np.exp(-6.4*t) * np.minimum(t/.019, 1)
        if i % 2 == 0:
            note += .015*np.sin(2*np.pi*(48*t + .45*(1 - np.exp(-21*t)))) * np.exp(-13*t) * np.minimum(t/.008,1)
        place(music, i * beat, note)
    t = np.arange(round(.075 * RATE)) / RATE
    for event in events:
        place(effects, event, .027*np.sin(2*np.pi*790*t)*np.exp(-58*t)*np.minimum(t/.011,1))
    t = np.arange(round(.28 * RATE)) / RATE
    for when in (0.04, 9, 19, 29, 39, 51, 61, 70):
        noise = rng.normal(0, 1, len(t))
        air = np.convolve(noise, np.ones(21)/21, 'same') * np.sin(np.pi*t/.28)**2
        place(effects, when, .031*air)
    timeline = np.arange(len(voice)) / RATE
    fade = np.minimum(1, timeline/.45)*np.minimum(1, (TOTAL-timeline)/1.5)
    left = .92*voice + (music + effects)*fade
    right = .92*voice + (.96*music + np.roll(effects, 135))*fade
    stereo = np.column_stack((left, right))
    with wave.open(str(WORK / 'mix.wav'), 'wb') as wav:
        wav.setparams((2, 2, RATE, 0, 'NONE', 'not compressed'))
        wav.writeframes((np.clip(stereo, -.98, .98)*32767).astype('<i2').tobytes())


def render(index, scene, capture, start, pad, tap_times):
    phone_x = (1185, 245, 1200, 285, 1140, 245, 1160, 270)[index]
    copy_x = 140 if index % 2 == 0 else 970
    _, _, ink, accent, subtle = PALETTES[index]
    assets(index, phone_x, ink, accent)
    titles(index, scene, start, copy_x, phone_x, ink, accent, subtle, tap_times)
    direction = 1 if index % 2 == 0 else -1
    duration = scene['duration']
    still = 'tpad=stop=-1:stop_mode=clone'
    drift = f'min(t/{duration},1)'
    closing = f',fade=t=out:st={duration-1}:d=1' if index == len(SCENES)-1 else ''
    graph = (
        f"[0:v]{still},crop={WIDTH}:{HEIGHT}:x='60+{direction}*19*{drift}':y=48[far];"
        f'[4:v]{still}[rings];[5:v]{still}[glints];[6:v]{still}[chrome];'
        f"[far][rings]overlay=x='{direction}*42*{drift}':y='-16*{drift}':shortest=1[stage];"
        f'[1:v]trim=duration={duration},fps={FPS},scale={SCREEN_W}:{SCREEN_H}:flags=lanczos,setsar=1,format=rgb24,tpad=stop_mode=clone:stop_duration=0.5[ui];'
        f'[2:v]{still}[case];[3:v]{still}[matte];[ui][matte]alphamerge[screen];'
        f'[case][screen]overlay=x={pad+MARGIN_X}:y={pad+MARGIN_Y}:format=auto:shortest=1,format=rgba[device];'
        f'[stage][device]overlay=x={phone_x-pad-MARGIN_X}:y={126-pad-MARGIN_Y}:shortest=1[hero];'
        f"[hero][glints]overlay=x='{direction}*83*{drift}':y='38*{drift}':shortest=1[depth];"
        f'[depth][chrome]overlay=shortest=1,ass=edit-studio/scene-{index}.ass:fontsdir=studio-fonts{closing},format=yuv420p[video]'
    )
    target = WORK / f'scene-{index}.mp4'
    ffmpeg('-framerate',FPS,'-i',WORK / f'background-{index}.png',
           '-ss',round(capture['offset'], 3),'-i',capture.get('file', ROOT / 'capture-premium/app.mp4'),
           '-framerate',FPS,'-i',WORK / 'phone.png',
           '-framerate',FPS,'-i',WORK / 'mask.png',
           '-framerate',FPS,'-i',WORK / f'midground-{index}.png',
           '-framerate',FPS,'-i',WORK / f'foreground-{index}.png',
           '-framerate',FPS,'-i',WORK / f'chrome-{index}.png',
           '-filter_complex_threads','2','-filter_complex',graph,'-map','[video]',
           '-frames:v',round((duration + TRANSITION)*FPS),'-an','-c:v','libx264','-preset','veryfast','-crf','17','-threads','3',target)
    print(f"Rendered {scene['id']}", flush=True)
    return target


def main():
    assert TOTAL <= 90
    for name in ('Satoshi-Regular.ttf','Satoshi-Bold.ttf'):
        shutil.copyfile(BRAND / 'fonts' / name, FONTS / name)
    capture = json.loads((ROOT / 'capture-premium/timeline.json').read_text(encoding='utf-8'))
    starts = {scene['id']:sum(item['duration'] for item in SCENES[:i]) for i, scene in enumerate(SCENES)}
    assert [chapter['id'] for chapter in capture['chapters']] == list(starts)
    pad = phone_assets()
    make_mix([starts[event['scene']] + event['time'] for event in capture['events']])
    with ThreadPoolExecutor(max_workers=2) as pool:
        jobs = [pool.submit(render,i,scene,chapter,starts[scene['id']],pad,
                            [event['time'] for event in capture['events'] if event['scene'] == scene['id']])
                for i,(scene,chapter) in enumerate(zip(SCENES,capture['chapters']))]
        clips = [job.result() for job in jobs]
    final = ROOT / 'DermaSwine_AI_Studio_60fps.mp4'
    subtitles = ROOT / 'DermaSwine_AI_Studio_60fps.srt'
    subtitles.write_text('\n\n'.join(
        f"{i+1}\n{stamp(cue['start'],True)} --> {stamp(cue['end'],True)}\n" + '\n'.join(wrap(cue['text'], 845, 32))
        for i,cue in enumerate(TIMING))+'\n',encoding='utf-8')
    inputs = [option for clip in clips for option in ('-threads', '2', '-i', clip)]
    graph = [f'[{i}:v]settb=AVTB,setpts=PTS-STARTPTS[v{i}]' for i in range(len(clips))]
    prev = 'v0'
    transitions = ['smoothleft', 'fade', 'smoothright', 'smoothup', 'fade', 'smoothleft', 'smoothdown']
    for i in range(1,len(clips)):
        out = f'joined{i}'
        graph.append(f'[{prev}][v{i}]xfade=transition={transitions[i-1]}:duration={TRANSITION:.6f}:offset={starts[SCENES[i]["id"]]}[{out}]')
        prev = out
    graph.append(f'[{prev}]format=yuv420p[final]')
    ffmpeg(*inputs,'-i',WORK / 'mix.wav','-filter_complex_threads','2','-filter_complex',';'.join(graph),
           '-map','[final]','-map',f'{len(clips)}:a','-c:v','libx264','-preset','fast','-crf','19','-threads','6','-profile:v','high','-level:v','4.2',
           '-r',FPS,'-af','loudnorm=I=-16:TP=-1.5:LRA=8','-ar','48000','-c:a','aac','-b:a','192k','-t',TOTAL,
           '-movflags','+faststart','-metadata','title=DermaSwine AI | Field Demo',final)
    print(final, flush=True)


if __name__ == '__main__':
    main()
