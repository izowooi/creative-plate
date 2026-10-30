"""Offline contract tests: no API keys, billable requests or project outputs."""
import base64
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image
import gen_image as gen
import postprocess as post


class ArtToolsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.png = self.root / 'ref.png'
        image = Image.new('RGBA', (20, 30))
        image.paste((240, 180, 20, 255), (5, 8, 15, 25))
        image.save(self.png)
        self.raw = self.png.read_bytes()
        self.log = self.root / 'log.jsonl'
        self.patcher = patch.object(gen, 'LOG', self.log)
        self.patcher.start()
        self.addCleanup(self.patcher.stop)

    def job(self, **overrides):
        return gen.prepare({'mode': 'generate', 'prompt': 'Test character',
                            'output': str(self.root / 'out.png'), 'transparent': True, **overrides})

    def response(self):
        class Response:
            ok = True
            def json(inner):
                return {'data': [{'b64_json': base64.b64encode(self.raw).decode()}]}
        return Response()

    def test_generate_json_and_safe_log(self):
        with patch.object(gen.requests, 'post', return_value=self.response()) as request:
            ok, _ = gen.run_job(self.job(), 'DO_NOT_LOG_TEST_KEY')
        self.assertTrue(ok)
        self.assertIn('/images/generations', request.call_args.args[0])
        self.assertEqual(request.call_args.kwargs['json']['n'], 1)
        self.assertEqual(request.call_args.kwargs['json']['background'], 'transparent')
        record = self.log.read_text()
        self.assertNotIn('DO_NOT_LOG_TEST_KEY', record)
        self.assertNotIn('Test character', record)
        self.assertEqual(json.loads(record)['status'], 'ok')
        self.assertEqual((self.root / 'out.png').read_bytes(), self.raw)

    def test_edit_multiple_multipart_references(self):
        with patch.object(gen.requests, 'post', return_value=self.response()) as request:
            ok, _ = gen.run_job(self.job(mode='edit', references=[str(self.png), str(self.png)]), 'fake')
        self.assertTrue(ok)
        self.assertIn('/images/edits', request.call_args.args[0])
        files = request.call_args.kwargs['files']
        refs = [part for part in files if part[0] == 'image[]']
        self.assertEqual(len(refs), 2)
        self.assertTrue(all(part[1][1].closed for part in refs))

    def test_skip_existing_does_not_call_api(self):
        dst = self.root / 'out.png'
        dst.write_bytes(b'previous')
        with patch.object(gen.requests, 'post') as request:
            ok, message = gen.run_job(self.job(), 'fake')
        self.assertTrue(ok)
        self.assertTrue(message.startswith('skip'))
        request.assert_not_called()
        self.assertEqual(dst.read_bytes(), b'previous')
        self.assertFalse(self.log.exists())

    def test_force_overwrites(self):
        (self.root / 'out.png').write_bytes(b'previous')
        with patch.object(gen.requests, 'post', return_value=self.response()):
            self.assertTrue(gen.run_job(self.job(force=True), 'fake')[0])
        self.assertEqual((self.root / 'out.png').read_bytes(), self.raw)

    def test_http_failure_no_retry_no_sensitive_message(self):
        class Response:
            ok, status_code = False, 429
            text = 'SECRET API RESPONSE'
        with patch.object(gen.requests, 'post', return_value=Response()) as request:
            ok, message = gen.run_job(self.job(), 'fake')
        self.assertFalse(ok)
        self.assertIn('429', message)
        self.assertNotIn('SECRET', message + self.log.read_text())
        self.assertEqual(request.call_count, 1)
        self.assertFalse((self.root / 'out.png').exists())

    def test_corrupt_response_preserves_existing_output(self):
        class Response:
            ok = True
            def json(self):
                return {'data': [{'b64_json': 'invalid!'}]}
        dst = self.root / 'out.png'
        dst.write_bytes(b'previous')
        with patch.object(gen.requests, 'post', return_value=Response()):
            self.assertFalse(gen.run_job(self.job(force=True), 'fake')[0])
        self.assertEqual(dst.read_bytes(), b'previous')

    def test_invalid_jobs_rejected_before_api(self):
        for values in [{'mode': 'edit'}, {'references': [str(self.png)]},
                       {'transparent': 'false'}, {'unexpected': 'value'},
                       {'prompt_file': 'missing.txt'}, {'quality': 'unknown'}]:
            with self.subTest(values=values), self.assertRaises((ValueError, OSError)):
                self.job(**values)

    def test_references_are_read_only(self):
        with self.assertRaises(ValueError):
            gen.output_path(gen.ROOT / 'references/forbidden.png')
        with self.assertRaises(ValueError):
            post.destination(post.ROOT / 'references/forbidden.json')

    def test_trim_discards_alpha_dust_only_when_requested(self):
        image = post.load(self.png)
        image.putpixel((0, 0), (255, 255, 255, 3))
        self.assertEqual(post.trim(image).size, (15, 25))
        cleaned = post.trim(image, 4)
        self.assertEqual(cleaned.size, (10, 17))
        self.assertEqual(post.resize(cleaned).height, 256)
        self.assertEqual(post.resize(cleaned, max_size=8).height, 8)

    def test_empty_alpha_is_rejected(self):
        with self.assertRaises(ValueError):
            post.trim(Image.new('RGBA', (4, 4)))

    def test_square_padding_preserves_alpha(self):
        padded = post.pad(post.trim(post.load(self.png)), padding=3, square=True)
        self.assertEqual(padded.size, (23, 23))
        self.assertEqual(padded.getpixel((0, 0))[3], 0)
        self.assertEqual(padded.getchannel('A').getbbox(), (6, 3, 16, 20))

    def test_sheet_preserves_relative_sizes_and_frame_bounds(self):
        large = Image.new('RGBA', (20, 40), 'red')
        small = Image.new('RGBA', (10, 20), 'blue')
        sheet, frames, w, h = post.make_sheet([large, small], ['large', 'small'],
                                             height=80, columns=2, padding=2)
        self.assertEqual((w, h), (44, 84))
        self.assertEqual(sheet.size, (88, 84))
        self.assertEqual(sheet.crop((44, 0, 88, 84)).getchannel('A').getbbox(), (12, 22, 32, 62))
        for frame in frames.values():
            f = frame['frame']
            self.assertLessEqual(f['x'] + f['w'], sheet.width)
            self.assertLessEqual(f['y'] + f['h'], sheet.height)
            self.assertEqual(frame['sourceSize'], {'w': w, 'h': h})

    def test_duplicate_frame_names_rejected(self):
        with self.assertRaises(ValueError):
            post.make_sheet([post.load(self.png)] * 2, ['same', 'same'])

    def test_sheet_cli_formats(self):
        other = self.root / 'second.png'
        other.write_bytes(self.raw)
        for fmt in ('atlas', 'spritesheet'):
            output = self.root / f'{fmt}.png'
            with patch('sys.argv', ['postprocess.py', 'sheet', str(self.png), str(other),
                                  '--output', str(output), '--format', fmt]), redirect_stdout(io.StringIO()):
                self.assertEqual(post.main(), 0)
            metadata = json.loads(output.with_suffix('.json').read_text())
            if fmt == 'atlas':
                self.assertEqual(list(metadata['frames']), ['ref', 'second'])
            else:
                self.assertEqual(metadata['config']['endFrame'], 1)
                self.assertEqual(metadata['config']['spacing'], 0)

    def test_batch_dry_run_and_duplicate_output_preflight(self):
        path = self.root / 'jobs.json'
        entry = {'prompt': 'one', 'output': str(self.root / 'a.png')}
        path.write_text(json.dumps({'defaults': {'model': 'sunburst'}, 'jobs': [entry]}))
        with patch('sys.argv', ['gen_image.py', '--jobs', str(path), '--dry-run']), \
             patch.object(gen, 'load_key') as key, redirect_stdout(io.StringIO()):
            self.assertEqual(gen.main(), 0)
            key.assert_not_called()
        path.write_text(json.dumps([entry, entry]))
        with patch('sys.argv', ['gen_image.py', '--jobs', str(path)]), patch.object(gen, 'load_key') as key:
            self.assertEqual(gen.main(), 2)
            key.assert_not_called()


if __name__ == '__main__':
    unittest.main()
