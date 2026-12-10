-- =============================================================================
-- 004 — Feedback e Evolução do Aluno
-- Não destrutiva: só CRIA tabelas/colunas/funções. Pode rodar de novo.
-- Reversão: 004_feedback_down.sql
--
-- Modelo: cada FICHA (workout_plans) é um ciclo de treinamento, com término
-- em end_date. Um feedback por ficha (plan_feedbacks). A análise do professor
-- fica em tabela separada (feedback_reviews), que o aluno NÃO consegue ler.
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
