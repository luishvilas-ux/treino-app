-- =============================================================================
-- Migração 012: link do Claude do treinador
-- -----------------------------------------------------------------------------
-- claude_url: conversa fixada ou Projeto do Claude onde o treinador monta as fichas.
-- O botão "Copiar pedido e abrir o Claude" abre este endereço. Só aceita claude.ai.
-- Idempotente. Reversão: 012_claude_url_down.sql
-- =============================================================================
alter table public.trainer_settings
  add column if not exists claude_url text
  check (claude_url is null or claude_url ~ '^https://claude\.ai/');
comment on column public.trainer_settings.claude_url is 'Link da conversa ou Projeto do Claude onde o treinador monta as fichas (botão "Abrir o Claude").';
