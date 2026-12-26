"""Offline checks. All live captures are optional, and never taken by these tests."""
import os
import unittest
import threading
import importlib
from pathlib import Path
import panel_hero as ph
from PIL import Image

ROOT=Path(__file__).resolve().parent/'.scratch/hero-panels/live'


def examples():
    return [{k:Image.open(f).convert('RGB') for k in ('hero','item0','item1','item2') if (f:=ROOT/f'{i}-{k}.png').is_file()} for i in range(6)]


class HeroPanels(unittest.TestCase):
    def test_unknown(self):
        self.assertEqual(ph.read_heroes([]),[])
        self.assertIsNone(ph._stars(None))
        self.assertIsNone(ph._stars(Image.new('RGB',(1920,1080))))
        self.assertEqual(ph._name(['不明'],{'郭嘉','曹操'}),'')
        self.assertEqual(ph._name(['天子冠'],{'天子冕','天子印'}),'')
        self.assertEqual(ph._number(['2]2'],999),212)
        self.assertIsNone(ph._number(['11级'],10))

    def test_cancel(self):
        event=threading.Event()
        event.set()
        with self.assertRaises(importlib.import_module('battle-reader.reader').Cancelled):
            ph.read_heroes([{}],event)

    @unittest.skipUnless((ROOT/'0-item1.png').is_file(),'optional popup sample')
    def test_wrong_popup(self):
        with Image.open(ROOT/'0-item1.png') as item:
            kept=ph._selected_items(dict(item1=item,item2=item))
            self.assertIn('item1',kept)
            self.assertNotIn('item2',kept)
            self.assertEqual(ph._stars(item),0)

    @unittest.skipUnless(os.name=='nt' and (ROOT/'5-item2.png').is_file(),'optional Windows OCR replay')
    def test_live(self):
        result=ph.read_heroes(examples())
        self.assertEqual([x['name'] for x in result],'孙权 黄盖 马超 司马懿 郭嘉 曹操'.split())
        self.assertEqual([x['stars'] for x in result],[1,1,0,1,0,0])
        values=[(244,246,328,241),(252,257,247,239),(353,159,252,228),
                (176,359,301,212),(141,325,206,332),(237,292,366,170)]
        self.assertEqual([tuple(x['stats'][k] for k in ph.ATTRS) for x in result],values)
        self.assertEqual([t for h in result for t in h['tactics']],
                         '先发制人 孙刘之好 不战而屈 侵掠如火 斗乱不乱 陆拔山岳 激水之疾 血战八方 绝山依谷 韬晦却辱 破釜沉舟 决水千仞 釜底抽薪 十胜十败 先发制人 三军夺气 横槊赋诗 不战而屈'.split())
        items=[v for h in result for v in h['treasures']]
        self.assertEqual([i['name'] for i in items],
                         '射虎珏 西园校尉印 九节杖 焚江雷 太平要术 奇策集 玉狮银盔 游侠双戟 重型长槊 麈尾扇 巾帼素衣 孔雀羽扇 游龙珏 玉杯 战国策 青衿氅 碧血佩 七星灯'.split())
        self.assertEqual([i['level'] for i in items],[10]*18)
        self.assertEqual([i['stars'] for i in items],[None,0,1,None,2,0,None,1,4,None,0,3,None,0,1,None,1,2])


if __name__=='__main__':unittest.main()
