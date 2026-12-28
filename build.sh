#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
(cd web && npm ci && npm test && npm run server -- --outDir build)
mvn clean package "$@"
