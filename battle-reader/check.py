import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops
from reader import Capture, export


def check():
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        cap = Capture(root)
        board = Image.new('RGB', (840, 1720), '#f1ead9')
        draw = ImageDraw.Draw(board)
        font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 32)
        for i in range(28):
            draw.text((18 + (i * 23) % 70, 7 + i * 61),
                      f'第{i+1}回合  测试武将造成{1000 + i * 133}点伤害', font=font, fill='#161718')
        def frame(top):
            return board.crop((0, top, 840, top + 520))
        for top in [0, 0, 190, 364, 645, 871, 1050, 1176]:
            print(top, cap.frame(frame(top)))
        assert cap.shifts == [520, 190, 174, 281, 226, 179, 126], cap.shifts
        assert '未对齐' in cap.frame(frame(0))
        assert cap.finish(frame(1200)) == board.height
        with Image.open(root / 'long-001.png') as stitched:
            assert ImageChops.difference(board, stitched).getbbox() is None
        count = export(cap)
        text = (root / 'report.txt').read_text(encoding='utf-8-sig')
        print('OCR', count, text[:95], text[-50:])
        assert count == 28 and '伤害' in text and '1000' in text and '4591' in text


if __name__ == '__main__':
    check()
