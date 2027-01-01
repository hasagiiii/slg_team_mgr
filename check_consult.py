"""Exercise team chat without a real player, database or model request."""
import io
import base64
from urllib.error import HTTPError
from PIL import Image
import json
import unittest
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from contextlib import nullcontext
from email.message import Message
from unittest.mock import patch

import slg_local as app
import team_ai


class Catalog:
    enabled = True

    def execute(self, query, args=None):
        if 'INSERT INTO ai_usage' in query:
            return None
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
            return [(dict(id=61, name='宝物甲', grade='橙', type='主动'), [dict(chance=25, effect='伤害')])]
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

    def test_report_consult(self):
        key='a'*32
        self.data=dict(account='owner',general=True,reportId=key,question='请复盘这场采集战报',history=[])
        payload={'流水':['1 实战记录'],'winner':'attack'}
        with patch.object(app.real_reports,'analysis_payload',return_value=json.dumps(payload)) as load, \
             patch.object(app.real_reports,'record_usage') as record,patch('urllib.request.build_opener') as opener:
            for history in ([],[dict(question='请复盘这场采集战报',answer='前一轮')]):
                self.data['history']=history
                opener.return_value.open.return_value=io.BytesIO(app.encode(dict(output_text='实战复盘',usage=dict(input_tokens=101,output_tokens=20))))
                code,events=self.request()
                self.assertEqual(code,200)
                self.assertEqual(events[-1]['data']['usage']['total'],121)
                load.assert_called_with(17,key)
                request=json.loads(opener.return_value.open.call_args.args[0].data)
                self.assertIn('采集战报',request['instructions'])
                self.assertIn('实战记录',json.dumps(request['input'],ensure_ascii=False))
                self.assertEqual('前一轮' in json.dumps(request['input'],ensure_ascii=False),bool(history))
                self.assertEqual(record.call_args.args[:2],(17,key))
                self.assertEqual(record.call_args.kwargs['answer'],'实战复盘')
            self.assertEqual(record.call_count,2)
            self.data.update(general=False,team=1,members=[None,11])
            self.assertNotEqual(self.request()[0],200)
            self.assertEqual(load.call_count,2)

    def test_resume_cancel_and_reuse(self):
        rid=uuid.uuid4().hex
        self.data.update(requestId=rid,session=dict(thread='t',members='team',key='k',at=1))
        entered,release,second,finish=[threading.Event() for _ in range(4)]
        def model(config,instructions,prompt,limit,protect,emit,skills=None):
            emit('output','已收到')
            if not entered.is_set():entered.set();release.wait(5)
            else:second.set();finish.wait(5)
            return '完整回答'
        def action(name,request=rid,**kw):
            with patch.object(self,'data',dict(account='owner',action=name,requestId=request,**kw)):
                return self.request()[1][0]
        with patch.object(team_ai,'ask',side_effect=model) as ask:
            try:
                self.assertEqual(self.request()[1][0]['state'],'running')
                self.assertTrue(entered.wait(2))
                self.assertEqual(action('active')['session']['question'],self.data['question'])
                self.assertEqual(action('resume')['partial'],'已收到')
                self.assertEqual(self.request()[1][0]['requestId'],rid)
                self.assertEqual(ask.call_count,1)
                self.assertEqual(team_ai.consultation(18,dict(action='resume',requestId=rid))['state'],'missing')
                self.data['requestId']=new=uuid.uuid4().hex
                self.assertEqual(self.request()[1][0]['state'],'busy')
                self.assertEqual(action('cancel')['state'],'cancelled')
                self.assertEqual(self.request()[1][0]['state'],'running')
                self.assertTrue(second.wait(2));release.set()
                self.assertEqual(action('cancel')['state'],'cancelled')
                self.assertEqual(action('active')['requestId'],new)
                finish.set()
                self.assertEqual(action('resume',new,offset=3)['result']['answer'],'完整回答')
                self.assertEqual(action('resume',new)['state'],'done')
                self.assertEqual(ask.call_count,2)
                self.assertEqual(action('active')['state'],'missing')
            finally:release.set();finish.set()

    def test_failed_battle_resume_retry_and_scope(self):
        from battle_mcp import InvalidArguments,NAME
        question='对第1队实战演练'
        session=dict(key='lineup',thread='one',members='team',at=1)
        source=uuid.uuid4().hex
        def send(uid=17,rid=None,**changes):
            rid=rid or uuid.uuid4().hex
            self.data=dict(dict(account='owner',team=1,members=[None,11],question=question,
                                session=session,requestId=rid,retryFrom=source),**changes)
            player=(uid,'owner',None)
            code,events=self.request(player)
            self.assertEqual(code,200)
            result=events[0]
            if result['state']=='running':
                with patch.object(self,'data',dict(account='owner',requestId=rid,action='resume',offset=0)):
                    result=self.request(player)[1][0]
            return result
        def call(i):
            item=dict(type='function_call',call_id=str(i),name=NAME,arguments=json.dumps(dict(right=dict(team=1))))
            return io.BytesIO(app.encode(dict(output=[item])))
        error='第 1 组左方【孙权】统率50，可用 40 点，超出 10 点。'
        with patch('urllib.request.build_opener') as opener,patch('battle_mcp.simulate',side_effect=InvalidArguments(error,dict(field='points',maxTotal=40,value=[0,0,50,0]))) as simulate:
            provider=opener.return_value.open
            provider.side_effect=[call(1),call(2)]
            first=send(rid=source,retryFrom=None)
            self.assertEqual(first['state'],'error')
            self.assertTrue(first['hasBattleFeedback'])
            self.assertEqual(first,send(rid=source))
            self.assertEqual(simulate.call_count,1)
            self.assertEqual(provider.call_count,2)
            for changes in [dict(uid=18),dict(session={**session,'thread':'two'}),dict(session={**session,'key':'other'}),
                            dict(question='其他问题'),dict(retryFrom=None)]:
                provider.side_effect=[io.BytesIO(app.encode(dict(output_text='无战报')))]
                send(**changes)
                self.assertNotIn(error,json.loads(provider.call_args.args[0].data)['input'])
            simulate.side_effect=None
            simulate.return_value={'ok':True,'outcome':'平局'}
            provider.side_effect=[call(3),io.BytesIO(app.encode(dict(output_text='完成')))]
            self.assertEqual(send(question='继续')['state'],'done')
            req=json.loads(provider.call_args_list[-2].args[0].data)
            ctx=json.loads(req['input'])
            self.assertEqual(ctx['上次未完成的演练'],dict(question=question,tool=NAME,errors=[dict(error=error,details=dict(field='points',maxTotal=40,value=[0,0,50,0]))]))
            self.assertNotIn('private',req['input'])
            self.assertNotIn(source,req['input'])
            self.assertEqual(req['tool_choice'],'required')
            provider.side_effect=[io.BytesIO(app.encode(dict(output_text='无战报')))]
            send()
            self.assertNotIn(error,json.loads(provider.call_args.args[0].data)['input'])

    def test_stop_provider_wait(self):
        waiting,closed=threading.Event(),threading.Event()
        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                self.rfile.read(int(self.headers['Content-Length']))
                waiting.set();self.connection.settimeout(4)
                if not self.rfile.read(1):closed.set()
        with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                rid=uuid.uuid4().hex
                config=(f'http://127.0.0.1:{server.server_port}/','local',None,'')
                def run(emit):return team_ai.ask(config,'test','test',10,None,emit)
                team_ai.consultation(19,dict(requestId=rid,question='test',session={}),run)
                self.assertTrue(waiting.wait(2))
                team_ai.consultation(19,dict(action='cancel',requestId=rid))
                self.assertTrue(closed.wait(2))
            finally:server.shutdown()

    def test_only_selected_team_and_public_answer(self):
        def model(config, instructions, prompt, limit, protect, emit, skills=None):
            self.assertIn('Markdown', instructions)
            self.assertIn('> **结论**', instructions)
            self.assertIn('## 小标题', instructions)
            self.assertIn('满星最优', instructions)
            self.assertIn('具体增幅未知', instructions)
            self.assertNotIn('private', prompt)
            self.assertNotIn('owner', prompt)
            ctx = json.loads(prompt)
            self.assertEqual(ctx['队号'], 2)
            self.assertEqual(ctx['历史问答'], self.data['history'])
            self.assertEqual(ctx['本次问题'], self.data['question'])
            first, hero, last = ctx['阵位']
            self.assertEqual(hero['点数上限'],30)
            self.assertIsNone(first)
            self.assertIsNone(last)
            self.assertEqual(hero['专属效果'], '当前等级')
            self.assertEqual(hero['自由宝物'][1]['宝物'], '宝物甲')
            self.assertEqual(hero['自由宝物'][1]['星级上限'], 5)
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

    def test_consult_public_usage(self):
        reply = dict(output_text='建议', context_window=128000,
                     usage=dict(input_tokens=900, output_tokens=100, input_tokens_details=dict(cached_tokens=600)))
        with patch('urllib.request.build_opener') as opener:
            opener.return_value.open.return_value = io.BytesIO(app.encode(reply))
            code, events = self.request()
        self.assertEqual(code, 200)
        stats = events[-1]['data']['usage']
        self.assertGreaterEqual(stats.pop('elapsedMs'), 0)
        self.assertEqual(stats, dict(input=900, output=100, total=1000, cached=600, calls=1, context=1000, window=128000))

    def test_first_reply_and_stone_followup(self):
        with patch.object(team_ai, 'ask', return_value='分析') as ask:
            with patch.dict(self.data, history=[]):
                self.assertEqual(self.request()[0], 200)
            rules, prompt = ask.call_args.args[1:3]
            for heading in ('优化空间', '克制谁', '被谁克制'):
                self.assertIn('## '+heading, rules)
            self.assertNotIn('阵石预配', json.loads(prompt))
            self.pool['teams'][1]['stones'] = {'16307': 22}
            with patch.dict(self.data, question='阵石最优摆法？'):
                self.assertEqual(self.request()[0], 200)
            rules, prompt = ask.call_args.args[1:3]
            self.assertNotIn('## 克制谁', rules)
            self.assertIn('禁止只按属性点总和', rules)
            info = json.loads(prompt)['阵石预配']
            self.assertEqual(info['武将格号'], {'武将甲': 30})
            self.assertEqual(info['当前摆法'], [['圭臬', [23, 24, 25], []]])
            self.assertTrue(info['可行组合'])
            self.assertTrue(all(row[2] == ['武将甲'] for row in info['摆法编号'].values()))

    def test_stone_combinations(self):
        heroes = {i: {'姓名': str(i)} for i in (1, 2, 3)}
        for shape, board in team_ai.FORMATION_BOARDS['boards'].items():
            team = dict(shape=int(shape), members=[1, 2, 3], positions=[2, 0, 1])
            data = team_ai.consult_stones(team, heroes)
            with self.subTest(shape=shape):
                self.assertTrue(data['可行组合'])
                self.assertEqual(list(data['武将格号'].values()), [board['eyes'][j]+1 for j in team['positions']])
                for plan in data['可行组合']:
                    occupied = set()
                    for key in plan:
                        name, pads, targets = data['摆法编号'][key]
                        self.assertTrue(data['效果'][name])
                        self.assertTrue(occupied.isdisjoint(pads))
                        occupied.update(pads)
                        self.assertTrue(all(''.join(board['matrix'])[p-1]=='1' for p in pads))
                        expected = [who for who, cell in data['武将格号'].items() if any(
                            abs((cell-1)//9-(p-1)//9)<=1 and abs((cell-1)%9-(p-1)%9)<=1 for p in pads)]
                        self.assertCountEqual(targets, expected)
                print(shape, len(data['可行组合']), len(json.dumps(data, ensure_ascii=False)))
        team = dict(members=[1, 2, 3], cells=[22, 31, 33])
        for _, pads, targets in team_ai.consult_stones(team, heroes)['摆法编号'].values():
            self.assertNotIn(23, pads)
            self.assertNotIn('1', targets)
        team['cells'] = [22, 23, 24]
        self.assertFalse(team_ai.consult_stones(team, heroes)['可行组合'])

    def test_general_without_team_context(self):
        self.data = dict(account='owner', general=True, question='枪兵克制什么兵种？', history=[])
        def model(config, instructions, prompt, limit, protect, emit, skills=None):
            self.assertIn('没有绑定任何队伍', instructions)
            self.assertNotIn('以当前队伍为默认背景', instructions)
            self.assertNotIn('本队核心打法', instructions)
            self.assertIsNone(skills.index)
            self.assertEqual(json.loads(prompt), {'本次问题':self.data['question'], '历史问答':[],
                                                  '可查来源':['mine','game'], '已查资料':[]})
            return '枪克骑。'
        with patch.object(team_ai, 'ask', model), patch.object(team_ai, 'hero_context', side_effect=AssertionError):
            self.assertEqual(self.request()[0], 200)
            self.pool['teams'] = []
            self.assertEqual(self.request()[0], 200)
            for bad in [dict(team=0), dict(members=[]), dict(general='true')]:
                with patch.dict(self.data, bad):
                    self.assertEqual(self.request()[0], 400)

    def test_images_and_tool_continuation(self):
        blob=io.BytesIO()
        Image.effect_noise((420,420),90).save(blob,'JPEG')
        url='data:image/jpeg;base64,'+base64.b64encode(blob.getvalue()).decode()
        self.assertGreater(len(url),49152)
        self.data.update(question='图里宝物如何搭配？',images=[url,url],history=[])
        tool=dict(type='function_call',name='game',arguments='{"category":"treasures","query":"11411"}',call_id='one')
        for first in [io.BytesIO(json.dumps({'output':[tool]}).encode()),
                      HTTPError('https://example.invalid',400,'',{},io.BytesIO(b'tools not supported'))]:
            with patch('urllib.request.build_opener') as opener:
                provider=opener.return_value.open
                provider.side_effect=[first,io.BytesIO(b'{"output_text":"ok"}')]
                code,events=self.request()
                self.assertEqual(code,200)
                self.assertEqual(events[-1]['data']['answer'],'ok')
                self.assertEqual(provider.call_count,2)
                for call in provider.call_args_list:
                    content=json.loads(call.args[0].data)['input'][0]['content']
                    self.assertEqual(content[0]['type'],'input_text')
                    self.assertNotIn('base64',content[0]['text'])
                    self.assertIn('阵位',json.loads(content[0]['text']))
                    self.assertEqual([c['image_url'] for c in content[1:] if c['type']=='input_image'],[url,url])
        self.data=dict(account='owner',general=True,question='',images=[url])
        with patch('urllib.request.build_opener') as opener:
            provider=opener.return_value.open
            provider.return_value=io.BytesIO(b'{"output_text":"ok"}')
            self.assertEqual(self.request()[0],200)
            content=json.loads(provider.call_args.args[0].data)['input'][0]['content']
            self.assertNotIn('阵位',json.loads(content[0]['text']))
            self.assertEqual(content[1]['image_url'],url)
        with patch.object(team_ai,'ask') as ask:
            for images in [None, [url]*5,['https://example.invalid/a.png'],['data:image/png;base64,AA=='],[url.replace('jpeg','png')]]:
                self.data.update(images=images)
                self.assertEqual(self.request()[0],400)
            ask.assert_not_called()

    def test_rejections(self):
        with patch.object(team_ai, 'ask') as ask:
            self.assertEqual(self.request(None)[0], 401)
            self.assertEqual(self.request((18, 'other', None))[0], 409)
            for change in [dict(team=-1), dict(team=True), dict(team=2), dict(members=[11]),
                           dict(question=' '), dict(question='问'*501), dict(history=[{}]), dict(skill='other'),
                           dict(history=self.data['history']*4)]:
                with self.subTest(change=change), patch.dict(self.data, change):
                    self.assertEqual(self.request()[0], 400)
            self.db.enabled = False
            self.assertEqual(self.request()[0], 400)
            ask.assert_not_called()


if __name__ == '__main__':
    unittest.main()
