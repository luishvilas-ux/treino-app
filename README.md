# Treino App

App web (PWA) de prescrição e acompanhamento de treinos de musculação.
Next.js (App Router) + TypeScript + Tailwind CSS + Supabase.

> **Status:** Etapa 1: projeto inicializado e banco de dados definido. As telas vêm nas próximas etapas.

## 1. Criar o banco no Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Authentication → Users → Add user**, crie o seu usuário (treinador).
4. Promova-o a treinador no SQL Editor (troque o e-mail):
   ```sql
   update public.profiles set role = 'trainer', full_name = 'Seu Nome'
    where email = 'voce@exemplo.com';
   ```
5. Recomendado: em **Authentication → Sign In / Providers**, desative *Allow new users to sign up*. Os alunos serão cadastrados pelo treinador dentro do app.

## 2. Configurar as chaves

```bash
cp .env.example .env.local
```

Preencha o `.env.local` com os dados de **Project Settings → API** do Supabase:

| Variável | Onde encontrar | Observação |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave `anon` / *publishable* | Pública (o RLS protege os dados) |
| `SUPABASE_SERVICE_ROLE_KEY` | chave `service_role` / *secret* | **Secreta**, só no servidor. Nunca faça commit. |

O `.env.local` já está no `.gitignore`.

## 3. Rodar localmente

```bash
npm install
npm run dev
```

Acesse http://localhost:3000.

## Estrutura

```
src/app/              → páginas (Next.js App Router)
supabase/schema.sql   → tabelas, índices, triggers e políticas RLS
.env.example          → modelo das variáveis de ambiente
```
