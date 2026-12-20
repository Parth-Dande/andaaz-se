"""Persistent, fail-closed local spend ledger. Integer microdollars, scoped to this library."""
import json
import math

from fastapi import HTTPException

LIMIT = 10_000_000
# Historical attempts predate token logging. Retain conservative allowances.
LEGACY_MODEL = 100_000
LEGACY_AUDIO = 310_000


def used(db):
    return db.execute('SELECT coalesce(sum(micros),0) FROM spend').fetchone()[0]


def install(app, connect):
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute("""CREATE TABLE IF NOT EXISTS spend(
            id INTEGER PRIMARY KEY, operation TEXT, micros INTEGER NOT NULL CHECK(micros>=0),
            created TEXT DEFAULT CURRENT_TIMESTAMP)""")
        if not db.execute('SELECT 1 FROM spend LIMIT 1').fetchone():
            attempts=db.execute('SELECT count(*) FROM model_attempts').fetchone()[0]
            audio=db.execute('SELECT count(*) FROM attempts').fetchone()[0]
            prior=db.execute('SELECT estimated_usd FROM model_usage').fetchall()
            total=audio*LEGACY_AUDIO + max(0,attempts-len(prior))*LEGACY_MODEL
            total+=sum(math.ceil(row[0]*1e6) if row[0] is not None else LEGACY_MODEL for row in prior)
            db.execute("INSERT INTO spend(operation,micros) VALUES('prior allowance',?)",(total,))

    @app.get('/api/budget')
    def status():
        with connect() as db:
            total=used(db)
            return dict(limit=LIMIT/1e6,allocated=total/1e6,remaining=max(0,LIMIT-total)/1e6)


def check(db, amount):
    if used(db)+amount>LIMIT:
        raise HTTPException(429,'This request would exceed the $10 local AWS budget. Use local tools or open saved work.')


def reserve(db, operation, amount):
    check(db,amount)
    return db.execute('INSERT INTO spend(operation,micros) VALUES(?,?)',(operation,amount)).lastrowid


def audio_cost(wav):
    # Mono 16 kHz PCM, minimum 15 seconds. Include staging, polling and cleanup margin.
    seconds=max(15, math.ceil((len(wav)-44)/32000))
    return seconds*500 + 10_000


def model_cost(params):
    # Overestimate text tokens by serialized UTF-8 bytes, add framing and photo headroom.
    size=len(json.dumps(params,ensure_ascii=False,default=lambda _: '').encode())
    overhead=20000 if any('image' in b for m in params['messages'] for b in m['content']) else 2048
    return 2*(size+overhead)+5*params['inferenceConfig']['maxTokens']
