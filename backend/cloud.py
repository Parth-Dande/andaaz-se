"""Explicit, short-lived S3 staging for bounded batch transcriptions."""
import json
import os
import subprocess
from functools import cached_property
from uuid import uuid4

import boto3
import imageio_ffmpeg
from botocore.config import Config
from botocore.exceptions import ClientError
from fastapi import HTTPException

REGION = os.getenv('AWS_REGION', 'ap-south-1')
BLOCK = dict(BlockPublicAcls=True, IgnorePublicAcls=True,
             BlockPublicPolicy=True, RestrictPublicBuckets=True)


MAX_AUDIO_SECONDS = 600


def audio(path):
    # Decode one extra second to reject oversized clips without truncating. Never send the video track.
    command = [imageio_ffmpeg.get_ffmpeg_exe(), '-nostdin', '-v', 'error',
               '-protocol_whitelist', 'file,pipe', '-i', str(path), '-vn',
               '-ac', '1', '-ar', '16000', '-t', str(MAX_AUDIO_SECONDS + 1), '-f', 's16le', 'pipe:1']
    try:
        pcm = subprocess.run(command, capture_output=True, check=True, timeout=30).stdout
    except (subprocess.SubprocessError, OSError):
        raise HTTPException(422, 'Cannot decode audio. Try a different recording.')
    if not 32000 <= len(pcm) <= MAX_AUDIO_SECONDS * 32000:
        raise HTTPException(422, 'Choose a recording with 1 second to 10 minutes of audio.')
    import io
    import wave
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as stream:
        stream.setparams((1, 2, 16000, 0, 'NONE', ''))
        stream.writeframes(pcm)
    return buf.getvalue()


def parse_result(data):
    result = data['results']
    words = []
    for item in result['items']:
        if not item.get('alternatives'):
            continue
        token = item['alternatives'][0]['content']
        if item['type'] == 'punctuation' and words:
            words[-1]['text'] += token
        elif item['type'] == 'pronunciation':
            words.append({'text': token, 'start': float(item['start_time']),
                          'end': float(item['end_time'])})
    return {'text': result['transcripts'][0]['transcript'], 'words': words}


class Cloud:
    def __init__(self, bucket, trial=False):
        self.trial = trial
        self.bucket = bucket

    @cached_property
    def session(self):
        return boto3.Session(region_name=REGION)

    @cached_property
    def s3(self):
        return self.session.client('s3', config=Config(connect_timeout=5, read_timeout=15))

    @cached_property
    def transcribe(self):
        return self.session.client('transcribe', config=Config(connect_timeout=5, read_timeout=15))

    @cached_property
    def owner(self):
        return self.session.client('sts').get_caller_identity()['Account']

    def preflight(self):
        if self.trial:
            from .trial import check_trial
            try:
                check_trial(self.session, display=False)
            except RuntimeError as exc:
                raise HTTPException(409, str(exc)) from exc
        opts = dict(Bucket=self.bucket, ExpectedBucketOwner=self.owner)
        settings = self.s3.get_public_access_block(**opts)['PublicAccessBlockConfiguration']
        if settings != BLOCK or self.s3.get_bucket_versioning(**opts).get('Status'):
            raise HTTPException(409, 'Use a private unversioned bucket with all public access blocked.')

    def start(self, name, language, wav):
        opts = dict(Bucket=self.bucket, ExpectedBucketOwner=self.owner)
        key = f'jobs/{name}.wav'
        self.s3.put_object(**opts, Key=key, Body=wav, ContentType='audio/wav',
                           ServerSideEncryption='AES256')
        self.transcribe.start_transcription_job(
            TranscriptionJobName=name, MediaFormat='wav',
            **({'IdentifyLanguage': True} if language=='auto' else {'LanguageCode': language}),
            Media={'MediaFileUri': f's3://{self.bucket}/{key}'},
            OutputBucketName=self.bucket, OutputKey=f'jobs/{name}.json')

    def status(self, name):
        try:
            job = self.transcribe.get_transcription_job(TranscriptionJobName=name)
            return job['TranscriptionJob']['TranscriptionJobStatus']
        except ClientError as exc:
            err = exc.response['Error']
            if err['Code'] in ('BadRequestException', 'NotFoundException') and any(
                    word in err['Message'].lower() for word in ('not found', "couldn't be found", 'does not exist', 'could not be found', 'not be found', 'not exist', "doesn't exist")):
                return 'MISSING'
            raise

    def result(self, name):
        body = self.s3.get_object(Bucket=self.bucket, ExpectedBucketOwner=self.owner,
                                  Key=f'jobs/{name}.json')['Body']
        return parse_result(json.loads(body.read()))

    def remove_write_check(self):
        opts = dict(Bucket=self.bucket, ExpectedBucketOwner=self.owner,
                    Key='jobs/.write_access_check_file.temp')
        try:
            obj = self.s3.head_object(**opts)
            if obj['ContentLength'] == 0:
                self.s3.delete_object(**opts, IfMatch=obj['ETag'])
        except ClientError as exc:
            if exc.response['Error']['Code'] not in ('404', 'NoSuchKey'):
                raise

    def cleanup(self, name):
        state = self.status(name)
        if state in ('IN_PROGRESS', 'QUEUED'):
            raise HTTPException(409, 'Job still running. Check again before deleting.')
        for suffix in ('wav', 'json'):
            self.s3.delete_object(Bucket=self.bucket, ExpectedBucketOwner=self.owner,
                                  Key=f'jobs/{name}.{suffix}')
        if self.trial:
            self.remove_write_check()
        if state != 'MISSING':
            self.transcribe.delete_transcription_job(TranscriptionJobName=name)


def provision():
    bucket = 'andaaz-se-' + uuid4().hex
    s3 = boto3.client('s3', region_name=REGION)
    args = {} if REGION == 'us-east-1' else {'CreateBucketConfiguration': {'LocationConstraint': REGION}}
    s3.create_bucket(Bucket=bucket, ObjectOwnership='BucketOwnerEnforced', **args)
    print('Private staging bucket created.')
    s3.put_public_access_block(Bucket=bucket, PublicAccessBlockConfiguration=BLOCK)
    s3.put_bucket_lifecycle_configuration(Bucket=bucket, LifecycleConfiguration={'Rules': [
        {'ID': 'expire-staging', 'Status': 'Enabled', 'Filter': {'Prefix': 'jobs/'},
         'Expiration': {'Days': 1}}]})
    return bucket


if __name__ == '__main__':
    print('export ANDAAZ_BUCKET=' + provision())
