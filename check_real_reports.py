"""Account, capture and HTTP checks with temporary archives and no game input."""
import io
import json
import tempfile
import threading
import time
import unittest
from contextlib import nullcontext
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

import real_reports as rr
from mail_config import Problem


class Reports(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store=Path(tmp.name)/'reports'
        self.enterContext(patch.object(rr,'STORE',self.store))
        self.enterContext(patch.object(rr,'JOBS',{}))

    def test_identity_and_import(self):
        a=rr.dispatch(8,dict(action='import',text='【攻击阵容】\n【曹操】47级兵力999\n第一回合\n战斗结束'),False)
        self.assertEqual(a['attack'][0]['name'],'曹操')
        self.assertEqual(rr.history(9),[])
        self.assertEqual(rr.history(8),[a])
        self.assertNotIn('截图',rr.analysis_payload(8,a['id']))
        for key in (a['id'],'../8','x'*32):
            for action in ('detail','remove'):
                with self.assertRaises(Problem):rr.dispatch(9,dict(action=action,id=key,confirm=True),True)
        for action in ('start','probe','cancel','sources','legacy'):
            with self.assertRaises(Problem):rr.dispatch(8,dict(action=action),False)
        with self.assertRaises(Problem):rr.dispatch(8,dict(action='legacy',source='../../'),True)
        with self.assertRaises(Problem):rr.dispatch(8,dict(action='remove',id=a['id']),False)
        rr.dispatch(8,dict(action='remove',id=a['id'],confirm=True),False)
        self.assertEqual(rr.history(8),[])

    def test_checked_archive_rebuild_and_side_reparse(self):
        text='进攻阵容\n【刘备】49级兵力9821。\n、【黄盖】49级兵力9821。\n防守阵容\n参【甘宁】50级兵力8000。'
        item=rr.dispatch(8,dict(action='import',text=text),False)
        self.assertEqual(item['rosterVersion'],rr.ROSTER_VERSION)
        folder=rr.archive(8,item['id'])
        for filename in ('summary.json','report.json'):
            path=folder/filename
            old=rr.load(path)
            del old['rosterVersion']
            old['attack'].pop()
            old['defense']=[]
            old['winner']='attack'
            if 'lines' in old:old['lines'][2]['text']='旧文字'
            rr.dump(path,old)
        rr.save_calibration(8,item['id'],{'u00hp':1234})
        saved={f:f.read_bytes() for f in folder.iterdir()}
        req=dict(action='reparseSide',side='attack',id=item['id'])
        with self.assertRaises(Problem):rr.dispatch(9,req,True)
        for _ in range(2):
            summary=rr.history(8)[0]
            detail=rr.dispatch(8,dict(action='detail',id=item['id']),False)
            result=rr.dispatch(8,req,False)
            self.assertEqual(detail['calibration'],{'u00hp':1234})
            self.assertEqual(detail['priorRoster']['attack']['heroes'],[{'name':'刘备'}])
            self.assertEqual(result['lineup'],detail['inferred']['attack'])
            self.assertNotIn('inferred',result['parsed'])
            for data in (summary,detail,result['parsed']):
                self.assertEqual([h['name'] for h in data['attack']],['刘备','黄盖'])
                self.assertEqual(data['defense'][0]['name'],'甘宁')
            self.assertEqual(result['parsed']['lines'][2]['raw'],text.splitlines()[2])
            self.assertEqual(len(result['parsed']['stats']),3)
            self.assertEqual(saved,{f:f.read_bytes() for f in folder.iterdir()})

    def test_legacy_troop_stats_refresh_in_memory(self):
        text='\n'.join(['【攻击阵容】','【黄盖】47级兵力9700。','【防守阵容】','【甘宁】48级兵力6838。',
                        '第一回合','【黄盖】损失兵力582(9118)。','【马超】为【黄盖】恢复兵力504(9622)。',
                        '【黄盖】损失兵力9622(0)。(已溃灭)','战斗结束'])
        key=rr.dispatch(8,dict(action='import',text=text),False)['id']
        path=rr.archive(8,key)/'report.json'
        old=json.loads(path.read_bytes())
        old['stats'][0].pop('netLoss')
        old['stats'][0]['heal']=0
        rr.dump(path,old)
        saved=path.read_bytes()
        report=rr.dispatch(8,dict(action='detail',id=key),False)
        hero=report['stats'][0]
        self.assertEqual((hero['netLoss'],hero['loss'],hero['heal']),(9700,10204,504))
        self.assertEqual(saved,path.read_bytes())

    def test_review_options(self):
        text='\n'.join(['【攻击阵容】','【马超】47级兵力8643。','【防守阵容】','【郭嘉】48级兵力7855。',
                       '【武将战法】','【马超】的【铁骑突袭】效果已施加。','【武将宝物】',
                       '【马超】的自带宝物【玉狮银盔】10级。','【马超】使用宝物【游侠双戟】10级。',
                       '【马超】使用宝物【重型长槊】。','【马超】加点武力+40智力+0统率+0先攻+7。',
                       '第一回合','【马超】怯战，无法普攻。'])
        key=rr.dispatch(8,dict(action='import',text=text),False)['id']
        payload=json.loads(rr.analysis_payload(8,key))
        a=payload['本场识别配置']['attack'][0]
        self.assertEqual((a['武将'],a['固定自带'],a['战法'],a['加点']),('马超','玉狮银盔',['铁骑突袭'],[40,0,0,7]))
        self.assertIn('溅射',a['自带满级参考'])
        self.assertEqual([(t['名称'],t['等级']) for t in a['自由宝物']],[('游侠双戟',10),('重型长槊',None)])
        self.assertIsNone(payload['本场识别配置']['defense'][0]['加点'])
        self.assertIn('铁骑突袭',payload['可选战法']['马超'])
        self.assertIn('十胜十败',payload['可选战法']['郭嘉'])
        self.assertNotIn('十胜十败',payload['可选战法']['马超'])
        self.assertIn('溅射',payload['战法效果']['铁骑突袭'])
        candidates={row[0]:row[1:] for row in payload['对手候选（姓名、阵营、适配兵系、御、自带宝物、满级参考）']}
        self.assertIn('刘备',candidates)
        self.assertIn('玉狮银盔',candidates['马超'])
        catalog={row[0]:row[1:] for row in payload['自由宝物图鉴（名称、品质、等级、类型、发动率%、效果）']}
        self.assertEqual(len(catalog),113)
        self.assertNotIn('玉狮银盔',catalog)
        self.assertIn('随机清除自身1层负面状态',catalog['传国玉玺'][-1])
        self.assertIn('怯战',payload['流水'][-1])
        self.assertTrue({'panels','calibration','tokens','inferred'}.isdisjoint(payload))

    def saved_capture(self):
        from PIL import Image
        folder=self.store.parent/'fixture'
        folder.mkdir()
        rr.dump(folder/'offsets.json',[100,60])
        for i in range(2):Image.new('RGB',(120,100),('red','blue')[i]).save(folder/f'{i:04}.png')
        (folder/'panels').mkdir()
        def panels(src,dest,*args):
            Image.new('RGB',(60,40),'yellow').save(dest/'panel-result.webp')
            return dict(images=['result'],cards=[],warnings=['面板提示'])
        with patch.object(rr.result_panels,'archive_panels',side_effect=panels):
            key=rr.publish(8,'测试战报','capture',folder=folder)['id']
        return rr.archive(8,key)

    def test_full_frames_and_retry(self):
        from PIL import Image
        folder=self.store.parent/'full'
        folder.mkdir()
        rr.dump(folder/'offsets.json',[795,500])
        rr.dump(folder/'viewport.json',[190,985])
        lines=[dict(page=0,x=1020,y=642,text='武力/智力/统率'),dict(page=0,y=652,text='重复'),
               dict(page=1,y=142,text='重复'),dict(page=1,x=1020,y=152,text='额外增加10点。')]
        rr.dump(folder/'lines.json',lines)
        for i in range(2):Image.new('RGB',(1920,1080),'red').save(folder/f'{i:04}.png')
        key=rr.publish(8,'完整截图','capture',folder=folder)['id']
        def check(key):
            report=rr.load(rr.archive(8,key)/'report.json')
            self.assertEqual((report['width'],report['height'],report['offsets']),(1920,1080,[795,500]))
            self.assertEqual([(r['page'],r['x'],r['y']) for r in report['lines']],[(0,1020,832),(1,1020,342)])
            with Image.open(io.BytesIO(rr.screenshot(8,key,1))) as image:self.assertEqual(image.size,(1920,1080))
        check(key)
        def recognize(root,*args,**kwargs):
            self.assertEqual(rr.load(root/'viewport.json'),[190,985])
            return lines
        reader=rr.importlib.import_module('battle-reader.reader')
        with patch.object(reader,'recognize_battle',side_effect=recognize):
            copy=rr.publish(8,'重识别','retry',retry=rr.archive(8,key),progress=lambda *args:None,cancel=threading.Event())
        check(copy['id'])
        rr.dump(folder/'viewport.json',[190,986])
        with self.assertRaises(Problem):rr.publish(8,'无效区域','capture',folder=folder)

    def test_retry_copy(self):
        folder=self.saved_capture()
        rr.save_calibration(8,folder.name,dict(seed=8))
        rr.record_usage(8,folder.name,dict(model='fixture',total=30),True,answer='原复盘')
        before={p.name:p.read_bytes() for p in folder.iterdir()}
        old=rr.load(folder/'report.json')
        self.assertIn('RapidOCR',old['warnings'][0])
        def recognize(root,cancel,*,suffix,progress):
            self.assertEqual(suffix,'.webp')
            self.assertEqual({p.name for p in root.iterdir()},{'0000.webp','0001.webp'})
            self.assertEqual((root/'0000.webp').read_bytes(),before['0000.webp'])
            return [dict(page=1,y=40,text='战斗结束'),dict(page=0,y=90,text='重复'),
                    dict(page=1,y=10,text='重复'),dict(page=0,y=40,text='第一回合')]
        reader=rr.importlib.import_module('battle-reader.reader')
        with patch.object(reader,'recognize_battle',side_effect=recognize,create=True),patch.object(rr,'collector',side_effect=AssertionError):
            rr.dispatch(8,dict(action='retry',id=folder.name),True)
            self.wait(8)
        job=rr.status(8)
        self.assertEqual(job['stage'],'done',job)
        self.assertEqual(rr.attempts(8)[0]['source'],'retry')
        self.assertNotEqual(job['id'],folder.name)
        self.assertEqual(len(rr.history(8)),2)
        copy=rr.dispatch(8,dict(action='detail',id=job['id']),False)
        self.assertEqual((copy['count'],copy['rounds'],copy['panelCount']),(2,1,1))
        self.assertEqual([l['raw'] for l in copy['lines']],['第一回合','战斗结束'])
        self.assertEqual((copy['tokens']['calls'],copy['calibration']),([],{}))
        for field in ('width','height','offsets','panels'):self.assertEqual(copy[field],old[field])
        self.assertEqual({p.name:p.read_bytes() for p in folder.iterdir()},before)
        rr.dispatch(8,dict(action='remove',id=folder.name,confirm=True),True)
        self.assertEqual(rr.panel_image(8,job['id'],'result'),before['panel-result.webp'])
        self.assertEqual(rr.screenshot(8,job['id'],1),before['0001.webp'])

    def test_retry_permissions(self):
        folder=self.saved_capture()
        text=rr.dispatch(8,dict(action='import',text='第一回合'),False)
        for uid,key,admin in ((8,folder.name,False),(9,folder.name,True),(8,None,True),
                              (8,'../8',True),(8,text['id'],True)):
            with self.assertRaises(Problem):rr.dispatch(uid,dict(action='retry',id=key),admin)
        self.assertFalse(rr.JOBS)

    def test_retry_failure_and_cancel(self):
        folder=self.saved_capture()
        req=dict(action='retry',id=folder.name)
        reader=rr.importlib.import_module('battle-reader.reader')
        entered=threading.Event()
        def slow(root,cancel,*,suffix,progress):
            progress('ocr',1,'重新识别 1 / 2')
            entered.set()
            cancel.wait(3)
            return [dict(page=0,y=40,text='第一回合')]
        with patch.object(reader,'recognize_battle',side_effect=slow,create=True) as recognize:
            rr.dispatch(8,req,True)
            self.assertTrue(entered.wait(2))
            self.assertEqual(rr.status(8)['stage'],'ocr')
            self.assertEqual(rr.status(8)['message'],'重新识别 1 / 2')
            with self.assertRaises(Problem):rr.dispatch(8,dict(req,action='remove',confirm=True),True)
            rr.dispatch(8,dict(action='cancel'),True)
            self.wait(8)
            self.assertEqual(rr.status(8)['stage'],'cancelled')
            for outcome in ([],RuntimeError('engine failed')):
                recognize.side_effect=[outcome]
                rr.dispatch(8,req,True)
                self.wait(8)
                self.assertEqual(rr.status(8)['stage'],'error')
                self.assertIn('RapidOCR',rr.status(8)['message'])
            (folder/'0001.webp').unlink()
            rr.dispatch(8,req,True)
            self.wait(8)
            self.assertEqual(rr.status(8)['stage'],'error')
            self.assertEqual(recognize.call_count,3)
        self.assertEqual([r['id'] for r in rr.history(8)],[folder.name])
        self.assertFalse(list(folder.parent.glob('.draft-*')))

    def test_interrupt(self):
        entered=threading.Event()
        class Fake:
            @staticmethod
            def collect(folder,progress,event):
                progress('capturing',3,'test')
                entered.set()
                event.wait(3)
        with patch.object(rr,'collector',return_value=Fake):
            rr.start(8,None)
            self.assertTrue(entered.wait(2))
            self.assertEqual(rr.status(8)['count'],3)
            with self.assertRaises(Problem):rr.start(9,None)
            rr.dispatch(9,dict(action='cancel'),True)
            self.assertTrue(rr.status(8)['running'])
            rr.dispatch(8,dict(action='cancel'),True)
            self.wait(8)
            self.assertEqual(rr.status(8)['stage'],'cancelled')
            self.assertFalse(rr.history(8))
            self.assertEqual(rr.attempts(8)[0]['stage'],'cancelled')
            self.assertEqual(rr.attempts(9),[])

    def wait(self,uid):
        deadline=time.monotonic()+70
        while rr.status(uid)['running'] and time.monotonic()<deadline:time.sleep(.04)
        self.assertFalse(rr.status(uid)['running'])

    def test_http(self):
        import slg_local as app
        srv=app.ThreadingHTTPServer(('127.0.0.1',0),app.Web)
        self.addCleanup(srv.server_close)
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        self.addCleanup(srv.shutdown)
        self.enterContext(patch.object(app,'connect',side_effect=lambda:nullcontext(None)))
        who=self.enterContext(patch.object(app,'current',return_value=None))
        self.enterContext(patch('mail_config.admin',return_value=True))
        def call(body,route='/api/real-reports',**headers):
            conn=HTTPConnection(*srv.server_address,timeout=5)
            conn.request('POST',route,json.dumps(body),{'Content-Type':'application/json','Host':app.HOST,'Origin':app.ORIGIN,**headers})
            response=conn.getresponse();data=response.read();conn.close()
            return response.status,json.loads(data) if response.status!=403 else None
        data={'action':'list','account':'test'}
        self.assertEqual(call(data)[0],401)
        who.return_value=(1,'test',None)
        self.assertEqual(call(data,Origin='https://example.org')[0],403)
        self.assertEqual(call({**data,'account':'old'})[0],409)
        self.assertFalse(call(data,Forwarded='x')[1]['local'])
        self.assertTrue(call(data)[1]['local'])
        text='【攻击阵容】\n这【周泰】47级兵力9700。\n【防守阵容】\n【曹操】48级兵力8909。'
        report=call(dict(action='import',text=text,account='test'))[1]
        for side,name,hp in [('attack','周泰',9700),('defense','曹操',8909)]:
            code,parsed=call(dict(action='reparseSide',side=side,id=report['id'],account='test'))
            self.assertEqual(code,200,parsed)
            hero=parsed['lineup']['heroes'][0]
            self.assertEqual((hero['name'],hero['troops']),(name,hp))
        self.assertEqual(call(dict(action='remove',id=report['id'],account='test',confirm=True))[0],200)
        item=call(dict(action='import',text='第1回合\n战斗结束',account='test'))[1]
        with patch.object(app.team_ai,'ai_config',return_value={}),patch.object(app.team_ai,'ask',return_value='复盘') as ai:
            status,review=call({'account':'test','id':item['id']},'/api/real-analysis')
            self.assertEqual((status,review['answer'],review['tokens']['capture']),(200,'复盘',0))
            self.assertIn('战斗结束',ai.call_args.args[2])
            self.assertIn('Markdown',ai.call_args.args[1])
            self.assertIn('换下原名 → 换上新名',ai.call_args.args[1])
            self.assertIn('传国玉玺',ai.call_args.args[2])
        def mock_review(*args):
            app.ai_usage.start('fixture')
            app.ai_usage.capture({'usage':{'input_tokens':130,'output_tokens':47}})
            return '测试复盘'
        with patch.object(app.team_ai,'ai_config',return_value={}),patch.object(app.team_ai,'ask',side_effect=mock_review),patch.object(app.ai_usage,'logging'):
            response=call({'account':'test','id':item['id']},'/api/real-analysis')[1]
            self.assertEqual(response['tokens']['reported'],177)
            detail=call(dict(action='detail',id=item['id'],account='test'))[1]
            self.assertEqual(detail['tokens']['calls'][0]['output'],47)
            self.assertEqual(call(data)[1]['items'][0]['tokens']['reported'],177)
            first=detail['tokens']['calls'][0]['reviewId']
            lookup=dict(action='review',account='test',id=item['id'],reviewId=first)
            self.assertEqual(call(lookup),(200,dict(answer='测试复盘',summary='',error='')))
            self.assertNotIn('测试复盘',json.dumps(detail,ensure_ascii=False))
            self.assertNotIn('测试复盘',rr.analysis_payload(1,item['id']))

        # Hold the upstream response open until the client sees the first summary.
        received=threading.Event()
        class Stream(io.BytesIO):
            def readline(self,*args):
                line=super().readline(*args)
                if b'output_text.delta' in line and not received.wait(3):raise TimeoutError()
                return line
        packets=[{'type':'response.reasoning_summary_text.delta','delta':'分析兵系'},
                 {'type':'response.output_text.delta','delta':'双方克制'},
                 {'type':'response.completed','response':{'usage':{'input_tokens':21,'output_tokens':7}}}]
        config=('https://example.invalid/responses','fixture',None,'medium')
        with patch.object(app.team_ai,'ai_config',return_value=config),patch('urllib.request.build_opener') as opener,patch.object(app.ai_usage,'logging'):
            opener.return_value.open.return_value=Stream(b''.join(b'data: '+app.encode(p)+b'\n\n' for p in packets))
            conn=HTTPConnection(*srv.server_address,timeout=5)
            self.addCleanup(conn.close)
            conn.request('POST','/api/real-analysis',app.encode(dict(account='test',id=item['id'],stream=True)),
                         {'Content-Type':'application/json','Host':app.HOST,'Origin':app.ORIGIN})
            response=conn.getresponse()
            self.assertEqual(response.headers.get_content_type(),'application/x-ndjson')
            self.assertEqual(json.loads(response.readline())['type'],'status')
            self.assertEqual(json.loads(response.readline()),{'type':'summary','data':'分析兵系'})
            received.set()
            self.assertEqual(json.loads(response.readline()),{'type':'output','data':'双方克制'})
            result=json.loads(response.readline())
            self.assertEqual((result['type'],result['data']['answer'],result['data']['tokens']['reported']),('result','双方克制',205))
            second=result['data']['tokens']['calls'][-1]['reviewId']
            self.assertNotEqual(second,first)
            self.assertEqual(call({**lookup,'reviewId':second}),(200,dict(answer='双方克制',summary='分析兵系',error='')))
            self.assertEqual(call(lookup)[1]['answer'],'测试复盘')
            self.assertEqual(opener.return_value.open.call_count,1)
            delete=dict(action='removeReview',account='test',id=item['id'],callId=first,confirm=True)
            self.assertEqual(call(delete)[1]['reported'],28)
            self.assertEqual(call(lookup)[0],400)
            self.assertEqual(call({**lookup,'reviewId':second})[1]['answer'],'双方克制')
            self.assertEqual(opener.return_value.open.call_count,1)
            self.assertEqual(response.read(),b'')
            body=json.loads(opener.return_value.open.call_args.args[0].data)
            self.assertIs(body['stream'],True)
            self.assertEqual(body['reasoning']['summary'],'auto')
            for label in ('进攻方克制','进攻方被克制','防守方克制','防守方被克制'):
                self.assertIn(label,body['instructions'])

    def test_interrupted_review(self):
        import slg_local as app
        key=rr.dispatch(3,dict(action='import',text='第一回合'),False)['id']
        def interrupted(*args):
            app.ai_usage.start('fixture')
            args[-1]('output','尚未完成的复盘')
            raise Problem('接收超时')
        handler=app.Web.__new__(app.Web)
        handler.path='/api/real-analysis'
        handler.stream_ai=lambda generate,failure:generate(lambda *_:None)
        with patch.object(app.team_ai,'ask',side_effect=interrupted),patch.object(app,'connect',return_value=nullcontext(None)),patch.object(app.ai_usage,'logging'):
            with self.assertRaises(Problem):handler.review_battle(3,key,{},True)
        call=rr.dispatch(3,dict(action='usage',id=key),False)['calls'][0]
        self.assertFalse(call['ok'])
        saved=rr.dispatch(3,dict(action='review',id=key,reviewId=call['reviewId']),False)
        self.assertEqual(saved,dict(answer='尚未完成的复盘',summary='',error='接收超时'))

    def test_remove_single_review(self):
        one,two=[rr.dispatch(3,dict(action='import',text='第一回合'),False)['id'] for _ in range(2)]
        folder=rr.archive(3,one)
        rr.record_usage(3,one,dict(model='legacy',total=35),True)
        rr.record_usage(3,one,dict(model='failed'),False,answer='部分结果',error='连接中断')
        rr.record_usage(3,one,dict(model='success',total=100),True,answer='正文',summary='摘要')
        calls={c['model']:c for c in rr.usage(folder)['calls']}
        legacy,failed,success=[calls[key]['callId'] for key in ('legacy','failed','success')]
        self.assertNotIn('reviewId',calls['legacy'])
        req=dict(action='removeReview',id=one,callId=failed,confirm=True)
        for uid,request in [(4,req),(3,dict(req,id=two)),(3,dict(req,callId='../other')),
                            (3,dict(req,confirm=False)),(3,dict(req,confirm=1)),(3,dict(req,callId=None))]:
            with self.assertRaises(Problem):rr.dispatch(uid,request,True)
        self.assertEqual(len(rr.usage(folder)['calls']),3)
        totals=rr.dispatch(3,req,False)
        self.assertEqual((totals['reported'],totals['unknown'],len(totals['calls'])),(135,0,2))
        for prefix in ('usage','review'):self.assertFalse((folder/f'{prefix}-{failed}.json').exists())
        with self.assertRaises(Problem):rr.dispatch(3,req,False)
        self.assertEqual(rr.dispatch(3,dict(req,callId=legacy),False)['reported'],100)
        self.assertEqual(rr.dispatch(3,dict(action='review',id=one,reviewId=success),False)['summary'],'摘要')
        self.assertEqual(rr.dispatch(3,dict(req,callId=success),False),dict(calls=[],reported=0,unknown=0,capture=0))
        self.assertFalse((folder/f'review-{success}.json').exists())
        self.assertEqual(rr.dispatch(3,dict(action='detail',id=one),False)['lines'][0]['text'],'第一回合')
        self.assertEqual([row['aiCalls'] for row in rr.history(3)],[0,0])

    def test_review_isolation_and_legacy(self):
        one,two=[rr.dispatch(3,dict(action='import',text='第一回合'),False)['id'] for _ in range(2)]
        rr.record_usage(3,one,dict(model='legacy'),True)
        msg='未完成的复盘'*3000
        record=rr.record_usage(3,one,dict(model='new'),False,answer=msg,error='连接中断')
        calls=rr.dispatch(3,dict(action='usage',id=one),False)['calls']
        self.assertEqual(len(calls),2)
        self.assertNotIn('reviewId',next(c for c in calls if c['model']=='legacy'))
        req=dict(action='review',id=one,reviewId=record['reviewId'])
        self.assertEqual(rr.dispatch(3,req,False),dict(answer=msg,summary='',error='连接中断'))
        for uid,request in [(4,req),(3,dict(req,id=two)),(3,dict(req,reviewId='../other'))]:
            with self.assertRaises(Problem):rr.dispatch(uid,request,True)
        rr.dispatch(3,dict(action='remove',id=one,confirm=True),False)
        with self.assertRaises(Problem):rr.dispatch(3,req,False)

    def test_public_summary_parts(self):
        import team_ai
        events=[]
        packets=[{'type':'response.reasoning_summary_text.delta','delta':'摘要一'},
                 {'type':'response.reasoning_summary_part.done','part':{'type':'summary_text','text':'摘要一'}},
                 {'type':'response.reasoning_summary_part.done','summary_index':1,'part':{'type':'summary_text','text':'摘要二'}},
                 {'type':'response.reasoning_summary_part.done','summary_index':2,'part':{'type':'other','text':'跳过'}},
                 {'type':'response.output_text.delta','delta':'复盘正文'},
                 {'type':'response.completed'}]
        stream=io.BytesIO(b''.join(b'data: '+json.dumps(p).encode()+b'\n\n' for p in packets))
        result=team_ai.read_response(stream,lambda key,text:events.append((key,text)))
        self.assertEqual(''.join(t for k,t in events if k=='summary'),'摘要一\n摘要二')
        self.assertEqual(result['output_text'],'复盘正文')

    def test_usage_and_profile(self):
        key=rr.dispatch(3,dict(action='import',text='第一回合'),False)['id']
        rr.record_usage(3,key,dict(model='fixture',input=90,output=13,total=103),True)
        rr.record_usage(3,key,dict(model='fixture'),False)
        rr.save_calibration(3,key,dict(seed=7,rule1=0.4))
        detail=rr.dispatch(3,dict(action='detail',id=key),False)
        self.assertEqual(detail['tokens']['reported'],103)
        self.assertEqual(detail['tokens']['unknown'],1)
        self.assertEqual(detail['calibration']['rule1'],0.4)
        self.assertEqual(rr.history(3)[0]['aiCalls'],2)
        self.assertIsNone(rr.record_usage(4,key,{},True))
        for value in ({'x':float('nan')},{'x':'text'},{'__proto__':1}):
            with self.assertRaises(Problem):rr.save_calibration(3,key,value)
        with self.assertRaises(Problem):rr.save_calibration(4,key,dict(seed=1))

    @unittest.skipUnless((rr.LEGACY/'guest-20261226-221650/lines.json').exists(),'optional local sample')
    def test_real(self):
        source='guest-20261226-221650'
        rr.dispatch(8,dict(action='legacy',source=source),True)
        self.wait(8)
        status=rr.status(8)
        self.assertEqual(status['stage'],'done',status)
        self.assertEqual(rr.attempts(8)[0]['id'],status['id'])
        self.assertEqual(rr.attempts(8)[0]['tokens'],0)
        report=rr.dispatch(8,dict(action='detail',id=status['id']),False)
        self.assertEqual((report['rounds'],report['count'],report['winner'],report['pages']),(6,958,'defense',91))
        self.assertEqual(sum(report['offsets']),43451)
        self.assertTrue(rr.screenshot(8,status['id'],90).startswith(b'RIFF'))
        self.assertIsNone(rr.screenshot(9,status['id'],90))
        self.assertEqual(sum(h['remaining'] for h in report['stats']),19189)
        exported=json.dumps({'format':'djt-real-1','rows':[dict(text=l['raw'],x=l['x'],y=l['y'],page=l['page']) for l in report['lines']]})
        self.assertEqual(rr.parse_report(rr.import_text(exported))['stats'],report['stats'])
        self.assertIn('战斗结束',rr.analysis_payload(8,status['id']))


if __name__=='__main__':unittest.main()
