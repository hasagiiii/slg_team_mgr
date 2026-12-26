"""Run against isolated temporary tables with mock model responses."""
import io
import json
import unittest
from contextlib import nullcontext
from email.message import Message
from unittest.mock import patch

import slg_local as app
import ai_usage
import team_ai
from mail_config import Problem


class UsageTests(unittest.TestCase):
    def setUp(self):
        self.db = self.enterContext(app.connect())
        self.db.execute('SET LOCAL search_path TO pg_temp')
        self.db.execute('CREATE TEMP TABLE players (id bigint PRIMARY KEY, email text, username text)')
        self.db.execute("INSERT INTO players VALUES (1,'admin@example.org','admin'),(2,NULL,'legacy-player')")
        self.db.execute('CREATE TEMP TABLE system_settings (id int, admins text[])')
        self.db.execute("INSERT INTO system_settings VALUES (1,ARRAY['admin@example.org'])")
        ai_usage.install(self.db)
        self.enterContext(patch.object(app, 'connect', side_effect=lambda: nullcontext(self.db)))
        self.opener = self.enterContext(patch('urllib.request.build_opener')).return_value
        self.config = ('https://example.invalid/responses', 'test-model', None, '')

    def post(self, path, uid=1, **data):
        user = (uid, 'admin@example.org' if uid == 1 else 'player@example.org')
        req = object.__new__(app.Web)
        req.path = path
        body = app.encode(dict(data, account=user[1]))
        req.rfile, req.wfile = io.BytesIO(body), io.BytesIO()
        req.headers = Message()
        for k, v in {'Host': app.HOST, 'Origin': app.ORIGIN, 'Content-Type': 'application/json',
                     'Content-Length': str(len(body))}.items():req.headers[k] = v
        req.send_response = lambda code: setattr(req, 'code', code)
        req.send_header = lambda *args: None
        req.end_headers = lambda: None
        with patch.object(app, 'current', return_value=user):req.do_POST()
        return req.code, json.loads(req.wfile.getvalue())

    def test_admin_user_list(self):
        self.assertEqual(self.post('/api/users', uid=2)[0], 403)
        app.install_account_dates(self.db)
        app.install_account_dates(self.db)
        self.db.execute("INSERT INTO players (id,username) SELECT n,'user_'||n FROM generate_series(3,25) n")
        status, data = self.post('/api/users')
        self.assertEqual((status, data['total'], data['pages'], len(data['items'])), (200, 25, 2, 20))
        self.assertIsNotNone(data['items'][0]['registeredAt'])
        self.assertEqual(len(self.post('/api/users', page=2)[1]['items']), 5)
        self.assertEqual(self.post('/api/users', query='%')[1]['total'], 0)
        self.assertEqual(self.post('/api/users', query='USER_')[1]['total'], 23)
        self.assertEqual(self.post('/api/users', page=0)[0], 400)
        self.assertEqual(self.post('/api/users', query='25')[1]['items'][0]['id'], 25)
        account = self.post('/api/users', query='EXAMPLE.org')[1]['items'][0]
        self.assertEqual(account, dict(id=1, username='admin', email='admin@example.org',
                                       isAdmin=True, registeredAt=None, lastLoginAt=None))
        old = self.post('/api/users', query='legacy')[1]['items'][0]
        self.assertFalse(old['isAdmin'])
        self.assertIsNone(old['email'])

    def test_admin_and_json(self):
        self.assertEqual(self.post('/api/ai-usage', uid=2)[0], 403)
        self.assertEqual(self.post('/api/ai-usage')[1]['items'], [])
        self.opener.open.return_value = io.BytesIO(app.encode(dict(output_text='private-answer',
            usage=dict(input_tokens=27, output_tokens=0))))
        with patch.object(team_ai, 'test_config', return_value=(self.config, None)):
            self.assertEqual(self.post('/api/test-ai', endpoint='https://example.invalid')[0], 200)
        status, data = self.post('/api/ai-usage')
        self.assertEqual(status, 200)
        self.assertEqual((data['count'], data['failed'], data['tokens']), (1, 0, 27))
        self.assertEqual(data['items'][0]['feature'], '/api/test-ai')
        self.assertEqual(data['items'][0]['output'], 0)
        self.assertNotIn('private-answer', str(data))

    def test_stream_and_failure(self):
        self.opener.open.return_value = io.BytesIO(
            b'data: {"type":"response.output_text.delta","delta":"OK"}\n\n'
            b'data: {"type":"response.completed","response":{"usage":{"input_tokens":10,"output_tokens":3,"total_tokens":13}}}\n\n')
        with ai_usage.track(app.connect, 2, '/api/team-consult'):
            team_ai.consult(self.config, {}, app.protect, lambda *args: None)
        self.opener.open.side_effect = TimeoutError()
        with self.assertRaises(Problem), ai_usage.track(app.connect, 1, '/api/drill-analysis'):
            team_ai.analyze_drill(self.config, {}, app.protect)
        with ai_usage.track(app.connect, 1, '/api/kit-scan'):pass  # Local validation only.
        data = ai_usage.page(self.db, {})
        self.assertEqual((data['count'], data['failed'], data['reported'], data['tokens']), (2, 1, 1, 13))
        self.assertIsNone(data['items'][0]['total'])
        self.assertEqual(data['items'][1]['account'], 'legacy-player')

    def test_page(self):
        for _ in range(ai_usage.PAGE_SIZE + 1):
            with ai_usage.track(app.connect, 1, '/api/team-ai'):ai_usage.start('example')
        first = ai_usage.page(self.db, {})
        self.assertTrue(first['hasMore'])
        last = ai_usage.page(self.db, {'before': first['items'][-1]['id']})
        self.assertEqual(len(last['items']), 1)
        self.assertFalse(last['hasMore'])
        self.assertIsNone(last['tokens'])
        with self.assertRaises(Problem):ai_usage.page(self.db, {'before': -1})


if __name__ == '__main__':unittest.main()
