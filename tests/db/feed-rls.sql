\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- Migração 008: feed de treinos. Roda depois de self-training-rls.sql (reusa usuários, exercício 701 e helpers).
delete from public._results;
-- IDs: b3/b4 = alunos do prof 1; logs 8xx.
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000b3','s3@teste.local','{"role":"student","trainer_id":"00000000-0000-0000-0000-0000000000a1"}','{"full_name":"Bia Três"}'),
 ('00000000-0000-0000-0000-0000000000b4','s4@teste.local','{"role":"student","trainer_id":"00000000-0000-0000-0000-0000000000a1"}','{"full_name":"Caio Quatro"}');
-- Treino ANTIGO do aluno 1 (antes de entrar no feed), com carga de 50 kg.
insert into public.workout_logs (id, student_id, session_name, started_at, finished_at, comment) values
 ('00000000-0000-0000-0000-000000000800','00000000-0000-0000-0000-0000000000b1','Treino antigo', now() - interval '2 days', now() - interval '2 days' + interval '50 minutes', 'antigo');
insert into public.set_logs (workout_log_id, exercise_id, exercise_name, set_number, load_kg, reps_done, completed) values
 ('00000000-0000-0000-0000-000000000800','00000000-0000-0000-0000-000000000701','Agachamento',1,50,10,true);

-- ================================================================ ANTES DE ENTRAR
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('aluno fora do feed NÃO vê nada', 'select * from feed_posts()', 0);
select _expect_ok('aluno 1 entra no feed (tentando mudar de grupo: ignorado)',
  $q$insert into feed_members (user_id, trainer_id, joined_at) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2', now() - interval '10 days')$q$);
select _expect_rows('grupo e data vêm do servidor', $q$select 1 from feed_members where user_id='00000000-0000-0000-0000-0000000000b1' and trainer_id='00000000-0000-0000-0000-0000000000a1' and joined_at > now() - interval '1 minute'$q$, 1);
select _expect_fail('aluno NÃO coloca outro aluno no feed',
  $q$insert into feed_members (user_id) values ('00000000-0000-0000-0000-0000000000b4')$q$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_ok('aluno 3 entra no feed', $q$insert into feed_members (user_id) values ('00000000-0000-0000-0000-0000000000b3')$q$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_ok('aluno de outro professor entra no feed DELE', $q$insert into feed_members (user_id) values ('00000000-0000-0000-0000-0000000000b2')$q$);
reset role;

-- Treinos novos (depois de entrar). L1 tem recorde (60 > 50) e uma observação pessoal.
insert into public.workout_logs (id, student_id, session_name, started_at, finished_at, perceived_effort, comment) values
 ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b1','Treino A', now() - interval '1 hour', now(), 9, 'dor no joelho'),
 ('00000000-0000-0000-0000-000000000803','00000000-0000-0000-0000-0000000000b3','Treino B', now() - interval '1 hour', now(), null, null),
 ('00000000-0000-0000-0000-000000000804','00000000-0000-0000-0000-0000000000b4','Treino C', now() - interval '1 hour', now(), null, null),
 ('00000000-0000-0000-0000-000000000802','00000000-0000-0000-0000-0000000000b2','Treino D', now() - interval '1 hour', now(), null, null),
 ('00000000-0000-0000-0000-000000000805','00000000-0000-0000-0000-0000000000b1','Em andamento', now(), null, null, null);
insert into public.set_logs (workout_log_id, exercise_id, exercise_name, set_number, load_kg, reps_done, completed) values
 ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-000000000701','Agachamento',1,60,8,true),
 ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-000000000701','Agachamento',2,55,8,true),
 ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-000000000701','Agachamento',3,55,8,false);

-- ================================================================ ALUNO 3 (participa)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_rows('vê só os treinos novos de quem participa do seu grupo', 'select * from feed_posts()', 2);
select _expect_rows('NÃO vê treino antigo (antes de entrar)', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000800'$q$, 0);
select _expect_rows('NÃO vê treino de quem não participa', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000804'$q$, 0);
select _expect_rows('NÃO vê treino de outro grupo', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000802'$q$, 0);
select _expect_rows('NÃO vê treino em andamento', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000805'$q$, 0);
select _expect_rows('contagens certas (1 exercício, 2 séries, 1 recorde)', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000801' and exercises=1 and sets_done=2 and records=1 and not is_mine$q$, 1);
select _expect_rows('feed traz só as colunas permitidas (sem observação, esforço, cargas, dores)', $q$select 1 where pg_get_function_result(to_regproc('public.feed_posts')) = 'TABLE(log_id uuid, author_id uuid, author_name text, session_name text, finished_at timestamp with time zone, duration_min integer, exercises integer, sets_done integer, records integer, likes integer, liked boolean, comments integer, is_mine boolean)'$q$, 1);
select _expect_rows('continua SEM acesso direto ao treino do colega', $q$select 1 from workout_logs where student_id='00000000-0000-0000-0000-0000000000b1'$q$, 0);
select _expect_rows('continua SEM acesso às séries do colega', $q$select 1 from set_logs where workout_log_id='00000000-0000-0000-0000-000000000801'$q$, 0);
select _expect_ok('comenta no treino do colega',
  $q$insert into feed_comments (id, workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000811','00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b3','Monstro! 🔥')$q$);
select _expect_ok('comenta de novo',
  $q$insert into feed_comments (id, workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000812','00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b3','Bora!')$q$);
select _expect_fail('NÃO comenta em nome de outra pessoa',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b1','fake')$q$);
select _expect_fail('NÃO comenta em treino de quem não participa',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000804','00000000-0000-0000-0000-0000000000b3','oi')$q$);
select _expect_fail('NÃO comenta em treino de outro grupo',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000802','00000000-0000-0000-0000-0000000000b3','oi')$q$);
select _expect_fail('NÃO comenta em treino antigo',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000800','00000000-0000-0000-0000-0000000000b3','oi')$q$);
select _expect_fail('NÃO aceita comentário vazio',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b3','   ')$q$);
select _expect_fail('NÃO aceita comentário com mais de 300 caracteres',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b3', repeat('a',301))$q$);
select _expect_ok('curte o treino do colega',
  $q$insert into feed_likes (workout_log_id, user_id) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b3')$q$);
select _expect_fail('NÃO curte duas vezes',
  $q$insert into feed_likes (workout_log_id, user_id) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b3')$q$);
select _expect_fail('NÃO curte em nome de outra pessoa',
  $q$insert into feed_likes (workout_log_id, user_id) values ('00000000-0000-0000-0000-000000000803','00000000-0000-0000-0000-0000000000b1')$q$);
select _expect_rows('curtida e comentários contados', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000801' and likes=1 and liked and comments=2$q$, 1);
select _expect_rows('lista de comentários com nome do autor', $q$select 1 from feed_comment_list('00000000-0000-0000-0000-000000000801') where author_name='Bia Três' and can_delete$q$, 2);
reset role;

-- aviso para o dono, sem o texto do comentário
select _expect_rows('dono recebe aviso de comentário (sem o texto)', $q$select 1 from app_notifications where user_id='00000000-0000-0000-0000-0000000000b1' and kind='feed_comment' and title='Bia comentou no seu treino' and body not like '%Monstro%'$q$, 2);

-- ================================================================ ALUNO 1 (dono)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('dono vê o próprio treino marcado como seu', $q$select 1 from feed_posts() where log_id='00000000-0000-0000-0000-000000000801' and is_mine$q$, 1);
select _expect_ok('dono comenta no próprio treino',
  $q$insert into feed_comments (id, workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000813','00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b1','Valeu!')$q$);
select _expect_rows('dono NÃO recebe aviso do próprio comentário', $q$select 1 from app_notifications where dedupe_key='feed_comment:00000000-0000-0000-0000-000000000813'$q$, 0);
select _expect_affected('dono apaga comentário de outra pessoa no próprio treino', $q$delete from feed_comments where id='00000000-0000-0000-0000-000000000811'$q$, 1);
select _expect_affected('dono NÃO tira outra pessoa do feed', $q$delete from feed_members where user_id <> '00000000-0000-0000-0000-0000000000b1'$q$, 0);
select _expect_affected('dono NÃO tira curtida de outra pessoa', $q$delete from feed_likes$q$, 0);
reset role;

-- ================================================================ ALUNO 3 tenta apagar comentário alheio
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_affected('NÃO apaga comentário de outra pessoa em treino alheio', $q$delete from feed_comments where id='00000000-0000-0000-0000-000000000813'$q$, 0);
reset role;

-- ================================================================ ALUNO 4 (não participa)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b4', false);
select _expect_rows('quem não participa NÃO vê o feed', 'select * from feed_posts()', 0);
select _expect_rows('quem não participa NÃO lê comentários', 'select * from feed_comments', 0);
select _expect_rows('quem não participa NÃO lê a lista de comentários', $q$select * from feed_comment_list('00000000-0000-0000-0000-000000000801')$q$, 0);
select _expect_rows('quem não participa NÃO vê curtidas', 'select * from feed_likes', 0);
select _expect_fail('quem não participa NÃO comenta',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b4','oi')$q$);
select _expect_rows('NÃO vê quem participa', 'select * from feed_members', 0);
reset role;

-- ================================================================ OUTRO GRUPO
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_rows('aluno de outro professor vê só o próprio grupo', 'select * from feed_posts()', 1);
select _expect_rows('aluno de outro professor NÃO lê comentários do grupo 1', 'select * from feed_comments', 0);
select _expect_fail('aluno de outro professor NÃO comenta no grupo 1',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-0000000000b2','oi')$q$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('professor 2 vê só o próprio grupo', 'select * from feed_posts()', 1);
select _expect_affected('professor 2 NÃO apaga comentários do grupo 1', $q$delete from feed_comments$q$, 0);
select _expect_affected('professor 2 NÃO tira ninguém do grupo 1', $q$delete from feed_members where trainer_id='00000000-0000-0000-0000-0000000000a1'$q$, 0);
reset role;

-- ================================================================ PROFESSOR 1 (modera)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_rows('professor vê o feed do grupo sem precisar participar', 'select * from feed_posts()', 2);
select _expect_rows('professor vê quem participa', 'select * from feed_members', 2);
select _expect_ok('professor comenta',
  $q$insert into feed_comments (workout_log_id, author_id, body) values ('00000000-0000-0000-0000-000000000803','00000000-0000-0000-0000-0000000000a1','Mandou bem!')$q$);
select _expect_affected('professor apaga comentário de aluno', $q$delete from feed_comments where id='00000000-0000-0000-0000-000000000812'$q$, 1);
select _expect_affected('professor tira aluno do feed', $q$delete from feed_members where user_id='00000000-0000-0000-0000-0000000000b3'$q$, 1);
select _expect_rows('treinos de quem saiu somem do feed', 'select * from feed_posts()', 1);
reset role;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b3', false);
select _expect_rows('quem foi tirado NÃO vê mais o feed', 'select * from feed_posts()', 0);
reset role;

-- aluno desativado some do feed
set session_replication_role = replica; update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000b1'; set session_replication_role = origin;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_rows('aluno desativado some do feed', 'select * from feed_posts()', 0);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('aluno desativado NÃO vê o feed', 'select * from feed_posts()', 0);
reset role;
set session_replication_role = replica; update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000b1'; set session_replication_role = origin;

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_affected('aluno sai do feed', $q$delete from feed_members where user_id='00000000-0000-0000-0000-0000000000b1'$q$, 1);
select _expect_rows('quem saiu NÃO vê mais o feed', 'select * from feed_posts()', 0);
reset role;

-- ================================================================ VISITANTE
set role anon;
select _expect_fail('visitante sem login NÃO lê o feed', 'select * from feed_posts()');
select _expect_fail('visitante sem login NÃO lê comentários', 'select * from feed_comments');
reset role;
