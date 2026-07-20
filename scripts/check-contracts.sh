#!/usr/bin/env bash
set -euo pipefail

test -s contracts/openapi.yaml
test -s contracts/events/envelope.schema.json

node -e '
const fs = require("fs");
const path = require("path");
for (const file of fs.readdirSync("contracts/events")) {
  if (file.endsWith(".json")) JSON.parse(fs.readFileSync(path.join("contracts/events", file), "utf8"));
}
console.log("Event JSON Schemas are valid JSON");
'

docker run --rm -v "$PWD:/work:ro" redocly/cli:1.34.3 lint /work/contracts/openapi.yaml
