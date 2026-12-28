\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- Migração 009: metas e desafios. Roda depois de feed-rls.sql (reusa usuários a1/a2, b1..b4, exercício 701).
delete from public._results;
-- Estado de partida: b1 e b3 no feed do prof 1 (entraram há 10 dias); b4 fora; b2 no feed do prof 2.
delete from public.feed_members where user_id in ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b3');
set session_replication_role = replica;
insert into public.feed_members (user_id, trainer_id, joined_at) values
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1', now() - interval '10 days'),
 ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a1', now() - interval '10 days');
set session_replication_role = origin;
-- Treinos no período (com os da 008): b1 = 4 ou mais (o de 20 dias atrás, antes de entrar no feed, não conta), b3 = 2, b4 = fora do feed.
insert into public.workout_logs (id, student_id, session_name, started_at, finished_at) values
 ('00000000-0000-0000-0000-000000000901','00000000-0000-0000-0000-0000000000b1','A', now() - interval '3 days', now() - interval '3 days' + interval '1 hour'),
 ('00000000-0000-0000-0000-000000000902','00000000-0000-0000-0000-0000000000b1','B', now() - interval '2 days', now() - interval '2 days' + interval '1 hour'),
 ('00000000-0000-0000-0000-000000000903','00000000-0000-0000-0000-0000000000b1','Velho', now() - interval '20 days', now() - interval '20 days' + interval '1 hour'),
 ('00000000-0000-0000-0000-000000000904','00000000-0000-0000-0000-0000000000b3','C', now() - interval '1 day', now() - interval '1 day' + interval '1 hour'),
 ('00000000-0000-0000-0000-000000000905','00000000-0000-0000-0000-0000000000b4','D', now() - interval '1 day', now() - interval '1 day' + interval '1 hour'),
 ('00000000-0000-0000-0000-000000000906','00000000-0000-0000-0000-0000000000b4','E', now() - interval '2 days', now() - interval '2 days' + interval '1 hour'),
 ('00000000-0000-0000-0000-000000000907','00000000-0000-0000-0000-0000000000b4','F', now() - interval '3 days', now() - interval '3 days' + interval '1 hour');

-- ================================================================ METAS: ALUNO 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_ok('aluno cria meta de frequência',
  $q$insert into student_goals (id, student_id, kind, target) values ('00000000-0000-0000-0000-000000000911','00000000-0000-0000-0000-0000000000b1','weekly_workouts',3)$q$);
select _expect_ok('aluno cria meta de carga',
  $q$insert into student_goals (id, student_id, kind, target, exercise_id, exercise_name) values ('00000000-0000-0000-0000-000000000912','00000000-0000-0000-0000-0000000000b1','exercise_load',80,'00000000-0000-0000-0000-000000000701','Agachamento')$q$);
select _expect_rows('quem criou é o próprio aluno', $q$select 1 from student_goals where created_by='00000000-0000-0000-0000-0000000000b1'$q$, 2);
select _expect_fail('NÃO cria meta para outro aluno',
  $q$insert into student_goals (student_id, kind, target) values ('00000000-0000-0000-0000-0000000000b3','weekly_workouts',3)$q$);
select _expect_fail('NÃO aceita frequência acima de 7 por semana',
  $q$insert into student_goals (student_id, kind, target) values ('00000000-0000-0000-0000-0000000000b1','weekly_workouts',8)$q$);
select _expect_fail('NÃO aceita meta de carga sem exercício',
  $q$insert into student_goals (student_id, kind, target) values ('00000000-0000-0000-0000-0000000000b1','exercise_load',60)$q$);
select _expect_fail('NÃO aceita meta de carga zero',
  $q$insert into student_goals (student_id, kind, target, exercise_name) values ('00000000-0000-0000-0000-0000000000b1','exercise_load',0,'Supino')$q$);
select _expect_fail('NÃO forja quem criou',
  $q$insert into student_goals (student_id, kind, target, created_by) values ('00000000-0000-0000-0000-0000000000b1','weekly_workouts',2,'00000000-0000-0000-0000-0000000000a1')$q$);
select _expect_affected('aluno altera a própria meta', $q$update student_goals set target = 4 where id='00000000-0000-0000-0000-000000000911'$q$, 1);
select _expect_affected('troca de dono é ignorada', $q$update student_goals set student_id='00000000-0000-0000-0000-0000000000b3' where id='00000000-0000-0000-0000-000000000911'$q$, 1);
select _expect_rows('meta continua do aluno 1', $q$select 1 from student_goals where id='00000000-0000-0000-0000-000000000911' and student_id='00000000-0000-0000-0000-0000000000b1' and target=4$q$, 1);
select _expect_ok('3ª meta', $q$insert into student_goals (student_id, kind, target, exercise_name) values ('00000000-0000-0000-0000-0000000000b1','exercise_load',40,'Supino')$q$);
select _expect_ok('4ª meta', $q$insert into student_goals (student_id, kind, target, exercise_name) values ('00000000-0000-0000-0000-0000000000b1','exercise_load',20,'Rosca')$q$);
select _expect_fail('NÃO passa de 4 metas', $q$insert into student_goals (student_id, kind, target, exercise_name) values ('00000000-0000-0000-0000-0000000000b1','exercise_load',30,'Remada')$q$);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_rows('colega NÃO vê metas do aluno 1', 'select * from student_goals', 0);
select _expect_affected('colega NÃO altera metas do aluno 1', 'update student_goals set target = 1', 0);
select _expect_affected('colega NÃO apaga metas do aluno 1', 'delete from student_goals', 0);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_rows('treinador vê metas dos seus alunos', $q$select 1 from student_goals where student_id='00000000-0000-0000-0000-0000000000b1'$q$, 4);
select _expect_ok('treinador cria meta para o seu aluno',
  $q$insert into student_goals (student_id, kind, target) values ('00000000-0000-0000-0000-0000000000b3','weekly_workouts',2)$q$);
select _expect_ok('treinador cria meta para si (Meus treinos)',
  $q$insert into student_goals (student_id, kind, target) values ('00000000-0000-0000-0000-0000000000a1','weekly_workouts',3)$q$);
select _expect_affected('treinador apaga meta do seu aluno', $q$delete from student_goals where id='00000000-0000-0000-0000-000000000912'$q$, 1);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('outro treinador NÃO vê metas', $q$select 1 from student_goals where student_id <> '00000000-0000-0000-0000-0000000000a2'$q$, 0);
select _expect_fail('outro treinador NÃO cria meta para aluno alheio',
  $q$insert into student_goals (student_id, kind, target) values ('00000000-0000-0000-0000-0000000000b1','weekly_workouts',2)$q$);
select _expect_affected('outro treinador NÃO apaga', 'delete from student_goals', 0);
reset role;

-- ================================================================ DESAFIOS
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_fail('aluno NÃO cria desafio',
  $q$insert into feed_challenges (title, target, starts_on, ends_on) values ('Meu desafio', 5, current_date, current_date + 10)$q$);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_ok('treinador cria desafio (dono forjado é ignorado)',
  $q$insert into feed_challenges (id, trainer_id, title, target, starts_on, ends_on) values ('00000000-0000-0000-0000-000000000921','00000000-0000-0000-0000-0000000000a2','Dezembro: 12 treinos', 12, current_date - 7, current_date + 7)$q$);
select _expect_rows('desafio é do treinador que criou', $q$select 1 from feed_challenges where id='00000000-0000-0000-0000-000000000921' and trainer_id='00000000-0000-0000-0000-0000000000a1'$q$, 1);
select _expect_fail('NÃO aceita período invertido',
  $q$insert into feed_challenges (title, target, starts_on, ends_on) values ('Errado', 5, current_date, current_date - 1)$q$);
select _expect_fail('NÃO aceita período maior que 3 meses',
  $q$insert into feed_challenges (title, target, starts_on, ends_on) values ('Longo', 5, current_date, current_date + 120)$q$);
select _expect_fail('NÃO aceita meta zero', $q$insert into feed_challenges (title, target, starts_on, ends_on) values ('Zero', 0, current_date, current_date + 5)$q$);
select _expect_rows('treinador vê o placar (só participantes do feed)', $q$select * from challenge_board('00000000-0000-0000-0000-000000000921')$q$, 2);
select _expect_rows('placar conta só treinos depois de entrar no feed', $q$select 1 from challenge_board('00000000-0000-0000-0000-000000000921') where user_id='00000000-0000-0000-0000-0000000000b1' and workouts = (select count(*) from workout_logs where student_id='00000000-0000-0000-0000-0000000000b1' and finished_at > now() - interval '9 days') and workouts >= 4$q$, 1);
select _expect_rows('ordem: quem treinou mais primeiro', $q$select 1 from (select user_id, row_number() over () as rn from challenge_board('00000000-0000-0000-0000-000000000921')) x where rn=1 and user_id='00000000-0000-0000-0000-0000000000b1'$q$, 1);
select _expect_rows('placar só tem nome e contagem', $q$select 1 where pg_get_function_result(to_regproc('public.challenge_board')) = 'TABLE(user_id uuid, full_name text, workouts integer, is_me boolean)'$q$, 1);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_rows('participante do feed vê o desafio', 'select * from feed_challenges', 1);
select _expect_rows('participante vê o ranking da turma', $q$select * from challenge_board('00000000-0000-0000-0000-000000000921')$q$, 2);
select _expect_affected('aluno NÃO altera desafio', $q$update feed_challenges set target = 1$q$, 0);
select _expect_affected('aluno NÃO apaga desafio', 'delete from feed_challenges', 0);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b4', false);
select _expect_rows('quem NÃO participa do feed NÃO vê o desafio', 'select * from feed_challenges', 0);
select _expect_rows('quem NÃO participa do feed NÃO vê o placar', $q$select * from challenge_board('00000000-0000-0000-0000-000000000921')$q$, 0);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_rows('aluno de outro grupo NÃO vê o desafio', 'select * from feed_challenges', 0);
select _expect_rows('aluno de outro grupo NÃO vê o placar', $q$select * from challenge_board('00000000-0000-0000-0000-000000000921')$q$, 0);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('outro treinador NÃO vê o desafio', 'select * from feed_challenges', 0);
select _expect_affected('outro treinador NÃO apaga o desafio', 'delete from feed_challenges', 0);
select _expect_rows('outro treinador NÃO vê o placar', $q$select * from challenge_board('00000000-0000-0000-0000-000000000921')$q$, 0);
reset role;

-- ranking desligado: cada um vê só a própria linha
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_affected('treinador desliga o ranking', $q$update feed_challenges set show_ranking = false where id='00000000-0000-0000-0000-000000000921'$q$, 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_rows('sem ranking: aluno vê só a própria linha', $q$select 1 from challenge_board('00000000-0000-0000-0000-000000000921') where is_me and workouts=2$q$, 1);
select _expect_rows('sem ranking: não vê os colegas', $q$select 1 from challenge_board('00000000-0000-0000-0000-000000000921') where not is_me$q$, 0);
reset role;

-- quem sai do feed deixa de aparecer
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
update feed_challenges set show_ranking = true;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
delete from feed_members where user_id = '00000000-0000-0000-0000-0000000000b1';
select _expect_rows('quem saiu do feed NÃO vê mais o desafio', 'select * from feed_challenges', 0);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_rows('quem saiu some do placar', $q$select 1 from challenge_board('00000000-0000-0000-0000-000000000921') where user_id='00000000-0000-0000-0000-0000000000b1'$q$, 0);
reset role;

set role anon;
select _expect_fail('visitante NÃO lê metas', 'select * from student_goals');
select _expect_fail('visitante NÃO lê desafios', 'select * from feed_challenges');
select _expect_fail('visitante NÃO lê placar', $q$select * from challenge_board('00000000-0000-0000-0000-000000000921')$q$);
reset role;
