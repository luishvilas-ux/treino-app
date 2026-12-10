# Regras permanentes – Minha Casa

## Projeto
- App de gestão familiar em `minha-casa/` (independente do `treino-app` na raiz do repositório).
- Next.js 16 tem mudanças incompatíveis com versões antigas: consulte `node_modules/next/dist/docs/`
  antes de usar APIs do Next (ex.: `proxy.ts` substitui `middleware.ts`; `params`/`searchParams` são Promises;
  tipos globais `PageProps<"/rota">` e `LayoutProps`).
- Idioma da interface: português do Brasil. Moeda BRL. Datas DD/MM/AAAA. Fuso America/Sao_Paulo
  (`lib/dates.ts`; no banco, `app_today()`).

## Dinheiro e datas
- Banco: `numeric(14,2)`. App: centavos inteiros (`lib/money.ts`: `toCents`, `centsToDecimal`, `formatBRL`).
  Nunca somar reais em ponto flutuante. Valores chegam do PostgREST como number **ou** string.
- Datas civis como `AAAA-MM-DD` (sem fuso); instantes como `timestamptz`.

## Banco de dados
- Toda alteração de schema = nova migração numerada em `supabase/migrations/` (nunca editar uma
  migração já aplicada em produção) + teste em `tests/db/`.
- Toda tabela de família tem `family_id`, RLS habilitado e política (ver laço genérico em `0006`).
- Regras de integridade e cálculos críticos ficam no banco (triggers/funções, transacionais).
- Modelo financeiro: `transactions` (receita/despesa/estorno), `transfers` (não é receita/despesa),
  `invoice_payments` (pagamento de fatura: não é despesa nova). Ver `docs/DATABASE.md`.
- Integrações (veículos, compras, casa) geram lançamentos via `sync_linked_transaction`
  com `source_type/source_id` únicos. Lançamentos vinculados só mudam pelo registro de origem.
- Não usar a chave `service_role` no app. Nada de segredo com prefixo `NEXT_PUBLIC_`.
- Arquivos privados: bucket `family-files`, caminho `{family_id}/...`, URL assinada (nunca pública).

## Código
- Autorização: `lib/dal.ts` (`requireFamily`, `requireAdmin`) em toda página/ação + RLS.
- Server Actions com validação `zod` e mensagens amigáveis (`lib/action-state.ts`).
- Valores monetários na UI via `<Amount>` (respeita "ocultar valores").
- Gráficos: paleta validada (receitas `chart-1` azul, despesas `chart-2` laranja), legenda,
  tooltip e tabela alternativa.
- Não declarar funcionalidade concluída sem teste. Atualizar `ROADMAP.md` e `CHANGELOG.md` a cada etapa.

## Comandos
`npm test` · `npm run test:db` (Postgres local) · `npm run test:e2e` · `npm run typecheck` · `npm run lint` · `npm run build`
