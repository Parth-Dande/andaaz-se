import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import imageio_ffmpeg
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from .cloud import Cloud
from .main import create_app
from .trial import check_trial

HEADERS={'X-Andaaz-Action':'bedrock'}


def response(lines):
    payload=json.dumps({'lines':lines,'review':'Please check against the original.'})
    return {'output':{'message':{'content':[{'text':payload}]}}}


class BedrockTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder=Path(temp.name)
        self.cloud=Cloud('example',trial=True)
        self.cloud.session=Mock()
        self.runtime=self.cloud.session.client.return_value
        self.client=TestClient(create_app(self.folder,self.cloud))
        guard=patch('backend.bedrock.check_trial')
        self.guard=guard.start()
        self.addCleanup(guard.stop)

    def sample(self,mode,editor):
        uid=self.client.post('/api/samples/'+mode).json()['id']
        path='/api/clips/'+uid
        url=path+'/'+editor
        text=self.client.get(url).json()['source']
        draft=self.client.post(url,json={'text':text}).json()
        return url,path+'/bedrock/'+editor,draft

    def test_editors(self):
        for mode,editor,collection,field in [('Rasoi','recipe','steps','text'),
                                              ('Bunaai','pattern','rows','stitches'),
                                              ('Kahaani','story','pages','body')]:
            url,api,draft=self.sample(mode,editor)
            lines=[row[field] for row in draft[collection]]
            lines[0]='K1 P3' if editor=='pattern' else ('Edited line 500 g' if editor=='recipe' else 'Edited line')
            self.runtime.converse.return_value=response(lines)
            result=self.client.post(api,json={'draft':draft},headers=HEADERS).raise_for_status().json()
            self.assertIsNone(self.client.get(url).json()['draft'])
            self.assertEqual(result['draft'][collection][0][field],lines[0])
            if editor=='pattern':
                self.assertIn('row counts',result['review'])
                self.assertIn('Confirm 6',result['checks'][0]['message'])
            if editor=='story':
                self.assertEqual(result['draft']['pages'][0]['quote'],draft['pages'][0]['quote'])
            self.assertEqual(result['draft']['text'],draft['text'])
            self.client.put(url,json=result['draft']).raise_for_status()
            self.assertEqual(self.client.get(url).json()['draft'],result['draft'])
        self.guard.assert_called_with(self.cloud.session,display=False,bedrock=True)

    def test_image(self):
        f=self.folder/'test.mp4'
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-f','lavfi',
                        '-i','color=c=red:s=160x120:d=2','-an','-c:v','mpeg4',str(f)],check=True)
        uid=self.client.post('/api/clips',data={'mode':'Rasoi','title':'Test'},
                             files={'file':('movie.mp4',f.read_bytes())}).json()['id']
        path='/api/clips/'+uid
        draft=self.client.post(path+'/recipe',json={'text':'[0.5] Add a little butter.'}).json()
        self.runtime.converse.return_value=response(['Add a little butter.'])
        result=self.client.post(path+'/bedrock/recipe',headers=HEADERS,
                                json={'draft':draft,'frame':0.5}).raise_for_status().json()
        self.assertEqual(result['draft']['ingredients'][0]['amount'],'')
        blocks=self.runtime.converse.call_args.kwargs['messages'][0]['content']
        self.assertTrue(blocks[1]['image']['source']['bytes'].startswith(b'\xff\xd8'))

    def test_blocked_and_bad_outputs(self):
        url,api,draft=self.sample('Kahaani','story')
        self.client.put(url,json=draft).raise_for_status()
        payload={'draft':draft}
        self.assertEqual(self.client.post(api,json=payload).status_code,403)
        self.cloud.trial=False
        self.assertEqual(self.client.post(api,headers=HEADERS,json=payload).status_code,503)
        self.cloud.trial=True
        self.guard.side_effect=RuntimeError('No eligible credit')
        self.assertEqual(self.client.post(api,headers=HEADERS,json=payload).status_code,409)
        self.runtime.converse.assert_not_called()
        self.guard.side_effect=None
        self.runtime.converse.return_value=response(['missing pages'])
        self.assertEqual(self.client.post(api,headers=HEADERS,json=payload).status_code,502)
        self.runtime.converse.side_effect=ClientError({'Error':{'Code':'ValidationException',
            'Message':'Operation not allowed'}},'Converse')
        result=self.client.post(api,headers=HEADERS,json=payload)
        self.assertEqual(result.status_code,502)
        self.assertIn('Operation not allowed',result.json()['detail'])
        self.assertEqual(self.client.get(url).json()['draft'],draft)

    def test_destination_consent_and_verification(self):
        from .bedrock import destination
        route = destination('ap-northeast-1')
        with patch('backend.bedrock.ROUTE', route):
            self.assertEqual(self.client.get('/api/cloud').json()['bedrock'],route)
            _,api,draft=self.sample('Kahaani','story')
            payload={'draft':draft,'region':'ap-south-1'}
            self.assertEqual(self.client.post(api,headers=HEADERS,json=payload).status_code,409)
            self.guard.assert_not_called()
            payload['region']=route['region']
            self.runtime.converse.side_effect=ClientError({'Error':{'Code':'AccessDeniedException',
                'Message':'Your account is currently being verified. Private details'}},'Converse')
            result=self.client.post(api,headers=HEADERS,json=payload)
            self.assertEqual(result.status_code,502)
            self.assertIn('verifying',result.json()['detail'])
            self.assertIn('Support Center',result.json()['detail'])
            self.assertNotIn('Private details',result.text)
            self.assertEqual(self.cloud.session.client.call_args.kwargs['region_name'],'ap-northeast-1')
            self.runtime.converse.assert_called_once()
            self.assertEqual(self.runtime.converse.call_args.kwargs['modelId'],'amazon.nova-lite-v1:0')

    def test_model_routes(self):
        from .bedrock import destination
        self.assertEqual(destination('ap-south-1')['model'],'apac.amazon.nova-lite-v1:0')
        self.assertEqual(destination('eu-west-1')['model'],'eu.amazon.nova-lite-v1:0')
        with self.assertRaises(ValueError):
            destination('other')

    def test_daily_limit(self):
        _,api,draft=self.sample('Kahaani','story')
        self.runtime.converse.side_effect=ClientError({'Error':{'Code':'ThrottlingException',
            'Message':'Too many tokens per day, please wait before trying again.'}},'Converse')
        result=self.client.post(api,headers=HEADERS,json={'draft':draft})
        self.assertIn('daily token limit',result.json()['detail'])
        self.runtime.converse.assert_called_once()

    def test_reject_placeholder_review(self):
        _,api,draft=self.sample('Rasoi','recipe')
        for review in ['  ', 'One short question about uncertainty or a helpful observation']:
            data={'lines':[step['text'] for step in draft['steps']], 'review':review}
            self.runtime.converse.return_value={'output':{'message':{'content':[{'text':json.dumps(data)}]}}}
            self.assertEqual(self.client.post(api,headers=HEADERS,json={'draft':draft}).status_code,502)

    def test_recipe_preserves_numeric_instructions(self):
        _,api,draft=self.sample('Rasoi','recipe')
        lines=[step['text'] for step in draft['steps']]
        self.assertIn('500',lines[0])
        for replacement in ['Grate carrots.', 'Grate 50 g carrots.', 'Grate 500 g carrots for 10 minutes.']:
            self.runtime.converse.return_value=response([replacement]+lines[1:])
            data=self.client.post(api,headers=HEADERS,json={'draft':draft}).raise_for_status().json()
            self.assertEqual(data['draft']['steps'][0],draft['steps'][0])
            self.assertIn('changed numbers',data['review'])

    def test_english_recipe(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        source='[0] Hello friends!\n[4] एक किलो गाजर धो लें।\n[8] थोड़ा घी डालो।'
        result={'title':'Carrots with ghee','steps':[
            {'text':'Wash one kilogram of carrots.','source':2},
            {'text':'Add a little ghee.','source':3}],
            'ingredients':[{'name':'carrots','amount':'one kilogram','step':1},
                           {'name':'ghee','amount':'a little','step':2}]}
        self.runtime.converse.return_value={'output':{'message':{'content':[
            {'toolUse':{'name':'recipe','input':result}}]}}}
        def make():
            return self.client.post(api,json={'text':source},headers=HEADERS)
        self.assertEqual(self.client.post(api,json={'text':source}).status_code,403)
        self.guard.assert_not_called()
        draft=make().raise_for_status().json()
        self.assertEqual(draft['text'],source)
        self.assertEqual(draft['steps'][0]['start'],4)
        self.assertEqual(draft['ingredients'][1]['amount'],'')
        self.assertEqual(draft['ingredients'][1]['step'],1)
        prompt=self.runtime.converse.call_args.kwargs['system'][0]['text']
        self.assertIn('plain English',prompt)
        self.assertIn('filler words',prompt)
        self.client.put(url,json=draft).raise_for_status()
        for invalid in ['गाजर धो लो','Pehle carrots wash karo','Lavar las zanahorias','Wash 999 carrots.']:
            result['steps'][0]['text']=invalid
            self.assertEqual(make().status_code,502)
        self.assertEqual(self.client.get(url).json()['draft'],draft)
