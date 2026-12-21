"""Single-hero screenshot import with an isolated inventory."""
import json
import unittest
from unittest.mock import patch

import hero_kit
import kit_scan
from mail_config import Problem


class Panel(unittest.TestCase):
    def setUp(self):
        self.pool = dict(heroes={'10101': 40, '10102': 40}, kitLibrary={})
        self.weapon = dict(id=32013, stats={'统率': 682, '智力': 587}, skills=[None, None])
        self.mount = dict(id=31002, stats={'智力': 831, '先攻': 664}, skills=[None, None])
        for piece, labels in [(self.weapon, ['无懈', '鏖兵']), (self.mount, [None, '掣电'])]:
            item = hero_kit.CATALOG['items'][str(piece['id'])]
            for slot, label in enumerate(labels):
                if label:
                    piece['skills'][slot] = next(i for i in item['pools'][slot] if hero_kit.CATALOG['skills'][str(i)]['name'] == label)

    def apply(self, *pieces, draft=False, transfers=None):
        data = dict(hero='10101', pieces=list(pieces), draft=draft, transfers=transfers or {})
        changes, keys = kit_scan.equip_panel(data, self.pool)
        hero_kit.update_library(self.pool, changes, self.pool['heroes'])
        return keys

    def test_screenshot(self):
        raw = dict(rows=[dict(name='连弩车', quality='金色', stats=[['统率','+6.82'], ['智力','+5.87']],
                              skills=['特效【鏖兵】', '特技【无懈】']),
                         dict(name='凉州马', quality='橙', stats={'智力':'8.31', '先攻':'6.64'}, skills=['领悟【掣电】'])])
        with patch.object(kit_scan.team_ai, 'ask', return_value=json.dumps(raw)) as ask:
            rows = kit_scan.recognize(None, dict(images=['data:image/jpeg;base64,/9j//9k='], panel=True), None)['rows']
        content = ask.call_args.args[2][0]['content']
        self.assertIn('武将', content[0]['text'])
        self.assertEqual(content[1]['type'], 'input_image')
        self.assertEqual([r['id'] for r in rows], [32013, 31002])
        self.assertEqual([r['skills'] for r in rows], [['鏖兵', '无懈'], ['掣电']])
        self.assertEqual([r['note'] for r in rows], ['', ''])
        self.assertEqual(rows[0]['stats'][0], ['统率', '6.82'])

    def test_reuse_replace_and_preserve_other_slot(self):
        first = self.apply(self.weapon, self.mount)
        self.assertEqual(first, self.apply(self.mount, dict(self.weapon, stats={'智力':587, '统率':682})))
        self.assertEqual(len(self.pool['kitLibrary']), 2)
        self.apply(dict(self.weapon, skills=[None, None]))
        self.assertIsNone(self.pool['kitLibrary'][first['weapon']]['owner'])
        self.assertEqual(self.pool['heroKit']['10101']['mount'], self.mount)
        self.apply(dict(self.mount, stats={'智力':832, '先攻':664}))
        self.assertEqual(len(self.pool['kitLibrary']), 4)

    def test_draft_adds_only_missing_and_transfer_requires_confirmation(self):
        lib = self.pool['kitLibrary']
        lib['busy'] = dict(owner='10102', piece=self.weapon)
        keys = self.apply(self.weapon, self.mount, draft=True)
        self.assertEqual(keys['weapon'], 'busy')
        self.assertIsNone(lib[keys['mount']]['owner'])
        self.assertEqual(lib['busy']['owner'], '10102')
        with self.assertRaises(Problem):
            self.apply(self.weapon)
        lib['free'] = dict(owner=None, piece=self.weapon)
        self.assertEqual(self.apply(self.weapon)['weapon'], 'free')
        self.assertEqual(self.apply(self.weapon)['weapon'], 'free')
        del lib['free']
        self.apply(self.weapon, transfers={'weapon':'10102'})
        self.assertEqual(lib['busy']['owner'], '10101')

    def test_invalid_pair_does_not_change_inventory(self):
        for bad in (self.weapon, dict(self.mount, stats={}), dict(self.mount, skills=[1, 2])):
            with self.assertRaises(Problem):
                self.apply(self.weapon, bad)
            self.assertEqual(self.pool['kitLibrary'], {})


if __name__ == '__main__':
    unittest.main()
