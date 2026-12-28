-- Reversão da migração 009 (metas e desafios). Treinos e feed ficam intactos.
drop function if exists public.challenge_board(uuid);
drop table if exists public.feed_challenges;
drop table if exists public.student_goals;
drop function if exists private.fill_feed_challenge();
drop function if exists private.limit_student_goals();
drop function if exists private.protect_student_goal();
