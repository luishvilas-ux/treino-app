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
