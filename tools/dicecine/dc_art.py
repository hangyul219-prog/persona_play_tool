# Gemini art (pure #00FF00 backgrounds) -> transparent, trimmed webp in tools/dicecine/art/
# usage: python -I -X utf8 tools/dicecine/dc_art.py <raw dir>
#   raw files: <series>_<name>.(webp|png) with series p3|p4|p5|all and name in SIZE; <series>_words is a sheet of four
#   lettering rows (top to bottom: success, critical, miss, fumble) split into w-win, w-crit, w-fail, w-fumble
import io,pathlib,re,sys
from PIL import Image
import numpy as np
RAW=pathlib.Path(sys.argv[1]);OUT=pathlib.Path(__file__).resolve().parent/'art';OUT.mkdir(exist_ok=True)
SIZE={'deco':('w',1600),'band':('w',1800),'burst':('h',300),'crack':('h',900),'words':('h',260)}# longest useful side, ~2x the CSS size
def key(im):
    a=np.asarray(im.convert('RGB')).astype(np.float32)/255;r,g,b=a[...,0],a[...,1],a[...,2]
    spill=g-np.maximum(r,b)# how much greener than its other channels a pixel is
    al=1-np.clip((spill-.12)/.30,0,1)
    g2=np.minimum(g,np.maximum(r,b)+.04)# despill: the art has no green, any green cast is background bleed
    m=min(im.size);c=int(.16*m);al[-c:,-c:]*=(spill[-c:,-c:]<.02)# Gemini's sparkle mark sits in the bottom-right corner
    return Image.fromarray((np.dstack([r,g2,b,al])*255+.5).astype(np.uint8),'RGBA')
def crop(im,pad=4):
    a=np.asarray(im)[...,3];ys,xs=np.where(a>8)
    return im.crop((max(0,xs.min()-pad),max(0,ys.min()-pad),min(im.width,xs.max()+pad+1),min(im.height,ys.max()+pad+1)))
def fit(im,side,n):
    s=n/(im.width if side=='w' else im.height)
    return im if s>=1 else im.resize((max(1,round(im.width*s)),max(1,round(im.height*s))),Image.LANCZOS)
def rows(im,k=4):
    on=(np.asarray(im)[...,3]>40).sum(axis=1)>2;runs=[];y=0;gap=max(3,im.height//60)
    while y<len(on):
        if on[y]:
            s=y;e=y
            while y<len(on) and (on[y] or (y-e)<gap):
                if on[y]:e=y
                y+=1
            runs.append((s,e+1))
        y+=1
    runs=sorted(sorted(runs,key=lambda r:r[1]-r[0])[-k:])# the k tallest bands are the words
    assert len(runs)==k,runs
    return[crop(im.crop((0,s,im.width,e))) for s,e in runs]
def save(im,name):
    b=io.BytesIO();im.save(b,'WEBP',quality=88,method=6);(OUT/f'{name}.webp').write_bytes(b.getvalue());print(name,im.size,len(b.getvalue())//1024,'KB')
for f in sorted(RAW.iterdir()):
    m=re.match(r'(p3|p4|p5|all)_(\w+)\.(webp|png)$',f.name)
    if not m or m.group(2) not in SIZE:continue
    th,n=m.groups()[:2];im=crop(key(Image.open(f)))
    if n=='words':
        for w,part in zip(['w-win','w-crit','w-fail','w-fumble'],rows(im)):save(fit(part,*SIZE[n]),f'{th}_{w}')
    else:save(fit(im,*SIZE[n]),f'{th}_{n}')
