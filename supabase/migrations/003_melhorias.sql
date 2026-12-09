-- =============================================================================
-- 003 — Fichas modelo, avaliação física e medidas (com fotos), mensalidades e
--       notificações no celular.
-- Rode UMA vez no SQL Editor do Supabase (pode rodar de novo sem problema).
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
