"""Kahaani uses transcript excerpts in chronological order, with editable captions."""
import json
import re
from typing import Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from .art import Plan
from .recipes import STAMP, Source, timed_lines


class Page(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    quote: str = Field(min_length=1, max_length=240)
    start: Optional[float] = Field(None, ge=0, le=86400)
    scene: Literal['snow', 'tea', 'stars', 'frame', 'custom']
    frame: Optional[float] = Field(None, ge=0, le=86400)
    fictional: bool = False


class Story(Source):
    artwork: Optional[Plan] = None
    title: str = Field(min_length=1, max_length=100)
    pages: list[Page] = Field(min_length=3, max_length=6)


def choose_scene(body, index):
    for name, pattern in [('tea', r'\b(?:tea|chai|milk|cook|kitchen|halwa|cups?)\b|चाय|दूध|हलवा'),
                          ('stars', r'night|moon|stars?|evening|रात|तारे|शाम'),
                          ('snow', r'snow|winter|morning|बर्फ|सर्दी|सुबह')]:
        if re.search(pattern, body, re.I):
            return name
    return ('snow', 'tea', 'stars')[index%3]


def generate(text, title, count=3):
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
    if count is None:
        words=sum(len(phrase.split()) for phrase,_ in parts)
        count=6 if words>=180 or (last>=120 and words>=60) else 3
    if count not in (3,6):
        raise HTTPException(422, 'A book must contain three or six pages.')
    # Split short narratives at word boundaries without adding invented details.
    while len(parts) < count:
        i = max(range(len(parts)), key=lambda n: len(parts[n][0].split()))
        phrase, time = parts[i]
        spaces = list(re.finditer(r'\s+', phrase))
        if not spaces:
            raise HTTPException(422, 'Add a little more detail for three pages.')
        cut = spaces[len(spaces)//2]
        parts[i:i+1] = [(phrase[:cut.start()], time), (phrase[cut.end():], time)]
    pages = []
    # Keep the original three-page boundaries for saved books. Balance longer
    # books by word count while keeping each recorded phrase and time intact.
    cuts=[round(i*len(parts)/count) for i in range(count+1)]
    if count==6:
        offsets=[0]
        for phrase,_ in parts:
            offsets.append(offsets[-1]+len(phrase.split()))
        for i in range(1,count):
            options=range(cuts[i-1]+1,len(parts)-(count-i)+1)
            cuts[i]=min(options,key=lambda n:abs(offsets[n]-offsets[-1]*i/count))
    for i in range(count):
        section = parts[cuts[i]:cuts[i+1]]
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
            row = db.execute('SELECT title,mime FROM active_clips WHERE id=?', (uid,)).fetchone()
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
                other=db.execute('SELECT draft FROM recipes WHERE clip=?',(uid,)).fetchone()
                if other:
                    source=json.loads(other[0])['text']
        with connect() as db:
            sample = db.execute('SELECT source FROM written_sources WHERE clip=?',(uid,)).fetchone()
        if not source and sample:
            source = sample[0]
        draft=json.loads(row[0]) if row else None
        if draft:
            available=set()
            if draft.get('artwork') is not None:
                try:
                    plan=Plan.model_validate(draft['artwork'])
                    draft['artwork']=plan.model_dump()
                    available={s.page for s in plan.scenes}
                except ValueError:
                    draft['artwork']=None
            # Older books may refer to an illustration no longer in the gallery.
            for i,page in enumerate(draft['pages']):
                if page['scene']=='custom' and i+1 in available:
                    continue
                if page['scene'] not in ('snow','tea','stars','frame'):
                    page['scene']=choose_scene(page['body'],i)
        return dict(draft=draft,
                    speech=False, source=source)

    @app.post('/api/clips/{uid}/story')
    def create(uid: str, source: Source):
        return generate(source.text, clip(uid)['title'])

    @app.put('/api/clips/{uid}/story')
    def save(uid: str, story: Story):
        recording = clip(uid)
        original = generate(story.text, recording['title'],len(story.pages))
        if story.artwork and any(s.page>len(story.pages) for s in story.artwork.scenes):
            raise HTTPException(422,'An illustration refers to a missing page.')
        if not story.title.strip() or any(not page.body.strip() for page in story.pages):
            raise HTTPException(422, 'Enter a title and text for every page.')
        available={s.page for s in story.artwork.scenes} if story.artwork else set()
        for i,(page, source) in enumerate(zip(story.pages, original.pages),1):
            if page.scene=='custom' and i not in available:
                raise HTTPException(422,'Choose an available illustration for this page.')
            if (page.quote, page.start) != (source.quote, source.start):
                raise HTTPException(422, 'Rebuild the book to update its source references.')
            if page.scene == 'frame' and (page.frame is None or not recording['mime'].startswith('video/')):
                raise HTTPException(422, 'Choose a video moment or a drawn illustration.')
        with connect() as db:
            db.execute('INSERT OR REPLACE INTO stories VALUES(?,?)',(uid,story.model_dump_json()))
        return {'saved':True}
