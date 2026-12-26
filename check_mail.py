"""Local integration checks: temporary PostgreSQL tables, no real email sent."""
import http.client
import json
import threading
import unittest
from contextlib import nullcontext
from unittest.mock import patch

import mail_config as mail
import slg_local as app


class MailTests(unittest.TestCase):
    who = (1, 'admin@example.org')
    draft = dict(resendSender='sender@example.org',
                 resendKey='re_test_secret', testRecipient='other@example.org')

    def setUp(self):
        self.db = self.enterContext(app.connect())
        self.db.execute('SET LOCAL search_path TO pg_temp')
        self.db.execute('CREATE TEMP TABLE players (id int, email text UNIQUE)')
        self.db.execute('INSERT INTO players VALUES (%s,%s)', self.who)
        self.db.execute('''CREATE TEMP TABLE system_settings (
            id int PRIMARY KEY,admins text[],host text,port int,transport text,
            sender text,smtp_user text,credential bytea)''')
        self.db.execute("""INSERT INTO system_settings VALUES
            (1,%s,'smtp.example.org',465,'SSL','sender@example.org','user',%s)""",
            ([self.who[1]], app.protect(b'old', True)))
        self.db.execute('''CREATE TEMP TABLE registration_codes (
            address text PRIMARY KEY,digest bytea,created timestamptz DEFAULT now(),tries int DEFAULT 0)''')
        mail.install(self.db)
        self.smtp = self.enterContext(patch('smtplib.SMTP_SSL'))
        self.client = self.smtp.return_value
        self.client.send_message.return_value = {}

    def save(self, **changes):
        data = dict(self.draft, admins=[self.who[1]], **changes)
        return mail.save(self.db, self.who, data, app.protect)

    def test_unconfigured_and_reuse_clear(self):
        self.assertFalse(mail.read(self.db)['mailEnabled'])
        self.assertFalse(self.save(resendSender='',resendKey='')['mailEnabled'])
        self.assertFalse(self.save(resendKey='')['mailEnabled'])
        with self.assertRaises(mail.Problem):mail.request_code(self.db, {'email':'new@example.org'}, app.protect)
        self.smtp.assert_not_called()
        self.assertTrue(self.save()['hasResendKey'])
        mail.install(self.db)
        self.assertNotIn('re_test_secret', json.dumps(mail.read(self.db)))
        self.assertNotEqual(self.db.execute('SELECT resend_key FROM system_settings').fetchone()[0], b're_test_secret')
        self.save(resendKey='')
        mail.request_code(self.db, {'email': 'new@example.org'}, app.protect)
        self.assertEqual(self.smtp.call_args.args, ('smtp.resend.com',465))
        self.assertTrue(self.smtp.call_args.kwargs['context'].check_hostname)
        self.client.login.assert_called_once_with('resend','re_test_secret')
        msg = self.client.send_message.call_args.args[0]
        self.assertEqual(msg['To'], 'new@example.org')
        self.assertRegex(msg.get_content(), r'\d{6}')
        saved = self.save(resendSender='',resendKey='')
        self.assertFalse(saved['mailEnabled'] or saved['hasResendKey'])
        mail.install(self.db)
        self.assertFalse(mail.read(self.db)['hasResendKey'])

    def test_legacy_resend_smtp(self):
        self.db.execute("UPDATE system_settings SET host='smtp.resend.com',smtp_user='resend',mail_provider='smtp',credential=%s",(app.protect(b're_existing',True),))
        mail.install(self.db)
        self.assertTrue(mail.read(self.db)['mailEnabled'])
        mail.deliver(mail.configuration(self.db,{},app.protect),self.who[1],'test','test',app.protect)
        self.client.login.assert_called_once_with('resend','re_existing')
        self.save(resendSender='',resendKey='')
        mail.install(self.db)
        self.assertFalse(mail.read(self.db)['mailEnabled'])

    def test_custom_smtp_and_starttls(self):
        params=dict(host='SMTP.Example.org',port=2587,transport='STARTTLS',smtpUser='login-user',resendKey='app-password')
        self.save(**params)
        mail.install(self.db)
        saved=mail.read(self.db)
        self.assertEqual((saved['host'],saved['port'],saved['transport'],saved['smtpUser']),
                         ('smtp.example.org',2587,'STARTTLS','login-user'))
        self.assertNotIn('app-password',json.dumps(saved))
        with patch('smtplib.SMTP') as smtp:
            client=smtp.return_value
            client.send_message.return_value={}
            mail.request_code(self.db,{'email':'new@example.org'},app.protect)
            smtp.assert_called_once_with('smtp.example.org',2587,timeout=15)
            self.assertTrue(client.starttls.call_args.kwargs['context'].check_hostname)
            self.assertEqual([call[0] for call in client.method_calls],['ehlo','starttls','ehlo','login','send_message','quit'])
            client.login.assert_called_once_with('login-user','app-password')
            self.assertEqual(client.send_message.call_args.kwargs['from_addr'],self.draft['resendSender'])
            client.reset_mock();client.starttls.side_effect=mail.smtplib.SMTPNotSupportedError('no TLS')
            with self.assertRaises(mail.Problem):mail.deliver(mail.configuration(self.db,{},app.protect),self.who[1],'test','test',app.protect)
            client.login.assert_not_called()
        self.smtp.assert_not_called()

    def test_smtp_changes_and_validation(self):
        self.save()
        for change in [dict(host='new.example.org'),dict(smtpUser='other'),dict(port=2465),dict(transport='STARTTLS')]:
            with self.subTest(change=change),self.assertRaisesRegex(mail.Problem,'重新输入'):
                self.save(resendKey='',**change)
        for change in [dict(host='https://smtp.example.org'),dict(port=65536),dict(port=True),
                       dict(transport='none'),dict(smtpUser='bad\nname')]:
            with self.subTest(change=change),self.assertRaises(mail.Problem):self.save(**change)
        self.assertEqual(mail.read(self.db)['host'],'smtp.resend.com')

    def start_server(self):
        server = self.enterContext(app.ThreadingHTTPServer(('127.0.0.1', 0), app.Web))
        self.enterContext(patch.object(app, 'connect', side_effect=lambda: nullcontext(self.db)))
        current = self.enterContext(patch.object(app, 'current', return_value=self.who))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)
        return server, current

    def test_reveal_for_admin_only(self):
        server, current = self.start_server()
        self.save()
        for who, expected in [(None,401), ((2,'user@example.org'),403), (self.who,200)]:
            current.return_value = who
            client = http.client.HTTPConnection(*server.server_address, timeout=5)
            try:
                client.request('POST','/api/reveal-resend-key',json.dumps({'account':who[1] if who else ''}),
                               {'Host':app.HOST,'Origin':app.ORIGIN,'Content-Type':'application/json'})
                res = client.getresponse()
                self.assertEqual(res.status, expected)
                self.assertIn('no-store', res.getheader('Cache-Control'))
                self.assertEqual(json.loads(res.read()).get('key'), self.draft['resendKey'] if expected==200 else None)
            finally:client.close()

    def test_http_test_mail(self):
        server, current = self.start_server()

        def post(**changes):
            client = http.client.HTTPConnection(*server.server_address, timeout=5)
            try:
                body = json.dumps(dict(self.draft, account=current.return_value[1], **changes))
                client.request('POST', '/api/test-mail', body, {'Host': app.HOST, 'Origin': app.ORIGIN,
                                                              'Content-Type': 'application/json'})
                res = client.getresponse()
                return res.status, json.loads(res.read())['message']
            finally:client.close()

        current.return_value = (2, 'nobody@example.org')
        self.assertEqual(post()[0], 403)
        current.return_value = self.who
        self.assertEqual(post(testRecipient='bad')[0], 400)
        self.assertEqual(post(resendKey='')[0], 400)
        self.smtp.assert_not_called()
        status, message = post()
        self.assertEqual(status, 200)
        self.assertIn('other@example.org', message)
        self.assertEqual(self.client.send_message.call_args.kwargs,
                         dict(from_addr=self.draft['resendSender'], to_addrs=['other@example.org']))
        self.assertFalse(mail.read(self.db)['mailEnabled'])
        self.assertFalse(mail.read(self.db)['hasResendKey'])
        self.assertEqual(post(host='out.example.org',port=2465,smtpUser='name',resendKey='other-key')[0],200)
        self.assertEqual(self.smtp.call_args.args,('out.example.org',2465))
        self.client.login.assert_called_with('name','other-key')
        self.assertEqual(mail.read(self.db)['host'],'smtp.resend.com')
        self.client.send_message.return_value = {'other@example.org': (550, b'rejected')}
        self.assertIn('域名', post()[1])
        self.client.send_message.side_effect = TimeoutError('re_test_secret')
        status, message = post()
        self.assertEqual(status, 400)
        self.assertIn('结果未知', message)
        self.assertNotIn('re_test_secret', message)
        self.client.login.side_effect = mail.smtplib.SMTPAuthenticationError(535,b're_test_secret')
        self.assertIn('认证失败',post()[1])


if __name__ == '__main__':unittest.main()
