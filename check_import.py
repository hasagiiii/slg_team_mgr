"""Offline safety checks for personal backup validation and replacement."""
import copy
import unittest
from types import SimpleNamespace

import hero_kit
import slg_local  # Prepares the project-local psycopg path, like check_export.py.
from mail_config import Problem
from player_backup import check_collection, check_file, check_history, check_plan, drop_unavailable_heroes, replace_player


def sample_envelope():
    pool = dict(
        helmets={},  # Confirms unknown fields are ignored by the envelope check.
        heroes={'11': 30}, items={'61': 5, '62': 3, '11501': 4},
        training={'11': {'tier': 4, 'stars': 2, 'points': [1, 2, 3, 4], 'innateLevel': 5}},
        equipment={'11': [61, 62]}, research={'1': 3, '65092': 2, 'totem魏': 4},
        tacticSlots={'11': [7, 8, None]}, tacit={'0': {'11': 55}},
        kitLibrary={}, heroKit={}, teamNotes={}, treasureStars={'i61': 2},
        treasureQuality={'11501': 3}, teams=[],
    )
    return {
        'format': 'dianjiang.player', 'schemaVersion': 1,
        'exportedAt': '2026-12-21T00:00:00.000Z', 'avatarId': None,
        'savedRoster': ['甲'], 'personalPool': pool, 'plans': [],
    }


def sample_pool():
    weapon_id, weapon = next((k, v) for k, v in hero_kit.CATALOG['items'].items()
                             if v['kind'] == 'weapon' and v['quality'] == 4)
    mount_id, mount = next((k, v) for k, v in hero_kit.CATALOG['items'].items()
                           if v['kind'] == 'mount' and v['quality'] == 4)
    def piece(key, item):
        return {'id': int(key), 'stats': {'武力': 120, '先攻': 50},
                'skills': [item['pools'][0][0], None]}
    weapon_piece, mount_piece = piece(weapon_id, weapon), piece(mount_id, mount)
    pool = sample_envelope()['personalPool']
    pool['kitLibrary'] = {'test-weapon': {'owner': '11', 'piece': weapon_piece},
                          'test-mount': {'owner': None, 'piece': mount_piece}}
    pool['heroKit'] = {'11': {'weapon': weapon_piece}}
    return pool, {'11': (4, '甲'), '12': (4, '乙'), '13': (4, '丙')}, {str(i): 10 for i in [61, 62, 63, 64, 65, 66, 11501]}, {'11': {7, 8, 9}}, {
        '61': {'quality': 4}, '62': {'quality': 4}, '11501': {'quality': 2},
    }


def sample_plan(pace=True):
    rows = []
    for i, hero in enumerate([11, 12, 13]):
        row = dict(hero=hero, arm=2, items=[61 + 2 * i, 62 + 2 * i], tactics=[7, 8, 9], points=[100, 0, 0, 0],
                   horse='马匹说明', role='职责说明', itemOrder='顺序说明', cost=6, level=30)
        if pace:
            row.update(slot=i + 1, speed=99.5 - i)
        rows.append(row)
    team = dict(members=rows, cost=18, reason='理由',
                advantage={'enemy': ['敌甲'], 'why': '优势'}, risk={'enemy': ['敌乙'], 'why': '风险'})
    if pace:
        team.update(pace='先攻说明', matched=1)
    return {'teams': [team], 'cap': 18, 'levels': {str(i): 5 for i in range(61, 67)}, 'preference': '', 'elite': True}


class FileChecks(unittest.TestCase):
    def test_format(self):
        data = sample_envelope()
        self.assertIs(check_file(data), data['personalPool'])
        for change in [{'format': 'other'}, {'schemaVersion': 2}, {'schemaVersion': True},
                       {'exportedAt': '2026-12-21'}, {'plans': {}}, {'personalPool': {'teams': {}}},
                       {'personalPool': None}, {'savedRoster': '甲'}]:
            with self.subTest(change=change):
                with self.assertRaises(Problem):
                    check_file({**data, **change})
        for value in [None, [], 'text']:
            with self.assertRaises(Problem):
                check_file(value)

    def test_team_slots(self):
        pool, base, limits, allowed, rules = sample_pool()
        pool['teams'] = [dict(level=1, members=[]) for _ in range(5)]
        pool['teams'][4] = dict(level=30, members=[11])
        slg_local.assign_levels(pool)
        self.assertEqual(len(pool['teams']), 10)
        self.assertEqual(pool['teams'][4]['members'], [11])
        pool['teams'][9], pool['teams'][4] = pool['teams'][4], pool['teams'][9]
        pool['tacit'] = {'9': {'11': 55}}
        slg_local.assign_levels(pool)
        check_collection(pool, base, limits, allowed, rules)
        self.assertEqual(pool['heroes']['11'], 30)
        for length in (4, 6, 9, 11):
            with self.assertRaises(Problem):
                slg_local.assign_levels(dict(heroes={}, teams=[dict(level=1, members=[]) for _ in range(length)]))

    def test_collection_rejects_invalid_data(self):
        cases = [
            lambda p: p['heroes'].__setitem__('11', 0),
            lambda p: p['items'].__setitem__('61', 11),
            lambda p: p['treasureStars'].__setitem__('i61', 6),
            lambda p: p['treasureQuality'].__setitem__('11501', 1),
            lambda p: p['tacticSlots'].__setitem__('11', [7, 7, None]),
            lambda p: p['tacticSlots'].__setitem__('11', [999, None, None]),
            lambda p: p['research'].__setitem__('1', 11),
            lambda p: p['kitLibrary']['test-weapon']['piece']['stats'].__setitem__('武力', 0),
            lambda p: p['kitLibrary']['test-mount']['piece'].__setitem__('stats', {'虚构': 1}),
            lambda p: p['heroKit'].clear(),
            lambda p: p['tacit']['0'].__setitem__('11', 101),
            lambda p: p['tacit'].__setitem__('10', {'11': 50}),
        ]
        for change in cases:
            pool, base, limits, allowed, rules = sample_pool()
            change(pool)
            with self.subTest(change=change):
                with self.assertRaises(Problem):
                    check_collection(pool, base, limits, allowed, rules)


class HistoryChecks(unittest.TestCase):
    def setUp(self):
        self.pool, self.base, self.limits, _, _ = sample_pool()

    def test_plan(self):
        old, modern = sample_plan(False), sample_plan()
        check_plan(old, self.base, self.limits, {7, 8, 9})
        check_plan(modern, self.base, self.limits, {7, 8, 9})
        for change in [{'points': [50, 50, 0, 1]}, {'hero': 99}, {'items': [61, 61]},
                       {'speed': float('nan')}, {'kit': {'other': {}}}, {'arm': 0}]:
            bad = copy.deepcopy(modern)
            bad['teams'][0]['members'][0].update(change)
            with self.subTest(change=change):
                with self.assertRaises(Problem):
                    check_plan(bad, self.base, self.limits, {7, 8, 9})
        for key in ('advantage', 'risk', 'reason', 'cost'):
            bad = copy.deepcopy(modern)
            del bad['teams'][0][key]
            with self.assertRaises(Problem):
                check_plan(bad, self.base, self.limits, {7, 8, 9})
        bad = copy.deepcopy(modern)
        bad['teams'][0]['members'][0]['agent'] = 'ignored'
        check_plan(bad, self.base, self.limits, {7, 8, 9})

    def test_history_notes_and_ids(self):
        body = sample_plan()
        plan = {'id': 50, 'title': None, 'created': '2026-12-21T00:00:00+00:00', 'body': body}
        formation = {'level': 30, 'members': [11, 12, 13], 'troop': 1000, 'shape': 15501}
        note = {'id': 50, 'source': 0, 'team': body['teams'][0], 'cap': 18, 'preference': '',
                'elite': True, 'levels': {str(i): 5 for i in range(61, 67)}, 'formation': formation,
                'equipment': {'11': [61, 62], '12': [63, 64], '13': [65, 66]}, 'excludeDeployed': False}
        db = SimpleNamespace(execute=lambda *args: [(7,), (8,), (9,)])
        check_history(db, [plan], {'0': note}, self.base, self.limits)
        check_history(db, [plan], {'9': note}, self.base, self.limits)
        for change in [{'saved_id': 0}, {'saved_id': True}, {'duplicate_id': True}, {'bad_date': True},
                       {'source': 10}, {'equipment': {'11': [61, None], '12': [63, 64], '13': [65, 66]}}, {'members': [12]},
                       {'note_id': -1}, {'unknown_note_team': True}]:
            bad_plan, bad_notes = copy.deepcopy([plan]), copy.deepcopy({'0': note})
            if change.get('saved_id') is not None:
                bad_plan[0]['id'] = change['saved_id']
            if change.get('duplicate_id'):
                bad_plan *= 2
            if change.get('bad_date'):
                bad_plan[0]['created'] = 'yesterday'
            if change.get('source') is not None:
                bad_notes['0']['source'] = change['source']
            if change.get('equipment') is not None:
                bad_notes['0']['equipment'] = change['equipment']
            if change.get('members') is not None:
                bad_notes['0']['formation']['members'] = change['members']
            if change.get('note_id') is not None:
                bad_notes['0']['id'] = change['note_id']
            if change.get('unknown_note_team'):
                bad_notes['10'] = bad_notes.pop('0')
            with self.subTest(change=change):
                with self.assertRaises(Problem):
                    check_history(db, bad_plan, bad_notes, self.base, self.limits)


class LegacyHeroChecks(unittest.TestCase):
    def test_unused_hidden_hero_is_removed_from_old_backup(self):
        pool, base, limits, allowed, rules = sample_pool()
        pool['heroes']['99'] = 1
        pool['training']['99'] = {'tier': 4, 'stars': 0, 'points': [0, 0, 0, 0], 'innateLevel': 1}
        pool['equipment']['99'] = [61, 62]
        pool['tacticSlots']['99'] = [7, None, None]
        pool['heroKit']['99'] = {'mount': pool['kitLibrary']['test-mount']['piece']}
        pool['kitLibrary']['test-mount']['owner'] = '99'
        pool['tacit']['0']['99'] = 30
        roster = ['甲', '乙', '丙', '旧武将']
        self.assertEqual(drop_unavailable_heroes(pool, roster, base, {'99': '旧武将'}), 1)
        self.assertNotIn('99', pool['heroes'])
        self.assertNotIn('99', pool['training'])
        self.assertNotIn('99', pool['equipment'])
        self.assertNotIn('99', pool['tacticSlots'])
        self.assertNotIn('99', pool['heroKit'])
        self.assertIsNone(pool['kitLibrary']['test-mount']['owner'])
        self.assertIn('test-mount', pool['kitLibrary'])
        self.assertNotIn('99', pool['tacit']['0'])
        self.assertEqual(roster, ['甲', '乙', '丙'])
        check_collection(pool, base, limits, allowed, rules)

    def test_active_hidden_hero_is_rejected_without_mutation(self):
        pool, base, _, _, _ = sample_pool()
        pool['heroes']['99'] = 1
        pool['teams'] = [{'level': 30, 'members': [11, 99, None]}]
        before = copy.deepcopy(pool)
        with self.assertRaises(Problem):
            drop_unavailable_heroes(pool, ['甲', '旧武将'], base, {'99': '旧武将'})
        self.assertEqual(pool, before)

    def test_no_hidden_heroes_is_noop(self):
        pool, base, _, _, _ = sample_pool()
        roster = ['甲', '乙', '丙']
        self.assertEqual(drop_unavailable_heroes(pool, roster, base, {}), 0)
        self.assertEqual(roster, ['甲', '乙', '丙'])


class ReplacementChecks(unittest.TestCase):
    def test_only_current_account_is_replaced_with_fresh_plan_ids(self):
        class FakeDB:
            def __init__(self):
                self.log, self.next_id = [], 100
            def execute(self, query, args):
                self.log.append((query, args))
                if query.startswith('INSERT INTO squad_plans'):
                    self.next_id += 1
                    self.last = self.next_id
                return self
            def fetchone(self):
                return (self.last,)

        db = FakeDB()
        data = sample_envelope()
        data['plans'] = [{'id': 50, 'title': '方案', 'created': '2026-12-21T00:00:00+00:00',
                          'body': sample_plan()}]
        data['personalPool']['teamNotes'] = {'0': {'id': 50}}
        replace_player(db, 17, data)
        delete = [(q, a) for q, a in db.log if q.startswith('DELETE FROM squad_plans')]
        self.assertEqual(len(delete), 1)
        self.assertIn('DELETE FROM squad_plans WHERE player=%s', delete[0][0])
        self.assertEqual(delete[0][1], (17,))
        update = [(q, a) for q, a in db.log if q.startswith('UPDATE players')]
        self.assertEqual(len(update), 1)
        query, args = update[0]
        self.assertIn('WHERE id=%s', query)
        self.assertEqual(args[-1], 17)
        # teamNotes points at the newly inserted plan, not the exported database ID.
        notes = getattr(args[-3], 'obj', args[-3])
        self.assertEqual(notes['0']['id'], 101)
        self.assertIn('avatar_id', query)
        # Account columns are not present in the update list.
        for column in ('username', 'email', 'salt', 'verifier', 'login'):
            self.assertNotIn(column + '=', query)


if __name__ == '__main__':
    unittest.main()
