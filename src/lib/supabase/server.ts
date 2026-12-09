import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import type { Database } from "@/lib/database.types";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Age em nome do usuário logado: todas as consultas passam pelo RLS.
 * Crie um novo cliente a cada requisição (não reutilize entre requisições).
 */
export async function createClient() {
  const cookieStore = await cookies();
  // O cliente lê o relógio (validade da sessão): marca o resto como dinâmico.
  await io();

  return createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado de um Server Component (cookies somente leitura).
          // Sem problema: o proxy.ts renova a sessão a cada requisição.
        }
      },
    },
  });
}
