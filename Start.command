#!/bin/sh
set -eu
cd "$(dirname "$0")"
test -x .venv-lab/bin/python || python3 -m venv .venv-lab
.venv-lab/bin/python -c 'import optuna,numpy,reportlab.pdfgen.canvas; assert optuna.__version__=="4.5.0" and numpy.__version__=="1.26.4"' 2>/dev/null || .venv-lab/bin/python -m pip install -r requirements.txt
test -f node_modules/echarts/dist/echarts.min.js || npm ci
exec .venv-lab/bin/python server.py --open
