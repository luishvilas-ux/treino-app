-- Reversão da 005: remove só as reações do treinador (os treinos não são tocados).
drop table if exists public.workout_reactions;
drop function if exists private.fill_workout_reaction();
