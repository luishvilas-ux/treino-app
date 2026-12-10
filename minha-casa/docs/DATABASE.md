# Banco de dados – estrutura e regras de negócio

Postgres (Supabase). Migrações em `supabase/migrations` (ordem numérica). Testes em `tests/db`.

## Convenções
- PK `uuid` (`gen_random_uuid()`), FKs com `on delete` explícito, `family_id` em toda tabela de família.
- Dinheiro `numeric(14,2)`; litros `numeric(10,3)`; odômetro `numeric(10,1)`.
- `created_by/updated_by/updated_at` preenchidos por trigger (`stamp_row`); `audit_logs` guarda
  antes/depois de cada INSERT/UPDATE/DELETE das tabelas principais (`audit_row`).
- "Hoje" = `app_today()` (America/Sao_Paulo).

## Entidades
| Grupo | Tabelas |
|---|---|
| Núcleo | `profiles` (1:1 `auth.users`), `families`, `family_members` (papel, permissões por módulo, dependentes sem login), `family_invitations` (hash do token), `family_settings`, `audit_logs` |
| Financeiro | `categories` (2 níveis, `system_key` estável), `accounts`, `credit_cards`, `card_invoices`, `transactions`, `transfers`, `invoice_payments`, `recurrences`, `recurrence_exceptions`, `budgets`, `goals`, `goal_contributions` |
| Veículos | `vehicles`, `fuel_logs`, `odometer_readings`, `vehicle_maintenances`, `maintenance_plans`, `vehicle_expenses` |
| Casa | `tasks`, `task_items`, `events`, `products`, `shopping_lists`, `shopping_items`, `price_history`, `assets`, `home_maintenances` |
| Planejamento | `attachments` (documentos/comprovantes), `notifications`, `notification_preferences` |

Visões (`security_invoker`): `v_account_balances`, `v_invoices`, `v_card_summary`, `v_maintenance_plan_status`, `v_odometer_events`.

## Modelo financeiro unificado (sem redundância nem dupla contagem)
- **`transactions`** registra fatos econômicos de **todos** os módulos: `income`, `expense`, `refund`.
  A origem fica em `source_type/source_id` (`fuel`, `vehicle_maintenance`, `vehicle_expense`,
  `shopping`, `home_maintenance`...). Índice único em `(source_type, source_id)` impede duplicidade.
- **`transfers`** move dinheiro entre contas próprias: não entra em receitas nem despesas.
- **`invoice_payments`** registra o pagamento de fatura: debita a conta, mas **não** é despesa nova.
- **Saldo da conta** = saldo inicial + receitas/estornos pagos − despesas pagas (fora do cartão)
  + transferências recebidas − enviadas − pagamentos de fatura.
- **Competência**: soma por `competence_date` (inclui compras no cartão).
  **Caixa**: lançamentos pagos em conta por `paid_date` + pagamentos de fatura.
- Situação: `pending | paid | canceled`; "vencida" = pendente com vencimento < hoje (calculado).

## Cartões
- `invoice_for(cartão, data)`: compras **a partir do dia de fechamento** vão para a fatura seguinte;
  vencimento no mesmo mês do fechamento se `due_day > closing_day`, senão no mês seguinte; dias
  inexistentes (31/02) são ajustados ao fim do mês. Uma fatura por cartão/mês de referência.
- Compra no cartão fica `pending` até a fatura ser quitada (`pay_invoice`, total ou parcial);
  então todas viram `paid`. Fatura paga não aceita novas compras/alterações (use estorno).
- `reopen_invoice` (admin) desfaz pagamentos. Limite usado = saldo devedor de faturas não pagas (inclui parcelas futuras).
- Estorno (`kind = 'refund'`) cuja data cai numa fatura já paga vai para a próxima fatura em aberto
  (trigger `a_refund_invoice`, migração 0008), como a operadora faz. Compras comuns continuam bloqueadas.

## Orçamento
- `budgets`: um valor por categoria-pai e mês. `budget_overview(família, mês)` devolve planejado,
  realizado (competência, inclui subcategorias, desconta estornos, ignora cancelados) e o realizado
  do mês anterior. Respeita RLS: privados de outros integrantes não entram na soma de quem consulta.
- `copy_budgets(família, de, para)` copia sem sobrescrever (usado em "copiar do mês anterior" e
  "repetir até dezembro").

## Parcelamentos e recorrências
- `create_installments`: divide em centavos, diferença na 1ª parcela; no cartão cada parcela cai na
  fatura do respectivo mês. `cancel_installments` cancela parcelas pendentes.
- `generate_recurrences`: idempotente (único `(recurrence_id, occurrence_date)`), sem deriva de dia
  (31/01 → 28/02 → 31/03). Ocorrência excluída vira exceção e não é recriada.
  Recorrência no cartão que cairia numa fatura já paga é ignorada (0008).
  `split_recurrence` altera "esta e as próximas" preservando ocorrências pagas e ajustes individuais.

## Veículos
- Odômetro validado em ordem cronológica sobre abastecimentos, manutenções e leituras avulsas:
  não pode ser menor que um registro anterior, maior que um posterior, nem menor que o km de aquisição.
  Lançamentos retroativos válidos são aceitos; `current_odometer` é recalculado.
- Abastecimento, manutenção e despesa veicular geram/atualizam/removem o lançamento financeiro
  vinculado (categoria `veiculos.*`, `vehicle_id`) na **mesma transação**. O lançamento vinculado
  não pode ser alterado/excluído pelo financeiro. Funciona mesmo para integrante sem acesso ao financeiro.
- Plano preventivo: próximo vencimento por data e/ou km, situação pelo critério que ocorrer primeiro,
  antecedência configurável por plano; manutenção registrada atualiza o plano do mesmo tipo.
- Consumo (tanque cheio a tanque cheio) é calculado em `src/lib/fuel.ts` (função pura, testada).

## Compras e casa
- `finalize_shopping_list`: um único lançamento com o total dos itens marcados (preço efetivo ou
  estimado), registra histórico de preços; finalizar duas vezes é bloqueado; `reopen_shopping_list` desfaz.
- Manutenção residencial realizada gera lançamento e calcula a próxima data pelo intervalo.
- Tarefa recorrente concluída cria a próxima ocorrência (com checklist), sem duplicar.

## Segurança
- RLS em todas as tabelas. Leitura/escrita: integrante ativo com acesso ao módulo; registros
  `private` só para quem criou; exclusão: administrador ou autor.
- Funções `SECURITY DEFINER` apenas onde necessário, com `search_path` fixo e verificação de
  pertencimento (`is_member`, `is_admin`, `can_access`, `linked_source_ok`).
- Convites guardam apenas o SHA-256 do token; aceite exige o mesmo e-mail.
- A família nunca fica sem administrador (constraint trigger).
- Storage: bucket privado `family-files`, políticas por `{family_id}/` no caminho.
