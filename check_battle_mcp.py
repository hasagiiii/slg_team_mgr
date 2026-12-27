"""Verify the actual stdio protocol, engine and consultation round trip without a paid API."""
import io
import json
import subprocess
import sys
import unittest
from copy import deepcopy
from unittest.mock import patch

import battle_mcp as mcp
import team_ai
from consult_skills import ConsultSkills, battle_summary


class BattleMCPTest(unittest.TestCase):
    def setUp(self):
        self.pool = dict(teams=[dict(level=33,members=[10001,None,None]),dict(level=35,members=[10002])],
                         equipment={'10001':[11002,None]},items={'11002':2},teamNotes={'0':'PRIVATE'})

    def test_stdio(self):
        params={'left':{'heroes':['刘备','关羽','张飞']},'right':{'heroes':['曹操','郭嘉','荀彧'],'tech':0,'buildings':{'魏':0},'formation':15501,'troop':1000},'seed':0}
        messages=[{'jsonrpc':'2.0','id':1,'method':'initialize','params':{'protocolVersion':'2025-06-18'}},
                  {'jsonrpc':'2.0','method':'notifications/initialized'},
                  {'jsonrpc':'2.0','id':2,'method':'tools/list'},
                  {'jsonrpc':'2.0','id':3,'method':'tools/call','params':{'name':'simulate_battle','arguments':params}},
                  {'jsonrpc':'2.0','id':4,'method':'tools/call','params':{'name':'simulate_battle','arguments':{'right':{'team':1}}}}]
        proc=subprocess.run([sys.executable,str(mcp.ROOT/'battle_mcp.py')],input=b''.join(json.dumps(m).encode()+b'\n' for m in messages),capture_output=True,timeout=30,check=True)
        init,listed,called,invalid=[json.loads(line)['result'] for line in proc.stdout.splitlines()]
        self.assertIn('tools',init['capabilities'])
        self.assertEqual(listed['tools'][0]['name'],'simulate_battle')
        self.assertTrue(invalid['isError'])
        self.assertFalse(called.get('isError'),called)
        r=called['structuredContent']
        self.assertEqual(r['seed'],0)
        self.assertEqual(set(r['left']['tech'].values()),{10})
        self.assertEqual(set(r['left']['buildings'].values()),{10})
        self.assertEqual(set(r['right']['tech'].values()),{0})
        self.assertEqual(r['right']['buildings']['totem魏'],0)
        self.assertEqual((r['right']['formationId'],r['right']['troopId']),(15501,1000))
        resource=called['content'][1]['resource']
        self.assertEqual(resource['mimeType'],'text/html')
        self.assertIn('刘备',resource['text'])
        self.assertIn(r['outcome'],resource['text'])
        self.assertNotIn('<script',mcp.card({**r,'outcome':'<script>bad</script>'}))

    def test_consult(self):
        args={'right':{'team':2,'buildings':0},'left':{'level':50},'seed':17}
        self.assertEqual(mcp.resolve(args,self.pool,0)['left']['peak'],50)
        call=dict(type='function_call',name=mcp.NAME,arguments=json.dumps(args),call_id='one')
        ctx=team_ai.squad_gear.Plan({'本次问题':'请用本队与第 2 队进行实战演练','历史问答':[]},self.pool)
        ctx.skills=ConsultSkills('auto',None,self.pool,0)
        with patch('urllib.request.build_opener') as opener:
            provider=opener.return_value.open
            provider.side_effect=[io.BytesIO(json.dumps({'output':[call]}).encode()),io.BytesIO(b'{"output_text":"ok"}')]
            result=team_ai.consult(('https://example.invalid','test',None,''),ctx,None,lambda *args:None)
            first,last=[json.loads(c.args[0].data) for c in provider.call_args_list]
        self.assertEqual([t['name'] for t in first['tools']],[mcp.NAME])
        self.assertNotIn('tools',last)
        self.assertNotIn('PRIVATE',str(last))
        self.assertEqual(json.loads(last['input'][-1]['output']),battle_summary(result['battle']))
        self.assertNotIn('snapshot',last['input'][-1]['output'])
        self.assertEqual(result['battle']['left']['snapshot']['enemy']['config']['items']['11002'],2)
        self.assertEqual(result['battle']['left']['heroes'][0]['id'],10001)
        self.assertEqual(result['battle']['right']['heroes'][0]['id'],10002)
        self.assertEqual(result['skills'],[{'scope':'battle','category':'simulation'}])

    def test_batch_consult(self):
        ctx=team_ai.squad_gear.Plan({'本次问题':'你分别用这几种方案演练100次。告诉最终胜率如何。',
            '历史问答':[dict(question='有哪些方案？',answer='宝物不变，比较枪兵和盾兵。')]},self.pool)
        ctx.skills=ConsultSkills('auto',None,self.pool,0)
        args={'seed':0,'right':{'team':2,'formation':15501,'troop':1000},'plans':[
            {'name':name,'left':{'troop':arm,'formation':15501}} for name,arm in [('方案甲',1000),('方案乙',3000)]]}
        call=dict(type='function_call',name=mcp.NAME,arguments=json.dumps(args),call_id='batch')
        with patch('urllib.request.build_opener') as opener:
            provider=opener.return_value.open
            provider.side_effect=[io.BytesIO(json.dumps({'output':[call]}).encode()),io.BytesIO(b'{"output_text":"ok"}')]
            result=team_ai.consult(('https://example.invalid','test',None,''),ctx,None,lambda *args:None)
            first,last=[json.loads(c.args[0].data) for c in provider.call_args_list]
        self.assertIn('plans',first['tools'][0]['parameters']['properties'])
        r=result['battle']
        self.assertEqual((r['mode'],r['count'],r['seed']),('batch',100,0))
        self.assertEqual([g['name'] for g in r['groups']],['方案甲','方案乙'])
        self.assertEqual(json.loads(last['input'][-1]['output']),r)
        for g in r['groups']:
            self.assertEqual(g['wins']+g['draws']+g['losses'],100)
            self.assertEqual(g['winRate'],g['wins'])
            self.assertIn(g['name'],mcp.card(r))
        self.assertNotIn('snapshot',str(r))

    def test_batch_errors(self):
        skills=ConsultSkills('auto',None,self.pool,None)
        skills.plan('两种方案各演练100次',[])
        args={'right':{'team':2},'plans':[{'left':{'team':1}}, {'name':'加智力','left':{'heroes':[{'name':'郭嘉','points':[0,111,0,0]}]}}]}
        error=json.loads(skills.call(mcp.NAME,json.dumps(args)))['error']
        self.assertRegex(error,'第 2 组.*加智力.*左方.*郭嘉.*智力111.*合计 111.*可用.*超出')
        self.assertIsNone(skills.report)

    def test_mirror_treasure_followup(self):
        pool = dict(teams=[dict(level=30, members=[10001]),
                           dict(level=46, members=[10202,10101,None], positions=[1,0,2],shape=15503,troop=1000)],
                    equipment={'10202':[11306,11002]}, items={'11306':10,'11002':4,'11408':10,'11212':1},
                    treasureStars={'i11408':1},research={'1':5,'65092':7,'totem吴':3})
        before=deepcopy(pool)
        ctx=team_ai.squad_gear.Plan({'本次问题':'你用这个队伍，只换你推荐的这几个宝物，分别给我一个批量100次演练的胜率。',
            '历史问答':[dict(question='孙权的西园校尉印有替代吗？',answer='保留玉杯，推荐伏波长鞭、覆舟铁鞭、传国玉玺。')]},pool)
        ctx.skills=ConsultSkills('auto',None,pool,1)
        call=dict(type='function_call',name=mcp.COMPARE,arguments='{}',call_id='batch')
        with patch('urllib.request.build_opener') as opener:
            provider=opener.return_value.open
            provider.side_effect=[io.BytesIO(json.dumps({'output':[call]}).encode()),io.BytesIO(b'{"output_text":"ok"}')]
            result=team_ai.consult(('https://example.invalid','test',None,''),ctx,None,lambda *args:None)
            first,last=[json.loads(c.args[0].data) for c in provider.call_args_list]
        self.assertEqual([t['name'] for t in first['tools']],[mcp.COMPARE])
        r=result['battle']
        self.assertEqual(json.loads(last['input'][-1]['output']),battle_summary(r))
        self.assertNotIn('snapshot',last['input'][-1]['output'])
        self.assertEqual(r['snapshot']['enemy']['config']['equipment']['10202'][0],11306)
        self.assertEqual(r['groups'][0]['snapshot']['enemy']['config']['equipment']['10202'][0],11408)
        self.assertEqual((r['count'],r['hero'],r['original'],r['formation'],r['troop']),(100,'孙权','西园校尉印','雁行阵','枪兵'))
        self.assertEqual([(g['name'],g['level'],g['stars'],g['owned']) for g in r['groups']],
                         [('伏波长鞭',10,1,True),('覆舟铁鞭',1,0,True),('传国玉玺',10,0,False)])
        for g in r['groups']:
            self.assertEqual(g['wins']+g['draws']+g['losses'],100)
            self.assertEqual(g['winRate'],g['wins'])
            self.assertGreater(g['avgOpponentLoss'],0)
        self.assertEqual(pool,before)
        side=mcp.mirror_side(pool,1)
        self.assertEqual((side['positions'],side['tech']['1'],side['tech']['65092'],side['buildings']['totem吴']),([1,0,2],5,7,3))

    def test_comparison_gateway_fallback_and_boundaries(self):
        ctx=team_ai.squad_gear.Plan({'本次问题':'只换玉杯为镇军印和太平要术，各演练5场','历史问答':[]},self.pool)
        ctx.skills=ConsultSkills('battle',None,self.pool,0)
        with patch('urllib.request.build_opener') as opener:
            provider=opener.return_value.open
            provider.side_effect=[io.BytesIO(b'{"output_text":"missing tool"}'),io.BytesIO(b'{"output_text":"ok"}')]
            result=team_ai.consult(('https://example.invalid','test',None,''),ctx,None,lambda *args:None)
        self.assertEqual(result['battle']['count'],5)
        self.assertEqual(len(result['battle']['groups']),2)
        for text in ['只换玉杯为镇军印，对战第2队演练','把玉杯换成镇军印，对战刘备、关羽、张飞']:
            skills=ConsultSkills('battle',None,self.pool,0);skills.plan(text,[])
            self.assertEqual(skills.tools()[0]['name'],mcp.NAME)
        for original,names,count in [('玉杯',['镇军印'],101),('玉杯',['玉杯'],1),('镇军印',['太平要术'],1)]:
            with self.assertRaises(ValueError):
                mcp.compare_treasures(self.pool,0,original,names,count)

    def test_same_catalog_sword_two_star_levels(self):
        pool = dict(teams=[dict(level=45,members=[10202,10101,10001],shape=15503,troop=1000)],
                    equipment={'10202':[11306,11002]},items={'11306':10,'11002':4})
        before = deepcopy(pool)
        history = [dict(question='西园校尉印的替代品？', answer='保留玉杯，换下西园校尉印。')]
        for mode,question in [('auto','替换成八面汉剑呢。0星10级。 1星10级，你分别对战一下看看胜率。'),
                              ('battle','替换成八面汉剑呢。游戏资料库里有这个宝物，0星10级。1星10级，你分别对战一下看看胜率。')]:
            skills = ConsultSkills(mode,None,pool,0)
            skills.plan(question,history)
            self.assertEqual(skills.tools()[0]['name'],mcp.COMPARE)
            self.assertEqual(skills.comparison['settings']['八面汉剑'],[{'level':10,'stars':0},{'level':10,'stars':1}])
            self.assertEqual(skills.comparison['original'],'西园校尉印')
        report=json.loads(skills.call(mcp.COMPARE,'{}'))
        self.assertEqual([(g['name'],g['level'],g['stars'],g['owned']) for g in report['groups']],
                         [('八面汉剑',10,0,False),('八面汉剑',10,1,False)])
        for g in report['groups']:
            self.assertEqual(g['wins']+g['draws']+g['losses'],100)
        self.assertEqual(pool,before)
        pool['items']['11411']=4
        pool['treasureStars']={'i11411':3}
        skills=ConsultSkills('auto',None,pool,0)
        skills.plan('把西园校尉印换成八面汉剑，0星和1星都按10级，分别演练3场',history)
        r=skills.run_comparison({})
        self.assertEqual([(g['stars'],g['level'],g['custom']) for g in r['groups']],[(0,10,True),(1,10,True)])
        self.assertEqual((pool['items']['11411'],pool['treasureStars']['i11411']),(4,3))
        disabled=ConsultSkills('auto',None,pool,0)
        disabled.plan('别演练，直接说结论',[])
        self.assertFalse(disabled.battle)

    def test_general_no_default_team(self):
        skills=ConsultSkills('battle',None,self.pool,None)
        skills.plan('实战演练',[])
        self.assertEqual(skills.tools()[0]['parameters']['required'],['left','right'])
        self.assertIn('我方',skills.call(mcp.NAME,'{"right":{"team":1}}'))
        payload=mcp.resolve({'left':{'team':2},'right':{'team':1}},self.pool,None)
        self.assertEqual(payload['left']['heroes'][0]['id'],10002)
        self.assertEqual(payload['right']['heroes'][0]['id'],10001)

    def test_missing_opponent(self):
        skills=ConsultSkills('battle',None,self.pool,0)
        skills.plan('演练',[])
        self.assertIn('对手',skills.call(mcp.NAME,'{}'))
        self.assertFalse(skills.used)
        self.assertIsNone(skills.report)

if __name__=='__main__':
    unittest.main()
