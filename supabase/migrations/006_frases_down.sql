-- Reversão da 006: remove só as frases motivacionais.
drop table if exists public.motivational_quotes;
drop function if exists private.protect_motivational_quote();
