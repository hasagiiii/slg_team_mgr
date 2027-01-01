"""Collect the active MuMu battle report. Run as a script to also render long images."""
import io
import json
import re
import sys
import threading
from datetime import datetime
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image

if __package__:
    from .reader import HERE, Cancelled, Capture, check_cancel, export, local_run
else:
    from reader import HERE, Cancelled, Capture, check_cancel, export, local_run

ADB = Path('D:/TapTap/Support/android_emulator/engine/nx_main/adb.exe')
DEVICE = '127.0.0.1:16416'
# Matching excludes the fixed round selector. Saved frames retain the whole game.
RECT = (110, 190, 1790, 985)
# The top right button names the view it switches TO. Keep both templates.
BOXES = {
    'title': (61, 7, 251, 72), 'tab': (623, 998, 787, 1072),
    'replay': (1017, 1006, 1164, 1065), 'toggle': (1696, 36, 1744, 73),
    'simple': (1751, 37, 1820, 72), 'detail': (1751, 37, 1820, 72),
    'team': (884, 132, 1036, 175), 'attack': (150, 201, 308, 235),
    'defence': (1014, 201, 1173, 235), 'end': (878, 929, 1041, 974),
}
_guard = threading.Lock()


class CaptureError(RuntimeError):
    """Safe to return to the caller, unlike raw subprocess or filesystem errors."""


def _command(cancel, *args):
    try:
        # On first use the ADB daemon may inherit the client's stdout handle.
        # Connecting needs only the return code, followed by a get-state check.
        return local_run([str(ADB), *args], cancel, 12, output=args[0] != 'connect')
    except Cancelled:
        raise
    except Exception:
        raise CaptureError('无法与本机 MuMu 通信，请检查模拟器和 ADB 连接。') from None


def _connect(cancel):
    if not ADB.is_file():
        raise CaptureError('未找到 TapTap 自带的 MuMu ADB，请检查模拟器安装位置。')
    # Some ADB versions exit successfully even on a refused connection.
    _command(cancel, 'connect', DEVICE)
    if _command(cancel, '-s', DEVICE, 'get-state').strip() != b'device':
        raise CaptureError('本机 MuMu 实例未就绪，请检查模拟器是否已开启。')


def probe():
    """Check only the local emulator transport. Do not capture or send guest input."""
    try:
        _connect(None)
        return {'ready': True, 'message': '已连接本机 MuMu，请打开游戏战报的「详情」页。'}
    except CaptureError as exc:
        return {'ready': False, 'message': str(exc)}
    except Exception:
        return {'ready': False, 'message': '本机 MuMu 连接检查失败。'}


def offset(prev, cur):
    """Match glyph edges across frames. Reject weak and ambiguous overlaps."""
    if prev.size != cur.size:
        return None
    h = prev.height

    def edges(im):
        a = np.float32(im.convert('L'))
        x = np.clip(np.abs(np.diff(a[:, ::2], axis=1)) - 12, 0, 120)
        return x[:, :x.shape[1] // 4 * 4].reshape(h, -1, 4).sum(2)

    x, y = edges(prev), edges(cur)
    n = h * 2
    ds = np.arange(int(h * .84))
    freq = np.fft.rfft(x, n, axis=0) * np.fft.rfft(y, n, axis=0).conj()
    dots = np.fft.irfft(freq.sum(1), n)[ds]
    norm = np.cumsum((x*x).sum(1)[::-1])[::-1][ds] * np.cumsum((y*y).sum(1))[h-ds-1]
    s = dots / np.sqrt(np.maximum(norm, 1))
    best = int(s.argmax())
    margin = s[best] - s[np.abs(ds-best) > 5].max()
    if s[best] < .72 or (margin < .02 and best > 2):
        return None
    return 0 if best < 3 else best


class Layout:
    """Compare small, fixed UI elements in 1920×1080 coordinates."""
    def __init__(self):
        self.templates = {}
        with Image.open(HERE / 'report-ui.png') as atlas:
            y = 0
            for name, (l, t, r, b) in BOXES.items():
                self.templates[name] = np.float32(atlas.crop((0, y, r-l, y+b-t)))
                y += b-t
        self.size = None
        self.scale = 1

    def coords(self, *values):
        return tuple(round(x * self.scale) for x in values)

    def matches(self, img, name):
        anchor = self.templates[name]
        patch = img.crop(self.coords(*BOXES[name])).resize((anchor.shape[1], anchor.shape[0]))
        a = np.float32(patch)
        # Correlation tolerates antialiasing. An absolute test also rejects dimmed dialogs.
        u, v = a - a.mean(), anchor - anchor.mean()
        similarity = (u*v).mean() / max(1, a.std() * anchor.std())
        return similarity >= .78 and np.abs(a-anchor).mean() <= 27

    def mode(self, img):
        if self.size is None:
            if not (960 <= img.width <= 4096 and abs(img.width * 9 / 16 - img.height) <= 1):
                raise CaptureError('需要横屏 16:9 的模拟器分辨率，建议使用 1920×1080。')
            self.size, self.scale = img.size, img.width / 1920
        if self.size != img.size:
            raise CaptureError('采集过程中分辨率发生变化，已停止。')
        if not all(self.matches(img, name) for name in ('title', 'tab', 'replay', 'toggle')):
            raise CaptureError('未确认战报详情页，请打开「战报 → 详情」并关闭浮窗。')
        simple = self.matches(img, 'simple')
        detail = self.matches(img, 'detail')
        if simple == detail:
            raise CaptureError('无法确认战报显示模式，请检查右上角的切换按钮。')
        return 'simple' if simple else 'detail'


class Guest:
    def __init__(self, cancel):
        self.cancel = cancel
        self.layout = Layout()

    def adb(self, *args):
        check_cancel(self.cancel)
        return _command(self.cancel, '-s', DEVICE, *args)

    def active(self):
        activity = self.adb('shell', 'dumpsys', 'activity', 'activities')
        resumed = [s for s in activity.splitlines() if b'topResumedActivity=' in s]
        if len(resumed) != 1 or not re.search(rb'\scom\.tencent\.xsgryzq/\.MainActivity(?:\s|})', resumed[0]):
            raise CaptureError('请将《新三国：荣耀再起》置于模拟器前台。')

    def page(self, allow_simple=False):
        self.active()
        with Image.open(io.BytesIO(self.adb('exec-out', 'screencap', '-p')), formats=['PNG']) as src:
            img = src.convert('RGB')
        mode = self.layout.mode(img)
        if not allow_simple and mode != 'detail':
            raise CaptureError('战报未处于详细模式，已停止。')
        return img, mode

    def gesture(self, action, coords, delay, duration=420):
        self.active()
        args = [str(x) for x in self.layout.coords(*coords)]
        if action == 'swipe':
            args.append(str(duration))
        self.adb('shell', 'input', action, *args)
        self.cancel.wait(delay)
        check_cancel(self.cancel)

    def top(self):
        img, mode = self.page(allow_simple=True)
        if mode == 'simple':
            self.gesture('tap', (1770, 55), .9)
            img, _ = self.page()
        if not self.at_top(img):
            self.gesture('tap', (1838, 259), 1.2)
            img, _ = self.page()
            if not self.at_top(img):
                raise CaptureError('无法定位战报开头，请先切换到队伍信息。')
        return img

    def at_top(self, img):
        return all(self.layout.matches(img, key) for key in ('team', 'attack', 'defence'))


def _save(cap, image, shift):
    image.save(cap.root / f'{len(cap.shifts):04}.png', compress_level=2)
    cap.shifts.append(shift)
    tmp = cap.root / 'offsets.json.tmp'
    tmp.write_text(json.dumps(cap.shifts), encoding='utf-8')
    tmp.replace(cap.root / 'offsets.json')


def _realign(guest, prev, box, count, progress, cancel):
    """Keep the last committed frame fixed while searching for a shorter step."""
    progress('aligning', count, f'第 {count} 张之后未对齐，等待画面停稳后重试。')
    cancel.wait(.32)
    check_cancel(cancel)
    img, _ = guest.page()
    body = img.crop(box)
    for trial in range(5):
        d = offset(prev, body)
        if d is not None:
            return img, body, d
        if trial == 4:
            break
        # Negative displacement means that the rollback passed the anchor. Do
        # not append a backwards frame, even when its overlap is excellent.
        back = offset(body, prev)
        if back is not None and back > 0:
            distance = min(175, max(68, round((back / guest.layout.scale + 105) * .52)))
            coords = (802, 745, 802, 745-distance)
            direction = '回滚过头，向前微调'
        else:
            distance = (98, 128, 155, 175)[trial]
            coords = (802, 430, 802, 430+distance)
            direction = '小幅回滚'
        progress('aligning', count, f'已保留 {count} 张，{direction}并重新对齐（{trial+1}/4）。')
        check_cancel(cancel)
        guest.gesture('swipe', coords, .42, 390)
        img, _ = guest.page()
        body = img.crop(box)
    raise CaptureError(f'第 {count} 张之后已重截并尝试 4 次回滚校正，仍无法对齐。请检查战报是否被遮挡。')


def _walk(cap, progress, cancel, one=False, *, guest=None):
    if guest is None:
        guest = Guest(cancel)
    img = guest.top()
    layout = guest.layout
    box = layout.coords(*RECT)
    prev = img.crop(box)
    check_cancel(cancel)
    cap.size = img.size
    cap.body_top = box[1]
    (cap.root / 'viewport.json').write_text(json.dumps([box[1], box[3]]), encoding='utf-8')
    _save(cap, img, prev.height)
    progress('capturing', 1, '已确认详细模式，正在采集战报。')
    step, stationary, cautious, retries = 205, 0, 0, 0
    for _ in range(420):
        check_cancel(cancel)
        # Keep the normal drag velocity close to the old one to limit inertia.
        # After a correction, use smaller drags with more settling time.
        slow = cautious > 0
        duration, delay = (510, .46) if slow else (420, .24)
        guest.gesture('swipe', (802, 820, 802, 820-step), delay, duration)
        img, _ = guest.page()
        body = img.crop(box)
        d = offset(prev, body)
        corrected = d is None
        if corrected:
            img, body, d = _realign(guest, prev, box, len(cap.shifts), progress, cancel)
            cautious, step = 3, max(115, min(190, round(step * .72)))
            if d == 0:
                # A rollback to exactly the last frame is a retry, never EOF.
                retries += 1
                stationary = 0
                if retries > 2:
                    raise CaptureError('多次校正后仍回到同一位置，请检查战报滚动区域。')
                continue
        if d == 0:
            stationary += 1
            cautious = max(cautious, 1)
            if stationary >= 2:
                if not layout.matches(img, 'end'):
                    raise CaptureError('页面停止滚动，但未找到「战斗结束」，采集不完整。')
                return guest
        else:
            stationary = retries = 0
            check_cancel(cancel)
            _save(cap, img, d)
            prev = body
            if not corrected:
                # Do not learn from a recovery gesture or accelerate sharply
                # after an unusually short move (for example at the bottom).
                if d > prev.height * .75:
                    cautious = 3
                elif cautious:
                    cautious -= 1
                target = .47 if cautious else .65
                factor = min(1.12, max(.72, target * prev.height / d))
                step = max(105, min(300, round(step * factor)))
                if cautious:step = min(step, 215)
            mode = '已重新对齐，减速采集' if corrected else '稳速采集' if cautious else '自动采集'
            progress('capturing', len(cap.shifts), f'{mode} · 已保存 {len(cap.shifts)} 张战报截图。')
        if one:
            return
    raise CaptureError('超过单场采集上限，未确认战斗结束。')


def _collect(root, progress, cancel, *, cli=False, one=False):
    if not _guard.acquire(blocking=False):
        raise CaptureError('已有战报正在采集。')
    try:
        check_cancel(cancel)
        root = Path(root)
        root.mkdir(exist_ok=True, parents=True)
        if any(root.glob('[0-9][0-9][0-9][0-9].png')) or any((root / p).exists() for p in ('offsets.json', 'lines.json')):
            raise CaptureError('此处已有战报，请为新采集使用独立目录。')
        progress('connecting', 0, '正在连接本机 MuMu。')
        _connect(cancel)
        cap = Capture(root)
        guest = _walk(cap, progress, cancel, one)
        check_cancel(cancel)
        count = len(cap.shifts)
        if one:
            return {'count': count, 'ocr': False, 'message': '试翻结束。'}
        if __package__:
            from .panels import capture_results
        else:
            from panels import capture_results
        capture_results(guest,root,progress,count)
        if cli:
            cap.finish()
        progress('ocr', count, '已到达战斗结束，正在本机使用 PP-OCRv4 识别战报。')
        check_cancel(cancel)
        try:
            ok = export(cap, cancel, progress) > 0
        except Cancelled:
            raise
        except Exception:
            ok = False
        check_cancel(cancel)
        if not ok and not (root / 'lines.json').exists():
            (root / 'lines.json').write_text('[]', encoding='utf-8')
        message = '采集及识别已完成。' if ok else '已保留全部截图，文字识别未完成，请检查 RapidOCR 安装。'
        progress('done', count, message)
        return {'count': count, 'ocr': ok, 'message': message}
    except (Cancelled, CaptureError):
        raise
    except Exception:
        raise CaptureError('采集失败，请检查本机存储空间、模板和模拟器状态。') from None
    finally:
        _guard.release()


def collect(root: Path, progress: Callable[[str, int, str], None], cancel: threading.Event):
    """Write numbered PNGs, offsets.json and lines.json. An OCR failure is recoverable."""
    return _collect(root, progress, cancel)


def run():
    root = HERE / 'results' / datetime.now().strftime('guest-%Y%m%d-%H%M%S')
    try:
        _collect(root, lambda stage, count, msg: print(msg, flush=True), threading.Event(),
                 cli=True, one='--one' in sys.argv)
    except (CaptureError, Cancelled) as exc:
        raise SystemExit(str(exc)) from None


if __name__ == '__main__':
    run()
