# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/). Versões em [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- Edição de categorias e subcategorias: nome, cor e ícone (administradores); arquivar subcategorias.
- `lib/numbers.ts`: leitura de km/litros no formato brasileiro (com testes).

## [0.2.0] – 2026-12-10

### Adicionado
- **Cartões de crédito** (`/financeiro/cartoes`): cadastro (limite, fechamento, vencimento, titular,
  conta pagadora), limite usado/disponível, faturas em aberto, tela da fatura por mês com
  lançamentos, pagamento total ou parcial (sem dupla contagem), desfazer pagamento (admin),
  estorno e cancelamento das parcelas restantes.
- Compra no cartão pelo formulário de despesa (à vista, parcelada ou recorrente).
- **Orçamento mensal** (`/financeiro/orcamento`): limite por categoria, realizado x planejado,
  mês anterior, avisos de 80%/100% (com ícone e texto), gasto sem orçamento, copiar do mês anterior,
  repetir até dezembro.
- Migração `0008_cards_budget.sql` e suíte de testes `test_04_cards_budget.sql`.

### Corrigido
- Estorno lançado depois de a fatura ser paga era recusado; agora vai para a próxima fatura em aberto.
- Recorrência no cartão com data numa fatura já paga interrompia a geração das recorrências da família.
- Editar um estorno não o transforma mais em despesa.

## [0.1.0] – 2026-12-10

### Adicionado
- **Banco de dados completo** (7 migrações) para todos os módulos: famílias, integrantes, permissões,
  convites, configurações, auditoria, categorias, contas, cartões, faturas, lançamentos, transferências,
  pagamentos de fatura, parcelamentos, recorrências, orçamentos, metas e contribuições, veículos,
  abastecimentos, odômetro, manutenções, planos preventivos, documentação veicular, tarefas, agenda,
  compras, histórico de preços, patrimônio, manutenção residencial, anexos e notificações.
- RLS em todas as tabelas, isolamento por família, registros privados, permissões por módulo e
  proteção do último administrador.
- Regras no banco: fatura correta pela data de fechamento, parcelas em centavos, pagamento de fatura
  sem dupla contagem, estornos, recorrências sem duplicidade (com exceções e "esta e as próximas"),
  validação cronológica do odômetro, integração automática veículos/compras/casa → financeiro,
  tarefas recorrentes e central de alertas.
- Cálculo de consumo tanque cheio a tanque cheio (`lib/fuel.ts`), com detecção de mistura de combustíveis.
- App: cadastro, login, recuperação de senha, sair de todos os aparelhos; criação de família;
  convites por link; gestão de integrantes, perfis e permissões; dependentes sem login.
- Dashboard com período (mês/ano/personalizado), indicadores, comparativo, projeção de saldo,
  avisos automáticos, gráficos e atalhos; ocultar valores; tema claro/escuro/automático.
- Lançamentos: criar, editar, duplicar, excluir com confirmação, parcelar, repetir, marcar como pago,
  filtros (período, tipo, situação, categoria, conta, integrante, busca, caixa/competência), CSV,
  sugestão de categoria pelo histórico e alerta de possível duplicidade.
- Contas e carteiras com saldo atualizado e transferências.
- Notificações internas, categorias personalizáveis, exportação dos dados (LGPD), registro de alterações.
- PWA (manifesto, ícones, página offline), cabeçalhos de segurança.
- Testes: unitários (14), banco (3 suítes) e ponta a ponta (navegador).
