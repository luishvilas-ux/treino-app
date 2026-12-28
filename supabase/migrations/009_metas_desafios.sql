-- =============================================================================
-- Migração 009: metas do aluno e desafios da turma
-- -----------------------------------------------------------------------------
-- * student_goals: metas pessoais ("treinar 3× por semana", "60 kg no supino").
--   Quem treina cria e vê as próprias; o treinador vê e cria para os seus alunos.
--   O progresso é calculado no app a partir dos treinos (nada de saúde aqui).
-- * feed_challenges: desafios do treinador para a turma do feed
--   ("Dezembro: 12 treinos"). Só quem participa do feed vê e entra no ranking,
--   e só treinos feitos depois de entrar no feed contam.
-- Idempotente (pode rodar mais de uma vez). Reversão: 009_metas_desafios_down.sql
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
