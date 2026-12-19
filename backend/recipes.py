"""Local Rasoi drafts. All inferred fields are editable before saving."""
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path
from threading import Lock
from typing import Literal, Optional

import imageio_ffmpeg
from fastapi import HTTPException, Query, Response
from pydantic import BaseModel, Field

from .cloud import audio

MODEL = Path(__file__).resolve().parents[1] / '.models/ggml-base.bin'
SPEECH_LOCK = Lock()
INGREDIENTS = {
    'Black chickpeas': 'black chickpeas?|kala chana|kale chane|काले चने|काला चना',
    'Chickpeas': 'chickpeas?|chana|chane|चना|चने',
    'Potato': 'potato(?:es)?|aloo|आलू', 'Turmeric': 'turmeric|haldi|हल्दी',
    'Cumin': 'cumin|jeera|जीरा', 'Chilli': 'chill?i|mirch|मिर्च',
    'Carrots': 'carrots?|gajar|गाजर', 'Ghee': 'ghee|ghi|घी',
    'Milk': 'milk|doodh|dudh|दूध', 'Sugar': 'sugar|cheeni|chini|चीनी|शक्कर',
    'Butter': 'butter|makhan|मक्खन', 'Water': 'water|paani|pani|पानी',
    'Cardamom': 'cardamom|elaichi|इलायची', 'Almonds': 'almonds?|badam|बादाम',
    'Cashews': 'cashews?|kaju|काजू', 'Salt': 'salt|namak|नमक',
    'Flour': 'flour|atta|आटा', 'Rice': 'rice|chawal|चावल',
    'Jaggery': 'jaggery|gur|gud|गुड़', 'Oil': 'oil|tel|तेल',
    'Onion': 'onions?|pyaaz|प्याज', 'Tomato': 'tomatoes|tomato|tamatar|टमाटर',
    'Ginger': 'ginger|adrak|अदरक', 'Garlic': 'garlic|lehsun|लहसुन',
    'Khoya': 'khoya|mawa|खोया|मावा', 'Pistachios': 'pistachios?|pista|पिस्ता',
}
MATCH = re.compile(r'(?<!\w)(?:' + '|'.join(INGREDIENTS.values()) + r')(?!\w)', re.I)
NUMBER = r'(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?|[½¼¾]|one|two|three|four|half|ek|do|teen|aadha|एक|दो|तीन|आधा)'
UNIT = r'(?:kilograms?|kg|grams?|g|litres?|liters?|ml|l|cups?|tbsp|tsp|teaspoons?|tablespoons?|spoons?|chammach|katori|कटोरी|ग्राम|किलो|लीटर|चम्मच|कप)'
AMOUNT = re.compile(r'(?<!\w)' + NUMBER + r'\s*' + UNIT + r'(?!\w)', re.I)
VAGUE = re.compile(r'tho[dr]a\s*sa|thodi\s*si|थोड़[ाी]|थोड[ाी]|a little|some\b|pinch|to taste|as needed|andaaz', re.I)
CUE = re.compile(r'\b(?:until|till|when|if|jab)\b.*|जब.*|अगर.*|golden brown|सुनहरा.*', re.I)
STAMP = re.compile(r'^\s*\[(?:(\d+):)?(\d+(?:\.\d+)?)\]\s*')
BREAK = re.compile(r'(?<=[.!?।])\s+|[,;]\s*|\s+then\s+', re.I)


class Source(BaseModel):
    text: str = Field(min_length=1, max_length=12000)


class Ingredient(BaseModel):
    name: str = Field(max_length=100)
    amount: str = Field(max_length=100)
    step: int = Field(ge=0, le=199)


class Step(BaseModel):
    review_ingredient: bool = False
    pinned: Optional[float] = Field(None, ge=0, le=86400)
    text: str = Field(max_length=1000)
    cue: str = Field(max_length=1000)
    start: Optional[float] = Field(default=None, ge=0, le=86400)


class Draft(Source):
    title: Optional[str] = Field(default=None, max_length=100)
    ingredients: list[Ingredient] = Field(max_length=150)
    steps: list[Step] = Field(min_length=1, max_length=200)


def timed_lines(words):
    lines, group = [], []
    for word in words:
        if group and (word['start'] - group[-1]['end'] > 1.1 or
                      re.search(r'[,.;!?।]$', group[-1]['text']) or
                      word['text'].lower() in ('add', 'pour', 'stir', 'cook', 'then', 'फिर')):
            lines.append(group)
            group = []
        group.append(word)
    if group:
        lines.append(group)
    return '\n'.join(f"[{g[0]['start']:.2f}] " + ' '.join(w['text'] for w in g) for g in lines)


def extract(text):
    steps, found = [], {}
    for line in text.splitlines():
        stamp = STAMP.match(line)
        start = None
        if stamp:
            start = int(stamp[1] or 0) * 60 + float(stamp[2])
            line = line[stamp.end():]
        for phrase in BREAK.split(line):
            phrase = phrase.strip()
            if not phrase:
                continue
            if len(steps) >= 200 or len(phrase) > 1000 or (start is not None and start > 86400):
                raise HTTPException(422, 'Use up to 200 short steps and timestamps under 24 hours.')
            cue = CUE.search(phrase)
            uncertain = bool(VAGUE.search(phrase) and not MATCH.search(phrase))
            steps.append(dict(text=phrase, pinned=None, start=start, cue=cue[0] if cue else '',
                              review_ingredient=uncertain))
            prev = 0
            for match in MATCH.finditer(phrase):
                name = next(n for n, pattern in INGREDIENTS.items() if re.fullmatch(pattern, match[0], re.I))
                prefix = phrase[prev:match.start()]
                amounts = AMOUNT.findall(prefix)
                vague = VAGUE.search(prefix)
                amount = amounts[-1].strip() if amounts and not vague else ''
                if not amounts and not vague and name in ('Carrots', 'Onion', 'Tomato', 'Almonds', 'Cashews'):
                    count = re.search(r'(?<!\w)(' + NUMBER + r')\s*$', prefix, re.I)
                    amount = count[1] if count else ''
                if name not in found or (amount and not found[name]['amount']):
                    found[name] = dict(name=name, amount=amount, step=len(steps)-1)
                prev = match.end()
    if not steps:
        raise HTTPException(422, 'Add at least one cooking instruction.')
    return dict(text=text, title=None, ingredients=list(found.values()), steps=steps)


def speech_available():
    return MODEL.is_file() and bool(importlib.util.find_spec('pywhispercpp')) and sys.version_info >= (3,10)


def listen(path, language, knitting=False, story=False):
    if not speech_available():
        raise HTTPException(503, 'Install local Whisper or paste the transcript.')
    import numpy as np
    from pywhispercpp.model import Model
    with SPEECH_LOCK:
        samples = np.frombuffer(audio(path)[44:], dtype='<i2').astype(np.float32) / 32768
        model = Model(str(MODEL), context_params={'use_gpu': False}, print_progress=False)
        prompt = ('Knitting. Cast on stitches. Knit two, purl two. Edge stitches. Bind off.'
                  if knitting else 'Cooking recipe. Grate, butter, ghee, milk, carrots, sugar.')
        if story:
            prompt = ''
        segments = model.transcribe(samples, language=language, token_timestamps=True,
                                    max_len=0 if language=='hi' else 1, split_on_word=True,
                                    carry_initial_prompt=language=='hi',
                                    initial_prompt=prompt if language=='en' else (
                                        'नमस्ते, आज हम हिंदी में बात करेंगे।' if language=='hi' else ''))
        words = [dict(start=s.t0/100, end=s.t1/100, text=s.text.strip()) for s in segments if s.text.strip()]
    if not words:
        raise HTTPException(422, 'No speech detected. Enter the instructions manually.')
    if language == 'hi' and any(re.search('[؀-ۿ]', word['text']) for word in words):
        raise HTTPException(422, 'Whisper returned a different script. Choose Hindi / Hinglish with AWS or enter the transcript manually.')
    return timed_lines(words)


def install_recipes(app, connect, folder):
    with connect() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS recipes(
            clip TEXT PRIMARY KEY REFERENCES clips(id) ON DELETE CASCADE, draft TEXT NOT NULL)''')

    def clip(uid):
        with connect() as db:
            row = db.execute("SELECT mime FROM clips WHERE id=? AND mode='Rasoi'", (uid,)).fetchone()
        if not row:
            raise HTTPException(404, 'Rasoi recording not found.')
        return row['mime']

    @app.get('/api/clips/{uid}/recipe')
    def read(uid: str):
        clip(uid)
        with connect() as db:
            row = db.execute('SELECT draft FROM recipes WHERE clip=?', (uid,)).fetchone()
            job = db.execute('SELECT result FROM jobs WHERE clip=?', (uid,)).fetchone()
        source = timed_lines(json.loads(job[0])['words']) if job and job[0] else ''
        with connect() as db:
            sample = db.execute('SELECT source FROM written_sources WHERE clip=?',(uid,)).fetchone()
        if not source and sample:
            source = sample[0]
        return dict(draft=json.loads(row[0]) if row else None, source=source, speech=not sample and speech_available())

    @app.post('/api/clips/{uid}/listen')
    def transcribe(uid: str, language: Literal['en','hi','auto']='hi'):
        clip(uid)
        return {'text': listen(folder / uid, language)}

    @app.post('/api/clips/{uid}/recipe')
    def generate(uid: str, source: Source):
        clip(uid)
        return extract(source.text)

    @app.put('/api/clips/{uid}/recipe')
    def save(uid: str, draft: Draft):
        clip(uid)
        if (any(i.step >= len(draft.steps) or not i.name.strip() for i in draft.ingredients)
                or any(not step.text.strip() for step in draft.steps)):
            raise HTTPException(422, 'Check ingredient names and steps.')
        with connect() as db:
            db.execute('INSERT OR REPLACE INTO recipes VALUES(?,?)', (uid, draft.model_dump_json()))
        return {'saved': True}

    @app.get('/api/clips/{uid}/motion')
    def motion(uid: str, at: float = Query(ge=0, le=86400)):
        if not clip(uid).startswith('video/'):
            raise HTTPException(404)
        origin = max(0, at - 3)
        command = [imageio_ffmpeg.get_ffmpeg_exe(), '-nostdin', '-v', 'error',
                   '-protocol_whitelist', 'file,pipe', '-ss', str(origin), '-i', str(folder/uid),
                   '-an', '-t', '6', '-vf', 'fps=4,scale=64:36,format=gray',
                   '-f', 'rawvideo', 'pipe:1']
        try:
            pixels = subprocess.run(command, capture_output=True, check=True, timeout=12).stdout
        except (OSError, subprocess.SubprocessError):
            raise HTTPException(422, 'Cannot sample this video.')
        size = 64*36
        changes = []
        for i in range(size, len(pixels)-size+1, size):
            score = sum(abs(x-y) for x,y in zip(pixels[i-size:i], pixels[i:i+size])) / size
            changes.append((score, origin + i//size/4))
        score, moment = max(changes, default=(0,None))
        return {'moment': moment if score >= 2 else None}

    @app.get('/api/clips/{uid}/frame')
    def frame(uid: str, at: float = Query(ge=0, le=86400)):
        with connect() as db:
            row = db.execute('SELECT mime FROM clips WHERE id=?', (uid,)).fetchone()
        if not row or not row['mime'].startswith('video/'):
            raise HTTPException(404)
        cmd = [imageio_ffmpeg.get_ffmpeg_exe(), '-nostdin', '-v', 'error', '-protocol_whitelist',
               'file,pipe', '-ss', str(at), '-i', str(folder / uid), '-frames:v', '1',
               '-vf', 'scale=400:-2', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1']
        try:
            data = subprocess.run(cmd, capture_output=True, timeout=10, check=True).stdout
        except (OSError, subprocess.SubprocessError):
            data = None
        if not data:
            raise HTTPException(404)
        return Response(data, media_type='image/jpeg')

    return frame
