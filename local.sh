#!/usr/bin/env bash
# Disposable localhost-only setup. Do not use these credentials outside local development.
set -euo pipefail
cd "$(dirname "$0")"
docker compose up -d
export DB_URL=jdbc:postgresql://127.0.0.1:55432/tracker DB_PASSWORD=local-only DB_MIGRATOR=dev_owner DB_MIGRATOR_PASSWORD=development-only
export OIDC_ISSUER=http://localhost:8180/realms/career-local OIDC_ID=career OIDC_SECRET=local-development-client COOKIE_SECURE=false
export SERVER_ADDRESS=127.0.0.1
for n in {1..90}; do
  if curl -fs "$OIDC_ISSUER/.well-known/openid-configuration" >/dev/null; then
    bash build.sh -DskipTests
    exec java -jar target/careeros-0.14.0.jar
  fi
  sleep 2
done
echo "Check docker compose logs login. The local identity provider did not become ready." >&2
exit 1
