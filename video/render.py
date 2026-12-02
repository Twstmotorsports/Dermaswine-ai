"""Render an explicitly illustrative, source-based DermaSwine AI walkthrough."""
from pathlib import Path
import argparse
import json
import math
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'vendor'))
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

W, H, FPS, SECONDS = 1920, 1080, 30, 180
SCENES = json.loads((ROOT / 'scenes.json').read_text(encoding='utf-8'))
OUT = ROOT / 'out'
OUT.mkdir(exist_ok=True)
FRAMES = ROOT / 'frames'
FRAMES.mkdir(exist_ok=True)
C = {'green':'#166534','accent':'#22C55E','mint':'#DCFCE7', 'paper':'#F8FAF7',
     'ink':'#12301F','muted':'#5F7266','border':'#E2EEE5','dark':'#0B2D20',
     'red':'#DC2626','amber':'#F59E0B','white':'#FFFFFF'}
FONT_DIR = Path('C:/Windows/Fonts')
FONTS = {}
for size in (15,16,17,18,19,20,21,22,23,24,25,26,27,28,30,32,34,36,38,40,44,46,48,52,56,60,64,72,78,80,84,88,92,96,100,104,112):
    for bold in (False, True):
        FONTS[size,bold] = ImageFont.truetype(str(FONT_DIR / ('segoeuib.ttf' if bold else 'segoeui.ttf')), size)
ICON = Image.open(ROOT.parent / 'assets/icon.png').convert('RGB')

def font(size, bold=False):
    if (size,bold) not in FONTS:
        FONTS[size,bold] = ImageFont.truetype(str(FONT_DIR / ('segoeuib.ttf' if bold else 'segoeui.ttf')), size)
    return FONTS[size,bold]

def ease(x):
    x = min(1, max(0,x))
    return 1 - (1-x)**3

def rr(d, box, fill, radius=18, outline=None, width=1):
    d.rounded_rectangle(tuple(int(x) for x in box), radius=radius, fill=fill, outline=outline, width=width)

def text(d, xy, value, size=24, fill=None, bold=False, anchor=None):
    d.text(tuple(int(x) for x in xy), value, font=font(size,bold), fill=fill or C['ink'], anchor=anchor, stroke_width=0)

def lines(d, xy, value, size=28, fill=None, bold=False, gap=1.38):
    for i, line in enumerate(value.split('\n')):
        text(d,(xy[0],xy[1]+i*size*gap),line,size,fill,bold)

def wrap(d, xy, value, max_width, size=24, fill=None, bold=False, spacing=1.4):
    result=[]
    for para in value.split('\n'):
        current=''
        for word in para.split():
            attempt=(current+' '+word).strip()
            if d.textlength(attempt,font=font(size,bold)) > max_width and current:
                result.append(current)
                current=word
            else: current=attempt
        result.append(current)
    lines(d,xy,'\n'.join(result),size,fill,bold,spacing)
    return xy[1]+len(result)*size*spacing

def pill(d, xy, label, fill=None, ink=None, size=18):
    width=int(d.textlength(label,font=font(size,True)))+30
    rr(d,(xy[0],xy[1],xy[0]+width,xy[1]+36),fill or C['mint'],18)
    text(d,(xy[0]+15,xy[1]+5),label,size,ink or C['green'],True)
    return width

def check(d, x, y, color=None, scale=1):
    color=color or C['accent']
    d.line([(x,y+9*scale),(x+6*scale,y+15*scale),(x+18*scale,y)], fill=color,width=max(2,int(3*scale)))

def field(d,y,label,value):
    text(d,(30,y),label,18,C['muted'],True)
    rr(d,(28,y+30,432,y+88),'#FFFFFF',12,C['border'])
    text(d,(44,y+43),value,22)

def button(d,y,label,filled=True):
    rr(d,(28,y,432,y+57),C['green'] if filled else C['mint'],14)
    text(d,(230,y+28),label,21,'white' if filled else C['green'],True,'mm')

def icon_mark(im, xy, size):
    icon=ICON.resize((size,size), Image.Resampling.LANCZOS)
    mask=Image.new('L',(size,size)); md=ImageDraw.Draw(mask); rr(md,(0,0,size,size),255,int(size*.25))
    im.paste(icon,(int(xy[0]),int(xy[1])),mask)

def pig(d, box, scanned=False):
    x,y,w,h=box
    # A drawn pig is intentionally an illustration, not a fabricated clinical image.
    d.ellipse((x+.17*w,y+.28*h,x+.76*w,y+.74*h), fill='#CBE8D5',outline='#6B9D7F',width=3)
    d.ellipse((x+.62*w,y+.30*h,x+.91*w,y+.62*h), fill='#B9DDC6',outline='#6B9D7F',width=3)
    d.polygon([(x+.66*w,y+.34*h),(x+.64*w,y+.18*h),(x+.77*w,y+.31*h)], fill='#92C5A6')
    d.ellipse((x+.79*w,y+.44*h,x+.96*w,y+.58*h),fill='#E4F3E9',outline='#6B9D7F',width=2)
    for fx in (.30,.59):
        rr(d,(x+fx*w,y+.65*h,x+(fx+.055)*w,y+.89*h),'#8AB99B',6)
    d.ellipse((x+.78*w,y+.37*h,x+.795*w,y+.39*h),fill=C['ink'])
    for fx in (.85,.90):d.ellipse((x+fx*w,y+.49*h,x+(fx+.013)*w,y+.525*h),fill=C['green'])
    d.arc((x+.06*w,y+.40*h,x+.23*w,y+.58*h),20,290,fill='#6B9D7F',width=4)
    if scanned:
        a=(x+.38*w,y+.35*h,x+.68*w,y+.67*h)
        d.rectangle(a,outline=C['accent'],width=3)

def screen_base(title, subtitle='', tab=False):
    im=Image.new('RGB',(460,810),C['paper']);d=ImageDraw.Draw(im)
    text(d,(27,17),'9:41',15,C['ink'],True)
    text(d,(385,17),'100%',15,C['green'],True)
    d.line((24,48,436,48),fill=C['border'],width=1)
    text(d,(28,67),title,25,C['ink'],True)
    if subtitle:wrap(d,(28,110),subtitle,400,18,C['muted'])
    if tab:
        rr(d,(0,748,460,810),'white',0)
        for x,label in [(77,'Home'),(230,'Detection'),(385,'More')]:
            d.ellipse((x-3,768,x+3,774),fill=C['green'])
            text(d,(x,794),label,17,C['muted'],False,'mm')
    return im,d

def ui(kind, stage=0):
    if kind=='intro':kind='home'
    if kind=='outro':kind='home'
    if kind=='home':
        im,d=screen_base('DermaSwine AI','Swine skin screening',True)
        rr(d,(20,156,440,485),C['green'],24)
        icon_mark(im,(186,178),86)
        text(d,(230,286),'DermaSwine AI',32,'white',True,'mm')
        wrap(d,(49,323),'Automated visual screening for common swine skin diseases.',360,21,'#DCFCE7')
        rr(d,(47,413,413,464),C['mint'],13)
        text(d,(230,438),'Start Screening',22,C['green'],True,'mm')
        text(d,(28,516),'What the app screens',24,C['ink'],True)
        for i,label in enumerate(['Healthy Skin','Exudative Epidermitis','Sarcoptic Mange','Swine Pox']):
            yy=565+i*39;d.ellipse((30,yy+8,40,yy+18),fill=C['accent'] if i==0 else C['amber'])
            text(d,(54,yy),label,21)
    elif kind=='farm':
        im,d=screen_base('Farm Management','Register and track your herd')
        if stage==0:
            text(d,(28,169),'Register Farm',29,C['green'],True)
            field(d,225,'Farm name','Davao Demo Farm')
            field(d,340,'Farm identification','DEMO-FARM-001')
            field(d,455,'Location','Davao Region')
            button(d,603,'Save')
        elif stage==1:
            text(d,(28,169),'Register Pig',29,C['green'],True)
            field(d,225,'Pig ID','PIG-001')
            field(d,340,'Breed','Large White')
            field(d,455,'Health status','Unknown')
            button(d,603,'Save')
        else:
            rr(d,(24,169,436,302),'white',20,C['border'])
            text(d,(43,190),'Davao Demo Farm',25,C['green'],True)
            text(d,(43,232),'DEMO-FARM-001',20,C['muted'])
            text(d,(28,342),'Pigs (1)',25,C['ink'],True)
            rr(d,(24,395,436,596),'white',20,C['border'])
            text(d,(44,419),'Pig ID: PIG-001',28,C['ink'],True)
            text(d,(44,467),'Large White',21,C['muted'])
            pill(d,(44,515),'Unknown','#F3F4F6',C['muted'])
            button(d,655,'Ready for a screening')
    elif kind=='consent':
        im,d=screen_base('Before we begin','Consent is required before image analysis.')
        rr(d,(26,170,434,515),'white',20,C['border'])
        entries=['Images are sent to a hosted AI service.','Live camera captures frames automatically.','Results are preliminary classifications.','Confirm findings with a veterinarian.']
        for i,v in enumerate(entries):
            yy=193+i*76;check(d,45,yy+7);wrap(d,(80,yy),v,320,20,C['ink'])
        rr(d,(29,548,55,574),C['green'] if stage else 'white',5,C['green'])
        if stage:check(d,34,551,'white',.75)
        wrap(d,(73,545),'I understand and consent to image capture and analysis.',350,20)
        button(d,655,'I Agree & Continue',bool(stage))
        text(d,(230,744),'You can withdraw consent.',18,C['muted'],False,'mm')
    elif kind=='upload':
        im,d=screen_base('Screen swine skin','Upload an image or use the live camera.',True)
        pill(d,(28,166),'Consent granted')
        text(d,(28,230),'Link to farm / pig',23,C['ink'],True)
        pill(d,(28,275),'Davao Demo Farm')
        pill(d,(28,321),'PIG-001')
        for yy,label,sub in [(398,'Upload a Photo','Choose an image from your gallery'),(515,'Live Camera Detection','Automatic frame capture')]:
            rr(d,(24,yy,436,yy+95),'white',20,C['border'])
            text(d,(44,yy+18),label,24,C['green'],True)
            text(d,(44,yy+57),sub,18,C['muted'])
        if stage==1:
            rr(d,(26,375,434,698),'#ECFDF3',20,C['accent'],2)
            pig(d,(56,396,336,183))
            text(d,(230,610),'Reference image selected',20,C['green'],True,'mm')
            text(d,(230,648),'Illustration for this walkthrough',16,C['muted'],False,'mm')
        elif stage==2:
            overlay=Image.new('RGBA',im.size,(248,250,247,235));im=Image.alpha_composite(im.convert('RGBA'),overlay).convert('RGB');d=ImageDraw.Draw(im)
            text(d,(230,395),'Running YOLOv8',28,C['green'],True,'mm')
            text(d,(230,440),'detection...',26,C['green'],True,'mm')
            text(d,(230,525),'Hosted inference',19,C['muted'],False,'mm')
    elif kind=='result':
        im,d=screen_base('Screening Result')
        rr(d,(24,125,436,363),C['mint'],20)
        pig(d,(53,139,330,163),True)
        text(d,(230,327),'Illustrative image and result',17,C['green'],False,'mm')
        rr(d,(24,385,436,655),'white',20,C['border'])
        text(d,(44,406),'TOP PREDICTION',16,C['green'],True)
        text(d,(44,447),'Sarcoptic Mange',30,C['ink'],True)
        text(d,(44,490),'Scabies',21,C['muted'])
        text(d,(44,546),'Model confidence',21)
        text(d,(412,546),'87%',26,C['green'],True,'ra')
        rr(d,(44,593,414,607),C['mint'],7)
        rr(d,(44,593,366,607),C['green'],7)
        pill(d,(44,675),'Illustrative values','#FFF4DC','#805400',17)
        text(d,(28,739),'Recommendations',23,C['green'],True)
    elif kind=='guidance':
        im,d=screen_base('Screening Result','Reference guidance')
        for i,(label,desc) in enumerate([
            ('Overview','Understand the screened condition.'),
            ('Treatment','Review with a licensed veterinarian.'),
            ('Management','Reference information for farm care.'),
            ('Biosecurity','Reference information for prevention.')]):
            yy=171+i*118;rr(d,(24,yy,436,yy+103),'white',18,C['border'])
            text(d,(45,yy+14),label,25,C['green'],True);wrap(d,(45,yy+53),desc,365,19,C['muted'])
        rr(d,(24,670,436,779),'#FFF4DC',16)
        wrap(d,(42,689),'AI-assisted screening only. Confirm findings with a licensed veterinarian.',370,20,'#805400',True)
    elif kind=='updated':
        im=ui('farm',2)
        d=ImageDraw.Draw(im)
        rr(d,(40,510,411,565),'white',0)
        pill(d,(44,515),'Suspected condition','#FEE2E2',C['red'],17)
        rr(d,(24,611,436,750),C['mint'],18)
        text(d,(43,629),'Last screening',18,C['green'],True)
        text(d,(43,666),'Sarcoptic Mange',24,C['green'],True)
        text(d,(43,709),'SCR-DEMO-001',19,C['muted'])
    elif kind=='history':
        im,d=screen_base('Screening History','Results and recommendations')
        rr(d,(24,168,436,735),'white',20,C['border'])
        text(d,(43,189),'Sarcoptic Mange',27,C['ink'],True)
        pill(d,(43,235),'Completed')
        entries=[('Screening ID','SCR-DEMO-001'),('Farm','Davao Demo Farm'),('Pig ID','PIG-001'),('Confidence score','87% · illustrative'),('Screening date','Demo session')]
        for i,(label,val) in enumerate(entries):
            yy=304+i*69;text(d,(44,yy),label,17,C['muted']);text(d,(44,yy+27),val,23,C['ink'],True)
        rr(d,(44,664,416,711),C['mint'],12);text(d,(230,687),'Open full result',21,C['green'],True,'mm')
    elif kind=='analytics':
        im,d=screen_base('Screening analytics','Illustrative demo records')
        for x,y,val,label,col in [(24,170,'3','Total screenings',C['green']),(240,170,'1','Healthy pigs',C['green']),(24,301,'2','Suspected cases',C['red']),(240,301,'1','Pigs with concern',C['amber'])]:
            rr(d,(x,y,x+196,y+112),'white',17,C['border']);text(d,(x+18,y+12),val,44,col,True);text(d,(x+18,y+77),label,17,C['muted'])
        rr(d,(24,444,436,677),'white',18,C['border']);text(d,(44,461),'Disease distribution',24,C['ink'],True)
        for i,(label,count) in enumerate([('Sarcoptic Mange',2),('Healthy Skin',1)]):
            yy=514+i*73;text(d,(44,yy),label,19);text(d,(410,yy),str(count),19,C['green'],True,'ra')
            rr(d,(44,yy+36,411,yy+48),C['mint'],6);rr(d,(44,yy+36,44+int(367*count/2),yy+48),C['green'],6)
        text(d,(28,714),'Monthly screening trends',22,C['ink'],True)
        text(d,(28,758),'Demo session: 3 saved screenings',18,C['muted'])
    elif kind=='camera':
        im=Image.new('RGB',(460,810),'#143F2B');d=ImageDraw.Draw(im)
        text(d,(230,58),'Live Auto Detection',26,'white',True,'mm')
        text(d,(230,103),'Auto-scan paused' if stage==2 else 'Analyzing frame...' if stage==1 else 'Auto-scanning live',20,C['mint'],False,'mm')
        pig(d,(44,190,370,255))
        for x,y,dx,dy in [(65,192,1,1),(395,192,-1,1),(65,502,1,-1),(395,502,-1,-1)]:
            d.line((x+dx*45,y,x,y,x,y+dy*45),fill='#9AE6B4',width=5)
        text(d,(230,550),'Illustrated camera workflow',18,C['mint'],False,'mm')
        rr(d,(24,595,436,716),'white',18)
        text(d,(43,611),'Example match',17,C['muted'],True)
        text(d,(43,644),'Sarcoptic Mange',26,C['green'],True)
        text(d,(43,685),'Full result       Save',19,C['green'],True)
        text(d,(110,764),'Resume' if stage==2 else 'Pause',23,'white',True,'mm')
        text(d,(350,764),'History',23,'white',True,'mm')
    return im

UI_CACHE={}
def get_ui(kind,stage=0):
    key=(kind,stage)
    if key not in UI_CACHE:UI_CACHE[key]=ui(kind,stage)
    return UI_CACHE[key]

def make_background(dark=False):
    # Fixed procedural gradient and linework keep the export reproducible.
    yy,xx=np.mgrid[0:H,0:W]
    a=np.array([8,38,27] if dark else [248,250,247],dtype=float)
    b=np.array([20,82,49] if dark else [224,241,228],dtype=float)
    amount=np.clip(.65*(xx/W)+.25*(yy/H),0,1)[...,None]
    im=Image.fromarray((a*(1-amount)+b*amount).astype('uint8'))
    d=ImageDraw.Draw(im)
    color='#245C3E' if dark else '#D7E9DC'
    for r in (300,470,650,850):
        d.ellipse((1530-r,350-r,1530+r,350+r),outline=color,width=1)
    for x in range(110,1100,36):
        for y in range(180,900,36):d.ellipse((x,y,x+1,y+1),fill='#234F37' if dark else '#DBE9DF')
    return im

BACKGROUNDS={False:make_background(False),True:make_background(True)}
DARK={0,3,5,8,10,11}
SCENE_BASE={}

def editorial(im,index):
    scene=SCENES[index];dark=index in DARK;d=ImageDraw.Draw(im)
    ink='white' if dark else C['ink'];muted='#B7D5C1' if dark else C['muted'];accent='#75E29B' if dark else C['green']
    icon_mark(im,(112,55),54);text(d,(184,62),'DermaSwine AI',30,ink,True)
    text(d,(111,225),scene['chapter'],21,accent,True)
    title_size=86 if index not in (1,11) else 80
    lines(d,(106,281),scene['title'],title_size,ink,True,1.14)
    title_bottom=281+len(scene['title'].split('\n'))*title_size*1.14
    text(d,(112,title_bottom+24),scene['accent'],30,accent,True)
    lines(d,(112,title_bottom+85),scene['body'],27,muted,False,1.5)
    # Persistent disclosure avoids presenting reconstruction as recorded inference.
    label='ANIMATED WALKTHROUGH  /  ILLUSTRATIVE DATA'
    text(d,(1800,70),label,18,muted,True,'ra')
    # Miniature chapter rail.
    if index not in (0,11):
        for k,label in enumerate(['REGISTER','SCREEN','REVIEW','TRACK']):
            active=(index<=2 and k==0) or (3<=index<=4 and k==1) or (5<=index<=6 and k==2) or (index>=7 and k==3)
            x=114+k*206
            rr(d,(x,842,x+182,887),('#2B714A' if dark else '#C8E8D1') if active else ('#153F2C' if dark else '#E7F0E8'),10)
            text(d,(x+91,865),label,17,ink if active else muted,True,'mm')
    return im

def base(index):
    if index not in SCENE_BASE:
        SCENE_BASE[index]=editorial(BACKGROUNDS[index in DARK].copy(),index)
    return SCENE_BASE[index].copy()

def phone(im, screen, offset=0, scale=1):
    phone_layer=Image.new('RGBA',(502,868),(0,0,0,0));d=ImageDraw.Draw(phone_layer)
    rr(d,(4,0,498,868),'#0B2318',43,'#51705B',2)
    phone_layer.paste(screen,(21,30))
    rr(d,(188,10,314,31),'#0B2318',10)
    rr(d,(180,846,321,853),'#7A9B87',4)
    if scale!=1:
        phone_layer=phone_layer.resize((int(502*scale),int(868*scale)),Image.Resampling.BICUBIC)
    im.paste(phone_layer,(int(1234+(502-phone_layer.width)/2),int(105+offset+(868-phone_layer.height)/2)),phone_layer)

def tap(im,x,y,t):
    if not 0<t<1:return
    overlay=Image.new('RGBA',(W,H));d=ImageDraw.Draw(overlay)
    r=12+38*t;alpha=int(180*(1-t))
    d.ellipse((x-r,y-r,x+r,y+r),outline=(34,197,94,alpha),width=5)
    d.ellipse((x-6,y-6,x+6,y+6),fill=(34,197,94,alpha))
    im.paste(overlay,(0,0),overlay)

def feature(d,xy,label,value,dark=False,width=820):
    x,y=xy
    rr(d,(x,y,x+width,y+96),'#153F2C' if dark else '#FFFFFF',18,None if dark else C['border'])
    text(d,(x+23,y+14),label,17,'#AFCDBA' if dark else C['muted'],True)
    text(d,(x+23,y+43),value,27,'white' if dark else C['green'],True)

def frame_at(t):
    index=next((i for i,s in enumerate(SCENES) if s['start']<=t<s['end']),11)
    scene=SCENES[index];local=t-scene['start'];duration=scene['end']-scene['start'];p=local/duration
    im=base(index);d=ImageDraw.Draw(im);kind=scene['screen'];stage=0
    if kind=='farm':stage=0 if p<.30 else 1 if p<.65 else 2
    if kind=='consent':stage=int(p>.47)
    if kind=='upload':stage=0 if p<.25 else 1 if p<.53 else 2 if p<.88 else 3
    if kind=='camera':stage=0 if p<.27 else 1 if p<.53 else 2
    displayed='result' if kind=='upload' and stage==3 else kind
    if kind=='intro':
        # Oversized brand mark makes a clear opening even on a classroom projector.
        icon_mark(im,(1340,285),288)
        text(d,(1484,628),'IMAGE  →  INSIGHT  →  RECORD',20,'#B7D5C1',True,'mm')
        rr(d,(114,775,852,850),'#153F2C',18)
        text(d,(142,796),'A source-based capstone presentation',26,'#DCFCE7',True)
    elif kind=='outro':
        icon_mark(im,(1358,262),258)
        text(d,(1487,577),'DermaSwine AI',44,'white',True,'mm')
        text(d,(1487,644),'PROJECT DEMONSTRATION',18,'#B7D5C1',True,'mm')
        text(d,(112,801),'Confirm findings with a licensed veterinarian.',27,'#DCFCE7',True)
    else:
        screen=get_ui(displayed,stage if displayed==kind else 0).copy()
        sd=ImageDraw.Draw(screen)
        if kind=='result':
            confidence=ease((local-.55)/2.2)
            rr(sd,(44,590,415,610),'white',0)
            rr(sd,(44,593,414,607),C['mint'],7)
            if confidence>0:
                rr(sd,(44,593,44+int(322*confidence),607),C['green'],7)
        if kind=='guidance':
            selected=min(3,int(p*4));yy=171+selected*118
            rr(sd,(24,yy,436,yy+103),None,18,C['accent'],3)
        if kind=='analytics':
            for x,y,total in [(24,170,3),(240,170,1),(24,301,2),(240,301,1)]:
                rr(sd,(x+12,y+5,x+180,y+73),'white',0)
                text(sd,(x+18,y+12),str(round(total*ease(local/1.5))),44,C['green'] if y==170 else C['red'] if x==24 else C['amber'],True)
        if kind=='upload' and stage==2:
            a=(local*180)%360;sd.arc((194,289,266,361),int(a),int(a+265),fill=C['accent'],width=6)
        if kind=='camera' and stage<2:
            scan_y=210+int(((local*.32)%1)*270)
            sd.line((68,scan_y,392,scan_y),fill='#75E29B',width=3)
        offset=int(24*(1-ease(local/.8)))
        phone(im,screen,offset,.94+.006*math.sin(local*.35))
        if kind=='consent':tap(im,1300,684,(local-duration*.47)/.8)
        if kind=='farm':
            feature(d,(112,693),'DEMO RECORD','DEMO-FARM-001  /  PIG-001')
            for v in (.30,.65):tap(im,1488,770,(local-duration*v)/.8)
        elif kind=='upload':
            feature(d,(112,693),'CONNECTED WORKFLOW','PIG-001 → Hosted YOLOv8 → Screening',width=875)
            tap(im,1488,580,(local-duration*.25)/.8)
        elif kind=='result':
            feature(d,(112,693),'ILLUSTRATIVE RESULT','Sarcoptic Mange  /  87% model confidence',True,width=875)
        elif kind=='guidance':
            labels=['Overview','Treatment','Management','Biosecurity']
            active=min(3,int(p*4));pill(d,(112,710),labels[active],C['mint'],C['green'],23)
        elif kind=='updated':
            feature(d,(112,693),'PIG-001  /  AFTER A LINKED SCREENING','Unknown → Suspected condition',False,width=875)
        elif kind=='history':feature(d,(112,693),'SAVED CONTEXT','SCR-DEMO-001  /  PIG-001',True)
        elif kind=='analytics':
            # Counts are internally consistent: 3 screenings, 2 suspected, 2 pigs.
            for k,(val,label) in enumerate([('3','SCREENINGS'),('2','SUSPECTED'),('2','TRACKED PIGS')]):
                x=112+k*265;rr(d,(x,675,x+242,800),'white',18,C['border'])
                text(d,(x+22,680),val,56,C['green'],True);text(d,(x+22,757),label,16,C['muted'],True)
        elif kind=='camera':feature(d,(112,693),'SECOND CAPTURE METHOD','Auto-capture → Analyze → Pause / Save',True,width=875)
    # Progress rail with chapter markers and a running time counter.
    d=ImageDraw.Draw(im);dark=index in DARK
    d.rectangle((112,1033,1808,1037),fill='#325940' if dark else '#CCDCCF')
    d.rectangle((112,1033,112+int(1696*t/SECONDS),1037),fill='#75E29B' if dark else C['green'])
    for s in SCENES:
        x=112+int(1696*s['start']/SECONDS);d.rectangle((x,1029,x+2,1041),fill='#75E29B' if dark else C['green'])
    text(d,(112,995),'CAPSTONE DEMO',16,'#B7D5C1' if dark else C['muted'],True)
    text(d,(1808,995),f'{int(t)//60:02d}:{int(t)%60:02d} / 03:00',16,'#B7D5C1' if dark else C['muted'],True,'ra')
    # Caption timing follows actual generated speech, split into readable phrases.
    caption=next((c['text'] for c in CAPTIONS if c['start']<=t<c['end']),None)
    if caption:
        overlay=Image.new('RGBA',(W,H));od=ImageDraw.Draw(overlay)
        rows=caption.split('\n');cy=914 if len(rows)==2 else 932
        maxw=max(od.textlength(v,font=font(27)) for v in rows)
        rr(od,((W-maxw)/2-25,cy-7,(W+maxw)/2+25,cy+len(rows)*37+8),(4,24,16,235),12)
        for j,row in enumerate(rows):text(od,(W/2,cy+j*37),row,27,'white',False,'ma')
        im.paste(overlay,(0,0),overlay)
    # A short dip smooths chapter cuts without changing the 180 second timeline.
    alpha=min(1,local/.32,(duration-local)/.22)
    if alpha<1:
        im=Image.blend(Image.new('RGB',(W,H),C['dark']),im,max(0,alpha))
    return im

def read_wav(path):
    with wave.open(str(path),'rb') as f:
        assert f.getsampwidth()==2
        channels=f.getnchannels();rate=f.getframerate()
        audio=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').astype(np.float32)/32768
    return audio.reshape(-1,channels).mean(axis=1),rate

def srt_time(s):
    ms=round(s*1000);h,ms=divmod(ms,3600000);m,ms=divmod(ms,60000);sec,ms=divmod(ms,1000)
    return f'{h:02d}:{m:02d}:{sec:02d},{ms:03d}'

def audio_and_captions():
    rate=48000;length=SECONDS*rate;voice=np.zeros(length,dtype=np.float32);captions=[];report=[]
    for i,scene in enumerate(SCENES):
        path=ROOT/'audio'/f'voice-{i:02d}.wav'
        samples,sample_rate=read_wav(path);assert sample_rate==rate
        limit=scene['end']-scene['start']-1.35
        if len(samples)/rate>limit:
            factor=(len(samples)/rate)/limit
            fitted=ROOT/'audio'/f'fitted-{i:02d}.wav'
            subprocess.run(['ffmpeg','-y','-v','error','-i',str(path),'-af',f'atempo={factor:.5f}','-ar',str(rate),'-ac','1',str(fitted)],check=True)
            samples,_=read_wav(fitted)
        samples*=.66/max(.01,float(np.max(np.abs(samples))))
        start=scene['start']+.65;idx=round(start*rate);voice[idx:idx+len(samples)]+=samples
        words=scene['voice'].split();chunks=[];chunk=[]
        for word in words:
            chunk.append(word)
            if len(' '.join(chunk))>66 or (len(chunk)>7 and word.endswith(('.', '?', ':'))):
                chunks.append(' '.join(chunk));chunk=[]
        if chunk:chunks.append(' '.join(chunk))
        weight=sum(len(c) for c in chunks);elapsed=start;duration=len(samples)/rate
        for chunk in chunks:
            span=duration*len(chunk)/weight
            # A subtitle line stays at about 45 characters.
            tokens=chunk.split();rows=['']
            for word in tokens:
                if len(rows[-1]+' '+word)>47:rows.append(word)
                else:rows[-1]=(rows[-1]+' '+word).strip()
            assert len(rows)<=2,(i,rows)
            captions.append({'start':elapsed,'end':elapsed+span,'text':'\n'.join(rows)})
            elapsed+=span
        report.append({'scene':i,'start':start,'voice_seconds':round(duration,3),'end':round(start+duration,3),'scene_end':scene['end']})
        assert start+duration<scene['end']-.3,report[-1]
    # Original low-level ambient score: slow chord pad, soft bell notes, no samples.
    timeline=np.arange(length,dtype=np.float32)/rate
    music=np.zeros(length,dtype=np.float32)
    chords=[(130.813,164.814,195.998,246.942),(110,130.813,164.814,195.998),(87.307,130.813,174.614,220),(97.999,146.832,195.998,246.942)]
    for k in range(15):
        a=k*12*rate;b=min(length,(k+1)*12*rate);tt=np.arange(b-a,dtype=np.float32)/rate
        env=np.minimum(1,tt/2)*np.minimum(1,(12-tt)/2)
        for j,hz in enumerate(chords[k%4]):
            music[a:b]+=.006*env*np.sin(2*np.pi*hz*tt+j*.8)
            music[a:b]+=.0015*env*np.sin(2*np.pi*hz*2*tt+j*.4)
    for k in range(90):
        a=k*2*rate;b=min(length,a+int(1.8*rate));tt=np.arange(b-a,dtype=np.float32)/rate
        hz=[523.251,659.255,783.991,987.767,783.991,659.255][k%6]
        music[a:b]+=.008*np.exp(-tt*3.4)*(1-np.exp(-tt*35))*np.sin(2*np.pi*hz*tt)
    fade=np.minimum(1,timeline/3)*np.minimum(1,(SECONDS-timeline)/4)
    mono=voice+music*fade
    stereo=np.stack([mono,voice+np.roll(music,240)*fade],axis=1)
    with wave.open(str(OUT/'mix.wav'),'wb') as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(rate)
        f.writeframes((np.clip(stereo,-.98,.98)*32767).astype('<i2').tobytes())
    srt='\n\n'.join(f"{i+1}\n{srt_time(c['start'])} --> {srt_time(c['end'])}\n{c['text']}" for i,c in enumerate(captions))+'\n'
    (OUT/'DermaSwine_AI_Demo_3min.srt').write_text(srt,encoding='utf-8')
    (OUT/'narration-timing.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    (OUT/'captions.json').write_text(json.dumps(captions,indent=2),encoding='utf-8')
    return captions

CAPTIONS=[]

def validate_timeline():
    assert len(SCENES)==12 and SCENES[0]['start']==0 and SCENES[-1]['end']==SECONDS
    assert all(a['end']==b['start'] for a,b in zip(SCENES,SCENES[1:]))
    assert W==1920 and H==1080 and FPS*SECONDS==5400
    source=(ROOT.parent/'src/services/YOLOService.js').read_text(encoding='utf-8')
    for label in ['healthy','exudative_epidermitis','sarcoptic_mange','swine_pox']:assert label in source
    print('Timeline passed: 12 contiguous scenes; 180 seconds; 5400 frames.',flush=True)

def render(preview=False):
    global CAPTIONS
    validate_timeline();CAPTIONS=audio_and_captions()
    for index,scene in enumerate(SCENES):
        t=scene['start']+(scene['end']-scene['start'])*.70
        frame_at(t).save(FRAMES/f'scene-{index:02d}.jpg',quality=94)
    thumb=frame_at(72);thumb.save(OUT/'DermaSwine_AI_Thumbnail.jpg',quality=95)
    contact=Image.new('RGB',(1920,3*360),'#FFFFFF')
    for i in range(12):
        img=Image.open(FRAMES/f'scene-{i:02d}.jpg').resize((480,270),Image.Resampling.LANCZOS)
        contact.paste(img,((i%4)*480,(i//4)*360))
        text(ImageDraw.Draw(contact),((i%4)*480+16,(i//4)*360+285),f"{i+1:02d}  {SCENES[i]['chapter']}",21,C['green'],True)
    contact.save(OUT/'storyboard-contact-sheet.jpg',quality=95)
    if preview:
        print('Preview frames, narration, captions, and contact sheet ready.',flush=True);return
    video=OUT/'silent.mp4'
    cmd=['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-threads','6',str(video)]
    with (OUT/'encode.log').open('wb') as log:
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stderr=log)
        try:
            for i in range(FPS*SECONDS):
                proc.stdin.write(frame_at(i/FPS).tobytes())
                if i%(FPS*5)==0:print(f'Rendering {i//FPS:03d}/180 seconds',flush=True)
            proc.stdin.close();code=proc.wait()
            if code:raise RuntimeError((OUT/'encode.log').read_text())
        except BaseException:
            proc.kill();proc.wait();raise
    final=OUT/'DermaSwine_AI_Demo_3min.mp4'
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(video),'-i',str(OUT/'mix.wav'),'-i',str(OUT/'DermaSwine_AI_Demo_3min.srt'),'-map','0:v:0','-map','1:a:0','-map','2:0','-c:v','copy','-c:a','aac','-b:a','192k','-af','loudnorm=I=-16:TP=-1:LRA=7','-ar','48000','-ac','2','-c:s','mov_text','-metadata','title=DermaSwine AI | Capstone Demonstration','-metadata','comment=Source-based animated walkthrough. Reconstructed UI and illustrative data; not recorded live inference.','-metadata:s:s:0','language=eng','-t','180','-movflags','+faststart',str(final)],check=True)
    print(f'Rendered: {final}',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');args=parser.parse_args()
    render(args.preview)
