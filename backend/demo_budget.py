"""Optional, persistent three-rehearsal and one-final allowance for one local library."""
import os

from fastapi import HTTPException

# Each operation has a separate pool so optional revisions cannot consume a book.
LIMITS = {'audio': 4, 'draft': 4, 'edit': 4, 'illustrate': 4, 'revision': 3}


def install(app, connect, cloud, region):
    app.state.four_runs = (os.getenv('ANDAAZ_FOUR_RUNS') == '1' and cloud.trial
                           and bool(cloud.bucket) and region == 'ap-south-1')
    if not app.state.four_runs:
        return
    with connect() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS demo_attempts(
            operation TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP)""")

    @app.get('/api/demo-budget')
    def status():
        with connect() as db:
            return {key: remaining(db, key) for key in LIMITS}


def remaining(db, key):
    used = db.execute('SELECT count(*) FROM demo_attempts WHERE operation=?', (key,)).fetchone()[0]
    return max(0, LIMITS[key] - used)


def reserve(db, key):
    # Called within the same write transaction as the ordinary usage ledger.
    if not remaining(db, key):
        raise HTTPException(429, f'The demo allowance for {key} requests is used up. '
                                 'Saved work and local tools remain available.')
    db.execute('INSERT INTO demo_attempts(operation) VALUES(?)', (key,))
