"""Offline Bunaai drafts. Edge stitches are worked separately, unchanged."""
import json
import re
from typing import Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field, ValidationError

from .recipes import STAMP, Source, listen, speech_available, timed_lines


class Row(BaseModel):
    label: str = Field(min_length=1, max_length=100)
    stitches: str = Field(min_length=1, max_length=500)
    repeats: Optional[int] = Field(None, ge=1, le=10000)
    start: Optional[float] = Field(None, ge=0, le=86400)


class Pattern(Source):
    cast_on: Optional[int] = Field(None, ge=1, le=10000)
    edges: Optional[int] = Field(None, ge=0, le=10000)
    yarn: str = Field('', max_length=500)
    needles: str = Field('', max_length=500)
    gauge: str = Field('', max_length=500)
    finish: str = Field('', max_length=500)
    rows: list[Row] = Field(max_length=100)


NUMBERS = dict(zip('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(), range(20)))
NUMBERS.update(dict(zip('twenty thirty forty fifty sixty seventy eighty ninety'.split(), range(20,100,10))))
NUMBERS.update({'ek':1,'do':2,'teen':3,'chaar':4,'paanch':5,'chhe':6,'saat':7,'एक':1,'दो':2,'तीन':3,'चार':4,'छह':6,'सात':7,'छब्बीस':26})
NUMBER = re.compile(r'(?<![\w\u0900-\u097f])('+'|'.join(NUMBERS)+r')(?![\w\u0900-\u097f])')
REPEAT = re.compile(r'(?:repeat(?: this)?\s*)?(\d+)\s*(?:times?|repeats?\b(?!\s*\d)|baar|बार)|[×x]\s*(\d+)\b')
ROW = re.compile(r'(?:rows?|rounds?|salai|सलाई)\s*(\d+)(?:\s*(?:to|through|[-–])\s*(\d+))?\s*[:.,-]?\s*')


def normalize(text):
    text = text.lower().replace('–','-')
    text = NUMBER.sub(lambda m: str(NUMBERS[m[0]]), text)
    return re.sub(r'\b([2-9])0[ -]([1-9])\b', r'\1\2', text)


def notation(text):
    # Speech recognition frequently spells "purl two" as "pearl 2".
    text = re.sub(r'\bpearl(?=\s*\d+\b)', 'purl', text)
    text = re.sub(r'knit\s*2\s*together', 'k2tog', text)
    text = re.sub(r'yarn over', 'yo', text)
    text = re.sub(r'(\d+)\s*(seedha|sidha|सीध[ेा])',r'k\1',text)
    text = re.sub(r'(\d+)\s*(ulta|ulte|उल्ट[ेा])',r'p\1',text)
    text = re.sub(r'\b(knit|purl)\s*(\d+)\b', lambda m:m[1][0]+m[2], text)
    return re.sub(r'\s+', ' ', re.sub(r'\b(?:and|then|repeat|stitches|times)\b|[,;*()]',' ',text)).strip(' .:।').upper()


def extract_pattern(text):
    data = {'text': text, 'rows': []}
    if not text.strip():
        raise HTTPException(422, 'Enter knitting instructions first.')
    # Whisper often gives each comma-separated stitch its own timestamp.
    joined = re.sub(r',\s*\n\s*(?:\[[\d.:]+\]\s*)?(?!(?:row|round)\b)', ', ', text, flags=re.I)
    for line in joined.splitlines():
        stamp = STAMP.match(line)
        start = None
        if stamp:
            start = int(stamp[1] or 0)*60 + float(stamp[2])
            line = line[stamp.end():]
        for sentence in re.split(r'(?<=[.!?।;])\s+|,\s*(?=(?:row|round)\s)', line, flags=re.I):
            raw = sentence.strip(' ;.,।')
            if not raw:
                continue
            s = normalize(raw)
            cast = re.search(r'(?:cast\s*on|\bco)\s*:?\s*(\d+)|(\d+)\s*(?:fande|फंदे|फंदों)',s)
            edge = re.search(r'(\d+)\s*(?:edge|border|selvedge|किनारे)',s)
            if cast:
                data['cast_on'] = int(cast[1] or cast[2])
            if edge:
                data['edges'] = int(edge[1]) * (2 if re.search(r'each (?:side|end)|per side|दोनों तरफ',s) else 1)
            elif 'no edge' in s:
                data['edges'] = 0
            if re.search(r'needles?|सुई',s):
                data['needles'] = raw
            if re.search(r'\byarn\b(?! over)|\bwool\b|ऊन',s):
                data['yarn'] = raw
            if 'gauge' in s or 'गेज' in s:
                data['gauge'] = raw
            if re.search(r'(bind off|cast off|weave in|फंदे बंद)', s):
                data['finish'] = (data.get('finish','')+' '+raw).strip()
                continue
            row = ROW.search(s)
            if row:
                label = row[0].strip(' :,.-').capitalize()
                s = s[row.end():]
            else:
                label = 'Row '+str(len(data['rows'])+1)
            repeats = REPEAT.search(s)
            count = int(repeats[1] or repeats[2]) if repeats else None
            body = notation(REPEAT.sub('',s))
            if not row and repeats and data['rows'] and body in ('','THIS','IT'):
                data['rows'][-1]['repeats'] = count
            elif row or re.search(r'\b(?:K\d+|P\d+|KNIT|PURL|KFB|K2TOG|SSK|YO)\b',body):
                if not row and data['rows'] and data['rows'][-1]['stitches'] == 'Review row':
                    data['rows'][-1].update(stitches=body, repeats=count)
                else:
                    data['rows'].append(dict(label=label, stitches=body or 'Review row', repeats=count, start=start))
    try:
        return Pattern(**data)
    except ValidationError:
        raise HTTPException(422, 'Check the counts and timestamps. Use up to 100 short rows.')


def check(pattern):
    """Return conservative stitch arithmetic. Never carry a guess to later rows."""
    total, edges = pattern.cast_on, pattern.edges
    results = []
    for row in pattern.rows:
        def evaluate():
            if total is None:
                return None, 'Check the cast-on or resolve the previous row.'
            if edges is None:
                return None, 'Enter total edge stitches, or 0 for none.'
            width = total - edges
            if width <= 0:
                return None, 'The edges leave no working stitches.'
            if re.search(r'\d\s*(?:-|to|through)\s*\d',row.label,re.I):
                return None, 'Split the range into individual rows to check each count.'
            used = made = 0
            for token in notation(normalize(row.stitches)).split():
                if re.fullmatch(r'[KP][1-9]\d{0,3}',token):
                    used += int(token[1:])
                    made += int(token[1:])
                elif token in ('K2TOG','SSK','KFB','YO'):
                    a,b = {'K2TOG':(2,1),'SSK':(2,1),'KFB':(1,2),'YO':(0,1)}[token]
                    used += a
                    made += b
                else:
                    return None, 'Check this stitch manually. Use K2, P2, K2tog, SSK, KFB or YO.'
            if not used:
                return None, 'A repeat must consume at least one stitch.'
            fits, remainder = divmod(width,used)
            if remainder:
                return None, f'{width} working stitches leave {remainder} extra with a {used}-stitch repeat.'
            if row.repeats != fits:
                asked = f'{row.repeats} repeats need {row.repeats*used}. ' if row.repeats else ''
                return None, f'{asked}{total} − {edges} = {width} working stitches. Confirm {fits} repeats of {used}.'
            end = edges + made * fits
            return end, f'{total} in · {edges} edge + {fits} × {used} working · {end} out'
        total, message = evaluate()
        results.append({'end':total,'message':message})
    return results


def install_knitting(app, connect, folder):
    with connect() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS patterns(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE, draft TEXT NOT NULL)''')

    def verify(uid):
        with connect() as db:
            if not db.execute("SELECT id FROM clips WHERE id=? AND mode='Bunaai'",(uid,)).fetchone():
                raise HTTPException(404, 'Bunaai recording not found.')

    @app.get('/api/clips/{uid}/pattern')
    def read(uid: str):
        verify(uid)
        with connect() as db:
            row = db.execute('SELECT draft FROM patterns WHERE clip=?',(uid,)).fetchone()
            job = db.execute('SELECT result FROM jobs WHERE clip=?',(uid,)).fetchone()
        source = timed_lines(json.loads(job[0])['words']) if job and job[0] else ''
        with connect() as db:
            sample = db.execute('SELECT source FROM written_sources WHERE clip=?',(uid,)).fetchone()
        if not source and sample:
            source = sample[0]
        return dict(draft=json.loads(row[0]) if row else None, speech=not sample and speech_available(),
                    source=source)

    @app.post('/api/clips/{uid}/pattern/listen')
    def hear(uid: str, language: Literal['en','hi','auto']='en'):
        verify(uid)
        return {'text':listen(folder / uid,language,knitting=True)}

    @app.post('/api/clips/{uid}/pattern')
    def generate(uid: str, source: Source):
        verify(uid)
        return extract_pattern(source.text)

    @app.post('/api/clips/{uid}/pattern/check')
    def validate(uid: str, pattern: Pattern):
        verify(uid)
        return check(pattern)

    @app.put('/api/clips/{uid}/pattern')
    def save(uid: str, pattern: Pattern):
        verify(uid)
        with connect() as db:
            db.execute('INSERT OR REPLACE INTO patterns VALUES(?,?)',(uid,pattern.model_dump_json()))
        return check(pattern)
