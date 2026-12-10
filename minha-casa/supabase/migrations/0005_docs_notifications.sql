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
