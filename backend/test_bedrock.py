import json
import sqlite3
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
                                              ('Kahaani','story','pages','body')]:
            url,api,draft=self.sample(mode,editor)
            lines=[row[field] for row in draft[collection]]
            lines[0]=('Edited line 500 g' if editor=='recipe' else 'Edited line')
            self.runtime.converse.return_value=response(lines)
            result=self.client.post(api,json={'draft':draft},headers=HEADERS).raise_for_status().json()
            self.assertIsNone(self.client.get(url).json()['draft'])
            self.assertEqual(result['draft'][collection][0][field],lines[0])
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

    def recipe_responses(self,words,result):
        def call(**params):
            if 'toolConfig' not in params:
                text='\n'.join(f'[PAGE {i}]\n{word}' for i,word in enumerate(words,1))
                if '[TITLE]' in params['system'][0]['text']:
                    text='[TITLE] '+result['title']+'\n'+'\n'.join(
                        f'[PAGE {i}] '+result[f'page{i}'] for i in range(1,4) if f'page{i}' in result)
                return {'output':{'message':{'content':[{'text':text}]}}}
            name=params['toolConfig']['toolChoice']['tool']['name']
            data={'lines':words} if name=='translate' else result
            return {'output':{'message':{'content':[{'toolUse':{'name':name,'input':data}}]}}}
        self.runtime.converse.side_effect=call

    def test_daily_limit_before_translation(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        db=sqlite3.connect(self.folder/'library.sqlite')
        self.addCleanup(db.close)
        with db:
            db.executemany('INSERT INTO model_attempts DEFAULT VALUES',[()]*39)
        def submit():
            return self.client.post(api,json={'text':'Wash carrots.'},headers=HEADERS)
        for count in (39,40):
            result=submit()
            self.assertEqual(result.status_code,429)
            self.assertIn(f'{count}/40',result.json()['detail'])
            self.assertIn('Try again on',result.json()['detail'])
            with db:
                db.execute('INSERT INTO model_attempts DEFAULT VALUES')
        self.guard.assert_not_called()
        self.runtime.converse.assert_not_called()
        with db:
            db.execute("UPDATE model_attempts SET created=datetime('now','-25 hours')")
        self.guard.side_effect=RuntimeError('Credit check')
        self.assertEqual(submit().status_code,409)
        self.guard.assert_called_once()

    def test_english_recipe(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        source='[0] Hello friends!\n[4] एक किलो गाजर धो लें।\n[8] थोड़ा घी डालो।'
        result={'title':'Carrots with ghee','steps':[
            {'text':'Wash one kilogram of carrots.','source':2},
            {'text':'Add a little ghee.','source':3}],
            'ingredients':[{'name':'carrots','amount':'one kilogram','step':1},
                           {'name':'ghee','amount':'a little','step':2}]}
        self.recipe_responses(['Hello friends!', 'Wash one kilogram of carrots.', 'Add a little ghee.'],result)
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

    def test_english_handoff_and_empty_step(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        result={'title':'Tomato soup','ingredients':[{'name':'milk','amount':'','step':3}],
                'steps':[{'source':1,'text':'Cube 2 tomatoes.'},{'source':1,'text':''},
                         {'source':1,'text':'Add milk.'}]}
        self.recipe_responses(['Cut 2 tomatoes and add milk.'],result)
        source='[0] २ टमाटर काटो और दूध डालो।'
        draft=self.client.post(api,headers=HEADERS,json={'text':source}).raise_for_status().json()
        self.assertEqual(self.guard.call_count,2)
        sent=self.runtime.converse.call_args.kwargs['messages'][0]['content'][0]['text']
        self.assertEqual(json.loads(sent),[{'line':1,'words':'Cut 2 tomatoes and add milk.'}])
        self.assertEqual([i['step'] for i in draft['ingredients']],[1,0])
        self.assertEqual(draft['steps'][1]['text'],'Add milk.')
        self.assertEqual(draft['text'],source)
        result['steps']=[{'source':1,'text':' '}]
        self.assertEqual(self.client.post(api,headers=HEADERS,json={'text':source}).status_code,502)

    def test_hindi_spoken_tablespoons_and_split_kilograms(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        source='[2.67] सबसे पहले 1\n[5.62] kg गाजर\n[17.39] कद्दूकस करें\n[29.91] दो बड़े चम्मच घी 10 मिनट 1L दूध'
        result={'title':'Carrot pudding','steps':[
            {'source':2,'text':'Wash 1 kg carrots.'},
            {'source':3,'text':'Grate the carrots.'},
            {'source':4,'text':'Add 2 tablespoons of ghee. Cook for 10 minutes. Add 1L of milk.'}],
            'ingredients':[{'name':'full cream milk','amount':'1L','step':4}]}
        self.recipe_responses(['First', '1 kg carrots', 'Grate them', '2 tablespoons ghee 10 min 1L milk'],result)
        def make():
            return self.client.post(api,headers=HEADERS,json={'text':source})
        draft=make().raise_for_status().json()
        self.assertEqual(draft['ingredients'][0]['step'],2)
        self.assertEqual(draft['text'],source)
        self.assertEqual(draft['steps'][2]['start'],29.91)
        self.assertEqual(self.runtime.converse.call_count,2)
        for bad in ['3 tablespoons','2 teaspoons']:
            result['steps'][2]['text']=f'Add {bad} of ghee. Cook for 10 minutes. Add 1L of milk.'
            self.assertEqual(make().status_code,502)

    def test_unsized_spoons_and_fraction_in_english(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        source='दो चम्मच घी डालें। 1/2 कप चीनी डालें। एक चम्मच घी डालकर दो मिनट भूनें।'
        result={'title':'Dessert','steps':[
            {'source':1,'text':'Heat 2 tablespoons of ghee. Add ½ cup sugar.'},
            {'source':1,'text':'Add one spoonful of ghee. Cook for two more minutes.'}],
            'ingredients':[{'name':'ghee','amount':'2 tbsp','step':1}]}
        self.recipe_responses(['Add 2 spoonfuls of ghee, 1/2 cup sugar and another spoonful of ghee. Roast for 2 minutes.'],result)
        draft=self.client.post(api,headers=HEADERS,json={'text':source}).raise_for_status().json()
        self.assertIn('2 spoonfuls',draft['steps'][0]['text'])
        self.assertEqual(draft['ingredients'][0]['amount'],'2 spoonfuls')
        self.assertEqual(self.runtime.converse.call_count,2)

    def test_merged_translation_and_repeated_ingredient(self):
        url,_,_=self.sample('Rasoi','recipe')
        api=url.removesuffix('/recipe')+'/english-recipe?region=ap-south-1'
        self.recipe_responses(['(1) Add 2 spoonfuls of ghee and another spoonful later.'],{
            'title':'Carrot pudding','ingredients':[
                {'name':'ghee','amount':'2 spoonfuls','step':1},
                {'name':'ghee','amount':'1 spoonful','step':3}],
            'steps':[{'source':1,'text':'Heat 2 spoonfuls of ghee in a heavy oil wok.'},
                     {'source':1,'text':'Add 1 spoonful of ghee.'}]})
        draft=self.client.post(api,headers=HEADERS,json={
            'text':'[1] दो चम्मच घी डालो\n[10] एक चम्मच घी डालो'}).raise_for_status().json()
        self.assertEqual([i['step'] for i in draft['ingredients']],[0,1])
        self.assertIn('heavy-bottomed wok',draft['steps'][0]['text'])
        self.assertIsNone(draft['steps'][1]['start'])

    def generate_draft(self,editor,mode,text,translated,result):
        uid=self.client.post('/api/notes',data={'title':'Test','mode':mode,'text':text}).json()['id']
        base='/api/clips/'+uid+'/'
        url=base+'english-'+editor+'?region=ap-south-1'
        self.assertEqual(self.client.post(url,json={'text':text}).status_code,403)
        self.recipe_responses(translated,result)
        response=self.client.post(url,headers=HEADERS,json={'text':text})
        self.assertEqual(self.guard.call_count,2)
        calls=self.runtime.converse.call_args_list
        if editor=='story':
            self.assertIn('[PAGE 3]',calls[0].kwargs['messages'][0]['content'][0]['text'])
        for call in calls:
            self.assertEqual(call.kwargs['modelId'],'apac.amazon.nova-pro-v1:0')
        second=calls[-1].kwargs['messages'][0]['content'][0]['text']
        if editor=='story':
            self.assertEqual(second,'\n\n'.join(f'[PAGE {i}]\n{word}' for i,word in enumerate(translated,1)))
        else:
            self.assertEqual([row['words'] for row in json.loads(second)],translated)
        return base+editor,response

    def test_english_companion_story_sources(self):
        text='[1] बर्फ गिरी।\n[5] चाय बनी।\n[8] तारे दिखे।'
        result={'title':'Winter','page1':'Snow fell.','page2':'Tea was ready.',
                'page3':'Stars came out.','quote':'invented','start':999}
        url,response=self.generate_draft('story','Rasoi',text,
            ['Snow fell.','Tea was ready.','Stars appeared.'],result)
        draft=response.raise_for_status().json()
        self.assertEqual([page['start'] for page in draft['pages']],[1,5,8])
        self.assertEqual([page['scene'] for page in draft['pages']],['snow','tea','stars'])
        self.assertEqual(draft['pages'][1]['quote'],'चाय बनी।')
        self.client.put(url,json=draft).raise_for_status()
        self.assertEqual(self.client.get(url).json()['draft'],draft)

    def test_recover_incomplete_edit_from_translation(self):
        url,response=self.generate_draft('story','Kahaani','One. Two. Three.',
            ['One.','Two.','Three.'],{'title':'Numbers','page1':'One. Two. Three.'})
        self.assertEqual([p['body'] for p in response.raise_for_status().json()['pages']],['One.','Two.','Three.'])
        self.assertIsNone(self.client.get(url).json()['draft'])

    def test_recipe_wrong_mode_and_untranslated_source(self):
        url,_,_=self.sample('Kahaani','story')
        base=url.removesuffix('story')+'english-'
        def make(editor):
            return self.client.post(base+editor+'?region=ap-south-1',headers=HEADERS,
                                    json={'text':'One. Two. Three.'})
        self.assertEqual(make('recipe').status_code,404)
        self.guard.assert_not_called()
        self.recipe_responses(['एक','दो','तीन'],{})
        self.assertEqual(make('story').status_code,502)
        self.assertEqual(self.guard.call_count,1)

    def test_background_story_recovery(self):
        url,_,_=self.sample('Kahaani','story')
        base=url.removesuffix('story')
        job='e553b50e-7f8c-4c49-9b82-569c710c6155'
        endpoint=base+'english-story?region=ap-south-1&job='+job
        self.recipe_responses(['One.','Two.','Three.'],{'title':'Numbers',
                              'page1':'One.','page2':'Two.','page3':'Three.'})
        for i in range(2):
            r=self.client.post(endpoint,headers=HEADERS,json={'text':'One. Two. Three.'})
            self.assertEqual(r.status_code,202)
            result=self.client.get(base+'generation/'+job).raise_for_status().json()
            self.assertEqual(result['title'],'Numbers')
        self.assertEqual(self.guard.call_count,2)
        self.assertEqual(self.client.post(endpoint,headers=HEADERS,json={'text':'Changed'}).status_code,409)
        self.assertIsNone(self.client.get(url).json()['draft'])
