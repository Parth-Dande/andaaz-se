import sqlite3
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from .knitting import check, extract_pattern
from .main import create_app


LESSON = """Use wool yarn.
Use 4 mm needles.
Gauge 18 stitches per 10 cm.
Cast on twenty-six stitches.
Leave one edge stitch on each side.
[4.19] Row one,
[4.80] knit two,
[5.54] purl two,
[6.38] repeat seven times.
[00:10] Row 2: K2, P2 x 6.
Bind off loosely."""


class KnittingTests(unittest.TestCase):
    def test_spoken_fragments(self):
        draft = extract_pattern(LESSON)
        self.assertEqual((draft.cast_on,draft.edges), (26,2))
        self.assertEqual(draft.yarn,'Use wool yarn')
        self.assertIn('4 mm',draft.needles)
        self.assertIn('18 stitches',draft.gauge)
        self.assertEqual(draft.finish,'Bind off loosely')
        self.assertEqual(len(draft.rows),2)
        self.assertEqual(draft.rows[0].start,4.19)
        self.assertEqual(draft.rows[0].stitches,'K2 P2')
        self.assertEqual(draft.rows[0].repeats,7)
        self.assertIn('Confirm 6 repeats',check(draft)[0]['message'])
        self.assertIsNone(check(draft)[1]['end'])
        draft.rows[0].repeats=6
        self.assertEqual([r['end'] for r in check(draft)], [26,26])

    def test_hindi(self):
        draft=extract_pattern('छब्बीस फंदे। दो किनारे। सलाई एक: दो सीधे, दो उल्टे सात बार।')
        self.assertIn('24 working stitches',check(draft)[0]['message'])

    def test_shaping(self):
        draft=extract_pattern('Cast on 8. No edges. Row 1: K2tog x4. Row 2: KFB x4. Row 3: YO SSK x4.')
        self.assertEqual([r['end'] for r in check(draft)], [4,8,8])

    def test_unresolved(self):
        for text in ['Cast on 26. Row 1: K2 P2 x6.',
                     'Cast on 27. Two edges. Row 1: K2 P2 x6.',
                     'Cast on 26. Two edges. Row 1: cable x6.',
                     'Cast on 26. Two edges. Rows 1-4: K2 P2 x6.',
                     'Cast on 26. Two edges. Row 1: K2 P2.']:
            with self.subTest(text=text):
                self.assertIsNone(check(extract_pattern(text))[0]['end'])

    def test_pattern_api(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            client = TestClient(create_app(folder))
            def upload(mode):
                result=client.post('/api/clips',data={'title':'Scarf','mode':mode},
                                   files={'file':('demo.wav',b'RIFF0000WAVE')})
                return '/api/clips/'+result.json()['id']
            base=upload('Bunaai')
            path=base+'/pattern'
            self.assertEqual(client.get(upload('Rasoi')+'/pattern').status_code,404)
            self.assertEqual(client.post(path,json={'text':' '}).status_code,422)
            draft=client.post(path,json={'text':LESSON}).json()
            draft['rows'][0]['repeats']=0
            self.assertEqual(client.put(path,json=draft).status_code,422)
            draft['rows'][0]['repeats']=6
            self.assertEqual(client.post(path+'/check',json=draft).json()[0]['end'],26)
            self.assertEqual(client.put(path,json=draft).status_code,200)
            reopened=TestClient(create_app(folder))
            self.assertEqual(reopened.get(path).json()['draft'],draft)
            self.assertEqual(reopened.delete(base).status_code,204)
            db=sqlite3.connect(folder/'library.sqlite')
            self.assertEqual(db.execute('SELECT count(*) FROM patterns').fetchone()[0],0)
            db.close()

    def test_spoken_pearl_with_unpunctuated_repeat(self):
        text='Cast on 26 stitches. Two edges. Row one knit two pearl two repeat seven times.'
        pattern=extract_pattern(text)
        self.assertEqual(pattern.rows[0].stitches,'K2 P2')
        self.assertEqual(pattern.rows[0].repeats,7)
        self.assertIn('Confirm 6 repeats',check(pattern)[0]['message'])
        pattern.rows[0].repeats=6
        self.assertEqual(check(pattern)[0]['end'],26)
