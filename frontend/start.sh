#!/usr/bin/env bash
# تشغيل الواجهة بدون npm — يحتاج Python 3 فقط
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-3000}"
echo "عَد ل يعمل على: http://localhost:$PORT"
python3 server.py
