\set ON_ERROR_STOP 1
set client_min_messages = warning;
-- Roda depois de feedback-rls.sql (reusa usuários e helpers _expect_*).
delete from public._results;

-- ================================================================ PROFESSOR 1
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_ok('professor cadastra frase (dono preenchido sozinho)',
  $q$insert into motivational_quotes (id, text, author) values ('00000000-0000-0000-0000-000000000101','Disciplina vence a motivação.','Prof Um')$q$);
select _expect_ok('professor cadastra frase inativa',
  $q$insert into motivational_quotes (id, text, is_active) values ('00000000-0000-0000-0000-000000000102','Frase guardada', false)$q$);
select _expect_fail('professor NÃO cadastra frase em nome de outro professor',
  $q$insert into motivational_quotes (text, trainer_id) values ('x x x','00000000-0000-0000-0000-0000000000a2')$q$);
select _expect_fail('NÃO aceita frase vazia', $q$insert into motivational_quotes (text) values ('  ')$q$);
select _expect_fail('NÃO aceita frase com mais de 280 caracteres', $q$insert into motivational_quotes (text) values (repeat('a', 281))$q$);
select _expect_rows('professor vê as próprias frases', 'select * from motivational_quotes', 2);
select _expect_affected('professor edita a própria frase',
  $q$update motivational_quotes set text='Disciplina vence a preguiça.' where id='00000000-0000-0000-0000-000000000101'$q$, 1);
select _expect_ok('professor tenta passar a frase para outro (ignorado pelo gatilho)',
  $q$update motivational_quotes set trainer_id='00000000-0000-0000-0000-0000000000a2' where id='00000000-0000-0000-0000-000000000101'$q$);
select _expect_rows('frase continua do professor 1', $q$select 1 from motivational_quotes where trainer_id='00000000-0000-0000-0000-0000000000a1'$q$, 2);
reset role;

-- ================================================================ ALUNO 1 (do professor 1)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('aluno vê só as frases ATIVAS do próprio professor', 'select * from motivational_quotes', 1);
select _expect_fail('aluno NÃO cadastra frase', $q$insert into motivational_quotes (text) values ('Sou aluno')$q$);
select _expect_affected('aluno NÃO edita frase', $q$update motivational_quotes set text='editada'$q$, 0);
select _expect_affected('aluno NÃO apaga frase', $q$delete from motivational_quotes$q$, 0);
reset role;

-- ================================================================ OUTROS
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2', false);
select _expect_rows('aluno de outro professor NÃO vê as frases', 'select * from motivational_quotes', 0);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a2', false);
select _expect_rows('outro professor NÃO vê as frases', 'select * from motivational_quotes', 0);
select _expect_affected('outro professor NÃO apaga as frases', $q$delete from motivational_quotes$q$, 0);
reset role;
set role anon;
select _expect_fail('visitante sem login NÃO lê frases', 'select * from motivational_quotes');
reset role;

-- aluno inativo não vê (o professor desativa)
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1', false);
select _expect_rows('aluno desativado NÃO vê frases', 'select * from motivational_quotes', 0);
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000b1';

set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1', false);
select _expect_affected('professor apaga a própria frase', $q$delete from motivational_quotes where id='00000000-0000-0000-0000-000000000102'$q$, 1);
reset role;
