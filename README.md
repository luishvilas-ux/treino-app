# Treino App

App web (PWA) de prescrição e acompanhamento de treinos de musculação.
Next.js (App Router) + TypeScript + Tailwind CSS + Supabase.

> **Status:** Etapa 2 — login e painel do treinador (alunos, exercícios e fichas). A área do aluno vem na Etapa 3.

## 1. Criar o banco no Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Authentication → Users → Add user**, crie o seu usuário (treinador).
4. Promova-o a treinador no SQL Editor (troque o e-mail):
   ```sql
   update public.profiles set role = 'trainer', full_name = 'Seu Nome'
    where email = 'voce@exemplo.com';
   ```
5. Recomendado: em **Authentication → Sign In / Providers**, desative *Allow new users to sign up*. Os alunos são cadastrados pelo treinador dentro do app.
6. Para o "Esqueci minha senha" funcionar, em **Authentication → URL Configuration**:
   - **Site URL**: o endereço do app (ex.: `http://localhost:3000` em desenvolvimento);
   - **Redirect URLs**: adicione `http://localhost:3000/auth/confirm` (e o equivalente do domínio de produção).

## 2. Configurar as chaves

```bash
cp .env.example .env.local
```

Preencha o `.env.local` com os dados de **Project Settings → API** do Supabase:

| Variável | Onde encontrar | Observação |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave `anon` / *publishable* | Pública (o RLS protege os dados) |
| `SUPABASE_SERVICE_ROLE_KEY` | chave `service_role` / *secret* | **Secreta**, só no servidor. Usada para criar, editar e excluir contas de alunos. Nunca faça commit. |
| `NEXT_PUBLIC_SITE_URL` | endereço público do app | Opcional (links de recuperação de senha) |

O `.env.local` já está no `.gitignore`.

## 3. Rodar localmente

```bash
npm install
npm run dev
```

Acesse http://localhost:3000.

## Como usar (treinador)

1. **Exercícios** → cadastre sua biblioteca (nome, grupo muscular, link do YouTube, dicas).
2. **Alunos → Novo aluno** → defina e-mail e senha inicial (botão de varinha gera uma senha). Envie esses dados ao aluno.
3. **Fichas → Nova ficha** → escolha o aluno e quantas sessões (A, B, C...). No construtor:
   - toque em **Adicionar exercícios** e selecione vários de uma vez (entram na ordem em que você tocar);
   - toque no exercício para ajustar séries, repetições, descanso, carga e observações;
   - use as setas para reordenar exercícios e sessões;
   - **Duplicar** copia a ficha inteira para outro aluno (a cópia nasce inativa para revisão).

## Estrutura

```
src/proxy.ts                 → renova a sessão e protege rotas (antigo "middleware")
src/lib/dal.ts               → quem está logado / requireTrainer() / requireStudent()
src/lib/supabase/            → clientes: navegador, servidor (RLS) e admin (service_role)
src/app/login, esqueci-senha, redefinir-senha, auth/confirm  → autenticação
src/app/treinador/           → painel do treinador (alunos, exercicios, fichas)
src/app/aluno/               → área do aluno (provisória até a Etapa 3)
src/components/ui/           → componentes visuais reutilizáveis
supabase/schema.sql          → tabelas, índices, triggers e políticas RLS
```
