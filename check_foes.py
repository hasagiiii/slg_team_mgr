"""Offline tests for the drill archive and legacy backup paths."""
from copy import deepcopy
import unittest
from unittest.mock import patch

import slg_local as app
import catalog_launch
from mail_config import Problem


class Fixture:
    def __init__(self):
        self.rows = {17: [], 18: []}
        self.temporary = {17: [], 18: []}

    def execute(self, sql, args=None):
        if sql.startswith('SELECT temporary_teams FROM players WHERE id=%s'):
            self.result = (deepcopy(self.temporary[args[0]]),)
        elif sql == 'UPDATE players SET temporary_teams=%s WHERE id=%s':
            self.temporary[args[1]] = deepcopy(args[0].obj)
        elif sql.startswith('SELECT saved_foes FROM players WHERE id=%s'):
            self.result = (deepcopy(self.rows[args[0]]),)
        elif sql == 'UPDATE players SET saved_foes=%s WHERE id=%s':
            self.rows[args[1]] = deepcopy(args[0].obj)
        elif sql.startswith('SELECT id,name,body FROM heroes'):
            return [(10101, '甲', dict(byQuality=[{'quality': 4}], exclusive=[], common=[]))]
        elif sql == 'SELECT id,name FROM heroes':
            return [(10101, '甲')]
        elif sql.startswith('SELECT id,jsonb_array_length'):
            return [(11511, 10)]
        elif sql.startswith('SELECT body FROM npc_teams'):
            self.result = ({'id': args[0], 'land': [5] if args[0] == 2 else [], 'members': [{'slot': 1, 'npcId': 10}]},) if args in ((1,), (2,)) else None
        elif sql.startswith('SELECT id,body FROM npc_units'):
            return [(10, {'name': '守军', 'hp': 800})]
        else:
            raise AssertionError(sql)
        return self

    def fetchone(self):
        return self.result


class Foes(unittest.TestCase):
    def setUp(self):
        self.db = Fixture()
        self.team = dict(name='甲队', morale=0, hp=[1, 50000, 3400],
                         enemy=dict(members=[10101, None, None], level=40, shape=15503,
                                    troop=1000, config={'peak': 40}))

    def act(self, action, uid=17, **data):
        return app.manage_foes(self.db, uid, deepcopy(dict(data, action=action)))['savedFoes']

    def test_launcher_prefers_original_browser_origin_when_free(self):
        with patch.object(catalog_launch, 'current', side_effect=[None, True]):
            self.assertEqual(catalog_launch.launch('check'), 1)
        with patch.object(catalog_launch, 'current', side_effect=[False, True]), patch('builtins.print') as log:
            self.assertEqual(catalog_launch.launch('verify'), 0)
            log.assert_called_once_with('Verified current catalog:', catalog_launch.URLS[1])

    def test_temporary_copies_and_account_isolation(self):
        def temp(action,uid=17,**args):
            return app.manage_foes(self.db,uid,deepcopy(dict(library='temporary',action=action,**args)))['temporaryTeams']
        kit={'id':32001,'stats':{'智力':250},'skills':[320014,None]}
        self.team['enemy']['config'].update(heroKit={'10101':{'weapon':kit}},research={'65092':4,'totem蜀':3})
        self.act('merge',savedFoes=[self.team])
        first,=temp('add',teams=[self.team]);second,first=temp('add',teams=[self.team])
        self.assertEqual(second['name'],'甲队 (2)')
        self.assertEqual(temp('list',18),[])
        second['enemy']['config']['research']={'65092':10,'totem蜀':1}
        second['name']='换装试验'
        temp('update',name='甲队 (2)',team=second)
        other,original=temp('list')
        self.assertEqual(other['enemy']['config']['research'],{'65092':10,'totem蜀':1})
        self.assertEqual(original['enemy']['config']['research'],{'65092':4,'totem蜀':3})
        self.assertEqual(original['enemy']['config']['heroKit'],other['enemy']['config']['heroKit'])
        self.assertEqual(self.act('list'),[first])
        other['enemy']['config']['research']['65092']=11
        with self.assertRaises(Problem):temp('update',name=other['name'],team=other)
        self.assertEqual(temp('delete',name=other['name']),[first])

    def test_merge_and_migration(self):
        self.act('merge', savedFoes=[self.team])
        self.assertEqual(self.act('list', 18), [])
        newer = dict(self.team, morale=98)
        with self.assertRaises(Problem):
            self.act('merge', savedFoes=[newer])
        for _ in range(2):
            rows = self.act('migrate', savedFoes=[newer])
            self.assertEqual([(r['name'], r['morale']) for r in rows], [('甲队', 0), ('甲队 (2)', 98)])
        self.act('merge', savedFoes=[newer], overwrite=['甲队'])
        rows = self.act('delete', name='甲队 (2)')
        self.assertEqual([r['morale'] for r in rows], [98])

    def test_legacy_treasures_are_local_to_each_foe(self):
        config = self.team['enemy']['config']
        config.update(equipment={'10101': [11511, 0]}, treasureStars={'i11511': 2})
        other = deepcopy(self.team)
        other['name'] = '乙队'
        other['enemy']['config'].update(items={'11511': 4}, treasureStars={'i11511': 1})
        for action in ('migrate', 'migrate'):
            a, b = self.act(action, savedFoes=[self.team, other])
            first, second = a['enemy']['config'], b['enemy']['config']
            self.assertEqual(first['equipment']['10101'], [11511, None])
            self.assertEqual([c['items']['11511'] for c in (first, second)], [10, 4])
            self.assertEqual([c['treasureStars']['i11511'] for c in (first, second)], [2, 1])
        self.assertEqual(self.act('merge', 18, savedFoes=[a, b]), [a, b])
        with self.assertRaisesRegex(Problem, '个人宝物库'):
            app.check_equipment(dict(heroes={'10101': 1}, items={}, equipment=config['equipment']), {'10101': 1})
        for pair in ([11511, 11511], [12345678, None], [False, None]):
            config['equipment']['10101'] = pair
            with self.assertRaises(Problem):
                self.act('merge', savedFoes=[self.team], overwrite=['甲队'])
        self.assertEqual(self.act('list'), [a, b])

    def test_foe_kit_library_roundtrip(self):
        pieces = {}
        for kind in ('weapon', 'mount'):
            item = next(int(i) for i, t in app.hero_kit.CATALOG['items'].items() if t['kind'] == kind and t['quality'] >= 3)
            pieces[kind] = dict(id=item, stats={'先攻': 300}, skills=[None, None])
        self.team['enemy']['config'].update(heroKit={'10101': pieces}, kitKeys={'10101': {'mount': 'old'}})
        other = deepcopy(self.team)
        other['name'] = '乙队'
        for piece in other['enemy']['config']['heroKit']['10101'].values():
            piece.update(level=6, stars=3, stats={'先攻': 400})
        a, b = self.act('merge', savedFoes=[self.team, other])
        for key in ('old', 'foe-10101-weapon'):
            self.assertEqual(a['enemy']['config']['customKits'][key]['stats'], {'先攻': 300})
            piece = b['enemy']['config']['customKits'][key]
            self.assertEqual(set(piece), {'id', 'stats', 'skills'})
            self.assertEqual(piece['stats'], {'先攻': 400})
        self.assertEqual(self.db.rows[17], [a, b])
        old = self.db.rows[17][1]['enemy']['config']
        old['customKits']['old'].update(level=6, stars=3)
        old['heroKit']['10101']['weapon'].update(level=6, stars=3)
        self.assertEqual(self.act('list'), [a, b])
        self.assertEqual(self.act('merge', 18, savedFoes=[a, b]), [a, b])
        for invalid in (dict(unknown=11), dict(stats={'先攻': -1})):
            bad = deepcopy(other)
            bad['enemy']['config']['heroKit']['10101']['weapon'].update(invalid)
            with self.assertRaises(Problem):
                self.act('merge', savedFoes=[bad], overwrite=['乙队'])

    def test_bad_batch_never_partially_saved(self):
        for change in [dict(hp=[-1, 1, 1]), dict(morale=True), dict(name='甲队'),
                       dict(enemy=dict(self.team['enemy'], members=[77777, None, None])),
                       dict(enemy=dict(self.team['enemy'], positions=[1, 1, 2])),
                       dict(enemy=dict(self.team['enemy'], config={'peak': 40, 'equipment': []}))]:
            with self.subTest(change=change), self.assertRaises(Problem):
                self.act('merge', savedFoes=[self.team, {**self.team, 'name': '乙队', **change}])
            self.assertEqual(self.act('list'), [])

    def test_read_only_npc(self):
        npc = dict(name='NPC', morale=66, npcSpeed=False, npc={'id': 1, 'units': [{'hp': 1}]})
        saved, = self.act('merge', savedFoes=[npc])
        self.assertEqual(saved['npc']['units'], [{'name': '守军', 'hp': 800, 'slot': 1}])
        self.assertFalse(saved['npcSpeed'])

    def test_enemy_bonuses(self):
        levels = {'65092': 6, '1': 7, 'totem吴': 10}
        self.team['enemy']['config']['research'] = levels
        npc = dict(name='守军', morale=80, npcSpeed=True, npc={'id': 1, 'research': levels})
        other = dict(npc, name='同模板', npc={'id': 1})
        land = dict(npc, name='资源地', npc={'id': 2, 'research': levels, 'land': []})
        saved = self.act('merge', savedFoes=[self.team, npc, other, land])
        self.assertEqual(saved[0]['enemy']['config']['research'], levels)
        self.assertEqual(saved[1]['npc']['research'], levels)
        self.assertNotIn('research', saved[2]['npc'])
        self.assertNotIn('research', saved[3]['npc'])
        self.assertEqual(self.act('list'), saved)
        updated = {'65093': 4, '1': 3, 'totem蜀': 1}
        self.team['enemy']['config']['research'] = updated
        self.act('merge', savedFoes=[self.team], overwrite=['甲队'])
        rows = self.act('list')
        self.assertEqual(rows[0]['enemy']['config']['research'], updated)
        self.assertEqual(rows[1:], saved[1:])
        for invalid in ({'1': -1}, {'65092': 11}, {'totem魏': True}, {'other': 2}, []):
            with self.subTest(invalid=invalid), self.assertRaises(Problem):
                self.act('merge', savedFoes=[dict(npc, name='无效', npc={'id': 1, 'research': invalid})])

    def test_personal_backup_with_and_without_database_archive(self):
        self.act('merge', savedFoes=[self.team])
        with patch.object(app.player_backup, 'replace_player'):
            pool = {}
            for key in ('heroes', 'items', 'training', 'equipment', 'research', 'tacticSlots', 'tacit',
                        'kitLibrary', 'heroKit', 'teamNotes', 'treasureStars', 'treasureQuality'):
                pool[key] = {}
            pool['teams'] = [dict(members=[], level=1) for _ in range(5)]
            data = dict(format='dianjiang.player', schemaVersion=1, exportedAt='2026-01-01T00:00:00Z',
                        personalPool=pool, savedRoster=[], plans=[], avatarId=None)
            app.import_player(self.db, 17, data)
            self.assertEqual(len(self.act('list')), 1)
            data['browser'] = {'drill': {'savedFoes': [dict(self.team, name='旧队')]}}
            app.import_player(self.db, 17, data)
            self.assertEqual(len(self.act('list')), 2)
            data.pop('browser')
            app.import_player(self.db, 17, dict(data, savedFoes=[]))
            self.assertEqual(self.act('list'), [])


if __name__ == '__main__':
    unittest.main()
