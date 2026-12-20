import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi.testclient import TestClient
from pydantic import ValidationError

from .art import MODEL, Plan
from .cloud import Cloud
from .main import create_app

HEADERS={'X-Andaaz-Action':'bedrock'}
TEXT='[1] A red kite rose.\n[4] It crossed the river.\n[9] We lit a lantern.'


def drawing():
    return dict(environment='Sunlit valley',cast=[dict(name='Nila',look='bob',skin='#BC8765',
                hair='#442738',coat='#E8B439',accent='#F89212')],scenes=[
        dict(page=i,description=kind,place='field',light='day',sky='#92D3D9',ground='#5D7B42',
             actors=[dict(name='Nila',x=260,y=480,height=270,pose='wave',face='left')],
             objects=[dict(kind=kind,color='#C54644',w=82,h=75,x=510,y=230)],
             paths=[dict(points=[[100,100],[150,210]],width=2,color='#764642')])
        for i,kind in enumerate(['kite','boat','lantern'],1)])


def reply(value):
    return {'output':{'message':{'content':[{'text':json.dumps(value)}]}},
            'usage':{'inputTokens':1000,'outputTokens':1000}}


class IllustrationTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder=Path(temp.name)
        self.cloud=Cloud('test',trial=True)
        self.cloud.session=Mock()
        self.runtime=self.cloud.session.client.return_value
        self.runtime.converse.return_value=reply(drawing())
        self.client=TestClient(create_app(self.folder,self.cloud))
        patcher=patch('backend.bedrock.check_trial')
        self.guard=patcher.start()
        self.addCleanup(patcher.stop)
        uid=self.client.post('/api/notes',data={'title':'Test','text':TEXT,'mode':'Kahaani'}).json()['id']
        self.base='/api/clips/'+uid
        self.url=self.base+'/illustrations?region=ap-south-1'
        self.book=self.client.post(self.base+'/story',json={'text':TEXT}).json()
        self.pages={'pages':[p['body'] for p in self.book['pages']]}

    def post(self,**extra):
        return self.client.post(self.url,json={**self.pages,**extra},headers=HEADERS)

    def test_cache_and_save(self):
        job=str(uuid4())
        self.assertEqual(self.client.post(self.url+'&job='+job,json=self.pages,headers=HEADERS).status_code,202)
        data=self.client.get(self.base+'/generation/'+job).raise_for_status().json()
        self.assertEqual(data['usage']['estimatedUSD'],0.0047)
        self.assertEqual(self.runtime.converse.call_args.kwargs['modelId'],MODEL)
        self.assertEqual([s['objects'][0]['kind'] for s in data['artwork']['scenes']],['kite','boat','lantern'])
        self.assertTrue(self.post().json()['cached'])
        self.book['artwork']=data['artwork']
        for page in self.book['pages']:page['scene']='custom'
        self.client.put(self.base+'/story',json=self.book).raise_for_status()
        reopened=TestClient(create_app(self.folder,Cloud(None)))
        self.assertEqual(reopened.get(self.base+'/story').json()['draft'],self.book)
        self.assertEqual(self.guard.call_count,1)
        self.assertEqual(self.runtime.converse.call_count,1)
        self.client.delete(self.base).raise_for_status()
        db=sqlite3.connect(self.folder/'library.sqlite')
        self.addCleanup(db.close)
        self.assertEqual(db.execute('SELECT count(*) FROM art_cache').fetchone()[0],0)
        self.assertEqual(db.execute('SELECT input_tokens,output_tokens FROM model_usage').fetchone(),(1000,1000))

    def test_revision_keeps_other_pages_and_character(self):
        old=self.post().json()['artwork']
        value=drawing()
        value['cast'][0]['coat']='#111111'
        value['scenes']=value['scenes'][1:2]
        value['scenes'][0]['objects'][0]['kind']='rainbow'
        self.runtime.converse.return_value=reply(value)
        updated=self.post(current=old,page=2,changes='Add a rainbow').raise_for_status().json()['artwork']
        self.assertEqual(updated['scenes'][::2],old['scenes'][::2])
        self.assertEqual(updated['cast'],old['cast'])
        self.assertEqual(updated['scenes'][1]['objects'][0]['kind'],'rainbow')
        self.assertIn('Add a rainbow',str(self.runtime.converse.call_args))
        self.assertEqual(self.guard.call_count,2)

    def test_unsafe_drawing_inputs(self):
        for change in [dict(kind='script'),dict(kind='image'),dict(onload='boom'),dict(x=801),
                       dict(y=-1),dict(w=0),dict(h=601),dict(color='url(https://invalid)'),
                       dict(x='4'),dict(x=True),dict(color='#ab1'),dict(color='red')]:
            data=drawing()
            data['scenes'][0]['objects'][0].update(change)
            with self.assertRaises(ValidationError):Plan.model_validate(data)
        for bad in [{'points':[[1,2],[3,'L']]},{'width':30},{'points':[[0,0]]*33},
                    {'points':[[0,0],[0,601]]},{'d':'M0 0Z'}]:
            data=drawing()
            data['scenes'][0]['paths'][0].update(bad)
            with self.assertRaises(ValidationError):Plan.model_validate(data)
        data=drawing()
        data['scenes'][0]['objects']*=25
        with self.assertRaises(ValidationError):Plan.model_validate(data)
        self.assertEqual(self.client.put(self.base+'/story',json={**self.book,'artwork':data}).status_code,422)

    def test_bad_output_billed_once_without_draft_loss(self):
        self.client.put(self.base+'/story',json=self.book).raise_for_status()
        bad=reply(drawing())
        bad['output']['message']['content'][0]['text']='{"scenes":'
        self.runtime.converse.return_value=bad
        self.assertEqual(self.post().status_code,502)
        self.assertEqual(self.client.get(self.base+'/story').json()['draft'],self.book)
        self.assertEqual(self.runtime.converse.call_count,1)
        db=sqlite3.connect(self.folder/'library.sqlite')
        self.addCleanup(db.close)
        self.assertEqual(db.execute('SELECT count(*) FROM model_usage').fetchone()[0],1)
        self.assertEqual(db.execute('SELECT count(*) FROM art_cache').fetchone()[0],0)

    def test_guard_before_spending(self):
        self.assertEqual(self.client.post(self.url,json=self.pages).status_code,403)
        self.assertEqual(self.post(page=1,changes='x'*201).status_code,422)
        self.assertEqual(self.post(page=4).status_code,422)
        self.assertEqual(self.client.post(self.url.replace('ap-south-1','us-east-1'),
                                          json=self.pages,headers=HEADERS).status_code,409)
        self.guard.assert_not_called()
        self.guard.side_effect=RuntimeError('Credits unavailable')
        self.assertEqual(self.post().status_code,409)
        self.runtime.converse.assert_not_called()

    def test_recover_known_look_and_reject_invalid_scene_references(self):
        plan=drawing()
        plan['cast'][0]['look']='short bob'
        self.assertEqual(Plan.model_validate(plan).cast[0].look,'bob')
        plan['scenes'][0]['actors'][0]['name']='An unknown character'
        with self.assertRaises(ValidationError):Plan.model_validate(plan)
        plan=drawing()
        plan['scenes'][1]['page']=1
        with self.assertRaises(ValidationError):Plan.model_validate(plan)
        plan=drawing()
        plan['scenes'][0]['actors']*=7
        with self.assertRaises(ValidationError):Plan.model_validate(plan)

    def test_custom_scene_requires_plan(self):
        self.book['pages'][0]['scene']='custom'
        self.assertEqual(self.client.put(self.base+'/story',json=self.book).status_code,422)

    @patch.dict('os.environ', {'ANDAAZ_FOUR_RUNS':'1'})
    def test_demo_long_story_and_persistent_allowance(self):
        client=TestClient(create_app(self.folder,self.cloud))
        db=sqlite3.connect(self.folder/'library.sqlite')
        self.addCleanup(db.close)
        with db:
            db.executemany('INSERT INTO model_attempts DEFAULT VALUES',[()]*40)
        text='\n'.join(f'[{i*36}] '+('एक दिन रीना और उसकी दादी नदी किनारे गए। '*5) for i in range(6))
        lines='\n'.join(f'[PAGE {i}] Reena and Grandma walked to the river.' for i in range(1,7))
        plan=drawing()
        for i,kind in enumerate(['moon','flower','bird'],4):
            scene=drawing()['scenes'][0]
            scene['page']=i
            scene['objects'][0]['kind']=kind
            plan['scenes'].append(scene)
        def answer(**kwargs):
            prompt=kwargs['system'][0]['text']
            if 'illustrator' in prompt:
                return reply(plan)
            self.assertIn('[PAGE 6]',kwargs['messages'][0]['content'][0]['text'])
            return {'output':{'message':{'content':[{'text':('[TITLE] Reena\n' if '[TITLE]' in prompt else '')+lines}]}}}
        self.runtime.converse.side_effect=answer
        def make():
            return client.post(self.base+'/english-story?region=ap-south-1',json={'text':text},headers=HEADERS)
        book=make().raise_for_status().json()
        self.assertEqual([p['start'] for p in book['pages']],[0,36,72,108,144,180])
        body={'pages':[p['body'] for p in book['pages']]}
        book['artwork']=client.post(self.url,json=body,headers=HEADERS).raise_for_status().json()['artwork']
        self.assertEqual(len(book['artwork']['scenes']),6)
        for page in book['pages']:
            page['scene']='custom'
        client.put(self.base+'/story',json=book).raise_for_status()
        client=TestClient(create_app(self.folder,self.cloud))
        self.assertEqual(client.get(self.base+'/story').json()['draft'],book)
        self.assertEqual(client.get('/api/demo-budget').json(),dict(audio=4,draft=3,edit=3,illustrate=3,revision=3))
        for _ in range(3):
            make().raise_for_status()
        self.assertEqual(make().status_code,429)
        self.assertEqual(self.runtime.converse.call_count,9)
        self.assertEqual(client.get('/api/demo-budget').json()['illustrate'],3)

    @patch.dict('os.environ', {'ANDAAZ_FOUR_RUNS':'1'})
    def test_demo_audio_allowance(self):
        client=TestClient(create_app(self.folder,self.cloud))
        with patch('backend.jobs.audio',return_value=b'audio'), patch.object(self.cloud,'preflight'), patch.object(self.cloud,'start') as start:
            for i in range(5):
                uid=client.post('/api/clips',data={'mode':'Kahaani','title':'Story'},
                    files={'file':('sample.wav',b'RIFF0000WAVE')}).raise_for_status().json()['id']
                result=client.post('/api/clips/'+uid+'/transcribe',data={'language':'hi-IN'},
                                   headers={'X-Andaaz-Action':'transcribe'})
                self.assertEqual(result.status_code,200 if i<4 else 429)
            self.assertEqual(start.call_count,4)
        self.assertEqual(client.get('/api/demo-budget').json()['draft'],4)
