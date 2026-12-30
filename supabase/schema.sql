-- =============================================================================
--  App de Prescrição de Treinos — Schema do banco (Supabase / PostgreSQL)
-- =============================================================================
--  Como usar:
--    1. No painel do Supabase, abra "SQL Editor" → "New query".
--    2. Cole este arquivo inteiro e clique em "Run".
--    3. Crie sua conta (Authentication → Users → "Add user") e promova-a a
--       treinador (veja o bloco "PÓS-INSTALAÇÃO" no final do arquivo).
--
--  Visão geral do modelo:
--
--    auth.users (Supabase Auth)
--        │ 1:1
--    profiles ─────────────── role = 'trainer' | 'student'
--        │  (student.trainer_id → trainer)
--        │
--        ├── exercises            (biblioteca do treinador)
--        │
--        └── workout_plans        (ficha de um aluno, criada por um treinador)
--               └── workout_sessions      (Treino A, Treino B, ...)
--                      └── session_exercises (exercício + séries/reps/descanso)
--
--    workout_logs   (uma execução de uma sessão pelo aluno: início, fim, RPE)
--        └── set_logs   (cada série registrada: carga, reps, concluída)
--
--  Segurança:
--    * RLS habilitado em TODAS as tabelas. Sem política = sem acesso.
--    * Treinador só enxerga os alunos dele (profiles.trainer_id) e tudo que
--      pertence a esses alunos.
--    * Aluno só enxerga o próprio perfil, as próprias fichas ATIVAS e os
--      próprios registros. Aluno inativo perde o acesso às fichas.
--    * Funções auxiliares ficam no schema `private` (não exposto pela API).
--
--  O script é idempotente nas partes possíveis (create ... if not exists /
--  create or replace), mas foi pensado para rodar em um projeto novo.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. EXTENSÕES E SCHEMAS
-- -----------------------------------------------------------------------------
create extension if not exists pgcrypto;          -- gen_random_uuid()

-- Schema privado para funções auxiliares de RLS. Ele NÃO é exposto pela API
-- REST do Supabase (apenas "public" é), então ninguém chama essas funções
-- diretamente via RPC.
create schema if not exists private;
grant usage on schema private to authenticated;


-- -----------------------------------------------------------------------------
-- 1. TIPOS
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('trainer', 'student');
  end if;
end$$;


-- -----------------------------------------------------------------------------
-- 2. TABELAS
-- -----------------------------------------------------------------------------

-- 2.1 profiles ---------------------------------------------------------------
-- Um registro por usuário do Supabase Auth. Criado automaticamente pelo
-- trigger handle_new_user (seção 4).
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         public.user_role not null default 'student',
  -- Treinador responsável (apenas para alunos). Para treinadores fica NULL.
  trainer_id   uuid references public.profiles (id) on delete set null,
  full_name    text not null default '',
  email        text not null,
  phone        text,
  birth_date   date,
  goal         text,              -- objetivo (hipertrofia, emagrecimento...)
  notes        text,              -- observações / restrições físicas
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint profiles_trainer_has_no_trainer
    check (role = 'student' or trainer_id is null),
  constraint profiles_not_own_trainer
    check (trainer_id is null or trainer_id <> id)
);

comment on table  public.profiles            is 'Perfil de cada usuário (treinador ou aluno).';
comment on column public.profiles.trainer_id is 'Treinador responsável pelo aluno. NULL para treinadores.';
comment on column public.profiles.notes      is 'Observações e restrições físicas do aluno (visível ao aluno e ao treinador).';
comment on column public.profiles.is_active  is 'Aluno inativo não consegue ver fichas nem registrar treinos.';


-- 2.2 exercises --------------------------------------------------------------
-- Biblioteca reutilizável de exercícios de cada treinador.
create table if not exists public.exercises (
  id              uuid primary key default gen_random_uuid(),
  trainer_id      uuid not null references public.profiles (id) on delete cascade,
  name            text not null check (length(trim(name)) > 0),
  muscle_group    text not null,   -- ex.: 'Peito', 'Costas', 'Quadríceps'
  video_url       text,            -- link do YouTube
  execution_tips  text,            -- dicas de execução
  -- Em vez de apagar um exercício já usado em fichas/históricos, arquive-o.
  is_archived     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table  public.exercises             is 'Biblioteca de exercícios do treinador.';
comment on column public.exercises.is_archived is 'Arquivado: some da biblioteca, mas continua nas fichas e históricos.';


-- 2.3 workout_plans ----------------------------------------------------------
-- A "ficha" de treino de um aluno (ex.: "Hipertrofia — Bloco 1").
create table if not exists public.workout_plans (
  id           uuid primary key default gen_random_uuid(),
  trainer_id   uuid not null references public.profiles (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  name         text not null check (length(trim(name)) > 0),
  description  text,
  is_active    boolean not null default true,
  start_date   date,
  end_date     date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint workout_plans_dates check (end_date is null or start_date is null or end_date >= start_date)
);

comment on table  public.workout_plans           is 'Ficha de treino de um aluno.';
comment on column public.workout_plans.is_active is 'Somente fichas ativas aparecem para o aluno.';


-- 2.4 workout_sessions -------------------------------------------------------
-- Divisões da ficha: Treino A, Treino B, Treino C...
create table if not exists public.workout_sessions (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.workout_plans (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),  -- 'Treino A'
  description text,                                           -- 'Peito e tríceps'
  position    integer not null default 0,                     -- ordem de exibição
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.workout_sessions is 'Sessões (dias) de uma ficha: Treino A, B, C...';


-- 2.5 session_exercises ------------------------------------------------------
-- Exercícios prescritos dentro de uma sessão, com os parâmetros.
create table if not exists public.session_exercises (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references public.workout_sessions (id) on delete cascade,
  -- RESTRICT: não deixa apagar da biblioteca um exercício em uso (use is_archived).
  exercise_id        uuid not null references public.exercises (id) on delete restrict,
  position           integer not null default 0,              -- ordem na sessão
  sets               integer not null check (sets between 1 and 20),
  reps_min           integer not null check (reps_min between 1 and 100),
  reps_max           integer          check (reps_max between 1 and 100),  -- NULL = número fixo
  rest_seconds       integer not null default 60 check (rest_seconds between 0 and 900),
  suggested_load_kg  numeric(6,2)     check (suggested_load_kg >= 0),
  notes              text,                                     -- ex.: 'cadência 3-0-1'
  technique          text check (technique is null or length(technique) <= 40), -- 'biset', 'drop_set'... (ver 002_tecnicas.sql)
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint session_exercises_reps_range check (reps_max is null or reps_max >= reps_min)
);

comment on table  public.session_exercises          is 'Exercício prescrito em uma sessão (séries, faixa de reps, descanso, carga).';
comment on column public.session_exercises.reps_min is 'Repetições mínimas da faixa (ex.: 8 em "8-12").';
comment on column public.session_exercises.reps_max is 'Repetições máximas da faixa (ex.: 12 em "8-12"). NULL = número fixo.';


-- 2.6 workout_logs -----------------------------------------------------------
-- Cada vez que o aluno executa uma sessão. finished_at NULL = em andamento.
create table if not exists public.workout_logs (
  id                uuid primary key default gen_random_uuid(),
  student_id        uuid not null references public.profiles (id) on delete cascade,
  -- SET NULL: se a ficha/sessão for apagada, o histórico permanece.
  plan_id           uuid references public.workout_plans (id) on delete set null,
  session_id        uuid references public.workout_sessions (id) on delete set null,
  -- Cópia do nome no momento do treino (preenchida por trigger), para o
  -- histórico continuar legível mesmo se a sessão for renomeada/apagada.
  session_name      text not null default '',
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  perceived_effort  smallint check (perceived_effort between 1 and 10),  -- RPE 1-10
  comment           text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint workout_logs_finish_after_start check (finished_at is null or finished_at >= started_at)
);

comment on table  public.workout_logs                  is 'Execução de uma sessão pelo aluno (treino realizado).';
comment on column public.workout_logs.finished_at      is 'NULL = treino em andamento. Preenchido ao clicar em "Finalizar Treino".';
comment on column public.workout_logs.perceived_effort is 'Percepção de esforço (1 a 10) informada ao finalizar.';


-- 2.7 set_logs ---------------------------------------------------------------
-- Cada série registrada durante o treino.
create table if not exists public.set_logs (
  id                   uuid primary key default gen_random_uuid(),
  workout_log_id       uuid not null references public.workout_logs (id) on delete cascade,
  session_exercise_id  uuid references public.session_exercises (id) on delete set null,
  -- Preenchidos por trigger a partir de session_exercise_id. Guardar o
  -- exercício diretamente permite achar o "último peso" mesmo que a ficha
  -- mude ou seja apagada.
  exercise_id          uuid references public.exercises (id) on delete set null,
  exercise_name        text not null default '',
  set_number           integer not null check (set_number between 1 and 50),
  load_kg              numeric(6,2) check (load_kg >= 0),
  reps_done            integer      check (reps_done between 0 and 200),
  completed            boolean not null default false,
  completed_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  -- Uma linha por série de cada exercício em cada treino (permite upsert).
  constraint set_logs_unique_set unique (workout_log_id, session_exercise_id, set_number)
);

comment on table public.set_logs is 'Séries registradas pelo aluno: carga, repetições e conclusão.';


-- -----------------------------------------------------------------------------
-- 3. ÍNDICES
-- -----------------------------------------------------------------------------
-- profiles: listar alunos de um treinador
create index if not exists idx_profiles_trainer      on public.profiles (trainer_id) where trainer_id is not null;
create unique index if not exists uq_profiles_email  on public.profiles (lower(email));

-- exercises: biblioteca por treinador, filtro por grupo muscular, nome único
create index if not exists idx_exercises_trainer_group on public.exercises (trainer_id, muscle_group);
create unique index if not exists uq_exercises_trainer_name
  on public.exercises (trainer_id, lower(name)) where not is_archived;

-- workout_plans
create index if not exists idx_plans_trainer        on public.workout_plans (trainer_id);
create index if not exists idx_plans_student_active on public.workout_plans (student_id) where is_active;
create index if not exists idx_plans_student        on public.workout_plans (student_id);

-- sessions / exercícios da sessão (ordenados)
create index if not exists idx_sessions_plan        on public.workout_sessions (plan_id, position);
create index if not exists idx_session_ex_session   on public.session_exercises (session_id, position);
create index if not exists idx_session_ex_exercise  on public.session_exercises (exercise_id);

-- workout_logs: histórico do aluno (mais recentes primeiro)
create index if not exists idx_logs_student_started on public.workout_logs (student_id, started_at desc);
create index if not exists idx_logs_session         on public.workout_logs (session_id);
create index if not exists idx_logs_plan            on public.workout_logs (plan_id);

-- set_logs: séries de um treino e busca do "último peso" por exercício
create index if not exists idx_set_logs_log         on public.set_logs (workout_log_id);
create index if not exists idx_set_logs_exercise    on public.set_logs (exercise_id, completed_at desc) where completed;
create index if not exists idx_set_logs_session_ex  on public.set_logs (session_exercise_id);


-- -----------------------------------------------------------------------------
-- 4. FUNÇÕES E TRIGGERS DE APOIO
-- -----------------------------------------------------------------------------

-- 4.1 updated_at automático ---------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','exercises','workout_plans','workout_sessions',
                           'session_exercises','workout_logs','set_logs']
  loop
    execute format('drop trigger if exists trg_%1$s_updated_at on public.%1$I', t);
    execute format('create trigger trg_%1$s_updated_at before update on public.%1$I
                    for each row execute function private.set_updated_at()', t);
  end loop;
end$$;


-- 4.2 Criação automática do perfil ao cadastrar usuário no Auth ---------------
-- O papel (role) e o treinador são lidos de raw_APP_meta_data, que só pode ser
-- definido com a chave service_role (servidor) — nunca pelo próprio usuário no
-- signup. Assim ninguém consegue se cadastrar como treinador.
--
-- Fluxo previsto para cadastrar um aluno (Etapa de telas, no servidor):
--   supabase.auth.admin.createUser({
--     email, email_confirm: true,
--     app_metadata:  { role: 'student', trainer_id: '<uuid do treinador>' },
--     user_metadata: { full_name: 'Nome do Aluno' }
--   })
-- e em seguida enviar um link de acesso (magic link / redefinição de senha).
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role    public.user_role := 'student';
  v_trainer uuid;
begin
  if new.raw_app_meta_data ? 'role'
     and new.raw_app_meta_data ->> 'role' in ('trainer', 'student') then
    v_role := (new.raw_app_meta_data ->> 'role')::public.user_role;
  end if;

  if v_role = 'student' and new.raw_app_meta_data ? 'trainer_id' then
    -- Só aceita se o id realmente for de um treinador.
    select p.id into v_trainer
      from public.profiles p
     where p.id = (new.raw_app_meta_data ->> 'trainer_id')::uuid
       and p.role = 'trainer';
  end if;

  insert into public.profiles (id, role, trainer_id, full_name, email)
  values (
    new.id,
    v_role,
    v_trainer,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Mantém profiles.email sincronizado se o e-mail mudar no Auth.
create or replace function private.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();


-- 4.3 Funções auxiliares de RLS ----------------------------------------------
-- SECURITY DEFINER: leem as tabelas sem passar pelo RLS (evita recursão de
-- políticas) — por isso cada uma implementa a regra completa.
-- STABLE + "(select auth.uid())" nas políticas = avaliado uma vez por query.

-- Usuário logado é um treinador ativo?
create or replace function private.is_trainer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
     where id = (select auth.uid()) and role = 'trainer' and is_active
  );
$$;

-- Usuário logado é um aluno ativo?
create or replace function private.is_active_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
     where id = (select auth.uid()) and role = 'student' and is_active
  );
$$;

-- Treinador do usuário logado (NULL se for treinador ou sem vínculo).
create or replace function private.my_trainer_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select trainer_id from public.profiles where id = (select auth.uid());
$$;

-- O aluno p_student pertence ao treinador logado?
create or replace function private.is_my_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_trainer() and exists (
    select 1 from public.profiles
     where id = p_student and role = 'student' and trainer_id = (select auth.uid())
  );
$$;

-- O treinador logado pode gerenciar a ficha p_plan?
create or replace function private.can_manage_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_trainer() and exists (
    select 1 from public.workout_plans
     where id = p_plan and trainer_id = (select auth.uid())
  );
$$;

-- O usuário logado pode VER a ficha p_plan?
--   treinador dono  OU  aluno ativo dono de uma ficha ativa
create or replace function private.can_view_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_manage_plan(p_plan)
      or (private.is_active_student() and exists (
            select 1 from public.workout_plans
             where id = p_plan and student_id = (select auth.uid()) and is_active
         ));
$$;

-- Ficha da sessão p_session (atalho usado nas políticas de session_exercises).
create or replace function private.plan_of_session(p_session uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select plan_id from public.workout_sessions where id = p_session;
$$;

-- O usuário logado é o aluno (ativo) dono do treino realizado p_log?
create or replace function private.owns_workout_log(p_log uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active_student() and exists (
    select 1 from public.workout_logs
     where id = p_log and student_id = (select auth.uid())
  );
$$;

-- O usuário logado pode VER o treino realizado p_log? (dono ou seu treinador)
create or replace function private.can_view_workout_log(p_log uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workout_logs l
     where l.id = p_log
       and (l.student_id = (select auth.uid()) or private.is_my_student(l.student_id))
  );
$$;

grant execute on all functions in schema private to authenticated;


-- 4.4 Proteção de colunas sensíveis em profiles --------------------------------
-- RLS controla QUAIS LINHAS podem ser alteradas; este trigger controla QUAIS
-- COLUNAS. Alterações feitas pelo SQL Editor / service_role (auth.uid() nulo)
-- passam livremente.
create or replace function private.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    return new;  -- service_role / SQL Editor
  end if;

  if new.id         is distinct from old.id
  or new.role       is distinct from old.role
  or new.trainer_id is distinct from old.trainer_id
  or new.email      is distinct from old.email
  or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar id, papel, treinador ou e-mail do perfil.'
      using errcode = '42501';
  end if;

  -- Editando o próprio perfil: não pode mudar status, objetivo ou restrições
  -- (quem define isso é o treinador).
  if v_uid = old.id and (
       new.is_active is distinct from old.is_active
    or (old.role = 'student' and (new.goal  is distinct from old.goal
                               or new.notes is distinct from old.notes))
  ) then
    raise exception 'Somente o treinador pode alterar status, objetivo e observações.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_protect on public.profiles;
create trigger trg_profiles_protect
  before update on public.profiles
  for each row execute function private.protect_profile_columns();


-- 4.5 Consistência das fichas -------------------------------------------------
-- trainer_id da ficha é sempre o treinador do aluno e o exercício usado deve
-- ser da biblioteca desse mesmo treinador.
create or replace function private.check_session_exercise()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
      from public.workout_sessions s
      join public.workout_plans   p on p.id = s.plan_id
      join public.exercises       e on e.trainer_id = p.trainer_id
     where s.id = new.session_id and e.id = new.exercise_id
  ) then
    raise exception 'O exercício precisa pertencer à biblioteca do treinador da ficha.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_session_exercises_check on public.session_exercises;
create trigger trg_session_exercises_check
  before insert or update of session_id, exercise_id on public.session_exercises
  for each row execute function private.check_session_exercise();


-- 4.6 Preenchimento automático dos registros de treino ------------------------
-- workout_logs: copia plan_id e session_name a partir da sessão.
create or replace function private.fill_workout_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.session_id is not null
     and (tg_op = 'INSERT' or new.session_id is distinct from old.session_id) then
    select s.plan_id, s.name
      into new.plan_id, new.session_name
      from public.workout_sessions s
     where s.id = new.session_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_workout_logs_fill on public.workout_logs;
create trigger trg_workout_logs_fill
  before insert or update of session_id on public.workout_logs
  for each row execute function private.fill_workout_log();

-- set_logs: copia exercise_id/exercise_name, valida que o exercício pertence à
-- sessão do treino e carimba completed_at.
create or replace function private.fill_set_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.session_exercise_id is not null
     and (tg_op = 'INSERT' or new.session_exercise_id is distinct from old.session_exercise_id) then
    select se.exercise_id, e.name
      into new.exercise_id, new.exercise_name
      from public.session_exercises se
      join public.exercises e    on e.id = se.exercise_id
      join public.workout_logs l on l.session_id = se.session_id
     where se.id = new.session_exercise_id
       and l.id  = new.workout_log_id;

    if new.exercise_id is null then
      raise exception 'Este exercício não faz parte da sessão deste treino.'
        using errcode = '23514';
    end if;
  end if;

  if new.completed and new.completed_at is null then
    new.completed_at := now();
  elsif not new.completed then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_logs_fill on public.set_logs;
create trigger trg_set_logs_fill
  before insert or update on public.set_logs
  for each row execute function private.fill_set_log();


-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
-- -----------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.exercises         enable row level security;
alter table public.workout_plans     enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.session_exercises enable row level security;
alter table public.workout_logs      enable row level security;
alter table public.set_logs          enable row level security;

-- Usuários não logados (anon) não acessam nada.
revoke all on public.profiles, public.exercises, public.workout_plans,
              public.workout_sessions, public.session_exercises,
              public.workout_logs, public.set_logs
  from anon;

-- Permissões de tabela explícitas. Projetos novos do Supabase podem não
-- conceder acesso automático às tabelas criadas via SQL ("expose new tables"
-- desligado). Sem estes GRANTs a API responde "permission denied" mesmo com
-- RLS correto. O RLS continua decidindo QUAIS LINHAS cada usuário acessa.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete
   on public.profiles, public.exercises, public.workout_plans,
      public.workout_sessions, public.session_exercises,
      public.workout_logs, public.set_logs
   to authenticated;
-- service_role (chave secreta, só no servidor) ignora o RLS, mas ainda
-- precisa de permissão de tabela.
grant all
   on public.profiles, public.exercises, public.workout_plans,
      public.workout_sessions, public.session_exercises,
      public.workout_logs, public.set_logs
   to service_role;


-- 5.1 profiles ---------------------------------------------------------------
-- INSERT: nenhuma política → só o trigger handle_new_user cria perfis.
-- DELETE: nenhuma política → remover o usuário no Auth apaga o perfil (cascade).
drop policy if exists "profiles: ver o próprio"           on public.profiles;
drop policy if exists "profiles: treinador vê seus alunos" on public.profiles;
drop policy if exists "profiles: aluno vê seu treinador"   on public.profiles;
drop policy if exists "profiles: editar o próprio"         on public.profiles;
drop policy if exists "profiles: treinador edita alunos"   on public.profiles;

create policy "profiles: ver o próprio"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: treinador vê seus alunos"
  on public.profiles for select to authenticated
  using (private.is_my_student(id));

create policy "profiles: aluno vê seu treinador"
  on public.profiles for select to authenticated
  using (id = private.my_trainer_id());

create policy "profiles: editar o próprio"
  on public.profiles for update to authenticated
  using      (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles: treinador edita alunos"
  on public.profiles for update to authenticated
  using      (private.is_my_student(id))
  with check (private.is_my_student(id));


-- 5.2 exercises --------------------------------------------------------------
drop policy if exists "exercises: treinador gerencia os seus" on public.exercises;
drop policy if exists "exercises: aluno vê os do treinador"   on public.exercises;

create policy "exercises: treinador gerencia os seus"
  on public.exercises for all to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid()) and private.is_trainer());

-- Aluno ativo lê a biblioteca do seu treinador (para nome, vídeo e dicas).
create policy "exercises: aluno vê os do treinador"
  on public.exercises for select to authenticated
  using (private.is_active_student() and trainer_id = private.my_trainer_id());


-- 5.3 workout_plans ----------------------------------------------------------
drop policy if exists "plans: treinador gerencia as de seus alunos" on public.workout_plans;
drop policy if exists "plans: aluno vê as próprias ativas"         on public.workout_plans;

create policy "plans: treinador gerencia as de seus alunos"
  on public.workout_plans for all to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid()) and private.is_my_student(student_id));

create policy "plans: aluno vê as próprias ativas"
  on public.workout_plans for select to authenticated
  using (student_id = (select auth.uid()) and is_active and private.is_active_student());


-- 5.4 workout_sessions -------------------------------------------------------
drop policy if exists "sessions: ver"               on public.workout_sessions;
drop policy if exists "sessions: treinador insere"  on public.workout_sessions;
drop policy if exists "sessions: treinador altera"  on public.workout_sessions;
drop policy if exists "sessions: treinador remove"  on public.workout_sessions;

create policy "sessions: ver"
  on public.workout_sessions for select to authenticated
  using (private.can_view_plan(plan_id));

create policy "sessions: treinador insere"
  on public.workout_sessions for insert to authenticated
  with check (private.can_manage_plan(plan_id));

create policy "sessions: treinador altera"
  on public.workout_sessions for update to authenticated
  using      (private.can_manage_plan(plan_id))
  with check (private.can_manage_plan(plan_id));

create policy "sessions: treinador remove"
  on public.workout_sessions for delete to authenticated
  using (private.can_manage_plan(plan_id));


-- 5.5 session_exercises ------------------------------------------------------
drop policy if exists "session_ex: ver"              on public.session_exercises;
drop policy if exists "session_ex: treinador insere" on public.session_exercises;
drop policy if exists "session_ex: treinador altera" on public.session_exercises;
drop policy if exists "session_ex: treinador remove" on public.session_exercises;

create policy "session_ex: ver"
  on public.session_exercises for select to authenticated
  using (private.can_view_plan(private.plan_of_session(session_id)));

create policy "session_ex: treinador insere"
  on public.session_exercises for insert to authenticated
  with check (private.can_manage_plan(private.plan_of_session(session_id)));

create policy "session_ex: treinador altera"
  on public.session_exercises for update to authenticated
  using      (private.can_manage_plan(private.plan_of_session(session_id)))
  with check (private.can_manage_plan(private.plan_of_session(session_id)));

create policy "session_ex: treinador remove"
  on public.session_exercises for delete to authenticated
  using (private.can_manage_plan(private.plan_of_session(session_id)));


-- 5.6 workout_logs -----------------------------------------------------------
-- Aluno: cria/edita/apaga os próprios treinos (só em sessões de fichas ativas
--        dele). Treinador: apenas leitura dos treinos dos seus alunos.
drop policy if exists "logs: aluno vê os próprios"          on public.workout_logs;
drop policy if exists "logs: treinador vê os dos alunos"    on public.workout_logs;
drop policy if exists "logs: aluno inicia treino"           on public.workout_logs;
drop policy if exists "logs: aluno atualiza os próprios"    on public.workout_logs;
drop policy if exists "logs: aluno apaga os próprios"       on public.workout_logs;

create policy "logs: aluno vê os próprios"
  on public.workout_logs for select to authenticated
  using (student_id = (select auth.uid()));

create policy "logs: treinador vê os dos alunos"
  on public.workout_logs for select to authenticated
  using (private.is_my_student(student_id));

create policy "logs: aluno inicia treino"
  on public.workout_logs for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and private.is_active_student()
    and private.can_view_plan(private.plan_of_session(session_id))
  );

create policy "logs: aluno atualiza os próprios"
  on public.workout_logs for update to authenticated
  using      (student_id = (select auth.uid()) and private.is_active_student())
  with check (student_id = (select auth.uid()));

create policy "logs: aluno apaga os próprios"
  on public.workout_logs for delete to authenticated
  using (student_id = (select auth.uid()) and private.is_active_student());


-- 5.7 set_logs ---------------------------------------------------------------
drop policy if exists "sets: ver"                   on public.set_logs;
drop policy if exists "sets: aluno registra"        on public.set_logs;
drop policy if exists "sets: aluno altera"          on public.set_logs;
drop policy if exists "sets: aluno remove"          on public.set_logs;

create policy "sets: ver"
  on public.set_logs for select to authenticated
  using (private.can_view_workout_log(workout_log_id));

create policy "sets: aluno registra"
  on public.set_logs for insert to authenticated
  with check (private.owns_workout_log(workout_log_id));

create policy "sets: aluno altera"
  on public.set_logs for update to authenticated
  using      (private.owns_workout_log(workout_log_id))
  with check (private.owns_workout_log(workout_log_id));

create policy "sets: aluno remove"
  on public.set_logs for delete to authenticated
  using (private.owns_workout_log(workout_log_id));


-- -----------------------------------------------------------------------------
-- 6. VIEWS E FUNÇÕES PARA O APP
-- -----------------------------------------------------------------------------

-- 6.1 Último peso usado por exercício ----------------------------------------
-- Para cada (aluno, exercício): a série concluída mais recente, considerando
-- apenas treinos FINALIZADOS. security_invoker = true faz a view respeitar o
-- RLS de quem consulta (aluno vê só o dele; treinador vê dos seus alunos).
--
-- Uso no app (aluno):
--   supabase.from('last_exercise_loads').select('*').in('exercise_id', ids)
create or replace view public.last_exercise_loads
with (security_invoker = true) as
select distinct on (l.student_id, s.exercise_id)
       l.student_id,
       s.exercise_id,
       s.load_kg,
       s.reps_done,
       s.completed_at as performed_at,
       l.id           as workout_log_id
  from public.set_logs     s
  join public.workout_logs l on l.id = s.workout_log_id
 where s.completed
   and s.load_kg is not null
   and s.exercise_id is not null
   and l.finished_at is not null
 order by l.student_id, s.exercise_id, s.completed_at desc, s.set_number desc;

comment on view public.last_exercise_loads is 'Última carga registrada por aluno e exercício (respeita RLS).';

revoke all on public.last_exercise_loads from anon;
grant select on public.last_exercise_loads to authenticated;


-- 6.2 Duplicar ficha para outro aluno -----------------------------------------
-- Copia a ficha com todas as sessões e exercícios. SECURITY INVOKER: roda com
-- as permissões de quem chama, então o RLS garante que o treinador só copia
-- fichas dele para alunos dele. A cópia nasce INATIVA para revisão.
--
-- Uso no app:
--   supabase.rpc('duplicate_workout_plan', {
--     p_plan_id: '...', p_target_student_id: '...', p_new_name: 'Ficha do João'
--   })
create or replace function public.duplicate_workout_plan(
  p_plan_id            uuid,
  p_target_student_id  uuid,
  p_new_name           text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan     public.workout_plans%rowtype;
  v_new_plan uuid;
  v_session  record;
  v_new_sess uuid;
begin
  if not private.can_manage_plan(p_plan_id) then
    raise exception 'Ficha não encontrada ou sem permissão.' using errcode = '42501';
  end if;
  if not private.is_my_student(p_target_student_id) then
    raise exception 'Aluno de destino não encontrado ou sem permissão.' using errcode = '42501';
  end if;

  select * into v_plan from public.workout_plans where id = p_plan_id;

  insert into public.workout_plans (trainer_id, student_id, name, description, is_active)
  values (v_plan.trainer_id, p_target_student_id,
          coalesce(nullif(trim(p_new_name), ''), v_plan.name),
          v_plan.description, false)
  returning id into v_new_plan;

  for v_session in
    select * from public.workout_sessions where plan_id = p_plan_id order by position
  loop
    insert into public.workout_sessions (plan_id, name, description, position)
    values (v_new_plan, v_session.name, v_session.description, v_session.position)
    returning id into v_new_sess;

    insert into public.session_exercises
      (session_id, exercise_id, position, sets, reps_min, reps_max,
       rest_seconds, suggested_load_kg, notes, technique)
    select v_new_sess, exercise_id, position, sets, reps_min, reps_max,
           rest_seconds, suggested_load_kg, notes, technique
      from public.session_exercises
     where session_id = v_session.id;
  end loop;

  return v_new_plan;
end;
$$;

revoke all on function public.duplicate_workout_plan(uuid, uuid, text) from public, anon;
grant execute on function public.duplicate_workout_plan(uuid, uuid, text) to authenticated;


-- =============================================================================
--  PÓS-INSTALAÇÃO (rode manualmente, uma vez)
-- =============================================================================
--  1. Crie seu usuário em Authentication → Users → "Add user".
--  2. Promova-o a treinador (troque o e-mail):
--
--       update public.profiles
--          set role = 'trainer', full_name = 'Seu Nome'
--        where email = 'voce@exemplo.com';
--
--  3. Recomendado: em Authentication → Sign In / Providers, desative
--     "Allow new users to sign up". Os alunos serão cadastrados pelo
--     treinador dentro do app (via service_role no servidor).
-- =============================================================================


-- =============================================================================
-- Incorporado da migração 003_melhorias.sql
-- =============================================================================
-- -----------------------------------------------------------------------------
-- 1. FICHAS MODELO
-- Uma ficha modelo não tem aluno (student_id NULL) e nunca aparece para alunos.
-- -----------------------------------------------------------------------------
alter table public.workout_plans
  add column if not exists is_template boolean not null default false;

alter table public.workout_plans alter column student_id drop not null;

alter table public.workout_plans drop constraint if exists workout_plans_template_student;
alter table public.workout_plans add constraint workout_plans_template_student
  check ((is_template and student_id is null and not is_active)
      or (not is_template and student_id is not null));

comment on column public.workout_plans.is_template is 'Ficha modelo (sem aluno), usada como base para novas fichas.';

drop policy if exists "plans: treinador gerencia as de seus alunos" on public.workout_plans;
create policy "plans: treinador gerencia as de seus alunos"
  on public.workout_plans for all to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid())
              and (private.is_my_student(student_id)
                   or (is_template and student_id is null and private.is_trainer())));

-- Duplicar: p_target_student_id NULL => cria uma ficha MODELO.
create or replace function public.duplicate_workout_plan(
  p_plan_id            uuid,
  p_target_student_id  uuid,
  p_new_name           text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan     public.workout_plans%rowtype;
  v_new_plan uuid;
  v_session  record;
  v_new_sess uuid;
begin
  if not private.can_manage_plan(p_plan_id) then
    raise exception 'Ficha não encontrada ou sem permissão.' using errcode = '42501';
  end if;
  if p_target_student_id is not null and not private.is_my_student(p_target_student_id) then
    raise exception 'Aluno de destino não encontrado ou sem permissão.' using errcode = '42501';
  end if;

  select * into v_plan from public.workout_plans where id = p_plan_id;

  insert into public.workout_plans (trainer_id, student_id, name, description, is_active, is_template)
  values (v_plan.trainer_id, p_target_student_id,
          coalesce(nullif(trim(p_new_name), ''), v_plan.name),
          v_plan.description, false, p_target_student_id is null)
  returning id into v_new_plan;

  for v_session in
    select * from public.workout_sessions where plan_id = p_plan_id order by position
  loop
    insert into public.workout_sessions (plan_id, name, description, position)
    values (v_new_plan, v_session.name, v_session.description, v_session.position)
    returning id into v_new_sess;

    insert into public.session_exercises
      (session_id, exercise_id, position, sets, reps_min, reps_max,
       rest_seconds, suggested_load_kg, notes, technique)
    select v_new_sess, exercise_id, position, sets, reps_min, reps_max,
           rest_seconds, suggested_load_kg, notes, technique
      from public.session_exercises
     where session_id = v_session.id;
  end loop;

  return v_new_plan;
end;
$$;

revoke all on function public.duplicate_workout_plan(uuid, uuid, text) from public, anon;
grant execute on function public.duplicate_workout_plan(uuid, uuid, text) to authenticated;


-- -----------------------------------------------------------------------------
-- 2. AVALIAÇÃO FÍSICA E MEDIDAS (aluno e treinador podem registrar)
-- -----------------------------------------------------------------------------
create table if not exists public.body_assessments (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references public.profiles (id) on delete cascade,
  created_by      uuid references public.profiles (id) on delete set null,
  measured_on     date not null default current_date,
  -- Básico
  weight_kg       numeric(5,2) check (weight_kg between 20 and 400),
  height_cm       numeric(5,1) check (height_cm between 80 and 250),
  body_fat_pct    numeric(4,1) check (body_fat_pct between 2 and 70),
  sex             text check (sex in ('M', 'F')),
  -- Circunferências (cm)
  chest_cm        numeric(5,1) check (chest_cm between 20 and 250),
  waist_cm        numeric(5,1) check (waist_cm between 20 and 250),
  abdomen_cm      numeric(5,1) check (abdomen_cm between 20 and 250),
  hip_cm          numeric(5,1) check (hip_cm between 20 and 250),
  arm_cm          numeric(5,1) check (arm_cm between 10 and 100),
  thigh_cm        numeric(5,1) check (thigh_cm between 10 and 150),
  calf_cm         numeric(5,1) check (calf_cm between 10 and 100),
  -- Dobras cutâneas (mm) — protocolo de Jackson & Pollock
  sf_chest        numeric(4,1) check (sf_chest between 1 and 80),
  sf_abdominal    numeric(4,1) check (sf_abdominal between 1 and 80),
  sf_thigh        numeric(4,1) check (sf_thigh between 1 and 80),
  sf_triceps      numeric(4,1) check (sf_triceps between 1 and 80),
  sf_subscapular  numeric(4,1) check (sf_subscapular between 1 and 80),
  sf_suprailiac   numeric(4,1) check (sf_suprailiac between 1 and 80),
  sf_midaxillary  numeric(4,1) check (sf_midaxillary between 1 and 80),
  -- Fotos (caminho no Storage, bucket "progress-photos")
  photo_front     text,
  photo_side      text,
  photo_back      text,
  notes           text check (length(notes) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists body_assessments_student_idx
  on public.body_assessments (student_id, measured_on desc);

comment on table public.body_assessments is 'Avaliação física / medidas / fotos de evolução do aluno.';

drop trigger if exists trg_body_assessments_updated_at on public.body_assessments;
create trigger trg_body_assessments_updated_at
  before update on public.body_assessments
  for each row execute function private.set_updated_at();

alter table public.body_assessments enable row level security;
revoke all on public.body_assessments from anon;
grant select, insert, update, delete on public.body_assessments to authenticated;
grant all on public.body_assessments to service_role;

drop policy if exists "assessments: aluno gerencia as próprias"  on public.body_assessments;
drop policy if exists "assessments: treinador gerencia dos alunos" on public.body_assessments;

create policy "assessments: aluno gerencia as próprias"
  on public.body_assessments for all to authenticated
  using      (student_id = (select auth.uid()) and private.is_active_student())
  with check (student_id = (select auth.uid()) and private.is_active_student());

create policy "assessments: treinador gerencia dos alunos"
  on public.body_assessments for all to authenticated
  using      (private.is_my_student(student_id))
  with check (private.is_my_student(student_id));

-- Fotos: bucket privado. Caminho = "<id do aluno>/<arquivo>".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 8388608,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.can_access_student_folder(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  begin
    v_student := ((storage.foldername(p_name))[1])::uuid;
  exception when others then
    return false;
  end;
  return (v_student = (select auth.uid()) and private.is_active_student())
      or private.is_my_student(v_student);
end;
$$;
grant execute on function private.can_access_student_folder(text) to authenticated;

drop policy if exists "progress-photos: ver"     on storage.objects;
drop policy if exists "progress-photos: enviar"  on storage.objects;
drop policy if exists "progress-photos: apagar"  on storage.objects;

create policy "progress-photos: ver"
  on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and private.can_access_student_folder(name));

create policy "progress-photos: enviar"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and private.can_access_student_folder(name));

create policy "progress-photos: apagar"
  on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and private.can_access_student_folder(name));


-- -----------------------------------------------------------------------------
-- 3. MENSALIDADES (só o treinador vê)
-- -----------------------------------------------------------------------------
create table if not exists public.student_billing (
  student_id   uuid primary key references public.profiles (id) on delete cascade,
  monthly_fee  numeric(8,2) not null check (monthly_fee >= 0),
  due_day      smallint not null default 10 check (due_day between 1 and 28),
  active       boolean not null default true,
  updated_at   timestamptz not null default now()
);

create table if not exists public.payments (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.profiles (id) on delete cascade,
  reference_month  date not null check (extract(day from reference_month) = 1),
  amount           numeric(8,2) not null check (amount >= 0),
  paid_on          date not null default current_date,
  note             text check (length(note) <= 300),
  created_at       timestamptz not null default now(),
  constraint payments_one_per_month unique (student_id, reference_month)
);

comment on table public.student_billing is 'Valor e dia de vencimento da mensalidade de cada aluno.';
comment on table public.payments        is 'Mensalidades pagas (controle manual do treinador).';

alter table public.student_billing enable row level security;
alter table public.payments        enable row level security;
revoke all on public.student_billing, public.payments from anon;
grant select, insert, update, delete on public.student_billing, public.payments to authenticated;
grant all on public.student_billing, public.payments to service_role;

drop policy if exists "billing: treinador"  on public.student_billing;
drop policy if exists "payments: treinador" on public.payments;

create policy "billing: treinador"
  on public.student_billing for all to authenticated
  using      (private.is_my_student(student_id))
  with check (private.is_my_student(student_id));

create policy "payments: treinador"
  on public.payments for all to authenticated
  using      (private.is_my_student(student_id))
  with check (private.is_my_student(student_id));


-- -----------------------------------------------------------------------------
-- 4. NOTIFICAÇÕES NO CELULAR (web push)
-- -----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

-- Preferências: em quais dias da semana o aluno treina (0 = domingo ... 6 = sábado).
create table if not exists public.notification_prefs (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  training_days smallint[] not null default '{1,2,3,4,5}',
  enabled       boolean not null default true,
  updated_at    timestamptz not null default now()
);

-- Evita mandar o mesmo lembrete duas vezes no mesmo dia (usado só pelo servidor).
create table if not exists public.notification_log (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  kind     text not null,
  sent_on  date not null,
  primary key (user_id, kind, sent_on)
);

alter table public.push_subscriptions enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.notification_log   enable row level security;
revoke all on public.push_subscriptions, public.notification_prefs, public.notification_log from anon;
grant select, insert, update, delete on public.push_subscriptions, public.notification_prefs to authenticated;
grant all on public.push_subscriptions, public.notification_prefs, public.notification_log to service_role;

drop policy if exists "push: o próprio"  on public.push_subscriptions;
drop policy if exists "prefs: o próprio" on public.notification_prefs;

create policy "push: o próprio"
  on public.push_subscriptions for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "prefs: o próprio"
  on public.notification_prefs for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


-- =============================================================================
-- Incorporado da migração 004_feedback.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Configurações do professor
-- -----------------------------------------------------------------------------
create table if not exists public.trainer_settings (
  trainer_id            uuid primary key references public.profiles (id) on delete cascade,
  feedback_enabled      boolean   not null default true,
  feedback_lead_days    smallint  not null default 7 check (feedback_lead_days between 0 and 60),
  reminder_days         smallint[] not null default '{3,1}',
  notifications_enabled boolean   not null default true,
  required_questions    text[]    not null default '{satisfaction,adherence,intensity,progress,pain}',
  updated_at            timestamptz not null default now()
);

comment on table public.trainer_settings is 'Configurações do módulo de feedback de cada professor.';


-- -----------------------------------------------------------------------------
-- 2. Ligação entre fichas (renovação)
-- -----------------------------------------------------------------------------
alter table public.workout_plans
  add column if not exists previous_plan_id uuid references public.workout_plans (id) on delete set null;

comment on column public.workout_plans.previous_plan_id is 'Ficha (ciclo) anterior, quando esta é uma renovação.';


-- -----------------------------------------------------------------------------
-- 3. Feedback do aluno (um por ficha/ciclo)
-- -----------------------------------------------------------------------------
create table if not exists public.plan_feedbacks (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.profiles (id) on delete cascade,
  trainer_id     uuid references public.profiles (id) on delete set null,
  -- SET NULL: se a ficha for apagada, o histórico do feedback continua.
  plan_id        uuid references public.workout_plans (id) on delete set null,
  plan_name      text not null default '',
  plan_end_date  date,
  -- requested: professor pediu, aluno ainda não começou
  -- draft: rascunho do aluno · submitted: enviado · analyzed: professor concluiu a análise
  -- used: usado para montar a próxima ficha · closed: ciclo encerrado sem feedback
  status         text not null default 'draft'
                 check (status in ('requested', 'draft', 'submitted', 'analyzed', 'used', 'closed')),
  -- Respostas principais em colunas (para indicadores e filtros)…
  satisfaction   smallint check (satisfaction between 1 and 5),
  adherence      text check (adherence in ('all', 'most', 'half', 'few')),
  intensity      text check (intensity in ('very_light', 'light', 'right', 'hard', 'too_hard')),
  progress       text check (progress in ('a_lot', 'moderate', 'little', 'none')),
  has_pain       boolean,
  pain_level     smallint check (pain_level between 0 and 10),
  -- …e o formulário completo (validado no servidor).
  answers        jsonb not null default '{}'::jsonb,
  requested_at   timestamptz,
  requested_by   uuid references public.profiles (id) on delete set null,
  submitted_at   timestamptz,
  next_plan_id   uuid references public.workout_plans (id) on delete set null,
  used_at        timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Evita duplicidade: no máximo um feedback por ficha.
create unique index if not exists plan_feedbacks_one_per_plan
  on public.plan_feedbacks (plan_id) where plan_id is not null;
create index if not exists plan_feedbacks_student_idx on public.plan_feedbacks (student_id, created_at desc);
create index if not exists plan_feedbacks_trainer_idx on public.plan_feedbacks (trainer_id, status);

comment on table  public.plan_feedbacks         is 'Feedback do aluno sobre um ciclo de treinamento (ficha). Contém dados sensíveis de saúde (dor/desconforto).';
comment on column public.plan_feedbacks.answers is 'Respostas completas do formulário (inclui detalhes de desconforto: dado sensível).';


-- -----------------------------------------------------------------------------
-- 4. Análise do professor (o aluno NÃO lê esta tabela)
-- -----------------------------------------------------------------------------
create table if not exists public.feedback_reviews (
  feedback_id       uuid primary key references public.plan_feedbacks (id) on delete cascade,
  technical_notes   text check (length(technical_notes) <= 3000),
  cycle_analysis    text check (length(cycle_analysis) <= 3000),
  recommendations   text check (length(recommendations) <= 3000),
  status            text not null default 'pending' check (status in ('pending', 'in_progress', 'done')),
  analyzed_at       timestamptz,
  analyzed_by       uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.feedback_reviews is 'Análise interna do professor sobre o feedback. Nunca exibida ao aluno.';


-- -----------------------------------------------------------------------------
-- 5. Notificações internas (aviso dentro do app)
-- -----------------------------------------------------------------------------
create table if not exists public.app_notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text not null default '',
  url         text,
  -- Chave para nunca repetir o mesmo aviso (ex.: "feedback_remind:<ficha>:3").
  dedupe_key  text not null,
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  constraint app_notifications_dedupe unique (user_id, dedupe_key)
);
create index if not exists app_notifications_user_idx on public.app_notifications (user_id, created_at desc);

comment on table public.app_notifications is 'Avisos internos do app. Sem detalhes de saúde no texto.';


-- -----------------------------------------------------------------------------
-- 6. Funções auxiliares e gatilhos
-- -----------------------------------------------------------------------------

-- O professor logado pode gerenciar o feedback p_feedback?
create or replace function private.can_manage_feedback(p_feedback uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.plan_feedbacks f
     where f.id = p_feedback and private.is_my_student(f.student_id)
  );
$$;
grant execute on function private.can_manage_feedback(uuid) to authenticated;

-- Preenche dados copiados da ficha e protege colunas que o aluno não pode mudar.
create or replace function private.fill_plan_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_plan public.workout_plans%rowtype;
begin
  if tg_op = 'INSERT' then
    if new.plan_id is not null then
      select * into v_plan from public.workout_plans where id = new.plan_id;
      if v_plan.id is null or v_plan.student_id is distinct from new.student_id then
        raise exception 'A ficha não pertence a este aluno.' using errcode = '23514';
      end if;
      new.plan_name     := v_plan.name;
      new.plan_end_date := v_plan.end_date;
    end if;
    new.trainer_id := (select trainer_id from public.profiles where id = new.student_id);
    if v_uid is not null and v_uid = new.student_id then
      -- Aluno cria apenas rascunho ou envio; nada de campos do professor.
      if new.status not in ('draft', 'submitted') then new.status := 'draft'; end if;
      new.requested_at := null; new.requested_by := null;
      new.next_plan_id := null; new.used_at := null;
    end if;
  else
    -- Campos que nunca mudam (exceto virar NULL quando a ficha/o professor é apagado: ON DELETE SET NULL).
    new.student_id := old.student_id;
    if new.plan_id is not null then new.plan_id := old.plan_id; end if;
    if new.trainer_id is not null then new.trainer_id := old.trainer_id; end if;
    new.created_at := old.created_at;
    if v_uid is not null and v_uid = old.student_id then
      -- Aluno: só edita enquanto o professor não analisou/usou, e só entre rascunho/enviado.
      if old.status not in ('requested', 'draft', 'submitted') then
        raise exception 'Este feedback já foi analisado pelo professor e não pode mais ser alterado.' using errcode = '42501';
      end if;
      if new.status not in ('draft', 'submitted') then
        raise exception 'Status inválido.' using errcode = '42501';
      end if;
      new.requested_at := old.requested_at; new.requested_by := old.requested_by;
      if new.next_plan_id is not null then new.next_plan_id := old.next_plan_id; end if;
      new.used_at := old.used_at;
      new.plan_name := old.plan_name; new.plan_end_date := old.plan_end_date;
    end if;
  end if;
  if new.status = 'submitted' and new.submitted_at is null then
    new.submitted_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_plan_feedbacks_fill on public.plan_feedbacks;
create trigger trg_plan_feedbacks_fill
  before insert or update on public.plan_feedbacks
  for each row execute function private.fill_plan_feedback();

drop trigger if exists trg_feedback_reviews_updated_at on public.feedback_reviews;
create trigger trg_feedback_reviews_updated_at
  before update on public.feedback_reviews
  for each row execute function private.set_updated_at();


-- -----------------------------------------------------------------------------
-- 7. Permissões (RLS)
-- -----------------------------------------------------------------------------
alter table public.trainer_settings  enable row level security;
alter table public.plan_feedbacks    enable row level security;
alter table public.feedback_reviews  enable row level security;
alter table public.app_notifications enable row level security;

revoke all on public.trainer_settings, public.plan_feedbacks, public.feedback_reviews, public.app_notifications from anon;
grant select, insert, update, delete on public.trainer_settings, public.plan_feedbacks, public.feedback_reviews to authenticated;
grant select, update on public.app_notifications to authenticated;
grant all on public.trainer_settings, public.plan_feedbacks, public.feedback_reviews, public.app_notifications to service_role;

-- trainer_settings: o professor gerencia as suas; o aluno lê as do seu professor (antecedência, perguntas obrigatórias).
drop policy if exists "settings: professor gerencia" on public.trainer_settings;
drop policy if exists "settings: aluno lê do professor" on public.trainer_settings;
create policy "settings: professor gerencia"
  on public.trainer_settings for all to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid()) and private.is_trainer());
create policy "settings: aluno lê do professor"
  on public.trainer_settings for select to authenticated
  using (trainer_id = private.my_trainer_id());

-- plan_feedbacks
drop policy if exists "feedback: aluno vê os próprios"       on public.plan_feedbacks;
drop policy if exists "feedback: aluno cria"                  on public.plan_feedbacks;
drop policy if exists "feedback: aluno edita"                 on public.plan_feedbacks;
drop policy if exists "feedback: professor gerencia"          on public.plan_feedbacks;

create policy "feedback: aluno vê os próprios"
  on public.plan_feedbacks for select to authenticated
  using (student_id = (select auth.uid()));
-- Aluno cria só para uma ficha ATIVA dele (o RLS de workout_plans já filtra).
create policy "feedback: aluno cria"
  on public.plan_feedbacks for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and private.is_active_student()
    and plan_id is not null
    and private.can_view_plan(plan_id)
  );
create policy "feedback: aluno edita"
  on public.plan_feedbacks for update to authenticated
  using      (student_id = (select auth.uid()) and private.is_active_student()
              and status in ('requested', 'draft', 'submitted'))
  with check (student_id = (select auth.uid()));
-- Sem DELETE para o aluno.
create policy "feedback: professor gerencia"
  on public.plan_feedbacks for all to authenticated
  using      (private.is_my_student(student_id))
  with check (private.is_my_student(student_id));

-- feedback_reviews: somente o professor do aluno.
drop policy if exists "review: professor" on public.feedback_reviews;
create policy "review: professor"
  on public.feedback_reviews for all to authenticated
  using      (private.can_manage_feedback(feedback_id))
  with check (private.can_manage_feedback(feedback_id));

-- app_notifications: cada um lê e marca como lido só os próprios. Criação: só o servidor (service_role).
drop policy if exists "notif: o próprio lê"   on public.app_notifications;
drop policy if exists "notif: o próprio marca" on public.app_notifications;
create policy "notif: o próprio lê"
  on public.app_notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notif: o próprio marca"
  on public.app_notifications for update to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Aluno só pode mudar read_at das próprias notificações.
create or replace function private.protect_app_notification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.id := old.id; new.user_id := old.user_id; new.kind := old.kind; new.title := old.title;
    new.body := old.body; new.url := old.url; new.dedupe_key := old.dedupe_key; new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_app_notifications_protect on public.app_notifications;
create trigger trg_app_notifications_protect
  before update on public.app_notifications
  for each row execute function private.protect_app_notification();


-- =============================================================================
-- Incorporado da migração 005_reacoes.sql
-- =============================================================================
create table if not exists public.workout_reactions (
  workout_log_id uuid primary key references public.workout_logs (id) on delete cascade,
  student_id     uuid not null references public.profiles (id) on delete cascade,
  trainer_id     uuid not null references public.profiles (id) on delete cascade,
  emoji          text check (emoji in ('👏', '💪', '🔥', '🏆', '👍', '❤️')),
  message        text check (char_length(message) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint workout_reactions_not_empty check (emoji is not null or nullif(btrim(message), '') is not null)
);

comment on table public.workout_reactions is 'Reação (emoji) e/ou recado do treinador em um treino concluído do aluno. Um por treino.';

create index if not exists idx_reactions_student on public.workout_reactions (student_id, created_at desc);

-- O aluno vem sempre do treino (não confia no que o cliente manda).
create or replace function private.fill_workout_reaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.workout_log_id := old.workout_log_id;
    new.trainer_id := old.trainer_id;
    new.created_at := old.created_at;
  end if;
  new.student_id := (select l.student_id from public.workout_logs l where l.id = new.workout_log_id);
  return new;
end;
$$;

drop trigger if exists trg_workout_reactions_fill on public.workout_reactions;
create trigger trg_workout_reactions_fill
  before insert or update on public.workout_reactions
  for each row execute function private.fill_workout_reaction();

drop trigger if exists trg_workout_reactions_updated_at on public.workout_reactions;
create trigger trg_workout_reactions_updated_at
  before update on public.workout_reactions
  for each row execute function private.set_updated_at();

alter table public.workout_reactions enable row level security;
revoke all on public.workout_reactions from anon;
grant select, insert, update, delete on public.workout_reactions to authenticated;
grant all on public.workout_reactions to service_role;

drop policy if exists "reações: aluno vê as dos seus treinos" on public.workout_reactions;
drop policy if exists "reações: treinador vê as dos alunos"   on public.workout_reactions;
drop policy if exists "reações: treinador cria"               on public.workout_reactions;
drop policy if exists "reações: treinador altera"             on public.workout_reactions;
drop policy if exists "reações: treinador apaga"              on public.workout_reactions;

create policy "reações: aluno vê as dos seus treinos"
  on public.workout_reactions for select to authenticated
  using (student_id = (select auth.uid()));

create policy "reações: treinador vê as dos alunos"
  on public.workout_reactions for select to authenticated
  using (private.is_my_student(student_id));

create policy "reações: treinador cria"
  on public.workout_reactions for insert to authenticated
  with check (trainer_id = (select auth.uid()) and private.is_my_student(student_id));

create policy "reações: treinador altera"
  on public.workout_reactions for update to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_my_student(student_id))
  with check (trainer_id = (select auth.uid()) and private.is_my_student(student_id));

create policy "reações: treinador apaga"
  on public.workout_reactions for delete to authenticated
  using (trainer_id = (select auth.uid()) and private.is_my_student(student_id));


-- =============================================================================
-- Incorporado da migração 006_frases.sql
-- =============================================================================
create table if not exists public.motivational_quotes (
  id          uuid primary key default gen_random_uuid(),
  trainer_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  text        text not null check (char_length(btrim(text)) between 3 and 280),
  author      text check (char_length(author) <= 80),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.motivational_quotes is 'Frases do treinador. Uma frase ativa é sorteada e mostrada ao aluno ao finalizar o treino.';

create index if not exists idx_quotes_trainer on public.motivational_quotes (trainer_id, is_active);

-- O dono não muda depois de criada.
create or replace function private.protect_motivational_quote()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.trainer_id := old.trainer_id;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists trg_quotes_protect on public.motivational_quotes;
create trigger trg_quotes_protect
  before update on public.motivational_quotes
  for each row execute function private.protect_motivational_quote();

drop trigger if exists trg_quotes_updated_at on public.motivational_quotes;
create trigger trg_quotes_updated_at
  before update on public.motivational_quotes
  for each row execute function private.set_updated_at();

alter table public.motivational_quotes enable row level security;
revoke all on public.motivational_quotes from anon;
grant select, insert, update, delete on public.motivational_quotes to authenticated;
grant all on public.motivational_quotes to service_role;

drop policy if exists "frases: treinador vê as suas"          on public.motivational_quotes;
drop policy if exists "frases: aluno vê as ativas do treinador" on public.motivational_quotes;
drop policy if exists "frases: treinador cria"                on public.motivational_quotes;
drop policy if exists "frases: treinador altera"              on public.motivational_quotes;
drop policy if exists "frases: treinador apaga"               on public.motivational_quotes;

create policy "frases: treinador vê as suas"
  on public.motivational_quotes for select to authenticated
  using (trainer_id = (select auth.uid()));

create policy "frases: aluno vê as ativas do treinador"
  on public.motivational_quotes for select to authenticated
  using (is_active and trainer_id = private.my_trainer_id() and private.is_active_student());

create policy "frases: treinador cria"
  on public.motivational_quotes for insert to authenticated
  with check (trainer_id = (select auth.uid()) and private.is_trainer());

create policy "frases: treinador altera"
  on public.motivational_quotes for update to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid()));

create policy "frases: treinador apaga"
  on public.motivational_quotes for delete to authenticated
  using (trainer_id = (select auth.uid()));


-- =============================================================================
-- Incorporado da migração 007_treinador_treina.sql
-- =============================================================================
-- Quem pode treinar na ficha p_plan (registrar um treino nela)?
--   aluno ativo dono de uma ficha ativa  OU  treinador ativo, em ficha ativa dele para ele mesmo
create or replace function private.can_train_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workout_plans p
     where p.id = p_plan
       and p.is_active
       and p.student_id = (select auth.uid())
       and (private.is_active_student()
            or (private.is_trainer() and p.trainer_id = (select auth.uid())))
  );
$$;
grant execute on function private.can_train_plan(uuid) to authenticated;

-- Dono do treino registrado (aluno ativo ou treinador ativo, sempre o próprio).
create or replace function private.owns_workout_log(p_log uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (private.is_active_student() or private.is_trainer()) and exists (
    select 1 from public.workout_logs
     where id = p_log and student_id = (select auth.uid())
  );
$$;

-- Fichas: o treinador também pode criar uma ficha para si mesmo.
drop policy if exists "plans: treinador gerencia as de seus alunos" on public.workout_plans;
create policy "plans: treinador gerencia as de seus alunos"
  on public.workout_plans for all to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid())
              and (private.is_my_student(student_id)
                   or (is_template and student_id is null and private.is_trainer())
                   or (student_id = (select auth.uid()) and private.is_trainer())));

-- Treinos realizados: mesmas regras de antes, agora valendo também para o treinador treinando.
drop policy if exists "logs: aluno inicia treino"     on public.workout_logs;
drop policy if exists "logs: aluno atualiza os próprios" on public.workout_logs;
drop policy if exists "logs: aluno apaga os próprios"    on public.workout_logs;

create policy "logs: aluno inicia treino"
  on public.workout_logs for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and private.can_train_plan(private.plan_of_session(session_id))
  );

create policy "logs: aluno atualiza os próprios"
  on public.workout_logs for update to authenticated
  using      (student_id = (select auth.uid()) and (private.is_active_student() or private.is_trainer()))
  with check (student_id = (select auth.uid()));

create policy "logs: aluno apaga os próprios"
  on public.workout_logs for delete to authenticated
  using (student_id = (select auth.uid()) and (private.is_active_student() or private.is_trainer()));

-- Duplicar: p_target_student_id NULL => cria uma ficha MODELO.
-- Destino pode ser um aluno do treinador ou o próprio treinador ("Meus treinos").
create or replace function public.duplicate_workout_plan(
  p_plan_id            uuid,
  p_target_student_id  uuid,
  p_new_name           text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan     public.workout_plans%rowtype;
  v_new_plan uuid;
  v_session  record;
  v_new_sess uuid;
begin
  if not private.can_manage_plan(p_plan_id) then
    raise exception 'Ficha não encontrada ou sem permissão.' using errcode = '42501';
  end if;
  if p_target_student_id is not null
     and not private.is_my_student(p_target_student_id)
     and p_target_student_id is distinct from (select auth.uid()) then
    raise exception 'Aluno de destino não encontrado ou sem permissão.' using errcode = '42501';
  end if;

  select * into v_plan from public.workout_plans where id = p_plan_id;

  insert into public.workout_plans (trainer_id, student_id, name, description, is_active, is_template)
  values (v_plan.trainer_id, p_target_student_id,
          coalesce(nullif(trim(p_new_name), ''), v_plan.name),
          v_plan.description, false, p_target_student_id is null)
  returning id into v_new_plan;

  for v_session in
    select * from public.workout_sessions where plan_id = p_plan_id order by position
  loop
    insert into public.workout_sessions (plan_id, name, description, position)
    values (v_new_plan, v_session.name, v_session.description, v_session.position)
    returning id into v_new_sess;

    insert into public.session_exercises
      (session_id, exercise_id, position, sets, reps_min, reps_max,
       rest_seconds, suggested_load_kg, notes, technique)
    select v_new_sess, exercise_id, position, sets, reps_min, reps_max,
           rest_seconds, suggested_load_kg, notes, technique
      from public.session_exercises
     where session_id = v_session.id;
  end loop;

  return v_new_plan;
end;
$$;

revoke all on function public.duplicate_workout_plan(uuid, uuid, text) from public, anon;
grant execute on function public.duplicate_workout_plan(uuid, uuid, text) to authenticated;


-- =============================================================================
-- Incorporado da migração 008
-- =============================================================================
-- ----------------------------------------------------------------------------- participantes
create table if not exists public.feed_members (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now()
);
comment on table public.feed_members is 'Quem escolheu mostrar os próprios treinos no feed do grupo (trainer_id = grupo).';
create index if not exists idx_feed_members_group on public.feed_members (trainer_id);

-- Grupo do usuário logado: o próprio id (treinador ativo) ou o treinador do aluno ativo.
create or replace function private.feed_group()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_trainer() then (select auth.uid())
    when private.is_active_student() then private.my_trainer_id()
  end;
$$;

-- O grupo e a data de entrada vêm sempre do servidor.
create or replace function private.fill_feed_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.trainer_id := private.feed_group();
  new.joined_at := now();
  return new;
end;
$$;

drop trigger if exists trg_feed_members_fill on public.feed_members;
create trigger trg_feed_members_fill
  before insert on public.feed_members
  for each row execute function private.fill_feed_member();

-- O usuário logado pode ver o feed? (treinador sempre; aluno só se participar)
create or replace function private.can_use_feed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.feed_group() is not null
     and (private.is_trainer()
          or exists (select 1 from public.feed_members m
                      where m.user_id = (select auth.uid()) and m.trainer_id = private.feed_group()));
$$;

-- O treino p_log está no feed que o usuário logado pode ver?
create or replace function private.can_see_feed_log(p_log uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_use_feed() and exists (
    select 1
      from public.workout_logs l
      join public.feed_members m on m.user_id = l.student_id
      join public.profiles p on p.id = l.student_id
     where l.id = p_log
       and l.finished_at is not null
       and l.finished_at >= m.joined_at
       and m.trainer_id = private.feed_group()
       and p.is_active
       -- o dono ainda pertence ao grupo (aluno do treinador, ou o próprio treinador)
       and ((p.role = 'student' and p.trainer_id = m.trainer_id) or (p.role = 'trainer' and p.id = m.trainer_id))
  );
$$;

-- Dono do treino (para o dono poder apagar comentários no próprio treino).
create or replace function private.feed_log_owner(p_log uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select student_id from public.workout_logs where id = p_log;
$$;

grant execute on function private.feed_group(), private.can_use_feed(), private.can_see_feed_log(uuid), private.feed_log_owner(uuid) to authenticated;

-- ----------------------------------------------------------------------------- comentários
create table if not exists public.feed_comments (
  id             uuid primary key default gen_random_uuid(),
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  author_id      uuid not null references public.profiles (id) on delete cascade,
  body           text not null check (char_length(btrim(body)) between 1 and 300),
  created_at     timestamptz not null default now()
);
comment on table public.feed_comments is 'Comentários no feed de treinos (até 300 caracteres).';
create index if not exists idx_feed_comments_log on public.feed_comments (workout_log_id, created_at);

-- ----------------------------------------------------------------------------- curtidas
create table if not exists public.feed_likes (
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (workout_log_id, user_id)
);
comment on table public.feed_likes is 'Curtidas (🔥) no feed de treinos.';

-- ----------------------------------------------------------------------------- permissões
alter table public.feed_members  enable row level security;
alter table public.feed_comments enable row level security;
alter table public.feed_likes    enable row level security;
revoke all on public.feed_members, public.feed_comments, public.feed_likes from anon;
grant select, insert, delete on public.feed_members, public.feed_comments, public.feed_likes to authenticated;
grant all on public.feed_members, public.feed_comments, public.feed_likes to service_role;

drop policy if exists "feed: vê a própria participação"     on public.feed_members;
drop policy if exists "feed: entra no feed"                 on public.feed_members;
drop policy if exists "feed: sai ou treinador remove"       on public.feed_members;
create policy "feed: vê a própria participação"
  on public.feed_members for select to authenticated
  using (user_id = (select auth.uid()) or (private.is_trainer() and trainer_id = (select auth.uid())));
create policy "feed: entra no feed"
  on public.feed_members for insert to authenticated
  with check (user_id = (select auth.uid()) and private.feed_group() is not null);
create policy "feed: sai ou treinador remove"
  on public.feed_members for delete to authenticated
  using (user_id = (select auth.uid()) or (private.is_trainer() and trainer_id = (select auth.uid())));

drop policy if exists "comentários: quem vê o treino lê"   on public.feed_comments;
drop policy if exists "comentários: quem vê o treino cria" on public.feed_comments;
drop policy if exists "comentários: autor, dono ou treinador apaga" on public.feed_comments;
create policy "comentários: quem vê o treino lê"
  on public.feed_comments for select to authenticated
  using (private.can_see_feed_log(workout_log_id));
create policy "comentários: quem vê o treino cria"
  on public.feed_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_see_feed_log(workout_log_id));
create policy "comentários: autor, dono ou treinador apaga"
  on public.feed_comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or (private.can_see_feed_log(workout_log_id)
        and (private.feed_log_owner(workout_log_id) = (select auth.uid()) or private.is_trainer()))
  );

drop policy if exists "curtidas: quem vê o treino lê"  on public.feed_likes;
drop policy if exists "curtidas: quem vê o treino curte" on public.feed_likes;
drop policy if exists "curtidas: tira a própria"       on public.feed_likes;
create policy "curtidas: quem vê o treino lê"
  on public.feed_likes for select to authenticated
  using (private.can_see_feed_log(workout_log_id));
create policy "curtidas: quem vê o treino curte"
  on public.feed_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_see_feed_log(workout_log_id));
create policy "curtidas: tira a própria"
  on public.feed_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------- aviso de comentário
-- Avisa o dono do treino (sem repetir o texto do comentário no aviso).
create or replace function private.notify_feed_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_session text;
  v_author text;
begin
  select l.student_id, l.session_name into v_owner, v_session from public.workout_logs l where l.id = new.workout_log_id;
  if v_owner is null or v_owner = new.author_id then
    return new;
  end if;
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'Alguém') into v_author
    from public.profiles where id = new.author_id;
  insert into public.app_notifications (user_id, kind, title, body, url, dedupe_key)
  values (v_owner, 'feed_comment', v_author || ' comentou no seu treino',
          coalesce(nullif(v_session, ''), 'Treino'), '/aluno/feed#t-' || new.workout_log_id,
          'feed_comment:' || new.id)
  on conflict (user_id, dedupe_key) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_feed_comments_notify on public.feed_comments;
create trigger trg_feed_comments_notify
  after insert on public.feed_comments
  for each row execute function private.notify_feed_comment();

-- ----------------------------------------------------------------------------- leitura do feed
-- Devolve só o que pode aparecer no feed. Nada de dores, observações, esforço ou cargas.
create or replace function public.feed_posts(p_before timestamptz default null, p_limit int default 20)
returns table (
  log_id        uuid,
  author_id     uuid,
  author_name   text,
  session_name  text,
  finished_at   timestamptz,
  duration_min  int,
  exercises     int,
  sets_done     int,
  records       int,
  likes         int,
  liked         boolean,
  comments      int,
  is_mine       boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as uid, private.feed_group() as grp)
  select
    l.id,
    l.student_id,
    p.full_name,
    coalesce(nullif(l.session_name, ''), 'Treino'),
    l.finished_at,
    greatest(0, round(extract(epoch from (l.finished_at - l.started_at)) / 60))::int,
    (select count(distinct coalesce(s.exercise_id::text, s.exercise_name))::int
       from public.set_logs s where s.workout_log_id = l.id and s.completed),
    (select count(*)::int from public.set_logs s where s.workout_log_id = l.id and s.completed),
    (select count(*)::int from (
       select s.exercise_id, max(s.load_kg) as best
         from public.set_logs s
        where s.workout_log_id = l.id and s.completed and s.exercise_id is not null and s.load_kg > 0
        group by s.exercise_id
     ) b
     where b.best > (
       select max(s2.load_kg) from public.set_logs s2
         join public.workout_logs l2 on l2.id = s2.workout_log_id
        where l2.student_id = l.student_id and l2.started_at < l.started_at
          and s2.exercise_id = b.exercise_id and s2.completed
     )),
    (select count(*)::int from public.feed_likes k where k.workout_log_id = l.id),
    exists (select 1 from public.feed_likes k where k.workout_log_id = l.id and k.user_id = me.uid),
    (select count(*)::int from public.feed_comments c where c.workout_log_id = l.id),
    l.student_id = me.uid
  from me
  join public.feed_members m on m.trainer_id = me.grp
  join public.profiles p on p.id = m.user_id and p.is_active
   and ((p.role = 'student' and p.trainer_id = m.trainer_id) or (p.role = 'trainer' and p.id = m.trainer_id))
  join public.workout_logs l on l.student_id = m.user_id
   and l.finished_at is not null and l.finished_at >= m.joined_at
  where private.can_use_feed()
    and (p_before is null or l.finished_at < p_before)
  order by l.finished_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Comentários de um treino do feed, com o primeiro nome do autor.
create or replace function public.feed_comment_list(p_log uuid)
returns table (id uuid, author_id uuid, author_name text, body text, created_at timestamptz, can_delete boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.author_id, p.full_name, c.body, c.created_at,
         c.author_id = (select auth.uid())
           or private.feed_log_owner(c.workout_log_id) = (select auth.uid())
           or private.is_trainer()
    from public.feed_comments c
    join public.profiles p on p.id = c.author_id
   where c.workout_log_id = p_log and private.can_see_feed_log(p_log)
   order by c.created_at;
$$;

revoke all on function public.feed_posts(timestamptz, int), public.feed_comment_list(uuid) from public, anon;
grant execute on function public.feed_posts(timestamptz, int), public.feed_comment_list(uuid) to authenticated;

-- =============================================================================
-- Incorporado da migração 009 (metas e desafios)
-- =============================================================================
-- ----------------------------------------------------------------------------- metas
create table if not exists public.student_goals (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('weekly_workouts', 'exercise_load')),
  target        numeric(6,1) not null,
  exercise_id   uuid references public.exercises (id) on delete set null,
  exercise_name text check (exercise_name is null or char_length(btrim(exercise_name)) between 1 and 80),
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  constraint student_goals_shape check (
    (kind = 'weekly_workouts' and exercise_id is null and exercise_name is null and target between 1 and 7 and target = round(target))
    or (kind = 'exercise_load' and exercise_name is not null and target > 0 and target <= 500)
  )
);
comment on table public.student_goals is 'Metas do aluno: frequência semanal ou carga num exercício.';
create index if not exists idx_student_goals_student on public.student_goals (student_id, created_at);

-- No máximo 4 metas por pessoa (mantém a tela simples).
create or replace function private.limit_student_goals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.student_goals where student_id = new.student_id) >= 4 then
    raise exception 'Limite de 4 metas por pessoa' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists limit_student_goals on public.student_goals;
create trigger limit_student_goals before insert on public.student_goals
  for each row execute function private.limit_student_goals();

alter table public.student_goals enable row level security;
revoke all on public.student_goals from anon;
grant select, insert, update, delete on public.student_goals to authenticated;
grant all on public.student_goals to service_role;

drop policy if exists "metas: dono ou treinador vê"      on public.student_goals;
drop policy if exists "metas: dono ou treinador cria"    on public.student_goals;
drop policy if exists "metas: dono ou treinador altera"  on public.student_goals;
drop policy if exists "metas: dono ou treinador apaga"   on public.student_goals;
create policy "metas: dono ou treinador vê"
  on public.student_goals for select to authenticated
  using (student_id = (select auth.uid()) or private.is_my_student(student_id));
create policy "metas: dono ou treinador cria"
  on public.student_goals for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and ((student_id = (select auth.uid()) and (private.is_active_student() or private.is_trainer()))
         or private.is_my_student(student_id))
  );
create policy "metas: dono ou treinador altera"
  on public.student_goals for update to authenticated
  using (student_id = (select auth.uid()) or private.is_my_student(student_id))
  with check (student_id = (select auth.uid()) or private.is_my_student(student_id));
create policy "metas: dono ou treinador apaga"
  on public.student_goals for delete to authenticated
  using (student_id = (select auth.uid()) or private.is_my_student(student_id));

-- Ninguém troca o dono da meta nem quem criou.
create or replace function private.protect_student_goal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.student_id := old.student_id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;
drop trigger if exists protect_student_goal on public.student_goals;
create trigger protect_student_goal before update on public.student_goals
  for each row execute function private.protect_student_goal();

-- ----------------------------------------------------------------------------- desafios
create table if not exists public.feed_challenges (
  id           uuid primary key default gen_random_uuid(),
  trainer_id   uuid not null references public.profiles (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 3 and 60),
  target       int  not null check (target between 1 and 60),
  starts_on    date not null,
  ends_on      date not null,
  show_ranking boolean not null default true,
  created_at   timestamptz not null default now(),
  constraint feed_challenges_period check (ends_on >= starts_on and ends_on - starts_on <= 92)
);
comment on table public.feed_challenges is 'Desafios da turma do feed: X treinos no período.';
create index if not exists idx_feed_challenges_trainer on public.feed_challenges (trainer_id, ends_on desc);

-- O dono do desafio é sempre quem cria (o treinador).
create or replace function private.fill_feed_challenge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.trainer_id := (select auth.uid());
    new.created_at := now();
  else
    new.trainer_id := old.trainer_id;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
drop trigger if exists fill_feed_challenge on public.feed_challenges;
create trigger fill_feed_challenge before insert or update on public.feed_challenges
  for each row execute function private.fill_feed_challenge();

alter table public.feed_challenges enable row level security;
revoke all on public.feed_challenges from anon;
grant select, insert, update, delete on public.feed_challenges to authenticated;
grant all on public.feed_challenges to service_role;

drop policy if exists "desafios: turma do feed vê"   on public.feed_challenges;
drop policy if exists "desafios: treinador cria"     on public.feed_challenges;
drop policy if exists "desafios: treinador altera"   on public.feed_challenges;
drop policy if exists "desafios: treinador apaga"    on public.feed_challenges;
create policy "desafios: turma do feed vê"
  on public.feed_challenges for select to authenticated
  using (trainer_id = private.feed_group() and private.can_use_feed());
create policy "desafios: treinador cria"
  on public.feed_challenges for insert to authenticated
  with check (private.is_trainer());
create policy "desafios: treinador altera"
  on public.feed_challenges for update to authenticated
  using (private.is_trainer() and trainer_id = (select auth.uid()))
  with check (private.is_trainer() and trainer_id = (select auth.uid()));
create policy "desafios: treinador apaga"
  on public.feed_challenges for delete to authenticated
  using (private.is_trainer() and trainer_id = (select auth.uid()));

-- Placar do desafio: quantos treinos cada participante do feed fez no período.
-- Só nomes e contagens (nada de cargas, observações ou saúde). Com ranking
-- desligado, cada pessoa vê só a própria linha.
create or replace function public.challenge_board(p_challenge uuid)
returns table (user_id uuid, full_name text, workouts int, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.full_name, count(l.id)::int, m.user_id = (select auth.uid())
    from public.feed_challenges c
    join public.feed_members m on m.trainer_id = c.trainer_id
    join public.profiles p on p.id = m.user_id and p.is_active
     and ((p.role = 'student' and p.trainer_id = m.trainer_id) or (p.role = 'trainer' and p.id = m.trainer_id))
    left join public.workout_logs l on l.student_id = m.user_id
     and l.finished_at is not null and l.finished_at >= m.joined_at
     and (l.finished_at at time zone 'America/Sao_Paulo')::date between c.starts_on and c.ends_on
   where c.id = p_challenge
     and c.trainer_id = private.feed_group()
     and private.can_use_feed()
     and (c.show_ranking or m.user_id = (select auth.uid()))
   group by m.user_id, p.full_name
   order by count(l.id) desc, p.full_name
   limit 100;
$$;

revoke all on function public.challenge_board(uuid) from public, anon;
grant execute on function public.challenge_board(uuid) to authenticated;

-- =============================================================================
-- Incorporado da migração 010 (questionários do aluno)
-- =============================================================================

create table if not exists public.student_questionnaires (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.profiles (id) on delete cascade,
  trainer_id   uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('anamnese', 'nova_ficha')),
  -- pendente: aguardando o aluno · respondido: aluno enviou · usado: já virou ficha
  status       text not null default 'pendente' check (status in ('pendente', 'respondido', 'usado')),
  answers      jsonb not null default '{}'::jsonb,
  requested_at timestamptz not null default now(),
  answered_at  timestamptz,
  constraint student_questionnaires_answers_size check (pg_column_size(answers) <= 40000)
);
comment on table public.student_questionnaires is 'Questionário enviado ao aluno (anamnese ou nova ficha). Contém dados sensíveis de saúde.';
comment on column public.student_questionnaires.answers is 'Respostas do aluno: { id_da_pergunta: texto | [opções] }.';

-- No máximo um questionário pendente de cada tipo por aluno.
create unique index if not exists student_questionnaires_one_pending
  on public.student_questionnaires (student_id, kind) where status = 'pendente';
create index if not exists idx_student_questionnaires_student on public.student_questionnaires (student_id, requested_at desc);
create index if not exists idx_student_questionnaires_trainer on public.student_questionnaires (trainer_id, status);

alter table public.student_questionnaires enable row level security;
revoke all on public.student_questionnaires from anon;
grant select, insert, update, delete on public.student_questionnaires to authenticated;
grant all on public.student_questionnaires to service_role;

drop policy if exists "questionarios: dono ou treinador vê"   on public.student_questionnaires;
drop policy if exists "questionarios: treinador cria"         on public.student_questionnaires;
drop policy if exists "questionarios: aluno ou treinador altera" on public.student_questionnaires;
drop policy if exists "questionarios: treinador apaga"        on public.student_questionnaires;
create policy "questionarios: dono ou treinador vê"
  on public.student_questionnaires for select to authenticated
  using (student_id = (select auth.uid()) or private.is_my_student(student_id));
create policy "questionarios: treinador cria"
  on public.student_questionnaires for insert to authenticated
  with check (trainer_id = (select auth.uid()) and private.is_my_student(student_id));
create policy "questionarios: aluno ou treinador altera"
  on public.student_questionnaires for update to authenticated
  using (student_id = (select auth.uid()) or private.is_my_student(student_id))
  with check (student_id = (select auth.uid()) or private.is_my_student(student_id));
create policy "questionarios: treinador apaga"
  on public.student_questionnaires for delete to authenticated
  using (private.is_my_student(student_id));

-- Quem pode mudar o quê:
--  * ninguém troca dono, treinador, tipo nem data do pedido;
--  * o ALUNO só responde enquanto está pendente (vira "respondido" e carimba a data);
--  * o TREINADOR só altera o status (ex.: marcar como "usado") e não mexe nas respostas.
create or replace function private.protect_student_questionnaire()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.student_id   := old.student_id;
  new.trainer_id   := old.trainer_id;
  new.kind         := old.kind;
  new.requested_at := old.requested_at;

  if private.is_my_student(old.student_id) and (select auth.uid()) <> old.student_id then
    new.answers     := old.answers;
    new.answered_at := old.answered_at;
    if new.status = 'pendente' and old.status <> 'pendente' then
      new.status := old.status;
    end if;
  else
    if old.status <> 'pendente' then
      raise exception 'Este questionário já foi respondido' using errcode = 'check_violation';
    end if;
    new.status      := 'respondido';
    new.answered_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists protect_student_questionnaire on public.student_questionnaires;
create trigger protect_student_questionnaire before update on public.student_questionnaires
  for each row execute function private.protect_student_questionnaire();

-- =============================================================================
-- Incorporado da migração 011 (questionário ligado à ficha criada)
-- =============================================================================
alter table public.student_questionnaires
  add column if not exists plan_id uuid references public.workout_plans (id) on delete set null;

create or replace function private.protect_student_questionnaire()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Acesso administrativo (service_role / SQL Editor): sem restrições.
  if (select auth.uid()) is null then
    return new;
  end if;

  new.student_id   := old.student_id;
  new.trainer_id   := old.trainer_id;
  new.kind         := old.kind;
  new.requested_at := old.requested_at;

  if private.is_my_student(old.student_id) and (select auth.uid()) <> old.student_id then
    new.answers     := old.answers;
    new.answered_at := old.answered_at;
    if new.status = 'pendente' and old.status <> 'pendente' then
      new.status := old.status;
    end if;
  else
    if old.status <> 'pendente' then
      raise exception 'Este questionário já foi respondido' using errcode = 'check_violation';
    end if;
    new.status      := 'respondido';
    new.answered_at := now();
    new.plan_id     := old.plan_id;
  end if;
  return new;
end;
$$;

-- =============================================================================
-- Incorporado da migração 012 (link do Claude do treinador)
-- =============================================================================
alter table public.trainer_settings
  add column if not exists claude_url text
  check (claude_url is null or claude_url ~ '^https://claude\.ai/');
comment on column public.trainer_settings.claude_url is 'Link da conversa ou Projeto do Claude onde o treinador monta as fichas (botão "Abrir o Claude").';
