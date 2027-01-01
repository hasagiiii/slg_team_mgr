"""No emulator input. Replay the stored screenshots and exercise account isolation."""
import importlib
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import Mock, call, patch

from PIL import Image
import real_reports as reports
import real_infer

panels=importlib.import_module('battle-reader.panels')
auto=importlib.import_module('battle-reader.auto')
SAMPLE=Path(__file__).resolve().parent/'.scratch/hero-panels/live'
NAMES=['孙权','黄盖','马超','司马懿','郭嘉','曹操']


def teams():
    return {'attack':[dict(name=n,level=47,troops=hp) for n,hp in zip(['黄盖','马超','孙权'],[9118,9700,9350])],
            'defense':[dict(name=n,level=48,troops=9800) for n in ['曹操','郭嘉','司马懿']], 'lines':[]}


class TestPanels(unittest.TestCase):
    def test_archived_bow_icons(self):
        key='b'*32
        folder=reports.archive(7,key);folder.mkdir(parents=True)
        attack=['太史慈','周泰','甘宁']
        summary=dict(teams(),id=key,panelCount=31,created='2026-12-27',orderedByResult=True,winner='unknown')
        summary['attack']=[]
        reports.dump(folder/'summary.json',summary)
        rows=[(1018,'【防守阵容】'),(157,'【攻击阵容】')]
        for name,enemy in zip(attack,summary['defense']):
            rows.extend([(175,f'这【{name}】47级兵力9700。'),(1038,'【'+enemy['name']+'】48级兵力9800。')])
        rows.extend([(155,'【阵营加成】'),(176,'这【太史慈】先攻提高10%。')])
        lines=[dict(page=0,x=x,y=i*20,text=t,raw=t) for i,(x,t) in enumerate(rows)]
        reports.dump(folder/'report.json',dict(summary,lines=lines,panels=dict(cards=[],warnings=[]),stats=[dict(netLoss=0)]))
        detail=reports.dispatch(7,dict(action='detail',id=key),True)
        for heroes in (reports.history(7)[0]['attack'],detail['attack'],detail['inferred']['attack']['heroes']):
            self.assertEqual([(h['name'],h['level'],h['troops']) for h in heroes],[(n,47,9700) for n in attack])
        self.assertEqual(detail['lines'][2]['raw'],rows[2][1])
        self.assertEqual(detail['lines'][-1]['event']['target'],'太史慈')
        self.assertEqual(len(detail['stats']),6)
        original=reports.load(folder/'report.json')
        for side in ('attack','defense'):
            result=reports.dispatch(7,dict(action='reparseSide',id=key,side=side),False)
            self.assertEqual(result['lineup'],detail['inferred'][side])
            self.assertEqual(result['parsed']['stats'],detail['stats'])
            self.assertEqual(result['parsed']['lines'][2]['raw'],rows[2][1])
        self.assertEqual(reports.load(folder/'report.json'),original)
        with self.assertRaises(reports.Problem):reports.dispatch(7,dict(action='reparseSide',id=key,side='both'),False)

    def test_restore_detail_troops(self):
        key='a'*32
        folder=reports.archive(7,key);folder.mkdir(parents=True)
        summary=dict(teams(),id=key,panelCount=1,created='2026-12-27',checkedResultTroops=True,orderedByResult=True)
        text=['【攻击阵容】','【黄盖】47级兵力9118。','【马超】47级兵力9700。','【孙权】47级兵力9350。',
              '【防守阵容】','【司马懿】48级兵力9800。','【郭嘉】48级兵力9800。','【曹操】48级兵力9800。']
        summary['attack'][0]['troops']=9612
        reports.dump(folder/'summary.json',summary)
        lines=[dict(page=0,x=0,y=i*20,text=t.replace('9118','9612'),raw=t) for i,t in enumerate(text)]
        reports.dump(folder/'report.json',dict(summary,lines=lines,panels=dict(overview=NAMES,cards=[],warnings=[])))
        detail=reports.dispatch(7,dict(action='detail',id=key),True)
        for heroes in (reports.history(7)[0]['attack'],detail['attack'],detail['inferred']['attack']['heroes']):
            self.assertEqual([(h['name'],h['troops']) for h in heroes],[('孙权',9350),('黄盖',9118),('马超',9700)])

    def test_card_order_precedes_log_order(self):
        names=['孙权','黄盖','马超','周泰','太史慈','甘宁']
        report=teams()
        report['defense']=[dict(name=n,level=48,troops=hp) for n,hp in [('甘宁',8788),('太史慈',8446),('周泰',8023)]]
        report['panels']=dict(cards=[dict(index=i,name=n,stars=i) for i,n in reversed(list(enumerate(names)))],warnings=[])
        result=real_infer.infer(report)
        self.assertEqual([h['name'] for side in ('attack','defense') for h in result[side]['heroes']],names)
        self.assertEqual([h['troops'] for h in result['defense']['heroes']],[8023,8446,8788])
        self.assertEqual(result['attack']['sourceSlots'],[2,0,1])
        self.assertEqual(result['defense']['sourceSlots'],[2,1,0])
        self.assertEqual(report['defense'][0]['name'],'甘宁')

    def test_overview_beats_missing_or_stale_panels(self):
        report=teams()
        report['panels']=dict(overview=NAMES,cards=[dict(index=i,name=n) for i,n in enumerate(
            ['马超','孙权','黄盖','','郭嘉','曹操'])],warnings=[])
        inferred=real_infer.infer(report)
        self.assertEqual(inferred['attack']['previousSlots'],[1,2,0])
        self.assertEqual(inferred['attack']['sourceSlots'],[2,0,1])
        self.assertNotIn('panelIndex',inferred['defense']['heroes'][0])
        self.assertEqual([h['name'] for s in inferred.values() for h in s['heroes']],NAMES)
        report['panels']=dict(overview=['司马懿','','曹操','孙权','黄盖','马超'],cards=[],warnings=[])
        result=real_infer.infer(report)
        self.assertEqual([h['name'] for s in result.values() for h in s['heroes']],NAMES)
        report['panels']['overview']=['司马懿','','','孙权','孙权','马超']
        self.assertFalse(any('sourceSlots' in s for s in real_infer.infer(report).values()))

    def test_old_archive_overview(self):
        key='e'*32
        folder=reports.archive(7,key);folder.mkdir(parents=True)
        summary=dict(teams(),id=key,panelCount=1,created='2026-12-27')
        reports.dump(folder/'summary.json',summary)
        reports.dump(folder/'report.json',dict(summary,panels=dict(images=['result'],cards=[],warnings=[]),
                     stats=[dict(side='attack',name=h['name'],netLoss=0) for h in summary['attack']]))
        Image.new('RGB',(1920,794)).save(folder/'panel-result.webp')
        with patch('panel_hero.read_overview',return_value=NAMES) as read:
            listed=reports.history(7)[0]
            with patch.object(real_infer,'infer',side_effect=AssertionError('unexpected history recomputation')):
                self.assertEqual(reports.history(7)[0],listed)
            detail=reports.dispatch(7,dict(action='detail',id=key),False)
            read.assert_called_once()
        for row in [listed,detail]:
            self.assertEqual([h['name'] for side in ('attack','defense') for h in row[side]],NAMES)
        self.assertEqual([h['name'] for h in detail['stats']],NAMES[:3])
        self.assertEqual(reports.load(folder/'summary.json'),summary)

    def setUp(self):
        t=tempfile.TemporaryDirectory();self.addCleanup(t.cleanup)
        self.root=Path(t.name)
        self.enterContext(patch.object(reports,'STORE',self.root/'storage'))

    def test_unknown_name_and_mirrors(self):
        report=teams();report['defense'][0]['name']='马超'
        report['panels']=dict(cards=[{'name':'马超','index':2,'stars':1},{'name':'马超','index':4,'stars':3}],warnings=[])
        parsed=real_infer.infer(report)
        for side in parsed.values():self.assertFalse(any('panelIndex' in h for h in side['heroes']))
        self.assertTrue(report['panels']['warnings'])

    def test_reversed_sides(self):
        report=teams();report['panels']=dict(cards=[{'name':'司马懿','index':0,'stars':1},{'name':'黄盖','index':5,'stars':1}],warnings=[])
        parsed=real_infer.infer(report)
        self.assertEqual(parsed['defense']['heroes'][2]['panelIndex'],0)
        self.assertEqual(parsed['attack']['heroes'][0]['panelIndex'],5)

    def test_change_before_result(self):
        guest=Mock();guest.page.return_value=(None,'detail');guest.layout.matches.return_value=False
        panels.capture_results(guest,self.root,Mock(),10)
        guest.gesture.assert_not_called()
        self.assertTrue((self.root/'panels/warning.txt').is_file())

    def test_return_to_detail(self):
        for screen in ('result','gear','attributes','item','unknown'):
            with self.subTest(screen=screen):
                guest=Mock(cancel=threading.Event())
                guest.page.return_value=(None,'detail')
                error=panels.PanelError('补采中断')
                with patch.object(panels.Panels,'run',side_effect=error), \
                     patch.object(panels.Panels,'snap',return_value=screen), \
                     patch.object(panels.Panels,'kind',side_effect=[screen,'attributes','result'] if screen=='item' else [screen,'result']):
                    panels.capture_results(guest,self.root,Mock(),1)
                taps=[(139,1035)]
                if screen=='item':taps.append((1668,134))
                if screen in ('gear','attributes','item'):taps.append((97,40))
                if screen!='unknown':taps.append((698,1032))
                self.assertEqual([c.args[1] for c in guest.gesture.call_args_list],taps)
                guest.page.assert_called_with(allow_simple=True)
                self.assertEqual((self.root/'panels/warning.txt').read_text(encoding='utf8'),'补采中断')

    def test_retry_only_on_result(self):
        for screen in ('result','unknown'):
            guest=Mock();guest.cancel.is_set.return_value=False
            guest.page.side_effect=[(None,'detail'),auto.CaptureError('切换中'),(None,'detail')]
            with patch.object(panels.Panels,'run'),patch.object(panels.Panels,'snap'), \
                 patch.object(panels.Panels,'kind',return_value=screen):
                panels.capture_results(guest,self.root,Mock(),1)
            expected=[call('tap',(139,1035),.62),call('tap',(698,1032),.5)]
            if screen=='result':expected.append(call('tap',(698,1032),.7))
            self.assertEqual(guest.gesture.call_args_list,expected)
            self.assertEqual(guest.page.call_count,3)
            self.assertFalse((self.root/'panels/warning.txt').exists())

    def test_cancel_stops_gestures(self):
        guest=Mock();guest.page.return_value=(None,'detail')
        with patch.object(panels.Panels,'run',side_effect=panels.Cancelled),self.assertRaises(panels.Cancelled):
            panels.capture_results(guest,self.root,Mock(),1)
        guest.gesture.assert_called_once_with('tap',(139,1035),.62)

    @unittest.skipUnless(os.name=='nt' and (SAMPLE/'5-gear.png').exists(),'optional local panel replay')
    def test_panel_archive(self):
        events=[]
        class Guest:
            layout=auto.Layout()
            cancel=threading.Event()
            def page(self,allow_simple=False):
                if allow_simple:return None,'detail'
                return self.last,'detail'
            def gesture(self,kind,coords,delay):events.append(coords)
        g=Guest();g.layout.size=(1920,1080)
        g.last=Image.new('RGB',g.layout.size)
        g.last.paste(Image.fromarray(g.layout.templates['end'].astype('uint8')),auto.BOXES['end'])
        def frames():
            yield 'result'
            for i in range(6):
                for k in ('hero','item0','item1','item2','hero','gear'):yield f'{i}-{k}'
                yield 'result'
        sequence=iter(frames())
        def snap(_):
            with Image.open(SAMPLE/(next(sequence)+'.png')) as im:return im.convert('RGB')
        with patch.object(panels.Panels,'snap',snap):panels.capture_results(g,self.root,lambda *a:None,50)
        self.assertEqual(len(events),44)
        self.assertEqual(events[-1],(698,1032))
        self.assertEqual(len(list((self.root/'panels').glob('*.png'))),31)
        Image.new('RGB',(1680,795)).save(self.root/'0000.png')
        reports.dump(self.root/'offsets.json',[795])
        lines=[]
        for key,label in [('attack','攻击阵容'),('defense','防守阵容')]:
            lines.append('【'+label+'】')
            lines.extend('【{name}】{level}级兵力{troops}。'.format(**h) for h in teams()[key])
        reports.dump(self.root/'lines.json',[dict(page=0,x=0,y=20*i+15,text=t) for i,t in enumerate(lines)])
        saved=reports.publish(7,'战果测试','test',folder=self.root)
        self.assertEqual(saved['panelCount'],31)
        for row in (saved,reports.history(7)[0]):
            self.assertEqual([h['name'] for side in ('attack','defense') for h in row[side]],NAMES)
        data=reports.dispatch(7,dict(action='detail',id=saved['id']),True)
        self.assertEqual(data['panels']['warnings'],[])
        cards=data['panels']['cards']
        self.assertEqual([c['name'] for c in cards],NAMES)
        indexed={h['name']:h for side in ('attack','defense') for h in data['inferred'][side]['heroes']}
        self.assertEqual(list(indexed),NAMES)
        self.assertEqual(indexed['黄盖']['troops'],9118)
        self.assertEqual(indexed['黄盖']['points'],[0,19,0,31])
        self.assertEqual(indexed['郭嘉']['points'],[0,19,0,21])
        folder=reports.archive(7,saved['id'])
        for side in ('attack','defense'):
            lineup=reports.dispatch(7,dict(action='reparseSide',side=side,id=saved['id']),False)['lineup']
            self.assertEqual([h['points'] for h in lineup['heroes']],
                             [h['points'] for h in data['inferred'][side]['heroes']])
        # Simulate an older archive missing one hero's stats, keeping its original screenshots.
        stored=reports.load(folder/'report.json')
        del stored['panels']['cards'][1]['stats']
        reports.dump(folder/'report.json',stored)
        recovered=reports.dispatch(7,dict(action='reparseSide',side='attack',id=saved['id']),False)['lineup']
        self.assertEqual(recovered['heroes'][1]['points'],[0,19,0,31])
        self.assertEqual(reports.load(folder/'report.json'),stored)
        for part in ('result','0-hero','0-gear','0-item0','0-item1','0-item2'):
            with Image.open(reports.archive(7,saved['id'])/f'panel-{part}.webp') as image:
                self.assertEqual(image.size,(1920,1080))
        self.assertEqual(indexed['马超']['itemQuality']['11511'],3)
        self.assertEqual(indexed['郭嘉']['itemQuality']['11554'],4)
        for side in ('attack','defense'):
            for hero in data['inferred'][side]['heroes']:
                card=cards[hero['panelIndex']]
                self.assertEqual(card['name'],hero['name'])
                self.assertEqual(hero['heroKit'],card['kit'])
                self.assertEqual(len(card['kit']),2)
                self.assertEqual(len(hero['panelStats']),4)
                self.assertEqual(hero['stars'],card['stars'])
                self.assertEqual(hero['pointsSource'],'approx')
                self.assertEqual(sum(hero['points']),10*(hero['level']//10+hero['stars']))
                self.assertEqual(len(hero['itemStars']),2)
                self.assertEqual(len(hero['itemLevels']),2)
                self.assertEqual(len(hero['tactics']),3)
        for k in data['panels']['images']:
            self.assertTrue(reports.panel_image(7,saved['id'],k).startswith(b'RIFF'))
            self.assertIsNone(reports.panel_image(8,saved['id'],k))
        self.assertIsNone(reports.panel_image(7,saved['id'],'../summary'))
        if os.environ.get('DJT_PANEL_FIXTURE')=='1':
            reports.dump(SAMPLE.parent/'verified.json',data)


if __name__=='__main__':unittest.main()
