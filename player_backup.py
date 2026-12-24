"""Checks for version 1 player exports. No account settings are imported."""
from datetime import datetime
import math
import re

from psycopg.types.json import Jsonb
from mail_config import Problem
import hero_kit
import stat_tech
import team_ai
from team_slots import TEAM_COUNT, TEAM_KEYS


def require(ok, message='备份内容不完整，请选择「导出我的数据」生成的 JSON 文件。'):
    if not ok:
        raise Problem(message)


def integer(n, low, high):
    return type(n) is int and low <= n <= high


def timestamp(value):
    require(isinstance(value, str))
    try:
        result = datetime.fromisoformat(value)
    except (ValueError, TypeError, OverflowError):
        raise Problem('备份中的时间格式不正确。') from None
    require(result.tzinfo is not None, '备份中的时间格式不正确。')
    return result


def check_file(data):
    require(isinstance(data, dict) and data.get('format') == 'dianjiang.player', '不是点将台个人数据备份。')
    require(integer(data.get('schemaVersion'), 1, 1), '不支持此备份版本。')
    timestamp(data.get('exportedAt'))
    require('avatarId' in data and isinstance(data.get('savedRoster'), list) and isinstance(data.get('plans'), list))
    pool = data.get('personalPool')
    require(isinstance(pool, dict) and isinstance(pool.get('teams'), list))
    fields = ('heroes', 'items', 'training', 'equipment', 'research', 'tacticSlots', 'tacit',
              'kitLibrary', 'heroKit', 'teamNotes', 'treasureStars', 'treasureQuality')
    require(all(isinstance(pool.get(k), dict) for k in fields))
    return pool


def drop_unavailable_heroes(pool, saved_roster, base, names_by_id):
    """Drop hidden legacy rows from backups made before exports matched the catalog.

    Unavailable heroes in an active team cannot be restored safely. Unused legacy
    metadata is discarded; owned equipment and visible roster entries are kept.
    """
    gone = set(pool['heroes']) - set(base)
    if not gone:
        return 0
    for team in pool['teams']:
        if not isinstance(team, dict):
            continue
        members = team.get('members')
        if isinstance(members, list) and any(i is not None and str(i) in gone for i in members):
            raise Problem('备份中的当前队伍使用了当前图鉴不可用的武将，无法导入。')
    for key in list(pool['heroes']):
        if key in gone:
            pool['heroes'].pop(key)
    keep_names = {base[i][1] for i in pool['heroes'] if i in base}
    removable = {names_by_id.get(i) for i in gone} - keep_names
    removable.discard(None)
    if removable:
        saved_roster[:] = [name for name in saved_roster if name not in removable]
    for field in ('training', 'equipment', 'tacticSlots', 'heroKit'):
        for key in gone:
            pool[field].pop(key, None)
    for entry in pool['kitLibrary'].values():
        if isinstance(entry, dict) and entry.get('owner') is not None and str(entry.get('owner')) in gone:
            entry['owner'] = None
    for index, rows in list(pool['tacit'].items()):
        if isinstance(rows, dict):
            for key in gone:
                rows.pop(key, None)
            if not rows:
                pool['tacit'].pop(index, None)
    return len(gone)


def check_research(levels):
    require(isinstance(levels, dict), '科技或建筑配置格式无效。')
    for key, n in levels.items():
        require(key in ('1','2','3','4','totem魏','totem蜀','totem吴','totem群') or key in stat_tech.RULES, '未知的科技或建筑。')
        require(integer(n, 0, stat_tech.RULES.get(key, {}).get('maxLv', 10)), '科技或建筑等级无效。')


def check_collection(pool, base, limits, allowed, rules):
    owned = pool['heroes']
    require(owned.keys() <= base.keys(), '备份包含当前图鉴中不可用的武将。')
    require(all(integer(n, 1, 50) for n in owned.values()), '武将等级无效。')
    require(all(integer(n, 1, limits.get(k, 0)) for k, n in pool['items'].items()), '宝物或等级不在当前图鉴范围内。')
    for key, quality in pool['treasureQuality'].items():
        require(key in pool['items'] and type(quality) is int and key in team_ai.TREASURE_UPGRADES.get(quality, {}),
                '宝物进阶品质无效。')
    for key, stars in pool['treasureStars'].items():
        item = key[1:]
        require(key.startswith('i') and item in pool['items'], '星级对应的宝物不在库中。')
        quality = pool['treasureQuality'].get(item, rules[item]['quality'])
        require(integer(stars, 0, quality + 1), '宝物星级超出品质上限。')
    check_research(pool['research'])
    for key, slots in pool['tacticSlots'].items():
        require(key in owned and isinstance(slots, list) and len(slots) == 3, '战法槽位无效。')
        chosen = [i for i in slots if i is not None]
        require(all(type(i) is int and i in allowed[key] for i in chosen) and len(set(chosen)) == len(chosen),
                '战法不适用于该武将或重复装备。')
    # Affinity remains recorded after moving or removing a hero.
    for key, rows in pool['tacit'].items():
        require(key in TEAM_KEYS and isinstance(rows, dict) and
                all(i in base and integer(n, 0, 100) for i, n in rows.items()), '队伍默契数据无效。')
    require(pool['training'].keys() <= owned.keys(), '培养记录包含未收藏武将。')
    for build in pool['training'].values():
        require(isinstance(build, dict) and isinstance(build.get('points'), list) and
                all(integer(p, 0, 200) for p in build['points']), '武将加点无效。')
    library = pool['kitLibrary']
    require(all(v is not None for v in library.values()), '装备库中存在空记录。')
    result = {'kitLibrary': {}, 'heroes': owned}
    hero_kit.update_library(result, library, base)
    require(result['heroKit'] == pool['heroKit'], '装备库和佩戴记录不一致。')
    pool['heroKit'] = result['heroKit']


def check_plan(plan, base, limits, tactics):
    try:
        return _check_plan(plan, base, limits, tactics)
    except Problem:
        raise
    except (KeyError, TypeError, ValueError, IndexError, AttributeError):
        raise Problem('配将历史或队伍分析数据有误。') from None


def _check_plan(plan, base, limits, tactics):
    """Historical recommendations can refer to resources no longer owned."""
    error = '配将历史或队伍分析数据有误。'
    require(isinstance(plan, dict) and integer(plan.get('cap'), 1, 18), error)
    require(isinstance(plan['teams'], list) and 1 <= len(plan['teams']) <= TEAM_COUNT, error)
    require(isinstance(plan['levels'], dict) and all(integer(n, 1, limits.get(i, 0)) for i, n in plan['levels'].items()), error)
    require(isinstance(plan.get('preference', ''), str) and type(plan.get('excludeDeployed', False)) is bool, error)
    heroes, items, gear = set(), set(), set()
    for team in plan['teams']:
        require(isinstance(team, dict) and isinstance(team['members'], list) and len(team['members']) == 3, error)
        require(integer(team['cost'], 1, plan['cap']) and isinstance(team['reason'], str), error)
        if team.get('pace'):
            require(integer(team['matched'], 0, 3), error)
        for side in ('advantage', 'risk'):
            match = team[side]
            require(isinstance(match, dict) and isinstance(match['enemy'], list) and
                    all(isinstance(n, str) for n in match['enemy']) and isinstance(match['why'], str), error)
        for row in team['members']:
            require(isinstance(row, dict), error)
            h = row['hero']
            require(type(h) is int and str(h) in base and h not in heroes, error)
            heroes.add(h)
            require(integer(row['level'], 1, 50) and integer(row['arm'], 1, 4) and integer(row.get('cost', 1), 1, 18), error)
            require(isinstance(row['points'], list) and len(row['points']) == 4 and
                    all(integer(p, 0, 100) for p in row['points']) and sum(row['points']) == 100, error)
            require(isinstance(row['items'], list) and len(row['items']) == 2, error)
            for n in row['items']:
                require(type(n) is int and str(n) in plan['levels'] and n not in items, error)
                items.add(n)
            require(isinstance(row['tactics'], list) and len(row['tactics']) <= 3 and
                    all(type(t) is int and t in tactics for t in row['tactics']), error)
            if 'slot' in row or team.get('pace'):
                require(integer(row['slot'], 1, 3) and type(row['speed']) in (float, int) and math.isfinite(row['speed']), error)
            kit = row.get('kit', {})
            require(isinstance(kit, dict) and kit.keys() <= {'weapon', 'mount'}, error)
            for kind, ref in kit.items():
                require(isinstance(ref, dict) and isinstance(ref['key'], str) and
                        re.fullmatch(r'[A-Za-z0-9-]{1,64}', ref['key']) and ref['key'] not in gear, error)
                gear.add(ref['key'])
                hero_kit.checked({kind: ref['piece']})


def check_history(db, plans, notes, base, limits):
    try:
        return _check_history(db, plans, notes, base, limits)
    except Problem:
        raise
    except (KeyError, TypeError, ValueError, IndexError, AttributeError, OverflowError):
        raise Problem('配将历史或队伍分析数据有误。') from None


def _check_history(db, plans, notes, base, limits):
    if not plans and not notes:
        return
    tactics = {i for i, in db.execute('SELECT id FROM tactics')}
    ids = set()
    for saved in plans:
        require(isinstance(saved, dict) and integer(saved['id'], 1, 2**63-1) and saved['id'] not in ids, '历史方案编号无效或重复。')
        ids.add(saved['id'])
        require(saved['title'] is None or isinstance(saved['title'], str) and len(saved['title']) <= 60, '历史方案名称无效。')
        timestamp(saved['created'])
        check_plan(saved['body'], base, limits, tactics)
    for i, note in notes.items():
        require(i in TEAM_KEYS and isinstance(note, dict) and integer(note['source'], 0, TEAM_COUNT - 1), '配队分析编号有误。')
        require(note['id'] is None or integer(note['id'], 1, 2**63-1))
        check_plan({**note, 'teams': [note['team']]}, base, limits, tactics)
        members = note['team']['members']
        require(note['formation']['members'] == [r['hero'] for r in members] and
                note['equipment'] == {str(r['hero']): r['items'] for r in members}, '配队分析与保存的阵容不一致。')


def replace_player(db, uid, data):
    """Called after validation, within the request transaction. IDs belong to this DB."""
    pool = data['personalPool']
    db.execute('SELECT id FROM players WHERE id=%s FOR UPDATE', (uid,))
    db.execute('DELETE FROM squad_plans WHERE player=%s', (uid,))
    ids = {}
    for saved in sorted(data['plans'], key=lambda p: p['id']):
        ids[saved['id']] = db.execute('''INSERT INTO squad_plans(player,title,created,body)
            VALUES (%s,%s,%s,%s) RETURNING id''', (uid, saved['title'], timestamp(saved['created']), Jsonb(saved['body']))).fetchone()[0]
    # Deleted plans may still have standalone notes; never link them to unrelated IDs.
    notes = {k: {**v, 'id': ids.get(v['id'])} for k, v in pool['teamNotes'].items()}
    progress = {**pool['treasureStars'], **{'q'+k: v for k, v in pool['treasureQuality'].items()}}
    db.execute('''UPDATE players SET names=%s,formations=%s,item_levels=%s,training=%s,equipment=%s,
        research=%s,tactic_slots=%s,tacit=%s,kit_library=%s,hero_kit=%s,treasure_stars=%s,team_notes=%s,
        avatar_id=%s WHERE id=%s''', (Jsonb(data['savedRoster']), Jsonb(pool['teams']), Jsonb(pool['items']),
        Jsonb(pool['training']), Jsonb(pool['equipment']), Jsonb(pool['research']), Jsonb(pool['tacticSlots']),
        Jsonb(pool['tacit']), Jsonb(pool['kitLibrary']), Jsonb(pool['heroKit']), Jsonb(progress), Jsonb(notes),
        data['avatarId'], uid))
