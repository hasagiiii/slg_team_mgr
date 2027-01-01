"""Offline parsing of de-duplicated battle OCR. Keep one source location per row."""

import math
import re
import unicodedata


_STATS_NOTE = (
    '净兵损为开场兵力减末次余兵。累计受损包括治疗后再次损失的兵力，不含盾甲抵挡。'
    '攻击按明确发起的攻击记录计次，伤害和暴击只计能与目标兵损配对的攻击，'
    '控制只计明确施加的控制状态。无法确认来源的兵损另列。恢复数值缺字时按余兵差额校验补全，识别可能有误，请以原图为准。'
)
_HEADINGS = {'攻击阵容': 'attack', '进攻阵容': 'attack', '防守阵容': 'defense', '防御阵容': 'defense'}
_PHASES = {'队伍信息', '准备阶段', '被动阶段', '指挥阶段', '普攻阶段', '主动阶段',
           '追击阶段', '结算阶段', '战斗结束', '战斗开始', '回合结束'}
_CONTROLS = {'怯战', '失策', '内讧', '难愈', '挑衅', '虚弱', '眩晕', '震慑', '缴械', '沉默', '混乱', '技穷', '嘲讽', '计穷', '禁锢', '恐惧'}
_ROUND = re.compile(r'^(?:战斗阶段[一—–\-·:]?)?第([0-9零一二三四五六七八九十]{1,3})回合(?:开始)?$')
_HERO = r'[\u3400-\u9fffA-Za-z·]{1,12}'
_MEMBER = re.compile(rf'【?({_HERO})】?(\d{{1,3}})级[，,]?兵力:?(\d{{1,7}})(?!\d)')
_STRIKE = re.compile(rf'^【?({_HERO})】?对【?({_HERO})】?发动(普通|武力|智力|谋略|兵刃)?攻击')
_CONTROL = re.compile(rf'^【?({_HERO})】?为【?({_HERO})】?施加【({_HERO})】(?:效果)?[。.]?$')
_HEALER = r'(?:【[^】]{0,12}】为(?=【[^】]{0,12}】恢复兵力))?'
_CAUSE = r'(?:的兵力策反|的兵力招降|由于受伤影响,?|受到反刃|受到(?:【[^】]{1,12}】|溅射)伤害,?)'
_CHANGE = re.compile(
    rf'^{_HEALER}【?({_HERO}?)】?({_CAUSE})?(损失|恢复)兵力:?'
    r'(\d{1,7})(暴击)?(?:\((\d{1,7})\)|M(?=.*已溃灭)|(?=[。.,]|$))'
)
_NUMBER = re.compile(
    r'(兵力:?(?=[\d\]])|增加|降低|提高|减少|战意值|抵挡了|获得|每层|第|【[^【】\]]{1,12}】(?=[\d\]]{1,3}级)|\()'
    r'([\d\]]+(?:\.[\d\]]+)?)(?=[%层级回)兵暴。M(,]|$)'
)
_NAMES = re.compile(r'【([^【】]{1,12})】')
_VICTORY = re.compile(r'^(攻击方|进攻方|防守方|防御方|攻方|守方)(?:战斗)?(获胜|胜利|战败|失败|全军覆没)$')


def _clean(raw):
    value = re.sub(r'[\s\ufeff`]', '', unicodedata.normalize('NFKC', raw))
    value = value.translate(str.maketrans('〖〗[', '【】【'))
    # An ASCII ] may represent both a closing bracket and a misread 1.
    value = re.sub(r'(【[^【】\]]{1,16})\]', r'\1】', value)
    value = _NUMBER.sub(lambda m: m[1] + m[2].replace(']', '1'), value)
    value = re.sub(r'(?<=\d),(?=\d{3}(?!\d))', '', value)
    value = value.replace('岖刂鱼】', '【刈鱼】').replace('已溃火', '已溃灭')
    # OCR can turn the troop icon into punctuation before a hero's name.
    value=re.sub(r'^[这※《〈«≪<]{1,2}(?=【)', '', value)
    # Troop icons also precede the second hero in attacks, heals and status rows.
    value=re.sub(r'(?<=[对为朝向自,])[这※《〈«≪<]{1,2}(?=【)', '', value)
    value=re.sub(r'^[洛(](?=【[^】]+】(?:由于|受到|为|对|的|损失|恢复|统率|武力|智力|先攻))', '', value)
    return re.sub(r'槿(?=【)', '', value)


def _round_number(label):
    match = _ROUND.fullmatch(label)
    if not match:
        return 0
    word = match[1]
    if word.isdecimal():
        return int(word)
    digits = '零一二三四五六七八九'
    if len(word) == 1 and word in digits:
        return digits.index(word)
    a, separator, b = word.partition('十')
    if separator and a in digits and b in digits and len(a) <= 1 and len(b) <= 1:
        return (digits.index(a) if a else 1) * 10 + digits.index(b)
    return 0


def _coordinate(number):
    try:
        value = float(number)
    except (TypeError, ValueError, OverflowError):
        return 0.0
    return value if math.isfinite(value) and value >= 0 else 0.0


def _prepare(rows):
    if isinstance(rows, str):
        rows = rows.splitlines()
    lines = []
    for item in rows:
        row = item if isinstance(item, dict) else {'text': item}
        raw = str(row.get('text') or '')
        if not raw.strip():
            continue
        lines.append(dict(raw=raw, text=_clean(raw), page=int(_coordinate(row.get('page'))),
                          x=_coordinate(row.get('x')), y=_coordinate(row.get('y'))))
    return lines


def _identify(lines, warnings):
    teams = {'attack': [], 'defense': []}
    anchors = {}
    current = None
    for line in lines:
        text = line['text']
        label = text.strip('【】:。')
        if (_round_number(label) or label in _SECTIONS or label == '兵种克制'
                or (label in _PHASES and label != '队伍信息')
                or _STRIKE.match(text) or _CHANGE.match(text) or _CONTROL.match(text)):
            break
        if label in _HEADINGS:
            current = _HEADINGS[label]
            anchors[current] = line['x']
            if len(anchors) == 2 and len(set(anchors.values())) == 1 and not any(teams.values()):
                warnings.append('攻守阵容标题并列且无分栏坐标，无法可靠区分武将所属队伍。')
                break
            continue
        # Only strip a misread troop icon on a complete, bracketed opening row.
        candidate = re.sub(r'^[、参](?=【[^【】]+】)', '', text)
        match = _MEMBER.fullmatch(candidate.rstrip('。.,;'))
        if not (current and match):
            continue
        line['text'] = candidate
        side = current
        # The game renders two columns. Sorting by y interleaves their rows.
        if len(set(anchors.values())) == 2:
            side = min(anchors, key=lambda key: abs(line['x'] - anchors[key]))
        name, level, troops = match.groups()
        if not any(hero['name'] == name for hero in teams[side]):
            teams[side].append(dict(name=name, level=int(level), troops=int(troops)))
        line.update(side=side, kind='member', name=name, level=int(level), troops=int(troops))
    if not all(teams.values()):
        warnings.append('未能确认完整攻守阵容，统计可能不全。')
    return teams


def _correct_names(text, roster):
    # Limit OCR substitutions to names independently attested in the two lineups.
    def correct(match):
        original = match[1]
        if original in roster:
            return match[0]
        guess = {'刈鱼':'刘备', '禾羽':'关羽', '苤羽':'关羽', '诸葛壳':'诸葛亮'}.get(original)
        return f'【{guess}】' if guess in roster else match[0]
    damaged=re.match(r'^\(([^】]{1,12})】(?=(?:损失|恢复)兵力)',text)
    if damaged and damaged[1] in roster:text='【'+text[1:]
    return _NAMES.sub(correct, text)


_BALANCE = re.compile(
    rf'^({_HEALER})(?:【([^】]{{0,12}})】|[^【】]{{0,2}}】)?({_CAUSE})?(恢复|损失)兵力'
    r'([0-9\]]{0,7})(暴击)?(\(|巛)([0-9\]]{1,7})\)。?(\(已溃灭\)?)?。?$')


def _repair_change(line, neighbors, roster, shared):
    """Recover a split OCR entry only if its numbers also match the troop ledger."""
    text = line['text']
    if '恢复兵力' not in text and '损失兵力' not in text:
        return text
    # An old OCR model fused (0) into M and sometimes clipped the first
    # character. Require both an unambiguous suffix and the exact lethal loss.
    fatal=re.fullmatch(r'【([^】]{1,11})】损失兵力(\d{1,7})(?:暴击)?M。?\(已溃灭\)。?',text)
    if fatal and not shared and fatal[1] not in roster:
        matches=[n for n in roster if n.endswith(fatal[1])]
        if len(matches)==1 and int(fatal[2])>0 and roster[matches[0]]['remaining']==int(fatal[2]):
            line['inferred']=True
            return f'【{matches[0]}】'+text[fatal.end(1)+1:]
    # OCR can lose a name or fuse the final zero and opening parenthesis into 巛.
    # Never override a known target or guess between matching troop balances.
    match = _BALANCE.fullmatch(text)
    if match:
        prefix, name, cause, verb, digits, critical, separator, left, defeated = match.groups()
        fused = separator == '巛'
        if name in shared or (name in roster and not fused) or not digits:return text
        amount = int(digits.replace(']', '1') + ('0' if fused else ''))
        after = int(left.replace(']', '1'))
        if defeated and (after or verb != '损失'):return text
        before = after + (amount if verb == '损失' else -amount)
        if shared and name not in roster:return text
        matches = [n for n,h in roster.items() if h['remaining'] == before and (name not in roster or n == name)]
        if len(matches) == 1 and amount > 0 and before > 0:
            line['inferred'] = True
            return f'{prefix}【{matches[0]}】{cause or ""}{verb}兵力{amount}{critical or ""}({after})。{defeated or ""}'
    for other in neighbors:
        if (other['page'] != line['page'] or abs(line['y']-other['y']) > 10
                or other['x'] <= line['x'] or not text.endswith('恢复兵力')):
            continue
        suffix = re.fullmatch(r'(\d{1,7})\((\d{1,7})\)。?', other['text'])
        hero = roster.get(text.split('】')[0].lstrip('【'))
        if suffix and hero and hero['remaining'] is not None:
            amount = int(suffix[2]) - hero['remaining']
            if amount > 0 and str(amount).endswith(suffix[1]):
                line['inferred'] = True
                return f'{text}{amount}({suffix[2]})。'
    return text


def _winner(teams, stats, declared, ended):
    if declared:
        return next(iter(declared)) if len(declared) == 1 else 'unknown'
    if not ended or not all(teams.values()):
        return 'unknown'
    defeated = {side for side in teams if all(s['defeated'] for s in stats if s['side'] == side)}
    if len(defeated) == 1:
        return 'defense' if 'attack' in defeated else 'attack'
    return 'unknown'


_SECTIONS = {'阵营加成','阵型效果','兵种特性','技术加成','建筑加成','将缘加成','被动阶段','指挥阶段',
             '武将战法','武将战具','武将坐骑','阵型阵石','武将宝物','普攻阶段','主动阶段','追击阶段','战斗结束'}
_MODIFIER = re.compile(r'^(?:的|获得效果[:.])?([\u3400-\u9fff]{1,16}?)(提高|降低|增加|减少)(\d+(?:\.\d+)?)(%?)(?:\((-?\d+(?:\.\d+)?)(%?)\))?')


def annotate_flow(report):
    """Attach comparable facts to the existing OCR rows without changing their identity or stats."""
    lines=report['lines']
    anchors={_HEADINGS[l['text'].strip('【】。:')]:l['x'] for l in lines
             if l.get('x') is not None and l['text'].strip('【】。:') in _HEADINGS}
    anchors.update({l['side']:l['x'] for l in lines if l.get('kind')=='member' and l.get('side') and l.get('x') is not None})
    split=sum(anchors.values())/2 if len(set(anchors.values()))==2 else None
    names={h['name'] for side in ('attack','defense') for h in report[side]}
    section=''
    active=None
    fragments={}
    def bonus(target,stat,amount,unit,scope='',**extra):
        return dict(kind='bonus',target=target,stat=stat,amount=amount,unit=unit,scope=scope,**extra)
    for index,line in enumerate(lines):
        text=line['text']
        # Archived OCR can include a troop icon between the verb and its target.
        if line.get('round'):
            text=re.sub(r'(?<=[为朝向])[这※《〈«≪<]{1,2}(?=【)', '', text)
            text=re.sub(r'^“(?=【[^】]+】触发【(?:盾坚|举盾)】)', '', text)
            text=text.replace('【曹操】触发【横赋诗】','【曹操】触发【横槊赋诗】')
        label=text.strip('【】。:')
        if label in _HEADINGS:
            active=_HEADINGS[label]
            line['event']=dict(kind='stage',target='阵容',targetSide=active)
            continue
        if label in _SECTIONS or _round_number(label):
            section='回合开始' if _round_number(label) else label
            fragments.clear()
            line['event']=dict(kind='stage',target=section)
            continue
        side=line.get('targetSide') or line.get('side')
        if not side:
            side=('attack' if line['x']<split else 'defense') if split is not None and line.get('x') is not None else (line.get('event') or {}).get('targetSide') or active
        if line.get('kind'):
            fragments.pop(side,None)
            continue
        team=dict(target='全队',targetSide=side)
        # A name may occupy its own OCR box. Keep that box and the effect's original line number.
        previous=fragments.pop(side,None)
        if (previous and previous.get('page')==line.get('page') and line.get('x',0)>previous.get('x',0)
                and abs(previous.get('y',0)-line.get('y',0))<=10 and not text.startswith('【')):
            text=previous['text']+text
        # OCR sometimes sorts the effect before its name because its top edge
        # is one pixel higher. Require a left-hand roster box on this same row.
        if (section=='阵营加成' and re.fullmatch(r'(武力|智力|统率|先攻)提高(?:3|10)%。?',text)
                and index+1<len(lines) and line.get('page') is not None):
            nxt=lines[index+1]
            name=nxt['text'].strip('【】')
            if (name in names and nxt['text']==f'【{name}】' and nxt.get('page')==line['page']
                    and all(box.get(k) is not None for box in (line,nxt) for k in ('x','y'))
                    and 0<line['x']-nxt['x']<=220 and abs(line['y']-nxt['y'])<=10
                    and (split is None or (nxt['x']<split)==(line['x']<split))):
                text=nxt['text']+text
        if re.fullmatch(r'【[^】]+】',text):fragments[side]=line
        m=re.search(r'战意值\s*[:：]?\s*(\d{1,3})(?!\d)',text)
        if m:
            line['event']=dict(kind='bonus',stat='战意',scope='队伍信息',unit='',amount=int(m[1]),**team);continue
        if text.startswith('出手顺序'):
            order=[n for n in _NAMES.findall(text) if n in names]
            if order:line['event']=dict(kind='order',target='出手顺序',value=' → '.join(order))
            continue
        m=re.match(r'【([^】]+)】[^。]*兵系加成生效',text)
        if m:line['event']=dict(kind='setting',stat='兵种',value=m[1],**team);continue
        m=re.search(r'对([魏蜀吴群])阵营部队造成伤害提高(\d+(?:\.\d+)?)%,受到伤害降低(\d+(?:\.\d+)?)%',text)
        if m:
            line['event']=dict(kind='totem',stat=m[1]+'图腾',boost=float(m[2]),guard=float(m[3]),**team);continue
        m=re.search(r'(所有武将|队伍武将)(武力|智力|统率|先攻)(?:额外)?(?:增加|提高)(\d+(?:\.\d+)?)(%?)',text)
        if m:
            line['event']=bonus('全队',m[2],float(m[3]),m[4],'属性科技' if m[1]=='所有武将' else '兵系科技',targetSide=side);continue
        m=re.match(r'^(?:【([^】]+)】)?生效,?【([^】]+)】(.*)',text) if section=='阵型效果' else None
        formation=m[1] if m else None
        if m:name,tail=m[2],m[3]
        else:
            m=re.match(r'^【([^【】]{1,12})(?:】|(?=的【))(.*)',text)
            if not m:continue
            name,tail=m[1],m[2]
        if name not in names:continue
        if tail in ('的神射破谋触发成功。','的神射破谋触发成功'):
            line['event']=dict(kind='trigger',target=name,skill='神射破谋',value='生效',scope='');continue
        m=re.match(r'将【智力降低】效果转移给【([^】]+)】',tail)
        if m and m[1] in names:
            line['event']=dict(kind='status',actor=name,target=m[1],effect='转移智力降低');continue
        m=re.match(r'来[自圭]?【([^】]+)】的+【?([^【】()。]{1,18}?)】?效果已?失效',tail)
        if m:
            line['event']=dict(kind='expire',target=name,effect=m[2],origin=m[1]);continue
        m=re.match(r'的【([^】]+)】的概率(.+?)效果触发(成功|失败)',tail)
        if m:
            line['event']=dict(kind='roll',target=name,skill=m[1],value=m[3]);continue
        m=re.match(r'(.{1,24}?)判断(成功|失败)',tail)
        if m and '概率' not in m[1] and '【' not in m[1]:
            line['event']=dict(kind='condition',target=name,stat=m[1],value=m[2]);continue
        m=re.match(r'(抵御|闪避)来[自圭]?【([^】]+)】的伤害',tail)
        if m:
            line['event']=dict(kind='avoid',actor=m[2],target=name,effect=m[1]);continue
        m=_MODIFIER.match(tail)
        if m:
            scope=section if section in ('阵营加成','阵型效果','兵种特性') else ''
            total=float(m[5]) if m[5] and m[6]==m[4] else None
            line['event']=bonus(name,m[1],float(m[3])*(-1 if m[2] in ('降低','减少') else 1),m[4],scope,formation=formation,total=total);continue
        m=re.match(r'(?:【([^】]+)】\(预备\)|准备(?:自带)?宝物【([^】]+)】)',tail)
        if m:line['event']=dict(kind='prepare',target=name,skill=m[1] or m[2]);continue
        m=re.match(r'的(?:自?带)?宝物【([^】]+)】(?:概率判断(成功|失败)|因概率影响未发动)',tail)
        if m:line['event']=dict(kind='roll',target=name,skill=m[1],value=m[2] or '失败');continue
        m=re.match(r'(?:朝|向)【([^】]+)】方向移动',tail)
        if m:line['event']=dict(kind='move',actor=name,target=m[1]);continue
        m=re.match(r'的盾甲抵挡了(\d+)兵力损失',tail)
        if m:line['event']=dict(kind='shield',target=name,stat='抵挡',amount=int(m[1]));continue
        m=re.search(r'获得(\d+)(?:兵力的)?盾甲',tail)
        if m:
            line['event']=dict(kind='shield',target=name,stat='获得',amount=int(m[1]))
            source=re.match(r'触发【(盾坚|举盾)】',tail)
            if source:line['event']['skill']=source[1]
            continue
        m=re.match(r'为【([^】]+)】施加【([^】]+)】',tail)
        if m and '失败' not in tail:
            line['event']=dict(kind='control' if m[2] in _CONTROLS else 'status',actor=name,target=m[1],effect=m[2]);continue
        m=re.search(r'【([^】]+)】(?:效果)?(?:结束|已?失效|消失|被清除)',tail)
        if m:line['event']=dict(kind='expire',target=name,effect=m[1]);continue
        m=re.match(r'(?:的【([^】]+)】效果已施加|(?:触发|使用?|携带|发动)(?:自?带)?(?:宝物|战法)?【([^】]+)】|触发([^【】]{1,12})效果)',tail)
        if m:
            outcome='未生效' if any(w in tail for w in ('失败','未触发','未生效')) else '携带' if tail.startswith('携带') else '生效'
            line['event']=dict(kind='trigger',target=name,skill=next(v for v in m.groups() if v),value=outcome,scope=section if not line['round'] else '')
    return report


def parse_report(rows):
    """Return JSON-compatible battle details from rows, text lines, or a multiline string.

    Page and coordinates refer to the original image. Round zero includes all
    pre-battle records and reports with no explicit round markers.
    """
    lines = _prepare(rows)
    warnings = []
    teams = _identify(lines, warnings)
    stats = [dict(name=h['name'], side=side, loss=0, heal=0, attacks=0, crits=0,
                  controls=0, damage=0, defeated=False, remaining=h['troops'])
             for side, heroes in teams.items() for h in heroes]
    shared = {h['name'] for h in teams['attack']} & {h['name'] for h in teams['defense']}
    if shared:
        warnings.append('双方有同名武将，未将同名记录分配给任一方。')
    by_name = {s['name']: s for s in stats if s['name'] not in shared}
    phase = '队伍信息'
    current_round = 0
    rounds = set()
    ended = False
    declared = set()
    pending = None
    unattributed = 0
    uncertain = 0
    last_change = {}
    for index, line in enumerate(lines):
        line['text'] = _correct_names(line['text'], by_name)
        text = line['text'] = _repair_change(line, lines[max(0,index-1):index+2], by_name, shared)
        label = text.strip('【】。:')
        number = _round_number(label)
        if number:
            current_round = number
            rounds.add(number)
            phase = '战斗阶段'
        elif label in _PHASES:
            phase = label
            ended |= label == '战斗结束'
        line.update(round=current_round, phase=phase)
        outcome = _VICTORY.fullmatch(label)
        if outcome:
            attacking = outcome[1] in ('攻击方', '进攻方', '攻方')
            won = outcome[2] in ('获胜', '胜利')
            declared.add('attack' if attacking == won else 'defense')

        # A direct loss can follow the matching hit, optionally after shield absorption.
        # Do not carry an attacker past unrelated events, a second hit, or a new phase.
        if pending:
            actor, target = pending
            if text.startswith(f'【{target}】的盾甲抵挡了') and '兵力损失' in text:
                continue
            # A mitigation proc can intervene before the target loses troops.
            if (re.fullmatch(r'【[^】]+】触发[^【】]{1,12}效果。?', text)
                    and index+1 < len(lines) and lines[index+1]['text'].startswith(f'【{actor}】获得效果')
                    and '当次伤害降低' in lines[index+1]['text']):
                continue
            if text.startswith(f'【{actor}】获得效果') and '当次伤害降低' in text:
                continue
        hit, pending = pending, None
        # Damage conversion can insert one directed heal before the matching loss.
        # Count that heal normally, but keep the attacker for the next row only.
        if hit and text.startswith(f'【{hit[0]}】为【') and index+1<len(lines):
            heal=_CHANGE.match(text)
            following=lines[index+1]['text']
            if (heal and heal[3]=='恢复' and heal[1] in by_name
                    and by_name[heal[1]]['side']==by_name[hit[0]]['side']
                    and following.startswith((f'【{hit[1]}】损失兵力',f'【{hit[1]}】的盾甲抵挡了'))):
                pending=hit
        attack = _STRIKE.match(text)
        if attack:
            actor, target, attack_type = attack.groups()
            line.update(kind='attack', actor=actor, target=target, attackType=attack_type or '攻击')
            if actor in by_name:
                by_name[actor]['attacks'] += 1
                if target in by_name and by_name[actor]['side'] != by_name[target]['side']:
                    pending = actor, target
            continue
        control = _CONTROL.fullmatch(text)
        if control and control[3] in _CONTROLS:
            actor, target, effect = control.groups()
            line.update(kind='control', actor=actor, target=target, effect=effect)
            if actor in by_name and target in by_name and by_name[actor]['side'] != by_name[target]['side']:
                by_name[actor]['controls'] += 1
            continue
        change = _CHANGE.match(text)
        if not change:
            if re.search(r'(?:损失|恢复)兵力(?!】)', text):
                uncertain += 1
            continue
        name, cause, verb, value, critical, remaining = change.groups()
        field = 'loss' if verb == '损失' else 'heal'
        amount = int(value)
        hero = by_name.get(name)
        if hero:
            signature = (current_round, field, amount, remaining)
            if amount and remaining is not None and last_change.get(name) == signature and hero['remaining'] == int(remaining):
                line['duplicate'] = True
                continue
            last_change[name] = signature
        line.update(kind=field, target=name, amount=amount, critical=bool(critical))
        if cause:
            line['cause'] = '受伤' if cause.startswith('由于受伤') else cause[1:] if cause.startswith('的') else cause[2:].rstrip(',').removesuffix('伤害').strip('【】')
        if remaining is not None:
            line['remaining'] = int(remaining)
        if '已溃灭' in text:
            line['remaining'] = 0
        if hero:
            hero[field] += amount
            hero['remaining'] = line.get('remaining')
            if '已溃灭' in text:
                hero['remaining'] = 0
            hero['defeated'] = hero['remaining'] == 0
        else:
            uncertain += 1
        if field == 'loss':
            if hit and hit[1] == name and not cause and not line.get('inferred'):
                line['actor'] = hit[0]
                by_name[hit[0]]['damage'] += amount
                by_name[hit[0]]['crits'] += int(bool(critical))
            else:
                unattributed += amount
    highest = max(rounds, default=0)
    if highest != len(rounds):
        warnings.append('回合标题不连续，请对照截图检查缺失回合。')
    inferred = sum(bool(line.get('inferred')) for line in lines)
    if inferred:
        warnings.append(f'{inferred} 条兵力记录根据余兵差额补全，请核对原图。')
    duplicates = sum(bool(line.get('duplicate')) for line in lines)
    if duplicates:
        warnings.append(f'{duplicates} 条重复兵力记录已跳过，原文保留在流水中。')
    if uncertain:
        warnings.append(f'{uncertain} 条兵力记录未识别完整或武将不明，未计入个人统计。')
    for side, heroes in teams.items():
        for hero, stat in zip(heroes, (s for s in stats if s['side'] == side)):
            stat['netLoss'] = hero['troops'] - stat['remaining'] if stat['remaining'] is not None and hero['name'] not in shared else None
            if stat['remaining'] is not None and hero['troops'] - stat['loss'] + stat['heal'] != stat['remaining']:
                warnings.append(f"{hero['name']}的初始兵力减去兵损再加恢复与余兵不符，请复核。")
    if unattributed:
        warnings.append(f'有 {unattributed} 点兵损的来源无法确认，未计入任何武将的输出。')
    return annotate_flow(dict(lines=lines, rounds=highest, **teams, stats=stats,
                winner=_winner(teams, stats, declared, ended), statsNote=_STATS_NOTE,
                warnings=warnings, unattributedLoss=unattributed))
