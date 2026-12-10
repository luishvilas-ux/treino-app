#!/usr/bin/env bash
# Junta as migrações num único arquivo para colar no SQL Editor do Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
out=supabase/instalacao_completa.sql
{
  echo "-- MINHA CASA – instalação completa do banco (gerado a partir de supabase/migrations)."
  echo "-- Cole TUDO no SQL Editor de um projeto Supabase NOVO e clique em Run. Não rode duas vezes."
  echo "begin;"
  echo "do \$\$ begin"
  echo "  if to_regclass('public.families') is not null then"
  echo "    raise exception 'O Minha Casa já está instalado neste projeto. Nada foi alterado.';"
  echo "  end if;"
  echo "end \$\$;"
  for f in supabase/migrations/*.sql; do echo; echo "-- ===================== $(basename "$f") ====================="; cat "$f"; done
  echo; echo "commit;"
} > "$out"
echo "Gerado: $out"
