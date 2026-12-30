-- =============================================================================
-- Migração 011: liga o questionário à ficha criada a partir dele
-- -----------------------------------------------------------------------------
-- * plan_id: ficha gerada com as respostas (o treinador abre direto dela).
-- * O aluno nunca altera plan_id. Idempotente. Reversão: 011_questionario_ficha_down.sql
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
