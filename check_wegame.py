"""Offline WeGame tests. No desktop access, game inputs or live account storage."""
import importlib
import json
import tempfile
import threading
import time
import unittest
from contextlib import nullcontext
from pathlib import Path
from unittest.mock import Mock, patch

from PIL import Image

import real_reports as rr
from mail_config import Problem

wg = importlib.import_module('battle-reader.wegame')
win = importlib.import_module('battle-reader.wegame_window')
reader = importlib.import_module('battle-reader.reader')
REAL = rr.LEGACY/'guest-20261226-221650'
NAMES = ('赵云','张飞','马超','典韦','郭嘉','曹操')


def rows():
    def row(x,y,text):
        return dict(x=x,y=y,text=text)
    data = [row(850,119,'大胜'), row(15,144,'兵力300/600'), row(1680,144,'0/600兵力')]
    for i,(x,name) in enumerate(zip(wg.XS,NAMES)):
        data.extend([row(x-96,519,name),row(x-100,558,'100/200' if i<3 else '0/200')])
    return data


class Checks(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.root = Path(tmp)
        self.enterContext(patch.object(rr,'STORE',self.root/'isolated'))
        self.enterContext(patch.object(rr,'JOBS',{}))
        self.cancel = threading.Event()
        self.cancel.wait = lambda _: False
        self.progress = Mock()

    def test_fields(self):
        result = wg.parse_result(rows(),NAMES)
        self.assertEqual(result['outcome'],'大胜')
        self.assertEqual(result['sides'][1]['members'][2],dict(name='曹操',remaining=0,total=200))
        for index,value in ((0,'未知'),(1,'兵力300/700'),(3,'无此武将'),(4,'201/200'),(6,'99/200')):
            data=rows()
            data[index]['text']=value
            with self.assertRaises(wg.CaptureError):wg.parse_result(data,NAMES)
        for data in (rows()[:-1],rows()+rows()[:1]):
            with self.assertRaises(wg.CaptureError):wg.parse_result(data,NAMES)

    def test_no_fallback_or_unauthorized_capture(self):
        with patch.object(wg,'windows') as capture, patch.object(rr,'collector') as mumu:
            for action in ('wegame','wegameProbe'):
                with self.assertRaises(Problem):rr.dispatch(2,dict(action=action,mode='wegame-result'),False)
            with self.assertRaises(Problem):rr.dispatch(2,dict(action='wegame',mode='incorrect'),True)
            capture.assert_not_called()
            mumu.assert_not_called()
        self.assertTrue(win.valid_size(1600,900))
        self.assertFalse(win.valid_size(1440,900))
        self.assertFalse(win.valid_size(800,450))

    def test_visibility_and_movement(self):
        w=win.Window.__new__(win.Window)
        w.u=Mock()
        w.bounds=Mock(side_effect=[win.NotVisible('遮挡'),(0,0,1600,900),(1,0,1600,900)])
        with patch.object(win,'blit') as blit:
            with self.assertRaises(win.NotVisible):w.frame()
            blit.assert_not_called()
            with self.assertRaises(wg.CaptureError):w.frame()
            blit.assert_called_once_with(w.u,0,0,1600,900)

    def test_bad_screen_or_cancel(self):
        window=Mock()
        window.frame.return_value=Image.new('RGB',(1600,900))
        with self.assertRaisesRegex(wg.CaptureError,'黑屏'):
            wg.next_frame(window,self.cancel,self.progress,0)
        window.frame.side_effect=win.NotVisible('最小化')
        with patch.object(wg.time,'monotonic',side_effect=[0,31]),self.assertRaisesRegex(wg.CaptureError,'超时'):
            wg.next_frame(window,self.cancel,self.progress,0)
        with self.assertRaises(wg.CaptureError):
            wg.result(self.root,window.frame.return_value,self.progress,self.cancel)
        self.assertFalse((self.root/'0000.png').exists())
        self.cancel.set()
        with self.assertRaises(wg.Cancelled):wg.next_frame(window,self.cancel,self.progress,0)

    def test_archive(self):
        window=Mock()
        image=Image.new('RGB',(1920,1080),'white')
        image.paste('black',(400,300,800,750))
        window.frame.return_value=image
        with patch.object(wg,'windows',return_value=nullcontext(window)), \
                patch.object(wg.Layout,'matches',return_value=True), \
                patch.object(wg.Panels,'kind',return_value='result'), \
                patch.object(wg,'recognize_battle',return_value=rows()), \
                patch.object(rr,'collector',side_effect=AssertionError('No ADB')):
            job=rr.dispatch(3,dict(action='wegame',mode='wegame-result'),True)
            for _ in range(200):
                if not job['running']:break
                time.sleep(.025)
                job=rr.status(3)
            self.assertEqual(job['stage'],'done',job)
        key=job['id']
        self.assertFalse(rr.history(2))
        self.assertIsNone(rr.panel_image(2,key,'result'))
        entry=rr.dispatch(3,dict(action='detail',id=key),False)
        self.assertEqual(entry['overview'],rr.history(3)[0]['overview'])
        self.assertEqual(entry['winner'],'unknown')
        self.assertEqual(entry['lines'],[])
        self.assertEqual(entry['attack'],[])
        self.assertEqual(entry['panels']['overview'],list(NAMES))
        with Image.open(rr.archive(3,key)/'panel-result.webp') as im:
            self.assertLess(max(im.getpixel((50,50))),5)
        with self.assertRaises(Problem):rr.analysis_payload(3,key)
        rr.dispatch(3,dict(action='remove',id=key,confirm=True),False)
        self.assertFalse(rr.history(3))

    def test_incomplete_detail(self):
        with self.assertRaises(Problem):
            rr.publish(1,'test','wegame-detail',rows=[dict(text='第一回合',x=30,y=10,page=0)])
        self.assertEqual(rr.history(1),[])

    @unittest.skipUnless((REAL/'first.png').is_file() and (REAL/'lines.json').is_file(),'no archived samples')
    def test_replay(self):
        steps=json.loads((REAL/'offsets.json').read_text())
        lines=json.loads((REAL/'lines.json').read_text(encoding='utf-8-sig'))
        with Image.open(REAL/'first.png') as im:first=im.convert('RGB')
        with Image.open(REAL/'last.png') as im:last=im.convert('RGB')
        for frame in (first,last):
            self.assertEqual(wg.Layout().mode(frame.resize((1600,900))),'detail')
        def frames():
            frame=first.copy()
            yield frame
            yield frame
            for i in range(1,len(steps)-1):
                with Image.open(REAL/f'{i:04}.png') as body:frame.paste(body,wg.RECT)
                yield frame
                yield frame
            yield last
            yield last
        window=Mock()
        window.frame.side_effect=frames()
        with patch.object(reader,'recognize_battle',return_value=lines):
            wg.details(self.root,window,first,self.progress,self.cancel)
        self.assertEqual(json.loads((self.root/'offsets.json').read_text()),steps)
        entry=rr.publish(1,'test','wegame-detail',folder=self.root)
        self.assertEqual((len(entry['attack']),len(entry['defense']),entry['rounds']),(3,3,6))
        self.assertEqual(entry['pages'],len(steps))
        self.assertEqual(entry['count'],958)


if __name__=='__main__':unittest.main()
