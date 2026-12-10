-- Testes: veículos (abastecimento, odômetro, integração financeira),
-- manutenção e plano preventivo, compras, manutenção residencial e tarefas.
\set ON_ERROR_STOP 1
\set QUIET 1

reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
set role authenticated;
select set_config('t.f1', (select id from public.families where name = 'Casa da Bia')::text, false) \g /dev/null
select set_config('t.acc_a', (select id from public.accounts where name = 'Conta Corrente')::text, false) \g /dev/null
select set_config('t.card', (select id from public.credit_cards where name = 'Nubank')::text, false) \g /dev/null

-- ===== Abastecimentos e integração financeira =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  a uuid := current_setting('t.acc_a')::uuid;
  v uuid; l1 uuid; l2 uuid; l3 uuid; tx record; bal numeric;
begin
  insert into public.vehicles (family_id, nickname, brand, model, fuel_type, acquisition_odometer)
  values (f, 'Onix', 'Chevrolet', 'Onix', 'flex', 50000) returning id into v;
  perform set_config('t.vehicle', v::text, false);
  perform t.eq((select current_odometer from public.vehicles where id = v), 50000.0::numeric(10,1), 'km atual = km de aquisição');

  select balance into bal from public.v_account_balances where id = a;
  insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount, full_tank, account_id, station)
  values (f, v, '2026-05-01 10:00-03', 50000, 'gasoline', 40, 6.25, 250.00, true, a, 'Posto Central') returning id into l1;

  -- 1. histórico  2. km  4. lançamento Veículos > Combustível  5. vínculo  8. conta
  select * into tx from public.transactions where source_type = 'fuel' and source_id = l1;
  perform t.eq(tx.amount, 250.00::numeric(14,2), 'lançamento financeiro criado com o valor');
  perform t.eq(tx.category_id, public.category_by_key(f, 'veiculos.combustivel'), 'categoria Veículos > Combustível');
  perform t.eq(tx.vehicle_id, v, 'lançamento vinculado ao veículo');
  perform t.eq(tx.status, 'paid', 'abastecimento pago');
  perform t.eq((select balance from public.v_account_balances where id = a), bal - 250, 'movimentação na conta');

  insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount, full_tank, card_id)
  values (f, v, '2026-05-10 10:00-03', 50300, 'gasoline', 20, 6.00, 120.00, false, current_setting('t.card')::uuid) returning id into l2;
  insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount, full_tank, account_id)
  values (f, v, '2026-05-20 10:00-03', 50600, 'gasoline', 25, 6.00, 150.00, true, a) returning id into l3;
  perform t.eq((select current_odometer from public.vehicles where id = v), 50600.0::numeric(10,1), 'km atual atualizado');
  perform t.eq((select invoice_id is not null from public.transactions where source_id = l2), true, 'abastecimento no cartão vai para a fatura');

  -- Lançamento retroativo válido (entre 50.300 e 50.600)
  insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount, full_tank, account_id)
  values (f, v, '2026-05-15 10:00-03', 50450, 'ethanol', 10, 4.00, 40.00, false, a);
  -- Retroativo inválido
  perform t.fails(format($q$insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount) values (%L, %L, '2026-05-12 10:00-03', 50700, 'gasoline', 10, 6, 60)$q$, f, v),
                  'maior que um registro posterior', 'odômetro maior que registro posterior');
  perform t.fails(format($q$insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount) values (%L, %L, '2026-05-25 10:00-03', 50500, 'gasoline', 10, 6, 60)$q$, f, v),
                  'menor que um registro anterior', 'odômetro menor que registro anterior');
  perform t.fails(format($q$insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount) values (%L, %L, '2026-04-01 10:00-03', 40000, 'gasoline', 10, 6, 60)$q$, f, v),
                  'aquisição', 'odômetro menor que a aquisição');
  perform t.fails(format($q$insert into public.fuel_logs (family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount) values (%L, %L, '2026-06-01 10:00-03', 51000, 'gasoline', 10, 6, 90)$q$, f, v),
                  'check', 'total incoerente com litros x preço');

  -- Correção: editar valor atualiza o lançamento (sem duplicar)
  update public.fuel_logs set liters = 41, total_amount = 256.25 where id = l1;
  perform t.eq((select amount from public.transactions where source_id = l1), 256.25::numeric(14,2), 'edição atualiza o lançamento');
  perform t.eq((select count(*) from public.transactions where source_type = 'fuel' and vehicle_id = v)::int, 4, 'um lançamento por abastecimento');

  -- O lançamento vinculado não pode ser alterado/excluído pelo financeiro
  perform t.fails(format('delete from public.transactions where source_id = %L', l1), 'registro de origem', 'excluir lançamento vinculado');
  perform t.fails(format('update public.transactions set amount = 1 where source_id = %L', l1), 'registro de origem', 'alterar valor do lançamento vinculado');
  -- Chamada direta da função interna não pode criar lançamentos soltos
  perform t.fails(format($q$select public.sync_linked_transaction(%L, 'fuel', gen_random_uuid(), 'expense', 'x', 10, null, '2026-01-01', null, null, null, 'paid')$q$, f),
                  'origem inválido', 'sincronização sem origem');

  -- Excluir o abastecimento remove o lançamento e recalcula o km
  delete from public.fuel_logs where id = l3;
  perform t.eq((select count(*) from public.transactions where source_id = l3)::int, 0, 'exclusão remove o lançamento');
  perform t.eq((select current_odometer from public.vehicles where id = v), 50450.0::numeric(10,1), 'km recalculado após exclusão');
  insert into public.fuel_logs (id, family_id, vehicle_id, filled_at, odometer, fuel_type, liters, price_per_liter, total_amount, full_tank, account_id)
  values (l3, f, v, '2026-05-20 10:00-03', 50600, 'gasoline', 25, 6.00, 150.00, true, a);

  perform t.eq((public.dashboard_summary(f, '2026-05-01', '2026-05-31') ->> 'vehicles_month')::numeric, 566.25, 'gastos do mês com veículos no dashboard');
end $$;

-- ===== Manutenção e plano preventivo =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  v uuid := current_setting('t.vehicle')::uuid;
  p uuid; m uuid;
begin
  insert into public.maintenance_plans (family_id, vehicle_id, maintenance_type, label, interval_km, interval_months, alert_km_before, last_done_date, last_done_odometer)
  values (f, v, 'oil_change', 'Troca de óleo', 10000, 12, 1000, '2025-06-01', 41000) returning id into p;
  perform t.eq((select next_odometer from public.v_maintenance_plan_status where id = p), 51000.0::numeric, 'próxima troca por km');
  perform t.eq((select next_date from public.v_maintenance_plan_status where id = p), '2026-06-01'::date, 'próxima troca por data');
  -- km atual 50.600 >= 51.000 - 1.000 → próxima; data 01/06/2026 já passou → vencida (o que ocorrer primeiro)
  perform t.eq((select plan_status from public.v_maintenance_plan_status where id = p), 'overdue', 'vence pelo critério que ocorrer primeiro');

  insert into public.vehicle_maintenances (family_id, vehicle_id, service_date, odometer, maintenance_type, description, parts_cost, labor_cost, account_id)
  values (f, v, '2026-05-25', 50650, 'oil_change', 'Troca de óleo 5W30', 180, 70, current_setting('t.acc_a')::uuid) returning id into m;
  perform t.eq((select total_cost from public.vehicle_maintenances where id = m), 250.00::numeric(14,2), 'total = peças + mão de obra');
  perform t.eq((select amount from public.transactions where source_type = 'vehicle_maintenance' and source_id = m), 250.00::numeric(14,2), 'manutenção gera lançamento');
  perform t.eq((select last_done_odometer from public.maintenance_plans where id = p), 50650.0::numeric(10,1), 'plano atualizado pela manutenção');
  perform t.eq((select next_odometer from public.v_maintenance_plan_status where id = p), 60650.0::numeric, 'nova previsão por km');

  -- Despesa veicular (IPVA) pendente → conta a pagar; paga → lançamento pago
  insert into public.vehicle_expenses (family_id, vehicle_id, expense_type, description, amount, expense_date, due_date)
  values (f, v, 'ipva', 'IPVA 2027', 1800, '2027-01-10', '2027-01-20') returning id into m;
  perform t.eq((select status from public.transactions where source_id = m), 'pending', 'IPVA pendente');
  perform t.eq((select category_id from public.transactions where source_id = m), public.category_by_key(f, 'veiculos.documentacao'), 'categoria documentação');
  update public.vehicle_expenses set status = 'paid', paid_date = '2027-01-15', account_id = current_setting('t.acc_a')::uuid where id = m;
  perform t.eq((select status || ':' || paid_date from public.transactions where source_id = m), 'paid:2027-01-15', 'IPVA pago reflete no financeiro');
end $$;

-- ===== Compras =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  l uuid; tx uuid; l2 uuid;
begin
  insert into public.shopping_lists (family_id, name) values (f, 'Mercado da semana') returning id into l;
  insert into public.shopping_items (family_id, list_id, name, quantity, unit, estimated_price, actual_price, checked) values
    (f, l, 'Arroz 5kg', 2, 'un', 25.00, 27.90, true),
    (f, l, 'Leite', 6, 'L', 5.00, null, true),
    (f, l, 'Chocolate', 1, 'un', 10.00, 12.00, false);
  perform t.eq((select count(*) from public.products where family_id = f)::int, 3, 'produtos cadastrados automaticamente');
  tx := public.finalize_shopping_list(l, current_setting('t.acc_a')::uuid, null, '2026-06-05', 'Supermercado X');
  -- 2 x 27,90 + 6 x 5,00 (estimado) = 85,80; item não marcado fica de fora
  perform t.eq((select amount from public.transactions where id = tx), 85.80::numeric(14,2), 'um lançamento com o total');
  perform t.eq((select category_id from public.transactions where id = tx), public.category_by_key(f, 'casa.supermercado'), 'categoria supermercado');
  perform t.fails(format('select public.finalize_shopping_list(%L, null, null)', l), 'já foi finalizada', 'finalizar duas vezes');
  perform t.eq((select count(*) from public.price_history where list_id = l)::int, 1, 'histórico de preços (somente preço efetivo)');
  perform public.reopen_shopping_list(l);
  perform t.eq((select count(*) from public.transactions where source_type = 'shopping' and source_id = l)::int, 0, 'reabrir remove o lançamento');
  l2 := public.duplicate_shopping_list(l, 'Mercado (cópia)');
  perform t.eq((select count(*) from public.shopping_items where list_id = l2 and not checked)::int, 3, 'reutilizar lista');
end $$;

-- ===== Patrimônio e manutenção residencial =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  a uuid; h uuid;
begin
  insert into public.assets (family_id, name, category, purchase_value, warranty_until) values (f, 'Ar-condicionado sala', 'appliance', 2500, public.app_today() + 10) returning id into a;
  insert into public.home_maintenances (family_id, asset_id, maintenance_type, title, service_date, cost, interval_months, account_id)
  values (f, a, 'air_conditioning', 'Limpeza do ar', '2026-06-10', 180, 6, current_setting('t.acc_a')::uuid) returning id into h;
  perform t.eq((select next_date from public.home_maintenances where id = h), '2026-12-10'::date, 'próxima manutenção calculada');
  perform t.eq((select amount || ':' || coalesce(asset_id::text, '') from public.transactions where source_type = 'home_maintenance' and source_id = h), '180.00:' || a, 'manutenção da casa gera lançamento');
  update public.home_maintenances set status = 'canceled' where id = h;
  perform t.eq((select count(*) from public.transactions where source_id = h)::int, 0, 'cancelada remove o lançamento');
end $$;

-- ===== Tarefas recorrentes =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  tk uuid;
begin
  insert into public.tasks (family_id, title, category, due_date, repeat_unit, repeat_count) values (f, 'Regar plantas', 'garden', '2026-06-01', 'week', 1) returning id into tk;
  insert into public.task_items (family_id, task_id, title) values (f, tk, 'Varanda'), (f, tk, 'Quintal');
  update public.tasks set status = 'done' where id = tk;
  perform t.eq((select completed_by from public.tasks where id = tk), auth.uid(), 'conclusão registra quem concluiu');
  perform t.eq((select count(*) from public.tasks where parent_task_id = tk and due_date = '2026-06-08' and status = 'todo')::int, 1, 'próxima ocorrência criada');
  perform t.eq((select count(*) from public.task_items i join public.tasks t2 on t2.id = i.task_id where t2.parent_task_id = tk)::int, 2, 'checklist copiado');
  -- Reabrir e concluir de novo não duplica
  update public.tasks set status = 'todo' where id = tk;
  update public.tasks set status = 'done' where id = tk;
  perform t.eq((select count(*) from public.tasks where parent_task_id = tk)::int, 1, 'sem duplicar ocorrência');
end $$;

-- ===== Notificações =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  tx uuid; n int;
begin
  insert into public.transactions (family_id, kind, description, amount, competence_date, due_date)
  values (f, 'expense', 'Condomínio', 650, public.app_today() - 5, public.app_today() - 2) returning id into tx;
  n := public.refresh_notifications(f);
  perform t.eq((select count(*) from public.notifications where family_id = f and type = 'bill_overdue' and dedupe_key like '%' || tx || '%')::int, 1, 'alerta de conta vencida');
  perform t.eq((select count(*) from public.notifications where family_id = f and type = 'warranty')::int, 1, 'alerta de garantia');
  perform t.eq((select count(*) from public.notifications where family_id = f and type = 'vehicle_maintenance')::int, 0, 'plano em dia após a troca de óleo');
  perform t.eq(public.refresh_notifications(f), 0, 'não duplica alertas');
  update public.transactions set status = 'paid', account_id = current_setting('t.acc_a')::uuid where id = tx;
  perform public.refresh_notifications(f);
  perform t.eq((select count(*) from public.notifications where family_id = f and dedupe_key like '%' || tx || '%')::int, 0, 'alerta some quando a conta é paga');
end $$;

\echo '  ok: veículos, compras, casa, tarefas e notificações'
