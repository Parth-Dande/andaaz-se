#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export AWS_PROFILE="${AWS_PROFILE:-andaaz-se}" AWS_REGION="${AWS_REGION:-ap-south-1}"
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
