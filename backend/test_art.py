import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from uuid import uuid4

from botocore.exceptions import ClientError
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


def single(plan,page):
    return {**plan,'scenes':[plan['scenes'][page-1]]}


class IllustrationTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder=Path(temp.name)
        self.cloud=Cloud('test',trial=True)
        self.cloud.session=Mock()
        self.cloud.owner='000000000000'
        self.cloud.preflight=Mock()
        self.cloud.s3=Mock()
        self.runtime=self.cloud.session.client.return_value
        self.runtime.converse.side_effect=[reply(single(drawing(),i)) for i in range(1,4)]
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

    def test_cooking_art(self):
        uid=self.client.post('/api/notes',data={'title':'Test','text':'Dice an onion.','mode':'Rasoi'}).json()['id']
        base='/api/clips/'+uid
        body=dict(title='Onions',sceneText='Dice an onion.',step=1,ingredients=['1 onion'],
                  cue='Small cubes',environment='',changes='',previousStep='',previousPicture='')
        picture=dict(description='Onion cubes',environment='Amber board',background='#fedabc',
                     objects=[dict(kind='cubes',x=320,y=320,w=210,h=190,color='#fdeddd')],paths=[])
        def respond(value):
            return {'output':{'message':{'content':[{'toolUse':{'name':'illustrate','input':value}}]}},
                    'usage':{'inputTokens':1000,'outputTokens':500}}
        self.runtime.converse.side_effect=[respond(picture),respond({**picture,'background':'url(bad)'})]
        def post(**extra):
            return self.client.post(base+'/illustrations?region=ap-south-1',json={**body,**extra},headers=HEADERS)
        self.assertEqual(post().raise_for_status().json()['picture'],picture)
        self.assertTrue(post().json()['cached'])
        self.assertEqual(self.runtime.converse.call_count,1)
        draft=dict(text='Dice an onion.',ingredients=[],steps=[dict(text=body['sceneText'],cue=body['cue'],picture=picture,start=7)])
        self.client.put(base+'/recipe',json=draft).raise_for_status()
        self.assertEqual(post(redraw=True,changes='More cubes').status_code,502)
        step=self.client.get(base+'/recipe').json()['draft']['steps'][0]
        self.assertEqual(step['picture'],picture)
        self.assertEqual(step['start'],7)
        self.runtime.converse.side_effect=[reply(picture)]
        method=[dict(instruction='Dice an onion.',cue=''),dict(instruction='Fry until golden.',cue='Golden')]
        result=post(method=method,sceneText='Finished dish').raise_for_status().json()
        args=self.runtime.converse.call_args.kwargs
        self.assertIn('finished dish',args['system'][0]['text'])
        self.assertTrue(args['system'][0]['text'].startswith('Start fresh.'))
        self.assertEqual(json.loads(args['messages'][0]['content'][0]['text'])['method'],method)
        self.client.put(base+'/recipe',json={**draft,'cover':result['picture']}).raise_for_status()
        self.assertEqual(self.client.get(base+'/recipe').json()['draft']['cover'],picture)
        picture['objects'][0]['kind']='script'
        self.assertEqual(self.client.put(base+'/recipe',json=draft).status_code,422)

    def test_nova_tool_error_falls_back_only_for_failed_scene(self):
        error=ClientError({'Error':{'Code':'ModelErrorException',
            'Message':'Model produced invalid sequence as part of ToolUse.'}},'Converse')
        self.runtime.converse.side_effect=[reply(single(drawing(),1)),error,
            reply(single(drawing(),2)),reply(single(drawing(),3))]
        result=self.post().raise_for_status().json()
        self.assertEqual(len(result['artwork']['scenes']),3)
        calls=[c.kwargs for c in self.runtime.converse.call_args_list]
        self.assertEqual(['toolConfig' in c for c in calls],[True,True,False,True])
        self.assertEqual(calls[1]['messages'],calls[2]['messages'])
        self.assertIn('JSON object',calls[2]['system'][0]['text'])
        self.assertEqual(self.guard.call_count,4)
        with sqlite3.connect(self.folder/'library.sqlite') as db:
            self.assertEqual(db.execute("SELECT count(*) FROM spend WHERE operation='illustrate'").fetchone()[0],4)
        self.assertTrue(self.post().json()['cached'])
        self.runtime.converse.side_effect=[error,error]
        self.assertEqual(self.post(page=1).status_code,502)
        self.assertEqual(self.runtime.converse.call_count,6)

    def test_no_illustration_retry_for_throttle(self):
        self.runtime.converse.side_effect=ClientError({'Error':{'Code':'ThrottlingException',
            'Message':'Too many requests'}},'Converse')
        self.assertEqual(self.post().status_code,502)
        self.assertEqual(self.runtime.converse.call_count,1)

    def test_bridge_mp4_six_local_scenes(self):
        clip=self.client.post('/api/clips',data={'title':'Half-Built  BRIDGE','mode':'Kahaani'},
            files={'file':('voice.mp4',b'0000ftypisom0000','video/mp4')}).raise_for_status().json()
        base='/api/clips/'+clip['id']
        text='[0] नाव। [1] काका रामनाथ। [2] दो महीने बाद। [3] पुल बन गया। [4] अगले महीने बारिश। अब गाँव वालों ने माफी माँगी।'.replace(' [','\n[')
        lines='\n'.join(f'[PAGE {i}] Scene number {i}.' for i in range(1,7))
        def result(body):
            return {'output':{'message':{'content':[{'text':body}]}},'usage':{'inputTokens':500,'outputTokens':100}}
        self.runtime.converse.side_effect=[result(lines),result('[TITLE] The Bridge\n'+lines)]
        book=self.client.post(base+'/english-story?region=ap-south-1',headers=HEADERS,json={'text':text}).raise_for_status().json()
        self.assertEqual([p['scene'] for p in book['pages']],['bridge']*6)
        self.assertEqual([p['start'] for p in book['pages']],[0,1,2,3,4,4])
        self.client.put(base+'/story',json=book).raise_for_status()
        self.assertEqual(self.client.get(base+'/story').json()['draft'],book)
        self.assertEqual(self.runtime.converse.call_count,2)

    def test_whole_story_cover(self):
        pages=self.pages['pages']*2
        result=self.client.post(self.url,json={'pages':pages,'cover':True,'title':'The kite'},headers=HEADERS)
        self.assertEqual(len(result.raise_for_status().json()['artwork']['scenes']),1)
        self.assertEqual(self.runtime.converse.call_count,1)
        args=self.runtime.converse.call_args.kwargs
        self.assertTrue(args['system'][0]['text'].startswith('Start fresh.'))
        self.assertIn('whole story',args['system'][0]['text'])
        data=json.loads(args['messages'][0]['content'][0]['text'])
        self.assertEqual(data['bookContext'],pages)
        self.assertNotIn('cast',data)
        self.assertEqual(data['targetPage'],1)
        self.assertEqual(self.post(cover=True,page=2).status_code,422)

    def test_cache_and_save(self):
        job=str(uuid4())
        self.assertEqual(self.client.post(self.url+'&job='+job,json=self.pages,headers=HEADERS).status_code,202)
        data=self.client.get(self.base+'/generation/'+job).raise_for_status().json()
        self.assertAlmostEqual(data['usage']['estimatedUSD'],0.0141)
        prompts=[json.loads(call.kwargs['messages'][0]['content'][0]['text']) for call in self.runtime.converse.call_args_list]
        self.assertEqual([p['sceneText'] for p in prompts],self.pages['pages'])
        self.assertEqual([p['targetPage'] for p in prompts],[1,2,3])
        self.assertEqual(prompts[1]['cast'],drawing()['cast'])
        self.assertEqual(self.runtime.converse.call_args.kwargs['modelId'],MODEL)
        self.assertEqual([s['objects'][0]['kind'] for s in data['artwork']['scenes']],['kite','boat','lantern'])
        self.assertTrue(self.post().json()['cached'])
        self.book['artwork']=data['artwork']
        for page in self.book['pages']:page['scene']='custom'
        self.client.put(self.base+'/story',json=self.book).raise_for_status()
        reopened=TestClient(create_app(self.folder,Cloud(None)))
        self.assertEqual(reopened.get(self.base+'/story').json()['draft'],self.book)
        self.assertEqual(self.guard.call_count,3)
        self.assertEqual(self.runtime.converse.call_count,3)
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
        self.runtime.converse.side_effect=[reply(value)]
        updated=self.post(current=old,page=2,changes='Add a rainbow').raise_for_status().json()['artwork']
        self.assertEqual(updated['scenes'][::2],old['scenes'][::2])
        self.assertEqual(updated['cast'],old['cast'])
        self.assertEqual(updated['scenes'][1]['objects'][0]['kind'],'rainbow')
        self.assertIn('Add a rainbow',str(self.runtime.converse.call_args))
        self.assertEqual(self.guard.call_count,4)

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
        self.runtime.converse.side_effect=[bad]
        self.assertEqual(self.post(page=2).status_code,502)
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
                target=json.loads(kwargs['messages'][0]['content'][0]['text'])['targetPage']
                return reply(single(plan,target))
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
        self.assertLess(client.get('/api/budget').json()['remaining'],10)
        for _ in range(3):
            make().raise_for_status()
        make().raise_for_status()
        self.assertEqual(self.runtime.converse.call_count,16)
        with db:
            db.execute("INSERT INTO spend(operation,micros) VALUES('other', 9900000)")
        self.assertEqual(make().status_code,429)
        self.assertEqual(self.runtime.converse.call_count,16)

    def test_demo_audio_allowance(self):
        client=TestClient(create_app(self.folder,self.cloud))
        with patch('backend.jobs.audio',return_value=b'audio'), patch.object(self.cloud,'preflight'), patch.object(self.cloud,'start') as start:
            for i in range(5):
                uid=client.post('/api/clips',data={'mode':'Kahaani','title':'Story'},
                    files={'file':('sample.wav',b'RIFF0000WAVE')}).raise_for_status().json()['id']
                result=client.post('/api/clips/'+uid+'/transcribe',data={'language':'hi-IN'},
                                   headers={'X-Andaaz-Action':'transcribe'})
                self.assertEqual(result.status_code,200)
            self.assertEqual(start.call_count,5)
        self.assertLess(client.get('/api/budget').json()['remaining'],10)

    def test_tool_response(self):
        self.runtime.converse.side_effect=[{'output':{'message':{'content':[
            {'toolUse':{'name':'illustrate','input':single(drawing(),i)}}]}}} for i in range(1,4)]
        result=self.post().raise_for_status().json()
        self.assertEqual(result['failed'],[])
        self.assertEqual(result['artwork'],drawing())
        self.assertEqual(self.runtime.converse.call_args.kwargs['toolConfig']['toolChoice']['tool']['name'],'illustrate')

    def test_isolated_page_recovery(self):
        plan=drawing()
        plan['scenes'][1]['actors'][0]['name']='unknown'
        self.runtime.converse.side_effect=[reply(single(plan,i)) for i in range(1,4)]
        result=self.post(pages=['A kite flew.','Rain fell on the station clock and the locker.','A lantern shone.']).json()
        self.assertEqual(result['failed'],[2])
        self.assertEqual(result['artwork']['scenes'],plan['scenes'][::2])
        self.assertEqual(self.runtime.converse.call_count,3)

    def test_failed_redraw_never_replaces_art(self):
        self.runtime.converse.side_effect=[reply({})]
        self.assertEqual(self.post(current=drawing(),page=2).status_code,502)
