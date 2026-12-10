#!/usr/bin/env bash
# One-command local launcher. Creates a virtual environment on first run.
set -euo pipefail
cd "$(dirname "$0")"

PYTHON_BIN="${PYTHON_BIN:-python3}"
if [ ! -d .venv ]; then
  echo "Creating virtual environment..."
  "$PYTHON_BIN" -m venv .venv
fi

if ! .venv/bin/python -c "import flask, celery, redis, jwt" >/dev/null 2>&1; then
  echo "Installing dependencies..."
  .venv/bin/pip install --upgrade pip >/dev/null
  .venv/bin/pip install -r requirements.txt
fi

exec .venv/bin/python app.py
