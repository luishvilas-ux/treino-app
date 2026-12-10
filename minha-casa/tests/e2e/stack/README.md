# Ambiente local de testes ponta a ponta

Reproduz o Supabase localmente **sem Docker** e **sem tocar em projetos reais**:
Postgres 16 + Supabase Auth (GoTrue) + PostgREST + um gateway (`/auth/v1`, `/rest/v1`).
Só dados fictícios.

1. Postgres local na porta 54329 (ex.: `initdb` + `pg_ctl -o "-p 54329"`).
2. Crie o banco `e2e` e os papéis (`anon`, `authenticated`, `service_role`, `authenticator`,
   `supabase_auth_admin`) e o schema `auth` pertencente a `supabase_auth_admin`.
3. Baixe os binários oficiais: `postgrest` (v12) e `auth` (supabase/auth v2.180+).
4. Inicie o Auth com as variáveis de `auth.env` (ele cria o schema `auth`).
5. Aplique `supabase/migrations/*.sql` e `tests/db/grants.sql` no banco `e2e`.
6. Inicie o PostgREST (`PGRST_DB_URI=postgres://authenticator:pw@localhost:54329/e2e`,
   `PGRST_DB_ANON_ROLE=anon`, `PGRST_JWT_SECRET` igual ao do Auth, porta 3001) e `node gateway.cjs`.
7. `node keys.cjs` gera a chave anon de teste. Crie `.env.local` com
   `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321` e essa chave.
8. `npm run build && npx next start -p 3000` e depois `npm run test:e2e`.

O segredo JWT de `auth.env` é fictício e só vale para este ambiente local.
