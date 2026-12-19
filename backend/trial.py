"""Read-only trial check and explicit local setup. Never upgrade an AWS account."""
import argparse
import json
import os
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

import boto3
from botocore.exceptions import ClientError, BotoCoreError

from .cloud import Cloud, REGION, provision

CONFIG = Path(__file__).resolve().parents[1] / '.data/aws-local.json'


def eligible_promotions(session, owner, now, bedrock=False):
    """Only count active USD promotions explicitly covering both services."""
    records = session.client('billing', region_name='us-east-1').get_credits(
        accountId=owner, startDate=now.replace(day=1, hour=0, minute=0, second=0, microsecond=0))
    required = {'Amazon Simple Storage Service', 'Amazon Transcribe'}
    if bedrock:
        required.update({'Amazon Bedrock','AmazonBedrockFoundationModels'})
    available = Decimal(0)
    for item in records.get('credits', []):
        amount = item.get('remainingAmount', {})
        if (item.get('creditType') == 'Promotion' and item.get('creditStatus') == 'ENABLED'
                and item.get('startDate', now) <= now < item.get('endDate', now)
                and required.issubset(item.get('applicableProductNames', []))
                and amount.get('currencyCode') == 'USD'):
            available += Decimal(amount.get('currencyAmount', '0'))
    return available


def check_trial(session, display=True, bedrock=False):
    owner = session.client('sts', region_name=REGION).get_caller_identity()['Account']
    plan = session.client('freetier', region_name='us-east-1').get_account_plan_state()
    if plan.get('accountId') != owner:
        raise RuntimeError('Billing identity does not match the CLI profile.')
    funds = plan.get('accountPlanRemainingCredits') or {}
    balance = Decimal(str(funds.get('amount',0)))
    expires = plan.get('accountPlanExpirationDate')
    if display:
        print('Plan:', plan.get('accountPlanType'), plan.get('accountPlanStatus'),
          'Balance:', balance, funds.get('unit'), 'Expires:', expires)
    now = datetime.now(timezone.utc)
    if plan.get('accountPlanStatus') != 'ACTIVE' or funds.get('unit') != 'USD' or balance < 1:
        raise RuntimeError('Active account with USD 1 reserve not verified.')
    if plan.get('accountPlanType') == 'PAID':
        if eligible_promotions(session, owner, now, bedrock) < 1:
            raise RuntimeError('Insufficient verified promotional credits for the requested services.')
    elif plan.get('accountPlanType') != 'FREE' or not expires or expires <= now:
        raise RuntimeError('Active Free plan or eligible promotions not verified.')
    return owner


def setup(create=False):
    owner = check_trial(boto3.Session())
    if not create:
        return
    if CONFIG.exists():
        config = json.loads(CONFIG.read_text())
        if config['region'] != REGION or config['owner'] != owner:
            raise RuntimeError('Local staging configuration belongs to another region or account.')
    else:
        CONFIG.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        config = dict(region=REGION, owner=owner, bucket=provision())
        with CONFIG.open('x') as output:
            json.dump(config, output)
    cloud = Cloud(config['bucket'])
    cloud.preflight()
    print('Private S3 staging verified in', REGION)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--setup', action='store_true')
    args = parser.parse_args()
    try:
        setup(args.setup)
    except ClientError as exc:
        raise SystemExit('AWS check failed: '+exc.response['Error']['Code'])
    except BotoCoreError as exc:
        raise SystemExit('AWS configuration problem: '+type(exc).__name__)
    except RuntimeError as exc:
        raise SystemExit(str(exc))
