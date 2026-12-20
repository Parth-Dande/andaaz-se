#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${AWS_PROFILE:?Set AWS_PROFILE to your own signed-in AWS CLI profile. See README.md.}"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_SECURITY_TOKEN
export AWS_PROFILE AWS_REGION="${AWS_REGION:-ap-south-1}"
export AWS_EC2_METADATA_DISABLED=true
if [ -z "${PYTHON:-}" ]; then
    PYTHON=.venv/bin/python
    if [ -x .venv313/bin/python ]; then PYTHON=.venv313/bin/python; fi
fi
"$PYTHON" -m backend.trial --setup
ANDAAZ_BUCKET=$("$PYTHON" -c 'import json;from backend.trial import CONFIG;print(json.loads(CONFIG.read_text())["bucket"])')
export ANDAAZ_BUCKET ANDAAZ_TRIAL=1
(cd frontend && npm run build)
exec "$PYTHON" -m uvicorn backend.main:app --host 127.0.0.1 --port "${PORT:-8147}"
