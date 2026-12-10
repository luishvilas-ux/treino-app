-- Testes de segurança: isolamento entre famílias, convites, perfis e
-- permissões, registros privados, último administrador.
\set ON_ERROR_STOP 1
\set QUIET 1

-- ===== Carlos (outra família) =====
reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', false) \g /dev/null
set role authenticated;
select set_config('t.f2', public.create_family('Família do Carlos', 'Carlos')::text, false) \g /dev/null
reset role;
select set_config('t.f1', (select id from public.families where name = 'Casa da Bia')::text, false) \g /dev/null
select set_config('t.acc_a', (select id from public.accounts where name = 'Conta Corrente')::text, false) \g /dev/null
select set_config('t.vehicle', (select id from public.vehicles where nickname = 'Onix')::text, false) \g /dev/null
select set_config('t.inv', (select id from public.card_invoices where paid_at is null limit 1)::text, false) \g /dev/null
set role authenticated;

do $$
declare
  f1 uuid := current_setting('t.f1')::uuid;
  n int;
begin
  perform t.eq((select count(*) from public.transactions where family_id = f1)::int, 0, 'outra família não vê lançamentos');
  perform t.eq((select count(*) from public.accounts where family_id = f1)::int, 0, 'outra família não vê contas');
  perform t.eq((select count(*) from public.families where id = f1)::int, 0, 'outra família não vê a família');
  perform t.eq((select count(*) from public.audit_logs where family_id = f1)::int, 0, 'outra família não vê auditoria');
  perform t.fails(format($q$insert into public.transactions (family_id, kind, description, amount, competence_date) values (%L, 'expense', 'invasão', 1, '2026-01-01')$q$, f1),
                  'row-level security', 'inserir em outra família');
  update public.transactions set amount = 1 where family_id = f1;
  get diagnostics n = row_count;
  perform t.eq(n, 0, 'alterar dados de outra família');
  perform t.fails(format('select public.dashboard_summary(%L, ''2026-01-01'', ''2026-01-31'')', f1), 'permissão', 'dashboard de outra família');
  perform t.fails(format('select public.create_invitation(%L, ''x@y.com'')', f1), 'administradores', 'convidar para outra família');
  perform t.fails(format('select public.pay_invoice(%L, %L, 1)', current_setting('t.inv'), current_setting('t.acc_a')), 'não encontrada', 'pagar fatura de outra família');
  -- Usar a conta da outra família num lançamento da própria família
  perform t.fails(format($q$insert into public.transactions (family_id, kind, description, amount, competence_date, account_id) values (%L, 'expense', 'x', 1, '2026-01-01', %L)$q$, current_setting('t.f2'), current_setting('t.acc_a')),
                  'conta inválida', 'referência cruzada de conta');
  perform t.fails(format($q$insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount) values (%L, %L, now(), 99999, 'gasoline', 1, 1, 1)$q$, current_setting('t.f2'), current_setting('t.vehicle')),
                  'veículo inválido', 'referência cruzada de veículo');
end $$;

-- ===== Convite: Ana convida Bia =====
reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
set role authenticated;
select set_config('t.token', public.create_invitation(current_setting('t.f1')::uuid, 'BIA@teste.local', 'member', 'Bia'), false) \g /dev/null
-- Lançamento privado da Ana
insert into public.transactions (family_id, kind, description, amount, competence_date, visibility)
values (current_setting('t.f1')::uuid, 'expense', 'Presente surpresa', 300, '2026-06-01', 'private');

-- Carlos tenta usar o convite da Bia
reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', false) \g /dev/null
set role authenticated;
do $$ begin
  perform t.fails(format('select public.accept_invitation(%L)', current_setting('t.token')), 'outro e-mail', 'convite usado por outra pessoa');
  perform t.fails('select public.accept_invitation(''token-falso'')', 'inválido', 'token falso');
end $$;

reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', false) \g /dev/null
set role authenticated;
do $$
declare
  f1 uuid := current_setting('t.f1')::uuid;
  n int;
begin
  perform t.eq((public.invitation_info(current_setting('t.token')) ->> 'family'), 'Casa da Bia', 'informações do convite');
  perform t.eq(public.accept_invitation(current_setting('t.token')), f1, 'convite aceito');
  perform t.fails(format('select public.accept_invitation(%L)', current_setting('t.token')), 'já foi usado', 'convite de uso único');
  perform t.eq((select role from public.family_members where family_id = f1 and user_id = auth.uid()), 'member', 'Bia é integrante');
  perform t.eq((select count(*) > 0 from public.transactions where family_id = f1), true, 'integrante vê dados compartilhados');
  perform t.eq((select count(*) from public.transactions where description = 'Presente surpresa')::int, 0, 'integrante não vê registro privado');
  -- Integrante cadastra despesa
  insert into public.transactions (family_id, kind, description, amount, competence_date) values (f1, 'expense', 'Padaria', 18.50, '2026-06-02');
  -- Integrante não altera configurações nem exclui registros de outros
  update public.family_settings set maintenance_alert_km = 1 where family_id = f1;
  get diagnostics n = row_count;
  perform t.eq(n, 0, 'integrante não altera configurações');
  delete from public.transactions where family_id = f1 and description = 'Energia';
  get diagnostics n = row_count;
  perform t.eq(n, 0, 'integrante não exclui lançamento de outro');
  delete from public.transactions where family_id = f1 and description = 'Padaria';
  get diagnostics n = row_count;
  perform t.eq(n, 1, 'integrante exclui o próprio lançamento');
  perform t.fails(format('select public.create_invitation(%L, ''z@z.com'')', f1), 'administradores', 'integrante não convida');
  update public.family_members set role = 'admin' where user_id = auth.uid();
  get diagnostics n = row_count;
  perform t.eq(n, 0, 'integrante não se promove');
  perform t.eq((select count(*) from public.audit_logs)::int, 0, 'integrante não lê auditoria');
end $$;

-- ===== Permissões por módulo =====
reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
set role authenticated;
update public.family_members set permissions = '{"finance": false}' where user_id = '00000000-0000-0000-0000-0000000000b2';

reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', false) \g /dev/null
set role authenticated;
do $$
declare
  f1 uuid := current_setting('t.f1')::uuid;
  l uuid;
begin
  perform t.eq((select count(*) from public.transactions where family_id = f1)::int, 0, 'sem acesso ao financeiro');
  -- Mas pode registrar abastecimento: o lançamento é gerado pela integração
  insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount, full_tank)
  values (f1, current_setting('t.vehicle')::uuid, '2026-06-20 08:00-03', 51200, 'gasoline', 30, 6, 180, true) returning id into l;
  perform set_config('t.bia_fuel', l::text, false);
end $$;

reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
set role authenticated;
do $$
declare f1 uuid := current_setting('t.f1')::uuid;
begin
  perform t.eq((select amount from public.transactions where source_id = current_setting('t.bia_fuel')::uuid), 180.00::numeric(14,2), 'abastecimento da integrante gerou a despesa');
  perform t.eq((select created_by from public.fuel_logs where id = current_setting('t.bia_fuel')::uuid), '00000000-0000-0000-0000-0000000000b2'::uuid, 'autor do registro');
  -- Último administrador não pode ser rebaixado
  perform t.fails(format('update public.family_members set role = ''member'' where family_id = %L and user_id = auth.uid(); set constraints all immediate;', f1),
                  'administrador', 'família sem administrador');
end $$;

-- ===== Anônimo =====
reset role; select set_config('request.jwt.claim.sub', '', false) \g /dev/null
set role authenticated;
do $$ begin
  perform t.eq((select count(*) from public.transactions)::int, 0, 'sem login não vê nada');
  perform t.fails('select public.create_family(''x'', ''y'')', 'logado', 'criar família sem login');
end $$;
reset role;

\echo '  ok: segurança e isolamento'
