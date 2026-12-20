"""Interactive administrator registration for the local Dianjiang installation."""
import argparse
import getpass
import hashlib
import sys
import warnings
from types import SimpleNamespace

import mail_config as mail
import slg_local as app


def check_admin(db, email, lock=False):
    row = db.execute('SELECT admins FROM system_settings WHERE id=1' +
                     (' FOR UPDATE' if lock else '')).fetchone()
    if not row or email not in row[0]:
        raise mail.Problem('该邮箱未列入系统配置的管理员名单。')
    if db.execute('SELECT 1 FROM players WHERE login=%s', (email,)).fetchone():
        raise mail.Problem('该邮箱已注册，请直接登录。已有账号和密码未更改。')
    return email == row[0][0] and not db.execute(
        'SELECT 1 FROM players WHERE email=ANY(%s)', (row[0],)).fetchone()


def register(db, email, password, code=None):
    first = check_admin(db, email, lock=True)
    if first:
        code = mail.bootstrap(db)
    elif not code:
        raise mail.Problem('需要邮箱验证码。请重新运行注册工具。')
    request = SimpleNamespace(path='/api/register', headers={})
    status, result, token = app.sign_in(db, request, {
        'email': email, 'password': password, 'code': code,
    })
    if status != 200:
        return result['message']
    # The shared web registration flow creates a browser session; the CLI needs none.
    db.execute('DELETE FROM player_sessions WHERE digest=%s',
               (hashlib.sha256(token.encode()).digest(),))
    return None


def main():
    parser = argparse.ArgumentParser(description='注册点将台系统配置中已列出的管理员邮箱。')
    parser.add_argument('email', nargs='?', help='管理员邮箱，省略时交互输入')
    args = parser.parse_args()
    if not sys.stdin.isatty():
        raise mail.Problem('请在交互式终端运行，密码不能通过管道传入。')
    warnings.simplefilter('error', getpass.GetPassWarning)
    with app.connect() as db:
        admins = db.execute('SELECT admins FROM system_settings WHERE id=1').fetchone()[0]
    default = admins[0]
    email = mail.address(args.email or input(f'管理员邮箱（回车使用 {default}）：').strip() or default)
    with app.connect() as db:
        first = check_admin(db, email)
    print('正在注册：', email)
    code = None
    if not first:
        code = input('输入已有邮箱验证码，或按回车发送新验证码：').strip()
        if not code:
            with app.connect() as db:
                mail.request_code(db, {'email': email}, app.protect)
            code = input('已发送，请输入 10 分钟内有效的邮箱验证码：').strip()
    password = getpass.getpass('设置登录密码（8～128 位，输入不显示）：')
    if not 8 <= len(password) <= 128:
        raise mail.Problem('密码长度应为 8～128 位。')
    if password != getpass.getpass('再次输入密码：'):
        raise mail.Problem('两次密码不一致，请重新运行。')
    with app.connect() as db:
        error = register(db, email, password, code)
    if error:
        raise mail.Problem(error)
    print(f'管理员 {email} 注册成功。请打开 {app.ORIGIN}/ 登录。')


if __name__ == '__main__':
    try:
        main()
    except mail.Problem as exc:
        sys.exit(str(exc))
    except (KeyboardInterrupt, EOFError, getpass.GetPassWarning):
        sys.exit('输入已取消，未完成注册。')
    except (app.psycopg.Error, OSError):
        sys.exit('无法访问本机点将台数据库，请先启动点将台并使用配置数据库的 Windows 用户运行。')
