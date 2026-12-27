"""Offline regression checks. Never run an ADB command or send device input."""
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

from PIL import Image
import auto

HERE = Path(__file__).resolve().parent
REAL = HERE / 'results/guest-20261226-221650'
SIMPLE = HERE / 'results/auto/top.png'
FOCUS = b'topResumedActivity=ActivityRecord{81c9916 u0 com.tencent.xsgryzq/.MainActivity t27}'


def templates():
    """One-time creation of the fixed-label atlas from the original sample."""
    parts = []
    for name, box in auto.BOXES.items():
        path = SIMPLE if name == 'simple' else REAL / ('last.png' if name == 'end' else 'first.png')
        with Image.open(path) as img:
            parts.append(img.crop(box))
    atlas = Image.new('RGB', (max(p.width for p in parts), sum(p.height for p in parts)))
    y = 0
    for part in parts:
        atlas.paste(part, (0, y))
        y += part.height
    atlas.save(HERE / 'report-ui.png', optimize=True)


def sample(keys, row=0):
    img = Image.new('RGB', (1920, 1080), '#333333')
    y = 0
    with Image.open(HERE/'report-ui.png') as atlas:
        for name, (l,t,r,b) in auto.BOXES.items():
            if name in keys or name in ('title', 'replay', 'tab', 'toggle'):
                img.paste(atlas.crop((0,y,r-l,y+b-t)), (l,t))
            y += b-t
    # Reproducible scrolling content away from header and footer.
    for j in range(55):
        yy = 250 + j*23 - row
        if 190 < yy < 914:
            img.paste('white', (300, yy, 390+j*5, yy+12))
    return img


def png(im):
    buffer = io.BytesIO()
    im.save(buffer, 'PNG')
    return buffer.getvalue()


class Tests(unittest.TestCase):
    def setUp(self):
        self.cancel = threading.Event()
        self.cancel.wait = lambda delay: False
        self.progress = []
        self.actions = []
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.addCleanup(patch.stopall)
        self.runner = patch.object(auto, 'local_run', side_effect=self.fake).start()
        self.panels=patch('panels.capture_results').start()
        patch.object(auto, 'ADB', Path(__file__)).start()
        self.activity = FOCUS
        self.images = iter([])

    def fake(self, cmd, *_, **kwargs):
        if cmd[1] == 'connect':
            self.assertFalse(kwargs['output'])
            return b'connected'
        if cmd[-1] == 'get-state':
            return b'device'
        if 'dumpsys' in cmd:
            return self.activity
        if 'screencap' in cmd:
            return png(next(self.images))
        if 'input' in cmd:
            self.actions.append(cmd[5:])
            return b''
        raise AssertionError('unexpected command')

    def collect(self):
        return auto.collect(self.root, lambda *args: self.progress.append(args), self.cancel)

    def test_probe(self):
        self.assertTrue(auto.probe()['ready'])
        self.assertEqual(self.runner.call_count, 2)
        self.runner.side_effect = FileNotFoundError('private-path')
        status = auto.probe()
        self.assertFalse(status['ready'])
        self.assertNotIn('private-path', status['message'])

    def test_foreground_and_invalid_screen(self):
        self.activity = FOCUS.replace(b'xsgryzq', b'other')
        with self.assertRaisesRegex(auto.CaptureError, '前台'):
            self.collect()
        self.activity = FOCUS
        img = sample(['detail'])
        img.paste('black', auto.BOXES['tab'])
        self.images = iter([img])
        with self.assertRaisesRegex(auto.CaptureError, '详情'):
            self.collect()
        self.assertEqual(self.actions, [])
        self.assertEqual(list(self.root.iterdir()), [])

    def test_cancel(self):
        self.cancel.set()
        with self.assertRaises(auto.Cancelled):
            self.collect()
        self.runner.assert_not_called()

    def test_cancel_after_first_frame(self):
        frame = sample(['detail','team','attack','defence'])
        frame.paste('red', (1790, 500, 1820, 530))
        self.images = iter([frame])
        def stop(stage, count, message):
            if count:
                self.cancel.set()
        with self.assertRaises(auto.Cancelled):
            auto.collect(self.root, stop, self.cancel)
        self.assertFalse(self.actions)
        self.assertTrue((self.root/'0000.png').exists())
        with Image.open(self.root/'0000.png') as saved:
            self.assertEqual(saved.size,(1920,1080))
            self.assertEqual(saved.tobytes(),frame.tobytes())
        self.assertEqual(json.loads((self.root/'viewport.json').read_text()),[190,985])
        self.assertEqual(json.loads((self.root/'offsets.json').read_text()), [795])

    def test_full_width_ocr_and_stitch(self):
        from ppocr import recognize_frame
        for width in (1280,1920,2560):
            scale=width/1920
            top,bottom=round(190*scale),round(985*scale)
            frame=Image.new('RGB',(width,round(1080*scale)),'black')
            frame.paste('red',(0,top,width,bottom))
            def ocr(strip,use_cls):
                self.assertEqual(strip.size,(width,bottom-top))
                self.assertEqual(strip.getpixel((width-1,0)),(255,0,0))
                def box(x,end,text):
                    return ([[x*scale,10],[end*scale,10],[end*scale,40],[x*scale,40]],text,.99)
                return [box(1040,1810,'武力/智力/统率'),box(1820,1860,'三')],None
            rows=list(recognize_frame(ocr,frame,1,[top,bottom]))
            self.assertEqual([r['text'] for r in rows],['武力/智力/统率'])
        cap=auto.Capture(self.root)
        cap.size,cap.body_top=frame.size,top
        auto._save(cap,frame,bottom-top)
        auto._save(cap,frame,400)
        self.assertEqual(cap.finish(),bottom-top+400)
        with Image.open(self.root/'long-001.png') as stitched:
            self.assertEqual(stitched.size,(width,bottom-top+400))
            self.assertEqual(stitched.getextrema(),((255,255),(0,0),(0,0)))

    @unittest.skipUnless((HERE/'.ocr-libs/rapidocr_onnxruntime').is_dir() and Path('C:/Windows/Fonts/msyh.ttc').exists(),
                         'requires local RapidOCR and Microsoft YaHei')
    def test_right_edge_with_local_ocr(self):
        from PIL import ImageDraw, ImageFont
        from reader import recognize_battle
        frame=Image.new('RGB',(1920,1080),'#393939')
        draw=ImageDraw.Draw(frame)
        font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',30)
        prefix='【弦惊】满级效果生效，【弓兵系】队伍武将武力/智力/'
        x=1790-round(draw.textlength(prefix,font=font))
        draw.text((x,480),prefix+'统率',font=font,fill='white')
        draw.text((x,525),'额外增加10点。',font=font,fill='white')
        draw.text((800,1010),'固定导航栏',font=font,fill='white')
        (self.root/'viewport.json').write_text('[190,985]')
        frame.save(self.root/'0000.png')
        rows=recognize_battle(self.root)
        text=''.join(r['text'] for r in rows)
        self.assertIn('统率',text)
        self.assertIn('额外增加10点',text)
        self.assertNotIn('导航',text)

    def test_invalid_overlap(self):
        self.images = iter([sample(['detail','team','attack','defence'])]+[sample(['detail'],2500)]*6)
        with self.assertRaisesRegex(auto.CaptureError, '对齐'):
            self.collect()
        self.assertEqual(len(self.actions), 5)
        self.assertTrue(all(int(a[4])>int(a[2]) for a in self.actions[1:]))
        self.assertFalse((self.root/'0001.png').exists())

    def frames(self, positions):
        # Distinct rows with no period. All positions share the same canvas.
        import random
        rng=random.Random(71)
        canvas=Image.new('RGB',(1680,3100),'#333333')
        for y in range(80,3050,35):
            for j in range(16):
                x=rng.randrange(20,1620)
                canvas.paste('white',(x,y,x+rng.randrange(3,27),y+rng.randrange(8,25)))
        for i,pos in enumerate(positions):
            img=sample(['detail','team'] if i==0 else ['detail'])
            img.paste(canvas.crop((0,pos,1680,pos+795)),(110,190))
            if i==0:
                top=sample(['detail','team','attack','defence'])
                for name in ('attack','defence'):
                    box=auto.BOXES[name]
                    img.paste(top.crop(box),box)
            if i>=len(positions)-3:
                box=auto.BOXES['end']
                img.paste(sample(['detail','end']).crop(box),box)
            yield img

    def run_path(self,positions,expected):
        self.images=self.frames(positions)
        with patch.object(auto,'export',return_value=1):self.collect()
        self.assertEqual(json.loads((self.root/'offsets.json').read_text()),[795]+expected)
        self.assertEqual(sum(expected),positions[-1])

    def test_recover_overscroll(self):
        self.run_path([0,470,1340,1340,1150,925,1260,1260,1260],[470,455,335])
        self.assertEqual([int(a[4])>int(a[2]) for a in self.actions[:5]], [False,False,True,True,False])
        self.assertEqual(self.actions[4][-1],'510')
        self.assertTrue(any('已重新对齐' in item[2] for item in self.progress))

    def test_recover_reverse_and_anchor(self):
        self.run_path([0,450,1200,1200,320,450,740,1080,1080,1080],[450,290,340])
        self.assertTrue(any('微调' in item[2] for item in self.progress))
        self.assertLess(int(self.actions[4][2])-int(self.actions[4][4]),205)

    def test_settling_recovers_without_rollback(self):
        self.run_path([0,810,505,910,910,910],[505,405])
        self.assertEqual(len(self.actions),4)

    def test_cancel_at_rollback(self):
        self.images=self.frames([0,880,880,640,640,640])
        def stop(stage,count,message):
            if '小幅回滚' in message:self.cancel.set()
        with self.assertRaises(auto.Cancelled):auto.collect(self.root,stop,self.cancel)
        self.assertEqual(len(self.actions),1)

    def test_fast_path(self):
        delays=[]
        self.cancel.wait=delays.append
        self.run_path([0,490,1000,1520,2000,2000,2000],[490,510,520,480])
        self.assertEqual(len(self.actions),6)
        cost=sum(int(a[-1])/1000 for a in self.actions)+sum(delays)
        self.assertLess(cost,6*(.565+.72)*.60)

    @unittest.skipUnless((REAL/'offsets.json').exists(), 'no archived samples')
    def test_real_skipped_page(self):
        # Overshoot by an entire frame at a round boundary. Recreate the
        # skipped frame on the rollback, then continue at normal offsets.
        steps=json.loads((REAL/'offsets.json').read_text())
        skipped=48
        self.assertGreater(steps[skipped]+steps[skipped+1],steps[0])
        def frames():
            with Image.open(REAL/'first.png') as first:
                frame=first.convert('RGB')
            yield frame
            for i in range(1,len(steps)-1):
                if i==skipped:
                    with Image.open(REAL/f'{i+1:04}.png') as wrong:
                        frame.paste(wrong,auto.RECT)
                    yield frame
                    yield frame
                with Image.open(REAL/f'{i:04}.png') as body:
                    frame.paste(body,auto.RECT)
                yield frame
            with Image.open(REAL/'last.png') as last:
                yield from [last.convert('RGB')]*3
        pages=frames()
        def next_page(guest,allow_simple=False):
            img=next(pages)
            return img,guest.layout.mode(img)
        def keep(cap,body,d):
            cap.shifts.append(d)
        cap=auto.Capture(self.root)
        with patch.object(auto.Guest,'page',next_page),patch.object(auto,'_save',keep):
            auto._walk(cap,lambda *args:self.progress.append(args),self.cancel)
        self.assertEqual(cap.shifts,steps)
        self.assertTrue(any('小幅回滚' in msg for _,_,msg in self.progress))
        self.assertEqual(sum(int(a[4])>int(a[2]) for a in self.actions),1)

    def test_leave_page_while_correcting(self):
        frames=list(self.frames([0,840,840,420,420,420]))
        frames[3].paste('black',auto.BOXES['tab'])
        self.images=iter(frames)
        with self.assertRaisesRegex(auto.CaptureError,'详情页'):
            self.collect()
        self.assertEqual(len(self.actions),2)
        self.assertFalse((self.root/'0001.png').exists())

    @unittest.skipUnless((REAL/'offsets.json').exists(), 'no archived samples')
    def test_full_replay(self):
        steps = json.loads((REAL/'offsets.json').read_text())
        def images():
            with Image.open(REAL/'first.png') as first:
                frame = first.convert('RGB')
            yield frame
            # Simulate a dropped swipe and then a complete series of report bodies.
            yield frame
            for i in range(1,len(steps)-1):
                with Image.open(REAL/f'{i:04}.png') as body:
                    frame.paste(body, auto.RECT)
                yield frame
            with Image.open(REAL/'last.png') as last:
                yield from [last.convert('RGB')] * 3
        self.images = images()
        # Exercise PNG decoding once above in other cases. Skip repeated PNG encoding here.
        def replay_frame(guest, allow_simple=False):
            img = next(self.images)
            return img, guest.layout.mode(img)
        def fake_ocr(root, cancel, progress):
            return json.loads((REAL/'lines.json').read_text(encoding='utf-8-sig'))
        with patch.object(auto.Guest, 'page', replay_frame), patch('reader.recognize_battle', fake_ocr):
            result = self.collect()
        self.assertTrue(result['ocr'])
        self.panels.assert_called_once()
        self.assertEqual(result['count'],len(steps))
        self.assertEqual(json.loads((self.root/'offsets.json').read_text()),steps)
        self.assertEqual(len((self.root/'report.txt').read_text(encoding='utf-8-sig').splitlines()),958)
        self.assertEqual(self.progress[-1][0], 'done')

    def test_ocr_failure(self):
        img = sample(['detail','team','attack','defence','end'])
        self.images = iter([sample(['simple']),sample(['detail']),img,img,img])
        with patch.object(auto,'export', side_effect=OSError('private-path')):
            result = self.collect()
        self.assertEqual([a[0] for a in self.actions], ['tap','tap','swipe','swipe'])
        self.assertFalse(result['ocr'])
        self.assertNotIn('private-path', str(result))
        self.assertEqual(json.loads((self.root/'offsets.json').read_text()), [795])
        self.assertEqual(json.loads((self.root/'lines.json').read_text()), [])
        self.assertTrue((self.root/'0000.png').exists())

    def test_ppocr_columns_and_icons(self):
        from ppocr import battle_lines
        def box(x,y,w,text):
            return ([[x,y],[x+w,y],[x+w,y+36],[x,y+36]],text,.99)
        boxes=[box(150,101,205,'【反制】(预备)。'),box(40,100,100,'【孙权】'),
               box(862,100,420,'这【周泰】的智力增加10(208.3)。'),
               box(862,149,420,'※【甘宁】的统率增加10(241.1)。'),
               box(790,220,42,'甲'),box(851,220,42,'乙')]
        rows=list(battle_lines(5,1680,boxes))
        self.assertEqual([r['text'] for r in rows],['【孙权】【反制】(预备)。',
            '【周泰】的智力增加10(208.3)。','【甘宁】的统率增加10(241.1)。','甲','乙'])
        self.assertEqual((rows[1]['page'],rows[1]['x'],rows[1]['y']),(5,862,118))

    def test_ppocr_archive_is_read_only(self):
        import reader
        rows=[dict(page=0,x=862,y=118,text='【周泰】')]
        (self.root/'0000.webp').touch()
        (self.root/'lines.json').write_text('[]')
        def worker(cmd,cancel,timeout,cwd,output,tick):
            self.assertEqual(Path(cmd[2]).name,'ppocr.py')
            self.assertEqual(cmd[-2:],[str(self.root.resolve()),'.webp'])
            (Path(cwd)/'progress').write_bytes(b'.')
            tick()
            (Path(cwd)/'lines.json').write_text(json.dumps(rows))
        calls=[]
        with patch.object(reader,'local_run',worker):
            self.assertEqual(reader.recognize_battle(self.root,suffix='.webp',progress=lambda *a:calls.append(a)),rows)
        self.assertEqual(calls,[('ocr',1,'PP-OCRv4 本机识别 1 / 1')])
        self.assertEqual((self.root/'lines.json').read_text(),'[]')

    def test_ocr_reads_original_frames(self):
        import reader
        original=self.root/'0000.png'
        sample(['detail']).save(original)
        rows=[dict(page=0,x=50,y=60,text='【锥形阵】')]
        def recognize(cmd,cancel,timeout,cwd,output):
            work=Path(cwd)
            self.assertEqual(work.parent,self.root)
            self.assertIn("$frameDir = '..'",cmd[-1])
            self.assertFalse(list(work.glob('*.png')))
            (work/'lines.json').write_text(json.dumps(rows),encoding='utf-8-sig')
        with patch.object(reader,'local_run',recognize):
            self.assertEqual(reader.recognize(self.root),rows)
        self.assertTrue(original.exists())
        self.assertEqual(json.loads((self.root/'lines.json').read_text(encoding='utf8')),rows)

    def test_no_fabricated_end(self):
        img = sample(['detail','team','attack','defence'])
        self.images = iter([img,img,img])
        with self.assertRaisesRegex(auto.CaptureError,'未找到'):
            self.collect()

    @unittest.skipUnless((REAL/'first.png').exists() and SIMPLE.exists(), 'no archived samples')
    def test_resolution(self):
        for width in [960,1280,1440,1600,1920,2560]:
            with self.subTest(width=width):
                layout = auto.Layout()
                for path,mode in [(REAL/'first.png','detail'),(REAL/'last.png','detail'),(SIMPLE,'simple')]:
                    with Image.open(path) as im:
                        img = im.convert('RGB').resize((width,width*9//16))
                    self.assertEqual(layout.mode(img),mode)
                    checks = ['end'] if path.name == 'last.png' else ['attack','defence','team']
                    for key in checks:
                        self.assertTrue(layout.matches(img,key), key)

    @unittest.skipUnless((REAL/'offsets.json').exists(), 'no archived samples')
    def test_real(self):
        steps = json.loads((REAL/'offsets.json').read_text())
        prev = None
        for i, expected in enumerate(steps):
            with Image.open(REAL / f'{i:04}.png') as src:
                frame = src.convert('RGB')
            if prev is not None:
                self.assertEqual(auto.offset(prev, frame), expected, i)
            prev = frame
        self.assertEqual(auto.offset(prev, prev), 0)
        self.assertEqual(sum(steps),43451)


if __name__ == '__main__':
    if '--make-template' in sys.argv:
        templates()
        sys.argv.remove('--make-template')
    unittest.main()
