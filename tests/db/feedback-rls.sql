\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- ---------------------------------------------------------------- dados de teste (só neste banco local)
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','t1@teste.local','{"role":"trainer"}','{"full_name":"Prof Um"}'),
 ('00000000-0000-0000-0000-0000000000a2','t2@teste.local','{"role":"trainer"}','{"full_name":"Prof Dois"}');
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000b1','s1@teste.local','{"role":"student","trainer_id":"00000000-0000-0000-0000-0000000000a1"}','{"full_name":"Aluno Um"}'),
 ('00000000-0000-0000-0000-0000000000b2','s2@teste.local','{"role":"student","trainer_id":"00000000-0000-0000-0000-0000000000a2"}','{"full_name":"Aluno Dois"}');
insert into public.workout_plans (id, trainer_id, student_id, name, is_active, end_date) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','Ficha S1',true, current_date + 5),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000b2','Ficha S2',true, current_date + 5),
 ('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','Ficha S1 inativa',false, current_date - 30);

create table public._results (n serial, test text, ok boolean, detail text);
grant all on public._results, public._results_n_seq to authenticated;

create or replace function public._expect_ok(name text, q text) returns void language plpgsql as $$
begin execute q; insert into public._results(test, ok) values (name, true);
exception when others then insert into public._results(test, ok, detail) values (name, false, sqlerrm); end $$;
create or replace function public._expect_fail(name text, q text) returns void language plpgsql as $$
begin execute q; insert into public._results(test, ok, detail) values (name, false, 'deveria ter falhado');
exception when others then insert into public._results(test, ok, detail) values (name, true, sqlerrm); end $$;
create or replace function public._expect_rows(name text, q text, expected int) returns void language plpgsql as $$
declare n int; begin execute 'select count(*) from (' || q || ') x' into n;
insert into public._results(test, ok, detail) values (name, n = expected, format('linhas=%s esperado=%s', n, expected)); end $$;
-- UPDATE sem permissão no RLS não dá erro: afeta 0 linhas. Este helper confere quantas mudaram.
create or replace function public._expect_affected(name text, q text, expected int) returns void language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count;
insert into public._results(test, ok, detail) values (name, n = expected, format('afetadas=%s esperado=%s', n, expected));
exception when others then insert into public._results(test, ok, detail) values (name, expected = 0, 'erro: ' || sqlerrm); end $$;
grant execute on function public._expect_ok(text,text), public._expect_fail(text,text), public._expect_rows(text,text,int), public._expect_affected(text,text,int) to authenticated;

-- ================================================================ ALUNO 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_ok('aluno cria rascunho na própria ficha ativa',
  $q$insert into plan_feedbacks (id, student_id, plan_id, status, satisfaction) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','draft',4)$q$);
select _expect_fail('aluno NÃO cria 2º feedback na mesma ficha (duplicidade)',
  $q$insert into plan_feedbacks (student_id, plan_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1')$q$);
select _expect_fail('aluno NÃO cria feedback na ficha de outro aluno',
  $q$insert into plan_feedbacks (student_id, plan_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c2')$q$);
select _expect_fail('aluno NÃO cria feedback em nome de outro aluno',
  $q$insert into plan_feedbacks (student_id, plan_id) values ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c2')$q$);
select _expect_fail('aluno NÃO cria feedback em ficha inativa',
  $q$insert into plan_feedbacks (student_id, plan_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c3')$q$);
select _expect_rows('aluno vê só o próprio feedback', 'select * from plan_feedbacks', 1);
select _expect_affected('aluno envia (draft → submitted)',
  $q$update plan_feedbacks set status='submitted', has_pain=true, pain_level=6 where id='00000000-0000-0000-0000-0000000000f1'$q$, 1);
select _expect_rows('submitted_at preenchido automaticamente', $q$select 1 from plan_feedbacks where submitted_at is not null$q$, 1);
select _expect_fail('aluno NÃO se marca como analisado',
  $q$update plan_feedbacks set status='analyzed' where id='00000000-0000-0000-0000-0000000000f1'$q$);
select _expect_ok('aluno tenta trocar next_plan_id (ignorado pelo gatilho)',
  $q$update plan_feedbacks set next_plan_id='00000000-0000-0000-0000-0000000000c3' where id='00000000-0000-0000-0000-0000000000f1'$q$);
select _expect_rows('next_plan_id continua vazio', $q$select 1 from plan_feedbacks where next_plan_id is null$q$, 1);
select _expect_affected('aluno NÃO apaga feedback', $q$delete from plan_feedbacks$q$, 0);
select _expect_rows('aluno NÃO lê análises do professor', 'select * from feedback_reviews', 0);
select _expect_fail('aluno NÃO cria análise', $q$insert into feedback_reviews (feedback_id, technical_notes) values ('00000000-0000-0000-0000-0000000000f1','x')$q$);
select _expect_fail('aluno NÃO cria notificação', $q$insert into app_notifications (user_id, kind, title, dedupe_key) values ('00000000-0000-0000-0000-0000000000b1','x','x','x')$q$);
select _expect_affected('aluno NÃO altera configurações do professor', $q$update trainer_settings set feedback_lead_days = 1$q$, 0);
reset role;

-- ================================================================ ALUNO 2 (outro professor)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_rows('aluno 2 NÃO vê feedback do aluno 1', 'select * from plan_feedbacks', 0);
select _expect_affected('aluno 2 NÃO edita feedback do aluno 1', $q$update plan_feedbacks set satisfaction=1$q$, 0);
reset role;

-- ================================================================ PROFESSOR 2 (não é o professor do aluno 1)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('professor 2 NÃO vê feedback do aluno de outro professor', 'select * from plan_feedbacks', 0);
select _expect_fail('professor 2 NÃO cria análise para aluno alheio', $q$insert into feedback_reviews (feedback_id) values ('00000000-0000-0000-0000-0000000000f1')$q$);
select _expect_fail('professor 2 NÃO solicita feedback de aluno alheio',
  $q$insert into plan_feedbacks (student_id, plan_id, status) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c3','requested')$q$);
reset role;

-- ================================================================ PROFESSOR 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_rows('professor 1 vê o feedback do seu aluno', 'select * from plan_feedbacks', 1);
select _expect_ok('professor 1 cria a própria configuração', $q$insert into trainer_settings (trainer_id, feedback_lead_days) values ('00000000-0000-0000-0000-0000000000a1', 10)$q$);
select _expect_fail('professor 1 NÃO cria configuração de outro professor', $q$insert into trainer_settings (trainer_id) values ('00000000-0000-0000-0000-0000000000a2')$q$);
select _expect_ok('professor 1 registra análise', $q$insert into feedback_reviews (feedback_id, technical_notes, status, analyzed_at, analyzed_by) values ('00000000-0000-0000-0000-0000000000f1','Reduzir volume de pernas','done',now(),'00000000-0000-0000-0000-0000000000a1')$q$);
select _expect_affected('professor 1 marca feedback como analisado', $q$update plan_feedbacks set status='analyzed' where id='00000000-0000-0000-0000-0000000000f1'$q$, 1);
select _expect_ok('professor 1 solicita feedback manual (ficha inativa antiga)',
  $q$insert into plan_feedbacks (student_id, plan_id, status, requested_at, requested_by) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c3','requested',now(),'00000000-0000-0000-0000-0000000000a1')$q$);
select _expect_rows('trainer_id preenchido pelo gatilho', $q$select 1 from plan_feedbacks where trainer_id='00000000-0000-0000-0000-0000000000a1'$q$, 2);
reset role;

-- ================================================================ ALUNO 1 depois da análise
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_affected('aluno NÃO edita feedback já analisado', $q$update plan_feedbacks set satisfaction=1 where id='00000000-0000-0000-0000-0000000000f1'$q$, 0);
select _expect_rows('aluno lê configurações do próprio professor', 'select * from trainer_settings', 1);
reset role;

-- ================================================================ notificações
insert into app_notifications (user_id, kind, title, dedupe_key) values ('00000000-0000-0000-0000-0000000000b1','t','Oi','k1');
select _expect_fail('notificação duplicada é bloqueada (mesma chave)', $q$insert into app_notifications (user_id, kind, title, dedupe_key) values ('00000000-0000-0000-0000-0000000000b1','t','Oi','k1')$q$);
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_affected('aluno marca a própria notificação como lida', $q$update app_notifications set read_at=now(), title='hack'$q$, 1);
select _expect_rows('título não foi alterado pelo aluno', $q$select 1 from app_notifications where title='Oi'$q$, 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_rows('aluno 2 NÃO vê notificações do aluno 1', 'select * from app_notifications', 0);
reset role;

-- ================================================================ pedido manual → resposta, reabrir análise, renovação
insert into public.workout_plans (id, trainer_id, student_id, name, is_active, end_date) values
 ('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','Ficha S1 nova',true, current_date + 40);
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_ok('professor pede feedback da ficha nova a qualquer momento',
  $q$insert into plan_feedbacks (id, student_id, plan_id, status, requested_at, requested_by) values ('00000000-0000-0000-0000-0000000000f4','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c4','requested',now(),'00000000-0000-0000-0000-0000000000a1')$q$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_affected('aluno responde o pedido (requested → submitted)',
  $q$update plan_feedbacks set status='submitted', satisfaction=5, requested_by=null where id='00000000-0000-0000-0000-0000000000f4'$q$, 1);
select _expect_rows('requested_by preservado (aluno não apaga)', $q$select 1 from plan_feedbacks where id='00000000-0000-0000-0000-0000000000f4' and requested_by is not null$q$, 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_affected('professor reabre a análise (analyzed → submitted)', $q$update plan_feedbacks set status='submitted' where id='00000000-0000-0000-0000-0000000000f1'$q$, 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_affected('aluno volta a poder editar após reabertura', $q$update plan_feedbacks set satisfaction=3 where id='00000000-0000-0000-0000-0000000000f1'$q$, 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_affected('professor conclui renovação (feedback → nova ficha)',
  $q$update plan_feedbacks set next_plan_id='00000000-0000-0000-0000-0000000000c4', status='used', used_at=now() where id='00000000-0000-0000-0000-0000000000f1'$q$, 1);
select _expect_affected('nova ficha guarda a anterior (previous_plan_id)',
  $q$update workout_plans set previous_plan_id='00000000-0000-0000-0000-0000000000c1' where id='00000000-0000-0000-0000-0000000000c4'$q$, 1);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_affected('aluno NÃO edita feedback já usado na renovação', $q$update plan_feedbacks set satisfaction=1 where id='00000000-0000-0000-0000-0000000000f1'$q$, 0);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_affected('professor 2 NÃO mexe na renovação alheia', $q$update plan_feedbacks set next_plan_id=null where id='00000000-0000-0000-0000-0000000000f1'$q$, 0);
select _expect_rows('professor 2 NÃO vê configurações do professor 1', 'select * from trainer_settings', 0);
reset role;

-- ================================================================ integridade
delete from workout_plans where id='00000000-0000-0000-0000-0000000000c3';
select _expect_rows('apagar ficha mantém o feedback (plan_id vira nulo)', $q$select 1 from plan_feedbacks where plan_id is null and plan_name='Ficha S1 inativa'$q$, 1);

select n, case when ok then 'OK  ' else 'FALHA' end as r, test, coalesce(detail,'') from _results order by n;
select count(*) filter (where ok) as passou, count(*) filter (where not ok) as falhou from _results;
