#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

with_jmeter=false
if [[ "${1:-}" == --with-jmeter ]]; then
  with_jmeter=true
  shift
fi

rm -rf ../results/selenium
if ! "$with_jmeter"; then
  exec mvn -B test "$@"
fi

selenium_status=0
jmeter_status=0
mvn -B test "$@" || selenium_status=$?
../jmeter/run.sh || jmeter_status=$?

if ((selenium_status != 0)); then
  exit "$selenium_status"
fi
exit "$jmeter_status"
