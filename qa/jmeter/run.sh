#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
results=../results/jmeter
threads=${JMETER_THREADS:-4}
loops=${JMETER_LOOPS:-5}
ramp=${JMETER_RAMP_SECONDS:-2}
limit=${JMETER_P95_LIMIT_MS:-1500}
for value in "$threads" "$loops" "$ramp" "$limit"; do
  if [[ ! "$value" =~ ^[1-9][0-9]*$ ]]; then
    echo 'Threads, loops, ramp seconds and p95 limit must be positive integers' >&2
    exit 2
  fi
done

jmeter=${JMETER_BIN:-jmeter}
if ! command -v "$jmeter" >/dev/null; then
  echo "JMeter executable not found: $jmeter. Set JMETER_BIN or add JMeter to PATH." >&2
  exit 127
fi

rm -rf "$results"
mkdir -p "$results"
"$jmeter" -n -t trading-load.jmx -l "$results/samples.jtl" -j "$results/execution.log" \
  -e -o "$results/dashboard" -Jjmeter.save.saveservice.output_format=csv \
  -Jjmeter.save.saveservice.print_field_names=true -Jjmeter.save.saveservice.assertion_results_failure_message=true \
  -Japi.host="${JMETER_HOST:-127.0.0.1}" -Japi.port="${JMETER_PORT:-5000}" \
  -Japi.protocol="${JMETER_PROTOCOL:-http}" -Jthreads="$threads" -Jloops="$loops" -Jramp="$ramp"
python3 summarize.py "$results" "$threads" "$loops" "$limit"
