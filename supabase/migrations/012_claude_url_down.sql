-- Reversão da migração 012.
alter table public.trainer_settings drop column if exists claude_url;
