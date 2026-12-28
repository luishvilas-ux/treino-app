#!/bin/bash
# Recria o banco de teste local e roda todas as migrações + testes de permissão.
# Requer um PostgreSQL LOCAL de teste (nunca o banco de produção). Ex.: PGHOST=/tmp PGPORT=55432.
DIR="$(cd "$(dirname "$0")" && pwd)"; ROOT="$DIR/../.."
Q="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-55432} -U ${PGUSER:-postgres}"
$Q -q -c "drop database if exists treino" -c "create database treino" >/dev/null
for f in "$DIR"/supabase-stub.sql "$ROOT"/supabase/schema.sql "$ROOT"/supabase/migrations/002_tecnicas.sql "$ROOT"/supabase/migrations/003_melhorias.sql "$ROOT"/supabase/migrations/004_feedback.sql "$ROOT"/supabase/migrations/004_feedback.sql "$ROOT"/supabase/migrations/005_reacoes.sql "$ROOT"/supabase/migrations/005_reacoes.sql "$ROOT"/supabase/migrations/006_frases.sql "$ROOT"/supabase/migrations/006_frases.sql "$ROOT"/supabase/migrations/007_treinador_treina.sql "$ROOT"/supabase/migrations/007_treinador_treina.sql "$ROOT"/supabase/migrations/008_feed.sql "$ROOT"/supabase/migrations/008_feed.sql; do
  $Q -d treino -v ON_ERROR_STOP=1 -q -f $f >/dev/null 2>/tmp/treino-err.log || { echo "ERRO em $f"; cat /tmp/treino-err.log; exit 1; }
done
echo "migrações OK (004 a 008 aplicadas 2x: idempotentes)"
$Q -d treino -q -f "$DIR"/feedback-rls.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO no teste"; cat /tmp/treino-err.log; exit 1; }
$Q -d treino -A -t -F ' | ' -c "select case when ok then 'OK   ' else 'FALHA' end, test, coalesce(detail,'') from _results where not ok order by n" -c "select 'passou=' || count(*) filter (where ok) || ' falhou=' || count(*) filter (where not ok) from _results"

# Reversão: desfaz 004, confere que dados antigos ficaram, e aplica de novo.
$Q -d treino -q -c "select count(*) as fichas_antes from workout_plans" -A -t > /tmp/treino-before.txt
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/004_feedback_down.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO na reversão"; cat /tmp/treino-err.log; exit 1; }
LEFT=$($Q -d treino -A -t -c "select count(*) from information_schema.tables where table_schema='public' and table_name in ('plan_feedbacks','feedback_reviews','app_notifications','trainer_settings')")
COL=$($Q -d treino -A -t -c "select count(*) from information_schema.columns where table_name='workout_plans' and column_name='previous_plan_id'")
AFTER=$($Q -d treino -A -t -c "select count(*) from workout_plans")
echo "reversão: tabelas restantes=$LEFT coluna previous_plan_id=$COL fichas antes=$(cat /tmp/treino-before.txt) depois=$AFTER"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/004_feedback.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO ao reaplicar"; cat /tmp/treino-err.log; exit 1; }
echo "004 reaplicada após reversão: OK"

# Reações do professor (005)
$Q -d treino -q -f "$DIR"/reactions-rls.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO no teste de reações"; cat /tmp/treino-err.log; exit 1; }
echo "reações (005):"
$Q -d treino -A -t -F ' | ' -c "select 'FALHA', test, coalesce(detail,'') from _results where not ok order by n" -c "select 'passou=' || count(*) filter (where ok) || ' falhou=' || count(*) filter (where not ok) from _results"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/005_reacoes_down.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO na reversão 005"; cat /tmp/treino-err.log; exit 1; }
LOGS=$($Q -d treino -A -t -c "select count(*) from workout_logs")
echo "reversão 005: treinos preservados=$LOGS"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/005_reacoes.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO ao reaplicar 005"; cat /tmp/treino-err.log; exit 1; }
echo "005 reaplicada após reversão: OK"

# Frases motivacionais (006)
$Q -d treino -q -f "$DIR"/quotes-rls.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO no teste de frases"; cat /tmp/treino-err.log; exit 1; }
echo "frases (006):"
$Q -d treino -A -t -F ' | ' -c "select 'FALHA', test, coalesce(detail,'') from _results where not ok order by n" -c "select 'passou=' || count(*) filter (where ok) || ' falhou=' || count(*) filter (where not ok) from _results"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/006_frases_down.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO na reversão 006"; cat /tmp/treino-err.log; exit 1; }
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/006_frases.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO ao reaplicar 006"; cat /tmp/treino-err.log; exit 1; }
echo "006: reversão e reaplicação OK"

# O treinador treina (007)
$Q -d treino -q -f "$DIR"/self-training-rls.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO no teste do treinador treinando"; cat /tmp/treino-err.log; exit 1; }
echo "treinador treina (007):"
$Q -d treino -A -t -F ' | ' -c "select 'FALHA', test, coalesce(detail,'') from _results where not ok order by n" -c "select 'passou=' || count(*) filter (where ok) || ' falhou=' || count(*) filter (where not ok) from _results"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/007_treinador_treina_down.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO na reversão 007"; cat /tmp/treino-err.log; exit 1; }
KEPT=$($Q -d treino -A -t -c "select count(*) from workout_logs where student_id = '00000000-0000-0000-0000-0000000000a1'")
echo "reversão 007: treinos do professor preservados=$KEPT"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/007_treinador_treina.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO ao reaplicar 007"; cat /tmp/treino-err.log; exit 1; }
echo "007: reversão e reaplicação OK"

# Feed de treinos (008)
$Q -d treino -q -f "$DIR"/feed-rls.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO no teste do feed"; cat /tmp/treino-err.log; exit 1; }
echo "feed (008):"
$Q -d treino -A -t -F ' | ' -c "select 'FALHA', test, coalesce(detail,'') from _results where not ok order by n" -c "select 'passou=' || count(*) filter (where ok) || ' falhou=' || count(*) filter (where not ok) from _results"
LOGS=$($Q -d treino -A -t -c "select count(*) from workout_logs")
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/008_feed_down.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO na reversão 008"; cat /tmp/treino-err.log; exit 1; }
AFTER=$($Q -d treino -A -t -c "select count(*) from workout_logs")
echo "reversão 008: treinos antes=$LOGS depois=$AFTER"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/008_feed.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO ao reaplicar 008"; cat /tmp/treino-err.log; exit 1; }
echo "008: reversão e reaplicação OK"

# Metas e desafios (009): aplicada 2x (idempotente; a reversão da 008 tirou os desafios)
for i in 1 2; do $Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/009_metas_desafios.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO em 009"; cat /tmp/treino-err.log; exit 1; }; done
$Q -d treino -q -f "$DIR"/goals-challenges-rls.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO no teste de metas/desafios"; cat /tmp/treino-err.log; exit 1; }
echo "metas e desafios (009):"
$Q -d treino -A -t -F ' | ' -c "select 'FALHA', test, coalesce(detail,'') from _results where not ok order by n" -c "select 'passou=' || count(*) filter (where ok) || ' falhou=' || count(*) filter (where not ok) from _results"
LOGS=$($Q -d treino -A -t -c "select count(*) from workout_logs")
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/009_metas_desafios_down.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO na reversão 009"; cat /tmp/treino-err.log; exit 1; }
AFTER=$($Q -d treino -A -t -c "select count(*) from workout_logs")
echo "reversão 009: treinos antes=$LOGS depois=$AFTER"
$Q -d treino -v ON_ERROR_STOP=1 -q -f "$ROOT"/supabase/migrations/009_metas_desafios.sql >/dev/null 2>/tmp/treino-err.log || { echo "ERRO ao reaplicar 009"; cat /tmp/treino-err.log; exit 1; }
echo "009: reversão e reaplicação OK"
