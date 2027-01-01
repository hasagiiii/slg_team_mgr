"""Manual WeGame reports. The player controls scrolling and page selection."""
import json
import re
import time
from pathlib import Path

import numpy as np
from PIL import Image

from .auto import CaptureError, Layout, RECT, _save, offset
from .panels import Panels, XS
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

    outcome = one(803, 1050, 60, 171, '惨败|战败|失败|惜败|大败|小败|完败|胜利|大胜|完胜|险胜|小胜|平局|战平|平手')[0]
    pattern = r'(\d{1,5})/(\d{1,5})'
    sides = [hp(0, 170, 144, '兵力'+pattern), hp(1570, 1850, 144, pattern+'兵力')]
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
    if mode not in ('wegame-result','wegame-detail'):
        raise CaptureError('请选择战果或详情。')
    root = Path(root)
    root.mkdir(parents=True, exist_ok=False)
    check_cancel(cancel)
    try:
        with windows() as window:
            frame = next_frame(window, cancel, progress, 0)
            if mode == 'wegame-result':
                return result(root, frame, progress, cancel)
            details(root, window, frame, progress, cancel)
    except (Cancelled, CaptureError):
        raise
    except Exception as exc:
        raise CaptureError('WeGame 采集失败，请检查游戏窗口、RapidOCR 和磁盘空间。') from exc
