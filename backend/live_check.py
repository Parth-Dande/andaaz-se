"""Explicit trial-only integration check. Use short synthetic English clips only."""
import argparse
import json
import os
import sqlite3
import time
from pathlib import Path

from botocore.exceptions import BotoCoreError, ClientError
from fastapi.testclient import TestClient

from .cloud import Cloud, REGION, audio
from .trial import CONFIG, check_trial

CASES = [('Rasoi', 'recipe'), ('Bunaai', 'pattern'), ('Kahaani', 'story')]


def verify_cleanup(cloud, name):
    for suffix in ('wav', 'json'):
        try:
            cloud.s3.head_object(Bucket=cloud.bucket, ExpectedBucketOwner=cloud.owner,
                                 Key=f'jobs/{name}.{suffix}')
        except ClientError as exc:
            if exc.response['Error']['Code'] not in ('404','NoSuchKey'):
                raise
        else:
            raise RuntimeError('S3 cleanup incomplete.')
    if cloud.status(name) != 'MISSING':
        raise RuntimeError('Job deletion not yet confirmed.')


def run_case(client, folder, cloud, mode, editor, content, bedrock=False):
    base = '/api/clips'
    uid = client.post(base, data={'title':'Synthetic '+mode,'mode':mode},
                      files={'file':('speech.wav',content,'audio/wav')}).raise_for_status().json()['id']
    path = base+'/'+uid
    started = time.monotonic()
    try:
        client.post(path+'/transcribe',headers={'X-Andaaz-Action':'transcribe'},
                    data={'language':'en-US'}).raise_for_status()
        db=sqlite3.connect(folder/'library.sqlite')
        try:
            name=db.execute('SELECT name FROM jobs WHERE clip=?',(uid,)).fetchone()[0]
        finally:
            db.close()
        while time.monotonic()-started < 240:
            state=client.post(path+'/sync').raise_for_status().json()['state']
            if state != 'PENDING':
                break
            time.sleep(4)
        if state != 'DONE':
            raise RuntimeError('Transcription incomplete: '+state)
        verify_cleanup(cloud,name)
        source=client.get(path+'/'+editor).raise_for_status().json()['source']
        if not source.startswith('['):
            raise RuntimeError('Missing timestamped speech.')
        endpoint=path+'/'+editor
        draft=client.post(endpoint,json={'text':source}).raise_for_status().json()
        if os.getenv('ANDAAZ_SHOW_SYNTHETIC')=='1':
            print('Synthetic test:', draft, flush=True)
        if editor=='recipe' and not draft['ingredients']:
            raise RuntimeError('No recipe ingredients recognized.')
        if editor=='pattern':
            if not draft['rows']:
                raise RuntimeError('No pattern rows recognized.')
            checks=client.post(endpoint+'/check',json=draft).raise_for_status().json()
            if os.getenv('ANDAAZ_SHOW_SYNTHETIC')=='1':
                print('Stitch validation:',checks,flush=True)
            if any('manually' in check['message'] for check in checks):
                raise RuntimeError('Unrecognized stitch in test clip.')
        if editor=='story' and len(draft['pages'])!=3:
            raise RuntimeError('Incomplete book.')
        assisted = False
        if bedrock:
            route = client.get('/api/cloud').json()['bedrock']
            print(mode, route['region'], route['model'], flush=True)
            result = client.post(path+'/bedrock/'+editor, headers={'X-Andaaz-Action':'bedrock'},
                                 json={'draft':draft,'region':route['region']})
            if result.is_success:
                proposal = result.json()
                field = {'recipe':'steps','pattern':'rows','story':'pages'}[editor]
                editable = {'recipe':'text','pattern':'stitches','story':'body'}[editor]
                proposed = proposal['draft']
                if len(proposed[field]) != len(draft[field]):
                    raise RuntimeError('Bedrock changed the number of entries.')
                for original, changed in zip(draft[field], proposed[field]):
                    original[editable] = changed[editable]
                if draft != proposed or proposal['model'] != route['model']:
                    raise RuntimeError('Unexpected model or changed source fields.')
                if os.getenv('ANDAAZ_SHOW_SYNTHETIC') == '1':
                    print('Proposal:', [row[editable] for row in proposed[field]], proposal['review'], flush=True)
                draft = proposed
                assisted = True
                print(mode, 'Bedrock proposal received',flush=True)
            else:
                print(mode, 'Bedrock failed:',result.json()['detail'],
                      result.headers.get('X-AWS-Request-Id',''),flush=True)
        client.put(endpoint,json=draft).raise_for_status()
        if client.get(endpoint).json()['draft'] != draft:
            raise RuntimeError('Draft round trip failed.')
        print(mode, 'draft saved and reloaded, staging and job removed, seconds:',
              round(time.monotonic()-started,1),flush=True)
        return assisted
    finally:
        response=client.delete(path)
        if response.status_code!=204:
            print('Pending cleanup. Use the retained check database to sync the job.', flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('clips',nargs=3,metavar='SYNTHETIC_CLIP')
    parser.add_argument('--bedrock',action='store_true',help='Also submit each generated draft for live Bedrock review')
    args=parser.parse_args()
    clips=[audio(p) for p in args.clips]
    if any(len(wav)>15*32000+44 for wav in clips):
        raise SystemExit('Each synthetic clip must be at most 15 seconds.')
    config=json.loads(CONFIG.read_text())
    cloud=Cloud(config['bucket'],trial=True)
    if config['region']!=REGION or check_trial(cloud.session, bedrock=args.bedrock)!=config['owner']:
        raise SystemExit('Restore the configured account and region.')
    cloud.preflight()
    folder=CONFIG.parent/'live-check'
    os.environ['ANDAAZ_DATA']=str(folder)
    from .main import create_app
    with TestClient(create_app(folder,cloud)) as client:
        if client.get('/api/clips').json():
            raise SystemExit('Resolve pending live-check jobs before starting new ones.')
        reviewed=[]
        for (mode,editor),wav in zip(CASES,clips):
            reviewed.append(run_case(client,folder,cloud,mode,editor,wav,args.bedrock))
        if args.bedrock and not all(reviewed):
            raise SystemExit(f'Bedrock verification incomplete: {sum(reviewed)}/3 reviews succeeded.')


if __name__=='__main__':
    try:
        main()
    except ClientError as exc:
        raise SystemExit('AWS error: '+exc.response['Error']['Code'])
    except BotoCoreError as exc:
        raise SystemExit(type(exc).__name__)
