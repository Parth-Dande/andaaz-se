"""Kahaani uses transcript excerpts in chronological order, with editable captions."""
import json
import re
from typing import Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from .recipes import STAMP, Source, listen, speech_available, timed_lines


class Page(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    quote: str = Field(min_length=1, max_length=240)
    start: Optional[float] = Field(None, ge=0, le=86400)
    scene: Literal['snow', 'tea', 'stars', 'yarn', 'frame']
    frame: Optional[float] = Field(None, ge=0, le=86400)
    fictional: bool = False


class Story(Source):
    title: str = Field(min_length=1, max_length=100)
    pages: list[Page] = Field(min_length=3, max_length=3)


def choose_scene(body, index):
    for name, pattern in [('tea', r'\b(?:tea|chai|milk|cook|kitchen|halwa|cups?)\b|चाय|दूध|हलवा'),
                          ('yarn', r'knit|scarf|wool|sweater|ऊन|स्वेटर'),
                          ('stars', r'night|moon|stars?|evening|रात|तारे|शाम'),
                          ('snow', r'snow|winter|morning|बर्फ|सर्दी|सुबह')]:
        if re.search(pattern, body, re.I):
            return name
    return ('snow', 'tea', 'stars')[index]


def generate(text, title):
    parts = []
    last = 0
    for line in text.splitlines():
        stamp = STAMP.match(line)
        time = None
        if stamp:
            time = int(stamp[1] or 0)*60 + float(stamp[2])
            if time < last or time > 86400:
                raise HTTPException(422, 'Check that timestamps run forward within 24 hours.')
            last = time
            line = line[stamp.end():]
        for phrase in re.split(r'(?<=[.!?।])\s+', line.strip()):
            if phrase.strip():
                parts.append((phrase.strip(), time))
    if not parts:
        raise HTTPException(422, 'Enter a memory before creating the book.')
    # Split short narratives at word boundaries without adding invented details.
    while len(parts) < 3:
        i = max(range(len(parts)), key=lambda n: len(parts[n][0].split()))
        phrase, time = parts[i]
        spaces = list(re.finditer(r'\s+', phrase))
        if not spaces:
            raise HTTPException(422, 'Add a little more detail for three pages.')
        cut = spaces[len(spaces)//2]
        parts[i:i+1] = [(phrase[:cut.start()], time), (phrase[cut.end():], time)]
    pages = []
    for i in range(3):
        section = parts[round(i*len(parts)/3):round((i+1)*len(parts)/3)]
        body = ' '.join(s for s, _ in section)
        if len(body) > 4000:
            raise HTTPException(422, 'Shorten the transcript or split long passages into lines.')
        first, start = section[0]
        quote = first if len(first) <= 180 else first[:180].rsplit(' ',1)[0]
        pages.append(Page(body=body, quote=quote, start=start, scene=choose_scene(body,i)))
    return Story(text=text, title=title, pages=pages)


def install_stories(app, connect, folder):
    with connect() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS stories(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE, draft TEXT NOT NULL)''')

    def clip(uid):
        with connect() as db:
            row = db.execute('SELECT title,mime FROM clips WHERE id=?', (uid,)).fetchone()
        if not row:
            raise HTTPException(404, 'Recording not found.')
        return row

    @app.get('/api/clips/{uid}/story')
    def read(uid: str):
        clip(uid)
        with connect() as db:
            row = db.execute('SELECT draft FROM stories WHERE clip=?',(uid,)).fetchone()
            job = db.execute('SELECT result FROM jobs WHERE clip=?',(uid,)).fetchone()
            source = timed_lines(json.loads(job[0])['words']) if job and job[0] else ''
            if not row and not source:
                for query in ('SELECT draft FROM recipes WHERE clip=?', 'SELECT draft FROM patterns WHERE clip=?'):
                    other = db.execute(query,(uid,)).fetchone()
                    if other:
                        source = json.loads(other[0])['text']
                        break
        with connect() as db:
            sample = db.execute('SELECT source FROM written_sources WHERE clip=?',(uid,)).fetchone()
        if not source and sample:
            source = sample[0]
        return dict(draft=json.loads(row[0]) if row else None,
                    speech=not sample and speech_available(), source=source)

    @app.post('/api/clips/{uid}/story/listen')
    def hear(uid: str, language: Literal['en','hi','auto']='en'):
        clip(uid)
        return {'text':listen(folder / uid,language,story=True)}

    @app.post('/api/clips/{uid}/story')
    def create(uid: str, source: Source):
        return generate(source.text, clip(uid)['title'])

    @app.put('/api/clips/{uid}/story')
    def save(uid: str, story: Story):
        recording = clip(uid)
        original = generate(story.text, recording['title'])
        if not story.title.strip() or any(not page.body.strip() for page in story.pages):
            raise HTTPException(422, 'Enter a title and text for every page.')
        for page, source in zip(story.pages, original.pages):
            if (page.quote, page.start) != (source.quote, source.start):
                raise HTTPException(422, 'Rebuild the book to update its source references.')
            if page.scene == 'frame' and (page.frame is None or not recording['mime'].startswith('video/')):
                raise HTTPException(422, 'Choose a video moment or a drawn illustration.')
        with connect() as db:
            db.execute('INSERT OR REPLACE INTO stories VALUES(?,?)',(uid,story.model_dump_json()))
        return {'saved':True}
