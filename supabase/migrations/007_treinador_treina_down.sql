-- Reversão da 007: volta às regras anteriores. Os treinos já registrados pelo
-- treinador continuam guardados (só deixam de poder ser criados/editados).
drop policy if exists "logs: aluno inicia treino"        on public.workout_logs;
drop policy if exists "logs: aluno atualiza os próprios" on public.workout_logs;
drop policy if exists "logs: aluno apaga os próprios"    on public.workout_logs;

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

drop policy if exists "plans: treinador gerencia as de seus alunos" on public.workout_plans;
create policy "plans: treinador gerencia as de seus alunos"
  on public.workout_plans for all to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid())
              and (private.is_my_student(student_id)
                   or (is_template and student_id is null and private.is_trainer())));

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

drop function if exists private.can_train_plan(uuid);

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
