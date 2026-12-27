"""Local PaddleOCR (PP-OCRv4) worker for numbered battle log frames."""
import json
import os
import re
import sys
from pathlib import Path


def strip_icon(text, x, width):
    # The crossed-swords and spear icons sit just before the hero label.
    if x % (width / 2) < width * .09:
        return re.sub(r'^[这、※《](?=【)', '', text)
    return text


def battle_lines(page, width, boxes, *, full_frame=False):
    # Fragments of a single line can be separate detections. Merge by baseline
    # and gap within a column only. Keep original pixel coordinates for proofs.
    parts = []
    for points, text, _score in boxes:
        xs, ys = zip(*points)
        left, right = min(xs), max(xs)
        # Ignore the fixed round selector by its starting x. Text extending
        # into the same area from the battle log must keep its entire box.
        if full_frame and left >= width * 1800 / 1920:
            continue
        height = max(ys) - min(ys)
        text = ''.join(text.split())
        if text and height > 0:
            parts.append(((min(ys) + max(ys)) / 2, left, right, height, text))
    rows = []
    for cy, x, end, height, text in sorted(parts, key=lambda p: p[1]):
        for row in reversed(rows):
            if ((x < width / 2) == (row['x'] < width / 2)
                    and abs(cy - row['y']) <= .35 * min(height, row['height'])
                    and -.25 * height <= x - row['end'] <= 1.5 * height):
                row['text'] += text
                row['end'] = end
                break
        else:
            rows.append(dict(page=page, x=x, y=cy, text=text, end=end, height=height))
    for row in sorted(rows, key=lambda r: (r['y'], r['x'])):
        del row['end'], row['height']
        row['text'] = strip_icon(row['text'], row['x'], width)
        yield row


def recognize_frame(engine, image, page, viewport):
    # Keep y relative to the scrolling strip for overlap removal. The archive
    # translates it to the original game screenshot after selecting the rows.
    if viewport is not None:
        top, bottom = viewport
        if not 0 <= top < bottom <= image.height:
            raise ValueError('战报正文区域超出截图')
        image = image.crop((0, top, image.width, bottom))
    boxes, _ = engine(image.convert('RGB'), use_cls=False)
    return battle_lines(page, image.width, boxes or [], full_frame=viewport is not None)


def directml_device():
    """Ask D3D12 to validate its default hardware adapter without allocating it."""
    if sys.platform != 'win32':
        return False
    import ctypes
    from uuid import UUID
    try:
        # ID3D12Device, D3D_FEATURE_LEVEL_11_0. A null output returns S_FALSE on success.
        iid = UUID('189819f1-1db6-4b57-be54-1821339b85f7').bytes_le
        return ctypes.WinDLL('d3d12.dll').D3D12CreateDevice(None, 0xb000, iid, None) >= 0
    except (OSError, AttributeError):
        return False


class BattleOCR:
    def __init__(self, factory, providers):
        self.factory = factory
        self.options = dict(intra_op_num_threads=min(8, max(1, (os.cpu_count() or 4) // 2)),
                            inter_op_num_threads=1, use_cls=False)
        for provider, flag, label in [('CUDAExecutionProvider', 'cuda', 'CUDA'),
                                      ('DmlExecutionProvider', 'dml', 'DirectML')]:
            if provider not in providers:
                continue
            try:
                engine = factory(**self.options, **{f'det_use_{flag}': True, f'rec_use_{flag}': True})
                # A registered provider may still fail to load its driver. Verify both models.
                sessions = (engine.text_det.infer.session, engine.text_rec.session.session)
                if not all(s.get_providers()[0] == provider for s in sessions):
                    continue
                for session in sessions:
                    session.disable_fallback()  # retry the whole frame, not part of a model
                self.engine, self.device = engine, label
                return
            except Exception:
                continue
        self.use_cpu()

    def use_cpu(self):
        self.device = 'CPU'
        self.engine = self.factory(**self.options)

    def __call__(self, image, **kwargs):
        try:
            return self.engine(image, **kwargs)
        except Exception:
            if self.device == 'CPU':
                raise
        self.use_cpu()
        return self.engine(image, **kwargs)


def run(root, suffix, *, cpu_only=False):
    # Only the worker uses these binary dependencies. Do not shadow the web
    # server's numpy/Pillow or import ONNX Runtime on ordinary page loads.
    libs = Path(__file__).resolve().parent / '.ocr-libs'
    sys.path.insert(0, str(libs))
    device = Path('device')
    if not cpu_only and (libs / 'dml' / 'onnxruntime').is_dir() and directml_device():
        device.write_text('probe', encoding='ascii')
        sys.path.insert(0, str(libs / 'dml'))
    import onnxruntime as ort
    from rapidocr_onnxruntime import RapidOCR
    from PIL import Image

    providers = [] if cpu_only else ort.get_available_providers()
    if 'CUDAExecutionProvider' in providers or 'DmlExecutionProvider' in providers:
        device.write_text('probe', encoding='ascii')
    engine = BattleOCR(RapidOCR, providers)
    device.write_text(engine.device, encoding='ascii')
    meta = root / 'viewport.json'
    viewport = json.loads(meta.read_text(encoding='utf-8')) if meta.is_file() else None
    lines = []
    for path in sorted(root.glob('[0-9]' * 4 + suffix)):
        if path.resolve().parent != root or len(lines) > 48000:
            raise ValueError('无效的战报截图或行数')
        with Image.open(path, formats=[suffix[1:].upper()]) as image:
            if image.width > 4096 or image.height > 3000:
                raise ValueError('战报截图尺寸超限')
            previous = engine.device
            lines.extend(recognize_frame(engine, image, int(path.stem), viewport))
            if previous != engine.device:
                device.write_text(engine.device, encoding='ascii')
        # One byte per completed page, so the parent never reads a partial number.
        with open('progress', 'ab') as marker:
            marker.write(b'.')
    if not lines:
        raise ValueError('没有识别到战报文字')
    Path('lines.json').write_text(json.dumps(lines, ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    run(Path(sys.argv[1]).resolve(), sys.argv[2], cpu_only='--cpu' in sys.argv[3:])
