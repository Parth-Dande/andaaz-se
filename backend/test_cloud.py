import io
import json
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import Mock
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from .cloud import Cloud, BLOCK
from .main import create_app


class CloudTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.aws = Cloud('demo-bucket')
        self.aws.owner = '000000000000'
        self.aws.s3 = Mock()
        self.aws.transcribe = Mock()
        self.aws.s3.get_public_access_block.return_value = {'PublicAccessBlockConfiguration': BLOCK}
        self.aws.s3.get_bucket_versioning.return_value = {}
        self.client = TestClient(create_app(self.folder, self.aws))
        self.upload(2)

    def upload(self, seconds):
        buf = io.BytesIO()
        with wave.open(buf, 'wb') as stream:
            stream.setparams((1, 2, 8000, 0, 'NONE', ''))
            stream.writeframes(bytes(16000 * seconds))
        uid = self.client.post('/api/clips', data={'mode':'Rasoi','title':'Local only'},
                               files={'file': ('sample.wav', buf.getvalue())}).json()['id']
        self.path = '/api/clips/' + uid

    def start(self):
        return self.client.post(self.path+'/transcribe', data={'language':'hi-IN'},
                                headers={'X-Andaaz-Action':'transcribe'})

    def status(self, state):
        self.aws.transcribe.get_transcription_job.return_value = {
            'TranscriptionJob': {'TranscriptionJobStatus': state}}
        return self.client.post(self.path+'/sync')

    def test_complete(self):
        self.assertEqual(self.start().json()['state'], 'PENDING')
        self.start()
        self.aws.s3.put_object.assert_called_once()
        request = self.aws.transcribe.start_transcription_job.call_args.kwargs
        self.assertEqual(request['LanguageCode'], 'hi-IN')
        self.assertTrue(request['Media']['MediaFileUri'].startswith('s3://demo-bucket/jobs/'))
        self.client = TestClient(create_app(self.folder, self.aws))
        self.assertEqual(self.status('IN_PROGRESS').json()['state'], 'PENDING')
        self.assertEqual(self.client.delete(self.path).status_code, 409)
        data = {'results': {'transcripts':[{'transcript':'दूध।'}], 'items':[
            {'type':'pronunciation','start_time':'0.2','end_time':'0.7','alternatives':[{'content':'दूध'}]},
            {'type':'punctuation'}]}}
        self.aws.s3.get_object.return_value = {'Body':io.BytesIO(json.dumps(data).encode())}
        self.aws.s3.delete_object.side_effect = ClientError(
            {'Error':{'Code':'AccessDenied','Message':'private'}}, 'DeleteObject')
        self.assertEqual(self.status('COMPLETED').status_code, 502)
        clip = self.client.get('/api/clips').json()[0]
        self.assertEqual(clip['state'], 'CLEANUP')
        self.assertEqual(clip['result']['words'][0]['start'], .2)
        self.aws.s3.delete_object.side_effect = None
        self.aws.s3.delete_object.reset_mock()
        self.assertEqual(self.status('COMPLETED').json()['state'], 'DONE')
        self.assertEqual(self.aws.s3.delete_object.call_count, 2)
        self.aws.transcribe.delete_transcription_job.assert_called_once()
        self.start()
        self.aws.transcribe.start_transcription_job.assert_called_once()

    def test_failed_job(self):
        self.start()
        self.assertEqual(self.status('FAILED').json()['state'], 'FAILED')
        self.assertEqual(self.start().json()['state'], 'PENDING')

    def test_longer_recording(self):
        self.upload(75)
        self.assertEqual(self.start().json()['state'], 'PENDING')
        self.assertGreater(len(self.aws.s3.put_object.call_args.kwargs['Body']), 60 * 32000)

    def test_limits(self):
        self.assertEqual(self.client.post(self.path+'/transcribe', data={'language':'hi-IN'}).status_code, 403)
        self.upload(601)
        self.assertEqual(self.start().status_code, 422)
        self.aws.s3.put_object.assert_not_called()

    def test_unsafe_bucket(self):
        self.aws.s3.get_public_access_block.return_value = {'PublicAccessBlockConfiguration': {}}
        self.assertEqual(self.start().status_code, 409)
        self.aws.s3.put_object.assert_not_called()
        self.assertEqual(self.client.delete(self.path).status_code, 204)

    def test_disabled(self):
        self.aws.bucket = None
        self.assertEqual(self.start().status_code, 503)
        self.aws.s3.put_object.assert_not_called()
