"""Read-only consultation data. Only the public APK catalog is shared across users."""
from copy import deepcopy
from functools import lru_cache
import json
from pathlib import Path
import re

import hero_kit


ROOT = Path(__file__).resolve().parent / 'apk-1.0.7.0'
CATEGORIES = ('heroes', 'teams', 'treasures', 'mounts', 'weapons')
KINDS = {'mount': 'mounts', 'weapon': 'weapons'}
QUALITY = {2: '蓝', 3: '紫', 4: '橙'}
STAR_CAP = {grade: q+1 for q, grade in QUALITY.items()}


def _read(name):
    return json.loads((ROOT / (name + '.json')).read_bytes())


def _skill(i):
    skill = hero_kit.CATALOG['skills'][str(i)]
    return {'name': skill['name'], '效果': skill['desc']}


def _hero(h, build):
    quality = next((q for q in h['byQuality'] if q['quality'] == build.get('tier')), h['byQuality'][0])
    levels = quality['skillLevels']
    lv = min(len(levels), build.get('innateLevel', len(levels)))
    return dict(id=h['id'], name=h['name'], 阵营=h['camp'], 品质=quality['grade'], 御=quality['cost'],
                兵系=h['soldierTypes'], 定位=h['tags'], 初始属性及每级成长=quality['stats'],
                自带宝物=h['mainSkill']['name'], 自带等级=lv,
                自带效果=levels[lv-1]['description'] if lv else '暂无效果资料',
                专属战法=[v['name'] for v in h['exclusiveTactics'] if v.get('name')],
                通用战法=[v['name'] for v in h['commonTactics'] if v.get('name')])


@lru_cache(maxsize=1)
def _catalog():
    # The same public sources used by build.cjs and guard_catalog.install().
    game = {key: [] for key in CATEGORIES}
    heroes = {str(h['id']): h for h in _read('heroes')['heroes']}
    tactics = {t['id']: t['name'] for t in _read('tactics') if t.get('name')}
    for h in heroes.values():
        game['heroes'].append(dict(_hero(h, {}), 图鉴开放=h['isUnlock']))
    for t in _read('treasures'):
        game['treasures'].append(dict(id=t['id'], name=t['name'], 品质=t['grade'], 类型=t['type'], 星级=0,
                                      分类=t['category'], 等级=t['level'], 概率百分比=t['chance'], 效果=t['effect']))
    for key, item in hero_kit.CATALOG['items'].items():
        game[KINDS[item['kind']]].append(dict(id=int(key), name=item['name'], 品质=QUALITY.get(item['quality']),
            可选词条分槽=[[_skill(i) for i in slot] for slot in item['pools']]))
    for bond in _read('team-bonus/rules')['bonds']:
        game['teams'].append(dict(id=bond['id'], name=bond['name'], 来源='将缘组合（未指定装备）',
            武将=[heroes.get(str(i), {}).get('name', str(i)) for i in bond['ids']],
            需要人数=bond['need'], 要求同排=bond['sameRow'], 效果=bond['desc']))
    army = _read('army-rules')
    npc = _read('npc-guards')
    for team in npc['teams'].values():
        lineup = []
        for pos in team['members']:
            u = npc['units'][str(pos['npcId'])]
            lineup.append(dict(队位=pos['slot'], 武将=u['name'], 等级=u['level'], 星级=u['star'], 兵力=u['hp'],
                自带宝物=u['innateName'], 自带等级=u['innateLevel'], 战法=[x['name'] for x in u['tactics']],
                自由宝物=[[x['name'], x['level']] for x in u['items']]))
        game['teams'].append(dict(id=team['id'], name=team['name'], 来源='NPC守军', 等级=team['level'],
            资源地等级=team['land'], 阵型=army['shapes'][str(team['shape'])]['name'],
            兵种=army['troops'].get(str(team['troop']), {}).get('name', team['troop']),
            武将=[x['武将'] for x in lineup], 阵容=lineup))
    return game, heroes, tactics, _read('treasure-levels')


def _treasure(item, levels, lv, stars, quality=None):
    from team_ai import TREASURE_UPGRADES, treasure_stats, consult_star_info
    key = str(item['id'])
    grade = QUALITY.get(quality, item['品质'])
    info = consult_star_info(key, grade)
    base = TREASURE_UPGRADES.get(quality, {}).get(key, levels[key])[lv-1]
    skill = treasure_stats(key, quality, stars, base)
    return dict(item, 品质=grade, 星级=stars, 等级=lv, 概率百分比=skill['chance'], 效果=skill['effect'], **info)


def _personal(pool, game, heroes, tactics, levels):
    # Use the same level, promotion, star and formation rules as the normal team view.
    from team_ai import order_context

    mine = {key: [] for key in CATEGORIES}
    units = {}
    for key, lv in pool.get('heroes', {}).items():
        if key not in heroes or not heroes[key]['isUnlock']:
            continue
        build = pool.get('training', {}).get(key, {})
        unit = dict(_hero(heroes[key], build), 等级=lv, 星级=build.get('stars', 0),
                    加点=build.get('points', [0]*4), 战法=[tactics.get(i) for i in pool.get('tacticSlots', {}).get(key, [])])
        units[key] = unit
        mine['heroes'].append(unit)
    items = {}
    for item in game['treasures']:
        key = str(item['id'])
        if key not in pool.get('items', {}):
            continue
        quality = pool.get('treasureQuality', {}).get(key)
        stars = pool.get('treasureStars', {}).get('i'+key, 0)
        lv = pool['items'][key]
        entry = _treasure(item, levels, lv, stars, quality)
        items[item['id']] = entry
        mine['treasures'].append(entry)
    for key, unit in units.items():
        unit['自由宝物'] = []
        for i in pool.get('equipment', {}).get(key, [None, None]):
            t = items.get(i)
            if t:
                t['佩戴武将'] = unit['name']
            unit['自由宝物'].append({k: t[k] for k in ('name', '等级', '品质', '星级')} if t else None)
    for entry in pool.get('kitLibrary', {}).values():
        piece = entry['piece']
        model = hero_kit.CATALOG['items'][str(piece['id'])]
        owner = units.get(entry.get('owner'))
        row = dict(id=piece['id'], name=model['name'], 品质=QUALITY.get(model['quality']),
                   属性={k: n/100 for k, n in piece['stats'].items() if k in hero_kit.ATTRS},
                   词条=[_skill(i) for i in piece['skills'] if i], 佩戴武将=owner['name'] if owner else None)
        mine[KINDS[model['kind']]].append(row)
        if owner:
            owner['坐骑' if model['kind'] == 'mount' else '战具'] = row
    teams = pool.get('teams', [])
    for i, (team, layout) in enumerate(zip(teams, order_context(pool, len(teams)))):
        lineup = []
        for hero_id in team['members']:
            unit = units.get(str(hero_id))
            if unit:
                unit['队号'] = i+1
            lineup.append({k: unit[k] for k in ('name', '星级', '品质', '自带宝物', '自带等级',
                '自由宝物', '战法', '战具', '坐骑') if k in unit} if unit else None)
        mine['teams'].append(dict(id=i+1, name=f'第{i+1}队', 等级=team['level'], 阵型=layout['阵型'],
            兵种=layout['兵种'] if layout['固定兵系'] else '未选择', 阵眼=layout['阵眼依次'],
            武将=[v['name'] if v else None for v in lineup], 阵容=lineup))
    return mine


def _compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


class ConsultData:
    """Snapshot of public game data and one supplied player pool. No DB handle retained."""

    def __init__(self, pool):
        game, heroes, tactics, levels = _catalog()
        self._levels = levels
        self._data = {'game': game, 'mine': _personal(pool, game, heroes, tactics, levels)}

    def names(self):
        return {k: list(dict.fromkeys(r['name'] for r in rows if len(r['name']) > 1 and not r['name'].isdigit()))
                for k, rows in self._data['game'].items()}

    def query(self, scope, category, query='', offset=0, *, compare=False, level=None, stars=None):
        if scope not in ('mine', 'game') or category not in CATEGORIES:
            raise ValueError('未知资料范围或类别')
        if type(offset) is not int or offset < 0 or type(query) not in (str, int):
            raise ValueError('请检查查询内容和起始位置')
        specified = level is not None or stars is not None
        if specified and (scope, category) != ('game', 'treasures'):
            raise ValueError('只有全游戏图鉴的宝物可指定等级和星级，库存使用实际值')
        if level is not None and (type(level) is not int or not 1 <= level <= 10):
            raise ValueError('宝物等级应为 1～10 的整数')
        if stars is not None and (type(stars) is not int or not 0 <= stars <= 5):
            raise ValueError('宝物星级应为 0～5 的整数')
        rows = self._data[scope][category]
        q = re.sub(r'\s+', '', str(query)).lstrip('#')
        if q:
            exact = [row for row in rows if q in (str(row['id']), row['name'])]
            if category == 'treasures' and not exact and not q.isdecimal():
                rows = [row for row in rows if q in row['name'] or q in row['效果'] or q == row['类型']]
            else:
                rows = exact or [row for row in rows if q in row['name'] or q in (row.get('武将') or [])]
        if stars:
            eligible = [row for row in rows if stars <= STAR_CAP[row['品质']]]
            if rows and not eligible:
                raise ValueError('星级超出原始品质上限（蓝3、紫4、橙5），请指定符合条件的宝物')
            rows = eligible
        source = '当前玩家个人库' if scope == 'mine' else {
            'teams': 'APK 1.0.7.0 将缘组合与 NPC 守军', 'mounts': '本地坐骑图鉴（含补充预设）'
        }.get(category, 'APK 1.0.7.0 游戏图鉴')
        page = dict(scope=scope, category=category, source=source, total=len(rows), offset=offset, next=None, items=[])
        budget = 6900 - len(_compact(page))
        fields = ('id', 'name', '品质', '等级', '星级', '武将', '来源', '佩戴武将')
        if category == 'treasures':
            fields = ('name', '品质', '等级', '星级', '佩戴武将', '类型', '概率百分比', '效果')
            if not compare:
                fields += ('id', '分类', '星级上限', '升星数值已收录')
            elif scope == 'mine':
                fields += ('星级上限',)
        for row in rows[offset:]:
            if scope == 'game' and category == 'treasures' and (q or specified):
                row = _treasure(row, self._levels, level or row['等级'], stars or 0)
            item = row if q else {k: row[k] for k in fields if k in row}
            budget -= len(_compact(item)) + 1
            if budget < 0 and page['items']:
                page['next'] = offset + len(page['items'])
                break
            page['items'].append(deepcopy(item))
        return page
