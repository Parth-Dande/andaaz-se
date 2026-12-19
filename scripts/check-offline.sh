#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export ANDAAZ_BUCKET='' AWS_EC2_METADATA_DISABLED=true
if [ -z "${PYTHON:-}" ]; then
    PYTHON=.venv/bin/python
    if [ -x .venv313/bin/python ]; then PYTHON=.venv313/bin/python; fi
fi
scratch=$(mktemp -d)
export ANDAAZ_DATA="$scratch"
trap 'rm -f "$scratch/library.sqlite"; rmdir "$scratch"' EXIT
"$PYTHON" -m unittest -v
cd frontend
npm test
npm run build
