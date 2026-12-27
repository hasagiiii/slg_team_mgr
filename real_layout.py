"""Infer legal formation layouts from opening effects, preserving ambiguous placements."""
from collections import Counter, defaultdict
from functools import lru_cache
from itertools import permutations
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent / 'apk-1.0.7.0'
ATLAS = json.loads((ROOT/'formation-boards.json').read_bytes())
SHAPES = json.loads((ROOT/'army-rules.json').read_bytes())['shapes']
EYES = json.loads((ROOT/'formation-icons/icons.json').read_bytes())
LABELS = ('左前','中前','右前','左后','中后','右后')
STONES = {p['name'] for p in ATLAS['pieces'].values()}
ROW_BONUS = re.compile(r'【([^【】]{1,12})】(?:的)?(免伤|增伤)(?:增加|提高|\+)(\d+(?:\.\d+)?)%')
STONE = re.compile(r'(?:【([^【】]{1,12})】)?(?:的|触发|装备)?(?:阵石)?【([^【】]{1,8})】(?:效果已施加|生效|效果生效|已生效)')


@lru_cache(maxsize=6)
def placements(shape):
    """Each entry covers an eye at most once even across multiple adjacent cells."""
    board=ATLAS['boards'][shape]
    pads={i for i,c in enumerate(''.join(board['matrix'])) if c=='1'}
    choices=defaultdict(list)
    for sid in board['stones']:
        piece=ATLAS['pieces'][str(sid)]
        for anchor in sorted(pads):
            y,x=divmod(anchor,9)
            cells=[(y+dy,x+dx) for dy,dx in piece['cells']]
            if not all(0<=c<9 and r*9+c in pads for r,c in cells):continue
            mask=sum(1<<(r*9+c) for r,c in cells)
            near=tuple(j for j,p in enumerate(board['eyes'])
                       if any(abs(r-p//9)<=1 and abs(c-p%9)<=1 for r,c in cells))
            choices[piece['name']].append((str(sid),anchor,mask,near))
    return choices


def solve(shape, names, allowed, counts):
    """Enumerate exact effect multisets. A piece may benefit two or three eyes."""
    board=ATLAS['boards'][shape]
    available=placements(shape)
    solutions=[]
    for order in permutations(range(3)):
        if any(order[j] not in allowed[n] for j,n in enumerate(names)):continue
        if len(names)<3 and list(order[len(names):])!=sorted(order[len(names):]):continue
        owners={order[j]:name for j,name in enumerate(names)}
        options=defaultdict(list)
        for name in sorted({stone for _,stone in counts}):
            for sid,anchor,mask,near in available.get(name,[]):
                affected=tuple((owners[j],name) for j in near if j in owners)
                if affected and all(counts[k] for k in affected):
                    for key in affected:options[key].append((sid,anchor,mask,affected))
        seen=set()
        def place(used,remaining,chosen):
            signature=tuple(sorted(chosen.items()))
            if signature in seen:return
            seen.add(signature)
            if not remaining:
                solutions.append(dict(positions=list(order),stones=dict(signature)))
                return
            if len(chosen)>=sum(row.count('1') for row in board['matrix'])//3:return
            need=min(remaining,key=lambda k:len(options[k]))
            for sid,anchor,mask,affected in options[need]:
                if used&mask or sid in chosen or any(not remaining[k] for k in affected):continue
                place(used|mask,remaining-Counter(affected),{**chosen,sid:anchor})
        place(0,counts,{})
    return solutions


def infer_layouts(lines, sides, split):
    tags={k:defaultdict(list) for k in sides}
    effects={k:Counter() for k in sides}
    missing=Counter()
    heroes={k:[h['name'] for h in s['heroes']] for k,s in sides.items()}
    section=None
    last={}
    fragments={}
    for idx,row in enumerate(lines,1):
        if row.get('round'):break
        text=row['text']
        label=text.strip('【】。:')
        if label in ('阵型效果','阵型加成','阵法效果'):
            section='shape';fragments.clear();continue
        if label in ('阵型阵石','阵石','阵石效果'):
            section='stone';last.clear();continue
        if label in ('武将战法','武将坐骑','武将战具','武将宝物','兵种特性','技术加成','建筑加成','被动阶段'):
            section=None;continue
        col=('attack' if row.get('x',0)<split else 'defense') if split is not None else None
        def owner(person):
            matches=[k for k,v in heroes.items() if person in v]
            return matches[0] if len(matches)==1 else col if col in matches else None
        bonus=ROW_BONUS.search(text)
        # The hero and percentage can be separate OCR boxes in either y order.
        # Anchor the evidence to the first box so the proof opens the same line.
        if section=='shape' and col and not bonus and row.get('y') is not None:
            if re.fullmatch(r'(?:【[^【】]+】)?生效,?【[^【】]+】|(?:免伤|增伤)(?:增加|提高|\+)\d+(?:\.\d+)?%[。.]?',text):
                prev=fragments.pop(col,None)
                if prev and prev[1].get('page')==row.get('page') and abs(prev[1]['y']-row['y'])<=10:
                    left,right=sorted((prev[1],row),key=lambda r:r['x'])
                    if left['x']<right['x']:
                        bonus=ROW_BONUS.search(left['text']+right['text'])
                if bonus:idx=prev[0]
                else:fragments[col]=(idx,row)
        if bonus and (section=='shape' or any('【'+v['name']+'】生效' in text for v in SHAPES.values())):
            who,kind,amount=bonus.groups()
            key=owner(who)
            if key:tags[key][who].append((idx,f'{kind}+{float(amount):g}%'))
        if section!='stone' and '阵石【' not in text:continue
        member=re.match(r'【([^【】]+)】',text)
        if member and (key:=owner(member[1])):
            last[key]=(idx,member[1])
        m=STONE.search(text)
        if not m:continue
        who,name=m.groups()
        fixed=False
        if name in ('圭臭','圭白','圭自'):
            details=''.join(v['text'] for v in lines[idx:idx+2])
            if '统率增加4' in details and '智力增加4' in details:
                name='圭臬';fixed=True
        key=owner(who) if who else col
        if not who and key in last and idx-last[key][0]<=4:
            who=last[key][1];fixed=True
        if not key or who not in heroes[key] or name not in STONES:
            if key or col:missing[key or col]+=1
            continue
        effects[key][who,name]+=1
        sides[key]['facts'].append(dict(category='阵石',label=who,value=f'{name} · 第 {effects[key][who,name]} 次',line=idx,estimated=fixed))

    for key,side in sides.items():
        shape=str(side['shape']);names=heroes[key]
        if not names or shape not in ATLAS['boards']:continue
        options={name:set(range(3)) for name in names}
        rows=SHAPES[shape]['rows']
        for who,items in tags[key].items():
            for idx,bonus in items:
                options[who]&={j for j,(_,desc) in enumerate(rows) if bonus in desc.split('、')}
        counts=effects[key]
        solutions=solve(shape,names,options,counts)
        notes=[]
        if missing[key]:notes.append(f'{missing[key]} 条阵石记录无法归属，请核对原图。')
        if not solutions and counts:
            notes.append('阵石覆盖与战报不完全吻合，仅保留站位候选，请手动核对阵石。')
            solutions=solve(shape,names,options,Counter())
        elif not counts:notes.append('未识别到阵石，暂留空。')
        if not solutions:notes.append('站位证据互相冲突，暂用默认站位。')
        elif len(solutions)>1:notes.append('多种布局符合记录，可切换候选或手动校正。')
        if not all(tags[key].get(n) for n in names):notes.append('部分阵型加成缺失，按武将位于阵眼推算。')
        labels=[LABELS[v-1] for v in EYES[shape]['order']]
        for j,n in enumerate(names):
            slots=sorted({s['positions'][j] for s in solutions})
            for idx,bonus in tags[key][n]:
                side['facts'].append(dict(category='站位',label=n,value=bonus+' · '+(' / '.join(labels[v] for v in slots) or '待核对'),line=idx,estimated=True))
        side['layouts']=solutions
        side['layoutNotes']=notes
        if solutions:side.update(solutions[0])
        side['facts'].sort(key=lambda v:v['line'])
