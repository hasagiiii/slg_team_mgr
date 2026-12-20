# 点将台 · SLG 队伍管理

本地武将、战法和宝物图鉴，支持个人编队、装备管理、对战演练和多队接战。演练结果是本地试算，不等同于游戏实际结算。

## Windows 本地运行

需要 Python 3.11、Node.js 18 或更新版本，以及可用的 PostgreSQL。当前启动脚本使用 WSL 发行版 `Ubuntu-26.04` 中已有的 Docker 容器 `lobe-postgres`，数据库须映射到本机 5432 端口。首次导入会创建专用数据库和角色；请先核对本机环境，不要对已有实例重复初始化。

在项目根目录用 PowerShell 执行，先将示例邮箱换成自己的管理员邮箱：

```powershell
python -m pip install "psycopg[binary]"
wsl.exe -d Ubuntu-26.04 -e docker start lobe-postgres
$env:SLG_ADMIN_EMAIL = 'admin@example.com'
python slg_local.py import
python slg_local.py serve
```

服务运行后，在另一个终端执行 `register-admin.cmd` 注册首位管理员。访问 <http://127.0.0.1:17891/>，登录后选择「对战演练」。后续可直接运行 `start-catalog.cmd`。已有实例从数据库读取管理员名单，无需重新设置邮箱。

本机数据库凭据使用 Windows 用户范围的 DPAPI 保护。不要提交 `.pg-local/`、临时目录或个人数据库备份。

## 单队 AI 咨询

管理员启用 AI 配将后，在「我的 → 配队列表」点击有武将上阵的队伍旁的「AI 咨询」。可选择配队思路、优化空间、克制谁或被谁克制，也可输入问题连续追问。Enter 发送，Shift + Enter 换行。

提问时会将本队配置、问题和最近三轮问答发送给已配置的 AI 服务。对话按队伍分开，仅在当前页面保留；调整阵容后会开启新对话。咨询不会改动配队，也不会生成配将历史。

## 导入个人数据

在「我的」点击「导入我的数据」，选择本页面「导出我的数据」生成的 JSON 文件。确认备份摘要后，会覆盖当前账号的武将池、宝物、配队、装备、默契、科技、养成、头像和配将历史；备份中包含的本机演练设置和对比副本也会恢复。账号密码、登录方式和系统设置不受影响。

导入前会校验文件版本、图鉴范围、装备、培养和配将历史；校验失败或未确认时不会改动现有数据。备份文件最大 32 MB，导入完成页面会重新载入恢复后的数据。

## 离线检查

```sh
node build.cjs --check-data
node check_drill_batch.cjs
python check_consult.py
python check_import.py
```
