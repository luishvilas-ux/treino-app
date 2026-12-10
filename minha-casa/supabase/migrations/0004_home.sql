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
