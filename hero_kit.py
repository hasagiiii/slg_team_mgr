"""Hero-specific equipment: integer hundredths, independent of treasure slots."""
import json, hashlib
from pathlib import Path
from mail_config import Problem

ROOT=Path(__file__).resolve().parent/'apk-1.0.7.0'/'hero-gear'
CATALOG=json.loads((ROOT/'data.json').read_bytes())
# Local blue presets keep the existing purple IDs and the saved blue Liaodong ID.
for local_id,name in [('931001','凉州马'),('931009','辽东马'),('931013','淮北马')]:
    model=next(t for t in CATALOG['items'].values() if t['kind']=='mount' and t['name']==name and t['quality']==3)
    CATALOG['items'][local_id]=dict(model,quality=2)
# Reported in the backpack, absent from the bundled list. Keep it distinct from 绝尘.
CATALOG['skills']['9310521']={'name':'绝情','desc':'效果待核实。','quality':None}
for item in CATALOG['items'].values():
    if item['kind']=='mount':
        # Imported mounts can carry 绝尘 outside the original Liaodong list.
        item['pools']=[item['pools'][0],list(dict.fromkeys([*item['pools'][1],310513,9310521]))]
CATALOG['skills']['310517']['aliases']=['通惠']
IMAGES={x['icon']:'/media/hero-gear/'+x['icon']+'.webp' for x in CATALOG['items'].values()}
ATTRS=('武力','智力','统率','先攻','攻城')

def install(db):
    db.execute("ALTER TABLE players ADD COLUMN IF NOT EXISTS hero_kit jsonb NOT NULL DEFAULT '{}'")
    db.execute('ALTER TABLE players ADD COLUMN IF NOT EXISTS kit_library jsonb')
    # One independent copy per previously equipped slot, even for identical rolls.
    db.execute('''UPDATE players p SET kit_library=COALESCE((
        SELECT jsonb_object_agg(h.key||'-'||k.key, jsonb_build_object('piece',k.value,'owner',h.key))
        FROM jsonb_each(p.hero_kit) h CROSS JOIN LATERAL jsonb_each(h.value) k
    ),'{}'::jsonb) WHERE kit_library IS NULL''')
    db.execute("ALTER TABLE players ALTER COLUMN kit_library SET DEFAULT '{}'")
    for name,url in IMAGES.items():
        raw=(ROOT/(name+'.webp')).read_bytes()
        db.execute('INSERT INTO pictures(url,content,digest) VALUES (%s,%s,%s) ON CONFLICT(url) DO NOTHING',(url,raw,hashlib.sha256(raw).hexdigest()))

def checked(kit):
    if not isinstance(kit,dict) or set(kit)-{'mount','weapon'}:raise Problem('装备类型有误。')
    for kind,v in kit.items():
        if not isinstance(v,dict) or set(v)!={'id','stats','skills'} or type(v['id']) is not int:raise Problem('请检查装备配置。')
        entry=CATALOG['items'].get(str(v['id']))
        if not entry or entry['kind']!=kind:raise Problem('装备与槽位不匹配。')
        attrs=v['stats'];skills=v['skills']
        if not isinstance(attrs,dict) or len(attrs)>2 or any(k not in ATTRS or type(n) is not int or not 1<=n<=999999 for k,n in attrs.items()):
            raise Problem('每件装备最多两条不同的属性，最多保留两位小数。')
        if not isinstance(skills,list) or len(skills)!=2:raise Problem('请检查装备词条。')
        for i,s in enumerate(skills):
            if s is not None and (type(s) is not int or s not in entry['pools'][i]):raise Problem('该装备不支持所选词条。')
        if kind=='weapon' and entry['quality']==3 and all(skills):raise Problem('紫色战具只能选择一条特技或特效。')
    return kit

def wearing(library):
    result={}
    for entry in library.values():
        owner=entry['owner']
        if owner is None:continue
        piece=entry['piece'];kind=CATALOG['items'][str(piece['id'])]['kind']
        slots=result.setdefault(owner,{})
        if kind in slots:raise Problem('同一武将的同类物品只能佩戴一件。')
        slots[kind]=piece
    return result

def update_library(pool,changes,base):
    import re
    library=pool['kitLibrary']
    for key,entry in changes.items():
        if not re.fullmatch(r'[A-Za-z0-9-]{1,64}',key):raise ValueError()
        if entry is None:
            library.pop(key,None);continue
        if not isinstance(entry,dict) or set(entry)!={'piece','owner'}:raise ValueError()
        owner=entry['owner'];piece=entry['piece']
        if owner is not None and (not isinstance(owner,str) or owner not in pool['heroes'] or owner not in base):raise Problem('请选择武将池中的武将。')
        if not isinstance(piece,dict) or type(piece.get('id')) is not int:raise ValueError()
        item=CATALOG['items'].get(str(piece['id']))
        if not item:raise Problem('不存在的战具或坐骑。')
        checked({item['kind']:piece})
        if key in library and library[key]['piece']['id']!=piece['id']:raise Problem('物品类型不能直接更改，请另行添加。')
        library[key]=entry
    pool['heroKit']=wearing(library)

def summary(kit):
    bonus={k:0 for k in ATTRS};info=[]
    for piece in kit.values():
        entry=CATALOG['items'][str(piece['id'])]
        for k,v in piece['stats'].items():bonus[k]+=v
        info.append({'名称':entry['name'],'词条':[CATALOG['skills'][str(i)] for i in piece['skills'] if i is not None]})
    return bonus,info
