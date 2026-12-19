"""Short original examples for trying the real editors without a recording."""
from typing import Literal
from uuid import uuid4

SAMPLES = {
    'Rasoi': ('Dadi’s winter halwa', """Grate 500 g carrots.
Heat thoda sa ghee.
Add the carrots and stir until golden brown.
Pour in 1 litre milk.
Cook until the milk thickens.
Add 3 tbsp sugar and cardamom."""),
    'Bunaai': ('Nani’s red scarf', """Use red wool yarn.
Use 4 mm needles.
Cast on twenty-six stitches.
Leave one edge stitch on each side.
Row 1: knit two, purl two. Repeat seven times.
Row 2: K2 P2 x 6.
Bind off loosely."""),
    'Kahaani': ('The first snow in Shimla', """When I was eight, the first snow in Shimla came before sunrise.
Dadi wrapped her long red scarf around both of us.
That evening we counted the stars until our tea went cold."""),
}


def install_samples(app, connect):
    with connect() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS samples(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE, source TEXT NOT NULL)''')
        db.execute('CREATE UNIQUE INDEX IF NOT EXISTS sample_source ON samples(source)')

    @app.post('/api/samples/{mode}')
    def sample(mode: Literal['Rasoi','Bunaai','Kahaani']):
        title, source = SAMPLES[mode]
        with connect() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT clip FROM samples WHERE source=?',(source,)).fetchone()
            if row:
                return {'id':row[0]}
            uid = uuid4().hex
            db.execute('INSERT INTO clips(id,title,mode,mime,bytes) VALUES(?,?,?,?,?)',
                       (uid,title,mode,'text/plain',0))
            db.execute('INSERT INTO samples VALUES(?,?)',(uid,source))
        return {'id':uid}


def install_notes(app, connect):
    from fastapi import Form, HTTPException

    with connect() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS notes(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE, source TEXT NOT NULL)''')
        db.execute('''CREATE VIEW IF NOT EXISTS written_sources AS
            SELECT clip,source FROM notes UNION ALL SELECT clip,source FROM samples''')

    @app.post('/api/notes', status_code=201)
    def note(mode: Literal['Rasoi','Bunaai','Kahaani']=Form(...),
             title: str=Form(...), text: str=Form(...)):
        if not 1 <= len(title.strip()) <= 80 or not 1 <= len(text.strip()) <= 12000:
            raise HTTPException(422,'Enter a title and up to 12,000 characters of notes.')
        uid = uuid4().hex
        with connect() as db:
            db.execute('INSERT INTO clips(id,title,mode,mime,bytes) VALUES(?,?,?,?,?)',
                       (uid,title.strip(),mode,'text/markdown',0))
            db.execute('INSERT INTO notes VALUES(?,?)',(uid,text.strip()))
        return {'id':uid}
