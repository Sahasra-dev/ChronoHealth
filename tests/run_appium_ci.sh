#!/usr/bin/env bash
set -euo pipefail

adb wait-for-device

nohup appium --address 127.0.0.1 --port 4723 --log-level info > /tmp/appium.log 2>&1 &

ready=0
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:4723/status > /dev/null; then
    ready=1
    break
  fi
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "::error::Appium server did not become ready on port 4723"
  cat /tmp/appium.log || true
  exit 1
fi

python -m pytest tests/appium/test_appium_300.py -v --tb=short
