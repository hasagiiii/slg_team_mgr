"""Exercise the actual Responses transport with a mock provider and a local, synthetic pool."""
import io
import json
import unittest
from contextlib import nullcontext
from unittest.mock import Mock, patch
from urllib.error import HTTPError

import ai_usage
import team_ai
from consult_data import ConsultData
from consult_skills import ConsultSkills, compact


def stream(*events):
    return io.BytesIO(b''.join(b'data: ' + compact(e).encode() + b'\n\n' for e in events))


def call(name, category, query, ident):
    return dict(type='function_call', name=name, call_id=ident,
                arguments=compact(dict(category=category, query=query, offset=0)))


class SkillTest(unittest.TestCase):
    followup = '你可以自己查啊。skill都有了。查完了再告诉我。只需要告诉我孙权的西园这个宝物的就行了'

    def test_explicit_lookup_requires_tool_then_allows_answer(self):
        self.pool['items']['11306'] = 10
        self.provider.side_effect = [
            io.BytesIO(compact(dict(output=[call('mine', 'treasures', '西园', 'query1')])).encode()),
            io.BytesIO(b'{"output_text":"ok"}')]
        result = self.consult(question=self.followup)
        self.assertEqual(self.sent(0)['tool_choice'], 'required')
        self.assertNotIn('tool_choice', self.sent(1))
        self.assertEqual(result['skills'], [dict(scope='mine',category='treasures')])
        row = json.loads(self.sent(1)['input'][-1]['output'])['items'][0]
        self.assertEqual((row['name'],row['等级']), ('西园校尉印',10))

    def test_explicit_lookup_ignored_or_unsupported(self):
        self.pool['items']['11306'] = 10
        for first in (stream(dict(type='response.output_text.delta',delta='未经查询的回答'),
                             dict(type='response.completed',response={})),
                      HTTPError(self.config[0],400,'',{},io.BytesIO(b'tool_choice unsupported'))):
            with self.subTest(first=type(first).__name__):
                self.provider.reset_mock()
                self.provider.side_effect = [first,io.BytesIO(b'{"output_text":"verified"}')]
                result = self.consult(question=self.followup)
                self.assertEqual(result['answer'], 'verified')
                self.assertNotIn(('output','未经查询的回答'),self.events)
                self.assertNotIn('tool_choice', self.sent(1))
                pages = json.loads(self.sent(1)['input'])['已查资料']
                self.assertEqual([p['scope'] for p in pages], ['mine','game'])
                for page in pages:
                    self.assertEqual([t['name'] for t in page['items']], ['西园校尉印'])
                    self.assertTrue(page['items'][0]['效果'])

    def test_no_forced_tool_for_ordinary_or_negative_question(self):
        for question in ('怎么调整站位？','不用查资料，直接总结一下','不要调用skill，解释上文'):
            self.provider.return_value = io.BytesIO(b'{"output_text":"ok"}')
            self.consult(question=question)
            self.assertNotIn('tool_choice', self.sent(-1))

    def setUp(self):
        self.pool = dict(heroes={'10001': 30}, items={'11002': 2}, teamNotes={'0': 'private note'},
                         teams=[dict(level=30, members=[10001], troop=1000)])
        self.provider = self.enterContext(patch('urllib.request.build_opener')).return_value.open
        self.config = ('https://example.invalid/responses', 'test', None, '')
        self.load = Mock(side_effect=lambda: ConsultData(self.pool))
        self.events = []

    def consult(self, mode='auto', question='这队还有什么选择？'):
        context = team_ai.squad_gear.Plan({'本次问题': question, '历史问答': []}, self.pool)
        context.skills = ConsultSkills(mode, self.load)
        return team_ai.consult(self.config, context, None, lambda *event: self.events.append(event))

    def sent(self, step):
        return json.loads(self.provider.call_args_list[step].args[0].data)

    def test_auto_two_sources_and_usage(self):
        usage = dict(input_tokens=4, output_tokens=2, input_tokens_details=dict(cached_tokens=3))
        first = call('mine', 'heroes', '曹操', 'one')
        second = call('game', 'heroes', '孙权', 'two')
        self.provider.side_effect = [
            stream(dict(type='response.output_item.added', item={**first, 'arguments': ''}),
                   dict(type='response.function_call_arguments.delta', delta=first['arguments']),
                   dict(type='response.completed', response=dict(usage=usage))),
            io.BytesIO(compact(dict(output=[second], usage=usage)).encode()),
            stream(dict(type='response.output_text.delta', delta='建议'),
                   dict(type='response.completed', response=dict(usage=usage)))]
        with ai_usage.track(lambda: nullcontext(Mock()), 123, '/api/team-consult') as record:
            result = self.consult()
        self.assertEqual(record['total'], 18)
        stats = ai_usage.consult_stats(record)
        self.assertEqual((stats['calls'], stats['context'], stats['cached']), (3, 6, 9))
        self.assertIsNone(stats['window'])
        self.assertEqual(self.events, [('output', '建议')])
        self.assertEqual(result['skills'], [dict(scope=k, category='heroes') for k in ('mine', 'game')])
        self.assertEqual({t['name'] for t in self.sent(0)['tools']}, {'mine', 'game'})
        self.assertNotIn('曹操', self.sent(0)['input'])
        inputs = self.sent(2)['input']
        self.assertEqual([v.get('call_id') for v in inputs[1:]], ['one', 'one', 'two', 'two'])
        self.assertEqual(json.loads(inputs[2]['output'])['items'][0]['等级'], 30)
        self.assertEqual(json.loads(inputs[4]['output'])['items'][0]['name'], '孙权')
        self.assertNotIn('private note', str(inputs))
        self.load.assert_called_once()

    def test_missing_final_usage_does_not_reuse_lookup(self):
        self.provider.side_effect = [
            io.BytesIO(compact(dict(output=[call('mine', 'heroes', '曹操', 'one')],
                                    usage=dict(prompt_tokens=80, completion_tokens=20))).encode()),
            io.BytesIO(b'data: {"type":"response.output_text.delta","delta":"ok"}\n\ndata: [DONE]\n\n')]
        with ai_usage.track(lambda: nullcontext(Mock()), 123, '/api/team-consult') as record:
            self.assertEqual(self.consult()['answer'], 'ok')
        stats = ai_usage.consult_stats(record)
        self.assertEqual(stats['calls'], 2)
        self.assertIsNone(stats['context'])
        self.assertIsNone(stats['total'])

    def test_pinned_scope_and_bad_arguments(self):
        denied = call('mine', 'teams', '', 'denied')
        bad = dict(call('game', 'heroes', '', 'bad'), arguments='{"category":"heroes","account":"x"}')
        self.provider.side_effect = [stream(dict(type='response.completed', response=dict(output=[denied, bad]))),
                                     io.BytesIO(b'{"output_text":"ok"}')]
        result = self.consult('game', '查一下黄盖有哪些将缘组合')
        self.assertEqual([t['name'] for t in self.sent(0)['tools']], ['game'])
        self.assertEqual(result['skills'], [dict(scope='game', category='teams')])
        page = json.loads(self.sent(0)['input'])['已查资料'][0]
        self.assertGreater(page['total'], 0)
        self.assertTrue(all('黄盖' in entry['武将'] for entry in page['items']))
        for value in self.sent(1)['input'][2::2]:
            self.assertIn('error', json.loads(value['output']))

    def test_game_parameters_and_inventory_isolation(self):
        skills = ConsultSkills('auto', self.load)
        schemas = {t['name']: t['parameters'] for t in skills.tools()}
        self.assertNotIn('stars', schemas['mine']['properties'])
        self.assertTrue({'stars','level'} <= set(schemas['game']['required']))
        def query(scope='game', **params):
            args = dict(category='treasures', query='西园校尉印', offset=0, **params)
            return json.loads(skills.call(scope, compact(args)))
        self.assertIn('87.6%', query(level=10, stars=5)['items'][0]['效果'])
        self.assertIn('70%', query(level=10, stars=0)['items'][0]['效果'])
        self.assertIn('58%', query(level=7, stars=0)['items'][0]['效果'])
        self.assertIn('notice', query(level=7, stars=0))
        for params in [dict(level=[]), dict(stars=True), dict(stars=6), dict(level=0)]:
            self.assertIn('error', query(**params))
        self.assertIn('error', query('mine', level=1))

    def test_level_and_stars_without_native_tools(self):
        self.provider.side_effect = [HTTPError(self.config[0],400,'',{},io.BytesIO(b'tools not supported')),
                                     io.BytesIO(b'{"output_text":"ok"}')]
        self.consult(question='帮我查图鉴里西园校尉印三星 7 级的技能数值')
        page = json.loads(self.sent(1)['input'])['已查资料'][0]
        self.assertEqual(page['scope'], 'game')
        item, = page['items']
        self.assertEqual((item['等级'],item['星级']), (7,3))
        self.assertIn('68.6%', item['效果'])

    def test_unsupported_gateway(self):
        self.provider.side_effect = [HTTPError(self.config[0], 400, '', {}, io.BytesIO(b'tools not supported')),
                                     io.BytesIO(b'{"output_text":"ok"}')]
        result = self.consult('auto', '我的宝物有哪些？')
        self.assertEqual(result['skills'], [dict(scope='mine', category='treasures')])
        self.assertNotIn('tools', self.sent(1))
        self.assertIn('玉杯', self.sent(1)['input'])

    def test_replacement_preloads_both_sources_before_model_answers(self):
        question = '你可以直接查询我拥有的，或者游戏库有的。 给我具体一点的更优或者替代宝物。'
        self.provider.return_value = io.BytesIO(b'{"output_text":"ok"}')
        result = self.consult(question=question)
        self.assertEqual(result['skills'], [dict(scope=k, category='treasures') for k in ('mine', 'game')])
        pages = json.loads(self.sent(0)['input'])['已查资料']
        mine = [row for page in pages if page['scope']=='mine' for row in page['items']]
        game = [row for page in pages if page['scope']=='game' for row in page['items']]
        self.assertEqual([r['name'] for r in mine], ['玉杯'])
        self.assertEqual(mine[0]['等级'], 2)
        self.assertEqual(len(game), 113)
        self.assertTrue(all(r['效果'] for r in mine+game))
        self.assertNotIn('private note', self.sent(0)['input'])
        self.assertLessEqual(sum(len(compact(p)) for p in pages), 36000)

    def test_treasure_comparison_scope_followup_and_full_inventory(self):
        self.pool['equipment'] = {'10001': [11002, None]}
        for mode in ('mine', 'game'):
            skills = ConsultSkills(mode, self.load)
            skills.preload('从我拥有的和游戏库里找玉杯的替代宝物')
            self.assertEqual(skills.used, [dict(scope=mode, category='treasures')])
            first = next(iter(skills.results.values()))['items'][0]
            self.assertIn('效果', first)
            if mode == 'mine':
                self.assertEqual(first['佩戴武将'], '曹操')
            else:
                self.assertNotIn('佩戴武将', first)
        data = ConsultData({})
        page = data.query('game', 'treasures')
        while True:
            self.pool['items'].update({str(t['id']): 1 for t in page['items']})
            if page['next'] is None:
                break
            page = data.query('game', 'treasures', offset=page['next'])
        skills = ConsultSkills('auto', self.load)
        skills.preload('有更好的替代吗？', history=[{'question': '这队的宝物怎么配？'}])
        self.assertEqual({s['scope'] for s in skills.used}, {'mine', 'game'})
        self.assertLessEqual(len(skills.results), 12)
        self.assertGreaterEqual(skills.remaining, 0)
        for source in ('mine', 'game'):
            pages = [p for p in skills.results.values() if p['scope'] == source]
            self.assertEqual(sum(len(p['items']) for p in pages), 113, source)
        inventory = ConsultSkills('mine', self.load)
        inventory.plan('我的宝物库存有哪些？', [])
        rows = [t for page in inventory.results.values() for t in page['items']]
        self.assertEqual(len({r['name'] for r in rows}), 113)
        self.assertTrue(all(r['效果'] and r['等级'] and '星级' in r for r in rows))

    def test_bounded_and_no_lookup_for_normal_question(self):
        self.provider.return_value = io.BytesIO(b'{"output_text":"ok"}')
        self.assertEqual(self.consult(), {'answer': 'ok'})
        self.load.assert_not_called()
        self.provider.side_effect = [io.BytesIO(compact(dict(output=[call('mine', 'teams', '1', str(i))])).encode())
                                     for i in range(3)] + [io.BytesIO(b'{"output_text":"ok"}')]
        self.assertEqual(self.consult('mine', '第1队怎么样？')['answer'], 'ok')
        self.assertNotIn('tools', self.sent(-1))
        self.assertEqual(self.provider.call_count, 5)


if __name__ == '__main__':
    unittest.main()
