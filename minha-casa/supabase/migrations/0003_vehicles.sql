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
