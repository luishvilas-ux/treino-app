-- =============================================================================
-- 0002_finance: categorias, contas, cartões, faturas, lançamentos (receitas e
-- despesas), transferências, pagamentos de fatura, recorrências, orçamentos,
-- metas e contribuições.
--
-- MODELO FINANCEIRO (evita redundância e dupla contabilização):
--   * transactions = fatos econômicos: receitas (income), despesas (expense) e
--     estornos (refund). Uma única tabela para todos os módulos; a origem é
--     indicada por source_type/source_id (ex.: abastecimento, compra).
--   * transfers = movimentação entre contas próprias. NÃO é receita nem despesa.
--   * invoice_payments = pagamento de fatura de cartão. Sai dinheiro da conta,
--     mas NÃO é despesa nova: as despesas já foram lançadas no cartão.
--
--   Regime de competência: soma transactions por competence_date (inclui cartão).
--   Regime de caixa: receitas/despesas pagas em conta (paid_date) + pagamentos
--   de fatura (invoice_payments.paid_date). Compras no cartão não entram no
--   caixa no dia da compra, só quando a fatura é paga.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Categorias (hierarquia de 2 níveis: categoria > subcategoria)
-- -----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  parent_id uuid references public.categories (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  name text not null check (length(trim(name)) between 1 and 60),
  icon text,
  color text,
  -- Chave estável usada pelas integrações (ex.: 'veiculos.combustivel').
  system_key text,
  archived boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, system_key)
);
create index categories_family_idx on public.categories (family_id, kind);
create unique index categories_name_uniq on public.categories (family_id, kind, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

-- Subcategoria precisa ter o mesmo tipo e família da categoria-mãe, e só 2 níveis.
create or replace function public.check_category_parent()
returns trigger language plpgsql as $$
declare p record;
begin
  if new.parent_id is not null then
    select * into p from public.categories where id = new.parent_id;
    if p.family_id <> new.family_id or p.kind <> new.kind then
      raise exception 'Subcategoria deve pertencer à mesma família e tipo da categoria.';
    end if;
    if p.parent_id is not null then
      raise exception 'Somente dois níveis: categoria e subcategoria.';
    end if;
  end if;
  return new;
end $$;
create trigger check_parent before insert or update on public.categories
  for each row execute function public.check_category_parent();

-- Id de categoria pela chave estável.
create or replace function public.category_by_key(p_family uuid, p_key text)
returns uuid language sql stable as $$
  select id from public.categories where family_id = p_family and system_key = p_key
$$;

-- -----------------------------------------------------------------------------
-- Contas (corrente, poupança, carteira digital, dinheiro, investimento)
-- -----------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  type text not null check (type in ('checking', 'savings', 'wallet', 'cash', 'investment')),
  institution text,
  owner_member_id uuid references public.family_members (id) on delete set null,
  initial_balance numeric(14,2) not null default 0,
  initial_balance_date date not null default public.app_today(),
  color text,
  include_in_total boolean not null default true,
  archived boolean not null default false,
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index accounts_family_idx on public.accounts (family_id);

-- -----------------------------------------------------------------------------
-- Cartões de crédito e faturas
-- -----------------------------------------------------------------------------
create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  institution text,
  holder_member_id uuid references public.family_members (id) on delete set null,
  credit_limit numeric(14,2) not null default 0 check (credit_limit >= 0),
  closing_day int not null check (closing_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  default_account_id uuid references public.accounts (id) on delete set null,
  color text,
  archived boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index credit_cards_family_idx on public.credit_cards (family_id);

-- Uma fatura por cartão e mês de referência (= mês do vencimento).
create table public.card_invoices (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  card_id uuid not null references public.credit_cards (id) on delete cascade,
  reference_month date not null check (extract(day from reference_month) = 1),
  closing_date date not null,
  due_date date not null,
  paid_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (card_id, reference_month),
  check (due_date >= closing_date)
);
create index card_invoices_family_idx on public.card_invoices (family_id, due_date);

-- Calcula (e cria, se preciso) a fatura em que cai uma compra feita em p_date.
-- Regra: compras a partir do dia de fechamento entram na fatura seguinte.
-- O vencimento é no mesmo mês do fechamento se due_day > closing_day; senão,
-- no mês seguinte.
create or replace function public.invoice_for(p_card uuid, p_date date)
returns uuid language plpgsql as $$
declare
  c public.credit_cards;
  v_close date;
  v_due date;
  v_ref date;
  v_id uuid;
begin
  select * into c from public.credit_cards where id = p_card;
  if not found or not public.is_member(c.family_id) then raise exception 'Cartão não encontrado.'; end if;
  v_close := public.safe_make_date(extract(year from p_date)::int, extract(month from p_date)::int, c.closing_day);
  if p_date >= v_close then
    v_close := public.safe_make_date(extract(year from p_date + interval '1 month')::int,
                                     extract(month from p_date + interval '1 month')::int, c.closing_day);
  end if;
  if c.due_day > c.closing_day then
    v_due := public.safe_make_date(extract(year from v_close)::int, extract(month from v_close)::int, c.due_day);
  else
    v_due := public.safe_make_date(extract(year from v_close + interval '1 month')::int,
                                   extract(month from v_close + interval '1 month')::int, c.due_day);
  end if;
  v_ref := date_trunc('month', v_due)::date;

  insert into public.card_invoices (family_id, card_id, reference_month, closing_date, due_date)
  values (c.family_id, c.id, v_ref, v_close, v_due)
  on conflict (card_id, reference_month) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.card_invoices where card_id = c.id and reference_month = v_ref;
  end if;
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- Recorrências (modelo de lançamento que gera ocorrências futuras)
-- -----------------------------------------------------------------------------
create table public.recurrences (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  description text not null check (length(trim(description)) between 1 and 120),
  amount numeric(14,2) not null check (amount > 0),
  category_id uuid references public.categories (id) on delete set null,
  account_id uuid references public.accounts (id) on delete set null,
  card_id uuid references public.credit_cards (id) on delete set null,
  member_id uuid references public.family_members (id) on delete set null,
  payment_method text,
  is_essential boolean not null default true,
  -- semanal = (week,1); mensal = (month,1); trimestral = (month,3);
  -- semestral = (month,6); anual = (year,1); personalizada = qualquer combinação.
  interval_unit text not null check (interval_unit in ('day', 'week', 'month', 'year')),
  interval_count int not null default 1 check (interval_count between 1 and 365),
  start_date date not null,
  end_date date,
  max_occurrences int check (max_occurrences > 0),
  active boolean not null default true,
  notes text,
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (account_id is null or card_id is null)
);
create index recurrences_family_idx on public.recurrences (family_id) where active;

-- Ocorrências excluídas pelo usuário (não devem ser geradas de novo).
create table public.recurrence_exceptions (
  recurrence_id uuid not null references public.recurrences (id) on delete cascade,
  occurrence_date date not null,
  primary key (recurrence_id, occurrence_date)
);

-- -----------------------------------------------------------------------------
-- Lançamentos (receitas, despesas e estornos de TODOS os módulos)
-- -----------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'refund')),
  description text not null check (length(trim(description)) between 1 and 120),
  amount numeric(14,2) not null check (amount > 0),
  category_id uuid references public.categories (id) on delete set null,
  -- Onde o dinheiro entrou/saiu: conta OU cartão (nunca os dois).
  account_id uuid references public.accounts (id) on delete restrict,
  card_id uuid references public.credit_cards (id) on delete restrict,
  invoice_id uuid references public.card_invoices (id) on delete restrict,
  member_id uuid references public.family_members (id) on delete set null,
  payment_method text check (payment_method in
    ('pix', 'debit', 'credit', 'cash', 'boleto', 'transfer', 'auto_debit', 'other')),
  launch_date date not null default public.app_today(),
  competence_date date not null,
  due_date date,
  paid_date date,
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled')),
  is_fixed boolean not null default false,
  is_essential boolean not null default true,
  -- Parcelamento: mesmo installment_group_id em todas as parcelas.
  installment_group_id uuid,
  installment_number int,
  installment_total int,
  -- Recorrência: ocorrência gerada de uma recorrência.
  recurrence_id uuid references public.recurrences (id) on delete set null,
  occurrence_date date,
  -- Origem: integração com outros módulos (impede duplicidade).
  source_type text not null default 'manual' check (source_type in
    ('manual', 'fuel', 'vehicle_maintenance', 'vehicle_expense', 'shopping',
     'home_maintenance', 'asset', 'import')),
  source_id uuid,
  vehicle_id uuid,
  asset_id uuid,
  -- Estorno: aponta para a despesa original (opcional).
  refund_of uuid references public.transactions (id) on delete set null,
  notes text,
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (account_id is null or card_id is null),
  check (card_id is not null or invoice_id is null),
  check (kind <> 'income' or card_id is null),
  check (status <> 'paid' or paid_date is not null),
  check ((installment_group_id is null) = (installment_number is null)),
  check (installment_number is null or (installment_number between 1 and installment_total and installment_total between 1 and 420)),
  check (source_type in ('manual', 'import') or source_id is not null),
  check (source_type <> 'manual' or source_id is null)
);
create index transactions_family_comp_idx on public.transactions (family_id, competence_date);
create index transactions_family_due_idx on public.transactions (family_id, due_date) where status = 'pending';
create index transactions_paid_idx on public.transactions (family_id, paid_date) where status = 'paid';
create index transactions_account_idx on public.transactions (account_id) where account_id is not null;
create index transactions_invoice_idx on public.transactions (invoice_id) where invoice_id is not null;
create index transactions_category_idx on public.transactions (category_id);
create index transactions_group_idx on public.transactions (installment_group_id) where installment_group_id is not null;
create index transactions_vehicle_idx on public.transactions (vehicle_id) where vehicle_id is not null;
-- Um único lançamento financeiro por registro de origem (anti-duplicidade).
create unique index transactions_source_uniq on public.transactions (source_type, source_id) where source_id is not null;
-- Uma ocorrência por data em cada recorrência (anti-duplicidade).
create unique index transactions_occurrence_uniq on public.transactions (recurrence_id, occurrence_date) where recurrence_id is not null;

-- Regras antes de gravar um lançamento.
create or replace function public.before_transaction()
returns trigger language plpgsql as $$
declare v_inv public.card_invoices;
begin
  -- Coerência família x conta/cartão/categoria.
  if new.account_id is not null and not exists (select 1 from public.accounts a where a.id = new.account_id and a.family_id = new.family_id) then
    raise exception 'Conta inválida para esta família.';
  end if;
  if new.card_id is not null and not exists (select 1 from public.credit_cards c where c.id = new.card_id and c.family_id = new.family_id) then
    raise exception 'Cartão inválido para esta família.';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.family_id = new.family_id
      and c.kind = case when new.kind = 'income' then 'income' else 'expense' end) then
    raise exception 'Categoria inválida para este lançamento.';
  end if;

  if new.card_id is null then
    new.invoice_id := null;
  else
    -- Compra no cartão: a fatura é definida pela data da compra (competência).
    if tg_op = 'INSERT' and new.invoice_id is null
       or tg_op = 'UPDATE' and (new.card_id is distinct from old.card_id
                                or (new.competence_date is distinct from old.competence_date and new.invoice_id is not distinct from old.invoice_id)) then
      new.invoice_id := public.invoice_for(new.card_id, new.competence_date);
    end if;
    select * into v_inv from public.card_invoices where id = new.invoice_id;
    if v_inv.card_id <> new.card_id then
      raise exception 'Fatura não pertence ao cartão informado.';
    end if;
    -- Não se altera fatura já paga.
    if v_inv.paid_at is not null and (tg_op = 'INSERT' or new.amount <> old.amount or new.invoice_id is distinct from old.invoice_id or new.status is distinct from old.status and new.status = 'canceled') then
      if coalesce(current_setting('app.invoice_settle', true), '') <> 'on' then
        raise exception 'A fatura de % deste cartão já foi paga. Lance como estorno ou em outra fatura.', to_char(v_inv.reference_month, 'MM/YYYY');
      end if;
    end if;
    new.due_date := v_inv.due_date;
    new.payment_method := coalesce(new.payment_method, 'credit');
    -- Lançamento de cartão fica "pago" quando a fatura é quitada.
    if new.status <> 'canceled' then
      new.status := case when v_inv.paid_at is not null then 'paid' else 'pending' end;
      new.paid_date := v_inv.paid_at;
    end if;
  end if;

  if new.status = 'paid' and new.paid_date is null then
    new.paid_date := public.app_today();
  end if;
  if new.status <> 'paid' and new.card_id is null then
    new.paid_date := null;
  end if;
  if new.due_date is null then
    new.due_date := new.competence_date;
  end if;
  return new;
end $$;
create trigger before_transaction before insert or update on public.transactions
  for each row execute function public.before_transaction();
create trigger stamp before insert or update on public.transactions for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.transactions for each row execute function public.audit_row();

-- Lançamentos gerados por outros módulos só podem ser alterados/excluídos
-- pelo módulo de origem (garante consistência entre os módulos).
create or replace function public.guard_linked_transaction()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.linked_sync', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' and old.source_type not in ('manual', 'import') then
    raise exception 'Este lançamento foi gerado por outro módulo (%). Exclua-o pelo registro de origem.', old.source_type;
  end if;
  if tg_op = 'UPDATE' and old.source_type not in ('manual', 'import') and (
       new.amount <> old.amount or new.source_id is distinct from old.source_id
       or new.source_type <> old.source_type or new.vehicle_id is distinct from old.vehicle_id
       or new.family_id <> old.family_id) then
    raise exception 'Este lançamento foi gerado por outro módulo (%). Altere-o pelo registro de origem.', old.source_type;
  end if;
  return coalesce(new, old);
end $$;
create trigger guard_linked before update or delete on public.transactions
  for each row execute function public.guard_linked_transaction();

-- Ao excluir uma ocorrência de recorrência, registra a exceção para não recriá-la.
create or replace function public.remember_recurrence_exception()
returns trigger language plpgsql as $$
begin
  if old.recurrence_id is not null and old.occurrence_date is not null then
    insert into public.recurrence_exceptions values (old.recurrence_id, old.occurrence_date)
    on conflict do nothing;
  end if;
  return old;
end $$;
create trigger remember_exception after delete on public.transactions
  for each row execute function public.remember_recurrence_exception();


-- Verifica o registro de origem de um lançamento vinculado.
--   p_must_exist = true : a origem existe, é da família p_family e o usuário é integrante.
--   p_must_exist = false: a origem não existe mais (exclusão em andamento).
create or replace function public.linked_source_ok(p_type text, p_id uuid, p_family uuid, p_must_exist boolean)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_family uuid; v_tbl text;
begin
  v_tbl := case p_type
    when 'fuel' then 'fuel_logs' when 'vehicle_maintenance' then 'vehicle_maintenances'
    when 'vehicle_expense' then 'vehicle_expenses' when 'shopping' then 'shopping_lists'
    when 'home_maintenance' then 'home_maintenances' when 'asset' then 'assets' end;
  if v_tbl is null then return false; end if;
  execute format('select family_id from public.%I where id = $1', v_tbl) into v_family using p_id;
  if p_must_exist then
    return v_family is not null and v_family = p_family and public.is_member(p_family);
  end if;
  return v_family is null;
end $$;

-- Cria/atualiza/remove o lançamento financeiro vinculado a um registro de outro
-- módulo. Chamado por triggers dos módulos (mesma transação do banco).
create or replace function public.sync_linked_transaction(
  p_family uuid, p_source_type text, p_source_id uuid, p_kind text,
  p_description text, p_amount numeric, p_category uuid, p_date date,
  p_account uuid, p_card uuid, p_payment_method text, p_status text,
  p_due date default null, p_paid date default null,
  p_vehicle uuid default null, p_asset uuid default null, p_member uuid default null,
  p_notes text default null
) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  -- Proteção: só sincroniza se o registro de origem existir e for da família
  -- de quem está logado (a função roda como SECURITY DEFINER).
  if not public.linked_source_ok(p_source_type, p_source_id, p_family, true) then
    raise exception 'Registro de origem inválido.';
  end if;
  perform set_config('app.linked_sync', 'on', true);
  if p_amount is null or p_amount <= 0 or p_status = 'canceled' then
    delete from public.transactions where source_type = p_source_type and source_id = p_source_id;
    perform set_config('app.linked_sync', 'off', true);
    return null;
  end if;
  insert into public.transactions as t (
    family_id, kind, description, amount, category_id, account_id, card_id,
    payment_method, competence_date, due_date, paid_date, status, source_type, source_id,
    vehicle_id, asset_id, member_id, notes)
  values (
    p_family, p_kind, left(p_description, 120), p_amount, p_category, p_account, p_card,
    p_payment_method, p_date, coalesce(p_due, p_date),
    case when p_status = 'paid' then coalesce(p_paid, p_date) end,
    p_status, p_source_type, p_source_id, p_vehicle, p_asset, p_member, p_notes)
  on conflict (source_type, source_id) where source_id is not null do update set
    description = excluded.description, amount = excluded.amount,
    category_id = excluded.category_id, account_id = excluded.account_id,
    card_id = excluded.card_id, payment_method = excluded.payment_method,
    competence_date = excluded.competence_date, due_date = excluded.due_date,
    paid_date = excluded.paid_date, status = excluded.status,
    vehicle_id = excluded.vehicle_id, asset_id = excluded.asset_id,
    member_id = excluded.member_id, notes = excluded.notes,
    invoice_id = case when excluded.card_id is distinct from t.card_id
                        or excluded.competence_date is distinct from t.competence_date
                      then null else t.invoice_id end
  returning id into v_id;
  perform set_config('app.linked_sync', 'off', true);
  return v_id;
end $$;

create or replace function public.delete_linked_transaction(p_source_type text, p_source_id uuid)
returns void language plpgsql as $$
begin
  -- Só remove o lançamento se o registro de origem já não existir.
  if not public.linked_source_ok(p_source_type, p_source_id, null, false) then
    raise exception 'O registro de origem ainda existe.';
  end if;
  perform set_config('app.linked_sync', 'on', true);
  delete from public.transactions where source_type = p_source_type and source_id = p_source_id;
  perform set_config('app.linked_sync', 'off', true);
end $$;

-- -----------------------------------------------------------------------------
-- Transferências entre contas próprias (não são receita nem despesa)
-- -----------------------------------------------------------------------------
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  from_account_id uuid not null references public.accounts (id) on delete restrict,
  to_account_id uuid not null references public.accounts (id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  transfer_date date not null default public.app_today(),
  description text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_account_id <> to_account_id)
);
create index transfers_family_idx on public.transfers (family_id, transfer_date);

create or replace function public.check_transfer_accounts()
returns trigger language plpgsql as $$
begin
  if new.from_account_id = new.to_account_id then
    raise exception 'Origem e destino devem ser contas diferentes.';
  end if;
  if (select count(*) from public.accounts where id in (new.from_account_id, new.to_account_id) and family_id = new.family_id) <> 2 then
    raise exception 'As contas da transferência devem pertencer à família.';
  end if;
  return new;
end $$;
create trigger check_accounts before insert or update on public.transfers
  for each row execute function public.check_transfer_accounts();
create trigger stamp before insert or update on public.transfers for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.transfers for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Pagamentos de fatura (saída de caixa sem nova despesa)
-- -----------------------------------------------------------------------------
create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  invoice_id uuid not null references public.card_invoices (id) on delete restrict,
  account_id uuid not null references public.accounts (id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  paid_date date not null default public.app_today(),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index invoice_payments_invoice_idx on public.invoice_payments (invoice_id);
create index invoice_payments_family_idx on public.invoice_payments (family_id, paid_date);
create trigger stamp before insert on public.invoice_payments for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.invoice_payments for each row execute function public.audit_row();

-- Total de uma fatura = compras não canceladas - estornos.
create or replace function public.invoice_total(p_invoice uuid)
returns numeric language sql stable as $$
  select coalesce(sum(case when kind = 'refund' then -amount else amount end), 0)::numeric(14,2)
  from public.transactions where invoice_id = p_invoice and status <> 'canceled'
$$;

-- Registra o pagamento (total ou parcial) de uma fatura.
-- Quando o valor pago cobre o total, a fatura é marcada como paga e as compras
-- dela passam a "pagas". Nenhuma despesa nova é criada (sem dupla contagem).
create or replace function public.pay_invoice(p_invoice uuid, p_account uuid, p_amount numeric, p_date date default null)
returns jsonb language plpgsql as $$
declare
  v_inv public.card_invoices;
  v_total numeric(14,2);
  v_paid numeric(14,2);
  v_date date := coalesce(p_date, public.app_today());
begin
  select * into v_inv from public.card_invoices where id = p_invoice for update;
  if not found then raise exception 'Fatura não encontrada.'; end if;
  if not public.can_access(v_inv.family_id, 'finance') then raise exception 'Sem permissão.'; end if;
  if v_inv.paid_at is not null then raise exception 'Esta fatura já está paga.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Informe um valor positivo.'; end if;

  insert into public.invoice_payments (family_id, invoice_id, account_id, amount, paid_date)
  values (v_inv.family_id, p_invoice, p_account, p_amount, v_date);

  v_total := public.invoice_total(p_invoice);
  select coalesce(sum(amount), 0) into v_paid from public.invoice_payments where invoice_id = p_invoice;
  if v_paid >= v_total then
    update public.card_invoices set paid_at = v_date, updated_at = now() where id = p_invoice;
    perform set_config('app.invoice_settle', 'on', true);
    update public.transactions set status = 'paid', paid_date = v_date
      where invoice_id = p_invoice and status = 'pending';
    perform set_config('app.invoice_settle', 'off', true);
  end if;
  return jsonb_build_object('total', v_total, 'paid', v_paid, 'settled', v_paid >= v_total);
end $$;

-- Desfaz pagamentos de uma fatura (ex.: registro feito por engano).
create or replace function public.reopen_invoice(p_invoice uuid)
returns void language plpgsql as $$
declare v_inv public.card_invoices;
begin
  select * into v_inv from public.card_invoices where id = p_invoice for update;
  if not found then raise exception 'Fatura não encontrada.'; end if;
  if not public.is_admin(v_inv.family_id) then raise exception 'Somente administradores podem reabrir faturas.'; end if;
  delete from public.invoice_payments where invoice_id = p_invoice;
  update public.card_invoices set paid_at = null where id = p_invoice;
  perform set_config('app.invoice_settle', 'on', true);
  update public.transactions set status = 'pending', paid_date = null
    where invoice_id = p_invoice and status = 'paid';
  perform set_config('app.invoice_settle', 'off', true);
end $$;

-- -----------------------------------------------------------------------------
-- Compras/despesas parceladas (cartão ou boleto/carnê)
-- Divide em centavos; a diferença de arredondamento vai para a 1ª parcela.
-- -----------------------------------------------------------------------------
create or replace function public.create_installments(p jsonb)
returns uuid language plpgsql as $$
declare
  v_group uuid := gen_random_uuid();
  v_n int := (p ->> 'installments')::int;
  v_total_cents bigint := round((p ->> 'amount')::numeric * 100);
  v_base bigint;
  v_rest bigint;
  v_date date := (p ->> 'competence_date')::date;
  v_due date := coalesce((p ->> 'due_date')::date, v_date);
  v_family uuid := (p ->> 'family_id')::uuid;
  i int;
begin
  if v_n is null or v_n < 1 or v_n > 420 then raise exception 'Quantidade de parcelas inválida.'; end if;
  if v_total_cents < v_n then raise exception 'Valor insuficiente para % parcelas.', v_n; end if;
  if not public.can_access(v_family, 'finance') then raise exception 'Sem permissão.'; end if;
  v_base := v_total_cents / v_n;
  v_rest := v_total_cents - v_base * v_n;
  for i in 1..v_n loop
    insert into public.transactions (
      family_id, kind, description, amount, category_id, account_id, card_id, member_id,
      payment_method, competence_date, due_date, status, is_fixed, is_essential,
      installment_group_id, installment_number, installment_total, notes, visibility)
    values (
      v_family, 'expense',
      left(p ->> 'description', 110) || ' (' || i || '/' || v_n || ')',
      ((v_base + case when i = 1 then v_rest else 0 end)::numeric / 100),
      (p ->> 'category_id')::uuid, (p ->> 'account_id')::uuid, (p ->> 'card_id')::uuid,
      (p ->> 'member_id')::uuid, p ->> 'payment_method',
      -- No cartão, cada parcela cai num mês (competência = mês da parcela).
      (v_date + make_interval(months => i - 1))::date,
      (v_due + make_interval(months => i - 1))::date,
      'pending', false, coalesce((p ->> 'is_essential')::boolean, true),
      v_group, i, v_n, p ->> 'notes', coalesce(p ->> 'visibility', 'shared'));
  end loop;
  return v_group;
end $$;

-- Cancela as parcelas ainda não pagas de um parcelamento (cancelamento de compra).
create or replace function public.cancel_installments(p_group uuid, p_from_number int default 1)
returns int language plpgsql as $$
declare v_count int;
begin
  update public.transactions set status = 'canceled'
   where installment_group_id = p_group and installment_number >= p_from_number
     and status = 'pending';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- -----------------------------------------------------------------------------
-- Geração de ocorrências de recorrências (idempotente, sem duplicidades)
-- -----------------------------------------------------------------------------
create or replace function public.recurrence_step(p_start date, p_unit text, p_count int, p_k int)
returns date language sql immutable as $$
  select (p_start + case p_unit
    when 'day' then make_interval(days => p_count * p_k)
    when 'week' then make_interval(weeks => p_count * p_k)
    when 'month' then make_interval(months => p_count * p_k)
    when 'year' then make_interval(years => p_count * p_k) end)::date
$$;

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
      if not exists (select 1 from public.recurrence_exceptions e where e.recurrence_id = r.id and e.occurrence_date = v_date) then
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

-- Altera "esta e as próximas" ocorrências: encerra a recorrência atual na
-- véspera de p_from, remove as ocorrências futuras ainda pendentes e cria uma
-- nova recorrência a partir de p_from com os campos alterados.
create or replace function public.split_recurrence(p_recurrence uuid, p_from date, p_patch jsonb)
returns uuid language plpgsql as $$
declare
  r public.recurrences;
  v_new uuid;
begin
  select * into r from public.recurrences where id = p_recurrence for update;
  if not found then raise exception 'Recorrência não encontrada.'; end if;
  if p_from <= r.start_date then
    -- Altera a série inteira.
    update public.recurrences set
      description = coalesce(p_patch ->> 'description', description),
      amount = coalesce((p_patch ->> 'amount')::numeric, amount),
      category_id = coalesce((p_patch ->> 'category_id')::uuid, category_id),
      start_date = coalesce((p_patch ->> 'start_date')::date, start_date),
      end_date = case when p_patch ? 'end_date' then (p_patch ->> 'end_date')::date else end_date end
    where id = r.id;
    delete from public.transactions where recurrence_id = r.id and status = 'pending';
    delete from public.recurrence_exceptions where recurrence_id = r.id;
    v_new := r.id;
  else
    update public.recurrences set end_date = p_from - 1 where id = r.id;
    delete from public.transactions where recurrence_id = r.id and status = 'pending' and occurrence_date >= p_from;
    insert into public.recurrences (
      family_id, kind, description, amount, category_id, account_id, card_id, member_id,
      payment_method, is_essential, interval_unit, interval_count, start_date, end_date,
      notes, visibility)
    values (
      r.family_id, r.kind,
      coalesce(p_patch ->> 'description', r.description),
      coalesce((p_patch ->> 'amount')::numeric, r.amount),
      coalesce((p_patch ->> 'category_id')::uuid, r.category_id),
      r.account_id, r.card_id, r.member_id, r.payment_method, r.is_essential,
      r.interval_unit, r.interval_count,
      coalesce((p_patch ->> 'start_date')::date, p_from),
      case when p_patch ? 'end_date' then (p_patch ->> 'end_date')::date else r.end_date end,
      r.notes, r.visibility)
    returning id into v_new;
  end if;
  -- Ocorrências removidas pela divisão não são exceções do usuário.
  delete from public.recurrence_exceptions x
   where x.recurrence_id = r.id and x.occurrence_date >= p_from;
  perform public.generate_recurrences(r.family_id);
  return v_new;
end $$;

create trigger stamp before insert or update on public.recurrences for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.recurrences for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Orçamento mensal por categoria
-- -----------------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount numeric(14,2) not null check (amount >= 0),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, category_id, month)
);
create trigger stamp before insert or update on public.budgets for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.budgets for each row execute function public.audit_row();

-- Copia os orçamentos de um mês para outro (ex.: preparar o novo ano).
create or replace function public.copy_budgets(p_family uuid, p_from date, p_to date)
returns int language plpgsql as $$
declare v int;
begin
  if not public.can_access(p_family, 'finance') then raise exception 'Sem permissão.'; end if;
  insert into public.budgets (family_id, category_id, month, amount)
  select family_id, category_id, date_trunc('month', p_to)::date, amount
    from public.budgets where family_id = p_family and month = date_trunc('month', p_from)::date
  on conflict (family_id, category_id, month) do nothing;
  get diagnostics v = row_count;
  return v;
end $$;

-- -----------------------------------------------------------------------------
-- Metas financeiras e contribuições
-- -----------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  goal_type text not null default 'other' check (goal_type in
    ('emergency', 'vehicle', 'travel', 'renovation', 'property', 'debt', 'education', 'investment', 'purchase', 'other')),
  target_amount numeric(14,2) not null check (target_amount > 0),
  target_date date,
  priority int not null default 2 check (priority between 1 and 3),
  planned_monthly numeric(14,2) check (planned_monthly >= 0),
  -- Conta onde o dinheiro da meta é guardado (para contribuições reais).
  account_id uuid references public.accounts (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'achieved', 'paused', 'canceled')),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- virtual = apenas reserva (marcação), sem movimentar dinheiro.
-- transfer = dinheiro efetivamente transferido (vinculado a uma transferência).
create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  kind text not null check (kind in ('virtual', 'transfer')),
  amount numeric(14,2) not null check (amount <> 0),
  contribution_date date not null default public.app_today(),
  transfer_id uuid references public.transfers (id) on delete set null,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'virtual' or transfer_id is not null)
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id, contribution_date);
create trigger stamp before insert or update on public.goals for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.goals for each row execute function public.audit_row();
create trigger stamp before insert on public.goal_contributions for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.goal_contributions for each row execute function public.audit_row();

create trigger stamp before insert or update on public.categories for each row execute function public.stamp_row();
create trigger stamp before insert or update on public.accounts for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.accounts for each row execute function public.audit_row();
create trigger stamp before insert or update on public.credit_cards for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.credit_cards for each row execute function public.audit_row();
create trigger stamp before update on public.card_invoices for each row execute function public.stamp_row();
