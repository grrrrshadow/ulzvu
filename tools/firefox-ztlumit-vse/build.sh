#!/usr/bin/env bash
# Zabalí src/ do instalovatelného .xpi (což je obyčejný ZIP).
set -euo pipefail
cd "$(dirname "$0")"
VERSION="$(python3 -c "import json;print(json.load(open('src/manifest.json'))['version'])")"
OUT="ztlumit-vse-${VERSION}.xpi"
rm -f "$OUT"
(cd src && zip -q -r -X "../$OUT" . -x '.*')
echo "$OUT"
