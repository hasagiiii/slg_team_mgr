"""Offline checks for normalized battle-result equipment panels."""
import sys
import unittest
import threading
from unittest.mock import patch
from pathlib import Path
from PIL import Image
import panel_gear as pg

FIXTURE=Path(__file__).resolve().parent/'.scratch/hero-panels'


def inspect_samples():
    files=sorted((FIXTURE/'live').glob('*-gear.png')) or [FIXTURE/'gear.png']
    images=[Image.open(p).convert('RGB') for p in files]
    for path,im in zip(files,images):
        print(path.name,[(kind,pg._quality(im,kind),pg._ratings(im,kind)[:3]) for kind in pg.ICONS])
    for line in pg._ocr(images,None):
        if line['y']%740>475:print(line['page'],round(line['x']),round(line['y']),line['text'].replace(' ',''))
    for i,kit in enumerate(pg.read_gear(images)):print(i,kit)


class TestGear(unittest.TestCase):
    def test_empty_slots(self):
        with patch.object(pg,'_ocr',return_value=[]):
            self.assertEqual(pg.read_gear([Image.new('RGB',(1920,1080),'#555555')]),[{}])

    def test_inconsistent_number(self):
        details=[[(75,'智力+5.67')],[(75,'智力+5.68')],[(75,'先攻+4，5')]]
        self.assertEqual(pg._details(pg.ITEMS['32008'],details),({},[None,None]))

    def test_cancel(self):
        flag=threading.Event()
        flag.set()
        with patch.object(pg,'_ocr') as recognize:
            with self.assertRaises(pg.importlib.import_module('battle-reader.reader').Cancelled):
                pg.read_gear([Image.new('RGB',(1920,1080))],flag)
            recognize.assert_not_called()

    @unittest.skipUnless((FIXTURE/'live/5-gear.png').is_file() and sys.platform=='win32','local Windows panel sample')
    def test_samples(self):
        expected=[
            [(32008,{'统率':571,'先攻':623},[320516,None]),(31014,{'统率':459,'先攻':811},[None,None])],
            [(32012,{'智力':1000,'先攻':798},[None,320031]),(31006,{'智力':770,'先攻':754},[None,310515])],
            [(32018,{'武力':1000,'先攻':564},[320515,320513]),(31014,{'武力':1000,'智力':387},[None,None])],
            [(32013,{'统率':758,'智力':830},[None,None]),(31005,{'统率':972},[None,None])],
            [(32004,{'先攻':997},[None,None]),(31005,{'先攻':993},[None,None])],
            [(32008,{'统率':1000,'智力':942},[320515,None]),(31001,{'统率':1000},[None,310511])],
        ]
        images=[]
        for i in range(6):
            with Image.open(FIXTURE/f'live/{i}-gear.png') as im:images.append(im.convert('RGB'))
        result=pg.read_gear(images)
        self.assertEqual(len(result),6)
        for i,pair in enumerate(expected):
            for kind,(code,stats,skills) in zip(('weapon','mount'),pair):
                with self.subTest(hero=i,slot=kind):
                    self.assertEqual(result[i].get(kind),dict(id=code,stats=stats,skills=skills))

    @unittest.skipUnless((FIXTURE/'live/1-gear.png').is_file(),'local panel sample')
    def test_no_ocr_unresolved_identical_icons(self):
        with Image.open(FIXTURE/'live/1-gear.png') as im,patch.object(pg,'_ocr',side_effect=RuntimeError):
            kit=pg.read_gear([im])[0]
        self.assertNotIn('weapon',kit)
        self.assertEqual(kit['mount'],dict(id=31006,stats={},skills=[None,None]))


if __name__=='__main__':
    if '--inspect' in sys.argv:inspect_samples()
    else:unittest.main()
