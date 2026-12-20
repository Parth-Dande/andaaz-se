from contextlib import closing
import io
import sqlite3
import tempfile
import unittest
import wave
from pathlib import Path

from fastapi.testclient import TestClient
from backend.main import create_app


class LibraryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)
        self.client = TestClient(create_app(self.path))
        buffer = io.BytesIO()
        with wave.open(buffer, 'wb') as audio:
            audio.setparams((1, 2, 8000, 0, 'NONE', ''))
            audio.writeframes(bytes(16000))
        self.wav = buffer.getvalue()

    def save(self, mode='Rasoi', content=None):
        return self.client.post('/api/clips', data={'mode': mode, 'title': 'Winter'},
                                files={'file': ('../../outside.wav', self.wav if content is None else content)})

    def test_roundtrip(self):
        for mode in ('Rasoi', 'Kahaani'):
            response = self.save(mode)
            self.assertEqual(response.status_code, 201)
            url = '/api/clips/' + response.json()['id']
            client = TestClient(create_app(self.path))
            self.assertEqual(client.get('/api/clips').json()[0]['mode'], mode)
            self.assertEqual(client.get(url).content, self.wav)
            part = client.get(url, headers={'Range':'bytes=0-9'})
            self.assertEqual(part.status_code, 206)
            self.assertEqual(part.content, self.wav[:10])
            self.assertEqual(client.delete(url).status_code, 204)
            self.assertEqual(client.get(url).status_code, 404)
            self.assertEqual(client.get('/api/clips').json(), [])

    def test_bad_input(self):
        self.assertEqual(self.save('Other').status_code, 400)
        self.assertEqual(self.save(content=b'fake').status_code, 415)
        self.assertEqual(self.save(content=b'').status_code, 413)
        self.assertEqual(self.client.get('/api/clips').json(), [])

    def test_cross_site(self):
        self.assertEqual(self.client.get('/api/clips', headers={'Sec-Fetch-Site':'cross-site'}).status_code, 403)

    def test_retired_entries_stay_private_and_intact(self):
        uid=self.save().json()['id']
        with closing(sqlite3.connect(self.path/'library.sqlite')) as db, db:
            db.execute("UPDATE clips SET mode='Retired' WHERE id=?",(uid,))
        base='/api/clips/'+uid
        self.assertEqual(self.client.get('/api/clips').json(),[])
        for route in ('','/story','/recipe'):
            self.assertEqual(self.client.get(base+route).status_code,404)
        self.assertEqual(self.client.delete(base).status_code,404)
        self.assertEqual((self.path/uid).read_bytes(),self.wav)
