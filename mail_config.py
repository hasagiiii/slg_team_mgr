import hashlib,os,re,secrets,smtplib,ssl
from email.message import EmailMessage

class Problem(ValueError):pass

def address(val):
    val=val.strip().lower() if isinstance(val,str) else ''
    if len(val)>254 or not re.fullmatch(r"[a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+",val) or val.startswith('.') or '..' in val or '.@' in val:
        raise Problem('请输入有效的邮箱地址。')
    return val

def install(db):
    db.execute('ALTER TABLE players ADD COLUMN IF NOT EXISTS email text UNIQUE')
    db.execute('''CREATE TABLE IF NOT EXISTS system_settings (
        id int PRIMARY KEY CHECK(id=1),admins text[] NOT NULL,host text NOT NULL DEFAULT '',port int NOT NULL DEFAULT 465,
        transport text NOT NULL DEFAULT 'SSL',sender text NOT NULL DEFAULT '',smtp_user text NOT NULL DEFAULT '',credential bytea)''')
    db.execute('''ALTER TABLE system_settings
        ADD COLUMN IF NOT EXISTS mail_provider text,
        ADD COLUMN IF NOT EXISTS resend_sender text NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS resend_key bytea''')
    if not db.execute('SELECT 1 FROM system_settings WHERE id=1').fetchone():
        email=os.environ.get('SLG_ADMIN_EMAIL')
        if not email:raise Problem('首次初始化请先设置 SLG_ADMIN_EMAIL 为管理员邮箱。')
        db.execute('INSERT INTO system_settings (id,admins) VALUES (1,%s) ON CONFLICT DO NOTHING',([address(email)],))
    # Bind existing keys to the server they were saved for. Never revive a disabled account.
    db.execute('''UPDATE system_settings SET resend_sender=sender,resend_key=credential,
        credential=NULL,mail_provider='configured' WHERE credential IS NOT NULL AND
        (mail_provider='smtp' OR (mail_provider IS NULL AND resend_key IS NULL
        AND lower(host)='smtp.resend.com' AND smtp_user='resend'))''')
    db.execute('''UPDATE system_settings SET host='smtp.resend.com',port=465,transport='SSL',smtp_user='resend',
        resend_sender=CASE WHEN mail_provider='off' THEN '' ELSE resend_sender END,
        resend_key=CASE WHEN mail_provider='off' THEN NULL ELSE resend_key END,
        mail_provider='configured' WHERE mail_provider IS DISTINCT FROM 'configured' ''')
    db.execute('''CREATE TABLE IF NOT EXISTS registration_codes (
        address text PRIMARY KEY,digest bytea NOT NULL,created timestamptz NOT NULL DEFAULT now(),tries int NOT NULL DEFAULT 0)''')

def admin(db,who,lock=False):
    if not who:return False
    return bool(db.execute('SELECT 1 FROM players p,system_settings s WHERE p.id=%s AND p.email=ANY(s.admins)'+(' FOR UPDATE OF s' if lock else ''),(who[0],)).fetchone())

def read(db):
    admins,sender,has_key,host,port,mode,user=db.execute('''SELECT admins,resend_sender,resend_key IS NOT NULL,
        host,port,transport,smtp_user FROM system_settings WHERE id=1''').fetchone()
    return dict(admins=admins,resendSender=sender,hasResendKey=has_key,host=host,port=port,transport=mode,
                smtpUser=user,mailEnabled=bool(host and port and user and sender and has_key))

def configuration(db,data,protect):
    """Resolve a saved or draft configuration without persisting a test."""
    if 'mailProvider' in data:raise Problem('邮件设置已更新，请刷新页面。')
    sender,cred,*saved=db.execute('''SELECT resend_sender,resend_key,host,port,transport,smtp_user
        FROM system_settings WHERE id=1''').fetchone()
    host,port,mode,user=[data.get(k,v) for k,v in zip(('host','port','transport','smtpUser'),saved)]
    if not isinstance(host,str) or not isinstance(user,str):raise Problem('请检查 SMTP 服务器和登录用户名。')
    host=host.strip().lower();user=user.strip()
    if host and (len(host)>253 or any(not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',part) for part in host.split('.'))):
        raise Problem('SMTP 服务器请填写域名或 IPv4 地址，不含协议、端口和路径。')
    if type(port) is not int or not 1<=port<=65535:raise Problem('SMTP 端口必须为 1–65535 的整数。')
    if mode not in ('SSL','STARTTLS'):raise Problem('请选择 SSL/TLS 或 STARTTLS 加密方式。')
    if len(user)>256 or not user.isascii() or not user.isprintable():raise Problem('请检查 SMTP 登录用户名。')
    sender=data.get('resendSender',sender)
    key=data.get('resendKey','')
    if not isinstance(sender,str) or not isinstance(key,str):raise Problem('请检查发件邮箱和 SMTP 密码或 API Key。')
    sender=address(sender) if sender.strip() else ''
    if host=='smtp.resend.com':key=key.strip()
    if key:
        if not host or not user or not sender:raise Problem('请填写 SMTP 服务器、登录用户名及发件邮箱。')
        if not key.strip() or len(key)>1024 or not key.isascii() or not key.isprintable():raise Problem('请检查 SMTP 密码、授权码或 API Key。')
        if host=='smtp.resend.com' and not re.fullmatch(r're_[A-Za-z0-9_-]{1,512}',key):raise Problem('请填写以 re_ 开头的 Resend API Key，不要包含 Bearer。')
        cred=protect(key.encode(),True)
    elif not sender or data.get('clearResendKey') is True:
        cred=None
    elif cred and [host,port,mode,user]!=saved:
        raise Problem('SMTP 服务器、端口、加密方式或登录用户名已更改，请重新输入密码或 API Key。')
    return dict(sender=sender,credential=cred,host=host,port=port,transport=mode,smtpUser=user)

def save(db,who,data,protect):
    if not isinstance(data.get('admins'),list) or not 1<=len(data['admins'])<=50:raise Problem('请填写管理员邮箱。')
    admins=list(dict.fromkeys(address(x) for x in data['admins']))
    if who[1] not in admins and not db.execute('SELECT 1 FROM players WHERE email=ANY(%s)',(admins,)).fetchone():
        raise Problem('请至少保留一个已注册的管理员邮箱。')
    cfg=configuration(db,data,protect)
    db.execute('''UPDATE system_settings SET admins=%s,resend_sender=%s,resend_key=%s,
        host=%s,port=%s,transport=%s,smtp_user=%s WHERE id=1''',
        (admins,cfg['sender'],cfg['credential'],cfg['host'],cfg['port'],cfg['transport'],cfg['smtpUser']))
    return dict(message='配置已保存。',isAdmin=who[1] in admins,hasResendKey=bool(cfg['credential']),
                mailEnabled=bool(cfg['sender'] and cfg['credential']))

def decrypt_key(credential,protect):
    if not credential:return ''
    try:return protect(bytes(credential),False).decode()
    except (OSError,UnicodeError):raise Problem('无法读取发信密钥，请重新填写并保存。') from None

def stored_key(db,protect):
    return decrypt_key(db.execute('SELECT resend_key FROM system_settings WHERE id=1').fetchone()[0],protect)

def deliver(cfg,to,subject,text,protect):
    if not all(cfg.get(k) for k in ('host','port','smtpUser','sender','credential')):raise Problem('邮件发送未启用，请先完成 SMTP 配置。')
    secret=decrypt_key(cfg['credential'],protect)
    msg=EmailMessage();msg['From']=cfg['sender'];msg['To']=to;msg['Subject']=subject;msg.set_content(text)
    client=None;sending=False
    try:
        ctx=ssl.create_default_context()
        if cfg['transport']=='SSL':
            client=smtplib.SMTP_SSL(cfg['host'],cfg['port'],timeout=15,context=ctx)
        else:
            client=smtplib.SMTP(cfg['host'],cfg['port'],timeout=15)
            client.ehlo();client.starttls(context=ctx);client.ehlo()
        client.login(cfg['smtpUser'],secret)
        sending=True
        refused=client.send_message(msg,from_addr=cfg['sender'],to_addrs=[to])
        if refused:raise smtplib.SMTPRecipientsRefused(refused)
    except smtplib.SMTPAuthenticationError:
        raise Problem('SMTP 认证失败，请检查登录用户名、密码或 API Key 和发信权限。') from None
    except smtplib.SMTPNotSupportedError:
        raise Problem('SMTP 服务器不支持所选加密或认证方式，请检查端口和加密方式。') from None
    except (smtplib.SMTPRecipientsRefused,smtplib.SMTPSenderRefused,smtplib.SMTPDataError):
        hint='使用 resend.dev 时只能发给 Resend 账号邮箱。' if cfg['host']=='smtp.resend.com' else ''
        raise Problem('SMTP 服务器拒绝邮件，请核对发件域名和收件地址。'+hint) from None
    except (OSError,UnicodeError) as exc:
        if sending:raise Problem('发送过程中连接中断，投递结果未知。请先检查收件箱或服务商发送记录再重试。') from None
        if isinstance(exc,ssl.SSLError):raise Problem('SMTP 安全连接失败，请检查加密方式、端口和证书。') from None
        raise Problem('无法连接 SMTP 服务器，请检查服务器、端口及网络。') from None
    finally:
        if client is not None:
            try:client.quit()
            except OSError:client.close()

def record(db,email,code):
    db.execute('''INSERT INTO registration_codes(address,digest) VALUES (%s,%s)
        ON CONFLICT(address) DO UPDATE SET digest=excluded.digest,created=now(),tries=0''',(email,hashlib.sha256(code.encode()).digest()))

def bootstrap(db):
    admins=db.execute('SELECT admins FROM system_settings WHERE id=1 FOR UPDATE').fetchone()[0]
    if db.execute('SELECT 1 FROM players WHERE email=ANY(%s)',(admins,)).fetchone():raise Problem('管理员已注册，请使用邮箱登录。')
    code=secrets.token_hex(8);record(db,admins[0],code);return code

def request_code(db,data,protect):
    email=address(data.get('email'))
    db.execute('SELECT id FROM system_settings WHERE id=1 FOR UPDATE')
    db.execute("DELETE FROM registration_codes WHERE created<now()-interval '10 minutes'")
    if db.execute('SELECT 1 FROM players WHERE email=%s',(email,)).fetchone():raise Problem('该邮箱已注册，请直接登录。')
    if db.execute("SELECT 1 FROM registration_codes WHERE address=%s AND created>now()-interval '60 seconds'",(email,)).fetchone():raise Problem('请稍后再发，每分钟限一次。')
    if db.execute('SELECT count(*) FROM registration_codes').fetchone()[0]>=30:raise Problem('请求过于频繁，请稍后再试。')
    code=f'{secrets.randbelow(1000000):06d}'
    deliver(configuration(db,{},protect),email,'点将台 · 注册验证码',f'你的注册验证码为 {code}，10 分钟内有效。若不是你本人操作，请忽略此邮件。',protect)
    record(db,email,code)

def consume(db,email,code):
    if not isinstance(code,str) or not code.strip():return False
    row=db.execute("UPDATE registration_codes SET tries=tries+1 WHERE address=%s AND tries<5 AND created>now()-interval '10 minutes' RETURNING digest",(email,)).fetchone()
    if not row or not secrets.compare_digest(bytes(row[0]),hashlib.sha256(code.strip().encode()).digest()):return False
    db.execute('DELETE FROM registration_codes WHERE address=%s',(email,));return True
