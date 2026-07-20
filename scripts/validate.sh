#!/usr/bin/env bash
set -euo pipefail

npm run lint
npm run test
npm run contract:check
docker compose config --quiet

echo "All repository validation checks passed"
