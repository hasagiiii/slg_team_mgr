"""Synthetic unit tests and optional offline smoke check of a saved OCR directory."""

import itertools
import json
from pathlib import Path
import sys
import unittest

from real_parse import annotate_flow, parse_report


TEAM = ['【攻击阵容】', '【孙权】44级兵力1000。', '【防守阵容】', '【张辽】46级兵力800。']


class ReportTest(unittest.TestCase):
    def test_icons_only_on_complete_opening_members(self):
        for headings in itertools.permutations([dict(text='防守阵容',x=1000),dict(text='进攻阵容',x=150)]):
            rows=[*headings,dict(text='、【孙权】44级兵力1000。',x=206,y=347.5,page=0),
                  dict(text='参【张辽】46级兵力800。',x=1064),dict(text='、【孙权】44级兵力1000。',x=206)]
            r=parse_report(rows)
            self.assertEqual([r['attack'],r['defense']], [parse_report(TEAM)[side] for side in ('attack','defense')])
            line=r['lines'][2]
            self.assertEqual((line['raw'],line['text'],line['x'],line['y'],line['page']),
                             (rows[2]['text'],TEAM[1],206,347.5,0))
        member='参【黄盖】47级兵力3000。'
        for boundary in ('第一回合','兵种克制','阵营加成','武将战法','战斗结束','【孙权】损失兵力1(999)。',
                         '【孙权】对【张辽】发动攻击。','【孙权】为【张辽】施加【内讧】。'):
            self.assertNotIn('side',parse_report(TEAM+[boundary,member])['lines'][-1])
        for invalid in ('参【黄盖47级兵力3000。','参【黄盖】47级兵力','参与【黄盖】47级兵力3000。','、【孙权】恢复兵力5。'):
            self.assertEqual(parse_report(TEAM+[invalid])['lines'][-1]['text'],invalid)
        for rows in ([member],['进攻阵容','防守阵容',member]):
            self.assertNotIn('side',parse_report(rows)['lines'][-1])

    def test_lethal_suffix_needs_exact_ledger_and_unique_name(self):
        def parsed(amount,extra=()):
            return parse_report(TEAM+list(extra)+['第一回合',f'【辽】损失兵力{amount}M。(已溃灭)','战斗结束'])
        self.assertEqual(parsed(800)['winner'],'attack')
        self.assertEqual(parsed(799)['winner'],'unknown')
        self.assertEqual(parsed(800,['【王辽】46级兵力700。'])['winner'],'unknown')

    def test_conversion_and_secondary_loss(self):
        rows=TEAM+['第一回合','【孙权】对这【张辽】发动武力攻击。','【孙权】为这【孙权】恢复兵力0(1000)。',
                   '【张辽】的盾甲抵挡了12兵力损失。','【张辽】损失兵力83(717)。',
                   '洛【张辽】由于受伤影响,损失兵力20(697)。','【孙权】受到反刃损失兵力4(996)。',
                   '(张辽】损失兵力12(685)。','战斗结束']
        report=parse_report(rows)
        a,b=report['stats']
        self.assertEqual((a['attacks'],a['damage'],a['remaining'],b['remaining']),(1,83,996,685))
        self.assertEqual([l.get('cause') for l in report['lines'][-4:-2]],['受伤','反刃'])
        self.assertEqual([l['raw'] for l in report['lines']],rows)
        other=parse_report(TEAM+['【孙权】对【张辽】发动普通攻击。','【张辽】为【张辽】恢复兵力0(800)。',
                                 '【张辽】损失兵力45(755)。'])
        self.assertEqual(other['stats'][0]['damage'],0)

    def test_divine_arrow(self):
        rows=parse_report(TEAM+['第一回合','【孙权】的神射破谋触发成功。','【张辽】将【智力降低】效果转移给【孙权】。','【孙权】的智力降低20%(263.4)。'])['lines']
        trigger,transfer,bonus=[r['event'] for r in rows[-3:]]
        self.assertEqual((trigger['skill'],trigger['value']),('神射破谋','生效'))
        self.assertEqual((transfer['actor'],transfer['target'],transfer['effect']),('张辽','孙权','转移智力降低'))
        self.assertEqual((bonus['amount'],bonus['unit']),(-20,'%'))

    def test_partial_archive_morale(self):
        rows = [dict(x=x, text=text) for x,text in [
            (48,TEAM[0]), (897,TEAM[2]), (112,TEAM[1]), (966,TEAM[3]),
            (0,'战意高昂(战意值100),队伍伤害和治疗效果不受影响。'),
            (850,'战意高昂（战意值93），队伍伤害和治疗效果不受影响。'),
            (48,'【阵营加成】'), (112,'【孙权】先攻提高10%。')]]
        report=parse_report(rows)
        lines=report['lines']
        expected=json.dumps(report,sort_keys=True,ensure_ascii=False)
        for i in [4,5,7]: del lines[i]['event']
        self.assertIn('event',lines[0])
        annotate_flow(report)
        self.assertEqual(json.dumps(report,sort_keys=True,ensure_ascii=False),expected)
        for line,side,n in zip(lines[4:6],['attack','defense'],[100,93]):
            self.assertEqual(line['event'],dict(kind='bonus',target='全队',targetSide=side,
                                               scope='队伍信息',stat='战意',unit='',amount=n))

    def test_full_flow(self):
        lines=parse_report(TEAM+['【阵营加成】','【孙权】先攻提高10%。','【阵型效果】','【偃月阵】生效，【张辽】免伤增加4%。',
            '【技术加成】','【兵机】效果生效，我方所有武将先攻增加20。','【建筑加成】','对魏阵营部队造成伤害提高3.6%，受到伤害降低2.4%。',
            '被动阶段','【张辽】【冲锋】(预备)。','【武将战法】','【张辽】的【借刀杀人】效果已施加。',
            {'text':'【孙权】','x':50,'y':150},{'text':'的智力减少6.5%(2.5%)。','x':160,'y':149},'第一回合',
            '出手顺序【判断结果】：【张辽】【孙权】','【张辽】朝【孙权】方向移动。','【孙权】的盾甲抵挡了20兵力损失(0)。',
            '【张辽】的宝物【玉杯】概率判断成功。','【张辽】准备宝物【玉杯】。','【张辽】为【孙权】施加【中毒】效果。','战斗结束'])['lines'][4:]
        events=[l.get('event',{}) for l in lines]
        self.assertEqual(events[1]['scope'],'阵营加成')
        self.assertEqual(events[3]['formation'],'偃月阵')
        self.assertEqual(events[5]['amount'],20)
        self.assertEqual(events[7]['guard'],2.4)
        self.assertEqual(events[9]['skill'],'冲锋')
        self.assertEqual(events[11]['skill'],'借刀杀人')
        self.assertEqual((events[13]['amount'],events[13]['total']),(-6.5,2.5))
        self.assertEqual([e['kind'] for e in events[14:]],['stage','order','move','shield','roll','prepare','status','stage'])

    def test_roster_and_position(self):
        rows = [dict(page=0, x=x, y=y, text=t) for x,y,t in [
            (48,30,'〖 攻击阵容 ]'), (897,30,'〖 防守阵容 ]'),
            (966,78,'` 〖 张 辽 〗 4 ] 级 兵力 ] 234。'), (112,78.5,'〖 孙 权 〗 39 级兵力 1,201。'),
            (2,240,'战斗阶段一第十一回合'), (2,288,'[主动阶段]'),
            (2,330,'【孙权】对【张辽】发动武力攻击。'), (901,380,'【张辽】损失兵力 ] ] ] 暴击（ ] ] 23 ）。')]]
        obj = parse_report(rows)
        self.assertEqual(obj['attack'], [dict(name='孙权', level=39, troops=1201)])
        self.assertEqual(obj['defense'], [dict(name='张辽', level=41, troops=1234)])
        self.assertEqual(obj['rounds'], 11)
        self.assertEqual(obj['lines'][-1]['phase'], '主动阶段')
        self.assertEqual(obj['lines'][-1]['remaining'], 1123)
        self.assertEqual(obj['stats'][0]['damage'], 111)
        self.assertEqual(obj['stats'][0]['crits'], 1)
        self.assertEqual(obj['winner'], 'unknown')
        for row,line in zip(rows, obj['lines']):
            self.assertEqual([row['text'],row['page'],row['x'],row['y']],
                             [line['raw'],line['page'],line['x'],line['y']])
        json.dumps(obj, allow_nan=False)

    def test_conservative_damage(self):
        hit = '[张辽]对[孙权]发动普通攻击。'
        obj = parse_report(TEAM + ['第1回合', hit, '【孙权】的盾甲抵挡了20兵力损失(0)。',
            '【孙权】损失兵力200(800)。', '【孙权】恢复兵力20(820)。',
            hit, '【孙权】受到【中毒】伤害，损失兵力60(760)。',
            hit, '【张辽】损失兵力80(720)。', hit, '【主动阶段】', '【孙权】损失兵力50(710)。',
            '【张辽】为【孙权】施加【眩晕】效果。', '【张辽】为【孙权】施加【失策】效果失败。',
            '【张辽】为【张辽】施加【抵御】效果。', hit, '【孙权】损失兵力7 ] 0暴击(0)。（已溃火）', '战斗结束'])
        a,d = obj['stats']
        self.assertEqual((a['loss'],a['heal'],d['damage'],d['attacks'],d['controls']), (1020,20,910,5,1))
        self.assertEqual(obj['unattributedLoss'], 190)
        self.assertEqual(obj['winner'], 'defense')

    def test_healed_troops_and_duplicate_capture(self):
        rows = TEAM + ['第1回合', '【孙权】损失兵力600(400)。', '【马超】为【孙权】恢复兵力265(665)。',
                       '【呈】为【孙权】恢复兵力9巛755)。', '【马超】为【塾】恢复兵力45(800)。',
                       '【张辽】受到溅射伤害,损失兵力78(722)。', '【孙权】损失兵力300(500)。',
                       '【孙权】损失兵力300(500)。', '损失兵力500(0)。(已溃灭)']
        report = parse_report(rows)
        a, d = report['stats']
        self.assertEqual((a['netLoss'], a['loss'], a['heal'], a['remaining']), (1000,1400,400,0))
        self.assertEqual((d['netLoss'],d['remaining']), (78,722))
        self.assertEqual(len(rows),len(report['lines']))
        self.assertEqual(report['lines'][-4]['cause'],'溅射')
        self.assertTrue(report['lines'][-2]['duplicate'])
        self.assertNotIn('kind',report['lines'][-2])
        self.assertEqual(report['lines'][-1]['target'],'孙权')
        self.assertEqual(report['lines'][-5]['raw'],rows[-5])

    def test_ambiguous_change_and_repeated_real_hit(self):
        report = parse_report(TEAM + ['【孙权】损失兵力200(800)。', '【马超】为【塾】恢复兵力45(845)。',
                                      '【孙权】恢复兵力200(1000)。', '【孙权】损失兵力200(800)。'])
        self.assertFalse(report['lines'][-3].get('inferred'))
        self.assertEqual(report['stats'][0]['loss'],400)
        self.assertEqual(report['stats'][0]['netLoss'],200)
        self.assertEqual(report['stats'][1]['heal'],0)

    def test_diff_facts(self):
        rows=parse_report(TEAM+['第1回合','【张辽】为【孙权】施加【怯战】效果。',
                                '【孙权】受到【中毒】伤害，损失兵力60(940)。',
                                '【孙权】的兵力招降恢复兵力10(950)。'])['lines']
        self.assertEqual((rows[1]['level'],rows[1]['troops']),(44,1000))
        self.assertEqual(rows[-3]['effect'],'怯战')
        self.assertEqual(rows[-2]['cause'],'中毒')
        self.assertEqual((rows[-1]['cause'],rows[-1]['amount']),('兵力招降',10))

    def test_plain_text_and_headers(self):
        obj = parse_report('\n'.join(TEAM+['【被动阶段】','【孙权】损失兵力20(980)。','进攻方获胜']))
        self.assertEqual(obj['rounds'], 0)
        self.assertTrue(all(row['round'] == 0 for row in obj['lines']))
        self.assertEqual(obj['winner'], 'attack')
        self.assertEqual(parse_report('【张辽】第3回合增伤提高10%。')['rounds'],0)
        self.assertEqual(parse_report('')['winner'],'unknown')
        self.assertEqual(parse_report(TEAM+['【孙权】损失兵力1000(0)。'])['winner'],'unknown')

    def test_mirror_and_missing_amount(self):
        obj = parse_report([s.replace('孙权','张辽') for s in TEAM] + [
            '【张辽】损失兵力50(0)。','【张辽】恢复兵力巛800）。','战斗结束'])
        self.assertEqual(obj['winner'], 'unknown')
        self.assertEqual(sum(s['loss'] for s in obj['stats']),0)
        self.assertTrue(obj['warnings'])

    def test_ledger_and_mitigation(self):
        obj = parse_report(TEAM + ['【孙权】对【张辽】发动智力攻击。', '【张辽】触发护盾效果。',
            '【孙权】获得效果：当次伤害降低30%。', '【张辽】损失兵力250（550）。',
            '【张辽】恢复兵力2巛570）。', '】恢复兵力10(580)。', '【张辽】恢复兵力6巛700）。'])
        self.assertEqual(obj['stats'][0]['damage'],250)
        self.assertEqual(obj['stats'][1]['heal'],30)
        self.assertTrue(obj['lines'][-3]['inferred'])
        self.assertNotIn('amount', obj['lines'][-1])

    def test_split_healing(self):
        for fragments in ([{'text':'【张辽】恢复兵力','x':8,'y':90}, {'text':'2(712)。','x':120,'y':90}],
                          [{'text':'2(712)。','x':120,'y':87}, {'text':'【张辽】恢复兵力','x':8,'y':90}]):
            obj = parse_report(TEAM + ['【张辽】损失兵力100(700)。'] + fragments)
            self.assertEqual(obj['stats'][1]['heal'],12)
            self.assertEqual(obj['stats'][1]['remaining'],712)

    def test_missing_columns(self):
        obj = parse_report([TEAM[0],TEAM[2],TEAM[1],TEAM[3]])
        self.assertFalse(obj['attack'] or obj['defense'])
        self.assertTrue(obj['warnings'])


def parse_saved(root):
    steps = json.loads((root/'offsets.json').read_text(encoding='utf-8'))
    raw = json.loads((root/'lines.json').read_text(encoding='utf-8-sig'))
    ends = list(itertools.accumulate(steps))
    h = steps[0]
    rows = []
    for row in raw:
        i,y = row['page'],row['y']
        if y < (h - steps[i])//2 or (i+1 < len(steps) and y >= (h + steps[i+1])//2):
            continue
        rows.append(row)
    rows.sort(key=lambda r: (ends[r['page']] + r['y'], r['x']))
    return parse_report(rows)


def inspect_saved(root):
    result = parse_saved(root)
    lines = result.pop('lines')
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print('lines',len(lines),'losses',sum(s['loss'] for s in result['stats']),
          'attributed damage',sum(s['damage'] for s in result['stats']))
    for i,line in enumerate(lines):
        if (('损失兵力' in line['text'] or '恢复兵力' in line['text']) and 'amount' not in line
                or line.get('kind') == 'loss' and not line.get('actor')):
            print(' '.join(f"{l['x']:.0f}/{l['y']:.0f} {l['text']}" for l in lines[max(0, i-3):i+1]))


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--json':
        from real_infer import infer
        sample=parse_saved(Path(sys.argv[2]))
        sample['inferred']=infer(sample)
        print(json.dumps(sample))
    elif len(sys.argv) == 3 and sys.argv[1] == '--saved':
        inspect_saved(Path(sys.argv[2]))
    else:
        unittest.main()
