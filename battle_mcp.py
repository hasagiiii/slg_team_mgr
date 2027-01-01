"""Point Jiang Tai standalone MCP stdio server and shared consultation tool."""
from html import escape
from functools import lru_cache
import json
from pathlib import Path
import subprocess
import sys
from threading import BoundedSemaphore

ROOT = Path(__file__).resolve().parent
LIMIT = 64 * 1024
SLOTS = BoundedSemaphore(2)
NAME = 'simulate_battle'
COMPARE = 'compare_team_treasures'
DESCRIPTION = ('实战演练。单场传 left、right。批量加 count（每组1～100场），多方案一次传 plans，每项含 name 和变化一方的完整配置，未传一方沿用顶层配置。返回每组胜平负和胜率。双方默认满科技和建筑，自动选择兵种和阵型。'
               '明确给定的配置优先，未指定的字段请省略。英雄按顺序传姓名或编号，可传详细配置。')


class InvalidArguments(ValueError):
    """A rejected tool input. Operational errors must never trigger another run."""
    def __init__(self, message, details=None):
        super().__init__(message)
        self.details=details


def integer(low, high):
    return {'type': 'integer', 'minimum': low, 'maximum': high}


def obj(props, required=()):
    return {'type': 'object', 'properties': props, 'required': list(required), 'additionalProperties': False}


def array(item, maximum):
    return {'type': 'array', 'maxItems': maximum, 'items': item}


IDENT = {'type': ['string', 'integer'], 'maxLength': 48}
SLOT = {'type': ['string', 'integer', 'null'], 'maxLength': 48}
LEVELS = {'anyOf': [integer(0, 10), {'type': 'object', 'additionalProperties': integer(0, 10)}]}
HERO = obj({'id': IDENT, 'name': {'type': 'string'}, 'stars': integer(0, 5), 'tier': integer(2, 4),
            'troops': integer(1, 50000), 'points': {**array(integer(0, 999), 4),'minItems':4,'description':'武力、智力、统率、先攻的实际点数，不是比例，合计不得超过武将可用点数'}, 'innateLevel': integer(1, 10),
            'items': array(SLOT, 2), 'tactics': array(SLOT, 3), 'heroKit': {'type': 'object'},
            **{k: {'type': 'object','description':'以已装备宝物的图鉴全名或编号为键，值为整数'} for k in ('itemLevels', 'itemStars', 'itemQuality')}})


def schema(personal=False):
    side = obj({'heroes': {**array({'anyOf': [SLOT, HERO]}, 3), 'minItems': 1},
                'level': integer(1, 50), 'peak': integer(1, 50), 'morale': integer(0, 100),
                'troop': {**IDENT, 'description': '兵种名称或编号，省略时择优'},
                'formation': {**IDENT, 'description': '阵型名称或编号，省略时择优'},
                'tech': {**LEVELS, 'description': '科技等级或分项等级，键 65092、65093、65102、65103、1 至 4'},
                'buildings': {**LEVELS, 'description': '建筑等级或分项等级，键 魏、蜀、吴、群'},
                'positions': array(integer(0, 2), 3), 'cells': array(integer(0, 99), 3),
                'stones': {'type': 'object'}}, [] if personal else ['heroes'])
    if personal:
        side['properties']['team'] = {**integer(1, 99), 'description': '使用本账号第几队，与 heroes 二选一'}
    plan=obj({'name':{'type':'string','minLength':1,'maxLength':48},'left':side,'right':side})
    return obj({'left':side,'right':side,'seed':integer(0,4294967295),'count':integer(1,100),
                'plans':{**array(plan,12),'minItems':1,'description':'各方案共用种子序列，默认每组100场'}})


def personal_side(pool, index):
    if type(index) is not int or not 0 <= index < len(pool['teams']):
        raise ValueError('未找到指定队伍，请检查队号。')
    team = pool['teams'][index]
    if not any(team['members']):
        raise ValueError(f'第 {index+1} 队尚未上阵武将。')
    heroes = []
    for hid in team['members']:
        if not hid:
            heroes.append(None)
            continue
        key = str(hid)
        build = pool.get('training', {}).get(key, {})
        h = {k: build[k] for k in ('tier', 'stars', 'points', 'innateLevel') if k in build}
        h.update(id=hid, items=pool.get('equipment', {}).get(key, []),
                 tactics=pool.get('tacticSlots', {}).get(key, []), heroKit=pool.get('heroKit', {}).get(key, {}))
        for field, source, prefix in [('itemLevels','items',''), ('itemStars','treasureStars','i'), ('itemQuality','treasureQuality','')]:
            values = pool.get(source, {})
            h[field] = {str(t): values[prefix+str(t)] for t in h['items'] if t and prefix+str(t) in values}
        heroes.append(h)
    return {'heroes': heroes, 'level': team['level'], 'peak': max(t['level'] for t in pool['teams'])}


@lru_cache(maxsize=1)
def treasure_names():
    catalog = json.loads((ROOT/'apk-1.0.7.0'/'treasures.json').read_bytes())
    return {t['name']: t['id'] for t in catalog}


def mirror_side(pool, index):
    side = personal_side(pool, index)
    team = pool['teams'][index]
    research = pool.get('research', {})
    side.update(formation=team.get('shape') or 15501, troop=team.get('troop') or 0,
                tech={k: research.get(k, 0) for k in ('65092','65093','65102','65103','1','2','3','4')},
                buildings={'totem'+c: research.get('totem'+c, 0) for c in '魏蜀吴群'})
    side.update({k: team[k] for k in ('positions','cells','stones') if k in team})
    return side


def fixed_lineup(arguments, pool, index):
    """Apply only requested point and treasure changes to a copy of the selected team."""
    base = mirror_side(pool,index)
    def variant(side):
        if not isinstance(side,dict) or set(side)-{'heroes','team','troop','level','peak','formation'}:
            raise InvalidArguments('我方仅可调整加点和宝物，请省略其他配置。')
        if 'team' in side and ('heroes' in side or type(side['team']) is not int or side['team']!=index+1):
            raise InvalidArguments('请保留当前队伍，team 和 heroes 不能同时指定。')
        if any(k in side and (type(side[k]) is not int or side[k]!=base[k]) for k in ('troop','level','peak','formation')):
            raise InvalidArguments('请省略我方兵种、阵型、等级和最高等级，沿用当前队伍。')
        if 'heroes' not in side:return base
        changes=side['heroes']
        if not isinstance(changes,list) or len(changes)!=len(base['heroes']):
            raise InvalidArguments('请按我方原阵位依次传入武将，空位填 null。')
        heroes=[]
        for h,delta in zip(base['heroes'],changes):
            if h is None and delta is None:
                heroes.append(None)
                continue
            if type(delta) in (int,str):
                delta={'id':delta} if str(delta).isdigit() else {'name':delta}
            if not h or not isinstance(delta,dict) or str(delta.get('id',h['id']))!=str(h['id']):
                raise InvalidArguments('不能更换我方武将或阵位。')
            if set(delta)-{'id','name','points','items','itemStars','itemLevels','itemQuality'}:
                raise InvalidArguments('我方武将只传 id、加点和宝物配置，其他字段沿用原队。')
            hero={**h,**delta,'id':h['id']}
            if 'items' in delta and isinstance(delta['items'],list):
                keep={str(treasure_names().get(str(t),t)) for t in delta['items']}
                for field in ('itemStars','itemLevels','itemQuality'):
                    if field not in delta:
                        hero[field]={k:v for k,v in h[field].items() if k in keep}
            heroes.append(hero)
        return {**base,'heroes':heroes}
    result={**arguments,'left':variant(arguments.get('left',{}))}
    if isinstance(arguments.get('plans'),list):
        result['plans']=[{**plan,'left':variant(plan['left'])} if isinstance(plan,dict) and 'left' in plan else plan
                         for plan in arguments['plans']]
    return result


def compare_treasures(pool, index, original, candidates, count=100, *, settings=None):
    """Only the current account's selected team can be the control in this tool."""
    names = treasure_names()
    if not isinstance(original, str) or original not in names:
        raise ValueError('请明确本队要换下的自由宝物。')
    if type(count) is not int or not 1 <= count <= 100:
        raise ValueError('每件宝物的演练场数应为 1～100。')
    if not isinstance(candidates, list) or not 1 <= len(candidates) <= 12:
        raise InvalidArguments('请指定 1～12 件要分别试用的候选宝物。')
    base = mirror_side(pool, index)
    worn = {item for h in base['heroes'] if h for item in h['items'] if item}
    if names[original] not in worn:
        raise ValueError(f'{original}未装备在当前队伍，请确认要换下的宝物。')
    variants = []
    for name in candidates:
        if not isinstance(name, str) or name not in names:
            raise InvalidArguments('候选宝物名称未匹配图鉴，请核对宝物全名。')
        item = names[name]
        if item in worn:
            raise ValueError(f'{name}已在本队佩戴，不能只换一件后重复装备。')
        key = str(item)
        for option in (settings or {}).get(name, [{}]):
            level = option.get('level', pool.get('items', {}).get(key, 10))
            stars = option.get('stars', pool.get('treasureStars', {}).get('i'+key, 0))
            if type(level) is not int or not 1 <= level <= 10 or type(stars) is not int or not 0 <= stars <= 5:
                raise ValueError(f'{name}的等级应为 1～10，星级应为 0～当前品质上限。')
            if any((v['id'],v['level'],v['stars'])==(item,level,stars) for v in variants):
                continue
            variants.append(dict(id=item, owned=key in pool.get('items', {}), custom=bool(option),
                                 level=level, stars=stars, quality=pool.get('treasureQuality', {}).get(key)))
    if not 1 <= len(variants) <= 12:
        raise ValueError('一次可比较 1～12 组宝物配置。')
    return _execute(dict(base=base, original=names[original], variants=variants, count=count), batch=True)


def resolve(arguments, pool=None, index=None):
    if not isinstance(arguments,dict) or set(arguments)-{'left','right','seed','plans','count'}:
        raise InvalidArguments('请提供 left 和 right 两方配置。')
    if 'plans' in arguments:
        plans=arguments['plans']
        if not isinstance(plans,list) or not 1<=len(plans)<=12:raise InvalidArguments('请提供 1～12 个演练方案。')
        payload={'plans':[], 'count':arguments.get('count',100),'seed':arguments.get('seed',12345)}
        common={k:arguments[k] for k in ('left','right') if k in arguments}
        for i,plan in enumerate(plans,1):
            if not isinstance(plan,dict) or set(plan)-{'name','left','right'}:raise InvalidArguments(f'方案 {i} 配置无效。')
            try:
                pair=resolve({**common,**{k:v for k,v in plan.items() if k!='name'}},pool,index)
            except InvalidArguments as exc:raise InvalidArguments(f'方案 {i} · {exc}') from None
            payload['plans'].append(dict(pair,name=plan.get('name',f'方案 {i}')))
        return payload
    payload = {}
    if 'count' in arguments:payload['count']=arguments['count']
    if 'seed' in arguments:
        payload['seed'] = arguments['seed']
    for key in ('left','right'):
        side = arguments.get(key, {})
        if not isinstance(side, dict):
            raise InvalidArguments('阵容必须是包含 heroes 的对象。')
        if 'heroes' in side:
            if 'team' in side:
                raise InvalidArguments('队号和自定义武将不能同时指定。')
            payload[key] = side
        elif pool is not None and ((key=='left' and index is not None) or 'team' in side):
            number = side['team'] if 'team' in side else index+1
            if type(number) is not int:
                raise InvalidArguments('请提供数字队号。')
            payload[key] = {**personal_side(pool, number-1), **{k:v for k,v in side.items() if k!='team'}}
            if 'peak' not in side and type(side.get('level')) is int:
                payload[key]['peak'] = max(side['level'], payload[key]['peak'])
        else:
            raise ValueError('请提供对手的武将名单或队号。' if key=='right' else '请提供我方武将名单或队号。')
    return payload


def simulate(arguments, pool=None, index=None):
    payload=resolve(arguments, pool, index)
    return _execute(payload,batch='count' in payload)


def _execute(payload, batch=False):
    raw = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode()
    if len(raw) > LIMIT:
        raise ValueError('演练配置过长。')
    if not SLOTS.acquire(timeout=2):
        raise ValueError('演练繁忙，请稍后重试。')
    try:
        proc = subprocess.run(['node', str(ROOT/'battle_sim.cjs')], input=raw, capture_output=True,
                              timeout=50 if batch else 20, cwd=ROOT, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    except subprocess.TimeoutExpired:
        if batch:
            raise ValueError('批量演练超时，请减少同一批的方案数或场数。') from None
        raise ValueError('演练超时，请指定兵种和阵型后重试。') from None
    except OSError:
        raise ValueError('无法启动演练引擎，请检查本机 Node.js。') from None
    finally:
        SLOTS.release()
    try:
        data = json.loads(proc.stdout)
    except ValueError:
        raise ValueError('演练引擎没有返回有效战报。') from None
    if proc.returncode or not data.get('ok'):
        if data.get('validation') is True:
            raise InvalidArguments(str(data['error'])[:300],data.get('details'))
        raise ValueError('演练引擎未完成，请检查本机服务或稍后重试。')
    return data


def card(report):
    """Static, self-contained HTML for MCP clients without JavaScript."""
    def text(value):
        return escape(str(value))
    parts = ['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
             '<title>实战演练 · 模拟战报</title><style>body{margin:0;background:#f6f2e8;color:#233f38;font:15px/1.6 system-ui}article{max-width:740px;margin:auto;padding:16px}header{background:#163f36;color:#fff9e9;padding:14px;border-radius:12px}b{font-size:20px}section{background:#fffdf8;border:1px solid #ddd5bf;border-radius:12px;padding:12px;margin:10px 0}table{width:100%;font-variant-numeric:tabular-nums;text-align:right;border-collapse:collapse}td,th{padding:4px;border-bottom:1px solid #eee5d3}td:first-child,th:first-child{text-align:left}small{display:block}progress{width:100%;accent-color:#29735c}section+section progress{accent-color:#ae5435}</style><article>',
             ]
    if report.get('mode')=='batch':
        parts.append(f'<header>批量演练 · 每组 {text(report["count"])} 场 · 胜率含平局 · 种子 {text(report["seed"])}</header>')
        for g in report['groups']:
            parts.append(f'<section><b>{text(group_result(g))}</b>')
            for side in ('left','right'):
                s=g[side]
                parts.append(f'<small>{text("、".join(s["heroes"]))} · {text(s["troop"])} · {text(s["formation"])}</small>')
            parts.append(f'<small>平均兵损　我方 {text(g["avgLoss"])} / 对方 {text(g["avgOpponentLoss"])}</small></section>')
        return ''.join(parts)+'</article></html>'
    parts.append(f'<header>实战演练 · 模拟战报<br><b>{text(report["outcome"])}</b>　{text(report["rounds"])} 回合</header>')
    for key, label in [('left','我方'),('right','对方')]:
        s = report[key]
        parts.append(f'<section><b>{label}</b>　{text(s["troop"])} · {text(s["formation"])} · {text(s["level"])} 级'
                     f'<small>剩余兵力 {text(s["remaining"])} / {text(s["start"])}　战损 {text(s["loss"])}</small>'
                     f'<progress max="{text(s["start"])}" value="{text(s["remaining"])}"></progress>'
                     '<table><tr><th>武将</th><th>剩余</th><th>伤害</th><th>治疗</th></tr>')
        for h in s['heroes']:
            if h:
                parts.append('<tr>'+''.join(f'<td>{text(h[k])}</td>' for k in ('name','remaining','damage','heal'))+'</tr>')
        parts.append('</table></section>')
    parts.append(f'<small>{text(report["selection"])} · 随机种子 {text(report["seed"])}</small></article></html>')
    return ''.join(parts)


def group_result(g):
    return f'{g["name"]} · {g["wins"]} 胜 {g["draws"]} 平 {g["losses"]} 负 · 胜率 {g["winRate"]}%'


def tool_result(arguments, pool=None, index=None):
    report = simulate(arguments, pool, index)
    if report.get('mode')=='batch':
        summary=f'每组 {report["count"]} 场，胜率按总场数计算（含平局）。\n'+'\n'.join(map(group_result,report['groups']))
    else:
        summary = f'{report["outcome"]}，{report["rounds"]} 回合。我方剩余 {report["left"]["remaining"]}，对方剩余 {report["right"]["remaining"]}。'
    return {'structuredContent':report, 'content':[{'type':'text','text':summary},
            {'type':'resource','resource':{'uri':f'battle://report/{report["seed"]}.html',
                                            'mimeType':'text/html','text':card(report)}}]}


def dispatch(message):
    if not isinstance(message,dict) or message.get('jsonrpc')!='2.0' or not isinstance(message.get('method'),str):
        return {'jsonrpc':'2.0','id':None,'error':{'code':-32600,'message':'Invalid request'}}
    if 'id' not in message:
        return None
    response = {'jsonrpc':'2.0','id':message['id']}
    method, params = message['method'], message.get('params',{})
    if not isinstance(params,dict):
        response['error']={'code':-32602,'message':'Invalid params'}
    elif method=='initialize':
        version = params.get('protocolVersion')
        response['result']={'protocolVersion': version if version in ('2025-06-18','2025-11-25') else '2025-06-18',
                            'capabilities':{'tools':{}},'serverInfo':{'name':'dianjiang-battle','version':'1.0.0'}}
    elif method=='ping':
        response['result']={}
    elif method=='tools/list':
        response['result']={'tools':[{'name':NAME,'description':DESCRIPTION,'inputSchema':schema(),
                                     'annotations':{'readOnlyHint':True,'openWorldHint':False}}]}
    elif method=='tools/call' and params.get('name')==NAME:
        try:
            response['result']=tool_result(params.get('arguments'))
        except (ValueError,TypeError,RecursionError) as exc:
            response['result']={'isError':True,'content':[{'type':'text','text':str(exc)[:300]}]}
    else:
        response['error']={'code':-32602 if method=='tools/call' else -32601,'message':'Unknown tool or method'}
    return response


if __name__=='__main__':
    for line in sys.stdin.buffer:
        try:
            if len(line)>LIMIT: raise ValueError()
            result=dispatch(json.loads(line))
        except (ValueError,RecursionError):
            result={'jsonrpc':'2.0','id':None,'error':{'code':-32700,'message':'Invalid JSON or oversized message'}}
        if result is not None:
            sys.stdout.buffer.write(json.dumps(result,ensure_ascii=False,separators=(',',':')).encode()+b'\n')
            sys.stdout.buffer.flush()
