"""Local-only reader for a manually selected scrolling log."""
import io
import json
import re
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent


class Cancelled(RuntimeError):
    """The user requested that the current capture stop."""


def check_cancel(cancel):
    if cancel is not None and cancel.is_set():
        raise Cancelled('采集已取消')


def local_run(cmd, cancel, timeout, cwd=None, output=True):
    """Bound child process lifetime, including a cancelled OCR operation."""
    check_cancel(cancel)
    with subprocess.Popen(cmd, cwd=cwd, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE if output else subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL,
                          creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)) as proc:
        deadline = time.monotonic() + timeout
        try:
            while True:
                check_cancel(cancel)
                if time.monotonic() >= deadline:
                    raise TimeoutError('本地处理超时')
                try:
                    data, _ = proc.communicate(timeout=.25)
                    break
                except subprocess.TimeoutExpired:
                    continue
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
        check_cancel(cancel)
        if proc.returncode:
            raise RuntimeError('本地程序执行失败')
        return data


def feature(img):
    # Horizontal edges retain the text while suppressing the background.
    a = np.asarray(img.convert('L').resize((min(480, img.width), img.height)), dtype=np.float32)
    a = np.abs(np.diff(a, axis=1))
    a = np.clip(a - 8, 0, 95)
    return a[:, :a.shape[1] // 8 * 8].reshape(img.height, -1, 8).mean(axis=2)


def displacement(a, b):
    h = len(a)
    if a.shape != b.shape or min(a.std(), b.std()) < .7:
        return None
    # Normalized correlation over the overlapping rows at each offset.
    a = a - a.mean(axis=0)
    b = b - b.mean(axis=0)
    n = 2 * h
    freq = np.fft.rfft(a, n, axis=0) * np.fft.rfft(b, n, axis=0).conj()
    ds = np.arange(0, int(h * .77))
    dot = np.fft.irfft(freq.sum(axis=1), n)[ds]
    aa = np.cumsum((a * a).sum(axis=1)[::-1])[::-1][ds]
    bb = np.cumsum((b * b).sum(axis=1))[h - ds - 1]
    scores = dot / np.sqrt(np.maximum(aa * bb, 1))
    d = int(scores.argmax())
    if scores[d] < .72:
        return None
    if d < 3:
        return 0
    if scores[d] - scores[np.abs(ds - d) > 4].max() < .045:
        return None
    return d


class Capture:
    def __init__(self, root):
        self.root = root
        self.last = None
        self.shifts = []
        self.misses = 0
        self.closed = False

    def frame(self, im):
        if self.closed:
            raise ValueError('采集已完成')
        f = feature(im)
        if self.last is None:
            if f.std() < .7:
                return '选区没有清晰文字，请检查画面'
            self.size = im.size
            d = im.height
        else:
            if self.size != im.size:
                raise ValueError('窗口尺寸改变，请保持原尺寸')
            d = displacement(self.last, f)
            if d is None:
                self.misses += 1
                return '未对齐，请向上回滚至上一段，再慢慢下翻'
            if d == 0:
                return '当前位置已记录'
            if d < im.height // 10:
                return '已对齐，可继续向下滚动'
        self.root.mkdir(exist_ok=True, parents=True)
        im.save(self.root / f'{len(self.shifts):04}.png', compress_level=2)
        self.shifts.append(d)
        self.last = f
        self.misses = 0
        return '已记录，可继续向下滚动'

    def finish(self, tail=None):
        if not self.shifts or self.closed:
            raise ValueError('请先采集正文')
        if tail is not None and tail.size == self.size:
            d = displacement(self.last, feature(tail))
            if d and d < tail.height // 10:
                tail.save(self.root / f'{len(self.shifts):04}.png')
                self.shifts.append(d)
            elif d is None or d:
                self.frame(tail)
        self.closed = True
        w, h = self.size
        y = 0
        tiles = []
        for i, d in enumerate(self.shifts):
            with Image.open(self.root / f'{i:04}.png') as im:
                # Place seams inside the overlap to avoid the clipped edge of a scroll view.
                top = (h - d) // 2
                bottom = h if i + 1 == len(self.shifts) else (h + self.shifts[i+1]) // 2
                tiles.append((y, im.crop((0, top, w, bottom))))
                y += bottom - top
        for p, start in enumerate(range(0, y, 14000)):
            end = min(start + 14000, y)
            out = Image.new('RGB', (w, end - start))
            for pos, tile in tiles:
                if pos < end and pos + tile.height > start:
                    out.paste(tile, (0, pos - start))
            out.save(self.root / f'long-{p+1:03}.png')
        return y


def recognize(root, cancel=None):
    # Each original frame has context above and below the seam. Select OCR lines by midpoint.
    # Read the original frames in place. Only the JSON output needs staging.
    check_cancel(cancel)
    with tempfile.TemporaryDirectory(dir=root) as work:
        local_run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
                   "$frameDir = '..'\n" + (HERE / 'ocr.ps1').read_text(encoding='utf-8')], cancel, 600, cwd=work, output=False)
        lines = json.loads((Path(work) / 'lines.json').read_text(encoding='utf-8-sig'))
        if not isinstance(lines, list):
            raise ValueError('无法读取文字识别结果')
        check_cancel(cancel)
        output = Path(work) / 'lines.json'
        output.write_text(json.dumps(lines, ensure_ascii=False), encoding='utf-8')
        output.replace(root / 'lines.json')
    return lines


def export(cap, cancel=None):
    root = cap.root
    offsets = root / 'offsets.json'
    tmp = root / 'offsets.json.tmp'
    tmp.write_text(json.dumps(cap.shifts), encoding='utf-8')
    tmp.replace(offsets)
    lines = recognize(root, cancel)
    result = []
    h = cap.shifts[0]
    for row in lines:
        i, cy = row['page'], row['y']
        if cy < (h - cap.shifts[i]) // 2 or (i + 1 < len(cap.shifts) and cy >= (h + cap.shifts[i+1]) // 2):
            continue
        text = re.sub(r'(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])', '', row['text'])
        result.append((sum(cap.shifts[:i+1]) - h + cy, text))
    result.sort()
    (root / 'report.txt').write_text('\n'.join(t for _, t in result), encoding='utf-8-sig')
    return len(result)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, data, kind='application/json', status=200):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path != '/' or self.headers.get('Host') != self.server.host:
            return self.send_error(404)
        self.reply((HERE / 'index.html').read_bytes(), 'text/html')

    def do_POST(self):
        if (self.headers.get('Host') != self.server.host or
                self.headers.get('Origin') != 'http://' + self.server.host or
                self.path not in ('/frame', '/finish') or self.headers.get('Content-Type') != 'image/png'):
            return self.send_error(403)
        try:
            n = int(self.headers.get('Content-Length', '0'))
            if not 0 <= n <= 24000000:
                raise ValueError('画面太大')
            im = None
            if n:
                im = Image.open(io.BytesIO(self.rfile.read(n)), formats=['PNG'])
                if not (160 <= im.width <= 4096 and 100 <= im.height <= 3000):
                    raise ValueError('请调整正文选区范围')
                im = im.convert('RGB')
            with self.server.guard:
                cap = self.server.cap
                if self.path == '/frame':
                    msg = cap.frame(im)
                else:
                    height = cap.finish(im)
                    msg = f'已保存 {height} 像素长图。'
                    if cap.misses:
                        msg += '末段未能对齐，请核对末尾。'
                    try:
                        count = export(cap)
                        msg += f'识别 {count} 行，请对照原图核实数字。'
                    except Exception as exc:
                        print(exc, flush=True)
                        msg += '文字识别未完成，已保留图片。'
                    msg += ' 结果目录 ' + str(cap.root)
                    print(msg, flush=True)
                self.reply(dict(message=msg, count=len(cap.shifts), warn=cap.misses > 0))
                if cap.closed:
                    threading.Thread(target=self.server.shutdown, daemon=True).start()
        except Exception as exc:
            self.reply(dict(error=str(exc)), status=400)


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as service:
        service.host = '127.0.0.1:' + str(service.server_port)
        service.cap = Capture(HERE / 'results' / datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
        service.guard = threading.Lock()
        url = 'http://' + service.host + '/'
        print(url, flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(url)
        service.serve_forever()
