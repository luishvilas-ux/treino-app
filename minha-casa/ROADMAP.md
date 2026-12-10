# Roadmap – Minha Casa

Legenda: ✅ concluído e testado · 🟡 parcial (detalhe ao lado) · ⬜ pendente · 🗄️ banco pronto e testado, falta a tela

## Fase 1 – Fundação ✅
- ✅ Análise do ambiente e arquitetura (Next.js 16 + Supabase; app isolado em `minha-casa/`)
- ✅ Banco de dados relacional completo, migrações, índices, restrições, RLS, auditoria
- ✅ Autenticação (cadastro, login, confirmação por e-mail, recuperação de senha, sair de todos os aparelhos)
- ✅ Famílias, convites por link (hash do token, 7 dias, uso único), perfis administrador/integrante,
  permissões por módulo, dependentes sem login, sair da família, troca de família
- ✅ Identidade visual: cards, menu lateral (desktop), barra inferior (celular), botão "+", modo claro/escuro, ocultar valores, feedback visual
- ✅ Dashboard: receitas, despesas, saldo, saldo nas contas, a pagar, a receber, vencidas, próximos vencimentos,
  faturas, gastos com veículos, tarefas, compromissos, metas, orçamento, comparativo, gráfico por categoria,
  evolução mensal, seleção de mês/ano/período, atalhos, projeção do saldo, avisos automáticos
- ✅ PWA (manifesto, ícones, offline)

## Fase 2 – Gestão financeira 🟡 (falta: anexos, que dependem do módulo de documentos)
- ✅ Receitas e despesas (criar, editar, duplicar, excluir, marcar pago, filtros, CSV, privado/compartilhado)
- ✅ Contas e carteiras, saldos, transferências
- ✅ Parcelamentos (boleto/carnê) · ✅ Recorrências (gerar, alterar uma, "esta e as próximas", encerrar)
- ✅ Cartões de crédito: faturas, parcelas no cartão, pagamento total/parcial sem dupla contagem, estornos, cancelamento de parcelas, limite
- ✅ Orçamento mensal por categoria, alertas 80%/100%, copiar do mês anterior, repetir até dezembro
- ✅ Edição de categorias e subcategorias (renomear, cor, ícone, arquivar) – administradores
- ⬜ Anexo de comprovante (depende do módulo de documentos)

## Fase 3 – Gestão veicular ✅
- ✅ Veículos (cadastro, editar, vendido/arquivar), abastecimentos (total ou preço/litro, tanque cheio/parcial, conta ou cartão),
  odômetro com validação cronológica e mensagens em pt-BR, manutenções (peças + mão de obra, garantia), plano preventivo
  (data/km, o que ocorrer primeiro, atualizado pela manutenção), documentação e despesas (IPVA, licenciamento, seguro, multas...)
- ✅ Integração financeira automática (abastecimento, manutenção e despesas viram lançamentos, sem duplicar)
- ✅ Consumo tanque cheio a tanque cheio: média, melhor/pior tanque, por combustível, custo por km, alerta de variação
- ✅ Painel individual, comparativo entre veículos e depreciação estimada (valor de mercado informado)

## Fase 4 – Gestão doméstica 🗄️
- 🗄️ Tarefas com checklist e recorrência · agenda · listas de compras (finalizar gera 1 lançamento, histórico de preços, reutilizar lista) · patrimônio · manutenção residencial com integração financeira
- ⬜ Telas: lista/calendário/Kanban, agenda diária/semanal/mensal, compras, patrimônio

## Fase 5 – Planejamento 🟡
- 🗄️ Metas e contribuições (virtuais × transferências reais)
- ✅ Central de notificações internas (contas, faturas, manutenção, documentos, agenda, tarefas, orçamento, garantias, metas) e antecedência configurável
- ⬜ Notificações push (não implementadas; nada é simulado)
- ⬜ Relatórios (financeiro mensal/anual, por categoria/integrante, fluxo de caixa, veículos...), PDF e impressão
- 🗄️ Documentos e comprovantes (tabela + bucket privado com RLS); ⬜ tela de upload/pesquisa com URL assinada
- ✅ Recursos inteligentes iniciais: sugestão de categoria, autocompletar, duplicar, alerta de duplicidade,
  aumento de despesas, comparativo, projeção de saldo · ⬜ alterações de consumo na tela, estimativa de despesas futuras
- ⬜ Preparação OCR / importação de extratos (OFX/CSV) / lançamento por voz

## Fase 6 – Homologação e implantação 🟡
- ✅ Testes automatizados (unitários, banco, ponta a ponta) · ✅ revisão de segurança inicial (RLS, sem service_role, cabeçalhos, CSV sem injeção de fórmula)
- ⬜ Rotina diária no servidor (pg_cron) para recorrências/alertas — hoje rodam ao abrir o app
- ⬜ Implantação (requer autorização: criação do projeto Supabase e da Vercel)

## Transição de exercício (requisito 17)
Atendida por desenho: um único banco multi-ano, nada é apagado na virada; saldos são calculados
desde o saldo inicial; parcelas e recorrências futuras já existem como lançamentos; `copy_budgets`
copia orçamentos para o novo ano; o seletor de período permite qualquer ano. ⬜ Relatório comparativo entre anos.
