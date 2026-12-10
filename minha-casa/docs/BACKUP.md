# Backup, restauração e privacidade

## Backups
1. **Supabase (automático):** o plano gratuito mantém backups diários por poucos dias; planos pagos
   oferecem retenção maior e PITR. Confira em *Database → Backups*.
2. **Backup próprio (recomendado, semanal):**
   ```bash
   # Connection string em Project Settings → Database (use a senha do banco; guarde o arquivo em local seguro e criptografado)
   pg_dump "$SUPABASE_DB_URL" --schema=public --schema=auth --format=custom --file=minha-casa-$(date +%F).dump
   ```
   Arquivos do bucket `family-files`: baixe pelo painel (*Storage*) ou pela CLI do Supabase.
3. **Exportação pelo app:** *Configurações → Exportar dados da família (JSON)* e *Lançamentos → CSV*.

## Restauração
1. Crie um projeto Supabase vazio (ou use um banco de homologação).
2. Restaure: `pg_restore --clean --if-exists --no-owner -d "$NOVO_DB_URL" minha-casa-AAAA-MM-DD.dump`
3. Se restaurar só o schema `public` num projeto novo, aplique antes as migrações e use `--data-only`.
4. Reenvie os arquivos do bucket mantendo os mesmos caminhos (`{family_id}/...`).
5. Valide: entre com um usuário, confira saldos das contas e totais de um mês conhecido.
6. Teste a restauração periodicamente em um banco de homologação — **nunca** sobre produção sem backup recente.

## Privacidade (LGPD)
- Finalidade única: funcionamento do app da família; consentimento no cadastro.
- Isolamento por família (RLS), registros privados, permissões por módulo e auditoria de alterações.
- Senhas: gerenciadas pelo Supabase Auth (hash bcrypt); nunca armazenadas pelo app.
- Portabilidade: exportação JSON/CSV. Eliminação: o administrador pode excluir a família
  (`delete from families where id = ...` no SQL Editor, que apaga em cascata todos os dados dela);
  cada usuário pode pedir a exclusão da conta em *Authentication → Users*.
- Documentos ficam em bucket privado, acessados por URL assinada de curta duração.
