import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path

import imageio_ffmpeg
from fastapi.testclient import TestClient

from .main import create_app
from .recipes import extract, timed_lines


class RecipeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.client = TestClient(create_app(self.folder))

    def upload(self, data, mode='Rasoi'):
        response = self.client.post('/api/clips', data={'title':'Carrots','mode':mode},
                                    files={'file':('example', data)})
        self.assertEqual(response.status_code, 201)
        return '/api/clips/' + response.json()['id']

    def test_edit_reopen_and_remove(self):
        base = self.upload(b'RIFF0000WAVE')
        self.assertEqual(self.client.get(base+'/frame?at=0').status_code, 404)
        path = base+'/recipe'
        draft = self.client.post(path, json={'text':
            '[00:00] Grate 500 g carrots.\n[00:04] Add thoda sa ghee.\n[9.5] Stir until golden brown.'}).json()
        self.assertEqual(draft['steps'][1]['start'], 4)
        self.assertEqual(draft['steps'][2]['cue'], 'until golden brown.')
        self.assertEqual([i['amount'] for i in draft['ingredients']], ['500 g', ''])
        draft['ingredients'][1]['amount'] = '2 tsp'
        self.assertEqual(self.client.put(path, json=draft).status_code, 200)
        reopened = TestClient(create_app(self.folder))
        self.assertEqual(reopened.get(path).json()['draft'], draft)
        self.assertEqual(reopened.delete(base).status_code, 204)
        db = sqlite3.connect(self.folder/'library.sqlite')
        self.addCleanup(db.close)
        self.assertEqual(db.execute('SELECT COUNT(*) FROM recipes').fetchone()[0], 0)

    def test_video(self):
        path = self.folder/'frames.mp4'
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel','error','-f','lavfi',
                        '-i','color=c=red:s=160x120:d=2','-an','-c:v','mpeg4',str(path)], check=True)
        base = self.upload(path.read_bytes())
        frame = self.client.get(base+'/frame?at=0.5')
        self.assertEqual(frame.headers['content-type'], 'image/jpeg')
        self.assertTrue(frame.content.startswith(b'\xff\xd8'))
        self.assertEqual(self.client.get(base+'/frame?at=9').status_code, 404)

    def test_language_and_times(self):
        result = extract('[1:03] थोड़ा सा घी डालें।\n५०० ग्राम गाजर।\nAdd 1/2 cup milk and 2 tbsp sugar.')
        self.assertEqual(result['steps'][0]['start'],63)
        self.assertIsNone(result['steps'][1]['start'])
        self.assertEqual([i['amount'] for i in result['ingredients']], ['', '५०० ग्राम', '1/2 cup', '2 tbsp'])
        self.assertEqual(timed_lines([dict(start=2,end=3,text='Add'),dict(start=3,end=4,text='milk')]),
                         '[2.00] Add milk')

    def test_reject_invalid_input(self):
        base = self.upload(b'RIFF0000WAVE')
        self.assertEqual(self.client.post(base+'/recipe', json={'text':'   '}).status_code,422)
        other = self.upload(b'RIFF0000WAVE','Kahaani')
        self.assertEqual(self.client.get(other+'/recipe').status_code,404)
