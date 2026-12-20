import json
from threading import Lock
from uuid import uuid4

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import Form, HTTPException, Request
from fastapi.responses import JSONResponse

from .cloud import REGION, audio
from . import bedrock, demo_budget


def install(app, connect, folder, cloud):
    demo_budget.install(app, connect, cloud, bedrock.ROUTE['region'])
    lock = Lock()
    with connect() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS jobs(
            clip TEXT PRIMARY KEY, name TEXT, bucket TEXT, region TEXT,
            language TEXT, state TEXT, result TEXT)""")
        db.execute("CREATE TABLE IF NOT EXISTS attempts(name TEXT PRIMARY KEY)")

    @app.exception_handler(BotoCoreError)
    @app.exception_handler(ClientError)
    def aws_error(request, exc):
        code = exc.response['Error']['Code'] if isinstance(exc, ClientError) else type(exc).__name__
        return JSONResponse({'detail': f'AWS ({code}). Check login, region and permissions, then check status.'},
                            status_code=502)

    def verify(job):
        if not cloud.bucket:
            raise HTTPException(503, 'AWS is disabled. Configure ANDAAZ_BUCKET first.')
        if job and (job['bucket'], job['region']) != (cloud.bucket, REGION):
            raise HTTPException(409, 'Restore the original bucket and region to finish this job.')

    @app.get('/api/cloud')
    def config():
        return {**({'fourRuns': True} if app.state.four_runs else {}), 'enabled': bool(cloud.bucket), 'region': REGION, 'bedrock': bedrock.ROUTE if cloud.bucket and cloud.trial else False}

    @app.post('/api/clips/{uid}/transcribe')
    def transcribe(uid: str, request: Request, language: str = Form(...)):
        if request.headers.get('x-andaaz-action') != 'transcribe':
            raise HTTPException(403, 'Confirm cloud processing in the app.')
        if language not in ('hi-IN', 'en-IN', 'en-US', 'auto'):
            raise HTTPException(400, 'Unsupported language.')
        with lock, connect() as db:
            if not db.execute('SELECT id FROM active_clips WHERE id=? AND bytes>0', (uid,)).fetchone():
                raise HTTPException(404)
            job = db.execute('SELECT * FROM jobs WHERE clip=?', (uid,)).fetchone()
            if job and job['state'] != 'FAILED':
                return {'state': job['state']}
            verify(None)
            if db.execute('SELECT count(*) FROM attempts').fetchone()[0] >= 20:
                raise HTTPException(429, 'The 20-attempt demo limit has been reached.')
            wav = audio(folder / uid)
            cloud.preflight()
            name = 'andaaz-' + uuid4().hex
            if app.state.four_runs:
                db.execute('BEGIN IMMEDIATE')
                demo_budget.reserve(db, 'audio')
            db.execute('INSERT INTO attempts VALUES(?)', (name,))
            db.execute("INSERT OR REPLACE INTO jobs VALUES(?,?,?,?,?,'PENDING',NULL)",
                       (uid, name, cloud.bucket, REGION, language))
            db.commit()  # Keep a recovery handle even if AWS times out.
            cloud.start(name, language, wav)
            return {'state': 'PENDING'}

    @app.post('/api/clips/{uid}/sync')
    def sync(uid: str):
        with lock, connect() as db:
            job = db.execute('SELECT * FROM jobs WHERE clip=?', (uid,)).fetchone()
            if not job:
                raise HTTPException(404)
            if job['state'] in ('DONE', 'FAILED'):
                return {'state': job['state']}
            verify(job)
            name = job['name']
            if job['state'] == 'PENDING':
                status = cloud.status(name)
                if status in ('IN_PROGRESS', 'QUEUED'):
                    return {'state': 'PENDING'}
                if status == 'COMPLETED':
                    result = json.dumps(cloud.result(name))
                    db.execute("UPDATE jobs SET state='CLEANUP',result=? WHERE clip=?", (result, uid))
                    db.commit()
            cloud.cleanup(name)
            db.execute("""UPDATE jobs SET state=CASE WHEN result IS NULL THEN 'FAILED'
                          ELSE 'DONE' END WHERE clip=?""", (uid,))
            return {'state': db.execute('SELECT state FROM jobs WHERE clip=?', (uid,)).fetchone()[0]}

    @app.delete('/api/clips/{uid}', status_code=204)
    def delete(uid: str):
        with lock, connect() as db:
            if not db.execute('SELECT 1 FROM active_clips WHERE id=?',(uid,)).fetchone():
                raise HTTPException(404)
            job = db.execute('SELECT * FROM jobs WHERE clip=?', (uid,)).fetchone()
            if job and job['state'] in ('PENDING', 'CLEANUP'):
                verify(job)
                cloud.cleanup(job['name'])
            db.execute('DELETE FROM jobs WHERE clip=?', (uid,))
            if not db.execute('DELETE FROM clips WHERE id=?', (uid,)).rowcount:
                raise HTTPException(404)
            (folder / uid).unlink(missing_ok=True)
