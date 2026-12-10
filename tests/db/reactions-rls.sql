\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- Roda depois de feedback-rls.sql (reusa usuários, fichas e helpers _expect_*).
delete from public._results;
grant insert on public._results to anon; grant usage on sequence public._results_n_seq to anon;
grant execute on function public._expect_fail(text,text) to anon;
insert into public.workout_sessions (id, plan_id, name, position) values
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000c1','A',0),
 ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000c2','A',0);
insert into public.workout_logs (id, student_id, session_id, started_at, finished_at) values
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000d1', now() - interval '1 hour', now()),
 ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000d2', now() - interval '1 hour', now());

-- ================================================================ PROFESSOR 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_ok('professor reage ao treino do próprio aluno',
  $q$insert into workout_reactions (workout_log_id, trainer_id, emoji, message) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1','👏','Mandou bem!')$q$);
select _expect_rows('aluno preenchido pelo gatilho', $q$select 1 from workout_reactions where student_id='00000000-0000-0000-0000-0000000000b1'$q$, 1);
select _expect_fail('professor NÃO reage a treino de aluno de outro professor',
  $q$insert into workout_reactions (workout_log_id, trainer_id, emoji) values ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000a1','👏')$q$);
select _expect_fail('professor NÃO reage em nome de outro professor',
  $q$insert into workout_reactions (workout_log_id, trainer_id, emoji) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a2','👏')$q$);
select _expect_fail('NÃO aceita reação vazia',
  $q$insert into workout_reactions (workout_log_id, trainer_id, emoji, message) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1',null,'  ')$q$);
select _expect_fail('NÃO aceita emoji fora da lista',
  $q$update workout_reactions set emoji='💩' where workout_log_id='00000000-0000-0000-0000-0000000000e1'$q$);
select _expect_fail('NÃO aceita recado com mais de 500 caracteres',
  $q$update workout_reactions set message=repeat('a',501) where workout_log_id='00000000-0000-0000-0000-0000000000e1'$q$);
select _expect_affected('professor edita a própria reação',
  $q$update workout_reactions set emoji='🔥', message='Recorde!' where workout_log_id='00000000-0000-0000-0000-0000000000e1'$q$, 1);
select _expect_ok('professor tenta mover a reação para outro treino (ignorado pelo gatilho)',
  $q$update workout_reactions set workout_log_id='00000000-0000-0000-0000-0000000000e2' where workout_log_id='00000000-0000-0000-0000-0000000000e1'$q$);
select _expect_rows('reação continua no treino original', $q$select 1 from workout_reactions where workout_log_id='00000000-0000-0000-0000-0000000000e1' and student_id='00000000-0000-0000-0000-0000000000b1'$q$, 1);
reset role;

-- ================================================================ ALUNO 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('aluno vê a reação no próprio treino', 'select * from workout_reactions', 1);
select _expect_fail('aluno NÃO cria reação',
  $q$insert into workout_reactions (workout_log_id, trainer_id, emoji) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1','👏')$q$);
select _expect_affected('aluno NÃO altera a reação', $q$update workout_reactions set message='editado pelo aluno'$q$, 0);
select _expect_affected('aluno NÃO apaga a reação', $q$delete from workout_reactions$q$, 0);
reset role;

-- ================================================================ OUTROS
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_rows('aluno 2 NÃO vê reação do aluno 1', 'select * from workout_reactions', 0);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('professor 2 NÃO vê reação do aluno de outro professor', 'select * from workout_reactions', 0);
select _expect_affected('professor 2 NÃO apaga reação de outro professor', $q$delete from workout_reactions$q$, 0);
reset role;
set role anon;
select _expect_fail('visitante sem login NÃO lê reações', 'select * from workout_reactions');
reset role;

-- ================================================================ PROFESSOR 1 apaga; aluno excluído leva a reação junto
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_affected('professor apaga a própria reação', $q$delete from workout_reactions$q$, 1);
reset role;
