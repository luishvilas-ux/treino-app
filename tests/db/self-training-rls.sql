\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- Migração 007: o treinador treina pelo app. Roda depois de feedback-rls.sql (reusa usuários e helpers).
delete from public._results;

-- dados de teste (superusuário): exercício do prof 1, sessão na ficha do aluno 1 (c1),
-- sessão numa ficha inativa do aluno 1 e um treino do aluno 1.
insert into public.exercises (id, trainer_id, name, muscle_group) values
 ('00000000-0000-0000-0000-000000000701','00000000-0000-0000-0000-0000000000a1','Agachamento','Pernas');
insert into public.workout_plans (id, trainer_id, student_id, name, is_active) values
 ('00000000-0000-0000-0000-000000000703','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','Ficha antiga do aluno', false);
insert into public.workout_sessions (id, plan_id, name, position) values
 ('00000000-0000-0000-0000-000000000711','00000000-0000-0000-0000-0000000000c1','Treino A aluno',0),
 ('00000000-0000-0000-0000-000000000713','00000000-0000-0000-0000-000000000703','Treino velho',0);
insert into public.session_exercises (id, session_id, exercise_id, sets, reps_min) values
 ('00000000-0000-0000-0000-000000000721','00000000-0000-0000-0000-000000000711','00000000-0000-0000-0000-000000000701',3,10);
insert into public.workout_logs (id, student_id, session_id) values
 ('00000000-0000-0000-0000-000000000731','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000711');

-- ================================================================ PROFESSOR 1 treinando
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_ok('professor cria ficha para si mesmo',
  $q$insert into workout_plans (id, trainer_id, student_id, name) values ('00000000-0000-0000-0000-000000000741','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a1','Meu treino')$q$);
select _expect_ok('professor cria ficha inativa para si mesmo',
  $q$insert into workout_plans (id, trainer_id, student_id, name, is_active) values ('00000000-0000-0000-0000-000000000742','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a1','Meu treino antigo', false)$q$);
select _expect_ok('professor monta sessão na própria ficha',
  $q$insert into workout_sessions (id, plan_id, name) values ('00000000-0000-0000-0000-000000000751','00000000-0000-0000-0000-000000000741','Treino A')$q$);
select _expect_ok('professor monta sessão na ficha inativa',
  $q$insert into workout_sessions (id, plan_id, name) values ('00000000-0000-0000-0000-000000000752','00000000-0000-0000-0000-000000000742','Treino X')$q$);
select _expect_ok('professor coloca exercício na própria sessão',
  $q$insert into session_exercises (id, session_id, exercise_id, sets, reps_min) values ('00000000-0000-0000-0000-000000000761','00000000-0000-0000-0000-000000000751','00000000-0000-0000-0000-000000000701',3,8)$q$);
select _expect_fail('professor NÃO cria ficha para aluno de outro professor',
  $q$insert into workout_plans (trainer_id, student_id, name) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2','x')$q$);
select _expect_fail('professor NÃO cria ficha para outro professor',
  $q$insert into workout_plans (trainer_id, student_id, name) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','x')$q$);
select _expect_fail('professor NÃO cria ficha em nome de outro professor para si',
  $q$insert into workout_plans (trainer_id, student_id, name) values ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a1','x')$q$);

select _expect_ok('professor inicia treino na própria ficha',
  $q$insert into workout_logs (id, student_id, session_id) values ('00000000-0000-0000-0000-000000000771','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000751')$q$);
select _expect_rows('treino do professor ganhou a ficha pelo gatilho',
  $q$select 1 from workout_logs where id='00000000-0000-0000-0000-000000000771' and plan_id='00000000-0000-0000-0000-000000000741' and session_name='Treino A'$q$, 1);
select _expect_ok('professor registra série no próprio treino',
  $q$insert into set_logs (workout_log_id, session_exercise_id, set_number, load_kg, reps_done, completed) values ('00000000-0000-0000-0000-000000000771','00000000-0000-0000-0000-000000000761',1,100,8,true)$q$);
select _expect_affected('professor altera a própria série',
  $q$update set_logs set load_kg = 102.5 where workout_log_id='00000000-0000-0000-0000-000000000771'$q$, 1);
select _expect_affected('professor finaliza o próprio treino',
  $q$update workout_logs set finished_at = now(), perceived_effort = 8 where id='00000000-0000-0000-0000-000000000771'$q$, 1);
select _expect_fail('professor NÃO treina em ficha INATIVA dele',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000752')$q$);
select _expect_fail('professor NÃO registra treino dele na ficha do aluno',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000711')$q$);
select _expect_fail('professor NÃO registra treino em nome do aluno',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000711')$q$);
select _expect_rows('professor continua VENDO o treino do aluno', $q$select 1 from workout_logs where id='00000000-0000-0000-0000-000000000731'$q$, 1);
select _expect_affected('professor NÃO altera o treino do aluno',
  $q$update workout_logs set comment = 'x' where id='00000000-0000-0000-0000-000000000731'$q$, 0);
select _expect_affected('professor NÃO apaga o treino do aluno',
  $q$delete from workout_logs where id='00000000-0000-0000-0000-000000000731'$q$, 0);
select _expect_fail('professor NÃO registra série no treino do aluno',
  $q$insert into set_logs (workout_log_id, session_exercise_id, set_number, completed) values ('00000000-0000-0000-0000-000000000731','00000000-0000-0000-0000-000000000721',1,true)$q$);
reset role;

-- ================================================================ ALUNO 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('aluno NÃO vê a ficha pessoal do professor', $q$select 1 from workout_plans where student_id='00000000-0000-0000-0000-0000000000a1'$q$, 0);
select _expect_rows('aluno NÃO vê os treinos do professor', $q$select 1 from workout_logs where student_id='00000000-0000-0000-0000-0000000000a1'$q$, 0);
select _expect_rows('aluno NÃO vê as séries do professor', $q$select 1 from set_logs where workout_log_id='00000000-0000-0000-0000-000000000771'$q$, 0);
select _expect_fail('aluno NÃO treina na ficha do professor',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000751')$q$);
select _expect_ok('aluno continua iniciando treino na própria ficha ativa',
  $q$insert into workout_logs (id, student_id, session_id) values ('00000000-0000-0000-0000-000000000732','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000711')$q$);
select _expect_ok('aluno continua registrando série',
  $q$insert into set_logs (workout_log_id, session_exercise_id, set_number, completed) values ('00000000-0000-0000-0000-000000000732','00000000-0000-0000-0000-000000000721',1,true)$q$);
select _expect_fail('aluno continua SEM treinar em ficha inativa',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000713')$q$);
select _expect_affected('aluno NÃO altera treino do professor',
  $q$update workout_logs set comment='x' where id='00000000-0000-0000-0000-000000000771'$q$, 0);
reset role;

-- ================================================================ PROFESSOR 2 e visitante
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('outro professor NÃO vê os treinos do professor 1', $q$select 1 from workout_logs where student_id='00000000-0000-0000-0000-0000000000a1'$q$, 0);
select _expect_rows('outro professor NÃO vê a ficha pessoal do professor 1', $q$select 1 from workout_plans where id='00000000-0000-0000-0000-000000000741'$q$, 0);
select _expect_fail('outro professor NÃO treina na ficha do professor 1',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-000000000751')$q$);
reset role;
set role anon;
select _expect_fail('visitante NÃO lê treinos', 'select * from workout_logs');
reset role;

-- aluno desativado continua bloqueado
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_fail('aluno desativado NÃO inicia treino',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000711')$q$);
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000b1';

-- professor desativado também não treina (gatilhos desligados só para preparar o cenário)
set session_replication_role = replica;
update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a1';
set session_replication_role = origin;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_fail('professor desativado NÃO inicia treino',
  $q$insert into workout_logs (student_id, session_id) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000751')$q$);
reset role;
set session_replication_role = replica;
update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000a1';
set session_replication_role = origin;

-- copiar ficha (modelo ou de aluno) para si mesmo
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_ok('professor copia uma ficha para si mesmo',
  $q$select public.duplicate_workout_plan('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','Cópia para mim')$q$);
select _expect_rows('cópia ficou com o professor como aluno (inativa, para revisar)',
  $q$select 1 from workout_plans where name='Cópia para mim' and student_id='00000000-0000-0000-0000-0000000000a1' and not is_active$q$, 1);
select _expect_fail('professor NÃO copia ficha para outro professor',
  $q$select public.duplicate_workout_plan('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a2',null)$q$);
select _expect_fail('professor NÃO copia ficha para aluno alheio',
  $q$select public.duplicate_workout_plan('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b2',null)$q$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_fail('aluno NÃO copia ficha (nem para si)',
  $q$select public.duplicate_workout_plan('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1',null)$q$);
reset role;
