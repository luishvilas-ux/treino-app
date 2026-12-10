# Minha Casa – Central de Gestão Familiar

Aplicativo web responsivo (PWA, instalável no Android e iOS) para a gestão financeira,
patrimonial, doméstica e das rotinas de uma família.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase
(Postgres + Auth + Storage, com RLS). Custo: camadas gratuitas do Supabase e da Vercel.

> **Status:** Fases 1 (fundação), 2 (financeiro: lançamentos, contas, cartões, faturas, orçamento,
> categorias) e 3 (veículos) concluídas. O banco de dados de **todos** os módulos já está pronto e
> testado; as telas das fases seguintes estão no [ROADMAP](ROADMAP.md).

| Desktop | Celular | Escuro |
|---|---|---|
| ![](docs/screenshots/04-dashboard-desktop.png) | ![](docs/screenshots/05-dashboard-mobile.png) | ![](docs/screenshots/07-dashboard-dark.png) |

## 1. Criar o banco no Supabase

1. Crie um projeto **novo** em [supabase.com](https://supabase.com) (não reutilize o projeto de outro app).
2. Em **SQL Editor → New query**, cole todo o conteúdo de
   [`supabase/instalacao_completa.sql`](supabase/instalacao_completa.sql) e clique em **Run**
   (uma única vez, num projeto novo). Ele reúne as migrações `0001` … `0009` numa transação.
   Alternativa: rodar os arquivos de [`supabase/migrations`](supabase/migrations) na ordem, ou a
   CLI (`supabase link` + `supabase db push`). Para gerar o arquivo de novo:
   `npm run db:bundle`.
3. **Authentication → URL Configuration**:
   - *Site URL*: endereço do app (ex.: `http://localhost:3000`);
   - *Redirect URLs*: `http://localhost:3000/auth/confirm` e o equivalente do domínio de produção.
4. **Authentication → Providers → Email**: mantenha *Confirm email* ativado em produção.
   Recomendado: senha mínima de 8 caracteres e *Leaked password protection*.
5. A migração `0007_storage.sql` cria o bucket **privado** `family-files` (comprovantes e documentos).

## 2. Configurar as variáveis

```bash
cp .env.example .env.local
```

| Variável | Onde encontrar | Observação |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API | pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave `anon`/*publishable* | pública (o RLS protege os dados) |
| `NEXT_PUBLIC_SITE_URL` | endereço do app | opcional (links de e-mail e convites) |

O app **não usa** a chave `service_role`: toda operação passa pelo RLS do usuário logado.

## 3. Rodar localmente

```bash
npm install
npm run dev        # http://localhost:3000
```

Primeiro acesso: **Criar conta** → **Criar família** (categorias padrão são criadas) →
**Família → Convidar** gera um link (válido por 7 dias, uso único) para os demais integrantes.

## 4. Testes

| Comando | O que valida |
|---|---|
| `npm test` | unitários: dinheiro em centavos, datas/fuso, consumo tanque cheio a tanque cheio |
| `npm run test:db` | regras de negócio e segurança no Postgres (saldos, transferências, faturas, parcelas, pagamento sem dupla contagem, estornos, recorrências, orçamento, veículos e odômetro, integrações, compras, tarefas, notificações, RLS, convites, permissões) — requer Postgres local: `PGHOST=/tmp PGPORT=54329 npm run test:db` |
| `npm run test:e2e` | fluxo completo no navegador contra um ambiente local (ver [`tests/e2e/stack`](tests/e2e/stack/README.md)) |
| `npm run typecheck` / `npm run lint` / `npm run build` | tipos, lint e build |

Os testes usam **somente dados fictícios** em bancos descartáveis.

## 5. Implantação (Vercel)

1. Importe o repositório na Vercel com **Root Directory = `minha-casa`**.
2. Cadastre as variáveis do item 2 (Production e Preview — use um projeto Supabase separado para Preview/testes).
3. Atualize *Site URL* e *Redirect URLs* no Supabase com o domínio final.
4. Instalação no celular: abra o site → *Adicionar à tela inicial* (Android/Chrome e iOS/Safari).

## 6. Backup, restauração e LGPD

Ver [docs/BACKUP.md](docs/BACKUP.md). Cada usuário pode exportar os dados da família em JSON
(**Configurações → Exportar dados**) e os lançamentos em CSV.

## Documentação

- [docs/DATABASE.md](docs/DATABASE.md) – estrutura do banco e regras de negócio
- [ROADMAP.md](ROADMAP.md) – fases, concluído e pendente
- [CHANGELOG.md](CHANGELOG.md) – versões
- [CLAUDE.md](CLAUDE.md) – regras permanentes do projeto
