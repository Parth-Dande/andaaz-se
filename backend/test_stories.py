from contextlib import closing
import sqlite3
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

import imageio_ffmpeg
from fastapi import HTTPException
from fastapi.testclient import TestClient

from .main import create_app
from .stories import generate


TEXT = '[0] Winter morning.\n[00:02] Dadi poured tea.\n[4.50] We watched the stars.'


class StoryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.client = TestClient(create_app(self.folder))

    def upload(self, mode='Kahaani', data=b'RIFF0000WAVE'):
        result = self.client.post('/api/clips', data={'mode':mode, 'title':'A winter memory'},
                                  files={'file':('recording', data)})
        return '/api/clips/' + result.json()['id']

    def test_preserve_words(self):
        book = generate(TEXT, 'December')
        self.assertEqual([page.scene for page in book.pages], ['snow','tea','stars'])
        self.assertEqual([page.start for page in book.pages], [0,2,4.5])
        self.assertEqual(book.pages[1].quote, 'Dadi poured tea.')
        body = 'दादी ने मेरे लिए चाय बनाई।'
        short = generate(body, 'दादी')
        self.assertEqual(' '.join(p.body for p in short.pages),body)
        self.assertTrue(all(p.start is None for p in short.pages))
        self.assertIn('tea',[p.scene for p in short.pages])

    def test_invalid_sources(self):
        for sample in (' ', 'Too short', '[15] First line\n[3] Time reversed'):
            with self.assertRaises(HTTPException):
                generate(sample,'Test')

    def test_quotes_and_cleanup(self):
        base = self.upload()
        path = base+'/story'
        draft = self.client.post(path,json={'text':TEXT}).json()
        draft['pages'][1].update(body='Our cups could sing.',fictional=True)
        self.assertEqual(self.client.put(path,json=draft).status_code,200)
        reopened = TestClient(create_app(self.folder))
        self.assertEqual(reopened.get(path).json()['draft'],draft)
        draft['pages'][1]['quote']='invented source'
        self.assertEqual(reopened.put(path,json=draft).status_code,422)
        self.assertEqual(reopened.delete(base).status_code,204)
        db = sqlite3.connect(self.folder/'library.sqlite')
        self.addCleanup(db.close)
        self.assertEqual(db.execute('SELECT count(*) FROM stories').fetchone()[0],0)
        self.assertEqual(reopened.get(path).status_code,404)

    def test_shared_recordings(self):
        for mode, route in [('Rasoi','recipe')]:
            base=self.upload(mode)
            other=self.client.post(base+'/'+route,json={'text':TEXT}).json()
            self.assertEqual(self.client.put(base+'/'+route,json=other).status_code,200)
            self.assertEqual(self.client.get(base+'/story').json()['source'],TEXT)
            book=self.client.post(base+'/story',json={'text':TEXT}).json()
            book['pages'][0].update(scene='frame',frame=1)
            self.assertEqual(self.client.put(base+'/story',json=book).status_code,422)
            self.assertEqual(self.client.get(base+'/'+route).json()['draft'],other)

    def test_choose_frame(self):
        movie=self.folder/'story.mp4'
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-f','lavfi',
                        '-i','color=c=blue:s=160x120:d=2','-an','-c:v','mpeg4',str(movie)],check=True)
        base=self.upload(data=movie.read_bytes())
        self.assertEqual(self.client.get(base+'/frame?at=0.5').headers['content-type'],'image/jpeg')
        book=self.client.post(base+'/story',json={'text':TEXT}).json()
        book['pages'][0].update(scene='frame',frame=0.5)
        self.assertEqual(self.client.put(base+'/story',json=book).status_code,200)
        self.assertEqual(self.client.get(base+'/story').json()['draft'],book)

    def test_retired_illustration_keeps_page_text(self):
        url=self.upload()+'/story'
        draft=generate(TEXT,'Winter').model_dump()
        draft['pages'][1]['scene']='retired'
        with closing(sqlite3.connect(self.folder/'library.sqlite')) as db, db:
            db.execute('INSERT INTO stories(clip,draft) VALUES(?,?)',(url.split('/')[-2],json.dumps(draft)))
        book=self.client.get(url).json()['draft']
        self.assertEqual(book['pages'][1]['scene'],'tea')
        self.assertEqual(book['pages'][1]['body'],draft['pages'][1]['body'])
        self.client.put(url,json=book).raise_for_status()
