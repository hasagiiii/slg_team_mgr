"""Offline regression tests for battle configuration extraction."""
import copy
import itertools
import json
import unittest
from pathlib import Path

from hero_kit import CATALOG, checked
from real_infer import infer, _fit_points, review_options
from real_parse import parse_report

ROOT=Path(__file__).resolve().parent
REAL=ROOT/'battle-reader/results/guest-20261226-221650'
TEAM=['【攻击阵容】','【郭嘉】47级兵力8643。','【防守阵容】','【刘备】48级兵力7855。']


class Infer(unittest.TestCase):
    def test_recover_detached_treasure_with_corroboration(self):
        report=parse_report(TEAM+['【武将宝物】','【错】的【游侠双戟】效果已施加。',
            '【郭嘉】的连击率增加25%(25%)。','【错】的【奇策集】效果已施加。',
            '战斗阶段一第一回合','【郭嘉】的奇策集触发失败。'])
        saved=copy.deepcopy(report)
        side=infer(report)['attack']
        self.assertEqual(report,saved)
        self.assertEqual(side['heroes'][0]['items'],[11007,11017])
        facts=[f for f in side['facts'] if '自由' in f['label']]
        self.assertEqual([(f['line'],f['estimated']) for f in facts],[(6,True),(8,True)])
        report['lines'].append(dict(round=2,text='【刘备】的奇策集触发成功。'))
        report['lines'][6]['text']='【郭嘉】的施疗增加5%。'
        self.assertEqual(infer(report)['attack']['heroes'][0]['items'],[])

    def test_banner_requires_two_matching_self_effects(self):
        for alias in ('使宝物【白聒兵符】','使用宝物【白兵符】。'):
            report=parse_report(TEAM+['【武将宝物】','【郭嘉】'+alias,
                '【郭嘉】的反刃增加24.3%(24.3%)。','【郭嘉】的承疗增加24.3%(24.3%)。'])
            saved=copy.deepcopy(report)
            side=infer(report)['attack']
            self.assertEqual(report,saved)
            self.assertEqual(side['heroes'][0]['items'],[11109])
            self.assertTrue(next(f['estimated'] for f in side['facts'] if '自由' in f['label']))
            for text in ('【刘备】的承疗增加24.3%。','【郭嘉】的承疗增加25%。'):
                report['lines'][-1]['text']=text
                self.assertEqual(infer(report)['attack']['heroes'][0]['items'],[])

    def test_camp_effect_box_may_precede_name(self):
        report=parse_report(TEAM)
        report['lines'].extend([dict(text='【阵营加成】'),dict(text='先攻提高10%。',page=0,x=205,y=201),
                                dict(text='【郭嘉】',page=0,x=92,y=202)])
        from real_parse import annotate_flow
        annotate_flow(report)
        self.assertEqual(report['lines'][-2]['event']['target'],'郭嘉')
        report['lines'][-2].pop('event')
        report['lines'][-1]['page']=1
        annotate_flow(report)
        self.assertNotIn('event',report['lines'][-2])

    def test_camp_icon_prefix(self):
        lines=['【攻击阵容】','【周泰】47级兵力9700。','【甘宁】47级兵力9800。',*TEAM[2:],'【阵营加成】',
               '《 【周泰】先攻提高10%。','※【周泰】统率提高10%。','※ 【甘宁】统率提高9%。']
        parsed=parse_report(lines)['lines'][-3:]
        self.assertEqual([(r['event']['target'],r['event']['stat'],r['event']['amount']) for r in parsed],
                         [('周泰','先攻',10),('周泰','统率',10),('甘宁','统率',9)])
        self.assertEqual([r['raw'] for r in parsed],lines[-3:])

    def test_troop_declaration_beats_earlier_name_and_stale_column(self):
        report=parse_report(TEAM[:2]+['【枪戟兵】']+TEAM[2:]+['【兵种特性】','【弓兵】弓兵系加成生效。'])
        report['lines'].append(dict(text='【枪兵】枪兵系加成生效。',event=dict(
            kind='setting',stat='兵种',target='全队',targetSide='attack',value='枪兵')))
        result=infer(report)
        self.assertEqual((result['attack']['troop'],result['defense']['troop']),(1000,4000))
        self.assertEqual([f['value'] for f in result['attack']['facts'] if f['label']=='兵种'],['枪兵'])
        report['lines'][-1]['event']['value']='枪戟兵'
        report['lines'][-1]['text']='【枪戟兵】枪兵系加成生效。'
        self.assertEqual(infer(report)['attack']['troop'],1001)

    def test_opening_panel_inverts_technology_and_camp(self):
        report=parse_report(TEAM+['【阵营加成】','【郭嘉】先攻提高10%。','【兵种特性】',
                                  '【攻击阵容】','【盾兵】盾兵系加成生效。','【技术加成】',
                                  '【兵机】效果生效,我方所有武将先攻增加20。',
                                  '【韬锋】效果生效,我方所有武将统率增加20。',
                                  '【卓策】效果生效,我方所有武将智力增加20。',
                                  '【雄杰】效果生效,我方所有武将武力增加20。',
                                  '【盾坚】效果生效,【盾兵系】队伍武将统率提高10%。'])
        # Naked stats 97.04 / 228.18 / 150.54 / 214.2, plus 20 INT and 20 speed.
        report['panels']=dict(cards=[dict(index=0,name='郭嘉',stars=0,
            stats=dict(武力=140,智力=321,统率=204,先攻=305))],warnings=[])
        side=infer(report)['attack']
        self.assertEqual(side['heroes'][0]['points'],[0,20,0,20])

    def test_opening_estimates_only_fill_absent_panels(self):
        prefix=TEAM+['【阵营加成】','【郭嘉】先攻提高10%。','【兵种特性】','【攻击阵容】',
                     '【盾兵】盾兵系加成生效。','【技术加成】',
                     *[f'【{name}】效果生效,我方所有武将{attr}增加20。'
                       for name,attr in zip(('兵机','韬锋','卓策','雄杰'),('先攻','统率','智力','武力'))],
                     '【盾坚】效果生效,【盾兵系】队伍武将统率提高10%。','【阵型阵石】']
        pair=['【郭嘉】的【圭臬】效果已施加。','【】的统率增加4(208.7)。','【】的智力增加4(325.4)。']
        report=parse_report(prefix+pair)
        saved=copy.deepcopy(report)
        side=infer(report)['attack']
        hero=side['heroes'][0]
        self.assertEqual(hero['points'],[0,20,0,0])
        self.assertEqual(hero['pointsSource'],'approx')
        self.assertNotIn('panelStats',hero)
        self.assertEqual(report,saved)
        for tail in (pair[:2],pair[:2]+[pair[2].replace('【】','【刘备】')],['战斗阶段一第一回合']+pair):
            self.assertIsNone(infer(parse_report(prefix+tail))['attack']['heroes'][0]['points'])
        report['panels']=dict(cards=[dict(index=0,name='郭嘉',stats={'智力':310})],warnings=[])
        self.assertEqual(infer(report)['attack']['heroes'][0]['points'],[0,11,0,0])

    def test_panel_points_and_missing_evidence(self):
        report=parse_report(TEAM)
        def piece(kind,stats):
            item=next(int(k) for k,v in CATALOG['items'].items() if v['kind']==kind)
            return dict(id=item,stats=stats,skills=[None,None])
        # 郭嘉 47 级，装备前为 97.04 / 228.18 / 150.54 / 214.2。
        card=dict(index=0,name='郭嘉',stars=1,stats=dict(武力=97,智力=272,统率=150,先攻=225),
                  kit=dict(weapon=piece('weapon',{'智力':250}),mount=piece('mount',{'先攻':105})))
        report['panels']=dict(cards=[card],warnings=[])
        def hero():return infer(report)['attack']['heroes'][0]
        self.assertEqual(hero()['points'],[0,41,0,9])
        self.assertEqual(hero()['pointsSource'],'approx')
        card['stats']['先攻']=223
        self.assertEqual(hero()['points'],[0,42,0,8])
        self.assertEqual(hero()['pointsSource'],'panel')
        card['stats']['武力']=90
        self.assertEqual(hero()['points'],[0,42,0,8])
        self.assertEqual(hero()['pointsSource'],'approx')
        card['stats']['武力']=97
        del card['kit']['mount']
        self.assertEqual(hero()['points'],[0,42,0,8])
        self.assertEqual(hero()['pointsSource'],'approx')
        del card['stats']['先攻']
        self.assertEqual(hero()['points'],[0,42,0,0])
        del card['stars']
        self.assertEqual(hero()['points'],[0,40,0,0])
        self.assertIn('近似',review_options(infer(report))['本场识别配置']['attack'][0]['加点来源'])
        report['lines'].append(dict(text='【郭嘉】加点武力+0智力+40统率+0先攻+0。'))
        self.assertEqual(hero()['points'],[0,40,0,0])
        self.assertNotIn('pointsSource',hero())

    def test_fit_points(self):
        self.assertEqual(_fit_points([54,75,54,88],50),[0,19,0,31])
        self.assertEqual(_fit_points([44,94,54,96],40),[0,19,0,21])
        for limit in range(5):
            legal=[p for p in itertools.product(range(limit+1),repeat=4) if sum(p)<=limit]
            for gaps in itertools.product((-1,0,2,5),repeat=4):
                def loss(p):return sum((v-g)**2 for v,g in zip(p,gaps))
                points=_fit_points(gaps,limit)
                self.assertIn(tuple(points),legal)
                self.assertEqual(loss(points),min(map(loss,legal)))

    def test_bow_badge_confirms_level_without_percent_line(self):
        report=parse_report(TEAM+['【弦惊】满级效果生效，【弓兵系】队伍武将武力/智力/统之三','额外增加10点。'])
        self.assertEqual(infer(report)['defense']['research']['4'],10)

    def test_defense_tech_braces_and_totems(self):
        rows = [dict(x=x,text=t) for x,t in zip([49,67,909,975],TEAM)]
        rows.extend(dict(x=x,text=t) for x,t in [
            (48,'【技术加成】'),(945,'【韬锋}效果生效,我方所有武将统率增加20。'),
            (85,'【韬锋】效果生效,我方所有武将统率增加12。'),
            (945,'【卓策}效果生效,我方所有武将智力增加20。'),
            (85,'【卓策】效果生效,我方所有武将智力增加10。'),
            (945,'【雄杰}效果生效,我方所有武将武力增加13。'),
            (945,'【兵机}效果生效,我方所有武将先攻增加20%。'),
            (48,'【建筑加成】'),(68,'对魏阵营部队造成伤害提高12%,受到伤害降低8%。'),
            (928,'对魏阵营部队造成伤害提高4.8%,受到伤害降低3.2%。'),
            (928,'对蜀阵营部队造成伤害提高6%,受到伤害降低4%。'),
            (928,'对吴阵营部队造成伤害提高9.6%,受到伤害降低6.4%。'),
            (928,'对群阵营部队造成伤害提高6%,受到伤害降低4%。')])
        report=parse_report(rows)
        result=infer(report)
        self.assertEqual(result['defense']['research'],{'65102':10,'65093':10,'totem魏':4,'totem蜀':5,'totem吴':8,'totem群':5})
        self.assertEqual(result['attack']['research'],{'65102':6,'65093':5,'totem魏':10})
        self.assertEqual([(f['label'],f['line']) for f in result['defense']['facts'] if f['category']=='科技'],[('韬锋',6),('卓策',8)])
        self.assertEqual(report['lines'][5]['text'],rows[5]['text'])

    def test_formation_bonus_split_into_three_boxes(self):
        def box(x,y,text,page=1):return dict(x=x,y=y,text=text,page=page)
        team=[box(x,i*40,t,0) for i,(x,t) in enumerate(zip([49,67,909,975],TEAM))]
        head=team+[box(48,200,'【阵型效果】',0)]
        name=box(219,228,'生效,【郭嘉】')
        stat=box(459,228.5,'增伤增加4%。')
        shape=box(85,229.5,'【锥形阵】')
        other=box(945,229.5,'【锥形阵】生效,【刘备】免伤增加4%。')
        for parts in ([name,stat,shape,other],[stat,other,shape,name]):
            result=infer(parse_report(head+parts))
            self.assertEqual({l['positions'][0] for l in result['attack']['layouts']},{1,2})
            self.assertEqual(result['defense']['positions'][0],0)
            self.assertEqual([f['line'] for f in result['attack']['facts'] if f['category']=='站位'],[6])
        for wrong in (dict(stat,x=1200),dict(stat,page=2),dict(stat,y=268)):
            side=infer(parse_report(head+[name,wrong,shape,other]))['attack']
            self.assertFalse(any(f['category']=='站位' for f in side['facts']))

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
