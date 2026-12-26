"""Read the two equipment cards in a normalized 1920x1080 hero panel."""
import importlib
import tempfile
from pathlib import Path
from functools import lru_cache
import re
import unicodedata
from collections import Counter,defaultdict

import numpy as np
from PIL import Image, ImageOps

import hero_kit

ICONS = {'weapon': (1180,161,1327,310), 'mount': (1180,634,1327,783)}
ITEMS = hero_kit.CATALOG['items']
SKILLS = hero_kit.CATALOG['skills']


@lru_cache(maxsize=2)
def _patterns(kind):
    found={}
    for item in ITEMS.values():
        icon=item['icon']
        if item['kind']!=kind or icon in found:continue
        with Image.open(hero_kit.ROOT/(icon+'.webp')) as original:
            art=original.convert('RGBA').resize((48,48), Image.Resampling.LANCZOS)
        mask=np.asarray(art)[:,:,3]>200
        pixels=np.float32(art.convert('L'))[mask]
        pixels-=pixels.mean()
        found[icon]=mask,pixels/max(1,np.sqrt(pixels@pixels))
    return found


def _ratings(image,kind):
    found={}
    l,t,r,b=ICONS[kind]
    for margin in (-2,0,2,4,6):
        region=image.crop((l+margin,t+margin,r-margin,b-margin))
        content=np.float32(region.convert('L').resize((48,48)))
        for icon,(mask,ref) in _patterns(kind).items():
            for source in (content,content[:,::-1]):
                v=source[mask];v-=v.mean()
                score=float(v@ref/max(1,np.sqrt(v@v)))
                found[icon]=max(score,found.get(icon,0))
    return sorted(((round(score,3),icon) for icon,score in found.items()),reverse=True)


def _quality(image,kind):
    y=ICONS[kind][3]
    rgb=np.asarray(image.crop((1150,y+8,1357,y+46)),dtype=np.int16)
    r,g,b=rgb.transpose(2,0,1)
    masks={2:(b>125)&(b>r+56)&(g>r+24),3:(b>130)&(b>g+48)&(r>g+25),
           4:(r>135)&(r>g+16)&(g>b+60),5:(r>155)&(r>g+72)&(r>b+64)&(g<b+35)}
    counts=sorted(((int(mask.sum()),q) for q,mask in masks.items()),reverse=True)
    return counts[0][1] if counts[0][0]>=45 and counts[0][0]>counts[1][0]*2 else None


def _mosaic(image):
    dst=Image.new('L',(1880,1580),255)
    for i,kind in enumerate(ICONS):
        top=(146,625)[i]
        region=image.crop((1410,top,1728,top+232))
        pixels=np.asarray(region,dtype=np.int16)
        r,g,b=pixels.transpose(2,0,1)
        lum=np.minimum(np.minimum(r,g),b)
        masks=[np.maximum.reduce([lum-105,3*(g-r)-45,3*(b-g)-40]),
               np.maximum.reduce([lum-80,4*(g-r)-45,3*(b-g)-40]),
               np.maximum.reduce([lum-90,4*(g-b)-60,4*(b-g)-45])]
        for j,m in enumerate(masks):
            dst.paste(Image.fromarray(np.clip(255-m*3,0,255).astype('uint8')).resize((572,418)),(40+620*j,40+i*740))
        y=ICONS[kind][3]
        name=image.crop((1143,y+5,1365,y+51))
        dst.paste(ImageOps.invert(ImageOps.autocontrast(name.convert('L'))).resize((444,92)),(40,i*740+510))
        red,green,blue=np.int16(name).transpose(2,0,1)
        for j,mask in enumerate((green-75,green-blue-30),1):
            dst.paste(Image.fromarray(np.clip(255-mask*4,0,255).astype('uint8')).resize((444,92)),(40+620*j,i*740+510))
    return dst


def _ocr(images,cancel):
    reader=importlib.import_module('battle-reader.reader')
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        for i,image in enumerate(images):
            reader.check_cancel(cancel)
            _mosaic(image).save(root/f'{i:04}.png')
        return reader.recognize(root,cancel)


def _columns(lines,index):
    source=defaultdict(list)
    for row in lines:
        y=row['y']-index*740
        if not 10<y<700:continue
        x=row['x']
        text=unicodedata.normalize('NFKC',re.sub(r'\s','',row['text']))
        source[int(x//620)].append((x,y,text))
    for rows in source.values():
        groups=[]
        for x,y,text in sorted(rows,key=lambda row:row[1]):
            if not groups or y-groups[-1][0]>26:groups.append((y,[]))
            groups[-1][1].append((x,text))
        yield [(y,''.join(s for _,s in sorted(parts))) for y,parts in groups]


def _model(image,kind,columns):
    scores=_ratings(image,kind)
    if scores[0][0]<.58:return None
    icons={icon for score,icon in scores if scores[0][0]-score<.08}
    quality=_quality(image,kind)
    matches=[(int(id_),item) for id_,item in ITEMS.items() if item['kind']==kind and item['icon'] in icons
             and (quality is None or quality==item['quality'])]
    if len(icons)>1:
        labels={item['name'] for _,item in matches if any(item['name'] in text for lines in columns for y,text in lines if y>475)}
        matches=[pair for pair in matches if pair[1]['name'] in labels]
    if not matches:return None
    # Equivalent purple horses exist under multiple IDs in the game catalog.
    _,first=matches[0]
    if all((v['name'],v['quality'],v['pools'])==(first['name'],first['quality'],first['pools']) for _,v in matches):
        return matches[0]


def _details(model,columns):
    values=defaultdict(Counter)
    labels=[set(),set()]
    for rows in columns:
        for y,text in rows:
            if y>475:continue
            for attr in hero_kit.ATTRS:
                if attr not in text:continue
                m=re.search(r'\+([0-9\]]{1,3})[.,·、]([0-9\]]{2})(?!\d)',text.replace('〕',']'))
                if m:
                    n=int(''.join(m.groups()).replace(']','1'))
                    if n>0:values[attr][n]+=1
            for slot,pool in enumerate(model['pools']):
                for code in pool:
                    skill=SKILLS[str(code)]
                    if any(name in text for name in [skill['name'],*skill.get('aliases',[])]):labels[slot].add(code)
    stats={attr:next(iter(counts)) for attr,counts in values.items() if len(counts)==1}
    skills=[next(iter(group)) if len(group)==1 else None for group in labels]
    if model['quality']==3 and model['kind']=='weapon' and all(skills):skills=[None,None]
    return stats if len(stats)<=2 else {},skills


def read_gear(images,cancel=None):
    """Return zero to two validated pieces per panel, preserving the input order."""
    if not images:return []
    if len(images)>6:raise ValueError('战报最多六位武将')
    reader=importlib.import_module('battle-reader.reader')
    reader.check_cancel(cancel)
    normalized=[im.convert('RGB').resize((1920,1080)) for im in images]
    lines=defaultdict(list)
    try:
        for row in _ocr(normalized,cancel):lines[row['page']].append(row)
    except reader.Cancelled:raise
    except (RuntimeError,OSError,TimeoutError,ValueError):pass
    result=[]
    for i,im in enumerate(normalized):
        reader.check_cancel(cancel)
        kit={}
        for index,kind in enumerate(ICONS):
            columns=list(_columns(lines[i],index))
            match=_model(im,kind,columns)
            if match:
                code,model=match
                stats,skills=_details(model,columns)
                kit[kind]={'id':code,'stats':stats,'skills':skills}
        result.append(hero_kit.checked(kit))
    return result
