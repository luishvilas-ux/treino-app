-- =============================================================================
-- REVERSÃO da 004 — Feedback e Evolução do Aluno
-- ATENÇÃO: apaga os feedbacks, as análises, as configurações do módulo e os
-- avisos internos. Faça um backup antes (Supabase → Database → Backups) ou
-- exporte as tabelas plan_feedbacks e feedback_reviews.
-- Fichas, alunos, treinos e demais dados NÃO são afetados.
-- =============================================================================
drop trigger if exists trg_app_notifications_protect on public.app_notifications;
drop function if exists private.protect_app_notification();
drop trigger if exists trg_plan_feedbacks_fill on public.plan_feedbacks;
drop function if exists private.fill_plan_feedback();
drop table if exists public.feedback_reviews;
drop function if exists private.can_manage_feedback(uuid);
drop table if exists public.plan_feedbacks;
drop table if exists public.app_notifications;
drop table if exists public.trainer_settings;
alter table public.workout_plans drop column if exists previous_plan_id;
