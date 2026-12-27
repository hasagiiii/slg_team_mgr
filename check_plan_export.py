"""Browser smoke test of synthetic recommendations. Requires Chrome, Pillow and pypdf."""
import io
import os
from pathlib import Path
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer

from PIL import Image
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parent
CHROME=os.environ.get('CHROME_BIN','C:/Program Files/Google/Chrome/Application/chrome.exe')

FIXTURE='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>test</title>
<link rel="stylesheet" href="/catalog.css"><link rel="stylesheet" href="/pool.css">
<body><div id="mine"><div id="mineActions"></div><div id="peakTools"></div></div>
<script>
const $=id=>document.getElementById(id),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;'),img=(key,name,cls)=>cls!=='heroPic'?'':`<img class="${cls}" src="/face.png" alt="${name}" loading="lazy">`,opt=(id,t)=>`<option value="${id}">${t}</option>`;
const poolState={teams:Array.from({length:10},()=>({members:[],level:40})),heroes:{1:40,2:40,3:40},items:{1:1,2:1,3:1,4:1,5:1,6:1}},playerName='fixture',writeQueue=Promise.resolve();
const heroes=['曹操','郭嘉','司马懿'].map((name,i)=>({id:i+1,name,face:'face',mainSkill:{name:'测试宝物',type:'主动'}}));
const byHero=new Map(heroes.map(h=>[h.id,h])),armName=['','枪兵'],byItem=new Map([[1,{name:'玉杯',type:'主动'}],[2,{name:'镇军印',type:'被动'}]]),byTactic=new Map([[3,{name:'十胜十败',effect:'折叠战法说明'}]]);
const media={face:'/face.png'},heroGear={items:{5:{name:'测试战具',quality:4}},skills:{7:{name:'特技名',desc:'词条效果'}}},kitGrades={4:'橙'};
const kitEntries=()=>[],peakLevel=()=>40,trainedQuality=()=>({grade:'名将',cost:5});
const members=heroes.map((h,i)=>({hero:h.id,level:40,cost:5,arm:1,slot:i+1,eye:'中前',formationBonus:'免伤+4%',speed:200-i,matched:true,speedBonus:true,points:[0,80,0,20],items:[1,2],itemOrder:'宝物次序',tactics:[3],horse:'统率优先',role:'阵容核心',kit:{weapon:{piece:{id:5,skills:[7,null],stats:{武力:312}}}},gearReason:'装备搭配解释'}));
const team={members,cost:15,pace:'先攻说明',shape:'锥形阵',troop:'盾兵',matched:3,reason:'连携与配速。'.repeat(40),advantage:{enemy:['关羽','刘备','诸葛亮'],why:'克制说明'},risk:{enemy:['周瑜','陆逊','孙权'],why:'风险末尾验证'}};
const plan={draftId:42,cap:18,levels:{1:8,2:10},teams:[team,{...team,reason:'超长方案内容'.repeat(200)}]};
const old=structuredClone(plan);for(const t of old.teams){delete t.pace;for(const m of t.members){delete m.kit;delete m.slot;delete m.speed;delete m.itemOrder}}
const realFetch=window.fetch.bind(window),files=[],text=[],blobs=new Map();
window.fetch=async(url,opts)=>{if(String(url).endsWith('/face.png'))return realFetch(url);const body=JSON.parse(opts.body);if(url==='/api/team-ai')return Response.json(plan);if(url!=='/api/plans')throw Error('unexpected URL');return Response.json(body.action==='list'?{plans:[{id:42,title:'历史快照',count:2,date:'2026-12-26'}]}:old)};
const create=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{const id=create(b);blobs.set(id,b);return id};
HTMLAnchorElement.prototype.click=function(){files.push({name:this.download,blob:blobs.get(this.href)})};
const serialize=XMLSerializer.prototype.serializeToString;
XMLSerializer.prototype.serializeToString=function(node){
 if(node.querySelector('article')){
  if(node.querySelector('button,select,details:not([open])'))throw Error('unexpected control or closed tactic');
  text.push(node.textContent);
 }
 return serialize.call(this,node);
};
</script><script src="/team-ai.js"></script><script>
async function run(){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 async function save(selector,ext,match){
  const b=document.querySelector(selector+` [data-export="${ext}"]`);assert(b,selector);
  text.length=0;await b.parentElement.onclick({target:b});
  const file=files.shift();assert(file,b.parentElement.textContent);
  assert(!files.length&&file.name.endsWith('.'+ext),'name '+file.name);
  for(const phrase of match)assert(text.join('').includes(phrase),'missing '+phrase);
  await realFetch('/'+ext,{method:'POST',body:file.blob});
 }
 assert($('mineActions').contains($('teamAI'))&&$('mineActions').contains($('myPlans')),'missing mine controls');
 $('teamAI').click();await $('teamRequest').onsubmit({preventDefault(){}});
 $('teamClose').click();$('teamAI').click();
 await save('#teamWindow[open] #teamResult .planExportAll','png',['第 2 队','折叠战法说明','装备搭配解释','测试战具','风险末尾验证']);
 await save('#teamResult article .planExport','pdf',['第 1 队','特技名','3.12']);assert(!text.join('').includes('第 2 队'),'single team leaked');
 assert(!document.querySelector('#teamResult details').open,'changed live tactics');
 $('teamClose').click();await $('myPlans').onclick();
 await save('#planWindow[open] #planList','pdf',['历史快照','未记录具体战具','第 2 队','风险末尾验证']);
 await $('planList').onclick({target:document.querySelector('[data-view]')});
 await save('#planWindow[open] #savedTeam .planExportAll','png',['历史快照','第 2 队']);
 $('planClose').click();await $('myPlans').onclick();
 assert(!$('teamWindow').open&&$('planWindow').open&&!$('savedTeam').children.length,'reopen history');
 old.teams=Array.from({length:10},()=>old.teams[0]);
 await save('#planList','png',['第 10 队','历史快照']);
 assert(text.join('').split('风险末尾验证').length===11,'missing team');
 await realFetch('/done',{method:'POST',body:'OK'});
}
run().catch(e=>realFetch('/done',{method:'POST',body:e.message+' '+e.stack}));
</script></body></html>'''


def check(width):
    files=[]
    done=threading.Event()
    face=io.BytesIO()
    Image.new('RGB',(80,80),'#d9b584').save(face,'PNG')
    class Mock(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def do_GET(self):
            if self.path=='/':body,kind=FIXTURE.encode(),'text/html'
            elif self.path=='/team-ai.js':body,kind=(ROOT/'team-ai.js').read_bytes(),'text/javascript; charset=utf-8'
            elif self.path in ('/catalog.css','/pool.css'):body,kind=(ROOT/self.path[1:]).read_bytes(),'text/css; charset=utf-8'
            elif self.path=='/face.png':body,kind=face.getvalue(),'image/png'
            else:return self.send_error(404)
            self.send_response(200);self.send_header('Content-Type',kind);self.end_headers();self.wfile.write(body)
        def do_POST(self):
            data=self.rfile.read(int(self.headers['Content-Length']))
            files.append((self.path,data))
            self.send_response(204);self.end_headers()
            if self.path=='/done':done.set()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,ThreadingHTTPServer(('127.0.0.1',0),Mock) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        args=[CHROME,f'--window-size={width},900','--headless=new','--no-first-run','--disable-background-networking','--disable-extensions','--disable-gpu','--user-data-dir='+tmp,'http://127.0.0.1:'+str(server.server_port)+'/']
        with subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as browser:
            try:assert done.wait(45),'no browser response'
            finally:
                browser.terminate();browser.wait(timeout=8);server.shutdown()
    assert files[-1]==('/done',b'OK'),files[-1][1][:500].decode(errors='replace')
    assert [p for p,_ in files[:-1]]==['/png','/pdf','/pdf','/png','/png']
    for (path,data),teams in zip(files,[2,1,2,2,10]):
        if path=='/pdf':
            pdf=PdfReader(io.BytesIO(data),strict=True)
            images=[page.images[0].image.convert('RGB') for page in pdf.pages]
            assert all(im.size==(1440,2036) for im in images)
            assert len(images)>=teams
            print('PDF pages',len(images))
        else:
            with Image.open(io.BytesIO(data)) as im:
                assert im.format=='PNG' and im.height>im.width
                if teams==10:assert im.height>10500
                print('PNG',im.size)
                images=[im.convert('RGB')]
        # The test portraits are solid tan. Count the rows of portraits and
        # check the red risk panel at the end of every team, including team 10.
        rows=risks=0
        for im in images:
            prev_face=prev_risk=False
            for y in range(0,im.height,5):
                colors=[im.getpixel((x,y)) for x in range(0,im.width,8)]
                face=sum(1 for r,g,b in colors if abs(r-217)+abs(g-181)+abs(b-132)<12)>1
                risk=sum(1 for r,g,b in colors if abs(r-251)+abs(g-239)+abs(b-229)<8)>len(colors)*.4
                if face and not prev_face:rows+=1
                if risk and not prev_risk:risks+=1
                prev_face,prev_risk=face,risk
        assert risks==teams,(risks,teams)
        assert rows>=teams*(3 if width<=760 else 1),(rows,teams)


if __name__=='__main__':
    for width in (1280,540):check(width)
