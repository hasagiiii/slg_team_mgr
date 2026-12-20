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
    if not db.execute('SELECT 1 FROM system_settings WHERE id=1').fetchone():
        email=os.environ.get('SLG_ADMIN_EMAIL')
        if not email:raise Problem('首次初始化请先设置 SLG_ADMIN_EMAIL 为管理员邮箱。')
        db.execute('INSERT INTO system_settings (id,admins) VALUES (1,%s) ON CONFLICT DO NOTHING',([address(email)],))
    db.execute('''CREATE TABLE IF NOT EXISTS registration_codes (
        address text PRIMARY KEY,digest bytea NOT NULL,created timestamptz NOT NULL DEFAULT now(),tries int NOT NULL DEFAULT 0)''')

def admin(db,who,lock=False):
    if not who:return False
    return bool(db.execute('SELECT 1 FROM players p,system_settings s WHERE p.id=%s AND p.email=ANY(s.admins)'+(' FOR UPDATE OF s' if lock else ''),(who[0],)).fetchone())

def read(db):
    row=db.execute('SELECT admins,host,port,transport,sender,smtp_user,credential IS NOT NULL FROM system_settings WHERE id=1').fetchone()
    return dict(zip(('admins','host','port','transport','sender','smtpUser','hasSecret'),row))

def save(db,who,data,protect):
    if not isinstance(data.get('admins'),list) or not 1<=len(data['admins'])<=50:raise Problem('请填写管理员邮箱。')
    admins=list(dict.fromkeys(address(x) for x in data['admins']))
    if who[1] not in admins and not db.execute('SELECT 1 FROM players WHERE email=ANY(%s)',(admins,)).fetchone():
        raise Problem('请至少保留一个已注册的管理员邮箱。')
    old=read(db);host=data['host'].strip().lower();user=data['smtpUser'].strip();sender=data['sender'].strip()
    port=data['port'];mode=data['transport'];pwd=data.get('password','')
    if type(port) is not int or not 1<=port<=65535 or mode not in ('SSL','STARTTLS'):raise Problem('请选择加密方式并填写正确的 SMTP 端口。')
    if host and (len(host)>253 or not re.fullmatch(r'[a-z0-9.-]+',host)):raise Problem('SMTP 主机只填写域名，不含协议或路径。')
    if sender:sender=address(sender)
    if len(user)>254 or not isinstance(pwd,str) or len(pwd)>1024:raise Problem('请检查发信账号和授权码。')
    changed=(host,port,mode,user)!=(old['host'],old['port'],old['transport'],old['smtpUser'])
    if host and (not sender or not user or (not pwd and (changed or not old['hasSecret']))):raise Problem('请填写发件邮箱、SMTP 用户名及授权码。更改服务器或账号需重新输入授权码。')
    if not host or pwd:
        db.execute('UPDATE system_settings SET credential=%s WHERE id=1',(protect(pwd.encode(),True) if host else None,))
    db.execute('UPDATE system_settings SET admins=%s,host=%s,port=%s,transport=%s,sender=%s,smtp_user=%s WHERE id=1',(admins,host,port,mode,sender,user))
    return {'message':'配置已保存。','isAdmin':who[1] in admins}

def send(db,to,subject,text,protect):
    host,port,mode,sender,user,credential=db.execute('SELECT host,port,transport,sender,smtp_user,credential FROM system_settings WHERE id=1').fetchone()
    if not host or not credential:raise Problem('发信服务尚未配置。首位管理员请使用本机初始化工具获取注册码。')
    msg=EmailMessage();msg['From']=sender;msg['To']=to;msg['Subject']=subject;msg.set_content(text)
    ctx=ssl.create_default_context()
    try:
        client=smtplib.SMTP_SSL(host,port,timeout=12,context=ctx) if mode=='SSL' else smtplib.SMTP(host,port,timeout=12)
        with client:
            if mode=='STARTTLS':client.starttls(context=ctx)
            client.login(user,protect(bytes(credential),False).decode());client.send_message(msg)
    except (OSError,smtplib.SMTPException,UnicodeError):raise Problem('邮件发送失败，请检查 SMTP 地址、端口、加密方式和授权码。') from None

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
    send(db,email,'点将台 · 注册验证码',f'你的注册验证码为 {code}，10 分钟内有效。若不是你本人操作，请忽略此邮件。',protect)
    record(db,email,code)

def consume(db,email,code):
    if not isinstance(code,str) or not code.strip():return False
    row=db.execute("UPDATE registration_codes SET tries=tries+1 WHERE address=%s AND tries<5 AND created>now()-interval '10 minutes' RETURNING digest",(email,)).fetchone()
    if not row or not secrets.compare_digest(bytes(row[0]),hashlib.sha256(code.strip().encode()).digest()):return False
    db.execute('DELETE FROM registration_codes WHERE address=%s',(email,));return True
