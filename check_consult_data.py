"""Offline regression checks using the bundled APK data and a synthetic player."""
import json
import unittest

from consult_data import ConsultData, CATEGORIES


class DataTest(unittest.TestCase):
    def setUp(self):
        self.data = ConsultData(dict(
            heroes={'10001': 33, '10101': 1}, training={'10001': {'stars': 3, 'innateLevel': 4}},
            items={'11002': 2}, equipment={'10001': [11002, None]}, tacticSlots={'10001': [12001, None]},
            teams=[dict(level=33, members=[None, 10001], troop=1000), dict(level=1, members=[])],
            teamNotes={'0': 'private'}, username='private', savedFoes=['private'],
            kitLibrary={'private': dict(owner='10001', piece=dict(id=32001, stats={'智力': 250}, skills=[320014, None])),
                        'private-key': dict(owner=None, piece=dict(id=31001, stats={}, skills=[None, None]))}))

    def test_mine(self):
        one = lambda cat, q: self.data.query('mine', cat, q)['items'][0]
        self.assertEqual(one('heroes', '曹操')['自带等级'], 4)
        self.assertEqual(one('treasures', '玉杯')['佩戴武将'], '曹操')
        self.assertEqual(one('weapons', 32001)['属性']['智力'], 2.5)
        self.assertIsNone(one('mounts', 31001)['佩戴武将'])
        team = one('teams', '第 1 队')
        self.assertEqual(one('teams', '曹操'), team)
        self.assertEqual(team['武将'], [None, '曹操'])
        hero = team['阵容'][1]
        self.assertEqual(hero['战法'][0], '横槊赋诗')
        self.assertEqual(hero['战具']['name'], '羽葆盖车')
        self.assertEqual(hero['自由宝物'][0]['等级'], 2)
        self.assertEqual(self.data.query('mine', 'heroes', '孙权')['total'], 0)
        self.assertEqual(ConsultData({}).query('mine', 'heroes')['total'], 0)

    def test_star_cap_independent_of_proc_chance(self):
        data = ConsultData(dict(items={'11306': 10, '11017': 1}, treasureStars={'i11017': 5}))
        seal = data.query('mine', 'treasures', '西园校尉印')['items'][0]
        self.assertEqual((seal['概率百分比'], seal['星级'], seal['星级上限']), (100, 0, 5))
        self.assertTrue(seal['升星数值已收录'])
        compared = {t['name']: t for t in data.query('mine', 'treasures', compare=True)['items']}
        self.assertEqual(compared['西园校尉印']['星级上限'], 5)
        full = data.query('mine', 'treasures', 11017)['items'][0]
        self.assertEqual(full['星级'], full['星级上限'])
        self.assertTrue(full['升星数值已收录'])

    def test_treasure_inventory_and_catalog(self):
        data = ConsultData(dict(items={'11408': 10, '11554': 10, '11501': 6},
                                treasureStars={'i11408': 1, 'i11554': 5, 'i11501': 2},
                                treasureQuality={'11554': 4}))
        mine = {t['id']: t for t in data.query('mine', 'treasures')['items']}
        whip = mine[11408]
        self.assertEqual((whip['等级'], whip['星级'], whip['类型'], whip['概率百分比']), (10, 1, '主动', 50))
        self.assertIn('10.6%统率降低', whip['效果'])
        self.assertIn('恢复率116.6%', whip['效果'])
        self.assertEqual(mine[11554]['品质'], '橙')
        self.assertIn('402%', mine[11554]['效果'])
        self.assertEqual(mine[11501]['概率百分比'], 26)
        get = lambda **kw: data.query('game', 'treasures', '西园校尉印', **kw)['items'][0]
        self.assertIn('统率提高11.8%', get(level=7, stars=3)['效果'])
        self.assertEqual(get(stars=5)['效果'].count('伤害率87.6%'), 2)
        self.assertEqual(get(level=7)['星级'], 0)
        self.assertEqual(get()['效果'].count('伤害率70%'), 2)
        self.assertEqual(data.query('game', 'treasures', 11501, level=6)['items'][0]['概率百分比'], 22)
        self.assertEqual(data.query('mine', 'treasures', '伏波长鞭')['items'][0], whip)
        for params in [dict(stars=4), dict(stars=-1), dict(level=11), dict(level=0),
                       dict(level=False), dict(stars=1.5)]:
            with self.assertRaises(ValueError):
                data.query('game', 'treasures', 11501, **params)
        with self.assertRaises(ValueError):
            data.query('mine', 'treasures', 11408, stars=2)

    def test_public(self):
        matches = self.data.query('game', 'treasures', '普攻')['items']
        self.assertTrue(matches and all('普攻' in r['效果'] for r in matches))
        high = self.data.query('game', 'treasures', level=7, stars=5)['items']
        self.assertTrue(high and all((r['品质'],r['等级'],r['星级']) == ('橙',7,5) for r in high))
        self.assertEqual(self.data.query('game', 'treasures')['total'], 113)
        self.assertEqual(self.data.query('game', 'heroes')['total'], 91)
        self.assertEqual(self.data.query('game', 'teams', '桃园结义')['items'][0]['武将'], ['刘备', '关羽', '张飞'])
        self.assertEqual(self.data.query('game', 'teams', '#50001')['items'][0]['阵容'][0]['武将'], '胡车儿')
        names = self.data.names()
        self.assertIn('曹操', names['heroes'])
        self.assertIn('玉杯', names['treasures'])
        self.assertNotIn('第1队', names['teams'])
        self.assertTrue(all(not n.isnumeric() for n in names['teams']))
        self.assertEqual(self.data.query('game', 'heroes', '曹操')['total'], 1)
        with self.assertRaises(ValueError):
            self.data.query('mine', 'teamNotes')
        with self.assertRaises(ValueError):
            self.data.query('other', 'heroes')
        with self.assertRaises(ValueError):
            self.data.query('mine', 'heroes', offset=-1)

    def test_all_pages(self):
        def read_all(scope, key, query):
            offset = 0
            result = []
            while offset is not None:
                page = self.data.query(scope, key, query, offset)
                text = json.dumps(page, ensure_ascii=False, separators=(',', ':'))
                self.assertNotIn('private', text)
                self.assertLessEqual(len(text), 7000)
                self.assertTrue(page['items'])
                result.extend(page['items'])
                offset = page['next']
            self.assertEqual(len(result), page['total'])
            return result

        for scope in ('game', 'mine'):
            for key in CATEGORIES:
                rows = read_all(scope, key, '')
                for row in rows:
                    if key == 'treasures':
                        self.assertTrue(row['效果'] and row['类型'])
                        self.assertTrue({'等级', '星级', '概率百分比'} <= row.keys())
                    detail = read_all(scope, key, row['id'])
                    self.assertEqual(row['name'], detail[0]['name'])
        self.assertGreater(len(read_all('game', 'teams', '清剿守军')), 1)


if __name__ == '__main__':
    unittest.main()
