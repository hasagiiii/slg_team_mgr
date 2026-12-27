"""Exercise the export handler with synthetic data, without accessing player accounts."""
import io
import json
import unittest
from contextlib import nullcontext
from datetime import datetime, timezone
from email.message import Message
from unittest.mock import patch

import slg_local as app


class Snapshot:
    unlocked = [(10001,), (10002,)]

    def execute(self, query, args=None):
        if query.startswith('SET TRANSACTION'):
            assert 'REPEATABLE READ, READ ONLY' in query
            return
        if query == 'SELECT id,name FROM heroes':
            return [(10001, '曹操'), (10002, '郭嘉')]
        if query.startswith('SELECT id FROM heroes'):
            return self.unlocked
        assert args == (17,) and 'WHERE ' in query, (query, args)
        if 'FROM squad_plans' in query:
            return [(9, '方案', datetime(2026, 1, 1, tzinfo=timezone.utc), {'teams': [{'members': []}]}),
                    (7, None, datetime(2025, 1, 1, tzinfo=timezone.utc), {'teams': []})]
        if query.startswith('SELECT saved_foes'):
            self.row = ([{'name': '守军'}],)
        elif query.startswith('SELECT temporary_teams'):
            self.row = ([{'name':'试验队'}],)
        elif query.startswith('SELECT names,'):
            teams = [{'level': 42, 'members': [None, 10001], 'positions': [2, 0, 1]}]
            self.row = (['曹操', '郭嘉'], {}, {'11002': 9}, {'10001': {'innateLevel': 5}},
                        teams + [{'level': 1, 'members': []} for _ in range(4)])
        elif query.startswith('SELECT research,'):
            self.row = ({'totem魏': 8, '65092': 4, '1': 3}, {'10001': [None, 11002]}, {'0': {'id': 9}}, {'i11002': 2})
        elif query.startswith('SELECT tacit,'):
            self.row = ({'0': {'10001': 95}}, {'10001': [14020, None, None]}, {}, {'spare': {'owner': None}})
        else:
            raise AssertionError(query)
        return self

    def fetchone(self):
        return self.row


class ExportTest(unittest.TestCase):
    def request(self, player):
        request = object.__new__(app.Web)
        request.path = '/api/export'
        body = json.dumps({'account': 'owner', 'uid': 123}).encode()
        request.rfile = io.BytesIO(body)
        request.headers = Message()
        for k, v in {'Host': app.HOST, 'Origin': app.ORIGIN, 'Content-Type': 'application/json',
                     'Content-Length': str(len(body))}.items():
            request.headers[k] = v
        request.reply = lambda raw, code=200: (code, json.loads(raw))
        with patch.object(app, 'connect', return_value=nullcontext(Snapshot())), patch.object(app, 'current', return_value=player):
            return request.do_POST()

    def test_account(self):
        self.assertEqual(self.request(None)[0], 401)
        self.assertEqual(self.request((99, 'other', None))[0], 409)

    def test_data(self):
        code, data = self.request((17, 'owner', 10001))
        self.assertEqual(code, 200)
        self.assertEqual(set(data), {'avatarId', 'personalPool', 'plans', 'savedRoster', 'savedFoes','temporaryTeams'})
        self.assertEqual(data['temporaryTeams'],[{'name':'试验队'}])
        self.assertEqual(data['savedFoes'], [{'name': '守军'}])
        self.assertEqual(data['avatarId'], 10001)
        self.assertEqual([p['id'] for p in data['plans']], [9, 7])
        self.assertEqual(data['plans'][0]['body']['teams'][0]['members'], [])
        pool = data['personalPool']
        self.assertEqual(pool['heroes'], {'10001': 42, '10002': 1})
        self.assertEqual(pool['research'], {'totem魏': 8, '65092': 4, '1': 3})
        self.assertEqual(len(pool['teams']), 10)
        self.assertEqual(pool['teams'][0]['positions'], [2, 0, 1])
        self.assertEqual(pool['teams'][5:], [{'level': 1, 'members': []} for _ in range(5)])
        self.assertIn('spare', pool['kitLibrary'])
        self.assertEqual(pool['treasureStars'], {'i11002': 2})
        self.assertEqual(pool['teamNotes']['0']['id'], 9)

    def test_tenth_team_round_trip(self):
        class Store(Snapshot):
            formations = tacit = None

            def execute(self, query, args=None):
                if query.startswith('SELECT id,(body'):
                    return [(10001, 4, '曹操'), (10002, 4, '郭嘉')]
                if query.startswith('SELECT id,jsonb_array_length'):
                    return [(11002, 10)]
                if query.startswith('UPDATE players SET names='):
                    self.formations = json.loads(json.dumps(args[1].obj))
                    return
                if query.startswith('UPDATE players SET tacit='):
                    self.tacit = json.loads(json.dumps(args[0].obj))
                    return
                result = super().execute(query, args)
                if query.startswith('SELECT names,'):
                    self.row = (*self.row[:3], {}, self.formations or self.row[4])
                if query.startswith('SELECT tacit,') and self.tacit:
                    self.row = (self.tacit, *self.row[1:])
                return result

        db = Store()
        team = {'members': [None, 10002], 'level': 48}
        app.change_pool(db, {'kind': 'teams', 'changes': {'9': team}}, 17)
        app.change_pool(db, {'kind': 'tacit', 'changes': {'9': {'10002': 85}}}, 17)
        pool, _ = app.personal(db, 17)
        self.assertEqual(pool['teams'][9], team)
        self.assertEqual(pool['teams'][0]['members'], [None, 10001])
        self.assertEqual(pool['heroes']['10002'], 48)
        self.assertEqual(pool['tacit']['9'], {'10002': 85})
        for kind in ('teams', 'tacit'):
            with self.assertRaises(ValueError):
                app.change_pool(db, {'kind': kind, 'changes': {'10': {}}}, 17)

    def test_hidden_legacy_hero_not_exported(self):
        with patch.object(Snapshot, 'unlocked', [(10001,)]):
            code, data = self.request((17, 'owner', 10001))
        self.assertEqual(code, 200)
        self.assertEqual(data['personalPool']['heroes'], {'10001': 42})
        self.assertEqual(data['savedRoster'], ['曹操'])


if __name__ == '__main__':
    unittest.main()
