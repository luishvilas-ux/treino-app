-- MINHA CASA – instalação completa do banco (gerado a partir de supabase/migrations).
-- Cole TUDO no SQL Editor de um projeto Supabase NOVO e clique em Run. Não rode duas vezes.
begin;
do $$ begin
  if to_regclass('public.families') is not null then
    raise exception 'O Minha Casa já está instalado neste projeto. Nada foi alterado.';
  end if;
end $$;

-- ===================== 0001_core.sql =====================
-- =============================================================================
-- MINHA CASA – Central de Gestão Familiar
-- 0001_core: fundação (famílias, integrantes, perfis, convites, configurações,
-- auditoria e funções auxiliares de segurança).
--
-- Convenções:
--   * Toda tabela de dados de família tem family_id (isolamento por RLS).
--   * Valores monetários: numeric(14,2). Nunca float.
--   * Datas civis (competência, vencimento): date. Instantes: timestamptz.
--   * "Hoje" é calculado no fuso America/Sao_Paulo (app_today()).
--   * created_by / updated_by preenchidos por trigger a partir de auth.uid().
-- =============================================================================

-- Sem dependência de extensões: gen_random_uuid() e sha256() são nativos do Postgres 13+.

-- -----------------------------------------------------------------------------
-- Funções utilitárias
-- -----------------------------------------------------------------------------

-- Data de hoje no fuso da família (padrão do sistema: America/Sao_Paulo).
create or replace function public.app_today()
returns date language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

-- Último dia do mês de uma data.
create or replace function public.month_end(d date)
returns date language sql immutable as $$
  select (date_trunc('month', d) + interval '1 month - 1 day')::date
$$;

-- Monta uma data limitando o dia ao último dia do mês (ex.: dia 31 em fevereiro).
create or replace function public.safe_make_date(y int, m int, d int)
returns date language sql immutable as $$
  select make_date(y, m, least(d, extract(day from public.month_end(make_date(y, m, 1)))::int))
$$;

-- -----------------------------------------------------------------------------
-- Perfis (1:1 com auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  avatar_url text,
  active_family_id uuid,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  hide_values boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Cria o perfil automaticamente quando um usuário se cadastra.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Famílias e integrantes
-- -----------------------------------------------------------------------------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add constraint profiles_active_family_fk
  foreign key (active_family_id) references public.families (id) on delete set null;

-- Integrante: pode ou não ter login (ex.: filhos pequenos não têm usuário,
-- mas podem ser responsáveis por despesas e tarefas).
create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (length(trim(display_name)) between 1 and 60),
  role text not null default 'member' check (role in ('admin', 'member')),
  -- Permissões por módulo (true = acesso). Ausência da chave = acesso liberado.
  -- Módulos: finance, vehicles, home, agenda, shopping, assets, goals, documents, reports
  permissions jsonb not null default '{}'::jsonb,
  color text not null default '#6366f1',
  birth_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, user_id)
);
create index family_members_user_idx on public.family_members (user_id) where active;

-- -----------------------------------------------------------------------------
-- Funções de autorização (SECURITY DEFINER para não recursar no RLS)
-- -----------------------------------------------------------------------------
create or replace function public.is_member(p_family uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = p_family and m.user_id = auth.uid() and m.active
  )
$$;

create or replace function public.is_admin(p_family uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = p_family and m.user_id = auth.uid() and m.active and m.role = 'admin'
  )
$$;

-- Acesso a um módulo: administradores sempre; integrantes conforme permissions.
create or replace function public.can_access(p_family uuid, p_module text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = p_family and m.user_id = auth.uid() and m.active
      and (m.role = 'admin' or coalesce((m.permissions ->> p_module)::boolean, true))
  )
$$;

-- Integrante (id) do usuário logado numa família.
create or replace function public.my_member_id(p_family uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select m.id from public.family_members m
  where m.family_id = p_family and m.user_id = auth.uid() and m.active
  limit 1
$$;

-- -----------------------------------------------------------------------------
-- Configurações da família (centralizadas)
-- -----------------------------------------------------------------------------
create table public.family_settings (
  family_id uuid primary key references public.families (id) on delete cascade,
  timezone text not null default 'America/Sao_Paulo',
  currency text not null default 'BRL',
  locale text not null default 'pt-BR',
  -- Antecedência padrão (dias) dos alertas por tipo.
  alert_days jsonb not null default '{
    "bill": 3, "invoice": 5, "vehicle_maintenance": 15, "vehicle_document": 15,
    "event": 1, "task": 0, "warranty": 30, "document": 30, "goal": 30
  }'::jsonb,
  -- Percentuais de alerta do orçamento.
  budget_alert_pct int[] not null default '{80,100}',
  -- Quilometragem de antecedência padrão para alertas de manutenção.
  maintenance_alert_km int not null default 1000 check (maintenance_alert_km >= 0),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Convites
-- -----------------------------------------------------------------------------
create table public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null default 'member' check (role in ('admin', 'member')),
  display_name text,
  -- Guardamos apenas o hash SHA-256 do token; o token em si vai no link.
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index family_invitations_family_idx on public.family_invitations (family_id);

-- -----------------------------------------------------------------------------
-- Auditoria
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  family_id uuid references public.families (id) on delete cascade,
  table_name text not null,
  record_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index audit_logs_family_idx on public.audit_logs (family_id, created_at desc);
create index audit_logs_record_idx on public.audit_logs (record_id);

-- Trigger genérico: registra INSERT/UPDATE/DELETE com dados antigos e novos.
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_family uuid := coalesce((v_new ->> 'family_id')::uuid, (v_old ->> 'family_id')::uuid);
begin
  if tg_op = 'UPDATE' and v_old - 'updated_at' = v_new - 'updated_at' then
    return new; -- nada mudou de fato
  end if;
  -- families não tem family_id: usa o próprio id
  if tg_table_name = 'families' then
    v_family := coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);
    if tg_op = 'DELETE' then v_family := null; end if;
  end if;
  insert into public.audit_logs (family_id, table_name, record_id, action, old_data, new_data)
  values (v_family, tg_table_name, coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid),
          tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;

-- Trigger genérico: carimba quem criou/alterou e quando.
create or replace function public.stamp_row()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if to_jsonb(new) ? 'created_by' and (to_jsonb(new) ->> 'created_by') is null then
      new := jsonb_populate_record(new, jsonb_build_object('created_by', auth.uid()));
    end if;
  end if;
  if to_jsonb(new) ? 'updated_at' then
    new := jsonb_populate_record(new, jsonb_build_object('updated_at', now()));
  end if;
  if to_jsonb(new) ? 'updated_by' then
    new := jsonb_populate_record(new, jsonb_build_object('updated_by', auth.uid()));
  end if;
  return new;
end $$;

create trigger stamp before insert or update on public.profiles for each row execute function public.stamp_row();
create trigger stamp before insert or update on public.families for each row execute function public.stamp_row();
create trigger stamp before insert or update on public.family_members for each row execute function public.stamp_row();
create trigger stamp before insert or update on public.family_settings for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.families for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.family_members for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.family_settings for each row execute function public.audit_row();

-- Impede que a família fique sem nenhum administrador ativo.
create or replace function public.guard_last_admin()
returns trigger language plpgsql as $$
declare v_family uuid := coalesce(old.family_id, new.family_id);
begin
  if exists (select 1 from public.families f where f.id = v_family) and not exists (
    select 1 from public.family_members m
    where m.family_id = v_family and m.role = 'admin' and m.active and m.user_id is not null
  ) then
    raise exception 'A família precisa de pelo menos um administrador ativo.' using errcode = 'P0001';
  end if;
  return null;
end $$;

create constraint trigger guard_last_admin
  after update or delete on public.family_members
  deferrable initially deferred
  for each row execute function public.guard_last_admin();

-- ===================== 0002_finance.sql =====================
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

-- ===================== 0003_vehicles.sql =====================
-- =============================================================================
-- 0003_vehicles: veículos, abastecimentos, leituras de odômetro, manutenções,
-- planos de manutenção preventiva e despesas/documentação veicular.
--
-- Integração com o financeiro: abastecimentos, manutenções e despesas
-- veiculares geram (via trigger, na mesma transação do banco) um único
-- lançamento em transactions com source_type/source_id. Editar ou excluir o
-- registro de origem atualiza ou remove o lançamento correspondente.
-- =============================================================================

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  nickname text not null check (length(trim(nickname)) between 1 and 60),
  vehicle_type text not null default 'car' check (vehicle_type in ('car', 'motorcycle', 'truck', 'van', 'other')),
  brand text,
  model text,
  version text,
  manufacture_year int check (manufacture_year between 1900 and 2100),
  model_year int check (model_year between 1900 and 2101),
  plate text,
  renavam text,
  color text,
  fuel_type text not null default 'flex' check (fuel_type in ('gasoline', 'ethanol', 'flex', 'diesel', 'gnv', 'electric', 'hybrid')),
  tank_capacity numeric(6,1) check (tank_capacity > 0),
  acquisition_date date,
  acquisition_value numeric(14,2) check (acquisition_value >= 0),
  acquisition_odometer numeric(10,1) not null default 0 check (acquisition_odometer >= 0),
  current_odometer numeric(10,1) not null default 0 check (current_odometer >= 0),
  market_value numeric(14,2) check (market_value >= 0),
  owner_member_id uuid references public.family_members (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'sold', 'inactive')),
  photo_path text,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vehicles_family_idx on public.vehicles (family_id);

alter table public.transactions
  add constraint transactions_vehicle_fk foreign key (vehicle_id) references public.vehicles (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Abastecimentos
-- -----------------------------------------------------------------------------
create table public.fuel_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  filled_at timestamptz not null,
  odometer numeric(10,1) not null check (odometer >= 0),
  fuel_type text not null check (fuel_type in ('gasoline', 'ethanol', 'diesel', 'gnv', 'electric', 'gasoline_premium', 'other')),
  liters numeric(10,3) not null check (liters > 0),
  price_per_liter numeric(10,3) not null check (price_per_liter > 0),
  total_amount numeric(14,2) not null check (total_amount > 0),
  full_tank boolean not null default true,
  station text,
  payment_method text,
  account_id uuid references public.accounts (id) on delete restrict,
  card_id uuid references public.credit_cards (id) on delete restrict,
  member_id uuid references public.family_members (id) on delete set null,
  receipt_path text,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (account_id is null or card_id is null),
  -- Tolerância de R$ 0,05 entre total e litros x preço (arredondamentos da bomba).
  check (abs(total_amount - round(liters * price_per_liter, 2)) <= 0.05)
);
create index fuel_logs_vehicle_idx on public.fuel_logs (vehicle_id, filled_at);

-- Leituras avulsas de odômetro (ex.: anotação sem abastecimento).
create table public.odometer_readings (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  read_at timestamptz not null,
  odometer numeric(10,1) not null check (odometer >= 0),
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index odometer_readings_vehicle_idx on public.odometer_readings (vehicle_id, read_at);

-- -----------------------------------------------------------------------------
-- Manutenções e plano preventivo
-- -----------------------------------------------------------------------------
create table public.vehicle_maintenances (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  service_date date not null,
  odometer numeric(10,1) check (odometer >= 0),
  -- oil_change, oil_filter, air_filter, fuel_filter, tires, alignment, brakes,
  -- battery, suspension, belts, spark_plugs, brake_fluid, coolant, revision,
  -- wash, mechanical, other
  maintenance_type text not null,
  kind text not null default 'preventive' check (kind in ('preventive', 'corrective')),
  description text,
  parts text,
  parts_cost numeric(14,2) not null default 0 check (parts_cost >= 0),
  labor_cost numeric(14,2) not null default 0 check (labor_cost >= 0),
  total_cost numeric(14,2) not null default 0 check (total_cost >= 0),
  provider text,
  warranty_until date,
  next_date date,
  next_odometer numeric(10,1),
  payment_method text,
  account_id uuid references public.accounts (id) on delete restrict,
  card_id uuid references public.credit_cards (id) on delete restrict,
  paid boolean not null default true,
  receipt_path text,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (account_id is null or card_id is null)
);
create index vehicle_maintenances_vehicle_idx on public.vehicle_maintenances (vehicle_id, service_date);

create table public.maintenance_plans (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  maintenance_type text not null,
  label text not null,
  interval_km numeric(10,1) check (interval_km > 0),
  interval_months int check (interval_months > 0),
  alert_km_before numeric(10,1) not null default 1000 check (alert_km_before >= 0),
  alert_days_before int not null default 15 check (alert_days_before >= 0),
  last_done_date date,
  last_done_odometer numeric(10,1),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Pelo menos um critério (tempo ou quilometragem).
  check (interval_km is not null or interval_months is not null),
  unique (vehicle_id, maintenance_type)
);

-- Próxima manutenção: o que ocorrer primeiro (data ou km).
create or replace view public.v_maintenance_plan_status with (security_invoker = true) as
select p.*,
  v.current_odometer,
  case when p.interval_months is not null and p.last_done_date is not null
       then (p.last_done_date + make_interval(months => p.interval_months))::date end as next_date,
  case when p.interval_km is not null and p.last_done_odometer is not null
       then p.last_done_odometer + p.interval_km end as next_odometer,
  case
    when p.last_done_date is null and p.last_done_odometer is null then 'unknown'
    when (p.interval_months is not null and p.last_done_date is not null
          and (p.last_done_date + make_interval(months => p.interval_months))::date <= public.app_today())
      or (p.interval_km is not null and p.last_done_odometer is not null
          and v.current_odometer >= p.last_done_odometer + p.interval_km) then 'overdue'
    when (p.interval_months is not null and p.last_done_date is not null
          and (p.last_done_date + make_interval(months => p.interval_months))::date - p.alert_days_before <= public.app_today())
      or (p.interval_km is not null and p.last_done_odometer is not null
          and v.current_odometer >= p.last_done_odometer + p.interval_km - p.alert_km_before) then 'due_soon'
    else 'ok' end as plan_status
from public.maintenance_plans p
join public.vehicles v on v.id = p.vehicle_id
where p.active;

-- -----------------------------------------------------------------------------
-- Documentação e despesas veiculares (IPVA, licenciamento, seguro, multas...)
-- -----------------------------------------------------------------------------
create table public.vehicle_expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  expense_type text not null check (expense_type in
    ('ipva', 'licensing', 'insurance', 'assistance', 'financing', 'fine', 'toll',
     'parking', 'wash', 'accessory', 'other')),
  description text,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null,
  due_date date,
  paid_date date,
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled')),
  payment_method text,
  account_id uuid references public.accounts (id) on delete restrict,
  card_id uuid references public.credit_cards (id) on delete restrict,
  document_number text,
  valid_until date,
  receipt_path text,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (account_id is null or card_id is null)
);
create index vehicle_expenses_vehicle_idx on public.vehicle_expenses (vehicle_id, expense_date);

-- -----------------------------------------------------------------------------
-- Validação cronológica do odômetro
-- Uma leitura não pode ser menor que nenhuma leitura anterior nem maior que
-- nenhuma posterior (considerando abastecimentos, manutenções e leituras avulsas).
-- Lançamentos retroativos são aceitos se respeitarem a ordem.
-- -----------------------------------------------------------------------------
create or replace view public.v_odometer_events with (security_invoker = true) as
  select id, vehicle_id, filled_at as at, odometer, 'fuel'::text as source from public.fuel_logs
  union all
  select id, vehicle_id, (service_date::timestamp + time '12:00') at time zone 'America/Sao_Paulo', odometer, 'maintenance'
    from public.vehicle_maintenances where odometer is not null
  union all
  select id, vehicle_id, read_at, odometer, 'reading' from public.odometer_readings;

create or replace function public.validate_odometer(p_vehicle uuid, p_id uuid, p_at timestamptz, p_odometer numeric)
returns void language plpgsql as $$
declare
  v_prev numeric;
  v_next numeric;
  v_acq numeric;
begin
  if p_odometer is null then return; end if;
  select acquisition_odometer into v_acq from public.vehicles where id = p_vehicle;
  if p_odometer < coalesce(v_acq, 0) then
    raise exception 'Odômetro (% km) menor que a quilometragem na aquisição (% km).', p_odometer, v_acq using errcode = 'P0002';
  end if;
  select max(odometer) into v_prev from public.v_odometer_events
   where vehicle_id = p_vehicle and id <> p_id and at < p_at;
  select min(odometer) into v_next from public.v_odometer_events
   where vehicle_id = p_vehicle and id <> p_id and at > p_at;
  if v_prev is not null and p_odometer < v_prev then
    raise exception 'Odômetro (% km) menor que um registro anterior (% km).', p_odometer, v_prev using errcode = 'P0002';
  end if;
  if v_next is not null and p_odometer > v_next then
    raise exception 'Odômetro (% km) maior que um registro posterior (% km).', p_odometer, v_next using errcode = 'P0002';
  end if;
end $$;

-- Atualiza a quilometragem atual do veículo (maior leitura válida).
create or replace function public.refresh_vehicle_odometer(p_vehicle uuid)
returns void language plpgsql as $$
begin
  update public.vehicles v set current_odometer = greatest(
      v.acquisition_odometer,
      coalesce((select max(odometer) from public.v_odometer_events e where e.vehicle_id = v.id), 0))
   where v.id = p_vehicle;
end $$;

-- Coerência entre família e veículo/conta/cartão em registros veiculares.
create or replace function public.check_vehicle_refs()
returns trigger language plpgsql as $$
declare j jsonb := to_jsonb(new);
begin
  if not exists (select 1 from public.vehicles where id = new.vehicle_id and family_id = new.family_id) then
    raise exception 'Veículo inválido para esta família.';
  end if;
  if j ->> 'account_id' is not null and not exists (select 1 from public.accounts where id = (j ->> 'account_id')::uuid and family_id = new.family_id) then
    raise exception 'Conta inválida para esta família.';
  end if;
  if j ->> 'card_id' is not null and not exists (select 1 from public.credit_cards where id = (j ->> 'card_id')::uuid and family_id = new.family_id) then
    raise exception 'Cartão inválido para esta família.';
  end if;
  return new;
end $$;

-- ---------------------------- Abastecimento ---------------------------------
create or replace function public.before_fuel_log()
returns trigger language plpgsql as $$
begin
  perform public.validate_odometer(new.vehicle_id, new.id, new.filled_at, new.odometer);
  return new;
end $$;

create or replace function public.after_fuel_log()
returns trigger language plpgsql as $$
declare
  v public.vehicles;
  r public.fuel_logs := coalesce(new, old);
begin
  if tg_op = 'DELETE' then
    perform public.delete_linked_transaction('fuel', old.id);
    perform public.refresh_vehicle_odometer(old.vehicle_id);
    return old;
  end if;
  select * into v from public.vehicles where id = new.vehicle_id;
  perform public.sync_linked_transaction(
    new.family_id, 'fuel', new.id, 'expense',
    'Abastecimento – ' || v.nickname || coalesce(' (' || new.station || ')', ''),
    new.total_amount, public.category_by_key(new.family_id, 'veiculos.combustivel'),
    (new.filled_at at time zone 'America/Sao_Paulo')::date,
    new.account_id, new.card_id, coalesce(new.payment_method, case when new.card_id is not null then 'credit' end),
    'paid', null, null, new.vehicle_id, null, new.member_id, null);
  perform public.refresh_vehicle_odometer(new.vehicle_id);
  if tg_op = 'UPDATE' and old.vehicle_id <> new.vehicle_id then
    perform public.refresh_vehicle_odometer(old.vehicle_id);
  end if;
  return new;
end $$;

create trigger check_refs before insert or update on public.fuel_logs for each row execute function public.check_vehicle_refs();
create trigger validate before insert or update on public.fuel_logs for each row execute function public.before_fuel_log();
create trigger sync after insert or update or delete on public.fuel_logs for each row execute function public.after_fuel_log();
create trigger stamp before insert or update on public.fuel_logs for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.fuel_logs for each row execute function public.audit_row();

-- ---------------------------- Leitura avulsa --------------------------------
create or replace function public.before_odometer_reading()
returns trigger language plpgsql as $$
begin
  perform public.validate_odometer(new.vehicle_id, new.id, new.read_at, new.odometer);
  return new;
end $$;
create or replace function public.after_odometer_reading()
returns trigger language plpgsql as $$
begin
  perform public.refresh_vehicle_odometer(coalesce(new.vehicle_id, old.vehicle_id));
  return coalesce(new, old);
end $$;
create trigger check_refs before insert or update on public.odometer_readings for each row execute function public.check_vehicle_refs();
create trigger validate before insert or update on public.odometer_readings for each row execute function public.before_odometer_reading();
create trigger refresh after insert or update or delete on public.odometer_readings for each row execute function public.after_odometer_reading();
create trigger stamp before insert on public.odometer_readings for each row execute function public.stamp_row();

-- ---------------------------- Manutenção ------------------------------------
create or replace function public.before_vehicle_maintenance()
returns trigger language plpgsql as $$
begin
  if new.total_cost = 0 and (new.parts_cost + new.labor_cost) > 0 then
    new.total_cost := new.parts_cost + new.labor_cost;
  end if;
  if new.odometer is not null then
    perform public.validate_odometer(new.vehicle_id, new.id,
      (new.service_date::timestamp + time '12:00') at time zone 'America/Sao_Paulo', new.odometer);
  end if;
  return new;
end $$;

create or replace function public.after_vehicle_maintenance()
returns trigger language plpgsql as $$
declare v public.vehicles;
begin
  if tg_op = 'DELETE' then
    perform public.delete_linked_transaction('vehicle_maintenance', old.id);
    perform public.refresh_vehicle_odometer(old.vehicle_id);
    return old;
  end if;
  select * into v from public.vehicles where id = new.vehicle_id;
  perform public.sync_linked_transaction(
    new.family_id, 'vehicle_maintenance', new.id, 'expense',
    'Manutenção – ' || v.nickname || coalesce(': ' || nullif(new.description, ''), ''),
    new.total_cost, public.category_by_key(new.family_id, 'veiculos.manutencao'),
    new.service_date, new.account_id, new.card_id, new.payment_method,
    case when new.paid then 'paid' else 'pending' end, null, null, new.vehicle_id);
  -- Atualiza o plano preventivo do mesmo tipo (se este é o registro mais recente).
  update public.maintenance_plans p set
      last_done_date = new.service_date,
      last_done_odometer = coalesce(new.odometer, p.last_done_odometer)
   where p.vehicle_id = new.vehicle_id and p.maintenance_type = new.maintenance_type
     and (p.last_done_date is null or p.last_done_date <= new.service_date);
  perform public.refresh_vehicle_odometer(new.vehicle_id);
  return new;
end $$;

create trigger check_refs before insert or update on public.vehicle_maintenances for each row execute function public.check_vehicle_refs();
create trigger validate before insert or update on public.vehicle_maintenances for each row execute function public.before_vehicle_maintenance();
create trigger sync after insert or update or delete on public.vehicle_maintenances for each row execute function public.after_vehicle_maintenance();
create trigger stamp before insert or update on public.vehicle_maintenances for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.vehicle_maintenances for each row execute function public.audit_row();

-- ---------------------------- Despesas veiculares ---------------------------
create or replace function public.vehicle_expense_category(p_type text)
returns text language sql immutable as $$
  select case p_type
    when 'ipva' then 'veiculos.documentacao'
    when 'licensing' then 'veiculos.documentacao'
    when 'insurance' then 'veiculos.seguro'
    when 'assistance' then 'veiculos.seguro'
    when 'financing' then 'veiculos.financiamento'
    when 'fine' then 'veiculos.multas'
    when 'toll' then 'veiculos.pedagio'
    when 'parking' then 'veiculos.pedagio'
    when 'wash' then 'veiculos.lavagem'
    when 'accessory' then 'veiculos.acessorios'
    else 'veiculos.outros' end
$$;

create or replace function public.after_vehicle_expense()
returns trigger language plpgsql as $$
declare v public.vehicles;
begin
  if tg_op = 'DELETE' then
    perform public.delete_linked_transaction('vehicle_expense', old.id);
    return old;
  end if;
  select * into v from public.vehicles where id = new.vehicle_id;
  perform public.sync_linked_transaction(
    new.family_id, 'vehicle_expense', new.id, 'expense',
    coalesce(nullif(new.description, ''), initcap(new.expense_type)) || ' – ' || v.nickname,
    new.amount, public.category_by_key(new.family_id, public.vehicle_expense_category(new.expense_type)),
    new.expense_date, new.account_id, new.card_id, new.payment_method, new.status,
    new.due_date, new.paid_date, new.vehicle_id);
  return new;
end $$;

create or replace function public.before_vehicle_expense()
returns trigger language plpgsql as $$
begin
  if new.status = 'paid' and new.paid_date is null then new.paid_date := public.app_today(); end if;
  if new.status <> 'paid' then new.paid_date := null; end if;
  return new;
end $$;

create trigger check_refs before insert or update on public.vehicle_expenses for each row execute function public.check_vehicle_refs();
create trigger normalize before insert or update on public.vehicle_expenses for each row execute function public.before_vehicle_expense();
create trigger sync after insert or update or delete on public.vehicle_expenses for each row execute function public.after_vehicle_expense();
create trigger stamp before insert or update on public.vehicle_expenses for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.vehicle_expenses for each row execute function public.audit_row();

create trigger stamp before insert or update on public.vehicles for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.vehicles for each row execute function public.audit_row();
create trigger stamp before insert or update on public.maintenance_plans for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.maintenance_plans for each row execute function public.audit_row();

-- Quilometragem atual coerente quando a quilometragem de aquisição muda.
create or replace function public.before_vehicle()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.current_odometer := greatest(new.current_odometer, new.acquisition_odometer);
  elsif new.acquisition_odometer is distinct from old.acquisition_odometer then
    if exists (select 1 from public.v_odometer_events where vehicle_id = new.id and odometer < new.acquisition_odometer) then
      raise exception 'Há registros com odômetro menor que a nova quilometragem de aquisição.';
    end if;
    new.current_odometer := greatest(new.current_odometer, new.acquisition_odometer);
  end if;
  return new;
end $$;
create trigger before_vehicle before insert or update on public.vehicles for each row execute function public.before_vehicle();

-- ===================== 0004_home.sql =====================
-- =============================================================================
-- 0004_home: rotinas domésticas (tarefas), agenda familiar, listas de compras,
-- patrimônio (bens) e manutenções residenciais.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tarefas domésticas
-- -----------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  description text,
  category text not null default 'other' check (category in
    ('cleaning', 'organization', 'laundry', 'shopping', 'pets', 'garden', 'kids',
     'documents', 'home_maintenance', 'other')),
  assignee_member_id uuid references public.family_members (id) on delete set null,
  due_date date,
  due_time time,
  priority int not null default 2 check (priority between 1 and 3), -- 1 alta, 2 média, 3 baixa
  status text not null default 'todo' check (status in ('todo', 'doing', 'done', 'canceled')),
  -- Recorrência: ao concluir, a próxima ocorrência é criada automaticamente.
  repeat_unit text check (repeat_unit in ('day', 'week', 'month', 'year')),
  repeat_count int check (repeat_count between 1 and 365),
  repeat_until date,
  parent_task_id uuid references public.tasks (id) on delete set null,
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  notes text,
  sort_order int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((repeat_unit is null) = (repeat_count is null))
);
create index tasks_family_idx on public.tasks (family_id, status, due_date);
-- Evita gerar duas vezes a próxima ocorrência da mesma tarefa.
create unique index tasks_next_occurrence_uniq on public.tasks (parent_task_id, due_date) where parent_task_id is not null;

create table public.task_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  done boolean not null default false,
  sort_order int not null default 0
);
create index task_items_task_idx on public.task_items (task_id);

create or replace function public.on_task_status()
returns trigger language plpgsql as $$
declare v_next date;
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := coalesce(new.completed_at, now());
    new.completed_by := coalesce(new.completed_by, auth.uid());
  elsif new.status <> 'done' then
    new.completed_at := null;
    new.completed_by := null;
  end if;
  return new;
end $$;

create or replace function public.after_task_done()
returns trigger language plpgsql as $$
declare v_next date; v_id uuid;
begin
  if new.status = 'done' and old.status <> 'done' and new.repeat_unit is not null and new.due_date is not null then
    v_next := public.recurrence_step(new.due_date, new.repeat_unit, new.repeat_count, 1);
    if new.repeat_until is null or v_next <= new.repeat_until then
      insert into public.tasks (family_id, title, description, category, assignee_member_id, due_date,
        due_time, priority, status, repeat_unit, repeat_count, repeat_until, parent_task_id, notes, created_by)
      values (new.family_id, new.title, new.description, new.category, new.assignee_member_id, v_next,
        new.due_time, new.priority, 'todo', new.repeat_unit, new.repeat_count, new.repeat_until,
        coalesce(new.parent_task_id, new.id), new.notes, new.created_by)
      on conflict (parent_task_id, due_date) where parent_task_id is not null do nothing
      returning id into v_id;
      if v_id is not null then
        insert into public.task_items (family_id, task_id, title, done, sort_order)
        select family_id, v_id, title, false, sort_order from public.task_items where task_id = new.id;
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger status before insert or update on public.tasks for each row execute function public.on_task_status();
create trigger next_occurrence after update on public.tasks for each row execute function public.after_task_done();
create trigger stamp before insert or update on public.tasks for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.tasks for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Agenda familiar
-- -----------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  description text,
  category text not null default 'family' check (category in
    ('work', 'medical', 'exam', 'school', 'birthday', 'family', 'travel', 'sports',
     'finance', 'vehicle', 'home', 'other')),
  member_id uuid references public.family_members (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  location text,
  color text,
  -- Recorrência simples (a expansão das ocorrências é feita na aplicação).
  repeat_unit text check (repeat_unit in ('day', 'week', 'month', 'year')),
  repeat_count int check (repeat_count between 1 and 365),
  repeat_until date,
  remind_minutes_before int check (remind_minutes_before >= 0),
  -- Preparado para integração futura (ex.: Google Calendar).
  external_provider text,
  external_id text,
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check ((repeat_unit is null) = (repeat_count is null)),
  unique (family_id, external_provider, external_id)
);
create index events_family_idx on public.events (family_id, starts_at);
create trigger stamp before insert or update on public.events for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.events for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Compras: produtos, listas, itens e histórico de preços
-- -----------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  category text,
  default_unit text not null default 'un',
  created_at timestamptz not null default now(),
  unique (family_id, name)
);

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  list_type text not null default 'grocery' check (list_type in ('grocery', 'pharmacy', 'home', 'other')),
  store text,
  status text not null default 'open' check (status in ('open', 'finalized', 'archived')),
  finalized_at timestamptz,
  transaction_id uuid references public.transactions (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shopping_lists_family_idx on public.shopping_lists (family_id, status);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 80),
  category text,
  quantity numeric(10,3) not null default 1 check (quantity > 0),
  unit text not null default 'un',
  estimated_price numeric(14,2) check (estimated_price >= 0), -- preço unitário
  actual_price numeric(14,2) check (actual_price >= 0),       -- preço unitário
  checked boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index shopping_items_list_idx on public.shopping_items (list_id);

create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  store text,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit text,
  observed_at date not null default public.app_today(),
  list_id uuid references public.shopping_lists (id) on delete set null
);
create index price_history_product_idx on public.price_history (product_id, observed_at desc);

-- Associa (ou cria) o produto do catálogo ao incluir um item.
create or replace function public.before_shopping_item()
returns trigger language plpgsql as $$
begin
  if new.product_id is null then
    insert into public.products (family_id, name, category, default_unit)
    values (new.family_id, trim(new.name), new.category, new.unit)
    on conflict (family_id, name) do update set category = coalesce(public.products.category, excluded.category)
    returning id into new.product_id;
  end if;
  if (select status from public.shopping_lists where id = new.list_id) = 'finalized' and tg_op = 'INSERT' then
    raise exception 'Esta lista já foi finalizada.';
  end if;
  return new;
end $$;
create trigger product before insert or update on public.shopping_items for each row execute function public.before_shopping_item();

-- Finaliza a compra: gera UM lançamento financeiro com o valor total dos itens
-- marcados (preço efetivo; na falta, o estimado) e registra o histórico de preços.
create or replace function public.finalize_shopping_list(
  p_list uuid, p_account uuid, p_card uuid, p_date date default null,
  p_store text default null, p_category uuid default null, p_payment_method text default null)
returns uuid language plpgsql as $$
declare
  l public.shopping_lists;
  v_total numeric(14,2);
  v_tx uuid;
  v_date date := coalesce(p_date, public.app_today());
  v_cat uuid;
begin
  select * into l from public.shopping_lists where id = p_list for update;
  if not found then raise exception 'Lista não encontrada.'; end if;
  if not public.is_member(l.family_id) then raise exception 'Sem permissão.'; end if;
  if l.status = 'finalized' then raise exception 'Esta compra já foi finalizada (lançamento já gerado).'; end if;
  select coalesce(sum(round(quantity * coalesce(actual_price, estimated_price, 0), 2)), 0)
    into v_total from public.shopping_items where list_id = p_list and checked;
  if v_total <= 0 then raise exception 'Marque os itens comprados e informe os preços antes de finalizar.'; end if;
  v_cat := coalesce(p_category, public.category_by_key(l.family_id,
    case l.list_type when 'pharmacy' then 'saude.farmacia' else 'casa.supermercado' end));

  update public.shopping_lists set status = 'finalized', finalized_at = now(),
         store = coalesce(p_store, store) where id = p_list;
  v_tx := public.sync_linked_transaction(
    l.family_id, 'shopping', l.id, 'expense', 'Compra – ' || l.name || coalesce(' (' || coalesce(p_store, l.store) || ')', ''),
    v_total, v_cat, v_date, p_account, p_card,
    coalesce(p_payment_method, case when p_card is not null then 'credit' end), 'paid', null, v_date);
  update public.shopping_lists set transaction_id = v_tx where id = p_list;

  insert into public.price_history (family_id, product_id, store, unit_price, unit, observed_at, list_id)
  select family_id, product_id, coalesce(p_store, l.store), actual_price, unit, v_date, p_list
    from public.shopping_items where list_id = p_list and checked and actual_price is not null and product_id is not null;
  return v_tx;
end $$;

-- Reabre uma compra finalizada: remove o lançamento e o histórico daquela compra.
create or replace function public.reopen_shopping_list(p_list uuid)
returns void language plpgsql as $$
declare l public.shopping_lists;
begin
  select * into l from public.shopping_lists where id = p_list for update;
  if not found then raise exception 'Lista não encontrada.'; end if;
  if not public.is_member(l.family_id) then raise exception 'Sem permissão.'; end if;
  update public.shopping_lists set status = 'open', finalized_at = null, transaction_id = null where id = p_list;
  -- valor zero = remove o lançamento vinculado
  perform public.sync_linked_transaction(l.family_id, 'shopping', p_list, 'expense', 'x', 0, null, null, null, null, null, 'canceled');
  delete from public.price_history where list_id = p_list;
end $$;

-- Reutiliza uma lista anterior (copia os itens, desmarcados).
create or replace function public.duplicate_shopping_list(p_list uuid, p_name text default null)
returns uuid language plpgsql as $$
declare l public.shopping_lists; v_id uuid;
begin
  select * into l from public.shopping_lists where id = p_list;
  if not found then raise exception 'Lista não encontrada.'; end if;
  insert into public.shopping_lists (family_id, name, list_type, store)
  values (l.family_id, coalesce(p_name, l.name), l.list_type, l.store) returning id into v_id;
  insert into public.shopping_items (family_id, list_id, product_id, name, category, quantity, unit, estimated_price, sort_order)
  select family_id, v_id, product_id, name, category, quantity, unit, coalesce(actual_price, estimated_price), sort_order
    from public.shopping_items where list_id = p_list;
  return v_id;
end $$;

create trigger stamp before insert or update on public.shopping_lists for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.shopping_lists for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Patrimônio (bens da residência) e manutenções residenciais
-- -----------------------------------------------------------------------------
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  category text not null default 'other' check (category in
    ('appliance', 'electronics', 'furniture', 'tools', 'sports', 'security', 'other')),
  brand text,
  model text,
  serial_number text,
  purchase_date date,
  purchase_value numeric(14,2) check (purchase_value >= 0),
  location text,
  warranty_until date,
  photo_path text,
  notes text,
  status text not null default 'active' check (status in ('active', 'sold', 'discarded')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assets_family_idx on public.assets (family_id);
alter table public.transactions
  add constraint transactions_asset_fk foreign key (asset_id) references public.assets (id) on delete set null;

create table public.home_maintenances (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  asset_id uuid references public.assets (id) on delete set null,
  maintenance_type text not null check (maintenance_type in
    ('water_tank', 'air_conditioning', 'electrical', 'plumbing', 'painting', 'pest_control',
     'repair', 'filters', 'appliance', 'other')),
  title text not null check (length(trim(title)) between 1 and 120),
  service_date date,
  -- Planejada (sem data de execução) ou realizada.
  status text not null default 'done' check (status in ('planned', 'done', 'canceled')),
  cost numeric(14,2) not null default 0 check (cost >= 0),
  provider text,
  interval_months int check (interval_months > 0),
  next_date date,
  alert_days_before int not null default 15 check (alert_days_before >= 0),
  payment_method text,
  account_id uuid references public.accounts (id) on delete restrict,
  card_id uuid references public.credit_cards (id) on delete restrict,
  paid boolean not null default true,
  receipt_path text,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (account_id is null or card_id is null),
  check (status <> 'done' or service_date is not null)
);
create index home_maintenances_family_idx on public.home_maintenances (family_id, next_date);

create or replace function public.before_home_maintenance()
returns trigger language plpgsql as $$
begin
  if new.asset_id is not null and not exists (select 1 from public.assets where id = new.asset_id and family_id = new.family_id) then
    raise exception 'Bem inválido para esta família.';
  end if;
  if new.status = 'done' and new.interval_months is not null and new.next_date is null then
    new.next_date := (new.service_date + make_interval(months => new.interval_months))::date;
  end if;
  return new;
end $$;

create or replace function public.after_home_maintenance()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    perform public.delete_linked_transaction('home_maintenance', old.id);
    return old;
  end if;
  perform public.sync_linked_transaction(
    new.family_id, 'home_maintenance', new.id, 'expense', 'Manutenção da casa – ' || new.title,
    case when new.status = 'done' then new.cost else 0 end,
    public.category_by_key(new.family_id, 'moradia.manutencao'),
    new.service_date, new.account_id, new.card_id, new.payment_method,
    case when new.paid then 'paid' else 'pending' end, null, null, null, new.asset_id);
  return new;
end $$;

create trigger normalize before insert or update on public.home_maintenances for each row execute function public.before_home_maintenance();
create trigger sync after insert or update or delete on public.home_maintenances for each row execute function public.after_home_maintenance();
create trigger stamp before insert or update on public.home_maintenances for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.home_maintenances for each row execute function public.audit_row();
create trigger stamp before insert or update on public.assets for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.assets for each row execute function public.audit_row();

-- ===================== 0005_docs_notifications.sql =====================
-- =============================================================================
-- 0005_docs_notifications: anexos/documentos (armazenamento privado),
-- notificações internas e preferências de notificação.
-- =============================================================================

-- Arquivo guardado no bucket privado "family-files", no caminho
-- {family_id}/{uuid}-{nome}. O acesso é por URL assinada de curta duração,
-- nunca por URL pública.
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in
    ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 15 * 1024 * 1024),
  -- Central de documentos
  title text,
  doc_category text not null default 'other' check (doc_category in
    ('invoice', 'receipt', 'contract', 'insurance', 'vehicle', 'warranty', 'manual', 'id', 'medical', 'school', 'other')),
  expires_at date,
  tags text[] not null default '{}',
  -- Registro associado (polimórfico): ex. ('transaction', id), ('vehicle', id)
  entity_type text check (entity_type in
    ('transaction', 'vehicle', 'fuel_log', 'vehicle_maintenance', 'vehicle_expense',
     'asset', 'home_maintenance', 'shopping_list', 'goal', 'event', 'task')),
  entity_id uuid,
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = family_id::text),
  check ((entity_type is null) = (entity_id is null))
);
create index attachments_family_idx on public.attachments (family_id, doc_category);
create index attachments_entity_idx on public.attachments (entity_type, entity_id);
create index attachments_search_idx on public.attachments using gin (to_tsvector('portuguese', coalesce(title, '') || ' ' || file_name));
create trigger stamp before insert or update on public.attachments for each row execute function public.stamp_row();
create trigger audit after insert or update or delete on public.attachments for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Notificações internas
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  -- null = para toda a família
  user_id uuid references auth.users (id) on delete cascade,
  type text not null check (type in
    ('bill_due', 'bill_overdue', 'income_overdue', 'invoice_due', 'vehicle_maintenance', 'vehicle_document',
     'event', 'task_overdue', 'budget', 'warranty', 'document', 'goal', 'home_maintenance', 'system')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'danger')),
  title text not null,
  body text,
  link text,
  due_date date,
  -- Chave para não repetir o mesmo alerta (ex.: 'bill_due:<id>:<data>').
  dedupe_key text not null,
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (family_id, dedupe_key)
);
create index notifications_family_idx on public.notifications (family_id, created_at desc) where dismissed_at is null;

-- Preferências por usuário e tipo (ativo e antecedência em dias).
create table public.notification_preferences (
  user_id uuid not null references auth.users (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  type text not null,
  enabled boolean not null default true,
  days_before int check (days_before between 0 and 90),
  primary key (user_id, family_id, type)
);

-- Gera/atualiza os alertas internos da família a partir dos dados reais.
-- Idempotente (dedupe_key). Executado ao abrir o app e pelo agendamento diário.
create or replace function public.refresh_notifications(p_family uuid)
returns int language plpgsql as $$
declare
  s public.family_settings;
  v_today date := public.app_today();
  v_count int := 0;
  v_rows int;
  d_bill int; d_invoice int; d_vm int; d_vd int; d_event int; d_warranty int; d_doc int;
begin
  if not public.is_member(p_family) then raise exception 'Sem permissão.'; end if;
  select * into s from public.family_settings where family_id = p_family;
  d_bill := coalesce((s.alert_days ->> 'bill')::int, 3);
  d_invoice := coalesce((s.alert_days ->> 'invoice')::int, 5);
  d_vm := coalesce((s.alert_days ->> 'vehicle_maintenance')::int, 15);
  d_vd := coalesce((s.alert_days ->> 'vehicle_document')::int, 15);
  d_event := coalesce((s.alert_days ->> 'event')::int, 1);
  d_warranty := coalesce((s.alert_days ->> 'warranty')::int, 30);
  d_doc := coalesce((s.alert_days ->> 'document')::int, 30);

  -- Contas a pagar próximas do vencimento e vencidas (fora do cartão).
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select t.family_id,
         case when t.due_date < v_today then 'bill_overdue' else 'bill_due' end,
         case when t.due_date < v_today then 'danger' else 'warning' end,
         case when t.due_date < v_today then 'Conta vencida: ' else 'Conta a vencer: ' end || t.description,
         'R$ ' || replace(to_char(t.amount, 'FM999G999G990D00'), ',', '.') || ' – vence em ' || to_char(t.due_date, 'DD/MM/YYYY'),
         '/financeiro/lancamentos?id=' || t.id, t.due_date,
         (case when t.due_date < v_today then 'bill_overdue:' else 'bill_due:' end) || t.id || ':' || t.due_date
    from public.transactions t
   where t.family_id = p_family and t.kind = 'expense' and t.status = 'pending' and t.card_id is null
     and t.due_date <= v_today + d_bill and t.visibility = 'shared'
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Receitas atrasadas.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select t.family_id, 'income_overdue', 'warning', 'Receita atrasada: ' || t.description,
         'Prevista para ' || to_char(t.due_date, 'DD/MM/YYYY'), '/financeiro/lancamentos?id=' || t.id, t.due_date,
         'income_overdue:' || t.id || ':' || t.due_date
    from public.transactions t
   where t.family_id = p_family and t.kind = 'income' and t.status = 'pending' and t.due_date < v_today
     and t.visibility = 'shared'
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Faturas de cartão a vencer / vencidas.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select i.family_id, 'invoice_due',
         case when i.due_date < v_today then 'danger' else 'warning' end,
         'Fatura ' || c.name || case when i.due_date < v_today then ' vencida' else ' a vencer' end,
         'Vencimento em ' || to_char(i.due_date, 'DD/MM/YYYY'), '/financeiro/cartoes', i.due_date,
         'invoice:' || i.id || ':' || case when i.due_date < v_today then 'overdue' else 'due' end
    from public.card_invoices i join public.credit_cards c on c.id = i.card_id
   where i.family_id = p_family and i.paid_at is null and i.due_date <= v_today + d_invoice
     and public.invoice_total(i.id) > 0
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Manutenção veicular (plano preventivo).
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select p.family_id, 'vehicle_maintenance',
         case when p.plan_status = 'overdue' then 'danger' else 'warning' end,
         p.label || ' – ' || v.nickname,
         concat_ws(' ou ', 'em ' || to_char(p.next_date, 'DD/MM/YYYY'),
                   'aos ' || replace(to_char(p.next_odometer, 'FM999G999G990'), ',', '.') || ' km'),
         '/veiculos/' || v.id, p.next_date,
         'vm:' || p.id || ':' || coalesce(p.last_done_date::text, '') || ':' || p.plan_status
    from public.v_maintenance_plan_status p join public.vehicles v on v.id = p.vehicle_id
   where p.family_id = p_family and p.plan_status in ('overdue', 'due_soon') and v.status = 'active'
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Documentação/despesas veiculares a vencer.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select e.family_id, 'vehicle_document',
         case when e.due_date < v_today then 'danger' else 'warning' end,
         coalesce(e.description, e.expense_type) || ' – ' || v.nickname,
         'Vencimento em ' || to_char(e.due_date, 'DD/MM/YYYY'), '/veiculos/' || v.id, e.due_date,
         'vd:' || e.id || ':' || e.due_date
    from public.vehicle_expenses e join public.vehicles v on v.id = e.vehicle_id
   where e.family_id = p_family and e.status = 'pending' and e.due_date <= v_today + d_vd
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Compromissos próximos.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select e.family_id, 'event', 'info', 'Compromisso: ' || e.title,
         to_char(e.starts_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), '/agenda',
         (e.starts_at at time zone 'America/Sao_Paulo')::date, 'event:' || e.id || ':' || e.starts_at
    from public.events e
   where e.family_id = p_family and e.visibility = 'shared'
     and (e.starts_at at time zone 'America/Sao_Paulo')::date between v_today and v_today + d_event
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Tarefas atrasadas.
  insert into public.notifications (family_id, user_id, type, severity, title, body, link, due_date, dedupe_key)
  select t.family_id, m.user_id, 'task_overdue', 'warning', 'Tarefa atrasada: ' || t.title,
         'Prevista para ' || to_char(t.due_date, 'DD/MM/YYYY'), '/rotinas', t.due_date,
         'task:' || t.id || ':' || t.due_date
    from public.tasks t left join public.family_members m on m.id = t.assignee_member_id
   where t.family_id = p_family and t.status in ('todo', 'doing') and t.due_date < v_today
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Orçamento: 80% e 100% do limite no mês corrente.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select b.family_id, 'budget', case when b.pct >= 100 then 'danger' else 'warning' end,
         'Orçamento de ' || b.category_name || ': ' || b.pct || '% utilizado',
         'Limite de R$ ' || replace(to_char(b.amount, 'FM999G999G990D00'), ',', '.'), '/financeiro/orcamento', null,
         'budget:' || b.id || ':' || case when b.pct >= 100 then '100' else '80' end
    from (
      select bu.*, c.name as category_name,
             floor(100 * public.category_spent(bu.family_id, bu.category_id, bu.month) / nullif(bu.amount, 0))::int as pct
        from public.budgets bu join public.categories c on c.id = bu.category_id
       where bu.family_id = p_family and bu.month = date_trunc('month', v_today)::date
    ) b
   where b.pct >= 80
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Garantias de bens.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select a.family_id, 'warranty', 'info', 'Garantia terminando: ' || a.name,
         'Válida até ' || to_char(a.warranty_until, 'DD/MM/YYYY'), '/patrimonio', a.warranty_until,
         'warranty:' || a.id || ':' || a.warranty_until
    from public.assets a
   where a.family_id = p_family and a.status = 'active' and a.warranty_until between v_today and v_today + d_warranty
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Manutenção residencial periódica.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select h.family_id, 'home_maintenance', case when h.next_date < v_today then 'danger' else 'warning' end,
         'Manutenção da casa: ' || h.title, 'Prevista para ' || to_char(h.next_date, 'DD/MM/YYYY'),
         '/patrimonio', h.next_date, 'hm:' || h.id || ':' || h.next_date
    from public.home_maintenances h
   where h.family_id = p_family and h.status <> 'canceled' and h.next_date <= v_today + h.alert_days_before
     -- só a mais recente de cada tipo/bem
     and not exists (select 1 from public.home_maintenances h2
                      where h2.family_id = h.family_id and h2.maintenance_type = h.maintenance_type
                        and h2.asset_id is not distinct from h.asset_id and h2.status = 'done'
                        and h2.service_date > coalesce(h.service_date, '-infinity'::date))
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Documentos a vencer.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select d.family_id, 'document', 'warning', 'Documento a vencer: ' || coalesce(d.title, d.file_name),
         'Vence em ' || to_char(d.expires_at, 'DD/MM/YYYY'), '/documentos', d.expires_at,
         'doc:' || d.id || ':' || d.expires_at
    from public.attachments d
   where d.family_id = p_family and d.visibility = 'shared' and d.expires_at <= v_today + d_doc
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Metas com prazo próximo e não concluídas.
  insert into public.notifications (family_id, type, severity, title, body, link, due_date, dedupe_key)
  select g.family_id, 'goal', 'info', 'Prazo da meta se aproximando: ' || g.name,
         'Prazo em ' || to_char(g.target_date, 'DD/MM/YYYY'), '/metas', g.target_date,
         'goal:' || g.id || ':' || g.target_date
    from public.goals g
   where g.family_id = p_family and g.status = 'active'
     and g.target_date <= v_today + coalesce((s.alert_days ->> 'goal')::int, 30)
     and (select coalesce(sum(amount), 0) from public.goal_contributions c where c.goal_id = g.id) < g.target_amount
  on conflict (family_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;

  -- Remove alertas de contas que já foram pagas ou excluídas.
  delete from public.notifications n
   where n.family_id = p_family and n.read_at is null and n.type in ('bill_due', 'bill_overdue', 'income_overdue')
     and not exists (select 1 from public.transactions t
                      where t.id = split_part(n.dedupe_key, ':', 2)::uuid and t.status = 'pending');
  return v_count;
end $$;

-- Gasto (competência) de uma categoria (e subcategorias) num mês, líquido de estornos.
create or replace function public.category_spent(p_family uuid, p_category uuid, p_month date)
returns numeric language sql stable as $$
  select coalesce(sum(case when t.kind = 'refund' then -t.amount else t.amount end), 0)
    from public.transactions t
    join public.categories c on c.id = t.category_id
   where t.family_id = p_family and t.status <> 'canceled' and t.kind in ('expense', 'refund')
     and (c.id = p_category or c.parent_id = p_category)
     and t.competence_date between date_trunc('month', p_month)::date and public.month_end(p_month)
$$;

-- ===================== 0006_functions_security.sql =====================
-- =============================================================================
-- 0006_functions_security: criação de família (com categorias padrão),
-- convites, visões de saldo/cartões, resumo do dashboard, RLS e storage.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Categorias padrão (chamada na criação da família)
-- -----------------------------------------------------------------------------
create or replace function public.seed_family_defaults(p_family uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_parent uuid;
  r record;
  s record;
begin
  insert into public.family_settings (family_id) values (p_family) on conflict do nothing;

  -- Receitas
  for r in select * from (values
    ('Salário', 'salario', 'briefcase'), ('Rendimentos', 'rendimentos', 'trending-up'),
    ('Gratificações', 'gratificacoes', 'gift'), ('Horas extras', 'horas_extras', 'clock'),
    ('Atividade profissional', 'profissional', 'hammer'), ('Aluguéis', 'alugueis', 'home'),
    ('Investimentos', 'investimentos', 'piggy-bank'), ('Reembolsos', 'reembolsos', 'rotate-ccw'),
    ('Receitas eventuais', 'eventuais', 'sparkles'), ('Outras receitas', 'outras', 'circle-plus')
  ) as t(name, key, icon) loop
    insert into public.categories (family_id, kind, name, icon, system_key)
    values (p_family, 'income', r.name, r.icon, 'receita.' || r.key) on conflict do nothing;
  end loop;

  -- Despesas (categoria > subcategorias)
  for r in select * from (values
    ('Moradia', 'moradia', 'house', '#6366f1', array['Aluguel/Financiamento:aluguel', 'Condomínio:condominio', 'Água:agua', 'Energia elétrica:energia', 'Gás:gas', 'Internet:internet', 'Telefone:telefone', 'Manutenção da casa:manutencao', 'IPTU:iptu']),
    ('Casa', 'casa', 'shopping-cart', '#10b981', array['Supermercado:supermercado', 'Limpeza:limpeza', 'Utensílios:utensilios']),
    ('Alimentação', 'alimentacao', 'utensils', '#f59e0b', array['Restaurantes:restaurantes', 'Delivery:delivery', 'Padaria:padaria']),
    ('Saúde', 'saude', 'heart-pulse', '#ef4444', array['Plano de saúde:plano', 'Farmácia:farmacia', 'Consultas e exames:consultas']),
    ('Educação', 'educacao', 'graduation-cap', '#0ea5e9', array['Mensalidade escolar:mensalidade', 'Cursos:cursos', 'Material escolar:material']),
    ('Filhos', 'filhos', 'baby', '#ec4899', array['Roupas:roupas', 'Atividades:atividades', 'Mesada:mesada']),
    ('Veículos', 'veiculos', 'car', '#8b5cf6', array['Combustível:combustivel', 'Manutenção:manutencao', 'Documentação e impostos:documentacao', 'Seguro:seguro', 'Financiamento:financiamento', 'Multas:multas', 'Pedágio e estacionamento:pedagio', 'Lavagem:lavagem', 'Acessórios:acessorios', 'Outros:outros']),
    ('Seguros', 'seguros', 'shield', '#64748b', array['Seguro de vida:vida', 'Seguro residencial:residencial']),
    ('Impostos e taxas', 'impostos', 'landmark', '#78716c', array['Imposto de renda:ir', 'Tarifas bancárias:tarifas']),
    ('Lazer', 'lazer', 'party-popper', '#f97316', array['Passeios:passeios', 'Cinema e shows:eventos']),
    ('Viagens', 'viagens', 'plane', '#14b8a6', array['Hospedagem:hospedagem', 'Passagens:passagens']),
    ('Academia e esportes', 'academia', 'dumbbell', '#22c55e', array[]::text[]),
    ('Assinaturas', 'assinaturas', 'repeat', '#a855f7', array['Streaming:streaming', 'Aplicativos:apps']),
    ('Compras pessoais', 'compras', 'shopping-bag', '#e11d48', array['Roupas e calçados:roupas', 'Eletrônicos:eletronicos', 'Beleza:beleza']),
    ('Animais domésticos', 'pets', 'paw-print', '#d97706', array['Ração:racao', 'Veterinário:veterinario']),
    ('Outras despesas', 'outras', 'circle-ellipsis', '#94a3b8', array[]::text[])
  ) as t(name, key, icon, color, subs) loop
    insert into public.categories (family_id, kind, name, icon, color, system_key)
    values (p_family, 'expense', r.name, r.icon, r.color, r.key)
    on conflict do nothing returning id into v_parent;
    if v_parent is null then
      select id into v_parent from public.categories where family_id = p_family and system_key = r.key;
    end if;
    for s in select split_part(x, ':', 1) as name, split_part(x, ':', 2) as key from unnest(r.subs) x loop
      insert into public.categories (family_id, parent_id, kind, name, icon, color, system_key)
      values (p_family, v_parent, 'expense', s.name, r.icon, r.color, r.key || '.' || s.key)
      on conflict do nothing;
    end loop;
  end loop;
end $$;

-- Cria uma família; o usuário logado vira administrador.
create or replace function public.create_family(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_family uuid; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'É preciso estar logado.'; end if;
  if (select count(*) from public.family_members where user_id = v_uid and role = 'admin') >= 5 then
    raise exception 'Limite de famílias atingido.';
  end if;
  insert into public.families (name, created_by) values (trim(p_name), v_uid) returning id into v_family;
  insert into public.family_members (family_id, user_id, display_name, role, color)
  values (v_family, v_uid, coalesce(nullif(trim(p_display_name), ''), 'Administrador'), 'admin', '#4f46e5');
  perform public.seed_family_defaults(v_family);
  update public.profiles set active_family_id = v_family,
         full_name = coalesce(nullif(full_name, ''), trim(p_display_name))
   where id = v_uid;
  return v_family;
end $$;

-- -----------------------------------------------------------------------------
-- Convites: o administrador gera um link; quem abre (logado com o mesmo
-- e-mail) entra na família.
-- -----------------------------------------------------------------------------
create or replace function public.create_invitation(p_family uuid, p_email text, p_role text default 'member', p_display_name text default null)
returns text language plpgsql security definer set search_path = public as $$
-- 48 caracteres hexadecimais aleatórios (funções nativas, sem extensões).
declare v_token text := left(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 48);
begin
  if not public.is_admin(p_family) then raise exception 'Somente administradores podem convidar.'; end if;
  if p_role not in ('admin', 'member') then raise exception 'Perfil inválido.'; end if;
  if exists (select 1 from public.family_members m join auth.users u on u.id = m.user_id
              where m.family_id = p_family and m.active and lower(u.email) = lower(trim(p_email))) then
    raise exception 'Esta pessoa já faz parte da família.';
  end if;
  -- Revoga convites anteriores pendentes para o mesmo e-mail.
  update public.family_invitations set revoked_at = now()
   where family_id = p_family and lower(email) = lower(trim(p_email)) and accepted_at is null and revoked_at is null;
  insert into public.family_invitations (family_id, email, role, display_name, token_hash)
  values (p_family, lower(trim(p_email)), p_role, nullif(trim(p_display_name), ''), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  return v_token;
end $$;

-- Informações públicas mínimas do convite (para a tela de aceite).
create or replace function public.invitation_info(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('family', f.name, 'email', i.email, 'role', i.role,
    'expired', i.expires_at < now(), 'used', i.accepted_at is not null or i.revoked_at is not null)
  from public.family_invitations i join public.families f on f.id = i.family_id
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  i public.family_invitations;
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
begin
  if v_uid is null then raise exception 'É preciso estar logado.'; end if;
  select * into i from public.family_invitations
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found then raise exception 'Convite inválido.'; end if;
  if i.revoked_at is not null or i.accepted_at is not null then raise exception 'Este convite já foi usado ou cancelado.'; end if;
  if i.expires_at < now() then raise exception 'Este convite expirou. Peça um novo ao administrador.'; end if;
  select email, coalesce(raw_user_meta_data ->> 'full_name', split_part(email, '@', 1)) into v_email, v_name
    from auth.users where id = v_uid;
  if lower(v_email) <> lower(i.email) then
    raise exception 'Este convite foi enviado para outro e-mail (%).', i.email;
  end if;
  insert into public.family_members (family_id, user_id, display_name, role)
  values (i.family_id, v_uid, coalesce(i.display_name, nullif(v_name, ''), 'Integrante'), i.role)
  on conflict (family_id, user_id) do update set active = true, role = excluded.role;
  update public.family_invitations set accepted_at = now(), accepted_by = v_uid where id = i.id;
  update public.profiles set active_family_id = i.family_id where id = v_uid;
  return i.family_id;
end $$;

-- Sair da família (o último administrador não pode sair).
create or replace function public.leave_family(p_family uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.family_members set active = false, user_id = null
   where family_id = p_family and user_id = auth.uid();
  update public.profiles set active_family_id = null where id = auth.uid() and active_family_id = p_family;
end $$;

-- -----------------------------------------------------------------------------
-- Visões (security_invoker: respeitam o RLS de quem consulta)
-- -----------------------------------------------------------------------------

-- Saldo atual de cada conta.
create or replace view public.v_account_balances with (security_invoker = true) as
select a.id, a.family_id, a.name, a.type, a.institution, a.color, a.archived, a.include_in_total,
       a.visibility, a.owner_member_id, a.initial_balance,
  (a.initial_balance
    + coalesce((select sum(case when t.kind = 'expense' then -t.amount else t.amount end)
                  from public.transactions t
                 where t.account_id = a.id and t.status = 'paid'), 0)
    + coalesce((select sum(amount) from public.transfers where to_account_id = a.id), 0)
    - coalesce((select sum(amount) from public.transfers where from_account_id = a.id), 0)
    - coalesce((select sum(amount) from public.invoice_payments where account_id = a.id), 0)
  )::numeric(14,2) as balance
from public.accounts a;

-- Faturas com total, pago e situação.
create or replace view public.v_invoices with (security_invoker = true) as
select i.*, c.name as card_name,
  public.invoice_total(i.id) as total,
  coalesce((select sum(amount) from public.invoice_payments p where p.invoice_id = i.id), 0)::numeric(14,2) as paid_amount,
  case
    when i.paid_at is not null then 'paid'
    when public.app_today() < i.closing_date then 'open'
    when public.app_today() > i.due_date then 'overdue'
    else 'closed' end as status
from public.card_invoices i join public.credit_cards c on c.id = i.card_id;

-- Limite utilizado/disponível: tudo que ainda não foi pago (inclui parcelas futuras).
create or replace view public.v_card_summary with (security_invoker = true) as
select c.*,
  coalesce((select sum(public.invoice_total(i.id)
                      - coalesce((select sum(amount) from public.invoice_payments p where p.invoice_id = i.id), 0))
              from public.card_invoices i where i.card_id = c.id and i.paid_at is null), 0)::numeric(14,2) as limit_used,
  (c.credit_limit - coalesce((select sum(public.invoice_total(i.id)
                      - coalesce((select sum(amount) from public.invoice_payments p where p.invoice_id = i.id), 0))
              from public.card_invoices i where i.card_id = c.id and i.paid_at is null), 0))::numeric(14,2) as limit_available
from public.credit_cards c;

-- -----------------------------------------------------------------------------
-- Resumo do dashboard (um único round-trip, respeita RLS)
-- -----------------------------------------------------------------------------
create or replace function public.dashboard_summary(p_family uuid, p_start date, p_end date)
returns jsonb language plpgsql stable as $$
declare
  v_today date := public.app_today();
  v_len int := p_end - p_start + 1;
  v_prev_start date;
  v_prev_end date;
  r jsonb;
begin
  if not public.is_member(p_family) then raise exception 'Sem permissão.'; end if;
  -- Período anterior: mesmo tamanho (mês completo -> mês anterior completo).
  if p_start = date_trunc('month', p_start)::date and p_end = public.month_end(p_start) then
    v_prev_start := (p_start - interval '1 month')::date;
    v_prev_end := public.month_end(v_prev_start);
  else
    v_prev_start := p_start - v_len;
    v_prev_end := p_start - 1;
  end if;

  with tx as (
    select * from public.transactions
     where family_id = p_family and status <> 'canceled'
  ),
  cur as (
    select
      coalesce(sum(amount) filter (where kind = 'income'), 0) as income,
      coalesce(sum(amount) filter (where kind = 'expense'), 0) - coalesce(sum(amount) filter (where kind = 'refund'), 0) as expense
    from tx where competence_date between p_start and p_end
  ),
  prev as (
    select
      coalesce(sum(amount) filter (where kind = 'income'), 0) as income,
      coalesce(sum(amount) filter (where kind = 'expense'), 0) - coalesce(sum(amount) filter (where kind = 'refund'), 0) as expense
    from tx where competence_date between v_prev_start and v_prev_end
  ),
  cash as (
    select
      coalesce(sum(amount) filter (where kind = 'income'), 0) as income_paid,
      coalesce(sum(amount) filter (where kind = 'expense'), 0) as expense_paid
    from tx where status = 'paid' and card_id is null and paid_date between p_start and p_end
  ),
  inv_paid as (
    select coalesce(sum(amount), 0) as total from public.invoice_payments
     where family_id = p_family and paid_date between p_start and p_end
  )
  select jsonb_build_object(
    'period', jsonb_build_object('start', p_start, 'end', p_end, 'prev_start', v_prev_start, 'prev_end', v_prev_end),
    'income', (select income from cur),
    'expense', (select expense from cur),
    'balance', (select income - expense from cur),
    'prev_income', (select income from prev),
    'prev_expense', (select expense from prev),
    'cash_in', (select income_paid from cash),
    'cash_out', (select expense_paid from cash) + (select total from inv_paid),
    'accounts_total', (select coalesce(sum(balance), 0) from public.v_account_balances
                        where family_id = p_family and not archived and include_in_total),
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'type', type, 'balance', balance, 'color', color) order by name), '[]')
                   from public.v_account_balances where family_id = p_family and not archived),
    'payable', (select coalesce(sum(amount), 0) from tx where kind = 'expense' and status = 'pending' and card_id is null
                  and due_date between p_start and p_end),
    'receivable', (select coalesce(sum(amount), 0) from tx where kind = 'income' and status = 'pending'
                  and due_date between p_start and p_end),
    'overdue_total', (select coalesce(sum(amount), 0) from tx where kind = 'expense' and status = 'pending' and card_id is null and due_date < v_today),
    'overdue_count', (select count(*) from tx where kind = 'expense' and status = 'pending' and card_id is null and due_date < v_today),
    'upcoming', (select coalesce(jsonb_agg(x order by x ->> 'due_date'), '[]') from (
        select jsonb_build_object('id', id, 'description', description, 'amount', amount, 'due_date', due_date, 'kind', kind) as x
          from tx where status = 'pending' and card_id is null and due_date between v_today and v_today + 15
         order by due_date limit 8) u),
    'invoices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'card', card_name, 'due_date', due_date,
                    'total', total, 'paid', paid_amount, 'status', status) order by due_date), '[]')
                   from public.v_invoices where family_id = p_family and paid_at is null and total > 0
                    and due_date <= (date_trunc('month', v_today) + interval '2 months')::date),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('category', name, 'color', color, 'amount', amount) order by amount desc), '[]')
                   from (select coalesce(p.name, c.name, 'Sem categoria') as name, coalesce(p.color, c.color, '#94a3b8') as color,
                                sum(case when t.kind = 'refund' then -t.amount else t.amount end) as amount
                           from tx t left join public.categories c on c.id = t.category_id
                           left join public.categories p on p.id = c.parent_id
                          where t.kind in ('expense', 'refund') and t.competence_date between p_start and p_end
                          group by 1, 2 having sum(case when t.kind = 'refund' then -t.amount else t.amount end) > 0) bc),
    'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', m, 'income', inc, 'expense', exp) order by m), '[]') from (
        select to_char(g.m, 'YYYY-MM') as m,
               coalesce(sum(t.amount) filter (where t.kind = 'income'), 0) as inc,
               coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0) - coalesce(sum(t.amount) filter (where t.kind = 'refund'), 0) as exp
          from generate_series(date_trunc('month', p_end) - interval '11 months', date_trunc('month', p_end), interval '1 month') g(m)
          left join tx t on date_trunc('month', t.competence_date) = g.m
         group by g.m) mm),
    'vehicles_month', (select coalesce(sum(amount), 0) from tx where vehicle_id is not null and kind = 'expense'
                         and competence_date between p_start and p_end),
    'tasks', (select jsonb_build_object(
                'pending', count(*) filter (where status in ('todo', 'doing')),
                'overdue', count(*) filter (where status in ('todo', 'doing') and due_date < v_today),
                'today', count(*) filter (where status in ('todo', 'doing') and due_date = v_today))
              from public.tasks where family_id = p_family),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'starts_at', starts_at, 'category', category) order by starts_at), '[]')
                from (select * from public.events where family_id = p_family and starts_at >= now() - interval '2 hours'
                       order by starts_at limit 5) e),
    'goals', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'target', g.target_amount,
                 'saved', (select coalesce(sum(amount), 0) from public.goal_contributions c where c.goal_id = g.id)) order by g.priority), '[]')
               from public.goals g where g.family_id = p_family and g.status = 'active'),
    'budgets', (select coalesce(jsonb_agg(jsonb_build_object('category', c.name, 'planned', b.amount,
                  'spent', public.category_spent(p_family, b.category_id, b.month))), '[]')
                 from public.budgets b join public.categories c on c.id = b.category_id
                where b.family_id = p_family and b.month = date_trunc('month', p_start)::date)
  ) into r;
  return r;
end $$;

-- -----------------------------------------------------------------------------
-- RLS: habilitado em TODAS as tabelas. Isolamento por família.
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_self on public.profiles for select using (
  id = auth.uid()
  or exists (select 1 from public.family_members a join public.family_members b on a.family_id = b.family_id
              where a.user_id = auth.uid() and a.active and b.user_id = profiles.id and b.active));
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

alter table public.families enable row level security;
create policy families_select on public.families for select using (public.is_member(id));
create policy families_update on public.families for update using (public.is_admin(id)) with check (public.is_admin(id));
create policy families_delete on public.families for delete using (public.is_admin(id));
-- (criação somente pela função create_family)

alter table public.family_members enable row level security;
create policy members_select on public.family_members for select using (public.is_member(family_id));
create policy members_admin_write on public.family_members for insert with check (public.is_admin(family_id) and user_id is null);
create policy members_admin_update on public.family_members for update using (public.is_admin(family_id)) with check (public.is_admin(family_id));
create policy members_admin_delete on public.family_members for delete using (public.is_admin(family_id) and user_id is distinct from auth.uid());

alter table public.family_settings enable row level security;
create policy settings_select on public.family_settings for select using (public.is_member(family_id));
create policy settings_update on public.family_settings for update using (public.is_admin(family_id)) with check (public.is_admin(family_id));

alter table public.family_invitations enable row level security;
create policy invitations_admin on public.family_invitations for select using (public.is_admin(family_id));
create policy invitations_revoke on public.family_invitations for update using (public.is_admin(family_id)) with check (public.is_admin(family_id));

alter table public.audit_logs enable row level security;
create policy audit_admin on public.audit_logs for select using (public.is_admin(family_id));

alter table public.recurrence_exceptions enable row level security;
create policy rec_exc_all on public.recurrence_exceptions for all
  using (exists (select 1 from public.recurrences r where r.id = recurrence_id and public.is_member(r.family_id)))
  with check (exists (select 1 from public.recurrences r where r.id = recurrence_id and public.is_member(r.family_id)));

alter table public.notification_preferences enable row level security;
create policy notif_pref_self on public.notification_preferences for all
  using (user_id = auth.uid() and public.is_member(family_id))
  with check (user_id = auth.uid() and public.is_member(family_id));

alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select
  using (public.is_member(family_id) and (user_id is null or user_id = auth.uid()));
create policy notifications_update on public.notifications for update
  using (public.is_member(family_id) and (user_id is null or user_id = auth.uid()))
  with check (public.is_member(family_id));
create policy notifications_insert on public.notifications for insert with check (public.is_member(family_id));
create policy notifications_delete on public.notifications for delete using (public.is_member(family_id));

-- Política genérica para as tabelas de dados da família:
--   leitura/escrita: integrante com acesso ao módulo;
--   registros "private": somente quem criou;
--   exclusão: administrador ou quem criou o registro.
do $$
declare
  t record;
  has_vis boolean;
  has_creator boolean;
  vis text;
  del text;
begin
  for t in select * from (values
    ('categories', 'finance'), ('accounts', 'finance'), ('credit_cards', 'finance'),
    ('card_invoices', 'finance'), ('transactions', 'finance'), ('transfers', 'finance'),
    ('invoice_payments', 'finance'), ('recurrences', 'finance'), ('budgets', 'finance'),
    ('goals', 'goals'), ('goal_contributions', 'goals'),
    ('vehicles', 'vehicles'), ('fuel_logs', 'vehicles'), ('odometer_readings', 'vehicles'),
    ('vehicle_maintenances', 'vehicles'), ('maintenance_plans', 'vehicles'), ('vehicle_expenses', 'vehicles'),
    ('tasks', 'home'), ('task_items', 'home'), ('events', 'agenda'),
    ('products', 'shopping'), ('shopping_lists', 'shopping'), ('shopping_items', 'shopping'), ('price_history', 'shopping'),
    ('assets', 'assets'), ('home_maintenances', 'assets'), ('attachments', 'documents')
  ) as x(tbl, module) loop
    select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t.tbl and column_name = 'visibility') into has_vis;
    select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t.tbl and column_name = 'created_by') into has_creator;
    vis := case when has_vis then ' and (visibility = ''shared'' or created_by = auth.uid())' else '' end;
    del := case when has_creator then format('public.is_admin(family_id) or (created_by = auth.uid() and public.can_access(family_id, %L))', t.module)
                else format('public.can_access(family_id, %L)', t.module) end;
    execute format('alter table public.%I enable row level security', t.tbl);
    execute format('create policy %I on public.%I for select using (public.can_access(family_id, %L)%s)', t.tbl || '_select', t.tbl, t.module, vis);
    execute format('create policy %I on public.%I for insert with check (public.can_access(family_id, %L))', t.tbl || '_insert', t.tbl, t.module);
    execute format('create policy %I on public.%I for update using (public.can_access(family_id, %L)%s) with check (public.can_access(family_id, %L))', t.tbl || '_update', t.tbl, t.module, vis, t.module);
    execute format('create policy %I on public.%I for delete using (%s)', t.tbl || '_delete', t.tbl, del);
  end loop;
end $$;

-- Integrações entre módulos: um integrante sem acesso ao financeiro ainda
-- precisa que o abastecimento gere a despesa. As funções de sincronização
-- rodam como SECURITY DEFINER, mas só depois que o RLS já validou a escrita
-- no registro de origem (são chamadas por trigger dele).
alter function public.sync_linked_transaction(uuid, text, uuid, text, text, numeric, uuid, date, uuid, uuid, text, text, date, date, uuid, uuid, uuid, text) security definer;
alter function public.sync_linked_transaction(uuid, text, uuid, text, text, numeric, uuid, date, uuid, uuid, text, text, date, date, uuid, uuid, uuid, text) set search_path = public;
alter function public.delete_linked_transaction(text, uuid) security definer;
alter function public.delete_linked_transaction(text, uuid) set search_path = public;
alter function public.invoice_for(uuid, date) security definer;
alter function public.invoice_for(uuid, date) set search_path = public;
-- Funções internas não podem ser chamadas diretamente pela API.
revoke execute on function public.sync_linked_transaction(uuid, text, uuid, text, text, numeric, uuid, date, uuid, uuid, text, text, date, date, uuid, uuid, uuid, text) from public;
revoke execute on function public.delete_linked_transaction(text, uuid) from public;
revoke execute on function public.invoice_for(uuid, date) from public;
revoke execute on function public.seed_family_defaults(uuid) from public;
revoke execute on function public.audit_row() from public;

-- Os triggers executam as funções internas com o papel do dono da tabela?
-- Não: triggers executam com o papel de quem dispara. Por isso as funções
-- internas são SECURITY DEFINER e o EXECUTE é concedido apenas aos papéis
-- que disparam os triggers.
grant execute on function public.sync_linked_transaction(uuid, text, uuid, text, text, numeric, uuid, date, uuid, uuid, text, text, date, date, uuid, uuid, uuid, text) to authenticated;
grant execute on function public.delete_linked_transaction(text, uuid) to authenticated;
grant execute on function public.invoice_for(uuid, date) to authenticated;

-- ===================== 0007_storage.sql =====================
-- =============================================================================
-- 0007_storage: bucket PRIVADO para comprovantes, fotos e documentos.
-- Caminho obrigatório: {family_id}/{arquivo}. Somente integrantes da família
-- (com acesso ao módulo de documentos) leem e gravam. Nada de URL pública:
-- o app gera URLs assinadas de curta duração.
-- (Executado somente quando o schema "storage" do Supabase existe.)
-- =============================================================================
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'Schema storage inexistente (ambiente local de testes): pulando.';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('family-files', 'family-files', false, 15728640,
          array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
  on conflict (id) do update set public = false;

  execute $p$
    create policy family_files_select on storage.objects for select to authenticated
    using (bucket_id = 'family-files' and public.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
  execute $p$
    create policy family_files_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'family-files' and public.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
  execute $p$
    create policy family_files_delete on storage.objects for delete to authenticated
    using (bucket_id = 'family-files' and public.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
end $$;

-- ===================== 0008_cards_budget.sql =====================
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

-- ===================== 0009_odometer_messages.sql =====================
-- =============================================================================
-- 0009 – Mensagens do odômetro no formato brasileiro (9.000 km em vez de 9000.0 km).
-- =============================================================================
create or replace function public.fmt_km(p numeric)
returns text language sql immutable as $$
  select regexp_replace(translate(to_char(p, 'FM999,999,990.0'), ',.', '.,'), ',0$', '') || ' km'
$$;

create or replace function public.validate_odometer(p_vehicle uuid, p_id uuid, p_at timestamptz, p_odometer numeric)
returns void language plpgsql as $$
declare
  v_prev numeric;
  v_next numeric;
  v_acq numeric;
begin
  if p_odometer is null then return; end if;
  select acquisition_odometer into v_acq from public.vehicles where id = p_vehicle;
  if p_odometer < coalesce(v_acq, 0) then
    raise exception 'Odômetro (%) menor que a quilometragem na aquisição (%).', public.fmt_km(p_odometer), public.fmt_km(v_acq) using errcode = 'P0002';
  end if;
  select max(odometer) into v_prev from public.v_odometer_events
   where vehicle_id = p_vehicle and id <> p_id and at < p_at;
  select min(odometer) into v_next from public.v_odometer_events
   where vehicle_id = p_vehicle and id <> p_id and at > p_at;
  if v_prev is not null and p_odometer < v_prev then
    raise exception 'Odômetro (%) menor que um registro anterior (%).', public.fmt_km(p_odometer), public.fmt_km(v_prev) using errcode = 'P0002';
  end if;
  if v_next is not null and p_odometer > v_next then
    raise exception 'Odômetro (%) maior que um registro posterior (%).', public.fmt_km(p_odometer), public.fmt_km(v_next) using errcode = 'P0002';
  end if;
end $$;

commit;
