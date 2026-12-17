#!/usr/bin/env bash
set -eu

adb wait-for-device
adb shell input keyevent 82 || true
adb shell dumpsys package com.android.chrome | grep -m1 versionName || true

mkdir -p /tmp/appium-chromedriver

nohup appium --address 127.0.0.1 --port 4723 --allow-insecure="*:chromedriver_autodownload" --log-level info > /tmp/appium.log 2>&1 &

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

set +e
python -m pytest tests/appium/test_appium_300.py -v --tb=short > /tmp/pytest_appium.log 2>&1
rc=$?
set -e

cat /tmp/pytest_appium.log

if [ "$rc" -ne 0 ]; then
  err_summary=$(grep -E "^E   " /tmp/pytest_appium.log | head -n 5 | tr '\n' ' ' | cut -c1-450 || true)
  echo "::error::Appium pytest rc=$rc: $err_summary"
  tail -n 35 /tmp/appium.log || true
fi

exit "$rc"
