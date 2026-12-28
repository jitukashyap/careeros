#!/usr/bin/env bash
# Only for the dedicated disposable test cluster after the integration suite.
set -euo pipefail
: "${PGHOST:?set PGHOST}" "${PGPORT:?set PGPORT}"
[[ "$PGHOST" == 127.0.0.1 ]] || exit 1
tmp=$(mktemp -d)
target="restore_test_$$"
createdb "$target"
trap 'dropdb "$target"; rm -rf "$tmp"' EXIT
pg_dump --format=custom --file="$tmp/backup" tracker
pg_restore --exit-on-error -d "$target" "$tmp/backup"
for t in member job resume submission timeline reminder receipt; do
  for name in tracker "$target"; do
    psql -X -v ON_ERROR_STOP=1 -At -d "$name" -c "select row_to_json(x)::text from $t x order by 1" > "$tmp/$name"
  done
  cmp "$tmp/tracker" "$tmp/$target"
  echo "$t matched"
done
