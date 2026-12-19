import io
import json
import tempfile
import unittest
import wave
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock, patch

from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from .cloud import BLOCK, Cloud
from .live_check import CASES, run_case
from .main import create_app
from .trial import check_trial


class TrialTests(unittest.TestCase):
    def test_trial_guard(self):
        session=Mock()
        client=session.client.return_value
        client.get_credits.return_value={'credits':[]}
        client.get_caller_identity.return_value={'Account':'demo'}
        current=dict(accountId='demo', accountPlanType='FREE',accountPlanStatus='ACTIVE',
                     accountPlanRemainingCredits={'amount':2,'unit':'USD'},
                     accountPlanExpirationDate=datetime.now(timezone.utc)+timedelta(days=2))
        with patch('builtins.print'):
            client.get_account_plan_state.return_value=current
            self.assertEqual(check_trial(session),'demo')
            for change in [dict(accountId='other'),dict(accountPlanType='PAID'),
                           dict(accountPlanStatus='EXPIRED'),dict(accountPlanRemainingCredits={}),
                           dict(accountPlanExpirationDate=datetime.now(timezone.utc)-timedelta(days=1))]:
                client.get_account_plan_state.return_value={**current,**change}
                with self.assertRaises(RuntimeError):
                    check_trial(session)

    @patch('boto3.Session',side_effect=AssertionError('Unexpected live call'))
    def test_three_mocked_round_trips(self, unused):
        cloud=Cloud('demo-bucket')
        cloud.owner='demo'
        cloud.s3=Mock()
        cloud.transcribe=Mock()
        cloud.s3.get_public_access_block.return_value={'PublicAccessBlockConfiguration':BLOCK}
        cloud.s3.get_bucket_versioning.return_value={}
        cloud.s3.head_object.side_effect=ClientError({'Error':{'Code':'404'}},'HeadObject')
        missing=ClientError({'Error':{'Code':'BadRequestException','Message':"The job couldn't be found."}},'GetTranscriptionJob')
        done={'TranscriptionJob':{'TranscriptionJobStatus':'COMPLETED'}}
        buf=io.BytesIO()
        with wave.open(buf,'wb') as stream:
            stream.setparams((1,2,16000,0,'NONE',''))
            stream.writeframes(bytes(64000))
        examples=['Grate carrots. Add milk.', 'Cast on 26 stitches. Two edges. Row one knit two purl two repeat six times.',
                  'The snow fell. Dadi made tea. We watched stars.']
        with tempfile.TemporaryDirectory() as tmp, patch('builtins.print'):
            folder=Path(tmp)
            client=TestClient(create_app(folder,cloud))
            for (mode,editor),example in zip(CASES,examples):
                items=[]
                for i,word in enumerate(example.split()):
                    items.append(dict(type='pronunciation',alternatives=[dict(content=word.rstrip('.'))],
                                      start_time=str(i/10),end_time=str((i+1)/10)))
                    if word.endswith('.'):
                        items.append(dict(type='punctuation',alternatives=[dict(content='.')]))
                result={'results':{'transcripts':[{'transcript':example}],'items':items}}
                cloud.s3.get_object.return_value={'Body':io.BytesIO(json.dumps(result).encode())}
                cloud.transcribe.get_transcription_job.side_effect=[done,done,missing]
                run_case(client,folder,cloud,mode,editor,buf.getvalue())
            self.assertEqual(client.get('/api/clips').json(),[])
            self.assertEqual(cloud.transcribe.start_transcription_job.call_count,3)
            self.assertEqual(cloud.s3.head_object.call_count,6)

    def test_paid_plan_needs_explicit_unexpired_service_credits(self):
        session = Mock()
        client = session.client.return_value
        now = datetime.now(timezone.utc)
        client.get_caller_identity.return_value = {'Account':'test'}
        client.get_account_plan_state.return_value = dict(
            accountId='test', accountPlanType='PAID', accountPlanStatus='ACTIVE',
            accountPlanRemainingCredits={'amount':50,'unit':'USD'})
        credit = dict(creditType='Promotion', creditStatus='ENABLED',
                      startDate=now-timedelta(days=1), endDate=now+timedelta(days=1),
                      remainingAmount={'currencyCode':'USD','currencyAmount':'20.00'},
                      applicableProductNames=['Amazon Simple Storage Service','Amazon Transcribe'])
        client.get_credits.return_value = {'credits':[credit]}
        self.assertEqual(check_trial(session,display=False),'test')
        with self.assertRaises(RuntimeError):
            check_trial(session,display=False,bedrock=True)
        client.get_credits.return_value={'credits':[dict(credit, applicableProductNames=
            credit['applicableProductNames']+['Amazon Bedrock','AmazonBedrockFoundationModels'])]}
        self.assertEqual(check_trial(session,display=False,bedrock=True),'test')
        for change in [dict(creditStatus='DISABLED'),dict(endDate=now),
                       dict(applicableProductNames=['Amazon Transcribe']),
                       dict(applicableProductNames=['Amazon Simple Storage Service']),
                       dict(remainingAmount={'currencyCode':'USD','currencyAmount':'0.50'})]:
            client.get_credits.return_value = {'credits':[{**credit,**change}]}
            with self.assertRaises(RuntimeError):
                check_trial(session,display=False)

    def test_unrecognized_vague_ingredient_requires_review(self):
        from .recipes import extract
        draft = extract('[2.24] Add a little baldeur.')
        self.assertTrue(draft['steps'][0]['review_ingredient'])
        self.assertEqual(draft['ingredients'], [])
        corrected = extract('[2.24] Add a little butter.')
        self.assertFalse(corrected['steps'][0]['review_ingredient'])
        self.assertEqual(corrected['ingredients'][0]['name'], 'Butter')
        self.assertEqual(corrected['ingredients'][0]['amount'], '')

    def test_only_remove_empty_write_check_marker(self):
        cloud=Cloud('demo-bucket',trial=True)
        cloud.owner='test'
        cloud.s3=Mock()
        cloud.s3.head_object.return_value={'ContentLength':8,'ETag':'keep'}
        cloud.remove_write_check()
        cloud.s3.delete_object.assert_not_called()
        cloud.s3.head_object.return_value={'ContentLength':0,'ETag':'empty'}
        cloud.remove_write_check()
        cloud.s3.delete_object.assert_called_once_with(Bucket='demo-bucket', ExpectedBucketOwner='test',
            Key='jobs/.write_access_check_file.temp', IfMatch='empty')
