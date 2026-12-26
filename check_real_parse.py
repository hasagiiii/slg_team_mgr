"""Synthetic unit tests and optional offline smoke check of a saved OCR directory."""

import itertools
import json
from pathlib import Path
import sys
import unittest

from real_parse import parse_report


TEAM = ['【攻击阵容】', '【孙权】44级兵力1000。', '【防守阵容】', '【张辽】46级兵力800。']


class ReportTest(unittest.TestCase):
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
        print(json.dumps(parse_saved(Path(sys.argv[2]))))
    elif len(sys.argv) == 3 and sys.argv[1] == '--saved':
        inspect_saved(Path(sys.argv[2]))
    else:
        unittest.main()
