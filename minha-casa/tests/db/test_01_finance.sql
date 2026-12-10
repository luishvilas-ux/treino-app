-- Testes: família, contas, saldos, transferências, cartões, parcelas,
-- pagamento de fatura sem dupla contagem, estornos, recorrências, orçamento.
\set ON_ERROR_STOP 1
\set QUIET 1

reset role;
create schema if not exists t;
grant usage on schema t to authenticated;
create or replace function t.eq(a anyelement, b anyelement, msg text) returns void language plpgsql as $$
begin
  if a is distinct from b then raise exception 'FALHOU: % (esperado %, obtido %)', msg, b, a; end if;
end $$;
-- Executa SQL e exige que dê erro contendo o trecho informado.
create or replace function t.fails(p_sql text, p_contains text, msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(lower(p_contains) in lower(sqlerrm)) = 0 then
      raise exception 'FALHOU: % (erro inesperado: %)', msg, sqlerrm;
    end if;
    return;
  end;
  raise exception 'FALHOU: % (deveria ter dado erro)', msg;
end $$;
grant execute on all functions in schema t to authenticated;

-- Usuários fictícios (somente teste)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@teste.local', '{"full_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bia@teste.local', '{"full_name":"Bia"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'carlos@teste.local', '{"full_name":"Carlos"}');


-- ===== Família =====
reset role; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false) \g /dev/null
set role authenticated;
select set_config('t.f1', public.create_family('Casa da Bia', 'Ana')::text, false) \g /dev/null

do $$
declare f uuid := current_setting('t.f1')::uuid;
begin
  perform t.eq((select count(*) from public.categories where family_id = f and kind = 'income')::int, 10, 'categorias de receita');
  perform t.eq((select count(*) > 50 from public.categories where family_id = f and kind = 'expense'), true, 'categorias de despesa');
  perform t.eq(public.category_by_key(f, 'veiculos.combustivel') is not null, true, 'chave veiculos.combustivel');
  perform t.eq((select role from public.family_members where family_id = f and user_id = auth.uid()), 'admin', 'criador é admin');
  perform t.eq((select active_family_id from public.profiles where id = auth.uid()), f, 'família ativa');
end $$;

-- ===== Contas, receitas, despesas e saldo =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  a uuid; b uuid;
begin
  insert into public.accounts (family_id, name, type, initial_balance) values (f, 'Conta Corrente', 'checking', 1000) returning id into a;
  insert into public.accounts (family_id, name, type, initial_balance) values (f, 'Poupança', 'savings', 0) returning id into b;
  perform set_config('t.acc_a', a::text, false);
  perform set_config('t.acc_b', b::text, false);

  insert into public.transactions (family_id, kind, description, amount, account_id, competence_date, status, paid_date, category_id)
  values (f, 'income', 'Salário', 5000.00, a, '2026-03-05', 'paid', '2026-03-05', public.category_by_key(f, 'receita.salario'));
  insert into public.transactions (family_id, kind, description, amount, account_id, competence_date, status, paid_date, category_id)
  values (f, 'expense', 'Energia', 200.10, a, '2026-03-10', 'paid', '2026-03-10', public.category_by_key(f, 'moradia.energia'));
  -- Pendente não afeta o saldo
  insert into public.transactions (family_id, kind, description, amount, account_id, competence_date, due_date, category_id)
  values (f, 'expense', 'Internet', 99.90, a, '2026-03-15', '2026-03-20', public.category_by_key(f, 'moradia.internet'));

  perform t.eq((select balance from public.v_account_balances where id = a), 5799.90::numeric(14,2), 'saldo após receita e despesa paga');

  -- Transferência: não é receita nem despesa
  insert into public.transfers (family_id, from_account_id, to_account_id, amount, transfer_date) values (f, a, b, 800, '2026-03-11');
  perform t.eq((select balance from public.v_account_balances where id = a), 4999.90::numeric(14,2), 'saldo origem após transferência');
  perform t.eq((select balance from public.v_account_balances where id = b), 800.00::numeric(14,2), 'saldo destino após transferência');
  perform t.eq((public.dashboard_summary(f, '2026-03-01', '2026-03-31') ->> 'income')::numeric, 5000.00, 'transferência não vira receita');
  perform t.eq((public.dashboard_summary(f, '2026-03-01', '2026-03-31') ->> 'expense')::numeric, 300.00, 'despesas do mês (competência)');
  perform t.eq((public.dashboard_summary(f, '2026-03-01', '2026-03-31') ->> 'accounts_total')::numeric, 5799.90, 'saldo total');

  perform t.fails(format($q$insert into public.transfers (family_id, from_account_id, to_account_id, amount) values (%L, %L, %L, 10)$q$, f, a, a), 'diferentes', 'transferência para a mesma conta');
  perform t.fails(format($q$insert into public.transactions (family_id, kind, description, amount, competence_date) values (%L, 'expense', 'x', -5, '2026-03-01')$q$, f), 'check', 'valor negativo');
end $$;

-- ===== Cartão: fatura correta pela data de fechamento =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  c uuid; t1 uuid; t2 uuid;
  v_ref1 date; v_ref2 date; v_due date;
begin
  insert into public.credit_cards (family_id, name, credit_limit, closing_day, due_day) values (f, 'Nubank', 5000, 10, 20) returning id into c;
  perform set_config('t.card', c::text, false);

  insert into public.transactions (family_id, kind, description, amount, card_id, competence_date, category_id)
  values (f, 'expense', 'Mercado', 150.00, c, '2026-04-09', public.category_by_key(f, 'casa.supermercado')) returning id into t1;
  insert into public.transactions (family_id, kind, description, amount, card_id, competence_date, category_id)
  values (f, 'expense', 'Farmácia', 50.00, c, '2026-04-10', public.category_by_key(f, 'saude.farmacia')) returning id into t2;

  select i.reference_month, i.due_date into v_ref1, v_due from public.transactions t join public.card_invoices i on i.id = t.invoice_id where t.id = t1;
  select i.reference_month into v_ref2 from public.transactions t join public.card_invoices i on i.id = t.invoice_id where t.id = t2;
  perform t.eq(v_ref1, '2026-04-01'::date, 'compra antes do fechamento: fatura de abril');
  perform t.eq(v_due, '2026-04-20'::date, 'vencimento dia 20');
  perform t.eq(v_ref2, '2026-05-01'::date, 'compra no dia do fechamento: fatura seguinte');
  perform t.eq((select status from public.transactions where id = t1), 'pending', 'compra no cartão fica pendente até pagar a fatura');

  -- Cartão com vencimento antes do fechamento (fecha 25, vence 5 do mês seguinte)
  insert into public.credit_cards (family_id, name, credit_limit, closing_day, due_day) values (f, 'Itaú', 3000, 25, 5) returning id into c;
  insert into public.transactions (family_id, kind, description, amount, card_id, competence_date)
  values (f, 'expense', 'Loja', 10.00, c, '2026-01-31') returning id into t1;
  select i.closing_date, i.due_date into v_ref1, v_due from public.transactions t join public.card_invoices i on i.id = t.invoice_id where t.id = t1;
  perform t.eq(v_ref1, '2026-02-25'::date, 'fechamento em fevereiro');
  perform t.eq(v_due, '2026-03-05'::date, 'vencimento no mês seguinte ao fechamento');
end $$;

-- ===== Parcelamento =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  c uuid := current_setting('t.card')::uuid;
  g uuid;
begin
  g := public.create_installments(jsonb_build_object(
    'family_id', f, 'description', 'Geladeira', 'amount', 100.00, 'installments', 3,
    'card_id', c, 'competence_date', '2026-04-05', 'category_id', public.category_by_key(f, 'compras.eletronicos')));
  perform t.eq((select sum(amount) from public.transactions where installment_group_id = g), 100.00::numeric, 'soma das parcelas = total');
  perform t.eq((select amount from public.transactions where installment_group_id = g and installment_number = 1), 33.34::numeric(14,2), '1ª parcela leva o arredondamento');
  perform t.eq((select array_agg(i.reference_month order by t.installment_number) from public.transactions t join public.card_invoices i on i.id = t.invoice_id where t.installment_group_id = g),
               array['2026-04-01', '2026-05-01', '2026-06-01']::date[], 'uma parcela em cada fatura');
  perform t.eq((select description from public.transactions where installment_group_id = g and installment_number = 2), 'Geladeira (2/3)', 'descrição da parcela');
  perform set_config('t.group', g::text, false);

  perform t.eq((select limit_used from public.v_card_summary where id = c), 300.00::numeric(14,2), 'limite utilizado inclui parcelas futuras');
end $$;

-- ===== Pagamento de fatura sem dupla contagem =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  c uuid := current_setting('t.card')::uuid;
  a uuid := current_setting('t.acc_a')::uuid;
  inv uuid; bal_before numeric; res jsonb; d jsonb;
begin
  select id into inv from public.card_invoices where card_id = c and reference_month = '2026-04-01';
  perform t.eq(public.invoice_total(inv), 183.34::numeric, 'total da fatura de abril (150 + 33,34)');
  select balance into bal_before from public.v_account_balances where id = a;

  -- Pagamento parcial
  res := public.pay_invoice(inv, a, 100.00, '2026-04-18');
  perform t.eq((res ->> 'settled')::boolean, false, 'pagamento parcial não quita');
  perform t.eq((select status from public.v_invoices where id = inv) <> 'paid', true, 'fatura parcialmente paga');
  -- Restante
  res := public.pay_invoice(inv, a, 83.34, '2026-04-20');
  perform t.eq((res ->> 'settled')::boolean, true, 'fatura quitada');
  perform t.eq((select status from public.v_invoices where id = inv), 'paid', 'situação paga');
  perform t.eq((select count(*) from public.transactions where invoice_id = inv and status = 'paid')::int, 2, 'compras da fatura marcadas como pagas');
  perform t.eq((select balance from public.v_account_balances where id = a), bal_before - 183.34, 'saldo debitado uma única vez');

  d := public.dashboard_summary(f, '2026-04-01', '2026-04-30');
  -- Competência de abril: mercado 150 + parcela 33,34 (a farmácia é de abril mas cai na fatura de maio)
  perform t.eq((d ->> 'expense')::numeric, 233.34, 'competência conta compras do cartão uma vez');
  -- Caixa de abril: somente o pagamento da fatura (183,34), não as compras
  perform t.eq((d ->> 'cash_out')::numeric, 183.34, 'caixa conta só o pagamento da fatura');

  perform t.fails(format('select public.pay_invoice(%L, %L, 10)', inv, a), 'já está paga', 'pagar fatura já paga');
  -- Compra nova com data dentro da fatura paga é bloqueada
  perform t.fails(format($q$insert into public.transactions (family_id, kind, description, amount, card_id, competence_date) values (%L, 'expense', 'x', 10, %L, '2026-04-02')$q$, f, c),
                  'já foi paga', 'lançar em fatura paga');
  perform t.eq((select limit_used from public.v_card_summary where id = c), 116.66::numeric(14,2), 'limite liberado após pagamento');
end $$;

-- ===== Estorno e cancelamento =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  c uuid := current_setting('t.card')::uuid;
  inv uuid; n int;
begin
  select id into inv from public.card_invoices where card_id = c and reference_month = '2026-05-01';
  perform t.eq(public.invoice_total(inv), 83.33::numeric, 'fatura de maio antes do estorno (50 + 33,33)');
  insert into public.transactions (family_id, kind, description, amount, card_id, competence_date)
  values (f, 'refund', 'Estorno farmácia', 50.00, c, '2026-04-15');
  perform t.eq(public.invoice_total(inv), 33.33::numeric, 'estorno reduz a fatura');
  -- Cancelar parcelas restantes (a partir da 3ª)
  n := public.cancel_installments(current_setting('t.group')::uuid, 3);
  perform t.eq(n, 1, 'cancelou a parcela futura');
  perform t.eq(public.invoice_total((select id from public.card_invoices where card_id = c and reference_month = '2026-06-01')), 0::numeric, 'fatura de junho zerada');
end $$;

-- ===== Recorrências =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  r uuid; n1 int; n2 int; tx uuid; r2 uuid;
begin
  insert into public.recurrences (family_id, kind, description, amount, interval_unit, interval_count, start_date, end_date, category_id)
  values (f, 'expense', 'Aluguel', 1500, 'month', 1, '2026-01-31', '2026-06-30', public.category_by_key(f, 'moradia.aluguel')) returning id into r;
  n1 := public.generate_recurrences(f, '2026-12-31');
  n2 := public.generate_recurrences(f, '2026-12-31');
  perform t.eq(n1, 6, 'gera 6 ocorrências (jan a jun)');
  perform t.eq(n2, 0, 'segunda geração não duplica');
  perform t.eq((select occurrence_date from public.transactions where recurrence_id = r order by occurrence_date offset 1 limit 1), '2026-02-28'::date, 'dia 31 vira 28 em fevereiro');
  perform t.eq((select occurrence_date from public.transactions where recurrence_id = r order by occurrence_date offset 2 limit 1), '2026-03-31'::date, 'volta ao dia 31 em março (sem deriva)');

  -- Alterar uma ocorrência individual
  update public.transactions set amount = 1600 where recurrence_id = r and occurrence_date = '2026-03-31';
  -- Excluir uma ocorrência: não volta na próxima geração
  delete from public.transactions where recurrence_id = r and occurrence_date = '2026-04-30';
  perform public.generate_recurrences(f, '2026-12-31');
  perform t.eq((select count(*) from public.transactions where recurrence_id = r)::int, 5, 'ocorrência excluída não é recriada');

  -- Pagar a de janeiro e alterar "esta e as próximas" a partir de maio
  update public.transactions set status = 'paid', paid_date = '2026-01-31', account_id = current_setting('t.acc_a')::uuid
   where recurrence_id = r and occurrence_date = '2026-01-31';
  r2 := public.split_recurrence(r, '2026-05-01', '{"amount": 1700}');
  perform t.eq((select end_date from public.recurrences where id = r), '2026-04-30'::date, 'série antiga encerrada');
  perform t.eq((select array_agg(amount order by occurrence_date) from public.transactions where recurrence_id = r2),
               array[1700, 1700]::numeric(14,2)[], 'novas ocorrências com valor alterado (mai, jun)');
  perform t.eq((select amount from public.transactions where recurrence_id = r and occurrence_date = '2026-03-31'), 1600.00::numeric(14,2), 'ajuste individual preservado');
  perform t.eq((select status from public.transactions where recurrence_id = r and occurrence_date = '2026-01-31'), 'paid', 'ocorrência paga preservada');
end $$;

-- ===== Orçamento =====
do $$
declare
  f uuid := current_setting('t.f1')::uuid;
  cat uuid := public.category_by_key(f, 'moradia');
begin
  insert into public.budgets (family_id, category_id, month, amount) values (f, cat, '2026-03-01', 250);
  -- Energia 200,10 + Internet 99,90 (subcategorias de Moradia) + Aluguel 1600 (março)
  perform t.eq(public.category_spent(f, cat, '2026-03-01'), 1900.00::numeric, 'gasto inclui subcategorias');
  perform t.eq(public.copy_budgets(f, '2026-03-01', '2027-01-01'), 1, 'copia orçamento para o novo ano');
end $$;

-- ===== Auditoria =====
do $$
begin
  perform t.eq((select count(*) > 0 from public.audit_logs where table_name = 'transactions' and user_id = auth.uid()), true, 'auditoria registra autor');
  perform t.eq((select created_by from public.transactions limit 1), auth.uid(), 'created_by preenchido');
end $$;

\echo '  ok: finanças'
