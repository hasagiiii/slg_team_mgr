"""Exercise team chat without a real player, database or model request."""
import io
import json
import unittest
from contextlib import nullcontext
from email.message import Message
from unittest.mock import patch

import slg_local as app
import team_ai


class Catalog:
    enabled = True

    def execute(self, query, args=None):
        if 'FROM team_ai_settings' in query:
            return self
        if 'FROM tactics' in query:
            return [(7, '战法甲', {'effect': '战法效果'})]
        if 'FROM heroes' in query:
            assert args == ([11],)
            quality = dict(quality=3, grade='良将', cost=4, stats=[['先攻', 50, 1]],
                           skillLevels=[{'description': '当前等级'}, {'description': '满级'}])
            return [(dict(id=11, name='武将甲', isUnlock=True, byQuality=[quality], camp='魏',
                          tags=[], arms=[1], mainSkill={'name': '专属甲'}, exclusive=[7], common=[]),)]
        if 'FROM treasures' in query:
            assert args == ([61],)
            return [(dict(id=61, name='宝物甲', type='主动'), [dict(chance=25, effect='伤害')])]
        raise AssertionError(query)

    def fetchone(self):
        return 'https://example.invalid', 'test', None, self.enabled, ''


class ConsultTest(unittest.TestCase):
    def setUp(self):
        self.db = Catalog()
        piece = dict(id=31001, stats={}, skills=[None, None])
        self.pool = dict(teams=[dict(level=30, members=[22]), dict(level=10, members=[None, 11],
                         positions=[2, 0, 1], troop=1000), dict(level=1, members=[])],
                         training={'11': {'innateLevel': 1}}, items={'61': 1, '62': 5},
                         equipment={'11': [None, 61], '22': [62, None]}, tacticSlots={'11': [7, None, None]},
                         tacit={'1': {'11': 55}}, teamNotes={'1': 'private note'},
                         kitLibrary={'private key': dict(owner='11', piece=piece), 'other': dict(owner='22', piece=piece)})
        self.data = dict(account='owner', team=1, members=[None, 11], question='怎么配速？',
                         history=[dict(question='谁先手？', answer='武将甲')])

    def request(self, player=(17, 'owner', None)):
        req = object.__new__(app.Web)
        req.path = '/api/team-consult'
        body = app.encode(self.data)
        req.rfile, req.wfile = io.BytesIO(body), io.BytesIO()
        req.headers = Message()
        for k, v in {'Host': app.HOST, 'Origin': app.ORIGIN, 'Content-Type': 'application/json',
                     'Content-Length': str(len(body))}.items():
            req.headers[k] = v
        req.send_response = lambda code: setattr(req, 'code', code)
        req.send_header = lambda *args: None
        req.end_headers = lambda: None
        with patch.object(app, 'connect', return_value=nullcontext(self.db)), \
             patch.object(app, 'current', return_value=player), \
             patch.object(app, 'personal', return_value=(self.pool, {})):
            req.do_POST()
        return req.code, [json.loads(line) for line in req.wfile.getvalue().splitlines()]

    def test_only_selected_team_and_public_answer(self):
        def model(config, instructions, prompt, limit, protect, emit):
            self.assertNotIn('private', prompt)
            self.assertNotIn('owner', prompt)
            ctx = json.loads(prompt)
            self.assertEqual(ctx['队号'], 2)
            self.assertEqual(ctx['历史问答'], self.data['history'])
            self.assertEqual(ctx['本次问题'], self.data['question'])
            first, hero, last = ctx['阵位']
            self.assertIsNone(first)
            self.assertIsNone(last)
            self.assertEqual(hero['专属效果'], '当前等级')
            self.assertEqual(hero['自由宝物'][1]['宝物'], '宝物甲')
            self.assertEqual(hero['已装战法'], [7, None, None])
            self.assertEqual(hero['默契%'], 55)
            self.assertEqual(ctx['战法槽依次解锁'], [True, True, False])
            self.assertTrue(ctx['战具坐骑已解锁'])
            self.assertEqual(len(ctx['个人装备库']), 1)
            emit('summary', 'ignore')
            emit('output', '建议')
            return '建议提高先攻。'

        with patch.object(team_ai, 'ask', model), patch.object(team_ai, 'remember') as save:
            code, events = self.request()
            self.assertEqual(code, 200)
            self.assertEqual(events, [{'type': 'output', 'data': '建议'},
                                      {'type': 'result', 'data': {'answer': '建议提高先攻。'}}])
            save.assert_not_called()

    def test_rejections(self):
        with patch.object(team_ai, 'ask') as ask:
            self.assertEqual(self.request(None)[0], 401)
            self.assertEqual(self.request((18, 'other', None))[0], 409)
            for change in [dict(team=-1), dict(team=True), dict(team=2), dict(members=[11]),
                           dict(question=' '), dict(question='问'*501), dict(history=[{}]),
                           dict(history=self.data['history']*4)]:
                with self.subTest(change=change), patch.dict(self.data, change):
                    self.assertEqual(self.request()[0], 400)
            self.db.enabled = False
            self.assertEqual(self.request()[0], 400)
            ask.assert_not_called()


if __name__ == '__main__':
    unittest.main()
