"""Single-user, loopback-only recording library."""
import json
from contextlib import contextmanager
import os
from .cloud import Cloud
from .bedrock import install_bedrock
from .jobs import install
from .stories import install_stories
from .samples import install_samples, install_notes
from .recipes import install_recipes
import sqlite3
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 50 * 1024 * 1024


def media_type(header):
    if header.startswith(b'RIFF') and header[8:12] == b'WAVE':
        return 'audio/wav'
    if header.startswith(b'ID3') or (len(header) >= 2 and header[0] == 255 and header[1] & 224 == 224):
        return 'audio/mpeg'
    if header.startswith(b'\x1aE\xdf\xa3') and b'webm' in header:
        return 'video/webm'
    if header[4:8] == b'ftyp':
        return 'audio/mp4' if header[8:11] == b'M4A' else 'video/mp4'
    raise HTTPException(415, 'Choose a WAV, MP3, MP4, M4A or WebM file.')


def create_app(folder, cloud=None):
    app = FastAPI(title="Andaaz Se")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)

    @contextmanager
    def connect():
        db = sqlite3.connect(folder / 'library.sqlite')
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    with connect() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS clips(
            id TEXT PRIMARY KEY, title TEXT, mode TEXT, mime TEXT,
            bytes INTEGER, created TEXT DEFAULT CURRENT_TIMESTAMP)""")

        # Keep older, unsupported library entries on disk without exposing them in the app.
        db.execute("""CREATE VIEW IF NOT EXISTS active_clips AS
                      SELECT *,rowid AS library_order FROM clips WHERE mode IN ('Rasoi','Kahaani')""")

    @app.middleware('http')
    async def protect(request, call_next):
        if request.headers.get('sec-fetch-site') == 'cross-site':
            return Response(status_code=403)
        response = await call_next(request)
        if request.url.path.startswith('/api/') or request.url.path in ('/','/index.html'):
            response.headers['Cache-Control'] = 'no-store'
            response.headers['X-Content-Type-Options'] = 'nosniff'
        return response

    @app.get('/api/clips')
    def library():
        with connect() as db:
            rows = db.execute('''SELECT clips.id, clips.title, clips.mode, clips.mime, clips.bytes, clips.created, jobs.language, jobs.state, jobs.result,
                EXISTS(SELECT 1 FROM recipes WHERE clip=clips.id) AS recipe_saved,
                (SELECT json_extract(draft,'$.title') FROM recipes WHERE clip=clips.id) AS recipe_title,
                EXISTS(SELECT 1 FROM stories WHERE clip=clips.id) AS book_saved,
                (SELECT state FROM story_backups WHERE clip=clips.id) AS story_backup
                FROM active_clips AS clips LEFT JOIN jobs ON jobs.clip=clips.id ORDER BY clips.library_order DESC''')
            return [dict(row, result=json.loads(row['result']) if row['result'] else None)
                    for row in rows]

    @app.post('/api/clips', status_code=201)
    def upload(title: str = Form(...), mode: str = Form(...), file: UploadFile = File(...)):
        title = title.strip()
        if not 1 <= len(title) <= 80 or mode not in ('Rasoi', 'Kahaani'):
            raise HTTPException(400, 'Provide a title and a valid collection.')
        if not file.size or file.size > LIMIT:
            raise HTTPException(413, 'Choose a non-empty recording up to 50 MB.')
        mime = media_type(file.file.read(128))
        if mime in ('video/webm', 'video/mp4') and (file.content_type or '').startswith('audio/'):
            mime = mime.replace('video/', 'audio/')
        file.file.seek(0)
        uid = uuid4().hex
        target = folder / uid
        try:
            with target.open('xb') as out:
                while chunk := file.file.read(1024 * 1024):
                    out.write(chunk)
            with connect() as db:
                db.execute('INSERT INTO clips(id,title,mode,mime,bytes) VALUES(?,?,?,?,?)',
                           (uid, title, mode, mime, file.size))
        except Exception:
            target.unlink(missing_ok=True)
            raise
        return {'id': uid}

    @app.get('/api/clips/{uid}')
    def playback(uid: str):
        with connect() as db:
            row = db.execute('SELECT mime FROM active_clips WHERE id=?', (uid,)).fetchone()
        if not row or not (folder / uid).is_file():
            raise HTTPException(404)
        return FileResponse(folder / uid, media_type=row['mime'])

    if cloud is None:
        enabled = os.getenv('ANDAAZ_TRIAL') == '1' and bool(os.getenv('AWS_PROFILE'))
        cloud = Cloud(os.getenv('ANDAAZ_BUCKET') if enabled else None, trial=enabled)
    install(app, connect, folder, cloud)
    frame = install_recipes(app, connect, folder)
    install_bedrock(app, connect, cloud, frame)
    install_stories(app, connect, folder, cloud)
    install_samples(app, connect)
    install_notes(app, connect)

    dist = ROOT / 'frontend/dist'
    if dist.exists():
        app.mount('/', StaticFiles(directory=dist, html=True))
    return app


app = create_app(Path(os.getenv('ANDAAZ_DATA', ROOT / '.data')))
