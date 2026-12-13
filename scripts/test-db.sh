#!/usr/bin/env bash
# Runs the online-mode migration and its security tests on a throwaway Postgres database.
# Uses the usual PG* environment variables (PGHOST, PGPORT, PGUSER, PGPASSWORD) to reach a server.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="bookshelf_test_$$"
psql -X -q -v ON_ERROR_STOP=1 -d postgres -c "create database $DB"
trap 'psql -X -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/supabase-shim.sql
for f in supabase/migrations/*.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -o /dev/null -f supabase/tests/security.test.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
