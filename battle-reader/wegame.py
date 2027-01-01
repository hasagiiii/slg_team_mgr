"""WeGame report capture. The unified mode reuses the MuMu walk and panel order."""
import json
import re
import time
from pathlib import Path

import numpy as np
from PIL import Image

from .auto import CaptureError, Layout, RECT, _save, offset, Guest, _walk
from .panels import Panels, PanelError, XS
from .reader import Capture, Cancelled, check_cancel, export, recognize_battle
from .wegame_window import NotVisible, windows


def probe():
    try:
        with windows() as window:
            _, _, width, height = window.bounds(visible=False)
            return dict(ready=True, message=f'已找到 WeGame 游戏窗口 {width}×{height}。采集时请将游戏置前且无遮挡。')
    except CaptureError as exc:
        return dict(ready=False, message=str(exc))


def parse_result(rows, known):
    """Only trust exact nameplates, anchored counts and matching per-side sums."""
    def one(x1, x2, y1, y2, pattern):
        hits = [m for r in rows if x1 <= r['x'] < x2 and y1 <= r['y'] < y2
                and (m := re.fullmatch(pattern, r['text']))]
        if len(hits) != 1:
            raise CaptureError('战果字段不清或缺失，请关闭浮窗并提高游戏分辨率后重试。')
        return hits[0]

    def hp(x1, x2, y, pattern):
        a, b = map(int, one(x1, x2, y-19, y+19, pattern).groups())
        if not 0 <= a <= b or not b:
            raise CaptureError('战果兵力无效，已停止保存。')
        return dict(remaining=a, total=b)

    outcome = one(803, 1050, 60, 171, '败北|惨胜|惨败|战败|失败|惜败|大败|小败|完败|胜利|大胜|完胜|险胜|小胜|平局|战平|平手')[0]
    pattern = r'(\d{1,5})/(\d{1,5})'
    total = r'(?=兵力|[0-9]+/[0-9]+兵力)(?:兵力)?'+pattern+'(?:兵力)?'
    sides = [hp(0, 170, 144, total), hp(1570, 1850, 144, total)]
    for i, side in enumerate(sides):
        members = []
        for x in XS[i*3:i*3+3]:
            name = one(x-120, x-18, 496, 538, r'[\u3400-\u9fff]{2,5}')[0]
            if name not in known or any(m['name'] == name for m in members):
                raise CaptureError('武将姓名未能与图鉴核对，请提高分辨率重试。')
            members.append(dict(name=name, **hp(x-123, x-15, 558, pattern)))
        if any(sum(m[k] for m in members) != side[k] for k in ('remaining', 'total')):
            raise CaptureError('武将兵力与队伍总数不符，未保存。')
        side['members'] = members
    return dict(outcome=outcome, sides=sides)


def result(root, image, progress, cancel):
    from panel_hero import _catalog
    image = image.resize((1920, 1080))
    if not Layout().matches(image, 'title') or Panels(None).kind(image) != 'result':
        raise CaptureError('未确认「战报 → 战果」，请关闭浮窗并选择正确的采集来源。')
    # Exclude player names, alliance labels and the footer ID before writing anything.
    for box in ((0, 0, 700, 126), (1220, 0, 1920, 126), (0, 986, 1920, 1080)):
        image.paste('black', box)
    image.save(root/'0000.png')
    progress('ocr', 1, '正在本机识别六名武将并核对双方兵力。')
    rows = recognize_battle(root, cancel, progress=progress)
    return parse_result(rows, _catalog()[0])


def next_frame(window, cancel, progress, count):
    deadline = time.monotonic() + (15 if count else 30)
    last = ''
    while True:
        check_cancel(cancel)
        try:
            frame = window.frame()
            if np.asarray(frame.resize((96, 54))).std() < 5:
                raise CaptureError('游戏画面为空或黑屏，未保存。')
            return frame
        except NotVisible as exc:
            if time.monotonic() >= deadline:
                raise CaptureError(str(exc)+' 等待超时，未保存。') from None
            if str(exc) != last:
                last = str(exc)
                progress('waiting', count, last + (' 15 秒内恢复可继续。' if count else ' 30 秒内切换到游戏。'))
            cancel.wait(.25)


def details(root, window, first, progress, cancel):
    layout = Layout()
    if layout.mode(first) != 'detail' or not all(layout.matches(first,k) for k in ('team','attack','defence')):
        raise CaptureError('请打开「战报 → 详情」详细模式，回到「队伍信息」开头。')
    cap = Capture(root)
    box = layout.coords(*RECT)
    cap.size, cap.body_top = first.size, box[1]
    (root/'viewport.json').write_text(json.dumps([box[1],box[3]]), encoding='utf-8')
    prev = first.crop(box)
    _save(cap, first, prev.height)
    progress('capturing', 1, '已识别队伍信息。每次手动下滚约三分之一屏，停一秒，直至「战斗结束」。')
    deadline = time.monotonic()+120
    # Only accept stable views, never a scrolling animation or unverified gap.
    prior = None
    while True:
        if time.monotonic() > deadline:
            raise CaptureError('两分钟未见有效滚动，未保存。请从队伍信息重新开始。')
        cancel.wait(.22)
        image = next_frame(window, cancel, progress, len(cap.shifts))
        if layout.mode(image) != 'detail':
            raise CaptureError('已离开详细模式，未保存。')
        body = image.crop(box)
        preview = np.asarray(body.convert('L').resize((320, 160)), dtype=np.int16)
        steady = prior is not None and np.abs(preview-prior).mean() < 1.5
        prior = preview
        if not steady:
            continue
        d = offset(prev, body)
        end = layout.matches(image, 'end')
        if d is None:
            raise CaptureError('正文无法对齐，未保存。请从开头重新采集，减小滚动幅度。')
        if d:
            if len(cap.shifts) >= 420:
                raise CaptureError('超过单场采集上限。')
            _save(cap, image, d)
            prev = body
            deadline = time.monotonic()+120
            progress('capturing', len(cap.shifts), '已对齐，请继续手动滚动，直至「战斗结束」。')
        if end:
            break
    progress('ocr', len(cap.shifts), '已确认战斗结束，正在本机识别战斗流水。')
    export(cap, cancel, progress)


def collect(root, progress, cancel, mode):
    if mode not in ('wegame','wegame-result','wegame-detail'):
        raise CaptureError('请选择战果或详情。')
    root = Path(root)
    root.mkdir(parents=True, exist_ok=False)
    check_cancel(cancel)
    try:
        with windows() as window:
            frame = next_frame(window, cancel, progress, 0)
            if mode == 'wegame-result':
                return result(root, frame, progress, cancel)
            if mode == 'wegame':
                capture_all(root, window, frame, progress, cancel)
            else:
                details(root, window, frame, progress, cancel)
    except NotVisible as exc:
        raise CaptureError(str(exc)+' 已停止，请回到同一战报详情重新采集。') from None
    except PanelError as exc:
        raise CaptureError(str(exc)+'，请返回原战报详情重新采集。') from None
    except (Cancelled, CaptureError):
        raise
    except Exception as exc:
        raise CaptureError('WeGame 采集失败，请检查游戏窗口、RapidOCR 和磁盘空间。') from exc


def signature(image, box):
    return np.float32(image.crop(box).convert('L').resize((160,48)))


class DesktopGuest:
    """The shared walk can only issue the two detail controls and vertical drags."""
    top = Guest.top
    at_top = Guest.at_top

    def __init__(self, window, first, cancel):
        self.window, self.cancel = window, cancel
        self.layout = Layout()
        self.layout.mode(first)
        self.footer = self.marker(first)
        self.last = first

    def marker(self, image):
        return signature(image,self.layout.coords(0,1061,200,1080))

    def frame(self):
        check_cancel(self.cancel)
        image = self.window.frame()
        if image.size != self.layout.size:
            raise CaptureError('分辨率已变化，采集停止。')
        return image

    def page(self, allow_simple=False):
        image = self.frame()
        mode = self.layout.mode(image)
        if (not allow_simple and mode!='detail') or np.abs(self.footer-self.marker(image)).mean()>1.5:
            raise CaptureError('战报或详情模式已切换，未保存。')
        self.last = image
        return image,mode

    def act(self, coords, delay, duration=0):
        check_cancel(self.cancel)
        self.window.gesture(self.layout.coords(*coords),self.cancel,duration)
        self.cancel.wait(delay)
        check_cancel(self.cancel)

    def gesture(self, action, coords, delay, duration=420):
        prev = self.last
        current,mode = self.page(allow_simple=True)
        if action=='tap':
            if coords != ((1770,55) if mode=='simple' else (1838,259)):
                raise CaptureError('详情按钮位置异常。')
            self.act(coords,delay)
            return
        if (mode!='detail' or action!='swipe' or len(coords)!=4 or coords[0]!=coords[2]
                or coords[0]!=802 or not 300<=min(coords[1::2])<=max(coords[1::2])<=850):
            raise CaptureError('战报滚动区域异常。')
        box = self.layout.coords(*RECT)
        if np.abs(signature(prev,box)-signature(current,box)).mean()>4:
            raise CaptureError('正文仍在移动，请勿自行滚动或切换战报。')
        self.act(coords,delay,duration)


class DesktopPanels(Panels):
    def __init__(self, guest):
        super().__init__(guest)
        self.stage = 'result'
        self.baseline = None
        self.portrait = None
        self.layout = Layout()

    def snap(self):
        image = self.guest.frame().resize((1920,1080))
        kind = self.kind(image)
        if kind=='result':
            if not self.layout.matches(image,'title'):
                raise PanelError('未确认战报标题')
            cards = [signature(image,(x-95,205,x+95,970)) for x in XS]
            if self.baseline is None:
                self.baseline = cards
                self.overview = image.copy()
            elif any(np.abs(a-b).mean()>5 for a,b in zip(cards,self.baseline)):
                raise PanelError('战果或卡位发生变化')
        if kind in ('attributes','gear'):
            portrait = signature(image,(80,100,900,940))
            if self.portrait is not None:
                a,b = portrait-portrait.mean(),self.portrait-self.portrait.mean()
                if ((a*b).mean() < .30*max(1,portrait.std()*b.std())):
                    raise PanelError('武将画面不一致，无法归属坐骑')
        return image

    def checked(self, expected):
        image = self.snap()
        if self.kind(image)!=expected:
            raise PanelError('战报页面发生变化')
        return image

    def tap(self,x,y,expected,delay=.32):
        # The shared six-card sequence determines the only allowed transition.
        source = self.stage
        allowed = {
            ('result','attributes'): {(cx,334) for cx in XS},
            ('attributes','item'): {(1212,618)},
            ('item','item'): {(282,445),(282,568)},
            ('item','attributes'): {(1668,134)},
            ('attributes','gear'): {(1856,392)},
            ('gear','result'): {(97,40)},
        }
        if (x,y) not in allowed.get((source,expected),()):
            raise PanelError('战果页面顺序异常')
        self.checked(source)
        if source=='result':
            self.portrait = None
        self.guest.act((x,y),delay)
        for wait in (0,.3,.55):
            if wait:self.guest.cancel.wait(wait)
            image = self.snap()
            if self.kind(image)==expected:
                if source=='result':
                    self.portrait=signature(image,(80,100,900,940))
                if expected=='gear' and not self.match(image,'mount'):
                    raise PanelError('未确认坐骑栏')
                self.stage=expected
                return image
        raise PanelError('游戏未切换至预期战果面板')


def capture_all(root, window, first, progress, cancel):
    guest=DesktopGuest(window,first,cancel)
    cap=Capture(root)
    _walk(cap,progress,cancel,guest=guest)
    count=len(cap.shifts)
    progress('panels',count,'详情已录完，正在打开战果。')
    last,_=guest.page()
    if not guest.layout.matches(last,'end'):
        raise CaptureError('已离开战斗结束页。')
    guest.act((139,1035),.65)
    panels=DesktopPanels(guest)
    panels.run(root/'panels',lambda i,msg:progress('panels',count,f'战果 {i+1}/6 · {msg}'))
    panels.checked('result')
    progress('panels',count,'已查看六将装备和坐骑，正在返回详情。')
    guest.act((698,1032),.65)
    guest.page(allow_simple=True)
    check_cancel(cancel)
    progress('ocr',count,'正在本机核对战果、阵容和战斗流水。')
    sub=root/'overview'
    sub.mkdir()
    overview=result(sub,panels.overview,progress,cancel)
    (root/'result.json').write_text(json.dumps(overview,ensure_ascii=False),encoding='utf-8')
    export(cap,cancel,progress)
