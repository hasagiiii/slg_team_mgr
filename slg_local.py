import base64, hashlib, json, mimetypes, os, re, secrets, subprocess, sys, urllib.request
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from threading import BoundedSemaphore

ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
PRIVATE=ROOT/'.pg-local'
PRIVATE.mkdir(exist_ok=True)
sys.path.insert(0,str(PRIVATE/'python'))
import psycopg
from psycopg.types.json import Jsonb
import team_ai
import ai_usage
import player_backup
import hero_kit
import guard_catalog
import squad_gear
import kit_scan
import stat_tech
import real_reports
from team_slots import TEAM_COUNT, TEAM_KEYS, empty_teams
DB='slg_team_mgr'
PORT=17892 if __name__=='__main__' and sys.argv[1:]==['serve','--alternate'] else 17891
HOST=f'127.0.0.1:{PORT}'
ORIGIN='http://'+HOST
KEY=PRIVATE/'app.dpapi'
ASSETS=ROOT/'apk-1.0.7.0'
ARMY=json.loads((ASSETS/'army-rules.json').read_bytes())
ARMY['statTech']=stat_tech.RULES
ARMY.update(team_ai.FORMATION_BOARDS)
SHAPE_MEDIA={}
for sid,ref in team_ai.ARMY_EYES.items():
    ARMY['shapes'][sid].update(icon=ref['icon'],defaultEyes=ref['order'])
    SHAPE_MEDIA[ref['icon']]=f"/media/formation-icons/{ref['icon']}.webp"
ARMY['teamBonus']=json.loads((ASSETS/'team-bonus'/'rules.json').read_bytes())
ARMY['treasureRules']=json.loads((ASSETS/'treasure-recommendations.json').read_bytes())
ARMY['treasureRules']['orangeLevels']=team_ai.TREASURE_ORANGE
ARMY['treasureRules']['purpleLevels']=team_ai.TREASURE_PURPLE
ARMY['treasureRules']['starBonuses']=team_ai.TREASURE_STAR_BONUSES
ARMY['treasureRules']['skillSteps']=team_ai.TREASURE_STEPS
TROOP_DATA=json.loads((ASSETS/'troops'/'index.json').read_bytes())['rows']
TROOP_IMAGES={}
for sid,row in TROOP_DATA.items():
    for field in ('art','icon','active'):
        name=row[field]
        TROOP_IMAGES[name]=f'/media/troops/{name}.webp'
    ARMY['troops'][sid].update(row)

def encode(data):return json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
def protect(raw,create):
    # Windows user scope; no database password in the source tree or browser.
    import ctypes as ct
    class Blob(ct.Structure):_fields_=[('size',ct.c_uint32),('ptr',ct.c_void_p)]
    buf=ct.create_string_buffer(raw);source=Blob(len(raw),ct.addressof(buf));out=Blob()
    crypt=ct.windll.crypt32
    call=crypt.CryptProtectData if create else crypt.CryptUnprotectData
    if not call(ct.byref(source),None,None,None,None,1,ct.byref(out)):raise ct.WinError()
    value=ct.string_at(out.ptr,out.size);ct.windll.kernel32.LocalFree(ct.c_void_p(out.ptr))
    return value

def secret(create=False):
    raw=secrets.token_hex(32).encode() if create else KEY.read_bytes()
    value=protect(raw,create)
    if create:
        with KEY.open('xb') as f:f.write(value)
        return raw.decode()
    return value.decode()

def provision():
    if KEY.exists():return
    pwd=secret(True)
    sql=f"""SET password_encryption='scram-sha-256';
    CREATE ROLE slg_team_mgr LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 10 PASSWORD '{pwd}';
    CREATE DATABASE slg_team_mgr OWNER slg_team_mgr ENCODING 'UTF8' TEMPLATE template0;
    REVOKE ALL ON DATABASE slg_team_mgr FROM PUBLIC;
    """
    cmd=['wsl.exe','-d','Ubuntu-26.04','-e','docker','exec','-i','lobe-postgres','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres']
    subprocess.run(cmd,input=sql.encode(),check=True)

slots=BoundedSemaphore(6)
@contextmanager
def connect():
    with slots,psycopg.connect(host='127.0.0.1',port=5432,user=DB,dbname=DB,password=secret(),connect_timeout=5,application_name='dianjiang',client_encoding='UTF8') as db:
        yield db

def seed():
    subprocess.run(['node','build.cjs'],check=True)
    data=json.loads(Path('.scratch/catalog-import.json').read_bytes())
    provision()
    with connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS roster (owner_id int PRIMARY KEY CHECK(owner_id=1), names jsonb NOT NULL)')
        db.execute("INSERT INTO roster VALUES (1,'[]') ON CONFLICT DO NOTHING")
        db.execute('CREATE TABLE IF NOT EXISTS catalog_meta (id int PRIMARY KEY, body jsonb NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS pictures (url text PRIMARY KEY, content bytea NOT NULL, digest text NOT NULL)')
        for table in ('heroes','tactics','treasures'):
            db.execute(f'CREATE TABLE IF NOT EXISTS {table} (id int PRIMARY KEY, name text NOT NULL, body jsonb NOT NULL)')
            rows=data.pop(table)
            db.execute(f'DELETE FROM {table}')
            with db.cursor().copy(f'COPY {table}(id,name,body) FROM STDIN') as cp:
                for row in rows:cp.write_row((row['id'],row['name'],Jsonb(row)))
        db.execute('INSERT INTO catalog_meta VALUES (1,%s) ON CONFLICT(id) DO UPDATE SET body=excluded.body',(Jsonb(data),))
        for url in data['media'].values():
            path=(ASSETS/url.removeprefix('/media/')).resolve()
            assert path.is_relative_to(ASSETS) and path.suffix=='.webp'
            raw=path.read_bytes()
            db.execute('INSERT INTO pictures VALUES (%s,%s,%s) ON CONFLICT(url) DO UPDATE SET content=excluded.content,digest=excluded.digest WHERE pictures.digest<>excluded.digest',(url,raw,hashlib.sha256(raw).hexdigest()))
        print('Database counts:',db.execute('SELECT (SELECT count(*) FROM heroes),(SELECT count(*) FROM tactics),(SELECT count(*) FROM treasures),count(*),sum(octet_length(content)) FROM pictures').fetchone())

def install_treasure_stars(db):
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS treasure_stars jsonb NOT NULL DEFAULT '{}'")

def migrate_pool(db):
    install_treasure_stars(db)
    db.execute("ALTER TABLE roster ADD COLUMN IF NOT EXISTS hero_levels jsonb NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS item_levels jsonb NOT NULL DEFAULT '{}'")
    levels=json.loads((ASSETS/'treasure-levels.json').read_bytes())
    db.execute('CREATE TABLE IF NOT EXISTS treasure_levels (id int PRIMARY KEY, levels jsonb NOT NULL)')
    for key,rows in levels.items():
        db.execute('INSERT INTO treasure_levels VALUES (%s,%s) ON CONFLICT(id) DO UPDATE SET levels=excluded.levels',(int(key),Jsonb(rows)))

def install_account_dates(db):
    # Existing accounts have no historical timestamps. Only default new registrations.
    db.execute('ALTER TABLE players ADD COLUMN IF NOT EXISTS registered_at timestamptz, ADD COLUMN IF NOT EXISTS last_login_at timestamptz')
    db.execute('ALTER TABLE players ALTER COLUMN registered_at SET DEFAULT now()')

def accounts(db):
    # Existing hero_levels are retained as a legacy migration source only.
    db.execute('''CREATE TABLE IF NOT EXISTS players (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, username text NOT NULL,
        login text UNIQUE NOT NULL, salt bytea NOT NULL, verifier bytea NOT NULL,
        names jsonb NOT NULL DEFAULT '[]', hero_levels jsonb NOT NULL DEFAULT '{}',
        item_levels jsonb NOT NULL DEFAULT '{}')''')
    db.execute('ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar_id int')
    install_account_dates(db)
    db.execute('ALTER TABLE players ADD COLUMN IF NOT EXISTS formations jsonb')
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS team_notes jsonb NOT NULL DEFAULT '{}'")
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS saved_foes jsonb NOT NULL DEFAULT '[]'")
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS temporary_teams jsonb NOT NULL DEFAULT '[]'")
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS equipment jsonb NOT NULL DEFAULT '{}'")
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS tactic_slots jsonb NOT NULL DEFAULT '{}'")
    hero_kit.install(db)
    guard_catalog.install(db)
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS tacit jsonb NOT NULL DEFAULT '{}'")
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS research jsonb NOT NULL DEFAULT '{}'")
    for name,url in SHAPE_MEDIA.items():
        raw=(ASSETS/'formation-icons'/f'{name}.webp').read_bytes()
        db.execute('INSERT INTO pictures(url,content,digest) VALUES (%s,%s,%s) ON CONFLICT(url) DO NOTHING',(url,raw,hashlib.sha256(raw).hexdigest()))
    for name,url in TROOP_IMAGES.items():
        raw=(ASSETS/'troops'/f'{name}.webp').read_bytes()
        db.execute('INSERT INTO pictures(url,content,digest) VALUES (%s,%s,%s) ON CONFLICT(url) DO NOTHING',(url,raw,hashlib.sha256(raw).hexdigest()))
    for i in range(1,5):
        url=f'/media/images/arm/{i}.webp'
        raw=(ASSETS/f'images/arm/{i}.webp').read_bytes()
        db.execute('INSERT INTO pictures(url,content,digest) VALUES (%s,%s,%s) ON CONFLICT(url) DO NOTHING',(url,raw,hashlib.sha256(raw).hexdigest()))
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS training jsonb NOT NULL DEFAULT '{}'")
    import mail_config
    mail_config.install(db)
    team_ai.install(db)
    ai_usage.install(db)
    db.execute('''CREATE TABLE IF NOT EXISTS player_sessions (
        digest bytea PRIMARY KEY, player bigint NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        expires timestamptz NOT NULL)''')

def session_key(req):
    from http.cookies import SimpleCookie
    cookie=SimpleCookie(req.headers.get('Cookie','')).get('djt_session')
    return hashlib.sha256(cookie.value.encode()).digest() if cookie else None

def current(db,req):
    key=session_key(req)
    if not key:return None
    return db.execute('SELECT id,username,avatar_id FROM player_sessions JOIN players ON player=id WHERE digest=%s AND expires>now()',(key,)).fetchone()

def registered_users(db,data):
    from mail_config import Problem
    query=data.get('query','');page=data.get('page',1);size=20
    if not isinstance(query,str) or len(query)>254 or '\x00' in query:raise Problem('请输入有效的邮箱、用户名或用户 ID。')
    if type(page) is not int or not 1<=page<=10**9:raise Problem('用户列表页码无效。')
    query=query.strip().lower()
    where=''' WHERE (strpos(lower(p.username),%s)>0 OR strpos(lower(p.email),%s)>0 OR p.id::text=%s)''' if query else ''
    args=(query,query,query) if query else ()
    total=db.execute('SELECT count(*) FROM players p'+where,args).fetchone()[0]
    pages=max(1,(total+size-1)//size);page=min(page,pages)
    rows=db.execute('''SELECT p.id,p.username,p.email,coalesce(p.email=ANY(s.admins),false),
        p.registered_at,p.last_login_at FROM players p JOIN system_settings s ON s.id=1'''+where+
        ' ORDER BY p.id DESC LIMIT %s OFFSET %s',args+(size,(page-1)*size)).fetchall()
    items=[dict(id=uid,username=name,email=email,isAdmin=admin,
                registeredAt=created.isoformat() if created else None,
                lastLoginAt=login.isoformat() if login else None)
           for uid,name,email,admin,created,login in rows]
    return dict(items=items,total=total,page=page,pages=pages)

def avatar_options(db):
    # Group by image content: several hero IDs use the same locked portrait.
    rows=db.execute('''SELECT h.id,p.digest FROM heroes h
        JOIN catalog_meta m ON m.id=1
        JOIN pictures p ON p.url=(m.body->'media'->>(h.body->>'face'))
        WHERE h.id=10014 OR h.body->>'isUnlock'='true'
        ORDER BY h.id''').fetchall()
    default=dict(rows)[10014]
    unique={}
    for hero,digest in rows:
        if digest!=default:unique.setdefault(digest,hero)
    return list(unique.values())

def sign_in(db,req,data):
    key=session_key(req)
    if req.path=='/api/logout':
        db.execute('DELETE FROM player_sessions WHERE digest=%s',(key,))
        return 200,{},''
    import mail_config as mail
    name=data.get('email',data.get('username'));password=data.get('password')
    if not isinstance(name,str) or not isinstance(password,str):raise ValueError()
    name=name.strip()
    if req.path=='/api/register' or '@' in name:
        name=mail.address(name)
    elif not re.fullmatch(r'[\w-]{2,24}',name):return 400,{'message':'请输入邮箱或旧用户名。'},None
    if not 8<=len(password)<=128:return 400,{'message':'密码长度应为 8～128 位。'},None
    login=name.casefold()
    row=db.execute('SELECT id,salt,verifier FROM players WHERE login=%s',(login,)).fetchone()
    salt=bytes(row[1]) if row else secrets.token_bytes(16)
    check=hashlib.pbkdf2_hmac('sha256',password.encode(),salt,600000)
    if req.path=='/api/register':
        if not mail.consume(db,login,data.get('code')):return 400,{'message':'验证码无效或已过期，请重新获取。'},None
        created=db.execute('INSERT INTO players(username,login,salt,verifier,email) VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id',(name,login,salt,check,login)).fetchone()
        if not created:return 409,{'message':'邮箱已注册，请直接登录。'},None
        uid=created[0]
    elif row and secrets.compare_digest(check,bytes(row[2])):uid=row[0]
    else:return 401,{'message':'账号或密码不正确。'},None
    token=secrets.token_urlsafe(32)
    db.execute('UPDATE players SET last_login_at=now() WHERE id=%s',(uid,))
    db.execute('DELETE FROM player_sessions WHERE digest=%s OR expires<=now()',(key,))
    db.execute("INSERT INTO player_sessions VALUES (%s,%s,now()+interval '7 days')",(hashlib.sha256(token.encode()).digest(),uid))
    return 200,{},token

def available_pool(db,pool):
    # Filter at the read boundary so existing levels survive later collection edits.
    allowed={str(i) for i, in db.execute("SELECT id FROM heroes WHERE body->>'isUnlock'='true'")}
    return {**pool,'heroes':{i:n for i,n in pool['heroes'].items() if i in allowed}}

def check_stones(team):
    from mail_config import Problem
    board=ARMY['boards'][str(team.get('shape') or 15501)]
    occupied=set()
    if 'cells' in team:
        cells=team['cells']
        if not isinstance(cells,list) or len(cells)!=3 or any(
                type(p) is not int or not 0<=p<72 or board['matrix'][p//9][p%9]=='0' for p in cells) or len(set(cells))!=3:
            raise Problem('三个队位必须分别放在当前阵型的不同格子上。')
        occupied={divmod(p,9) for p in cells}
    stones=team.get('stones',{})
    if not isinstance(stones,dict) or len(stones)>len(board['stones']):raise Problem('阵石配置不正确。')
    for sid,anchor in stones.items():
        if sid not in {str(k) for k in board['stones']} or type(anchor) is not int or not 0<=anchor<72:raise Problem('阵石不属于当前阵型或已越界。')
        y,x=divmod(anchor,9)
        for dy,dx in ARMY['pieces'][sid]['cells']:
            r,c=y+dy,x+dx
            if not (0<=r<8 and 0<=c<9 and board['matrix'][r][c]=='1') or (r,c) in occupied:
                raise Problem('阵石不能越界、重叠或覆盖阵眼和武将。')
            occupied.add((r,c))

def assign_levels(pool):
    from mail_config import Problem
    teams=pool['teams'];seen=set()
    # Both stored formations and older player backups have exactly five slots.
    if isinstance(teams,list) and len(teams)==5:
        teams.extend(empty_teams(TEAM_COUNT-len(teams)))
    if not isinstance(teams,list) or len(teams)!=TEAM_COUNT:raise Problem(f'需要 {TEAM_COUNT} 个队伍位置。')
    for i in pool['heroes']:pool['heroes'][i]=1
    for team in teams:
        if not isinstance(team,dict) or not {'level','members'}<=team.keys() or team.keys()-{'level','members','troop','shape','positions','cells','stones'}:raise Problem('队伍信息不完整。')
        order=team.get('positions',[0,1,2])
        if not isinstance(order,list) or any(type(n) is not int for n in order) or sorted(order)!=[0,1,2]:
            raise Problem('三个阵眼必须各对应一个不同的队伍位置。')
        for field,group in (('troop','troops'),('shape','shapes')):
            v=team.get(field,0)
            if type(v) is not int or (v and str(v) not in ARMY[group]):raise Problem('兵种或阵型无效。')
        check_stones(team)
        lv=team['level'];members=team['members']
        if type(lv) is not int or not 1<=lv<=50:raise Problem('队伍等级应为 1～50。')
        if not isinstance(members,list) or len(members)>3:raise Problem('每队最多三名武将。')
        for i in members:
            if i is None:continue  # Keep the exact position of empty slots.
            if type(i) is not int or str(i) not in pool['heroes'] or i in seen:raise Problem('仅可选择池内武将，每人只能加入一个队伍。')
            seen.add(i);pool['heroes'][str(i)]=lv

def personal(db,uid,lock=False):
    names,heroes,items,training,teams=db.execute('SELECT names,hero_levels,item_levels,training,formations FROM players WHERE id=%s'+(' FOR UPDATE' if lock else ''),(uid,)).fetchone()
    ids={str(i):name for i,name in db.execute('SELECT id,name FROM heroes')}
    if teams is None:
        peak=training.get('peak') or max(heroes.values(),default=1)
        teams=empty_teams()
        teams[0]['level']=peak
    training.pop('peak',None)
    research,equipment,notes,stars=db.execute('SELECT research,equipment,team_notes,treasure_stars FROM players WHERE id=%s',(uid,)).fetchone()
    tacit,slots,kit,library=db.execute('SELECT tacit,tactic_slots,hero_kit,kit_library FROM players WHERE id=%s',(uid,)).fetchone()
    research.pop('prosperity',None)
    pool={'heroes':{i:1 for i,name in ids.items() if name in names},'items':items,'training':training,'teams':teams,'research':research,'equipment':equipment,'teamNotes':notes,'tacit':tacit}
    pool['tacticSlots']=slots
    # Older clients also stored h<heroId> entries. Only free treasures have stars.
    pool['treasureStars']={k:v for k,v in stars.items() if k.startswith('i') and k[1:] in items}
    # Store promotion and stars atomically in the existing JSON column. Missing q means base quality.
    pool['treasureQuality']={k[1:]:v for k,v in stars.items() if k.startswith('q') and k[1:] in items and type(v) is int and k[1:] in team_ai.TREASURE_UPGRADES.get(v,{})}
    pool['heroKit']=kit
    pool['kitLibrary']=library or {}
    assign_levels(pool)
    return pool,ids

def strip_legacy_kit_progress(piece):
    if piece is not None:
        piece.pop('level',None)
        piece.pop('stars',None)

def read_foes(db,uid,lock=False):
    rows=db.execute('SELECT saved_foes FROM players WHERE id=%s'+(' FOR UPDATE' if lock else ''),(uid,)).fetchone()[0]
    for row in rows:
        if not row.get('enemy'):continue
        config=row['enemy']['config']
        for kit in (config.get('customKits',{}),*config.get('heroKit',{}).values()):
            for piece in kit.values():strip_legacy_kit_progress(piece)
    return rows

def check_foe_team(team,base,allowed,limits):
    # Drill copies use the full catalog, not the account's current collection.
    from player_backup import require,integer
    require(isinstance(team,dict) and isinstance(team.get('config'),dict),'缺少敌队配置。')
    config=team['config']
    require(isinstance(team.get('members'),list) and len(team['members'])==3 and any(team['members']),'敌队需要至少一名武将。')
    formation={k:v for k,v in team.items() if k!='config'}
    pool={'heroes':dict.fromkeys(base,1),'teams':[formation]+empty_teams(TEAM_COUNT-1)}
    assign_levels(pool)
    fields={'training','equipment','items','treasureQuality','treasureStars','tacticSlots','heroKit','kitKeys','research','familiarity','customKits'}
    require(config.keys()<=fields|{'peak','otherPeak','copied','prefix'} and integer(config.get('peak'),1,50) and
            integer(config.get('otherPeak',1),1,50) and type(config.get('copied',False)) is bool,'敌队等级或配置有误。')
    config.pop('prefix',None)  # UI-only field, regenerated when the deck is shown.
    for key in fields:
        require(isinstance(config.setdefault(key,{}),dict),'敌队配置格式有误。')
    rules=ARMY['treasureRules']['items']
    # The editor can explicitly select base quality, personal collections omit it.
    quality={k:q for k,q in config['treasureQuality'].items() if type(q) is not int or q!=rules.get(k,{}).get('quality')}
    pool.update({k:config[k] for k in ['training','equipment','items','treasureStars','tacticSlots','research']})
    pool.update(treasureQuality=quality,tacit={'0':config['familiarity']},kitLibrary={},heroKit={})
    # Legacy drill slots may be the only record of a treasure in this squad.
    check_equipment(pool,base,foe_limits=limits)
    player_backup.check_collection(pool,base,limits,allowed,rules)
    pool['teams'][1]['level']=config['peak']
    validate_training(pool,base,pool['training'])
    check_foe_kits(config,base)

def check_foe_kits(config,base):
    from player_backup import require
    def check_piece(piece,kind=None):
        require(isinstance(piece,dict),'敌队装备配置有误。')
        item=hero_kit.CATALOG['items'].get(str(piece.get('id')))
        require(item and (kind is None or item['kind']==kind),'敌队装备与槽位不匹配。')
        strip_legacy_kit_progress(piece)
        hero_kit.checked({item['kind']:piece})
    def kit_key(key):return isinstance(key,str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}',key)
    for key,slots in config['kitKeys'].items():
        require(key in base and isinstance(slots,dict) and slots.keys()<={'weapon','mount'} and
                all(k in (None,'') or kit_key(k) for k in slots.values()),'敌队装备槽位有误。')
    library=config['customKits'];used=set()
    for key,piece in library.items():
        require(kit_key(key),'自定义装备无效。')
        check_piece(piece)
    for owner,kit in config['heroKit'].items():
        require(owner in base and isinstance(kit,dict) and kit.keys()<={'weapon','mount'},'敌队装备配置有误。')
        for kind,piece in kit.items():
            if piece is None:continue
            check_piece(piece,kind)
            # Old copies only stored worn pieces. Keep them in the squad after unequipping.
            slots=config['kitKeys'].setdefault(owner,{})
            key=slots[kind]=slots.get(kind) or f'foe-{owner}-{kind}'
            require(key not in used and library.get(key,piece)==piece,'敌队装备重复穿戴或与本队装备库不一致。')
            used.add(key);library[key]=piece

def check_foes(db,foes):
    from player_backup import require,integer
    require(isinstance(foes,list) and len(foes)<=500,'敌队列表格式有误或超过 500 队。')
    names=set();guards={};base=None
    for row in foes:
        require(isinstance(row,dict) and isinstance(row.get('name'),str),'敌队名称无效。')
        name=row['name']=row['name'].strip()
        require(0<len(name)<=40 and '\0' not in name and name not in names,'敌队名称须为 1～40 字且不能重复。')
        names.add(name)
        require(integer(row.get('morale'),0,100),'战意应为 0～100。')
        if 'npc' in row:
            require(set(row)=={'name','morale','npc','npcSpeed'} and type(row['npcSpeed']) is bool and isinstance(row['npc'],dict),'NPC 配置无效。')
            # Reconstruct read-only guards; never render stats or markup supplied by a file.
            key=row['npc'].get('id')
            require(integer(key,1,2147483647),'NPC 编号无效。')
            if key not in guards:
                team=db.execute('SELECT body FROM npc_teams WHERE id=%s',(key,)).fetchone()
                require(team,'当前 NPC 库中没有该敌队。')
                members=team[0]['members']
                units=dict(db.execute('SELECT id,body FROM npc_units WHERE id=ANY(%s)',([m['npcId'] for m in members],)))
                guards[key]=dict(team[0],units=[dict(units[m['npcId']],slot=m['slot']) for m in members])
            # Only non-land squads can carry player-selected bonus levels. Never
            # mutate the catalog record shared by other snapshots of this NPC.
            levels=row['npc'].get('research',{})
            row['npc']=dict(guards[key])
            if not row['npc'].get('land'):
                player_backup.check_research(levels)
                if levels:row['npc']['research']=levels
        else:
            require(set(row)=={'name','morale','enemy','hp'} and isinstance(row['hp'],list) and len(row['hp'])==3 and
                    all(integer(n,1,50000) for n in row['hp']),'请检查敌队配置及三名武将的兵力。')
            if base is None:base,allowed,limits=collection_rules(db)
            check_foe_team(row['enemy'],base,allowed,limits)
    return foes

def store_foes(db,uid,rows):
    player_backup.require(len(rows)<=500 and len(encode(rows))<=4*1024*1024,'敌队库最多保存 500 队、4 MB 数据。')
    db.execute('UPDATE players SET saved_foes=%s WHERE id=%s',(Jsonb(rows),uid))

def merge_legacy_foes(rows,legacy):
    # Retrying a migration after a lost response must not create more copies.
    by_name={r['name']:r for r in rows}
    for row in legacy:
        original=row['name'];n=1
        while row['name'] in by_name and by_name[row['name']]!=row:
            n+=1;suffix=f' ({n})';row['name']=original[:40-len(suffix)]+suffix
        by_name[row['name']]=row
    return list(by_name.values())

def read_temporary(db,uid,lock=False):
    return db.execute('SELECT temporary_teams FROM players WHERE id=%s'+(' FOR UPDATE' if lock else ''),(uid,)).fetchone()[0]

def store_temporary(db,uid,rows):
    player_backup.require(len(rows)<=500 and len(encode(rows))<=4*1024*1024,'临时配队库最多保存 500 队、4 MB 数据。')
    db.execute('UPDATE players SET temporary_teams=%s WHERE id=%s',(Jsonb(rows),uid))

def manage_temporary(db,uid,data):
    from mail_config import Problem
    action=data.get('action')
    if action=='list':return {'temporaryTeams':read_temporary(db,uid)}
    rows=read_temporary(db,uid,True)
    taken={r['name'] for r in rows}
    if action=='add':
        incoming=data.get('teams')
        player_backup.require(isinstance(incoming,list) and 1<=len(incoming)<=12,'请选择需要入库的队伍。')
        for row in incoming:
            player_backup.require(isinstance(row,dict) and isinstance(row.get('name'),str) and row['name'].strip(),'请填写队伍名称。')
            base=row['name'].strip()[:40].rstrip();name=base;n=2
            while name in taken:
                suffix=f' ({n})';name=base[:40-len(suffix)].rstrip()+suffix;n+=1
            row['name']=name;taken.add(name)
        rows=check_foes(db,incoming)+rows
    elif action in ('update','delete'):
        name=data.get('name')
        if not isinstance(name,str) or name not in taken:raise Problem('该临时队伍已不存在，请重新打开配队库。')
        index=next(i for i,row in enumerate(rows) if row['name']==name)
        if action=='delete':rows.pop(index)
        else:
            if 'expected' in data and data['expected']!=rows[index]:
                raise Problem('临时队伍已变更，请重新打开战报后再保存。')
            updated,=check_foes(db,[data.get('team')])
            if updated['name'] in taken-{name}:raise Problem('临时库中已有同名队伍，请换个名称。')
            rows[index]=updated
    else:raise Problem('不支持的临时配队操作。')
    store_temporary(db,uid,rows)
    return {'temporaryTeams':rows}

def manage_foes(db,uid,data):
    if data.get('library')=='temporary':return manage_temporary(db,uid,data)
    if 'library' in data:raise ValueError()
    action=data.get('action')
    if action=='list':return {'savedFoes':read_foes(db,uid)}
    if action=='delete':
        current_rows=read_foes(db,uid,True)
        rows=[r for r in current_rows if r['name']!=data['name']]
    elif action in ('merge','migrate'):
        incoming=check_foes(db,data['savedFoes'])
        player_backup.require(incoming,'没有可导入的敌队。')
        current_rows=read_foes(db,uid,True)
        if action=='migrate':rows=merge_legacy_foes(current_rows,incoming)
        else:
            names={r['name'] for r in incoming}
            conflicts=names.intersection(r['name'] for r in current_rows)
            player_backup.require(conflicts<=set(data.get('overwrite',[])),'数据库中有同名敌队，请刷新后确认覆盖。')
            rows=incoming+[r for r in current_rows if r['name'] not in names]
    else:raise ValueError()
    store_foes(db,uid,rows)
    return {'savedFoes':rows}

def export_player(db,player):
    # Only gameplay data for the authenticated player. Never serialize the account row.
    uid,_,avatar=player
    pool,heroes=personal(db,uid)
    # Match the catalog/UI: legacy rows may still name heroes hidden from this build.
    pool=available_pool(db,pool)
    plans=db.execute('''SELECT id,title,created,body FROM squad_plans
                        WHERE player=%s ORDER BY id DESC''',(uid,))
    return {
        'avatarId':avatar,
        'savedRoster':[heroes[i] for i in pool['heroes']],
        'personalPool':pool,
        'savedFoes':read_foes(db,uid),
        'temporaryTeams':read_temporary(db,uid),
        'plans':[{'id':i,'title':title,'created':created.isoformat(),'body':body}
                 for i,title,created,body in plans],
    }

def collection_rules(db):
    base={};allowed={}
    for i,name,h in db.execute("SELECT id,name,body FROM heroes WHERE body->>'isUnlock'='true'"):
        base[str(i)]=(h['byQuality'][0]['quality'],name)
        allowed[str(i)]=set(h['exclusive']+h['common'])
    limits={str(i):n for i,n in db.execute('SELECT id,jsonb_array_length(levels) FROM treasure_levels')}
    return base,allowed,limits

def import_player(db,uid,data):
    from player_backup import require
    pool=player_backup.check_file(data)
    avatar=data['avatarId']
    require(avatar is None or type(avatar) is int and avatar in avatar_options(db),'备份中的头像当前不可用。')
    base,allowed,limits=collection_rules(db)
    names_by_id={str(i):name for i,name in db.execute('SELECT id,name FROM heroes')}
    player_backup.drop_unavailable_heroes(pool,data['savedRoster'],base,names_by_id)
    player_backup.check_collection(pool,base,limits,allowed,ARMY['treasureRules']['items'])
    require(sorted(data['savedRoster'])==sorted(base[i][1] for i in pool['heroes']),'备份中的武将名单与武将池不一致。')
    levels=pool['heroes'].copy()
    assign_levels(pool)
    require(levels==pool['heroes'],'备份中的武将等级与队伍不一致。')
    # A benched hero may legitimately retain points allocated before leaving a team.
    validate_training(pool,base,pool['training'])
    check_equipment(pool,base)
    player_backup.check_history(db,data['plans'],pool['teamNotes'],base,limits)
    browser=data.get('browser');drill=browser.get('drill') if isinstance(browser,dict) else None
    legacy=drill.get('savedFoes') if isinstance(drill,dict) else None
    if 'savedFoes' in data or legacy:
        rows=check_foes(db,data['savedFoes']) if 'savedFoes' in data else read_foes(db,uid,True)
        if legacy:rows=merge_legacy_foes(rows,check_foes(db,legacy))
        store_foes(db,uid,rows)
    if 'temporaryTeams' in data:store_temporary(db,uid,check_foes(db,data['temporaryTeams']))
    player_backup.replace_player(db,uid,data)
    return {'imported':True,'foesRestored':True}

def validate_training(pool,base,previous):
    from mail_config import Problem
    training=pool['training'];peak=max(t['level'] for t in pool['teams'])
    deployed={str(i) for team in pool['teams'] for i in team['members'] if i is not None}
    for i,build in training.items():
        if i=='peak':continue
        if i not in pool['heroes'] or i not in base or not isinstance(build,dict) or set(build)-{'innateLevel'}!={'tier','stars','points'}:raise Problem('请先选择已拥有的武将。')
        innate=build.get('innateLevel',10)
        if type(innate) is not int or not 1<=innate<=10:raise Problem('专属宝物等级应为 1～10。')
        q=build['tier'];s=build['stars'];p=build['points'];start,name=base[i]
        if type(q) is not int or not start<=q<=4 or type(s) is not int or not 0<=s<=q+1:raise Problem('品质或星级超出武将上限。')
        if not isinstance(p,list) or len(p)!=4 or any(type(n) is not int or n<0 for n in p):raise Problem('四维加点须为非负整数。')
        if i not in deployed:
            if any(p) and p!=previous.get(i,{}).get('points'):
                raise Problem('武将入队后才能分配属性点。')
            continue
        budget=10*(peak//10+s+sum(t+2 for t in range(start,q)))
        if sum(p)>budget:raise Problem(f'{name} 的加点超出 {sum(p)-budget} 点，请先收回对应点数或设置最高队伍等级。')

def check_equipment(pool,base,*,foe_limits=None):
    from mail_config import Problem
    used=set()
    for hero,pair in list(pool['equipment'].items()):
        if hero not in pool['heroes'] or hero not in base:raise Problem('敌队武将不可用。' if foe_limits is not None else '请先将武将加入个人武将池。')
        if not isinstance(pair,list) or len(pair)!=2:raise Problem('每名武将有两个自由宝物槽。')
        for slot,item in enumerate(pair):
            if item is None:continue
            if foe_limits is not None:
                if type(item) is int and item==0:
                    pair[slot]=None;continue
                if type(item) is not int or str(item) not in foe_limits:raise Problem('敌队宝物不在当前图鉴中。')
                pool['items'].setdefault(str(item),foe_limits[str(item)])
            elif type(item) is not int or str(item) not in pool['items']:raise Problem('只能佩戴个人宝物库内的宝物。')
            if item in used:raise Problem('同一件宝物只能佩戴一次，请刷新后重新选择。')
            used.add(item)
        if pair==[None,None]:del pool['equipment'][hero]

def apply_squad(db,uid,data):
    from mail_config import Problem
    from copy import deepcopy
    source,target=data.get('source'),data.get('target')
    if any(type(i) is not int or i not in range(TEAM_COUNT) for i in (source,target)):raise Problem('请选择有效的推荐队和目标队伍。')
    pool,names=personal(db,uid,True)
    plan=team_ai.manage(db,uid,dict(action='get',id=data.get('id')))
    if source>=len(plan['teams']):raise Problem('找不到对应的推荐队。')
    rec=plan['teams'][source];rows=rec['members'];ids=[r['hero'] for r in rows]
    if len(ids)!=3 or len(set(ids))!=3:raise Problem('该历史方案的队伍不完整。')
    if any(str(i) not in pool['heroes'] for i in ids):raise Problem('有武将已不在个人武将池，请先添加。')
    pairs={str(r['hero']):r['items'] for r in rows}
    taken={i for pair in pairs.values() for i in pair}
    if any(str(i) not in pool['items'] for i in taken):raise Problem('有宝物已不在个人宝物库，请先添加。')
    teams=deepcopy(pool['teams']);old=teams[target];warnings=[]
    if plan.get('excludeDeployed'):
        deployed,items,kits=team_ai.deployed_resources(pool)
        if any(old['members']):raise Problem('已排除在队资源，请选择空队保存。')
        if deployed.intersection(map(str,ids)):raise Problem('方案中的武将已入队，请重新生成。')
        if items.intersection(map(str,taken)):raise Problem('方案中的宝物已被在队武将佩戴，请重新生成。')
        if any(ref['key'] in kits for row in rows for ref in row.get('kit',{}).values() if ref):
            raise Problem('方案中的战具或坐骑已被在队武将佩戴，请重新生成。')
    if any(old['members']):warnings.append('替换原队：'+'、'.join(names[str(i)] for i in old['members'] if i))
    for j,team in enumerate(teams):
        if j==target:continue
        moved=[i for i in team['members'] if i in ids]
        if moved:
            warnings.append(f'从第 {j+1} 队调入：'+'、'.join(names[str(i)] for i in moved))
            team['members']=[None if i in ids else i for i in team['members']]
    shape=next((int(k) for k,v in ARMY['shapes'].items() if v['name']==rec.get('shape')),old.get('shape') or 15501)
    troop=next((int(k) for k,v in ARMY['troops'].items() if v['name']==rec.get('troop')),old.get('troop',0))
    team={'level':old['level'],'members':ids,'shape':shape,'troop':troop}
    if shape==(old.get('shape') or 15501) and old.get('stones'):team['stones']=old['stones']
    eye_ids=ARMY['shapes'][str(shape)]['defaultEyes']
    eyes=[('左前','中前','右前','左后','中后','右后')[i-1] for i in eye_ids]
    if all(r.get('eye') in eyes for r in rows):team['positions']=[eyes.index(r['eye']) for r in rows]
    elif rec.get('cells') is not None:
        team['cells']=rec['cells']
        team['positions']=rec.get('positions',[0,1,2])
    elif not rec.get('shape'):
        if 'cells' in old:team['cells']=old['cells']
        team['positions']=old.get('positions',[0,1,2]);warnings.append('旧方案无阵型数据，沿用目标队伍阵型与兵种。')
    teams[target]=team
    gear=deepcopy(pool['equipment']);item_names=dict(db.execute('SELECT id,name FROM treasures'))
    for hero,pair in list(gear.items()):
        if hero in pairs:continue
        moved=[i for i in pair if i in taken]
        if moved:
            warnings.append('从'+names[hero]+'调入：'+'、'.join(item_names[i] for i in moved))
            gear[hero]=[None if i in taken else i for i in pair]
    gear.update(pairs)
    pool.update(teams=teams,equipment=gear)
    squad_gear.apply(pool,rows,names,warnings)
    assign_levels(pool)
    base={str(i):(q,name) for i,q,name in db.execute("SELECT id,(body->'byQuality'->0->>'quality')::int,name FROM heroes WHERE body->>'isUnlock'='true'")}
    check_equipment(pool,base)
    if any(str(i) not in base for i in ids):raise Problem('该队包含当前不可用武将。')
    note={'id':data['id'],'source':source,'team':rec,'cap':plan['cap'],'preference':plan.get('preference',''),'elite':plan.get('elite',True),
          'levels':{str(i):plan['levels'][str(i)] for i in taken},'formation':team,'equipment':pairs,'excludeDeployed':plan.get('excludeDeployed',False)}
    pool['teamNotes'][str(target)]=note
    if data.get('action')=='preview':return {'warnings':warnings,'level':team['level'],'heroes':[names[str(i)] for i in ids]}
    db.execute('UPDATE players SET formations=%s,equipment=%s,team_notes=%s,kit_library=%s,hero_kit=%s WHERE id=%s',(Jsonb(teams),Jsonb(gear),Jsonb(pool['teamNotes']),Jsonb(pool['kitLibrary']),Jsonb(pool['heroKit']),uid))
    return available_pool(db,pool)

def save_report_personal(db,uid,data):
    """Check all originals under a single player lock before applying any changes."""
    from mail_config import Problem
    index=data['index'];changes=data['changes'];expected=data['expected']
    kinds=('teams','training','research','items','treasureQuality','treasureStars')
    if (type(index) is not int or index not in range(TEAM_COUNT) or not isinstance(changes,dict)
            or not changes or not isinstance(expected,dict) or changes.keys()!=expected.keys()
            or changes.keys()-set(kinds)):raise ValueError()
    pool,_=personal(db,uid,True)
    team=pool['teams'][index]
    conflict='个人配队已变化，请刷新后重新选择或改存临时库。'
    if team!=data['team']:raise Problem(conflict)
    heroes={str(h) for h in team['members'] if h is not None}
    if not heroes:raise Problem(conflict)
    items={str(v) for h in heroes for v in pool['equipment'].get(h,[]) if v is not None}
    allowed={'teams':{str(index)},'training':heroes,'items':items,'treasureQuality':items,
             'treasureStars':{'i'+i for i in items}}
    for kind,fields in changes.items():
        if (not isinstance(fields,dict) or not fields or not isinstance(expected[kind],dict)
                or fields.keys()!=expected[kind].keys()):raise ValueError()
        if kind in allowed and fields.keys()-allowed[kind]:raise Problem(conflict)
        for key,value in fields.items():
            original=team if kind=='teams' else pool[kind].get(key)
            if original!=expected[kind][key]:raise Problem(conflict)
            if value is None:raise ValueError()
            if kind=='teams' and (value['level']!=team['level'] or sorted(i for i in value['members'] if i is not None)
                                  !=sorted(i for i in team['members'] if i is not None)):raise Problem(conflict)
    # change_pool reuses the same psycopg transaction. A validation error in any
    # group aborts the whole request, including already applied groups.
    with db.transaction():
        for kind in kinds:
            if kind in changes:result=change_pool(db,dict(kind=kind,changes=changes[kind]),uid)
    return result

def change_pool(db,data,uid):
    if isinstance(data,dict) and data.get('kind')=='reportPersonal':return save_report_personal(db,uid,data)
    pool,ids=personal(db,uid,True)
    previous=pool['training'].copy()
    if not isinstance(data,dict) or data.get('kind') not in ('heroes','items','training','teams','research','equipment','tacit','tacticSlots','heroKit','kitLibrary','treasureStars','treasureQuality'):raise ValueError()
    kind=data['kind'];changes=data.get('changes')
    if not isinstance(changes,dict) or not changes:raise ValueError()
    base={str(i):(q,name) for i,q,name in db.execute("SELECT id,(body->'byQuality'->0->>'quality')::int,name FROM heroes WHERE body->>'isUnlock'='true'")}
    limits={i:1 for i in base} if kind=='heroes' else {str(i):n for i,n in db.execute('SELECT id,jsonb_array_length(levels) FROM treasure_levels')}
    if kind=='kitLibrary':
        hero_kit.update_library(pool,changes,base)
        db.execute('UPDATE players SET kit_library=%s,hero_kit=%s WHERE id=%s',(Jsonb(pool['kitLibrary']),Jsonb(pool['heroKit']),uid))
        return available_pool(db,pool)
    for i,n in changes.items():
        if kind=='treasureQuality':
            from mail_config import Problem
            if i not in pool['items'] or i not in team_ai.TREASURE_ORANGE or type(n) is not int:
                raise Problem('仅可为已收藏的可进阶宝物切换品质。')
            initial=ARMY['treasureRules']['items'][i]['quality']
            if n!=initial and i not in team_ai.TREASURE_UPGRADES.get(n,{}):
                raise Problem('该宝物不支持所选品质。')
            if pool['treasureQuality'].get(i,initial)!=n:
                if n!=initial:pool['treasureQuality'][i]=n
                else:pool['treasureQuality'].pop(i,None)
                pool['treasureStars'].pop('i'+i,None)
            continue
        if kind=='treasureStars':
            from mail_config import Problem
            key=i[1:]
            if not i.startswith('i') or key not in pool['items']:raise Problem('仅已收藏的自由宝物可以设置星级。')
            quality=pool['treasureQuality'].get(key,ARMY['treasureRules']['items'][key]['quality'])
            if type(n) is not int or not 0<=n<=quality+1:raise Problem('宝物星级超出当前品质上限。')
            if n:pool['treasureStars'][i]=n
            else:pool['treasureStars'].pop(i,None)
            continue
        if kind=='heroKit':
            if i not in pool['heroes'] or i not in base:raise ValueError()
            if n is None or n=={}:pool['heroKit'].pop(i,None)
            else:pool['heroKit'][i]=hero_kit.checked(n)
            continue
        if kind=='tacticSlots':
            from mail_config import Problem
            if i not in pool['heroes'] or i not in base or not isinstance(n,list) or len(n)!=3:
                raise Problem('请选择已收藏武将的三个战法槽位。')
            hero=db.execute('SELECT body FROM heroes WHERE id=%s',(int(i),)).fetchone()[0]
            allowed=set(hero['exclusive']+hero['common'])
            chosen=[t for t in n if t is not None]
            if any(type(t) is not int or t not in allowed for t in chosen) or len(set(chosen))!=len(chosen):
                raise Problem('只能选择该武将可用且不重复的战法。')
            if chosen:pool['tacticSlots'][i]=n
            else:pool['tacticSlots'].pop(i,None)
            continue
        if kind=='tacit':
            from mail_config import Problem
            if i not in TEAM_KEYS or not isinstance(n,dict):raise ValueError()
            present={str(v) for v in pool['teams'][int(i)]['members'] if v is not None}
            if set(n)!=present:raise Problem('上阵名单已改变，请刷新后重新设置默契。')
            if any(type(v) is not int or not 0<=v<=100 for v in n.values()):raise Problem('默契必须为 0～100 的整数。')
            pool['tacit'].setdefault(i,{}).update(n)
            continue
        if kind=='equipment':
            if i not in pool['heroes'] or i not in base:raise ValueError()
            pool['equipment'][i]=n
            continue
        if kind=='research':
            if i not in ('1','2','3','4','totem魏','totem蜀','totem吴','totem群') and i not in stat_tech.RULES:raise ValueError()
            maximum=stat_tech.RULES[i]['maxLv'] if i in stat_tech.RULES else 10
            if type(n) is not int or not 0<=n<=maximum:raise ValueError()
            pool['research'][i]=n
            continue
        if kind=='teams':
            if i not in TEAM_KEYS:raise ValueError()
            pool['teams'][int(i)]=n
            continue
        if kind=='training':
            if i not in pool['heroes'] or i not in base:raise ValueError()
            if n is None:pool['training'].pop(i,None)
            else:pool['training'][i]=n
            continue
        if i not in limits:raise ValueError()
        if n is None:
            pool[kind].pop(i,None)
            if kind=='items':
                pool['treasureStars'].pop('i'+i,None)
                pool['treasureQuality'].pop(i,None)
                for hero,pair in pool['equipment'].items():
                    pool['equipment'][hero]=[None if str(item)==i else item for item in pair]
            if kind=='heroes':
                pool['tacticSlots'].pop(i,None)
                pool['heroKit'].pop(i,None)
                pool['equipment'].pop(i,None)
                pool['training'].pop(i,None)
                for team in pool['teams']:team['members']=[None if str(v)==i else v for v in team['members']]
        elif type(n) is int and 1<=n<=limits[i]:pool[kind][i]=n
        else:raise ValueError()
    assign_levels(pool)
    if any(str(i) not in base for t in pool['teams'] for i in t['members'] if i is not None):raise ValueError()
    validate_training(available_pool(db,pool),base,previous)
    if kind in ('treasureStars','treasureQuality','items'):
        progress={**pool['treasureStars'],**{'q'+k:v for k,v in pool['treasureQuality'].items()}}
        db.execute('UPDATE players SET treasure_stars=%s WHERE id=%s',(Jsonb(progress),uid))
        if kind!='items':return available_pool(db,pool)
    if kind in ('heroes','heroKit'):
        for owner in changes:
            if kind=='heroes' and changes[owner] is not None:continue
            pending=dict(pool['heroKit'].get(owner,{}))
            for entry in pool['kitLibrary'].values():
                if entry['owner']!=owner:continue
                piece=entry['piece'];slot=hero_kit.CATALOG['items'][str(piece['id'])]['kind']
                if pending.get(slot,{}).get('id')==piece['id']:entry['piece']=pending.pop(slot)
                else:entry['owner']=None
            for piece in pending.values():pool['kitLibrary'][secrets.token_hex(16)]={'owner':owner,'piece':piece}
        db.execute('UPDATE players SET hero_kit=%s,kit_library=%s WHERE id=%s',(Jsonb(pool['heroKit']),Jsonb(pool['kitLibrary']),uid))
        if kind=='heroKit':return available_pool(db,pool)
    if kind in ('heroes','tacticSlots'):
        db.execute('UPDATE players SET tactic_slots=%s WHERE id=%s',(Jsonb(pool['tacticSlots']),uid))
        if kind=='tacticSlots':return available_pool(db,pool)
    if kind=='tacit':
        db.execute('UPDATE players SET tacit=%s WHERE id=%s',(Jsonb(pool['tacit']),uid))
        return available_pool(db,pool)
    if kind in ('heroes','items','equipment'):
        check_equipment(pool,base)
        db.execute('UPDATE players SET equipment=%s WHERE id=%s',(Jsonb(pool['equipment']),uid))
    if kind=='research':db.execute('UPDATE players SET research=%s WHERE id=%s',(Jsonb(pool['research']),uid))
    db.execute('UPDATE players SET names=%s,formations=%s,item_levels=%s,training=%s WHERE id=%s',(Jsonb([ids[i] for i in pool['heroes']]),Jsonb(pool['teams']),Jsonb(pool['items']),Jsonb(pool['training']),uid))
    return available_pool(db,pool)

def catalog(db,player):
    result=db.execute('SELECT body FROM catalog_meta WHERE id=1').fetchone()[0]
    result['armyRules']=ARMY
    result['personalTeamCount']=TEAM_COUNT
    result['realReportVersion']=5
    result['consultSkillsVersion']=7
    result['heroGear']=hero_kit.CATALOG
    result['media'].update(hero_kit.IMAGES)
    result['media'].update(TROOP_IMAGES)
    result['media'].update(SHAPE_MEDIA)
    for i in range(1,5):result['media'][f'gold{i}']=f'/media/images/arm/{i}.webp'
    for table in ('heroes','tactics','treasures'):
        result[table]=[r[0] for r in db.execute(f'SELECT body FROM {table} ORDER BY id')]
    result['defaultAvatarFace']=next(h['face'] for h in result['heroes'] if h['id']==10014)
    result['heroes']=[h for h in result['heroes'] if h['isUnlock']]
    result.update(playerName=None,isAdmin=False,personalPool={'heroes':{},'items':{}},savedRoster=[],avatarId=None,avatarOptions=[],foeArchiveVersion=2,formationCellsVersion=1)
    if player:
        import mail_config
        result['isAdmin']=mail_config.admin(db,player)
        result['playerName']=player[1]
        result['avatarOptions']=avatar_options(db)
        if player[2] in result['avatarOptions']:result['avatarId']=player[2]
        pool,ids=personal(db,player[0])
        result['personalPool']=available_pool(db,pool)
        result['savedRoster']=[ids[i] for i in result['personalPool']['heroes']]
    result['treasureLevels']=dict(db.execute('SELECT id,levels FROM treasure_levels'))
    return result

class Web(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,body,kind='application/json',cache='no-store',code=200,token=None):
        self.send_response(code);self.send_header('Content-Type',kind);self.send_header('Cache-Control',cache)
        if token is not None:self.send_header('Set-Cookie',f'djt_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={604800 if token else 0}')
        self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'")
        self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def do_GET(self):
        if self.headers.get('Host')!=HOST:return self.send_error(403)
        if self.path in ('/','/index.html'):
            template=Path('catalog.html').read_text(encoding='utf8')
            html=template.replace('<style>/* CATALOG CSS */</style>','<link rel="stylesheet" href="/catalog.css">')
            html=re.sub(r'<script>/\* RECORDS \*/.*?</script>','<script src="/local-catalog.js"></script>',html,flags=re.S)
            return self.reply(html.encode(),'text/html; charset=utf-8')
        if self.path=='/api/settings':
            import mail_config as mail
            with connect() as db:
                if not mail.admin(db,current(db,self)):return self.reply(encode({'message':'仅管理员可用。'}),code=403)
                ai={**team_ai.read(db),'keyPreview':team_ai.key_preview(db,protect)}
                return self.reply(encode({**mail.read(db),'ai':ai}))
        panel=re.fullmatch(r'/api/real-reports/([a-f0-9]{32})/panel-([a-z0-9-]{1,14})\.webp',self.path)
        if panel:
            with connect() as db:who=current(db,self)
            if not who:return self.send_error(401)
            image=real_reports.panel_image(who[0],panel[1],panel[2])
            if not image:return self.send_error(404)
            return self.reply(image,'image/webp')
        frame=re.fullmatch(r'/api/real-reports/([a-f0-9]{32})/(\d{1,3})\.webp',self.path)
        if frame:
            with connect() as db:who=current(db,self)
            if not who:return self.send_error(401)
            image=real_reports.screenshot(who[0],frame[1],int(frame[2]))
            if not image:return self.send_error(404)
            return self.reply(image,'image/webp')
        if self.path in ('/catalog.css','/catalog.js','/local-catalog.js','/pool.js','/pool.css','/settings.js','/team-ai.js','/kit-scan.js','/kit-scan.css','/drill.js','/drill.css','/real-reports.js','/real-reports.css','/vendor/markdown-it/markdown-it.esm.min.mjs'):
            return self.reply(Path(self.path[1:]).read_bytes(),'text/css' if self.path.endswith('.css') else 'text/javascript; charset=utf-8')
        if self.path=='/api/npc-guards':
            with connect() as db:payload=encode(guard_catalog.read(db))
            return self.reply(payload)
        if self.path=='/api/catalog':
            with connect() as db:body=encode(catalog(db,current(db,self)))
            return self.reply(body)
        if self.path in ('/media/ty_img_star01.png','/media/ty_img_star04.png'):
            return self.reply((ASSETS/Path(self.path).name).read_bytes(),'image/png','private, max-age=86400')
        if self.path.startswith('/media/'):
            with connect() as db:row=db.execute('SELECT content FROM pictures WHERE url=%s',(self.path,)).fetchone()
            if row:return self.reply(bytes(row[0]),'image/webp','private, max-age=3600')
        self.send_error(404)
    def stream_team(self,uid,config,plan,data=None):
        feature=self.path
        consulting=feature=='/api/team-consult'
        def generate(emit):
            with ai_usage.track(connect,uid,feature) as usage:
                if consulting:
                    key=getattr(plan,'report_id',None)
                    result=None
                    try:
                        answer=team_ai.consult(config,plan,protect,emit)
                        team_ai.check_consult()
                        result=answer
                    finally:
                        if key and 'start' in usage:
                            try:
                                real_reports.record_usage(uid,key,usage,result is not None,
                                    answer=result['answer'] if result else '',error='' if result else '咨询中断，未收到完整结果。')
                            except (OSError,ValueError):pass  # Never repeat a billed consultation for a local write failure.
                    if 'start' in usage:result['usage']=ai_usage.consult_stats(usage)
                    return result
                result=team_ai.run(config,plan,protect,emit)
                with connect() as db:team_ai.remember(db,uid,result)
                return result
        if data is not None:return self.reply(encode(team_ai.consultation(uid,data,generate)))
        return self.stream_ai(generate,'咨询中断，请稍后重试。' if consulting else '生成中断，未能完成校验或保存草稿。请稍后重试。')

    def stream_ai(self,generate,failure):
        import mail_config as mail
        self.send_response(200)
        self.send_header('Content-Type','application/x-ndjson; charset=utf-8')
        self.send_header('Cache-Control','private, no-store, no-transform')
        self.send_header('X-Accel-Buffering','no')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Connection','close')
        self.close_connection=True
        self.end_headers()
        def emit(event,value):
            self.wfile.write(encode({'type':event,'data':value})+b'\n')
            self.wfile.flush()
        try:
            try:
                emit('result',generate(emit))
            except mail.Problem as exc:emit('error',str(exc))
            except (BrokenPipeError,ConnectionResetError):return
            except Exception:emit('error',failure)
        except OSError:return

    def review_battle(self,uid,key,config,stream):
        from mail_config import Problem
        prompt=real_reports.analysis_payload(uid,key)
        def generate(emit=None):
            if emit:emit('status','正在等待模型返回复盘内容…')
            chunks={'summary':[],'output':[]}
            def forward(event,value):
                if event in chunks:chunks[event].append(value)
                emit(event,value)
            answer=None
            with ai_usage.track(connect,uid,self.path) as usage:
                try:
                    answer=team_ai.ask(config,real_reports.RULES,prompt,4500,protect,forward if emit else None)
                finally:
                    if 'start' in usage:
                        exc=sys.exc_info()[1]
                        error=str(exc) if isinstance(exc,Problem) else '复盘中断，未收到完整结果。' if exc else ''
                        try:
                            real_reports.record_usage(uid,key,usage,exc is None,
                                answer=answer or ''.join(chunks['output']),summary=''.join(chunks['summary']),error=error)
                        except (OSError,ValueError):pass  # Never retry a billed operation to write its log.
            return {'answer':answer,'tokens':real_reports.usage(real_reports.archive(uid,key))}
        with team_ai.one_request(uid):
            if stream:return self.stream_ai(generate,'复盘中断，已保留收到的内容。')
            return self.reply(encode(generate()))

    def do_POST(self):
        import mail_config as mail
        if self.path in ('/api/real-reports','/api/real-analysis'):
            if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=ORIGIN or self.headers.get_content_type()!='application/json':return self.send_error(403)
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 0<n<=3*1024*1024:raise mail.Problem('请选择小于 2 MB 的战报。')
                data=json.loads(self.rfile.read(n))
                with connect() as db:
                    who=current(db,self)
                    if not who:return self.reply(encode({'message':'请先登录。'}),code=401)
                    if not isinstance(data,dict) or data.get('account')!=who[1]:return self.reply(encode({'message':'账号已切换，请刷新。'}),code=409)
                    local=self.client_address[0]=='127.0.0.1' and not any(k in self.headers for k in ('Forwarded','X-Forwarded-For','X-Real-IP')) and bool(mail.admin(db,who))
                    if self.path=='/api/real-analysis':config=team_ai.ai_config(db)
                if self.path=='/api/real-analysis':
                    return self.review_battle(who[0],data['id'],config,data.get('stream') is True)
                result=real_reports.dispatch(who[0],data,local)
                return self.reply(encode(result))
            except mail.Problem as exc:return self.reply(encode({'message':str(exc)}),code=400)
            except (ValueError,KeyError,TypeError,AttributeError,IndexError,RecursionError,OverflowError):return self.reply(encode({'message':'战报格式不正确，请检查文件。'}),code=400)
            except OSError:return self.reply(encode({'message':'无法读写战报，请检查存储目录。'}),code=500)
        if self.path in ('/api/kit-scan','/api/kit-import'):
            if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=ORIGIN or self.headers.get_content_type()!='application/json':return self.send_error(403)
            scanning=self.path=='/api/kit-scan'
            try:
                length=int(self.headers.get('Content-Length','0'))
                if not 0<length<=(12*1024*1024 if scanning else 256*1024):raise mail.Problem('图片或导入数据过大，请分批操作。')
                with connect() as db:
                    who=current(db,self)
                    if not who:return self.reply(encode({'message':'请先登录。'}),code=401)
                data=json.loads(self.rfile.read(length))
                if not isinstance(data,dict) or data.get('account')!=who[1]:return self.reply(encode({'message':'账号已切换，请刷新。'}),code=409)
                with connect() as db:
                    if current(db,self)!=who:raise mail.Problem('登录状态已变化，请刷新。')
                    if scanning:config=kit_scan.config(db)
                    else:
                        existing,_=personal(db,who[0],True)
                        if 'pieces' in data:
                            changes,keys=kit_scan.equip_panel(data,existing)
                            pool=change_pool(db,{'kind':'kitLibrary','changes':changes},who[0]) if changes else available_pool(db,existing)
                            result={'pool':pool,'keys':keys}
                        else:
                            changes=kit_scan.import_changes(data,existing)
                            result=change_pool(db,{'kind':'kitLibrary','changes':changes},who[0])
                if scanning:
                    with team_ai.one_request(who[0]),ai_usage.track(connect,who[0],self.path):
                        result=kit_scan.recognize(config,data,protect)
                return self.reply(encode(result))
            except mail.Problem as exc:return self.reply(encode({'message':str(exc)}),code=400)
            except (ValueError,KeyError,TypeError,AttributeError,IndexError):return self.reply(encode({'message':'无法解析图片或识别结果，请检查图片和模型的识图能力。'}),code=400)
        ai_paths=('/api/team-ai','/api/team-consult','/api/drill-analysis','/api/test-ai','/api/ai-models')
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=ORIGIN or self.path not in ('/api/roster','/api/pool','/api/foes','/api/export','/api/import','/api/register','/api/login','/api/logout','/api/avatar','/api/settings','/api/test-mail','/api/send-code','/api/reveal-ai-key','/api/reveal-resend-key','/api/ai-usage','/api/users','/api/plans',*ai_paths) or self.headers.get_content_type()!='application/json':return self.send_error(403)
        try:
            consulting=self.path=='/api/team-consult'
            analyzing=self.path=='/api/drill-analysis'
            n=int(self.headers.get('Content-Length','0'))
            if self.path=='/api/import':
                if not 0<n<=48*1024*1024:raise mail.Problem('备份为空或文件过大。')
            elif self.path=='/api/foes':
                if not 0<n<=8*1024*1024:raise mail.Problem('敌队数据为空或文件过大。')
            elif consulting:
                if not 0<n<=12*1024*1024:raise mail.Problem('咨询内容过大，请减少图片后重试。')
            elif not 0<n<=(131072 if analyzing else 16384):raise ValueError()
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict):raise ValueError()
            if self.path in ai_paths:
                test=self.path=='/api/test-ai'
                listing=self.path=='/api/ai-models'
                with connect() as db:
                    who=current(db,self)
                    if not who:return self.reply(encode({'message':'请先登录。'}),code=401)
                    if who[1]!=data.get('account'):return self.reply(encode({'message':'账号已切换，请刷新。'}),code=409)
                    if (test or listing) and not mail.admin(db,who):return self.reply(encode({'message':'仅管理员可用。'}),code=403)
                    if listing:request=team_ai.model_request(db,data,protect)
                    elif consulting:
                        if 'action' not in data or data['action']=='start':
                            config,plan=team_ai.prepare_consult(db,personal(db,who[0])[0],data,uid=who[0])
                    elif analyzing:config,plan=team_ai.prepare_drill(db,data,personal(db,who[0])[0])
                    elif test and 'endpoint' in data:config,plan=team_ai.test_config(db,data,protect)
                    else:config,plan=team_ai.prepare(db,None if test else available_pool(db,personal(db,who[0])[0]),data,test)
                if consulting and ('requestId' in data or 'action' in data):
                    if data.get('action','start')!='start':return self.reply(encode(team_ai.consultation(who[0],data)))
                    return self.stream_team(who[0],config,plan,data)
                if self.path=='/api/team-ai' and data.get('preview') is True:
                    return self.reply(encode(team_ai.prompt_for(plan)))
                with team_ai.one_request(who[0]):
                    if consulting or (self.path=='/api/team-ai' and data.get('stream') is True):
                        return self.stream_team(who[0],config,plan)
                    with ai_usage.track(connect,who[0],self.path):
                        result=team_ai.list_models(request) if listing else team_ai.analyze_drill(config,plan,protect) if analyzing else team_ai.run(config,plan,protect)
                if not listing and not test and not analyzing:
                    with connect() as db:team_ai.remember(db,who[0],result)
                return self.reply(encode(result))
            if self.path=='/api/send-code':
                with connect() as db:mail.request_code(db,data,protect)
                return self.reply(encode({'message':'验证码已发送，10 分钟内有效。'}))
            if self.path in ('/api/register','/api/login','/api/logout'):
                with connect() as db:status,result,token=sign_in(db,self,data)
                return self.reply(encode(result),code=status,token=token)
            with connect() as db:
                if self.path=='/api/export':
                    db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
                who=current(db,self)
                if not who:return self.reply(encode({'message':'请先登录'}),code=401)
                if data.get('account')!=who[1]:return self.reply(encode({'message':'账号已切换，请刷新页面'}),code=409)
                if self.path in ('/api/ai-usage','/api/users'):
                    if not mail.admin(db,who):return self.reply(encode({'message':'仅管理员可用。'}),code=403)
                    result=registered_users(db,data) if self.path=='/api/users' else ai_usage.page(db,data)
                    return self.reply(encode(result))
                if self.path in ('/api/reveal-ai-key','/api/reveal-resend-key'):
                    if not mail.admin(db,who):return self.reply(encode({'message':'仅管理员可查看密钥。'}),code=403)
                    source=mail if self.path=='/api/reveal-resend-key' else team_ai
                    return self.reply(encode({'key':source.stored_key(db,protect)}),cache='private, no-store')
                if self.path=='/api/export':result=export_player(db,who)
                elif self.path=='/api/foes':result=manage_foes(db,who[0],data)
                elif self.path=='/api/import':
                    if data.get('replace') is not True:raise mail.Problem('请确认覆盖当前账号的游戏数据。')
                    with team_ai.one_request(who[0]):result=import_player(db,who[0],data.get('backup'))
                elif self.path=='/api/plans':
                    if data.get('action') in ('apply','preview'):result=apply_squad(db,who[0],data)
                    else:result=team_ai.manage(db,who[0],data)
                elif self.path in ('/api/settings','/api/test-mail'):
                    if not mail.admin(db,who,True):return self.reply(encode({'message':'仅管理员可用。'}),code=403)
                    if self.path=='/api/test-mail':
                        recipient=mail.address(data.get('testRecipient',who[1]))
                        config=mail.configuration(db,data,protect)
                    else:
                        result=mail.save(db,who,data,protect)
                        if 'ai' in data:team_ai.save(db,data['ai'],protect)
                        if result['isAdmin']:result['keyPreview']=team_ai.key_preview(db,protect)
                elif self.path=='/api/avatar':
                    avatar=data['avatarId']
                    if avatar is not None and (type(avatar) is not int or avatar not in avatar_options(db)):
                        return self.reply(encode({'message':'请选择可用的武将头像。'}),code=400)
                    db.execute('UPDATE players SET avatar_id=%s WHERE id=%s',(avatar,who[0]))
                    result={'avatarId':avatar}
                elif self.path=='/api/pool':result=change_pool(db,data,who[0])
                else:
                    names=data['names']
                    if not isinstance(names,list) or not all(isinstance(s,str) for s in names):raise ValueError()
                    pool,ids=personal(db,who[0],True)
                    wanted={s.replace('马云禄','马云騄') for s in names}
                    candidates=available_pool(db,{'heroes':ids})['heroes']
                    changes={i:1 for i,name in candidates.items() if name in wanted and i not in pool['heroes']}
                    if changes:pool=change_pool(db,{'kind':'heroes','changes':changes},who[0])
                    result=[ids[i] for i in pool['heroes'] if i in candidates]
            if self.path=='/api/test-mail':
                mail.deliver(config,recipient,'点将台 · 发信测试','本次测试邮件由你在点将台的系统配置中发起。',protect)
                result={'message':f'SMTP 服务器已接受发往 {recipient} 的测试邮件，请检查收件箱和垃圾邮件。'}
            return self.reply(encode(result))
        except mail.Problem as exc:return self.reply(encode({'message':str(exc)}),code=400)
        except (ValueError,KeyError,TypeError,IndexError,AttributeError,RecursionError,OverflowError):
            message='备份格式或数据有误，请选择完整的导出文件。' if self.path=='/api/import' else '请求内容有误。'
            return self.reply(encode({'message':message}),code=400)
        except psycopg.Error:
            if self.path=='/api/foes':return self.reply(encode({'message':'数据库未能完成敌队操作，请重试。'}),code=500)
            if self.path!='/api/import':raise
            return self.reply(encode({'message':'数据库未能完成导入，请检查服务后重试。'}),code=500)

def verify():
    def fetch(path):
        with urllib.request.urlopen(ORIGIN+path,timeout=20) as res:return res.read()
    html=fetch('/');assert b'/local-catalog.js' in html and b'base64,' not in html and len(html)<16000
    data=json.loads(fetch('/api/catalog'));assert [len(data[t]) for t in ('heroes','tactics','treasures')]==[81,210,113]
    assert all(h['isUnlock'] for h in data['heroes']) and data['defaultAvatarFace'] in data['media']
    def check(url):
        raw=fetch(url);assert raw[8:12]==b'WEBP' and raw==(ASSETS/url[7:]).read_bytes()
    with ThreadPoolExecutor(5) as pool:list(pool.map(check,data['media'].values()))
    print('Verified HTML bytes',len(html),'media',len(data['media']),'roster',len(data['savedRoster']))

if __name__=='__main__':
    mode=sys.argv[1] if len(sys.argv)>1 else 'serve'
    if mode=='import':seed()
    elif mode=='migrate':
        with connect() as db:migrate_pool(db)
    elif mode=='verify':verify()
    elif mode=='first-admin':
        import mail_config
        try:
            with connect() as db:code=mail_config.bootstrap(db)
            print('首位管理员一次性注册码（10 分钟内有效）：',code)
        except mail_config.Problem as e:print(e)
    elif mode=='serve':
        with connect() as db:
            accounts(db)
            install_treasure_stars(db)
        ThreadingHTTPServer(('127.0.0.1',PORT),Web).serve_forever()
