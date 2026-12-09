-- =============================================================================
-- 002 — Técnicas de treinamento (bi-set, tri-set, pirâmide, drop-set...)
-- Rode UMA vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
-- =============================================================================

alter table public.session_exercises
  add column if not exists technique text
  check (technique is null or length(technique) <= 40);

comment on column public.session_exercises.technique is
  'Técnica de treinamento (código: biset, triset, drop_set, piramide_crescente...). NULL = série tradicional.';

-- Duplicar ficha passa a copiar a técnica também.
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
