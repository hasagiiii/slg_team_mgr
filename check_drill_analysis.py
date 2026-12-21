"""Offline checks for AI analysis of sanitized drill results."""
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
        self.assertEqual(captured['limit'], 3000)

    def test_rejects_oversized_or_missing_report(self):
        db = type('DB', (), {'execute': lambda self, query: type('R', (), {'fetchone': lambda self: ('url', 'model', None, True, '')})()})()
        with self.assertRaises(Problem):
            team_ai.prepare_drill(db, {})
        with self.assertRaises(Problem):
            team_ai.prepare_drill(db, {'report': {'text': 'x' * 120001}})


if __name__ == '__main__':
    unittest.main()
