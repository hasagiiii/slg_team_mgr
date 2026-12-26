"""Offline regression tests for battle configuration extraction."""
import copy
import itertools
import json
import unittest
from pathlib import Path

from hero_kit import checked
from real_infer import infer
from real_parse import parse_report

ROOT=Path(__file__).resolve().parent
REAL=ROOT/'battle-reader/results/guest-20261226-221650'
TEAM=['【攻击阵容】','【郭嘉】47级兵力8643。','【防守阵容】','【刘备】48级兵力7855。']


class Infer(unittest.TestCase):
    def test_conflicting_stones_keep_position_evidence(self):
        lines=TEAM[:2]+['【锥形阵】生效，【郭嘉】免伤增加4%。']+TEAM[2:]+['【阵型阵石】']+['【郭嘉】的【将威】效果已施加。']*3
        side=infer(parse_report(lines))['attack']
        self.assertEqual(side['positions'][0],0)
        self.assertEqual(side['stones'],{})
        self.assertTrue(any('不完全吻合' in msg for msg in side['layoutNotes']))

    def test_missing_stone_evidence(self):
        side=infer(parse_report(TEAM[:2]+['【锥形阵】生效，【郭嘉】增伤增加4%。']+TEAM[2:]))['attack']
        self.assertEqual({layout['positions'][0] for layout in side['layouts']},{1,2})
        self.assertFalse(side['stones'])
        self.assertTrue(any('留空' in note for note in side['layoutNotes']))

    def test_items_and_gear(self):
        lines=TEAM+['【武将战法】','【郭嘉】的【十胜十败】效果已施加。',
                    '【武将宝物】','【郭嘉】使用宝物【玉杯】8级。','【郭嘉】使用宝物【玉杯】。',
                    '【郭嘉】的自带宝物【游龙珏】9级。','【武将坐骑】',
                    '【郭嘉】的【赤兔】武力+2.5。','【郭嘉】的【震岳】效果已施加。',
                    '【郭嘉】加点武力+0智力+44统率+0先攻+3。']
        report=parse_report(lines)
        before=copy.deepcopy(report)
        side=infer(report)['attack']
        self.assertEqual(report,before)
        hero=side['heroes'][0]
        self.assertEqual(hero['items'],[11002])
        self.assertEqual(hero['itemLevels'],{'11002':8})
        self.assertEqual(hero['innateLevel'],9)
        self.assertEqual(hero['tactics'],[12002])
        self.assertEqual(hero['points'],[0,44,0,3])
        self.assertEqual(hero['traits']['mount'],[310516])
        kit=hero['heroKit']
        self.assertEqual(checked(kit)['mount']['stats'],{'武力':250})
        self.assertIn(310516,kit['mount']['skills'])
        self.assertTrue(any(f['line']==8 and not f['estimated'] for f in side['facts']))

    def test_ambiguous_gear_and_foreign_effect(self):
        lines=TEAM+['【武将坐骑】','【郭嘉】的【凉州马】。','【郭嘉】的【绝尘】效果已施加。',
                    '第一回合','【郭嘉】来自【刘备】的宝物【屯田令】效果失效。',
                    '【郭嘉】使用宝物【养由基弓】。','【郭嘉】的武力暴击率增加16.6%。']
        hero=infer(parse_report(lines))['attack']['heroes'][0]
        self.assertFalse(hero['heroKit'])
        self.assertEqual(hero['traits']['mount'],[310513])
        self.assertEqual(hero['items'],[11105])
        self.assertEqual(hero['itemLevels'],{})
        self.assertIsNone(hero['points'])

    def test_plain_columns(self):
        lines=TEAM[:2]+['战意值85','【兵机】效果生效，我方所有武将先攻增加12。',
                         '【盾兵系】队伍武将统率提高5%。','【盾兵】盾兵系加成生效。',
                         '对群阵营部队造成伤害提高3.6%，受到伤害降低2.4%。']+TEAM[2:]+[
                         '【偃月阵】生效。','【兵机】效果生效，我方所有武将先攻增加13。',
                         '对魏阵营部队造成伤害提高6%，受到伤害降低2.4%。']
        result=infer(parse_report(lines))
        self.assertEqual(result['attack']['research'],{'65103':6,'3':5,'totem群':3})
        self.assertEqual(result['defense']['research'],{})
        self.assertEqual(result['attack']['troop'],3000)
        self.assertEqual(result['defense']['shape'],15504)
        self.assertEqual(result['attack']['morale'],85)
        self.assertIsNone(result['defense']['morale'])
        self.assertTrue(all(f['estimated'] for f in result['attack']['facts'] if f['category'] in ('科技','建筑')))

    def test_unknown_and_mirror(self):
        self.assertEqual(infer(parse_report(''))['attack']['heroes'],[])
        lines=[v.replace('刘备','郭嘉') for v in TEAM]+['第一回合','【郭嘉】使用宝物【玉杯】。']
        self.assertTrue(all(not s['heroes'][0]['items'] for s in infer(parse_report(lines)).values()))

    @unittest.skipUnless((REAL/'lines.json').exists(),'optional local battle sample')
    def test_battle(self):
        shifts=json.loads((REAL/'offsets.json').read_text())
        ends=list(itertools.accumulate(shifts))
        rows=json.loads((REAL/'lines.json').read_text(encoding='utf-8-sig'))
        selected=[]
        for row in rows:
            i,y=row['page'],row['y']
            if y<(shifts[0]-shifts[i])//2 or (i+1<len(shifts) and y>=(shifts[0]+shifts[i+1])//2):continue
            selected.append(row)
        selected.sort(key=lambda r:(ends[r['page']]+r['y'],r['x']))
        report=parse_report(selected)
        self.assertEqual(len(report['lines']),958)
        result=infer(report)
        a,b=result['attack'],result['defense']
        self.assertEqual((a['shape'],a['troop'],a['morale']),(15502,3000,100))
        self.assertEqual((b['shape'],b['troop'],b['morale']),(15504,1000,99))
        self.assertEqual((a['research']['3'],b['research']['1']),(3,9))
        self.assertEqual((a['research']['totem群'],b['research']['totem蜀']),(8,3))
        self.assertEqual(a['heroes'][2]['innateLevel'],10)
        self.assertEqual(b['heroes'][0]['itemLevels'],{'11407':10})
        self.assertEqual(b['heroes'][1]['traits']['weapon'],[320519])
        self.assertEqual(b['heroes'][1]['items'],[11108,11105])
        self.assertEqual({tuple(o['positions']) for o in a['layouts']},{(1,2,0),(2,1,0)})
        self.assertEqual(len(a['layouts']),2)
        self.assertEqual(len(b['layouts']),1)
        self.assertEqual(b['positions'],[0,2,1])
        self.assertEqual(b['stones'],{'16301':55,'16302':30,'16307':40,'16308':25})
        import slg_local as app
        from collections import Counter
        for side in (a,b):
            board=app.ARMY['boards'][str(side['shape'])]
            expected=Counter((f['label'],f['value'].split(' · ')[0]) for f in side['facts'] if f['category']=='阵石')
            for layout in side['layouts']:
                app.check_stones(dict(shape=side['shape'],**layout))
                coverage=Counter()
                for sid,p in layout['stones'].items():
                    piece=app.ARMY['pieces'][sid]
                    for hero,slot in zip(side['heroes'],layout['positions']):
                        eye=board['eyes'][slot]
                        if any(max(abs(p//9+dy-eye//9),abs(p%9+dx-eye%9))<=1 for dy,dx in piece['cells']):
                            coverage[hero['name'],piece['name']]+=1
                self.assertEqual(coverage,expected)
        for side in (a,b):
            self.assertEqual(len(side['research']),9)
            self.assertTrue(all(len(h['items'])==2 and len(h['tactics'])==3 for h in side['heroes']))
            self.assertTrue(all(1<=f['line']<=958 for f in side['facts']))
        json.dumps(result,allow_nan=False)


if __name__=='__main__':unittest.main()
