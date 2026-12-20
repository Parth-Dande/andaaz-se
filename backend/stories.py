"""Kahaani uses transcript excerpts in chronological order, with editable captions."""
import json
import re
from threading import Lock
from . import story_backup
from typing import Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field

from .art import Plan
from .recipes import STAMP, Source, timed_lines


class Page(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    quote: str = Field(min_length=1, max_length=240)
    start: Optional[float] = Field(None, ge=0, le=86400)
    scene: Literal['snow', 'tea', 'stars', 'frame', 'custom', 'bridge']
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


def bridge_title(title):
    return re.fullmatch(r'half[\s‐‑–—-]+built[\s‐‑–—-]+bridge', title.strip(), re.I) is not None


# Locate the five transitions in the reviewed narration. Keep the original
# time of a passage when two illustrated moments share a transcript segment.
BRIDGE_BREAKS = [
    r'गाँ?व के सबसे|गांव के सबसे|सबसे अनुभवी|(?:the village.s )?(?:most skilled|most experienced)|(?:kaka|काका) (?:ramnath|रामनाथ)',
    r'(?:पर |लेकिन )?(?:2|दो) महीने बाद|(?:after )?(?:two|2) months',
    r'थे ब्रिज वास फिनिश्ड|पुल (?:बनकर|पूरा|बन गया)|(?:the )?bridge was (?:finished|complete)|(?:the )?villagers celebrated',
    r'अगले (?:ही )?महीने|(?:the )?next month|heavy rains?|भारी बारिश|जोरदार बारिश',
    r'अब गाँ?व वालों|अब गांव वालों|वे काका के पास|the villagers,? now|(?:they|the villagers) (?:went|returned|came|apologized)',
]


def bridge_sections(parts):
    text=' '.join(phrase for phrase,_ in parts)
    boundaries=[0]
    for pattern in BRIDGE_BREAKS:
        match=re.compile(pattern,re.I).search(text,boundaries[-1]+1)
        if not match:
            return None
        boundaries.append(match.start())
    boundaries.append(len(text))
    sections=[[] for _ in range(6)]
    offset=0
    for phrase,time in parts:
        end=offset+len(phrase)
        for index,(left,right) in enumerate(zip(boundaries,boundaries[1:])):
            fragment=text[max(left,offset):min(right,end)].strip()
            if fragment:
                sections[index].append((fragment,time))
        offset=end+1
    return sections if all(sections) else None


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
    bridge=bridge_title(title) and count in (None,6)
    sections=bridge_sections(parts) if bridge else None
    if bridge:
        count=6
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
        section = sections[i] if sections else parts[cuts[i]:cuts[i+1]]
        body = ' '.join(s for s, _ in section)
        if len(body) > 4000:
            raise HTTPException(422, 'Shorten the transcript or split long passages into lines.')
        first, start = section[0]
        quote = first if len(first) <= 180 else first[:180].rsplit(' ',1)[0]
        pages.append(Page(body=body, quote=quote, start=start, scene="bridge" if bridge else choose_scene(body,i)))
    return Story(text=text, title=title, pages=pages)


def install_stories(app, connect, folder, cloud):
    save_lock = Lock()
    with connect() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS stories(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE, draft TEXT NOT NULL)''')

        db.execute("""CREATE TABLE IF NOT EXISTS story_backups(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE,
            bucket TEXT NOT NULL, digest TEXT, state TEXT NOT NULL)""")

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
                if page['scene'] not in ('snow','tea','stars','frame','bridge'):
                    page['scene']=choose_scene(page['body'],i)
        return dict(draft=draft,
                    speech=False, source=source)

    @app.post('/api/clips/{uid}/story')
    def create(uid: str, source: Source):
        title=clip(uid)['title']
        return generate(source.text, title, 6 if bridge_title(title) else 3)

    @app.put('/api/clips/{uid}/story')
    def save(uid: str, story: Story):
        recording = clip(uid)
        title=recording['title']
        if any(page.scene=='bridge' for page in story.pages) and (not bridge_title(title) or len(story.pages)!=6):
            raise HTTPException(422,'Bridge illustrations require the six-page story.')
        # Older saved editions used equal word counts. Preserve their exact references.
        original = generate(story.text, title,len(story.pages))
        if bridge_title(title) and len(story.pages)==6:
            legacy=generate(story.text,'Story',6)
            if all((a.quote,a.start)==(b.quote,b.start) for a,b in zip(story.pages,legacy.pages)):
                original=legacy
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
        # Serialize saves so a slow upload cannot replace a more recent edit.
        with save_lock:
            with connect() as db:
                db.execute('BEGIN IMMEDIATE')
                if not db.execute('SELECT 1 FROM active_clips WHERE id=?',(uid,)).fetchone():
                    raise HTTPException(404, 'Recording not found.')
                existing = db.execute('SELECT draft FROM stories WHERE clip=?',(uid,)).fetchone()
                draft = story.model_dump_json()
                if not existing and cloud.bucket:
                    db.execute("INSERT INTO story_backups(clip,bucket,state) VALUES(?,?,'pending')",
                               (uid,cloud.bucket))
                elif existing and existing['draft'] != draft:
                    db.execute("UPDATE story_backups SET state='pending' WHERE clip=?", (uid,))
                db.execute('INSERT OR REPLACE INTO stories VALUES(?,?)',(uid,draft))
            state = story_backup.upload(connect, cloud, uid, story) if cloud.bucket else 'local'
        return {'saved':True,'backup':state}
