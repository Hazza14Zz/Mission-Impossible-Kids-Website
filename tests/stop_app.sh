#!/bin/sh
# Stops exactly the app instance whose data dir is $1 (uses the pid file the app writes).
f="$1/app.pid"; [ -f "$f" ] && taskkill //F //T //PID "$(cat "$f")" >/dev/null 2>&1; sleep 2; echo stopped
