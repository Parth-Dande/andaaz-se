import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from .cloud import Cloud
from .main import create_app


class OfflineTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.client = TestClient(create_app(self.folder, Cloud(None)))

    @patch('boto3.Session', side_effect=AssertionError('AWS must stay offline'))
    def test_demo_to_saved_library(self, session):
        self.assertFalse(self.client.get('/api/cloud').json()['enabled'])
        for mode, editor in [('Rasoi','recipe'), ('Bunaai','pattern'), ('Kahaani','story')]:
            path = '/api/samples/'+mode
            uid = self.client.post(path).json()['id']
            self.assertEqual(uid,self.client.post(path).json()['id'])
            base = '/api/clips/'+uid
            url = base+'/'+editor
            data = self.client.get(url).json()
            self.assertFalse(data['speech'])
            self.assertEqual(self.client.get(base).status_code,404)
            draft = self.client.post(url,json={'text':data['source']}).json()
            if editor=='recipe':
                ghee = next(item for item in draft['ingredients'] if item['name']=='Ghee')
                self.assertEqual(ghee['amount'],'')
                ghee['amount']='1 tsp'
            elif editor=='pattern':
                self.assertIsNone(self.client.post(url+'/check',json=draft).json()[0]['end'])
                draft['rows'][0]['repeats']=6
                self.assertEqual(self.client.post(url+'/check',json=draft).json()[1]['end'],26)
            else:
                self.assertEqual(len(draft['pages']),3)
            self.assertEqual(self.client.put(url,json=draft).status_code,200)
            reopened = TestClient(create_app(self.folder,Cloud(None)))
            self.assertEqual(reopened.get(url).json()['draft'],draft)
        clips = self.client.get('/api/clips').json()
        self.assertEqual(len(clips),3)
        self.assertEqual(sum(c['recipe_saved']+c['pattern_saved']+c['book_saved'] for c in clips),3)
        self.assertEqual(self.client.delete(base).status_code,204)
        self.assertNotEqual(self.client.post(path).json()['id'],uid)
        session.assert_not_called()

    def test_browser_audio_type(self):
        wav = b'\x1aE\xdf\xa3webm'
        self.client.post('/api/clips',data={'title':'Voice note','mode':'Kahaani'},
                         files={'file':('voice.webm',wav,'audio/webm;codecs=opus')}).raise_for_status()
        self.assertEqual(self.client.get('/api/clips').json()[0]['mime'],'audio/webm')
