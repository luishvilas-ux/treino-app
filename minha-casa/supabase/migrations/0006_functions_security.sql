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
