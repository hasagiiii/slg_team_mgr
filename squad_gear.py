"""Allocate actual gear instances, keeping database keys out of the model input."""
from collections import Counter
import hero_kit
from mail_config import Problem


class Plan(dict):
    def __init__(self, data, pool):
        super().__init__(data)
        self.instances={}
        self['个人装备库']=[]
        self['战具坐骑已解锁']=max((t['level'] for t in pool.get('teams',[])),default=1)>=30
        for num,(key,entry) in enumerate(sorted(pool.get('kitLibrary',{}).items()),1):
            p=entry['piece'];item=hero_kit.CATALOG['items'][str(p['id'])]
            slot=item['kind'];owner=entry['owner']
            self.instances[num]=dict(key=key,piece=p,owner=owner,kind=slot)
            self['个人装备库'].append({'编号':num,'类型':slot,'名称':item['name'],
                '品质':item['quality'],'当前佩戴武将ID':int(owner) if owner else None,
                '属性':{k:v/100 for k,v in p['stats'].items()},
                '技能':[hero_kit.CATALOG['skills'][str(i)] for i in p['skills'] if i]})


GUIDE='''
战具坐骑分配规则：个人装备库非空时，每个 members 元素还须返回 weapon、mount、gearReason 三个字段。weapon 和 mount 的值是个人装备库里对应类型的整数编号（不是模板ID），无可用物品填 null。gearReason 用中文解释所选属性或词条对本人的作用和配速影响。每类分配数量等于该类库存与总上阵人数的较小值，优先满足核心将。同名不同编号是不同实物，同一编号全方案只能出现一次。允许调配已穿戴和闲置装备，收益相近优先保留原佩戴者。按站位、输出类型、控制、恢复、技能触发条件和全队配速优化，严禁凭空创造物品。horse 说明实选坐骑或后续培养方向。四维基础含加点字段不含旧战具坐骑；若已解锁，将所选装备的固定属性加到等级成长后的数值，再应用兵种匹配百分比。不要把战斗技能当作常驻属性。未解锁只作预配，不参与当前数值计算。'''


def allocate(row,model_row,plan,used):
    if not plan.get('个人装备库'):
        if plan.get('排除已配队资源') and any(model_row.get(k) is not None for k in ('weapon','mount')):
            raise Problem('没有剩余战具或坐骑，不能指定装备编号。')
        return
    row['kit']={};row['kitActive']=plan['战具坐骑已解锁']
    reason=model_row.get('gearReason')
    if not isinstance(reason,str) or not reason.strip():raise Problem('模型未说明战具和坐骑的分配理由，请重新生成。')
    row['gearReason']=reason.strip()[:500]
    for kind in ('weapon','mount'):
        num=model_row.get(kind)
        if num is None:continue
        if type(num) is not int or num not in plan.instances or plan.instances[num]['kind']!=kind:
            raise Problem('模型返回了库中不存在或类型不符的战具、坐骑，请重新生成。')
        if num in used:raise Problem('模型重复分配了同一件战具或坐骑，请重新生成。')
        used.add(num);row['kit'][kind]=plan.instances[num]


def check_count(plan,used):
    if not plan.get('个人装备库'):return
    counts=Counter(x['kind'] for x in plan.instances.values())
    if len(used)!=sum(min(n,plan['队数']*3) for n in counts.values()):
        raise Problem('模型漏配了可用战具或坐骑，请重新生成。')


def apply(pool,rows,names,warnings):
    if not any('kit' in m for m in rows):return
    library=pool['kitLibrary'];assignments={};targets=set()
    for row in rows:
        owner=str(row['hero'])
        for kind in ('weapon','mount'):
            targets.add((owner,kind))
            choice=row['kit'].get(kind)
            if not choice:continue
            key=choice['key'];entry=library.get(key)
            if not entry or entry['piece']!=choice['piece']:
                raise Problem('方案中的战具或坐骑已删除或属性已变更，请重新生成。')
            if key in assignments:raise Problem('方案中存在重复装备。')
            assignments[key]=owner
    for key,entry in library.items():
        item=hero_kit.CATALOG['items'][str(entry['piece']['id'])]
        old=entry['owner'];new=assignments.get(key)
        if old==new or (not new and (old,item['kind']) not in targets):continue
        if old:
            warnings.append(f"{item['name']}：{names[old]} → {names[new] if new else '卸下回库'}")
        entry['owner']=new
    pool['heroKit']=hero_kit.wearing(library)
