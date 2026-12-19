#!/bin/sh
# No network installs, cloud credentials or media uploads.
set -eu
cd "$(dirname "$0")/.."
export ANDAAZ_BUCKET='' AWS_EC2_METADATA_DISABLED=true
if [ -z "${PYTHON:-}" ]; then
    PYTHON=.venv/bin/python
    if [ -x .venv313/bin/python ]; then PYTHON=.venv313/bin/python; fi
fi
if [ ! -x "$PYTHON" ] || [ ! -x frontend/node_modules/.bin/vite ]; then
    echo "Install the Python and frontend dependencies in the README first." >&2
    exit 1
fi
(cd frontend && npm run build)
exec "$PYTHON" -m uvicorn backend.main:app --host 127.0.0.1 --port "${PORT:-8146}"
