#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf ../results/cypress/junit ../results/cypress/screenshots
mkdir -p ../results/cypress/junit
unset ELECTRON_RUN_AS_NODE
npm test 2>&1 | tee ../results/cypress/execution.log
