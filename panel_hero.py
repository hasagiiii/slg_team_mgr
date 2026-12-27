"""Read 1920x1080 battle-result hero and treasure screenshots locally."""
import importlib
import json
from pathlib import Path
import re
import tempfile
import unicodedata
from functools import lru_cache

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parent / 'apk-1.0.7.0'
ATTRS = ('武力', '智力', '统率', '先攻')


def _selected_items(image):
    """Discard stale popups that still show a previously selected slot."""
    panels=importlib.import_module('battle-reader.panels').Panels
    out = {'hero': image.get('hero')}
    for slot in range(3):
        item=image.get('item'+str(slot))
        if item is not None and panels.selected(item,slot):
            out['item'+str(slot)]=item
    return out


@lru_cache(maxsize=1)
def _catalog():
    heroes = json.loads((ASSETS/'heroes.json').read_bytes())['heroes']
    return ({h['name']: h['mainSkill']['name'] for h in heroes},
            {r['name']:r['id'] for r in json.loads((ASSETS/'treasures.json').read_bytes())},
            {r['name']:r['id'] for r in json.loads((ASSETS/'tactics.json').read_bytes()) if r['name']})


def _strip(im, box, ink='gold'):
    rgb = np.asarray(im.crop(box).convert('RGB'),dtype=np.float32)
    red, green, blue = rgb.transpose(2,0,1)
    if ink=='gold':
        fg=np.minimum(red-110,red-blue-60)
    elif ink=='color':
        fg=np.maximum(np.minimum(red-106,red-blue-60),np.minimum(blue-115,blue-green-50))
    else:
        fg=rgb.min(axis=2)-145
    return Image.fromarray(np.clip(255-4*fg,0,255).astype('uint8'))


def _sheet(images, version):
    hero=images.get('hero') or Image.new('RGB',(1920,1080))
    crops=[_strip(hero,(1130,129,1330,201))]
    for x,y in ((1198,376),(1503,376),(1198,430),(1503,430)):
        crops.append(_strip(hero,(x,y,x+84,y+42),'white'))
    for j in range(3):
        cx=1295+j*174
        crops.append(_strip(hero,(cx-83,918,cx+83,956),'color'))
    for j in range(3):
        item=images.get(f'item{j}')
        cx=1221+j*205
        crops.append(_strip(hero,(cx-96,747,cx+96,789),'color'))
        if item is not None:
            crops.append(_strip(item,(896,406,978,450),'white'))
        else:
            crops.append(_strip(hero,(cx-89,508,cx-57,535),'white'))
    out=Image.new('L',(600,140*len(crops)),255)
    for n,crop in enumerate(crops):
        if version:crop=crop.point(lambda p:0 if p<150 else 255)
        scale=min(2.7,104/crop.height)
        crop=crop.resize((round(crop.width*scale),round(crop.height*scale)))
        out.paste(crop,(32,n*140+70-crop.height//2))
    return out


def read_overview(preview,cancel=None):
    """Read the six nameplates on the archived result image, including defeated cards."""
    if preview.size==(1920,1080):preview=preview.crop((0,192,1920,986))
    if preview.size!=(1920,794):return []
    xs=importlib.import_module('battle-reader.panels').XS
    reader=importlib.import_module('battle-reader.reader')
    sheet=Image.new('L',(800,300*len(xs)),255)
    for i,x in enumerate(xs):
        crop=preview.crop((x-104,305,x+40,343)).convert('L')
        sheet.paste(crop.point(lambda v:255-v).resize((432,114)),(40,300*i))
        # Include the adjacent numeric text to stabilize Windows OCR line detection.
        hp=preview.crop((x-105,349,x+55,380)).convert('L')
        sheet.paste(hp.point(lambda v:255-v).resize((320,62)),(470,300*i+30))
    with tempfile.TemporaryDirectory() as folder:
        root=Path(folder)
        sheet.save(root/'0000.png')
        rows=reader.recognize(root,cancel)
    names=['']*len(xs)
    for row in sorted(rows,key=lambda r:r['x']):
        i=int(row['y']//300)
        if 0<=i<len(names) and row['x']<300:names[i]+=re.sub(r'[^\u3400-\u9fff]','',row['text'])
    known=_catalog()[0]
    return [name if name in known else '' for name in names]


def _ocr(images,cancel):
    reader=importlib.import_module('battle-reader.reader')
    with tempfile.TemporaryDirectory() as folder:
        root=Path(folder)
        for i,im in enumerate(images):
            for n in range(2):
                reader.check_cancel(cancel)
                _sheet(im,n).save(root/f'{i*2+n:04}.png')
        rows=reader.recognize(root,cancel)
    data=[[['',''] for _ in range(14)] for _ in images]
    for r in sorted(rows,key=lambda row:row['x']):
        i,n=divmod(r['page'],2)
        text=unicodedata.normalize('NFKC',r['text'])
        data[i][int(r['y']//140)][n]+=re.sub(r'\s','',text)
    return data


def _number(value,limit):
    for t in value:
        t=t.translate(str.maketrans(']〕lOI','11101'))
        if re.fullmatch(r'\d{1,3}级?',t) and 0<int(t.rstrip('级'))<=limit:
            return int(t.rstrip('级'))


def _name(values,known):
    for value in values:
        if value in known:return value
    for value in values:
        candidates=[w for w in known if w and len(w)>=3 and len(w)==len(value) and sum(a!=b for a,b in zip(w,value))==1]
        if len(candidates)==1:return candidates[0]
    return ''


def _stars(im,hero=False):
    if not im:return None
    if hero:xs,y=(1352,1391,1430,1469,1508),169
    else:xs,y=(396,427,459,490,521),642
    states=[]
    for x in xs:
        a=np.asarray(im.crop((x-14,y-15,x+15,y+15)).convert('RGB'),dtype=np.int16)
        r,g,b=a.transpose(2,0,1)
        lit=int(((r>215)&(g>170)&(r-b>35)).sum())
        rim=int(((r>125)&(g>94)&(r-b>53)).sum())
        if lit>=205:states.append(1)
        elif lit<=80 and rim>=48:states.append(0)
        else:break
    # A blank card has no stars to count. Unlit outlines mean a real zero.
    if len(states)>=3 and states==sorted(states,reverse=True):return sum(states)


def _treasure_quality(item):
    if item is None:return None
    # The bottom band below the artwork carries the current promotion color.
    r,g,b=np.asarray(item.crop((370,668,566,704)),dtype=np.float32).mean(axis=(0,1))[:3]
    if r>b+55 and g>b+30 and r>g+8:return 4
    if b>g+30 and r>g+18 and b>r+7:return 3
    if b>r+30 and g>r+10:return 2
    return None


def read_heroes(images,cancel=None):
    """Read one result per supplied panel. Unknown strings are empty, stars nullable."""
    if not images:return []
    images=[_selected_items(image) for image in images]
    heroes,items,tactics=_catalog()
    innate={skill:hero for hero,skill in heroes.items() if skill}
    out=[]
    for row,im in zip(_ocr(images,cancel),images):
        name=_name(row[0],heroes)
        signature=_name(row[8],innate)
        if not name:name=innate.get(signature,'')
        elif signature and innate[signature]!=name:name=''
        stats={k:v for k,raw in zip(ATTRS,row[1:5]) if (v:=_number(raw,999))}
        spells=[_name(v,tactics) for v in row[5:8]]
        treasures=[]
        for j in range(3):
            item=im.get(f'item{j}')
            label=heroes.get(name,'') if j==0 else _name(row[8+2*j],items)
            # Innate treasure shares the hero's promotion. No star row on its card.
            treasures.append(dict(name=label,level=_number(row[9+2*j],10),stars=_stars(item) if j else None,
                                  quality=_treasure_quality(item) if j else None))
        out.append(dict(name=name,stats=stats,tactics=spells,stars=_stars(im.get('hero'),True),treasures=treasures))
    return out
