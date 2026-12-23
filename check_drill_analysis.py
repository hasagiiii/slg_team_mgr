"""Offline checks for AI analysis of sanitized drill results."""
import io
import json
import unittest
from unittest.mock import patch

import team_ai
from mail_config import Problem


class DrillAnalysis(unittest.TestCase):
    def report(self):
        return {'mode': 'single', 'verdict': '我方胜利', 'battle': {
            'outcome': '我方胜利', 'uncertain': ['战具技能'], 'rounds': 3,
            'left': [[5000, 5000], [3200, 1100]],
            'initiative': [[{'name': '甲', 'side': '我方', 'speed': 120, 'reason': '先攻'}]],
            'units': [{'side': '我方', 'name': '甲', '兵种': '枪兵', 'damage': 3900,
                       'heals': 0, 'max': 5000, 'hp': 3200, 'actions': []}]
        }}

    def test_prompt_is_json_and_answer_is_returned(self):
        captured = {}
        def fake_ask(config, rules, prompt, limit, protect):
            captured.update(rules=rules, prompt=prompt, limit=limit)
            return '结论\n建议调整先攻。'
        with patch.object(team_ai, 'ask', side_effect=fake_ask):
            config, report = team_ai.prepare_drill(type('DB', (), {
                'execute': lambda self, query: type('R', (), {'fetchone': lambda self: ('url', 'model', None, True, '')})()
            })(), {'report': self.report()})
            result = team_ai.analyze_drill(config, report, lambda raw, create: raw)
        self.assertEqual(result['answer'], '结论\n建议调整先攻。')
        self.assertEqual(json.loads(captured['prompt'])['battle']['outcome'], '我方胜利')
        self.assertIn('克制关系', captured['rules'])
        for word in ('Markdown','阵型','技能','战法','加点','换队','点数上限'):
            self.assertIn(word, captured['rules'])
        self.assertEqual(captured['limit'], 3000)

    def test_stream_only_responses_without_browser_callback(self):
        config=('https://example.invalid/v1/responses','test-model',None,'')
        events=(
            'data: {"type":"response.output_text.delta","delta":"战报"}\n\n'
            'data: {"type":"response.output_text.delta","delta":"分析"}\n\n'
            'data: {"type":"response.output_text.done","text":"战报分析"}\n\n'
            'data: {"type":"response.completed","response":{"status":"completed"}}\n\n'
        )
        with patch.object(team_ai.urllib.request,'build_opener') as opener:
            send=opener.return_value.open
            send.side_effect=[io.BytesIO(events.encode()), io.BytesIO(b'{"output_text":"OK"}'),
                              io.BytesIO(events.split('data: {"type":"response.completed"')[0].encode())]
            result=team_ai.analyze_drill(config,self.report(),None)
            self.assertEqual(result,{'answer':'战报分析'})
            self.assertIn('测试成功',team_ai.run(config,None,None)['message'])
            with self.assertRaisesRegex(Problem,'提前断开'):
                team_ai.analyze_drill(config,self.report(),None)
            for call in send.call_args_list:
                req=call.args[0]
                self.assertEqual(req.full_url,config[0])
                self.assertIs(json.loads(req.data)['stream'],True)
                self.assertIn('text/event-stream',req.get_header('Accept'))

    def test_personal_options_and_switch_trigger(self):
        pool={'heroes':{'1':40,'2':40,'3':40},'items':{'11':2},'training':{},'equipment':{'2':[11,None]},
              'teams':[{'level':40,'members':[1,None,None]},{'level':38,'members':[2,3,None],'troop':1000}],
              'teamNotes':{'0':'私有备注'},'kitLibrary':{'私有记录':{}}}
        class DB:
            def execute(self,query,params=None):
                if 'FROM tactics' in query:return [(4,'反击',{'effect':'测试效果'})]
                if 'FROM treasures' in query:return [({'id':11,'name':'书','type':'主动'},[{},dict(chance=45,effect='技能说明')])]
                if 'FROM heroes' in query:
                    return [({'id':i,'isUnlock':i<3,'name':name,'camp':'魏','tags':['控制'],'arms':[1],
                        'mainSkill':{'name':'本领'},'common':[4],'exclusive':[],
                        'byQuality':[dict(quality=4,grade='名将',cost=5,skillLevels=[dict(description='守护')],stats=[])]},)
                        for i,name in enumerate(['甲','乙','未开放'],1) if i in params[0]]
                raise AssertionError(query)
        units=[{'id':1,'side':'我方','name':'甲'},{'id':5,'side':'敌方','name':'敌将'}]
        def options(report):
            with patch.object(team_ai,'ai_config',return_value={}):
                _,plan=team_ai.prepare_drill(DB(),{'account':'私有账号','report':report},pool)
            text=json.dumps(plan,ensure_ascii=False)
            self.assertNotIn('私有',text);self.assertNotIn('未开放',text)
            result=plan['个人资源']
            self.assertEqual(result['可选战法'],{'甲':['反击']})
            self.assertTrue(result['阵型表']);self.assertIn('技能说明',text)
            return result
        for result in ('我方胜利','我方战败','八回合平局'):
            data=options({'mode':'single','battle':{'outcome':result,'units':units}})
            if result=='我方胜利':
                self.assertNotIn('已有队伍',data);self.assertNotIn('乙',str(data))
            else:
                self.assertTrue(data['要求换队评估'])
                self.assertEqual(data['已有队伍'][1]['成员'],['乙',None,None])
                self.assertNotIn('敌将',str(data))
        groups=[{'lineups':[{'units':units}],'首方胜':51,'场次':100}]
        self.assertFalse(options({'mode':'batch','groups':groups})['要求换队评估'])
        groups.append({**groups[0],'首方胜':50})
        self.assertTrue(options({'mode':'batch','groups':groups})['要求换队评估'])
        self.assertTrue(options({'mode':'relay','relay':{'outcome':'超时平局','lineups':[{'units':units}]}})['要求换队评估'])

    def test_rejects_oversized_or_missing_report(self):
        db = type('DB', (), {'execute': lambda self, query: type('R', (), {'fetchone': lambda self: ('url', 'model', None, True, '')})()})()
        with self.assertRaises(Problem):
            team_ai.prepare_drill(db, {})
        with self.assertRaises(Problem):
            team_ai.prepare_drill(db, {'report': {'mode':'single','text': 'x' * 120001}})


if __name__ == '__main__':
    unittest.main()
