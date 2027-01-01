"""Extract replay inputs and line-numbered evidence from parsed battle reports."""
import json
import re
from functools import lru_cache
from pathlib import Path

import hero_kit
import stat_tech
from real_layout import infer_layouts

ROOT = Path(__file__).resolve().parent / 'apk-1.0.7.0'
SIDES = ('attack', 'defense')
HEADINGS = {'攻击阵容': 'attack', '进攻阵容': 'attack', '防御阵容': 'defense', '防守阵容': 'defense'}
SECTIONS = {'武将战法':'战法', '武将坐骑':'坐骑', '武将战具':'战具', '武将宝物':'宝物', '阵型阵石':'阵石'}
SLOTS = {'战具':'weapon', '坐骑':'mount'}
BRACKET = re.compile(r'【([^【】]{1,24})】')
LEVEL = re.compile(r'^(?:等级[:：]?|[（(]?Lv\.?|[（(]?)(10|[1-9])(?:级|[)）]|$)', re.I)


@lru_cache(maxsize=1)
def _catalog():
    def load(name):
        return json.loads((ROOT / (name+'.json')).read_bytes())
    rules=load('army-rules')
    db={'heroes':{v['name']:v for v in load('heroes')['heroes']},'arms':rules['arms'],
        'levels': load('treasure-levels')}
    for key in ('troops','shapes'):
        db[key]={v['name']:int(k) for k,v in rules[key].items() if v.get('name')}
    for key in ('treasures','tactics'):
        rows=load(key)
        db[key]={v['name']:v['id'] for v in rows if v.get('name')}
        db[key+'_by_id']={v['id']:v for v in rows if v.get('name')}
    db['traits']={}
    for key,v in hero_kit.CATALOG['skills'].items():
        for name in [v['name'], *v.get('aliases',[])]:
            db['traits'].setdefault(name,[]).append(int(key))
    return db


def review_options(inferred):
    """Keep observed loadouts separate from catalog alternatives, even in mirror matches."""
    db=_catalog()
    items=db['treasures_by_id']
    tactics=db['tactics_by_id']
    current={side:[] for side in SIDES}
    choices={}
    effects={}
    for side in SIDES:
        for hero in inferred[side]['heroes']:
            name=hero['name']
            base=db['heroes'].get(name,{})
            allowed=[t['id'] for group in ('exclusiveTactics','commonTactics')
                     for t in base.get(group,[]) if t['id'] in tactics]
            choices[name]=[tactics[i]['name'] for i in allowed]
            for i in allowed+hero['tactics']:
                effects[tactics[i]['name']]=tactics[i]['effect']
            levels=base['byQuality'][0]['skillLevels'] if base else []
            observed=[{'名称':items[i]['name'],'等级':hero['itemLevels'].get(str(i)),
                       '星级':hero.get('itemStars',{}).get(str(i))} for i in hero['items']]
            current[side].append({'武将':name,'固定自带':hero['innateName'],'自带等级':hero['innateLevel'],
                                  '自带满级参考':levels[-1]['description'] if levels else None,
                                  '自由宝物':observed,'战法':[tactics[i]['name'] for i in hero['tactics']],
                                  '加点':hero['points'],'面板':hero.get('panelStats'),
                                  '加点来源':{'approx':'近似试算，待校验','panel':'面板推算'}.get(
                                      hero.get('pointsSource'),'战报原文' if hero['points'] else '未知')})
    opponents=[]
    for h in db['heroes'].values():
        if not h['isUnlock']:continue
        levels=h['byQuality'][0]['skillLevels']
        opponents.append([h['name'],h['camp'],h['soldierTypes'],h['cost'],h['mainSkill']['name'],
                          levels[-1]['description'] if levels else None])
    troops={i:name for name,i in db['troops'].items()}
    return {'本场识别配置':current,'可选战法':choices,'战法效果':effects,
            '本场兵种':{side:troops.get(inferred[side]['troop']) for side in SIDES},
            '对手候选（姓名、阵营、适配兵系、御、自带宝物、满级参考）':opponents,
            '自由宝物图鉴（名称、品质、等级、类型、发动率%、效果）':[
                [t[k] for k in ('name','grade','level','type','chance','effect')] for t in items.values()]}


def _fact(side, category, label, value, line, estimated=False):
    side['facts'].append(dict(category=category,label=label,value=str(value),line=line,estimated=bool(estimated)))


def _opening(side, text, i, db):
    # The right column sometimes has a closing brace in place of the OCR bracket.
    text = re.sub(r'【([^【】}]{1,12})}(?=效果生效)', r'【\1】', text)
    morale=re.search(r'战意(?:值)?[:：]?(\d{1,3})(?!\d)',text)
    if morale and int(morale[1])<=100 and side['morale'] is None:
        side['morale']=int(morale[1])
        _fact(side,'队伍','战意',morale[1],i)
    for name in BRACKET.findall(text):
        for field,key,label in [('shape','shapes','阵型'), ('troop','troops','兵种')]:
            if side[field] is None and name in db[key]:
                side[field]=db[key][name]
                _fact(side,'队伍',label,name,i)
    research=side['research']
    for key,rule in stat_tech.RULES.items():
        if key in research or ('【'+rule['name']+'】' not in text and not (rule['name']=='雄杰' and '【难杰】' in text)):
            continue
        m=re.search(rule['stat']+r'(?:增加|提高|\+)(\d{1,3})(?![\d.%])',text)
        if m and '武将' in text:
            level,rem=divmod(int(m[1]),rule['perLevel'])
            if not rem and level<=rule['maxLv']:
                research[key]=level
                _fact(side,'科技',rule['name'],f"{level}级（{rule['stat']}+{m[1]}）",i,True)
    for key,rule in db['arms'].items():
        if key in research or rule['name'] not in text:continue
        if key=='4' and re.match(r'【弦惊[】}]满级效果生效,?【弓兵系[】}]队伍武将武力/智力/',text):
            research[key]=rule['maxLv']
            _fact(side,'科技',rule['tech'],f"{rule['maxLv']}级（满级效果生效）",i,True)
            continue
        m=re.search(r'队伍武将(?:武力|统率|智力)提高(\d{1,2}(?:\.\d+)?)%',text)
        if m and rule['rates'].count(float(m[1]))==1:
            level=rule['rates'].index(float(m[1]))
            research[key]=level
            _fact(side,'科技',rule['tech'],f"{level}级（{rule['name']}+{m[1]}%）",i,True)
    m=re.search(r'对([魏蜀吴群])阵营部队造成伤害提高(\d{1,2}(?:\.\d+)?)%,受到伤害降低(\d{1,2}(?:\.\d+)?)%',text)
    if m and 'totem'+m[1] not in research:
        for level in range(11):
            if (float(m[2]),float(m[3]))==(level*12/10,level*8/10):
                research['totem'+m[1]]=level
                _fact(side,'建筑',m[1]+'图腾',f'{level}级（增伤{m[2]}%，减伤{m[3]}%）',i,True)
                break


def _piece(side, hero, kind, name, i, estimated, text, db):
    slot=SLOTS[kind]
    candidates=[(int(k),v) for k,v in hero_kit.CATALOG['items'].items() if v['kind']==slot and v['name']==name]
    if candidates:
        if slot in hero['heroKit']:return
        _fact(side,kind,hero['name'],name,i,estimated)
        if len(candidates)==1:
            attrs={}
            for stat,v in re.findall(r'(武力|智力|先攻|统率|攻城)\+(\d{1,4}(?:\.\d{1,2})?)(?![\d.%])',text):
                if 0<float(v) and len(attrs)<2:attrs[stat]=round(float(v)*100)
            hero['heroKit'][slot]=dict(id=candidates[0][0],stats=attrs,skills=[None,None])
        return
    possible=[skill for skill in db['traits'].get(name,[]) if any(
        v['kind']==slot and any(skill in p for p in v['pools']) for v in hero_kit.CATALOG['items'].values())]
    if len(possible)==1 and possible[0] not in hero['traits'][slot]:
        hero['traits'][slot].append(possible[0])
        _fact(side,kind,hero['name']+' · 词条',name,i,estimated)


def _equipment(side, hero, tail, section, i, estimated, db):
    for m in BRACKET.finditer(tail):
        name=m[1]
        prefix=tail[:m.start()]
        kind=next((k for k in ('战具','坐骑','战法','宝物') if k in prefix),section)
        lv=LEVEL.match(tail[m.end():])
        level=int(lv[1]) if lv else None
        if kind in SLOTS:
            _piece(side,hero,kind,name,i,estimated,tail,db)
        elif kind=='战法' and name in db['tactics']:
            sid=db['tactics'][name]
            if sid not in hero['tactics'] and len(hero['tactics'])<3:
                hero['tactics'].append(sid)
                _fact(side,'战法',hero['name'],name,i,estimated)
        elif kind=='宝物' or '触发' in prefix:
            if name==hero['innateName']:
                if level and hero['innateLevel'] is None:
                    hero['innateLevel']=level
                    _fact(side,'宝物',hero['name']+' · 自带等级',f'{name} {level}级',i,estimated)
                continue
            sid=db['treasures'].get(name)
            if not sid or '自带' in prefix:continue
            if sid not in hero['items'] and len(hero['items'])<2:
                hero['items'].append(sid)
                _fact(side,'宝物',hero['name']+' · 自由',name,i,estimated)
            if level and sid in hero['items'] and str(sid) not in hero['itemLevels']:
                hero['itemLevels'][str(sid)]=level
                _fact(side,'宝物',hero['name']+' · '+name,f'{level}级',i,estimated)


def _infer_level(side, hero, text, i, db, last):
    # Use only fixed parameters with a single matching catalog level. Damage,
    # recovery and attribute-scaled buffs cannot establish a treasure's level.
    if hero['innateName']=='麈尾扇' and hero['innateLevel'] is None:
        m=re.search(r'的(兵力策反|智力暴击率)增加([\d.]+)%.*每层\2%',text)
        if m:
            index=int(m[1]=='智力暴击率')
            levels={q['level'] for v in db['heroes'][hero['name']]['byQuality'] for q in v['skillLevels']
                    if q['parameters'][index]==m[2]+'%'}
            if len(levels)==1:
                hero['innateLevel']=levels.pop()
                _fact(side,'宝物',hero['name']+' · 麈尾扇',f"{hero['innateLevel']}级（每层{m[2]}%）",i,True)
    if '【天子冕】效果已施加' in last and '11407' not in hero['itemLevels'] and 11407 in hero['items']:
        m=re.search(r'的统率增加(\d+)\(',text)
        if m:
            levels=[n for n,row in enumerate(db['levels']['11407'],1) if row['effect'].startswith('统率增加'+m[1]+'点')]
            if len(levels)==1:
                hero['itemLevels']['11407']=levels[0]
                _fact(side,'宝物',hero['name']+' · 天子冕',f'{levels[0]}级（统率+{m[1]}）',i,True)


def _fit_points(gaps,limit):
    """Minimize squared panel error with nonnegative integer points and a cap."""
    points=[0]*len(gaps)
    # Adding one point saves 2 * remaining gap - 1 squared error. Each
    # successive point on the same stat saves less, so greedy is optimal.
    for _ in range(limit):
        i=max(range(len(gaps)),key=lambda j:gaps[j]-points[j])
        if gaps[i]<=points[i]:break
        points[i]+=1
    return points


def _opening_estimates(lines, roster):
    """Only reversible preparation bonuses, never later combat observations."""
    found={}
    section=None
    anchor=None
    for i,row in enumerate(lines,1):
        text=row['text']
        if row.get('round') or '战斗阶段' in text:break
        label=text.strip('【】。:')
        if label in SECTIONS:
            section=SECTIONS[label]
            if section=='宝物':break
            anchor=None
            continue
        if section not in ('阵石','战法'):continue
        effect=re.fullmatch(r'【([^】]+)】的【([^】]+)】效果已施加。?',text)
        if effect:
            anchor=(*effect.groups(),i)
            continue
        if not anchor:continue
        name,source,start=anchor
        if i-start>2:continue
        # A detached second stat is usable only in a complete two-line stone pair.
        m=re.fullmatch(r'(?:【([^】]*)】)?的(武力|智力|统率|先攻)(增加|提高)(\d+(?:\.\d+)?)(%?)\((\d+(?:\.\d+)?)\)。?',text)
        if section=='阵石' and name not in roster and m and m[1]:
            name=m[1]
            anchor=(name,source,start)
        if not m or (m[1] and m[1]!=name) or len(roster.get(name,{}))!=1:
            anchor=None
            continue
        stat,amount,total=m[2],float(m[4]),float(m[6])
        estimates={}
        if section=='战法' and i==start+1:
            if source=='趁火打劫' and stat=='武力' and m[5] and amount==3:
                estimates[stat]=total/1.03
            if source=='观星知命' and stat=='统率' and not m[5] and 30<=amount<=165:
                estimates.update(统率=total-amount,智力=amount/.33)
        if section=='阵石' and not m[5]:
            pair={'将威':('统率','武力'),'圭臬':('统率','智力'),'圭臭':('统率','智力')}.get(source)
            if pair and amount==4 and stat==pair[i-start-1]:
                if i==start+1:
                    first=total-amount
                    continue
                estimates={pair[0]:first,stat:total-amount}
            elif source=='威武' and m[1]==name and amount==6 and i==start+1:
                estimates[stat]=total-amount
        anchor=None
        for key,value in estimates.items():
            if 70<=value<=500:
                found.setdefault(name,{}).setdefault(key,(int(value),i))
    return found


def _panel_points(side,hero,db,camp_rates,opening=None):
    """Fit the integer hero panel using the same defaults as the replay."""
    if hero['points'] is not None:return
    panel=hero.get('panelStats') or {}
    inferred=not panel and opening
    if inferred:panel={key:v for key,(v,_) in opening.items()}
    level=hero.get('level')
    qualities=db['heroes'].get(hero['name'],{}).get('byQuality',[])
    attrs=hero_kit.ATTRS[:4]
    known={k for k in attrs if type(panel.get(k)) is int and panel[k]>0}
    if not known or not qualities or type(level) is not int or not 1<=level<=50:return
    notes=[]
    if len(known)<4:notes.append('缺失属性留空，不分配点数')
    tier=hero.get('tier')
    if tier is None and len(qualities)>1:notes.append('按初始品质')
    if hero.get('stars') is None:notes.append('按零星')
    quality=next((q for q in qualities if q['quality']==tier),None) if tier is not None else qualities[0]
    if not quality:return
    equipment=[]
    if level>=30:
        for label,kind in SLOTS.items():
            stats=hero['heroKit'].get(kind,{}).get('stats')
            if not stats:notes.append(label+'属性按零')
            else:equipment.append(stats)
    # Result panels display opening stats (before tactics and the max-level
    # bow passive). Invert the same flat + additive percentage stages as drill.js.
    research=side['research']
    arm=str((side.get('troop') or 0)//1000)
    camp=camp_rates.get(hero['name'],set())
    boosted=(len(camp)==1 and arm in db['arms'] and arm in research
             and stat_tech.RULES.keys()<=research.keys())
    if boosted:
        tech=stat_tech.bonuses(research)
        family=db['arms'][arm]['rates'][research[arm]]
        camp_rate=next(iter(camp))
    if inferred:
        if not boosted:return
        notes.append('缺面板，按战前属性回推，可能包含其他加成')
        for key,(value,line) in opening.items():
            _fact(side,'战前属性',hero['name'],f'{key}约{value}',line,True)
    estimates={}
    for name,base,growth in quality['stats']:
        fixed=round(base*10000)+round(growth*10000)*(level-1)+100*sum(s.get(name,0) for s in equipment)
        if name not in known:continue
        if boosted:
            rate=100+camp_rate+(10 if name=='先攻' else family)
            # Use the center of the integer panel's truncation interval.
            estimate=(panel[name]+.5)*100/rate-tech[name]-fixed/10000
            estimates[name]=round(estimate)
        else:estimates[name]=panel[name]-fixed//10000
    gaps=[estimates.get(k,0) for k in attrs]
    promotions=sum(q+2 for q in range(qualities[0]['quality'],quality['quality']))
    limit=10*(level//10+promotions+(hero.get('stars') or 0))
    points=_fit_points(gaps,limit)
    if points!=gaps:notes.append('面板差值无法直接分配，按最小平方误差拟合')
    hero['points']=points
    hero['pointsSource']='approx' if notes else 'panel'
    label='近似加点' if notes else '面板推算'
    allocation='、'.join(f'{k}+{v}' for k,v in zip(attrs,points))
    if boosted:allocation+='（已反推阵营、兵种与科技加成）'
    proof=min(line for _,line in opening.values()) if inferred else 0
    _fact(side,'加点',hero['name'],'。'.join([f'{label} {sum(points)}/{limit} 点，{allocation}',*notes]),proof,True)


def _treasure_owner(lines,index,roster,db,triggers):
    # A damaged name alone never selects a unit. Accept only named trigger
    # evidence or the item's own distinctive, immediately following buff.
    m=re.fullmatch(r'[^】]{1,14}】的【([^】]+)】效果已施加。?',lines[index]['text'])
    if not m or m[1] not in db['treasures']:return
    name=m[1]
    candidates=set(triggers.get(name,()))
    nxt=lines[index+1] if index+1<len(lines) else {}
    effect=db['treasures_by_id'][db['treasures'][name]]['effect']
    if not nxt.get('round'):
        for prefix,pattern in [('连击增加',r'的连击率增加'),
                               ('普攻系数增加',r'获得效果[:.]普攻系数增加'),
                               ('受到技能伤害时当次伤害降低',r'获得效果[:.]受到技能伤害降低')]:
            if effect.startswith(prefix):
                owner=re.match(r'【([^】]+)】'+pattern+r'[0-9.]+%',nxt.get('text',''))
                if owner:candidates.add(owner[1])
    if len(candidates)==1:
        owner=candidates.pop()
        if len(roster.get(owner,{}))==1:return owner,name


def infer(report):
    """Return both sides without mutating the report. Evidence lines are one-based."""
    db=_catalog()
    lines=report.get('lines',[])
    result={k:dict(heroes=[],shape=None,troop=None,morale=None,research={},facts=[]) for k in SIDES}
    roster={}
    anchors={}
    for key,side in result.items():
        for member in report.get(key,[])[:3]:
            name=member['name']
            entry=db['heroes'].get(name,{})
            innate=entry.get('mainSkill',{}).get('name')
            hero=dict(**member,id=entry.get('id'),items=[],itemLevels={},tactics=[],points=None,
                      innateName=innate,innateLevel=None,heroKit={},traits={'mount':[],'weapon':[]})
            side['heroes'].append(hero)
            roster.setdefault(name,{})[key]=hero
    for i,row in enumerate(lines,1):
        key=row.get('side')
        if row.get('kind')=='member' and key in result:
            anchors[key]=row.get('x',0)
            hero=roster.get(row['name'],{}).get(key)
            if hero:
                _fact(result[key],'武将',hero['name'],f"{hero['level']}级 · 兵力{hero['troops']}",i)
                if hero['innateName']:_fact(result[key],'宝物',hero['name']+' · 自带',hero['innateName']+'（图鉴）',i,True)
    split=sum(anchors.values())/2 if len(set(anchors.values()))==2 else None
    # Explicit troop declarations outrank incidental names in earlier sections.
    # Use the same side as the structured comparison, even without both column anchors.
    for i,row in enumerate(lines,1):
        event=row.get('event') or {}
        key=event.get('targetSide')
        if (row.get('round') or event.get('kind')!='setting' or event.get('stat')!='兵种'
                or key not in result or result[key]['troop'] is not None):continue
        name=event.get('value')
        if name in db['troops']:
            result[key]['troop']=db['troops'][name]
            _fact(result[key],'队伍','兵种',name,i)
    camp_rates={}
    triggers={}
    for row in lines:
        if row.get('round'):
            hit=re.match(r'^【([^】]+)】的([^【】]+)触发(?:成功|失败)',row['text'])
            if hit and hit[2] in db['treasures']:
                triggers.setdefault(hit[2],set()).add(hit[1])
        event=row.get('event') or {}
        name=event.get('target')
        if (not row.get('round') and event.get('scope')=='阵营加成' and event.get('unit')=='%'
                and event.get('amount') in (3,10) and len(roster.get(name,{}))==1):
            camp_rates.setdefault(name,set()).add(event['amount'])
    section=active=None
    for index,row in enumerate(lines):
        i=index+1
        text=row['text']
        label=text.strip('【】。:')
        if label in HEADINGS:
            active=HEADINGS[label]
            continue
        if label in SECTIONS:
            section=SECTIONS[label]
            continue
        if row.get('round'):section=None
        col=('attack' if row.get('x',0)<split else 'defense') if split is not None else active
        event=row.get('event') or {}
        if event.get('stat')=='兵种' and event.get('targetSide') in result:col=event['targetSide']
        if not row.get('round') and col and not section:
            _opening(result[col],text,i,db)
        previous=lines[index-1] if index else {}
        last=previous.get('text','')
        if (text.startswith('的【') and re.fullmatch(r'【[^】]+】',last) and previous.get('page')==row.get('page')
                and abs(previous.get('y',0)-row.get('y',0))<=12):text=last+text
        actor=re.match(r'^【([^【】]{1,12}?)(?:】|(?=的【))',text)
        if section=='宝物' and (not actor or actor[1] not in roster):
            recovered=_treasure_owner(lines,index,roster,db,triggers)
            if recovered:
                owner,name=recovered
                key,hero=next(iter(roster[owner].items()))
                _equipment(result[key],hero,f'的【{name}】效果已施加','宝物',i,True,db)
                continue
        if not actor:continue
        owners=roster.get(actor[1],{})
        estimated='】' not in actor[0] or actor[1] not in re.sub(r'\s','',row.get('raw',text))
        tail=text[actor.end():]
        if not owners and section in SLOTS and i<len(lines) and '效果已施加' in tail:
            # Only repair a missing OCR name when the following self-buff agrees.
            nxt=lines[i]['text']
            owner=re.match(r'【([^】]+)】获得效果:普攻系数增加',nxt)
            if owner and '【奋击】' in tail:
                owners=roster.get(owner[1],{})
                estimated=True
        key=next(iter(owners)) if len(owners)==1 else col if split is not None and col in owners and not row.get('round') else None
        if not key:continue
        hero=owners[key]
        side=result[key]
        # 毦 is often omitted or misread. Accept only a unique owner and
        # two matching opening effects. Never infer a level from the bonus.
        if (section=='宝物' and len(owners)==1 and not row.get('round')
                and re.fullmatch(r'使(?:用)?宝物【白(?:聒)?兵符】。?',tail)
                and '白毦兵符' in db['treasures'] and index+2<len(lines)):
            effects=[re.match(rf'^【{re.escape(actor[1])}】的{kind}增加([0-9]+(?:\.[0-9]+)?)%',following['text'])
                     if not following.get('round') else None
                     for kind,following in zip(('反刃','承疗'),lines[index+1:index+3])]
            if all(effects) and effects[0][1]==effects[1][1]:
                tail='使用宝物【白毦兵符】'
                estimated=True
        if section=='宝物' and '鹦鹉战衤刨效果' in tail:
            tail=tail.replace('鹦鹉战衤刨效果','鹦鹉战袍】效果')
            estimated=True
        if '加点' in tail:
            attributes=dict(re.findall(r'(武力|智力|统率|先攻)[:+](\d{1,3})',tail))
            if len(attributes)==4:
                hero['points']=[int(attributes[k]) for k in hero_kit.ATTRS[:4]]
                _fact(side,'加点',hero['name'],'、'.join(k+'+'+v for k,v in attributes.items()),i)
        if not any(tag in tail for tag in ('来自','施加给','发动普通攻击','发动武力攻击','发动智力攻击','对【','为【')):
            _equipment(side,hero,tail,section,i,estimated,db)
        _infer_level(side,hero,text,i,db,last)
    opening=_opening_estimates(lines,roster)
    from result_panels import merge, overview_orders
    merge(report.get('panels'),result,db)
    overview=overview_orders(report.get('panels') or {},report)
    for key,side in result.items():
        heroes=side['heroes']
        cards=[h.get('panelIndex') for h in heroes]
        previous=None
        if (heroes and all(type(i) is int and 0<=i<6 for i in cards)
                and len(set(cards))==len(heroes) and len({i//3 for i in cards})==1):
            previous=sorted(range(len(heroes)),key=cards.__getitem__)
        order=overview.get(key,previous)
        if order is not None:
            if previous and previous!=order:side['previousSlots']=previous
            side['sourceSlots']=order
            side['heroes']=[heroes[j] for j in order]
        for hero in side['heroes']:
            _panel_points(side,hero,db,camp_rates,opening.get(hero['name']))
            for kind,piece in hero['heroKit'].items():
                model=hero_kit.CATALOG['items'][str(piece['id'])]
                for skill in hero['traits'][kind]:
                    if kind=='weapon' and model['quality']==3 and any(piece['skills']):break
                    for slot,pool in enumerate(model['pools']):
                        if piece['skills'][slot] is None and skill in pool:
                            piece['skills'][slot]=skill
                            break
        side['facts'].sort(key=lambda v:v['line'])
    infer_layouts(lines,result,split)
    return result
