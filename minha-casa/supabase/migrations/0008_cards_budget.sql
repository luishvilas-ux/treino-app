-- =============================================================================
-- 0008 – Cartões e orçamento (telas da Fase 2)
--  * generate_recurrences: ocorrência de recorrência no cartão que cairia numa
--    fatura já paga é ignorada (antes abortava a geração da família inteira).
--  * Estorno no cartão cuja data cai numa fatura já paga vai para a próxima
--    fatura em aberto (é assim que a operadora credita).
--  * budget_overview: orçamento x realizado por categoria-pai num mês.
-- =============================================================================

create or replace function public.generate_recurrences(p_family uuid, p_until date default null)
returns int language plpgsql as $$
declare
  r public.recurrences;
  v_until date := coalesce(p_until, public.month_end((public.app_today() + interval '2 months')::date));
  v_date date;
  v_k int;
  v_created int := 0;
  v_rows int;
begin
  if not public.is_member(p_family) then raise exception 'Sem permissão.'; end if;
  for r in select * from public.recurrences where family_id = p_family and active loop
    v_k := 0;
    loop
      v_date := public.recurrence_step(r.start_date, r.interval_unit, r.interval_count, v_k);
      exit when v_date > v_until or (r.end_date is not null and v_date > r.end_date)
             or (r.max_occurrences is not null and v_k >= r.max_occurrences);
      if not exists (select 1 from public.recurrence_exceptions e where e.recurrence_id = r.id and e.occurrence_date = v_date)
         and not exists (select 1 from public.transactions t where t.recurrence_id = r.id and t.occurrence_date = v_date)
         and not (r.card_id is not null and exists (
               select 1 from public.card_invoices i
                where i.id = public.invoice_for(r.card_id, v_date) and i.paid_at is not null)) then
        insert into public.transactions (
          family_id, kind, description, amount, category_id, account_id, card_id, member_id,
          payment_method, competence_date, due_date, status, is_fixed, is_essential,
          recurrence_id, occurrence_date, notes, visibility, created_by)
        values (
          r.family_id, r.kind, r.description, r.amount, r.category_id, r.account_id, r.card_id,
          r.member_id, r.payment_method, v_date, v_date, 'pending', true, r.is_essential,
          r.id, v_date, r.notes, r.visibility, r.created_by)
        on conflict (recurrence_id, occurrence_date) where recurrence_id is not null do nothing;
        get diagnostics v_rows = row_count;
        v_created := v_created + v_rows;
      end if;
      v_k := v_k + 1;
    end loop;
  end loop;
  return v_created;
end $$;

-- Dispara antes de "before_transaction" (ordem alfabética dos triggers):
-- define a fatura do estorno e o "before_transaction" a respeita no INSERT.
create or replace function public.refund_invoice()
returns trigger language plpgsql as $$
declare
  v_inv public.card_invoices;
  i int := 0;
begin
  if new.kind <> 'refund' or new.card_id is null or new.invoice_id is not null then return new; end if;
  select * into v_inv from public.card_invoices where id = public.invoice_for(new.card_id, new.competence_date);
  while v_inv.paid_at is not null and i < 24 loop
    select * into v_inv from public.card_invoices where id = public.invoice_for(new.card_id, v_inv.closing_date);
    i := i + 1;
  end loop;
  new.invoice_id := v_inv.id;
  return new;
end $$;
create trigger a_refund_invoice before insert on public.transactions
  for each row execute function public.refund_invoice();

-- Orçamento x realizado (competência, líquido de estornos, inclui subcategorias)
-- para todas as categorias-pai de despesa. Respeita RLS (security invoker):
-- lançamentos privados de outros integrantes não entram na soma de quem consulta.
create or replace function public.budget_overview(p_family uuid, p_month date)
returns table (category_id uuid, name text, color text, icon text, planned numeric, spent numeric, prev_spent numeric)
language sql stable as $$
  with m as (select date_trunc('month', p_month)::date as s),
  tx as (
    select coalesce(c.parent_id, c.id) as cat, t.competence_date,
           case when t.kind = 'refund' then -t.amount else t.amount end as v
      from public.transactions t join public.categories c on c.id = t.category_id, m
     where t.family_id = p_family and t.status <> 'canceled' and t.kind in ('expense', 'refund')
       and t.competence_date between (m.s - interval '1 month')::date and public.month_end(m.s))
  select c.id, c.name, c.color, c.icon,
         b.amount,
         coalesce((select sum(v) from tx, m where tx.cat = c.id and tx.competence_date >= m.s), 0)::numeric(14,2),
         coalesce((select sum(v) from tx, m where tx.cat = c.id and tx.competence_date < m.s), 0)::numeric(14,2)
    from public.categories c
    cross join m
    left join public.budgets b on b.category_id = c.id and b.month = m.s
   where c.family_id = p_family and c.kind = 'expense' and c.parent_id is null
     and public.can_access(p_family, 'finance')
     and (not c.archived or b.id is not null)
   order by b.amount is null, c.name
$$;

revoke execute on function public.budget_overview(uuid, date) from public;
grant execute on function public.budget_overview(uuid, date) to authenticated;
