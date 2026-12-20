"""Private snapshots of finished books, separate from short-lived audio jobs."""
import base64
import json
from hashlib import sha256
from pathlib import Path

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException

from . import budget

BRIDGE = Path(__file__).resolve().parents[1] / 'frontend/public/bridge'


def snapshot(story):
    # Include the published text and drawing instructions only. Video frames
    # still need the original recording for playback in the local editor.
    data = story.model_dump(exclude={'text'})
    data['version'] = 1
    for number, page in enumerate(data['pages'], 1):
        page.pop('quote')
        if page['scene'] == 'bridge':
            image = (BRIDGE / f'{number}.jpg').read_bytes()
            page['jpegBase64'] = base64.b64encode(image).decode('ascii')
            page['visibleHeight'] = 1076
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()


def upload(connect, cloud, uid, story):
    try:
        body = snapshot(story)
        digest = sha256(body).hexdigest()
        with connect() as db:
            row = db.execute('SELECT bucket,digest FROM story_backups WHERE clip=?', (uid,)).fetchone()
            if not row:
                return 'local'
            if row['bucket'] != cloud.bucket:
                return 'pending'
            if row['digest'] == digest:
                db.execute("UPDATE story_backups SET state='saved' WHERE clip=?", (uid,))
                return 'saved'
        cloud.preflight()
        with connect() as db:
            db.execute('BEGIN IMMEDIATE')
            # Conservative local allowance for a write and initial storage.
            budget.reserve(db, 'story backup', 1000)
            db.execute('UPDATE story_backups SET digest=NULL WHERE clip=?', (uid,))
        cloud.s3.put_object(Bucket=cloud.bucket, ExpectedBucketOwner=cloud.owner,
                            Key=f'stories/{uid}.json', Body=body,
                            ContentType='application/json', ServerSideEncryption='AES256')
        with connect() as db:
            db.execute("UPDATE story_backups SET digest=?,state='saved' WHERE clip=?", (digest, uid))
        return 'saved'
    except (ClientError, BotoCoreError, HTTPException, OSError, RuntimeError):
        return 'pending'
