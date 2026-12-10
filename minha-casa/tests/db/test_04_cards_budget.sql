-- Testes da migração 0008: recorrência no cartão com fatura paga e
-- orçamento x realizado (budget_overview).
\set ON_ERROR_STOP 1
\set QUIET 1

reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d4', 'dora@teste.local', '{"full_name":"Dora"}');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d4', false) \g /dev/null
set role authenticated;
select set_config('t.f4', public.create_family('Casa da Dora', 'Dora')::text, false) \g /dev/null

-- ===== Recorrência no cartão que cairia em fatura já paga =====
do $$
declare
  f uuid := current_setting('t.f4')::uuid;
  a uuid; c uuid; inv uuid; r uuid; n int;
begin
  insert into public.accounts (family_id, name, type, initial_balance) values (f, 'Conta', 'checking', 1000) returning id into a;
  insert into public.credit_cards (family_id, name, credit_limit, closing_day, due_day) values (f, 'Cartão D', 2000, 10, 20) returning id into c;
  insert into public.transactions (family_id, kind, description, amount, card_id, competence_date)
  values (f, 'expense', 'Compra', 40, c, '2026-03-05') returning invoice_id into inv;
  perform public.pay_invoice(inv, a, 40, '2026-03-15');

  insert into public.recurrences (family_id, kind, description, amount, card_id, interval_unit, interval_count, start_date, end_date)
  values (f, 'expense', 'Streaming', 30, c, 'month', 1, '2026-03-05', '2026-05-31') returning id into r;
  n := public.generate_recurrences(f, '2026-05-31');
  perform t.eq(n, 2, 'gera abril e maio e ignora março (fatura paga) sem erro');
  perform t.eq((select count(*) from public.transactions where recurrence_id = r and occurrence_date = '2026-03-05')::int, 0, 'março ignorado');
  perform t.eq(public.invoice_total(inv), 40.00::numeric, 'fatura paga não muda');
  perform t.eq(public.generate_recurrences(f, '2026-05-31'), 0, 'segunda geração não duplica');

  -- Estorno com data dentro da fatura paga vai para a próxima fatura em aberto
  insert into public.transactions (family_id, kind, description, amount, card_id, competence_date)
  values (f, 'refund', 'Estorno compra', 15, c, '2026-03-06');
  perform t.eq(public.invoice_total(inv), 40.00::numeric, 'fatura paga continua igual');
  perform t.eq((select i.reference_month from public.transactions t join public.card_invoices i on i.id = t.invoice_id
                 where t.description = 'Estorno compra'), '2026-04-01'::date, 'estorno caiu na fatura de abril');
  perform t.eq(public.invoice_total((select id from public.card_invoices where card_id = c and reference_month = '2026-04-01')), 15.00::numeric, 'abril: 30 - 15');
  -- Compra comum em fatura paga continua bloqueada
  perform t.fails(format($q$insert into public.transactions (family_id, kind, description, amount, card_id, competence_date) values (%L, 'expense', 'x', 10, %L, '2026-03-06')$q$, f, c),
                  'já foi paga', 'compra em fatura paga continua bloqueada');
end $$;

-- ===== Orçamento x realizado =====
do $$
declare
  f uuid := current_setting('t.f4')::uuid;
  casa uuid := (select id from public.categories where family_id = f and kind = 'expense' and parent_id is null and system_key = 'casa');
  sub uuid := public.category_by_key(f, 'casa.supermercado');
  r record;
begin
  perform t.eq(casa is not null and sub is not null, true, 'categorias casa e casa.supermercado existem');
  insert into public.budgets (family_id, category_id, month, amount) values (f, casa, '2026-06-01', 500);
  insert into public.transactions (family_id, kind, description, amount, category_id, competence_date) values
    (f, 'expense', 'Mercado 1', 300, sub, '2026-06-03'),
    (f, 'expense', 'Mercado 2', 150.50, sub, '2026-06-20'),
    (f, 'refund', 'Estorno', 20, sub, '2026-06-21'),
    (f, 'expense', 'Mercado maio', 80, casa, '2026-05-10'),
    (f, 'expense', 'Fora do mês', 999, sub, '2026-07-01');
  insert into public.transactions (family_id, kind, description, amount, category_id, competence_date, status)
  values (f, 'expense', 'Cancelado', 100, sub, '2026-06-05', 'canceled');

  select * into r from public.budget_overview(f, '2026-06-15') where category_id = casa;
  perform t.eq(r.planned, 500.00::numeric, 'planejado');
  perform t.eq(r.spent, 430.50::numeric, 'realizado inclui subcategorias, desconta estorno e ignora cancelado');
  perform t.eq(r.prev_spent, 80.00::numeric, 'realizado do mês anterior');
  perform t.eq((select category_id from public.budget_overview(f, '2026-06-01') limit 1), casa, 'categorias com orçamento vêm primeiro');
  perform t.eq((select count(*) from public.budget_overview(f, '2026-06-01') where planned is null) > 5, true, 'lista também categorias sem orçamento');

  perform t.eq(public.copy_budgets(f, '2026-06-01', '2026-07-01'), 1, 'copia orçamento para o mês seguinte');
  perform t.eq(public.copy_budgets(f, '2026-06-01', '2026-07-01'), 0, 'cópia não duplica');
end $$;

-- ===== Outra família não enxerga o orçamento =====
reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', false) \g /dev/null
set role authenticated;
do $$
begin
  perform t.eq((select count(*) from public.budget_overview(current_setting('t.f4')::uuid, '2026-06-01'))::int, 0, 'outra família não vê orçamento');
  perform t.fails(format('select public.copy_budgets(%L, %L, %L)', current_setting('t.f4'), '2026-06-01', '2026-08-01'), 'Sem permissão', 'outra família não copia orçamento');
end $$;
reset role;
\echo '  ok: cartões (recorrência x fatura paga) e orçamento'
