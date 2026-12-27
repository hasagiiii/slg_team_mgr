"""Read battle-result images locally and associate them with the report roster."""
from collections import Counter
from functools import lru_cache
import json
from pathlib import Path
import re

import hero_kit
from team_ai import TREASURE_UPGRADES
from mail_config import Problem

KINDS=('hero','item0','item1','item2','gear')
IMAGE_KEY=r'(?:result|[0-5]-(?:hero|gear|item[0-2]))'
ASSETS=Path(__file__).resolve().parent/'apk-1.0.7.0'


def archive_panels(folder,dest,progress,cancel,count):
    from PIL import Image
    root=folder/'panels'
    if not root.is_dir() or root.resolve().parent!=folder.resolve():return None
    result={'cards':[],'images':[],'warnings':[]}
    if (root/'warning.txt').exists():result['warnings'].append('战果补采未全部完成，详情已保留。')
    def check():
        if cancel and cancel.is_set():raise Problem('已取消。')
    def image(key):
        check()
        src=root/(key+'.png')
        if not src.is_file() or src.resolve().parent!=root.resolve():return None
        with Image.open(src,formats=['PNG']) as im:
            if im.size!=(1920,1080):return None
            rgb=im.convert('RGB')
        # Keep the whole page for manual verification even if OCR fails.
        rgb.save(dest/('panel-'+key+'.webp'),quality=95,method=2)
        result['images'].append(key)
        return rgb
    overview=image('result')
    if overview is not None:
        try:
            from panel_hero import read_overview
            result['overview']=read_overview(overview.crop((0,192,1920,986)),cancel)
        except Exception:
            check()
            result['warnings'].append('战果总图姓名识别失败，按已核对的详情卡位排序。')
    frames={}
    for i in range(6):
        if progress:progress('panel-ocr',count,f'识别战果面板 {i+1}/6')
        frames[i]={k:im for k in KINDS if (im:=image(f'{i}-{k}')) is not None}
    result['cards']=_read_cards(frames,result['warnings'],cancel)
    if len(result['images'])<31:result['warnings'].append('部分战果截图缺失，未确认的字段沿用详情推算。')
    return result


def _read_cards(frames,warnings,cancel=None):
    def check():
        if cancel and cancel.is_set():raise Problem('已取消。')
    cards={i:{'index':i,'name':'','kit':{}} for i,f in frames.items() if 'hero' in f}
    for field in ('hero','gear'):
        indices=[i for i in cards if field in frames[i]]
        if not indices:continue
        check()
        try:
            if field=='hero':
                from panel_hero import read_heroes
                entries=read_heroes([frames[i] for i in indices],cancel)
                for i,v in zip(indices,entries):cards[i].update(v)
            else:
                from panel_gear import read_gear
                entries=read_gear([frames[i]['gear'] for i in indices],cancel)
                for i,v in zip(indices,entries):
                    for kind,piece in v.items():
                        if kind not in ('weapon','mount') or not piece:continue
                        try:hero_kit.checked({kind:piece})
                        except Problem:continue
                        cards[i]['kit'][kind]=piece
        except Exception:
            check()
            warnings.append(('武将与宝物' if field=='hero' else '战具与坐骑')+'识别不完整，请查看面板截图。')
    return list(cards.values())


def recover_panels(folder,report):
    """Fill gaps from archived WebPs for this reparse only. Never replace a known identity."""
    panels=report.get('panels') or {}
    cards={c['index']:c for c in panels.get('cards',[])}
    frames={}
    for i in range(6):
        card=cards.get(i,{})
        if (card.get('name') and card.get('stars') is not None and
                all(card.get('stats',{}).get(k) for k in hero_kit.ATTRS[:4]) and
                all(card.get('kit',{}).get(k,{}).get('stats') for k in ('weapon','mount'))):
            continue
        if not (folder/f'panel-{i}-hero.webp').is_file():continue
        for kind in KINDS:
            path=folder/f'panel-{i}-{kind}.webp'
            if not path.is_file() or path.resolve().parent!=folder.resolve():continue
            try:
                from PIL import Image
                with Image.open(path,formats=['WEBP']) as im:
                    if im.size==(1920,1080):rgb=im.convert('RGB')
                    else:
                        # Earlier archives cropped these regions from the same 1080p layout.
                        size,origin=((654,920),(1100,60)) if kind in ('hero','gear') else ((1523,892),(198,92))
                        if im.size!=size:continue
                        rgb=Image.new('RGB',(1920,1080))
                        rgb.paste(im,origin)
                    frames.setdefault(i,{})[kind]=rgb
            except (OSError,ImportError):continue
    if not frames:return
    warnings=panels.setdefault('warnings',[])
    for fresh in _read_cards(frames,warnings):
        i=fresh['index']
        old=cards.get(i,{})
        # Re-reading the very same indexed screenshot can lose the name to WebP compression.
        if not fresh['name']:
            if not old.get('name'):continue
            fresh['name']=old['name']
        elif old.get('name') and old['name']!=fresh['name']:continue
        if not old.get('name'):
            cards[i]=fresh
            continue
        merged={**fresh,**old,'name':fresh['name']}
        merged['stats']={**fresh.get('stats',{}),**old.get('stats',{})}
        merged['kit']=dict(old.get('kit',{}))
        for kind,piece in fresh.get('kit',{}).items():
            prior=merged['kit'].get(kind)
            if not prior:merged['kit'][kind]=piece
            elif prior['id']==piece['id'] and not prior.get('stats'):
                merged['kit'][kind]={**prior,'stats':piece['stats']}
        if old.get('stars') is None:merged['stars']=fresh.get('stars')
        cards[i]=merged
    panels['cards']=list(cards.values())
    report['panels']=panels


@lru_cache(maxsize=1)
def item_quality():
    return json.loads((ASSETS/'treasure-recommendations.json').read_bytes())['items']


@lru_cache(maxsize=256)
def archived_overview(path,mtime):
    """Old archives store only a cropped WebP. Cache just the six labels."""
    from PIL import Image
    from panel_hero import read_overview
    with Image.open(path,formats=['WEBP']) as image:
        return tuple(read_overview(image))


def overview_orders(panels,report):
    """Resolve screen halves by roster, keeping combat roles independent of screen side."""
    labels=panels.get('overview') or []
    if len(labels)!=6:return {}
    sides=('attack','defense')
    rosters={key:[h['name'] for h in report[key]] for key in sides}
    votes=set()
    for i,name in enumerate(labels):
        owners=[j for j,key in enumerate(sides) if name in rosters[key]]
        if len(owners)==1:votes.add(owners[0]^(i//3))
    if len(votes)!=1:return {}
    flip=votes.pop()
    orders={}
    for j,key in enumerate(sides):
        names=rosters[key]
        start=3*(j^flip)
        row=list(labels[start:start+3])
        # With two distinct confirmed names only one position remains possible.
        if len(names)!=3 or len(set(names))!=3:continue
        if row.count('')==1 and len(set(row))==3 and set(row)-{''}<=set(names):
            row[row.index('')]=(set(names)-set(row)).pop()
        if set(row)==set(names):orders[key]=[names.index(n) for n in row]
    return orders


def merge(cards,sides,db):
    """Only use identities confirmed by name or a unique innate treasure."""
    if not cards:return
    groups=('attack','defense')
    indexes={k:{h['name']:h for h in sides[k]['heroes']} for k in groups}
    entries=cards.get('cards',[])
    def side_of(entry):return groups[int(entry['index']>=3)]
    names=[(side_of(e),e.get('name')) for e in entries]
    # Some reports display the player's team on the left regardless of role.
    scores=[0,0]
    for col,name in names:
        owners=[k for k in groups if name in indexes[k]]
        if len(owners)==1:scores[int(owners[0]!=col)]+=1
    flip=int(scores[1]>scores[0])
    seen=Counter(names)
    for entry,(col,name) in zip(entries,names):
        key=groups[1-groups.index(col)] if flip else col
        h=indexes[key].get(name)
        if not h or seen[col,name]!=1 or (scores[0]==scores[1] and name in indexes['attack'] and name in indexes['defense']):continue
        items=entry.get('treasures') or []
        if items and items[0].get('name') and h.get('innateName') and items[0]['name']!=h['innateName']:continue
        entry['side']=key
        h['panelIndex']=entry['index']
        h['panelStats']=entry.get('stats',{})
        stars=entry.get('stars')
        base=db['heroes'].get(name,{})
        if base and type(stars) is int and 0<=stars<=base['byQuality'][0]['quality']+1:h['stars']=stars
        if items and items[0].get('level') in range(1,11):h['innateLevel']=items[0]['level']
        for kind,piece in entry.get('kit',{}).items():
            h['heroKit'][kind]=piece
            h['traits'][kind]=[sid for sid in piece['skills'] if sid]+[sid for sid in h['traits'][kind] if sid not in piece['skills']]
        resolved=[db['treasures'].get(t.get('name')) for t in items[1:3]]
        if len(resolved)==2 and all(resolved) and len(set(resolved))==2:
            other={id for v in indexes[key].values() if v is not h for id in v['items']}
            if not other.intersection(resolved):h['items']=resolved
        for sid,record in zip(resolved,items[1:3]):
            if not sid or sid not in h['items']:continue
            number=str(sid)
            if record.get('level') in range(1,len(db['levels'].get(number,[]))+1):h['itemLevels'][number]=record['level']
            stars=record.get('stars')
            quality=item_quality().get(number,{}).get('quality',0)
            promoted=record.get('quality')
            if promoted in TREASURE_UPGRADES and promoted>quality and number in TREASURE_UPGRADES[promoted]:
                h.setdefault('itemQuality',{})[number]=quality=promoted
            if type(stars) is int and 0<=stars<=quality+1:
                h.setdefault('itemStars',{})[number]=stars
        spells=[db['tactics'].get(t) for t in entry.get('tactics',[])]
        allowed={t['id'] for group in ('exclusiveTactics','commonTactics') for t in base.get(group,[])}
        if len(spells)==3 and len(set(spells))==3 and set(spells)<=allowed:h['tactics']=spells
    unmatched=sum('side' not in e for e in entries)
    if unmatched:cards['warnings'].append(f'{unmatched} 个面板未能核对武将身份，仅展示截图。')
