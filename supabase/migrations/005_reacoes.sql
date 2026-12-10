-- =============================================================================
-- 005 — Comentário/reação do treinador em um treino concluído
-- Rodar no Supabase: SQL Editor → colar tudo → Run. Pode rodar mais de uma vez.
-- Não altera nem apaga dados existentes. Reversão: 005_reacoes_down.sql.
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
