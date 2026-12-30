-- Reversão da migração 011. As fichas ficam intactas.
alter table public.student_questionnaires drop column if exists plan_id;
