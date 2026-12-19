#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export ANDAAZ_BUCKET='' AWS_EC2_METADATA_DISABLED=true
scratch=$(mktemp -d)
export ANDAAZ_DATA="$scratch"
trap 'rm -f "$scratch/library.sqlite"; rmdir "$scratch"' EXIT
"${PYTHON:-.venv/bin/python}" -m unittest -v
cd frontend
npm test
npm run build
