import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { SUPABASE_URL } from "@/lib/env";

/**
 * Cliente com a chave service_role: IGNORA o RLS.
 * Use somente no servidor e somente depois de verificar a permissão do
 * usuário com o cliente normal (ex.: confirmar que o aluno pertence ao
 * treinador logado). Hoje é usado apenas para criar/alterar/remover contas
 * de alunos no Supabase Auth.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY não configurada no .env.local (veja o README).");
  }
  return createClient<Database>(SUPABASE_URL, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
