-- =============================================================================
-- 008 — Feed de treinos entre os alunos do mesmo treinador
-- Rodar no Supabase: SQL Editor → colar tudo → Run. Pode rodar mais de uma vez.
-- Não altera nem apaga dados existentes. Reversão: 008_feed_down.sql.
--
-- Privacidade:
--  • Só aparece no feed quem ESCOLHER participar (feed_members), e só os treinos
--    concluídos DEPOIS de entrar.
--  • Cada um vê só o feed do próprio grupo (alunos do mesmo treinador + o treinador).
--  • O feed não lê dores, observações, esforço, cargas, medidas nem avaliações: a
--    função feed_posts devolve só nome, treino, dia, duração, contagens e recordes.
--  • O treinador pode apagar qualquer comentário do grupo e tirar alguém do feed.
-- =============================================================================

-- ----------------------------------------------------------------------------- participantes
create table if not exists public.feed_members (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now()
);
comment on table public.feed_members is 'Quem escolheu mostrar os próprios treinos no feed do grupo (trainer_id = grupo).';
create index if not exists idx_feed_members_group on public.feed_members (trainer_id);

-- Grupo do usuário logado: o próprio id (treinador ativo) ou o treinador do aluno ativo.
create or replace function private.feed_group()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_trainer() then (select auth.uid())
    when private.is_active_student() then private.my_trainer_id()
  end;
$$;

-- O grupo e a data de entrada vêm sempre do servidor.
create or replace function private.fill_feed_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.trainer_id := private.feed_group();
  new.joined_at := now();
  return new;
end;
$$;

drop trigger if exists trg_feed_members_fill on public.feed_members;
create trigger trg_feed_members_fill
  before insert on public.feed_members
  for each row execute function private.fill_feed_member();

-- O usuário logado pode ver o feed? (treinador sempre; aluno só se participar)
create or replace function private.can_use_feed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.feed_group() is not null
     and (private.is_trainer()
          or exists (select 1 from public.feed_members m
                      where m.user_id = (select auth.uid()) and m.trainer_id = private.feed_group()));
$$;

-- O treino p_log está no feed que o usuário logado pode ver?
create or replace function private.can_see_feed_log(p_log uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_use_feed() and exists (
    select 1
      from public.workout_logs l
      join public.feed_members m on m.user_id = l.student_id
      join public.profiles p on p.id = l.student_id
     where l.id = p_log
       and l.finished_at is not null
       and l.finished_at >= m.joined_at
       and m.trainer_id = private.feed_group()
       and p.is_active
       -- o dono ainda pertence ao grupo (aluno do treinador, ou o próprio treinador)
       and ((p.role = 'student' and p.trainer_id = m.trainer_id) or (p.role = 'trainer' and p.id = m.trainer_id))
  );
$$;

-- Dono do treino (para o dono poder apagar comentários no próprio treino).
create or replace function private.feed_log_owner(p_log uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select student_id from public.workout_logs where id = p_log;
$$;

grant execute on function private.feed_group(), private.can_use_feed(), private.can_see_feed_log(uuid), private.feed_log_owner(uuid) to authenticated;

-- ----------------------------------------------------------------------------- comentários
create table if not exists public.feed_comments (
  id             uuid primary key default gen_random_uuid(),
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  author_id      uuid not null references public.profiles (id) on delete cascade,
  body           text not null check (char_length(btrim(body)) between 1 and 300),
  created_at     timestamptz not null default now()
);
comment on table public.feed_comments is 'Comentários no feed de treinos (até 300 caracteres).';
create index if not exists idx_feed_comments_log on public.feed_comments (workout_log_id, created_at);

-- ----------------------------------------------------------------------------- curtidas
create table if not exists public.feed_likes (
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (workout_log_id, user_id)
);
comment on table public.feed_likes is 'Curtidas (🔥) no feed de treinos.';

-- ----------------------------------------------------------------------------- permissões
alter table public.feed_members  enable row level security;
alter table public.feed_comments enable row level security;
alter table public.feed_likes    enable row level security;
revoke all on public.feed_members, public.feed_comments, public.feed_likes from anon;
grant select, insert, delete on public.feed_members, public.feed_comments, public.feed_likes to authenticated;
grant all on public.feed_members, public.feed_comments, public.feed_likes to service_role;

drop policy if exists "feed: vê a própria participação"     on public.feed_members;
drop policy if exists "feed: entra no feed"                 on public.feed_members;
drop policy if exists "feed: sai ou treinador remove"       on public.feed_members;
create policy "feed: vê a própria participação"
  on public.feed_members for select to authenticated
  using (user_id = (select auth.uid()) or (private.is_trainer() and trainer_id = (select auth.uid())));
create policy "feed: entra no feed"
  on public.feed_members for insert to authenticated
  with check (user_id = (select auth.uid()) and private.feed_group() is not null);
create policy "feed: sai ou treinador remove"
  on public.feed_members for delete to authenticated
  using (user_id = (select auth.uid()) or (private.is_trainer() and trainer_id = (select auth.uid())));

drop policy if exists "comentários: quem vê o treino lê"   on public.feed_comments;
drop policy if exists "comentários: quem vê o treino cria" on public.feed_comments;
drop policy if exists "comentários: autor, dono ou treinador apaga" on public.feed_comments;
create policy "comentários: quem vê o treino lê"
  on public.feed_comments for select to authenticated
  using (private.can_see_feed_log(workout_log_id));
create policy "comentários: quem vê o treino cria"
  on public.feed_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_see_feed_log(workout_log_id));
create policy "comentários: autor, dono ou treinador apaga"
  on public.feed_comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or (private.can_see_feed_log(workout_log_id)
        and (private.feed_log_owner(workout_log_id) = (select auth.uid()) or private.is_trainer()))
  );

drop policy if exists "curtidas: quem vê o treino lê"  on public.feed_likes;
drop policy if exists "curtidas: quem vê o treino curte" on public.feed_likes;
drop policy if exists "curtidas: tira a própria"       on public.feed_likes;
create policy "curtidas: quem vê o treino lê"
  on public.feed_likes for select to authenticated
  using (private.can_see_feed_log(workout_log_id));
create policy "curtidas: quem vê o treino curte"
  on public.feed_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_see_feed_log(workout_log_id));
create policy "curtidas: tira a própria"
  on public.feed_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------- aviso de comentário
-- Avisa o dono do treino (sem repetir o texto do comentário no aviso).
create or replace function private.notify_feed_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_session text;
  v_author text;
begin
  select l.student_id, l.session_name into v_owner, v_session from public.workout_logs l where l.id = new.workout_log_id;
  if v_owner is null or v_owner = new.author_id then
    return new;
  end if;
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'Alguém') into v_author
    from public.profiles where id = new.author_id;
  insert into public.app_notifications (user_id, kind, title, body, url, dedupe_key)
  values (v_owner, 'feed_comment', v_author || ' comentou no seu treino',
          coalesce(nullif(v_session, ''), 'Treino'), '/aluno/feed#t-' || new.workout_log_id,
          'feed_comment:' || new.id)
  on conflict (user_id, dedupe_key) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_feed_comments_notify on public.feed_comments;
create trigger trg_feed_comments_notify
  after insert on public.feed_comments
  for each row execute function private.notify_feed_comment();

-- ----------------------------------------------------------------------------- leitura do feed
-- Devolve só o que pode aparecer no feed. Nada de dores, observações, esforço ou cargas.
create or replace function public.feed_posts(p_before timestamptz default null, p_limit int default 20)
returns table (
  log_id        uuid,
  author_id     uuid,
  author_name   text,
  session_name  text,
  finished_at   timestamptz,
  duration_min  int,
  exercises     int,
  sets_done     int,
  records       int,
  likes         int,
  liked         boolean,
  comments      int,
  is_mine       boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as uid, private.feed_group() as grp)
  select
    l.id,
    l.student_id,
    p.full_name,
    coalesce(nullif(l.session_name, ''), 'Treino'),
    l.finished_at,
    greatest(0, round(extract(epoch from (l.finished_at - l.started_at)) / 60))::int,
    (select count(distinct coalesce(s.exercise_id::text, s.exercise_name))::int
       from public.set_logs s where s.workout_log_id = l.id and s.completed),
    (select count(*)::int from public.set_logs s where s.workout_log_id = l.id and s.completed),
    (select count(*)::int from (
       select s.exercise_id, max(s.load_kg) as best
         from public.set_logs s
        where s.workout_log_id = l.id and s.completed and s.exercise_id is not null and s.load_kg > 0
        group by s.exercise_id
     ) b
     where b.best > (
       select max(s2.load_kg) from public.set_logs s2
         join public.workout_logs l2 on l2.id = s2.workout_log_id
        where l2.student_id = l.student_id and l2.started_at < l.started_at
          and s2.exercise_id = b.exercise_id and s2.completed
     )),
    (select count(*)::int from public.feed_likes k where k.workout_log_id = l.id),
    exists (select 1 from public.feed_likes k where k.workout_log_id = l.id and k.user_id = me.uid),
    (select count(*)::int from public.feed_comments c where c.workout_log_id = l.id),
    l.student_id = me.uid
  from me
  join public.feed_members m on m.trainer_id = me.grp
  join public.profiles p on p.id = m.user_id and p.is_active
   and ((p.role = 'student' and p.trainer_id = m.trainer_id) or (p.role = 'trainer' and p.id = m.trainer_id))
  join public.workout_logs l on l.student_id = m.user_id
   and l.finished_at is not null and l.finished_at >= m.joined_at
  where private.can_use_feed()
    and (p_before is null or l.finished_at < p_before)
  order by l.finished_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Comentários de um treino do feed, com o primeiro nome do autor.
create or replace function public.feed_comment_list(p_log uuid)
returns table (id uuid, author_id uuid, author_name text, body text, created_at timestamptz, can_delete boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.author_id, p.full_name, c.body, c.created_at,
         c.author_id = (select auth.uid())
           or private.feed_log_owner(c.workout_log_id) = (select auth.uid())
           or private.is_trainer()
    from public.feed_comments c
    join public.profiles p on p.id = c.author_id
   where c.workout_log_id = p_log and private.can_see_feed_log(p_log)
   order by c.created_at;
$$;

revoke all on function public.feed_posts(timestamptz, int), public.feed_comment_list(uuid) from public, anon;
grant execute on function public.feed_posts(timestamptz, int), public.feed_comment_list(uuid) to authenticated;
