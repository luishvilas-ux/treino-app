-- =============================================================================
-- 006 — Frases motivacionais do treinador (mostradas ao aluno ao terminar o treino)
-- Rodar no Supabase: SQL Editor → colar tudo → Run. Pode rodar mais de uma vez.
-- Não altera nem apaga dados existentes. Reversão: 006_frases_down.sql.
-- =============================================================================

create table if not exists public.motivational_quotes (
  id          uuid primary key default gen_random_uuid(),
  trainer_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  text        text not null check (char_length(btrim(text)) between 3 and 280),
  author      text check (char_length(author) <= 80),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.motivational_quotes is 'Frases do treinador. Uma frase ativa é sorteada e mostrada ao aluno ao finalizar o treino.';

create index if not exists idx_quotes_trainer on public.motivational_quotes (trainer_id, is_active);

-- O dono não muda depois de criada.
create or replace function private.protect_motivational_quote()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.trainer_id := old.trainer_id;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists trg_quotes_protect on public.motivational_quotes;
create trigger trg_quotes_protect
  before update on public.motivational_quotes
  for each row execute function private.protect_motivational_quote();

drop trigger if exists trg_quotes_updated_at on public.motivational_quotes;
create trigger trg_quotes_updated_at
  before update on public.motivational_quotes
  for each row execute function private.set_updated_at();

alter table public.motivational_quotes enable row level security;
revoke all on public.motivational_quotes from anon;
grant select, insert, update, delete on public.motivational_quotes to authenticated;
grant all on public.motivational_quotes to service_role;

drop policy if exists "frases: treinador vê as suas"          on public.motivational_quotes;
drop policy if exists "frases: aluno vê as ativas do treinador" on public.motivational_quotes;
drop policy if exists "frases: treinador cria"                on public.motivational_quotes;
drop policy if exists "frases: treinador altera"              on public.motivational_quotes;
drop policy if exists "frases: treinador apaga"               on public.motivational_quotes;

create policy "frases: treinador vê as suas"
  on public.motivational_quotes for select to authenticated
  using (trainer_id = (select auth.uid()));

create policy "frases: aluno vê as ativas do treinador"
  on public.motivational_quotes for select to authenticated
  using (is_active and trainer_id = private.my_trainer_id() and private.is_active_student());

create policy "frases: treinador cria"
  on public.motivational_quotes for insert to authenticated
  with check (trainer_id = (select auth.uid()) and private.is_trainer());

create policy "frases: treinador altera"
  on public.motivational_quotes for update to authenticated
  using      (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid()));

create policy "frases: treinador apaga"
  on public.motivational_quotes for delete to authenticated
  using (trainer_id = (select auth.uid()));
