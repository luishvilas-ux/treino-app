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

1. **Exercícios** → toque em **Banco de exercícios** para importar exercícios prontos (com dicas de execução) ou cadastre os seus. Para colocar vídeo, edite o exercício: há um atalho que busca o vídeo no YouTube.
2. **Alunos → Novo aluno** → defina e-mail e senha inicial (botão de varinha gera uma senha). Envie esses dados ao aluno.
3. **Fichas → Nova ficha** → escolha o aluno e quantas sessões (A, B, C...). No construtor:
   - toque em **Adicionar exercícios** e selecione vários de uma vez (entram na ordem em que você tocar);
   - toque no exercício para ajustar séries, repetições, descanso, carga e observações;
   - use as setas para reordenar exercícios e sessões;
   - **Duplicar** copia a ficha inteira para outro aluno (a cópia nasce inativa para revisão).

4. No **Início** e na página de cada aluno aparecem os últimos treinos; toque num treino para ver cada série, carga e repetição registradas.

### Gerar ficha com IA (opcional)

Em **Fichas → Gerar com IA**, escolha o aluno, o número de sessões, o nível, o tempo e os equipamentos. A IA (Claude, da Anthropic) monta um rascunho usando o objetivo, as restrições e a idade do aluno (nome, e-mail e telefone **não** são enviados) e a sua biblioteca de exercícios. A ficha nasce **inativa**: revise, ajuste e ative.

Para ligar: crie uma chave em **console.anthropic.com** (é preciso colocar créditos; cada ficha custa poucos centavos de dólar), cadastre na Vercel como `ANTHROPIC_API_KEY` (deixe marcada como secreta/Sensitive) e faça um novo deploy.

### Treinar você também ("Meus treinos")

Requer a migração `supabase/migrations/007_treinador_treina.sql` (rodar uma vez no SQL Editor; reversão em `007_treinador_treina_down.sql`).

1. **Fichas → Nova ficha**, no campo *Aluno* escolha **Eu (meus treinos)** e deixe a ficha **ativa**. Também dá para copiar uma ficha modelo ou de aluno para você ("Para qual aluno?" → *Eu*).
2. No menu, abra **Meus treinos**: são as mesmas telas do aluno (treino do dia, registro com descanso, cargas, conquistas, histórico). O botão **Painel** volta para a área do treinador.
3. Seus treinos não entram nas listas e contagens dos alunos (Início, Painel do mês, feedbacks).

## Como usar (aluno)

1. Entre com o e-mail e a senha que o treinador enviou.
2. **No celular**, instale o app: no iPhone (Safari) toque em *Compartilhar → Adicionar à Tela de Início*; no Android (Chrome) toque em *⋮ → Instalar app*.
3. Escolha o treino do dia (o app sugere o próximo da sequência) e toque em **Iniciar treino**.
4. Em cada série, confira a carga (já vem preenchida com a última usada) e toque no ✓. O cronômetro de descanso começa sozinho e avisa com som/vibração.
5. No fim, toque em **Finalizar treino**, marque o esforço (1–10) e deixe um comentário se quiser.
6. Em **Histórico** ficam todos os treinos concluídos.

## Estrutura

```
src/proxy.ts                 → renova a sessão e protege rotas (antigo "middleware")
src/lib/dal.ts               → quem está logado / requireTrainer() / requireStudent()
src/lib/supabase/            → clientes: navegador, servidor (RLS) e admin (service_role)
src/app/login, esqueci-senha, redefinir-senha, auth/confirm  → autenticação
src/app/treinador/           → painel do treinador (alunos, exercicios, fichas)
src/app/treinador/treinos/   → detalhe de um treino realizado (visão do treinador)
src/app/aluno/               → área do aluno: treinos, registro (/registro), histórico
src/app/manifest.ts          → PWA (instalar na tela inicial); ícones em public/
src/components/ui/           → componentes visuais reutilizáveis
supabase/schema.sql          → tabelas, índices, triggers e políticas RLS
```

## Feed da turma e compartilhar treino

- **Ativar:** rode `supabase/migrations/008_feed.sql` no Supabase (SQL Editor → colar → Run). Para desfazer: `008_feed_down.sql` (os treinos não são apagados).
- **Quem vê:** só os alunos do mesmo treinador que **escolherem participar** (menu "Feed"), e o treinador. Aparecem só os treinos concluídos depois de entrar.
- **O que aparece:** nome, treino, dia, duração, quantidade de exercícios e séries e recordes. Nunca dores, observações, esforço, peso, medidas, fotos ou avaliações.
- **Comentários e 🔥:** quem participa pode comentar e curtir. O autor e o dono do treino podem apagar o comentário, e o treinador pode apagar qualquer um e tirar alguém do feed. O dono recebe um aviso, sem o texto do comentário.
- **Compartilhar:** no treino (Histórico) ou no feed, o botão gera uma imagem de Story (1080×1920) só do próprio treino. No celular, abre o menu do aparelho (Instagram, WhatsApp...). No computador, mostra a imagem para baixar.
- Fonte da imagem: Geist (licença OFL, em `assets/fonts`).

## Metas, desafios e modo offline (migração 009)

- **Metas do aluno** (`/aluno/metas`): até 4 metas, de frequência ("3× por semana") ou de carga ("60 kg no supino"), com anel de progresso no Início.
- **Desafios da turma**: o treinador cria no Feed ("Dezembro: 12 treinos"). Só quem participa do feed vê e aparece no ranking (o ranking pode ser desligado). Só contam treinos feitos depois de entrar no feed.
- Rode `supabase/migrations/009_metas_desafios.sql` no SQL Editor do Supabase. Para desfazer: `009_metas_desafios_down.sql`. Sem a migração, metas e desafios simplesmente não aparecem.
- **Resumo semanal no WhatsApp**: no Início do treinador, "Mensagem para a turma" (cita pelo nome só quem participa do feed) e, em "Alunos sumidos", um botão para mandar mensagem particular.
- **Instalar app**: botão de um toque no Android e passo a passo no iPhone (Início).
- **Mini-gráfico**: no registro do treino, toque no nome do exercício para ver as últimas cargas.
- **Offline**: o app guarda no aparelho a ficha, os treinos e o histórico recente; sem sinal, abre a última versão salva. Sair da conta apaga essas cópias.
