-- =============================================================================
-- Migração 010: questionários do aluno (anamnese e "nova ficha")
-- -----------------------------------------------------------------------------
-- * student_questionnaires: o treinador envia um questionário ao aluno
--   (anamnese para aluno novo, ou "nova ficha" na troca de ciclo); o aluno
--   responde pelo app; o treinador usa as respostas para gerar a ficha.
-- * As respostas contêm dados de saúde (lesões, medicamentos): só o próprio
--   aluno e o treinador dele leem. O aluno só responde enquanto está pendente.
-- Idempotente (pode rodar mais de uma vez). Reversão: 010_questionarios_down.sql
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
