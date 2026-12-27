"""Exercise device selection without requiring a particular graphics adapter."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import ppocr
import reader


DML = 'DmlExecutionProvider'
CPU = 'CPUExecutionProvider'


class DeviceTests(unittest.TestCase):
    def test_no_provider(self):
        factory = Mock()
        engine = ppocr.BattleOCR(factory, [CPU])
        self.assertEqual(engine.device, 'CPU')
        factory.assert_called_once()
        self.assertNotIn('det_use_dml', factory.call_args.kwargs)

    def test_failed_initialization_or_partial_gpu(self):
        partial = Mock()
        partial.text_det.infer.session.get_providers.return_value = [DML, CPU]
        partial.text_rec.session.session.get_providers.return_value = [CPU]
        for failure in (OSError('no driver'), partial):
            factory = Mock(side_effect=[failure, Mock()])
            engine = ppocr.BattleOCR(factory, [DML, CPU])
            self.assertEqual(engine.device, 'CPU')
            self.assertEqual(factory.call_count, 2)

    def test_retry_frame_once_and_stay_on_cpu(self):
        gpu = Mock(side_effect=['first', RuntimeError('device lost')])
        gpu.text_det.infer.session.get_providers.return_value = [DML, CPU]
        gpu.text_rec.session.session.get_providers.return_value = [DML, CPU]
        cpu = Mock(side_effect=['second', 'third', ValueError('invalid frame')])
        factory = Mock(side_effect=[gpu, cpu])
        engine = ppocr.BattleOCR(factory, [DML, CPU])
        self.assertEqual(engine.device, 'DirectML')
        self.assertEqual([engine(i) for i in range(3)], ['first', 'second', 'third'])
        self.assertEqual(engine.device, 'CPU')
        self.assertEqual([c.args for c in cpu.call_args_list], [(1,), (2,)])
        with self.assertRaises(ValueError):
            engine(3)

    def test_native_exit_restarts_with_clean_progress(self):
        def worker(cmd, *args, cwd, **kwargs):
            root = Path(cwd)
            if '--cpu' not in cmd:
                (root / 'device').write_text('DirectML')
                (root / 'progress').write_bytes(b'.')
                raise RuntimeError('worker exited')
            self.assertFalse((root / 'progress').exists())
            (root / 'device').write_text('CPU')
            (root / 'progress').write_bytes(b'.')
            (root / 'lines.json').write_text('[{"page":0}]')

        with tempfile.TemporaryDirectory() as td, patch.object(reader, 'local_run', side_effect=worker) as run:
            (Path(td) / '0000.png').touch()
            progress = Mock()
            self.assertEqual(reader.recognize_battle(Path(td), progress=progress), [{'page': 0}])
            self.assertEqual(run.call_count, 2)
            self.assertIn('CPU', progress.call_args.args[2])


if __name__ == '__main__':
    unittest.main()
