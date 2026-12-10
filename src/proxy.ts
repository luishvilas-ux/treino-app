import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Roda antes de cada requisição:
 *  1. Renova o token de sessão do Supabase (cookies).
 *  2. Redireciona quem não está logado para /login (checagem otimista).
 *
 * A autorização de verdade acontece no servidor (lib/dal.ts) e no banco (RLS).
 */
const PROTECTED_PREFIXES = ["/treinador", "/aluno", "/redefinir-senha"];
const AUTH_PAGES = ["/login", "/esqueci-senha"];

/**
 * Página de diagnóstico quando faltam variáveis de ambiente (ex.: na Vercel).
 * Mostra apenas os NOMES das variáveis, nunca os valores.
 */
function missingConfigResponse(missing: string[]) {
  const items = missing.map((m) => `<li><code>${m}</code></li>`).join("");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Configuração incompleta</title></head>
<body style="font-family:system-ui,sans-serif;max-width:560px;margin:48px auto;padding:0 16px;color:#18181b;line-height:1.5">
<h1 style="font-size:22px">Configuração incompleta</h1>
<p>O app não encontrou estas variáveis de ambiente:</p><ul>${items}</ul>
<p>Na Vercel: <b>Settings → Environment Variables</b>. Confira se os nomes estão exatamente iguais (maiúsculas e <code>_</code>) e se estão marcados para <b>Production</b>. Depois faça um novo deploy (<b>Deployments → ⋯ → Redeploy</b>).</p>
</body></html>`;
  return new NextResponse(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return missingConfigResponse(
      [
        !supabaseUrl && "NEXT_PUBLIC_SUPABASE_URL",
        !supabaseKey && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      ].filter(Boolean) as string[],
    );
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Não coloque código entre createServerClient e getClaims().
  let isLoggedIn = false;
  try {
    const { data } = await supabase.auth.getClaims();
    isLoggedIn = Boolean(data?.claims?.sub);
  } catch (error) {
    // Supabase fora do ar ou chave inválida: segue como "não logado" em vez de derrubar o site.
    console.error("[proxy] Falha ao validar a sessão no Supabase:", error);
  }
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    if (path === "/login" && pathname !== "/") url.searchParams.set("next", pathname + search);
    const redirect = NextResponse.redirect(url);
    // Preserva cookies de sessão renovados.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!isLoggedIn && PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) {
    return redirectTo("/login");
  }
  if (isLoggedIn && AUTH_PAGES.includes(pathname)) {
    return redirectTo("/");
  }

  return response;
}

export const config = {
  matcher: [
    // Tudo, exceto arquivos estáticos e imagens.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
