import base64, html, io, json, re, sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1]).resolve()
steps = json.loads((root/'offsets.json').read_text())
rows = json.loads((root/'lines.json').read_text(encoding='utf-8-sig'))
h = steps[0]
data = []
for r in rows:
    i, y = r['page'],r['y']
    if y < (h - steps[i])//2 or (i+1 < len(steps) and y >= (h + steps[i+1])//2):
        continue
    data.append((int(y+sum(steps[:i+1])-h),r['text'],i,y))
data.sort()
assert len(data)==958 and sum(steps)==43451
if '--verify' in sys.argv:
    picks = [296,309,435,584,586,589,733,734,871,873,887,922,937,957]
    out=Image.new('RGB',(1680,80*len(picks)))
    for n,idx in enumerate(picks):
        _,_,page,y=data[idx-1]
        with Image.open(root/f'{page:04}.png') as img:
            out.paste(img.crop((0,int(y)-40,1680,int(y)+40)),(0,n*80))
    out.save(root/'checks.png')
    sys.exit()

sections = [(1,'队伍信息'),(105,'被动阶段'),(221,'第一回合'),(347,'第二回合'),(507,'第三回合'),(637,'第四回合'),(795,'第五回合'),(896,'第六回合'),(958,'战斗结束')]
fixed={733:'【关羽】对【郭嘉】发动武力攻击。',734:'【郭嘉】损失兵力2317暴击（0）。（已溃灭）',922:'【司马懿】损失兵力178（0）。（已溃灭）',957:'【曹操】损失兵力2191暴击（0）。（已溃灭）'}

def clean(s):
    s = re.sub(r'[\s`]', '', s).replace('〖','【').replace('〗','】').replace('．','.').replace('％','%')
    s = re.sub(r'(?<=[0-9（.力高加少值低挡了])\](?=[0-9.％%）暴])','1',s)
    s = re.sub(r'(?<=\d)\](?=[0-9.％%）暴])','1',s)
    for a,b in [('槿【','【'),('【苤羽】','【关羽】'),('【诸葛壳','【诸葛亮'),('圭带宝物','自带宝物'),('使宝物','使用宝物'),('婴鸟鹉战衤包','鹦鹉战袍'),('已溃火','已溃灭'),('来圭【','来自【'),('来【','来自【'),('战斗阶段一第','战斗阶段·第')]:
        s=s.replace(a,b)
    return s

screen=[]
for j,source in enumerate(sorted(root.glob('long-*.png'))):
    with Image.open(source) as im:
        for top in range(0,im.height,2800):
            piece=im.crop((0,top,im.width,min(im.height,top+2800)))
            buf=io.BytesIO()
            piece.save(buf,'WEBP',quality=93,method=3)
            screen.append(f'<img width="{piece.width}" height="{piece.height}" src="data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}">')
summary='''曹操、郭嘉、司马懿（盾兵，47级）对诸葛亮、关羽、刘备（枪兵，48级）
进攻方初始兵力 28,043（9,700 / 8,643 / 9,700），战意 100。防守方 23,914（7,855 / 8,204 / 7,855），战意 99。
防守方获胜。进攻方初始多 4,129 兵，第四回合郭嘉溃灭，第六回合司马懿、曹操先后溃灭。
第一回合　郭嘉对诸葛亮、刘备造成 282、415 点兵损，诸葛亮被施加失策。
第二回合　关羽攻向郭嘉，郭嘉损失 1,625 兵力，余 5,701。
第三回合　关羽连续攻击司马懿、郭嘉、曹操，分别造成 3,147、4,947、3,288 点兵损，合计 11,382。
第四回合　关羽使用养由基弓，暴击打掉郭嘉最后 2,317 兵力。
第五回合　司马懿受到 4,191 点暴击后余 827，曹操损失 3,870 后余 3,222。
第六回合　关羽普攻击溃司马懿，随后在主动阶段使用养由基弓，武力暴击率叠满三层至 49.8%，暴击打掉曹操最后 2,191 兵力。'''
text=[summary,'','以下为自动识别记录，存在断行、错字及数字误读，请以截图为准。']
nav=[]; lines=[]
for k,(y,t,_,__) in enumerate(data,1):
    if k in dict(sections):
        label=dict(sections)[k]
        nav.append(f'<button onclick="jump({k})">{label}</button>')
        text.extend(['','—— '+label+' ——'])
    t=fixed.get(k,clean(t))
    text.append(f'{k:03}  {t}')
    lines.append(f'<button data-y="{y}" id="r{k}" class="row"><small>{k:03}</small>{html.escape(t)}</button>')
(root/'六回合战报.txt').write_text('\n'.join(text),encoding='utf-8-sig')
doc='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>曹操对诸葛亮 · 六回合战报</title>
<style>*{box-sizing:border-box}body{margin:0;background:#11191d;color:#e4e1d7;font:15px/1.65 'Microsoft YaHei',sans-serif}header{padding:14px 2vw 9px}h1{font-size:21px;margin:0;color:#ffdb97}summary{cursor:pointer;color:#9fdfd6}section{white-space:pre-line;padding:10px}nav{display:flex;gap:5px;flex-wrap:wrap;padding:0 2vw 10px}button,input{font:inherit;color:inherit;background:#26353e;border:0;border-radius:4px;padding:5px 12px;cursor:pointer}button:hover,.on{background:#544732!important;color:#ffdf9d}main{display:grid;grid-template-columns:36% 64%;height:77vh}aside,article{overflow:auto;position:relative}aside{background:#182328}.row{display:block;width:100%;text-align:left;border-bottom:1px solid #32414a;background:none;padding:8px 14px;overflow-wrap:anywhere}.row[hidden]{display:none}small{color:#8eaea9;margin-right:12px}img{display:block;width:100%;height:auto}#mark{position:absolute;pointer-events:none;background:#ffe58315;border:2px solid #ffcc64;width:100%;top:0}#bar{position:sticky;top:0;background:#172226;padding:8px}input{width:100%;cursor:text}#roll{position:relative}article{background:#000}@media(max-width:800px){main{display:flex;flex-direction:column-reverse}aside,article{height:50%}}</style>
<header><h1>曹操 对 诸葛亮　·　防守方胜</h1><details><summary>六回合复盘与初始兵力</summary><section>'''+html.escape(summary)+'''</section></details>点击识别行定位截图。文字含可能的断行和误读，关键数字请核对右侧图像。</header><nav>'''+''.join(nav)+'''<button onclick="zoom()">切换原尺寸</button></nav><main><aside><div id="bar"><input type="search" placeholder="搜索武将、战法或数值"></div>'''+''.join(lines)+'''</aside><article><div id="roll">'''+''.join(screen)+'''<div id="mark"></div></div></article></main>
<script>const $=s=>document.querySelector(s),list=[...document.querySelectorAll('.row')],q=$('input'),box=$('article'),roll=$('#roll'),side=$('aside');let chosen=list[0];function focusRow(el){chosen.classList.remove('on');chosen=el;el.classList.add('on');let scale=roll.clientWidth/1680,y=Number(el.dataset.y)*scale;$('#mark').style.cssText='top:'+(y-21*scale)+'px;height:'+42*scale+'px';box.scrollTop=y-box.clientHeight*.42}function jump(i){q.value='';search();focusRow(list[i-1]);side.scrollTop=chosen.offsetTop-60}function search(){list.forEach(el=>el.hidden=!el.textContent.includes(q.value.trim()))}function zoom(){roll.style.width=roll.style.width?'':'1680px';focusRow(chosen)}q.oninput=search;list.forEach(el=>el.onclick=()=>focusRow(el));onresize=()=>focusRow(chosen);jump(1);</script></html>'''
(root/'六回合战报.html').write_text(doc,encoding='utf-8')
print(len(screen),len(data),len(doc))
