#!/usr/bin/env bash
# Testes do banco em Postgres local (descartável).
# Uso: PGHOST=/tmp PGPORT=54329 bash tests/db/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-minha_casa_test}
export PGUSER=${PGUSER:-postgres}
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
P="psql -q -v ON_ERROR_STOP=1 -d $DB"
$P -f tests/db/supabase_shim.sql
for f in supabase/migrations/*.sql; do $P -f "$f"; done
$P -f tests/db/grants.sql
for t in tests/db/test_*.sql; do
  echo "▶ $(basename "$t")"
  $P -f "$t"
done
echo "✔ Todos os testes de banco passaram."
