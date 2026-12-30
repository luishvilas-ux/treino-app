-- Reversão da migração 010 (questionários). Treinos e fichas ficam intactos.
drop table if exists public.student_questionnaires;
drop function if exists private.protect_student_questionnaire();
