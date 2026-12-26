"""Collect the six read-only battle-result cards, checking the screen after every tap."""
import io
from pathlib import Path

import numpy as np
from PIL import Image

if __package__:
    from .reader import check_cancel, Cancelled
else:
    from reader import check_cancel, Cancelled

ATLAS=Path(__file__).with_name('panels-ui.png')
BOXES={
    'result':('result',(909,228,1012,272)), 'selected':('result',(88,1007,196,1059)),
    'hero':('hero',(72,14,232,67)), 'attributes':('hero',(1832,73,1899,188)),
    'gear':('gear',(1831,336,1898,457)), 'mount':('gear',(1140,550,1224,601)),
    'item':('item',(223,108,321,157)), 'close':('item',(1644,107,1695,159)),
    'detail':('item',(738,208,891,249)),
}
XS=(150,414,678,1242,1506,1770)


class PanelError(RuntimeError):pass


class Panels:
    def __init__(self,guest):
        self.guest=guest
        self.refs={}
        with Image.open(ATLAS) as atlas:
            y=0
            for key,(_, (x1,y1,x2,y2)) in BOXES.items():
                self.refs[key]=np.float32(atlas.crop((0,y,x2-x1,y+y2-y1)).convert('L'))
                y+=y2-y1

    def match(self,img,key):
        a=np.float32(img.crop(BOXES[key][1]).convert('L'))
        b=self.refs[key]
        return (abs(a.mean()-b.mean())<55 and
                ((a-a.mean())*(b-b.mean())).mean()>.67*max(1,a.std()*b.std()))

    def kind(self,img):
        if self.match(img,'item') and self.match(img,'close') and self.match(img,'detail'):return 'item'
        if self.match(img,'result') and self.match(img,'selected'):return 'result'
        if self.match(img,'hero'):
            for key,top in [('attributes',0),('gear',270)]:
                edge=np.float32(img.crop((1792,top+10,1797,top+255))).mean((0,1))
                if edge[0]-edge[1]>40 and self.match(img,key):return key
        return 'unknown'

    def snap(self):
        g=self.guest
        g.active()
        with Image.open(io.BytesIO(g.adb('exec-out','screencap','-p')),formats=['PNG']) as raw:
            if raw.size!=g.layout.size:raise PanelError('分辨率发生变化')
            return raw.convert('RGB').resize((1920,1080))

    def tap(self,x,y,expected,delay=.32):
        self.guest.gesture('tap',(x,y),delay)
        for wait in (0,.28,.5):
            if wait:self.guest.cancel.wait(wait)
            img=self.snap()
            if self.kind(img)==expected:return img
        raise PanelError('无法确认'+dict(attributes='武将属性页',item='宝物详情',gear='装备页',result='战果页')[expected])

    @staticmethod
    def selected(img,slot):
        # Highlight ring on the left of the treasure list, outside the icon.
        scores=[]
        for y in (322,445,568):
            tile=np.float32(img.crop((233,y-37,238,y+37)))
            scores.append(float((tile[:,:,0]-tile[:,:,2]).mean()))
        return scores[slot]>27 and scores[slot]-max(x for i,x in enumerate(scores) if i!=slot)>16

    def run(self,folder,progress):
        folder.mkdir(exist_ok=True,parents=True)
        overview=self.snap()
        if self.kind(overview)!='result':raise PanelError('未确认战果页')
        # Do not keep user and alliance labels in the saved overview.
        overview.paste('black',(0,0,1920,192))
        overview.paste('black',(0,987,1920,1080))
        overview.save(folder/'result.png',compress_level=1)
        for i,x in enumerate(XS):
            check_cancel(self.guest.cancel)
            progress(i,'读取武将属性与宝物')
            img=self.tap(x,334,'attributes',.55)
            img.save(folder/f'{i}-hero.png',compress_level=1)
            for j,y in enumerate((322,445,568)):
                if j==0:im=self.tap(1212,618,'item')
                else:im=self.tap(282,y,'item',.22)
                if not self.selected(im,j):
                    self.guest.cancel.wait(.28)
                    im=self.snap()
                    if self.kind(im)!='item':raise PanelError('宝物窗口已切换')
                if not self.selected(im,j):
                    continue
                im.save(folder/f'{i}-item{j}.png',compress_level=1)
            self.tap(1668,134,'attributes')
            progress(i,'读取战具与坐骑')
            gear=self.tap(1856,392,'gear')
            gear.save(folder/f'{i}-gear.png',compress_level=1)
            back=self.tap(97,40,'result',.46)
            for cx in XS:
                box=(cx-93,215,cx+93,525)
                if np.abs(np.float32(overview.crop(box))-np.float32(back.crop(box))).mean()>14:
                    raise PanelError('战果阵容发生变化')

    def return_to_detail(self,screen):
        # Unwind only recognized panels. A slow transition must not send a
        # second tap to a different screen.
        guest=self.guest
        check_cancel(guest.cancel)
        if screen=='item':
            self.tap(1668,134,'attributes')
            screen='attributes'
        if screen in ('attributes','gear'):
            self.tap(97,40,'result',.46)
            screen='result'
        if screen=='result':
            guest.gesture('tap',(698,1032),.5)
        try:
            guest.page(allow_simple=True)
        except Cancelled:
            raise
        except Exception:
            guest.cancel.wait(.4)
            check_cancel(guest.cancel)
            if self.kind(self.snap())=='result':
                guest.gesture('tap',(698,1032),.7)
            guest.page(allow_simple=True)


def capture_results(guest, root, progress, count):
    """Only attempt this phase after the end marker has been verified."""
    folder=root/'panels'
    folder.mkdir(exist_ok=True)
    note=''
    try:
        progress('panels',count,'详情已录完，正在打开战果。')
        last,_=guest.page()
        if not guest.layout.matches(last,'end'):raise PanelError('已离开战报末尾')
        panels=Panels(guest)
        guest.gesture('tap',(139,1035),.62)
        try:
            panels.run(folder,lambda i,msg:progress('panels',count,f'战果 {i+1}/6 · {msg}'))
        except Cancelled:
            raise
        except Exception as exc:
            note=str(exc) if isinstance(exc,PanelError) else '战果面板未能全部采集'
        progress('panels',count,'正在返回战报详情。')
        try:
            # run() verifies the result screen after the last hero. On error
            # the last tap may have partially succeeded, so inspect it again.
            panels.return_to_detail(panels.kind(panels.snap()) if note else 'result')
        except Cancelled:
            raise
        except Exception:
            note=(note+'。' if note else '')+'未确认返回战报详情，请手动切回「详情」'
    except Cancelled:
        raise
    except Exception as exc:
        note=str(exc) if isinstance(exc,PanelError) else '战果面板未能全部采集'
    if note:
        (folder/'warning.txt').write_text(note,encoding='utf8')
        progress('panels',count,note+'，保留已采集的详情。')
