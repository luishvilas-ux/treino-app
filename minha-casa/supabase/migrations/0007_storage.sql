-- =============================================================================
-- 0007_storage: bucket PRIVADO para comprovantes, fotos e documentos.
-- Caminho obrigatório: {family_id}/{arquivo}. Somente integrantes da família
-- (com acesso ao módulo de documentos) leem e gravam. Nada de URL pública:
-- o app gera URLs assinadas de curta duração.
-- (Executado somente quando o schema "storage" do Supabase existe.)
-- =============================================================================
do $$
begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'Schema storage inexistente (ambiente local de testes): pulando.';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('family-files', 'family-files', false, 15728640,
          array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
  on conflict (id) do update set public = false;

  execute $p$
    create policy family_files_select on storage.objects for select to authenticated
    using (bucket_id = 'family-files' and public.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
  execute $p$
    create policy family_files_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'family-files' and public.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
  execute $p$
    create policy family_files_delete on storage.objects for delete to authenticated
    using (bucket_id = 'family-files' and public.is_member(((storage.foldername(name))[1])::uuid))
  $p$;
end $$;
