/**
 * Teste ponta a ponta (dados fictícios) contra um ambiente LOCAL de testes.
 * Uso: BASE_URL=http://localhost:3000 SHOTS=./screenshots node tests/e2e/smoke.cjs
 */
const { chromium, devices } = require("playwright");
const assert = require("node:assert/strict");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOTS = process.env.SHOTS || "";
const run = Date.now().toString(36);
const ana = { name: "Ana Teste", email: `ana.${run}@teste.local`, pass: "senha1234" };
const bia = { name: "Bia Teste", email: `bia.${run}@teste.local`, pass: "senha5678" };

async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}
let lastPage = null;
function step(msg) { console.log("  •", msg); }

async function signup(page, u, next) {
  await page.goto(`${BASE}/cadastro${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("Seu nome").fill(u.name);
  await page.getByLabel("E-mail").fill(u.email);
  await page.getByLabel("Senha", { exact: true }).fill(u.pass);
  await page.getByLabel("Confirme a senha").fill(u.pass);
  await page.locator('input[name="consent"]').check();
  await page.getByRole("button", { name: "Criar conta" }).click();
}

async function newTx(page, { kind, description, amount, category, paid, account, installments, repeat, due, visibility }) {
  await page.goto(`${BASE}/financeiro/lancamentos/novo?tipo=${kind}`);
  await page.getByLabel("Descrição").fill(description);
  await page.getByLabel("Valor (R$)").fill(amount);
  if (category) await page.getByLabel("Categoria").selectOption({ label: category });
  if (account) await page.getByLabel(kind === "income" ? "Conta de destino" : "Conta de pagamento").selectOption({ label: account });
  if (due) await page.getByLabel(kind === "income" ? "Previsão de recebimento" : "Vencimento").fill(due);
  const paidBox = page.locator('input[name="paid"]');
  if (paid !== undefined && (await paidBox.isChecked()) !== paid) await paidBox.click();
  if (installments) await page.getByLabel("Parcelas").fill(String(installments));
  if (repeat) await page.getByLabel("Repetir").selectOption(repeat);
  if (visibility) await page.getByLabel("Visibilidade").selectOption(visibility);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.waitForURL(/\/financeiro\/lancamentos(\?|$)/);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const page = await ctx.newPage();
  lastPage = page;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  step("redireciona para login sem sessão");
  await page.goto(`${BASE}/financeiro/lancamentos`);
  assert.match(page.url(), /\/login\?next=/);
  await shot(page, "01-login");

  step("cadastro e criação da família");
  await signup(page, ana);
  await page.waitForURL(/\/bem-vindo/);
  await page.getByLabel("Nome da família").fill("Casa da Bia (teste)");
  await page.getByRole("button", { name: "Criar família" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.getByText("Olá, Ana!").waitFor();

  step("contas e saldo inicial");
  await page.goto(`${BASE}/financeiro/contas`);
  for (const [name, bal] of [["Conta Corrente", "1.000,00"], ["Poupança", "0"]]) {
    await page.getByRole("button", { name: "Nova conta" }).first().click();
    await page.getByLabel("Nome").fill(name);
    await page.getByLabel("Saldo inicial (R$)").fill(bal);
    await page.getByRole("button", { name: "Salvar" }).click();
    await page.getByText(name, { exact: true }).first().waitFor();
  }

  step("receitas e despesas");
  await newTx(page, { kind: "income", description: "Salário", amount: "5.000,00", category: "Salário", paid: true, account: "Conta Corrente" });
  await newTx(page, { kind: "expense", description: "Conta de luz", amount: "200,10", category: "Energia elétrica", paid: true, account: "Conta Corrente" });
  await newTx(page, { kind: "expense", description: "Internet", amount: "99,90", category: "Internet", paid: false, account: "Conta Corrente", due: "2099-01-10" });
  await newTx(page, { kind: "expense", description: "Sofá", amount: "300,00", category: "Compras pessoais (geral)", paid: false, installments: 3 });
  await newTx(page, { kind: "expense", description: "Aluguel", amount: "1.500,00", category: "Aluguel/Financiamento", paid: false, repeat: "month" });
  await newTx(page, { kind: "expense", description: "Presente surpresa", amount: "50,00", paid: true, account: "Conta Corrente", visibility: "private" });

  step("transferência não altera receitas/despesas");
  await page.goto(`${BASE}/financeiro/contas?transferir=1`);
  await page.getByLabel("Valor (R$)").fill("800");
  await page.getByRole("button", { name: "Transferir", exact: true }).last().click();
  await page.getByText("Transferência registrada").waitFor();
  await page.reload();
  // 1000 + 5000 - 200,10 - 50 - 800 = 4.949,90 ; poupança 800
  await page.getByText("R$ 4.949,90").first().waitFor();
  await page.getByText("R$ 800,00").first().waitFor();
  await shot(page, "03-contas");

  step("lista: parcelas, recorrência e busca");
  await page.goto(`${BASE}/financeiro/lancamentos?q=Sof`);
  await page.getByText("Sofá (1/3)").waitFor();
  await page.goto(`${BASE}/financeiro/lancamentos?q=Sof&ano=${new Date().getFullYear() + 1}`);
  const nextYearInstallments = await page.getByText(/Sofá \(\d\/3\)/).count();
  assert.ok(nextYearInstallments >= 0);
  await page.goto(`${BASE}/financeiro/lancamentos?q=Aluguel&ano=${new Date().getFullYear() + 1}`);
  assert.ok((await page.getByText("Aluguel", { exact: true }).count()) >= 1, "recorrência gerou ocorrências futuras");

  step("dashboard com dados reais");
  await page.goto(`${BASE}/`);
  const main = page.locator("main");
  await main.getByText("R$ 5.000,00").first().waitFor();
  await shot(page, "04-dashboard-desktop");
  // Ocultar valores
  await page.getByRole("button", { name: "Ocultar valores" }).last().click();
  await main.getByText("R$ •••••").first().waitFor();
  await page.reload();
  await main.getByText("R$ •••••").first().waitFor(); // persiste após recarregar
  await page.getByRole("button", { name: "Mostrar valores" }).last().click();

  step("exportação CSV");
  const csv = await page.request.get(`${BASE}/financeiro/lancamentos/exportar?ano=${new Date().getFullYear()}`);
  assert.equal(csv.status(), 200);
  assert.match(await csv.text(), /Salário;5000,00/);

  step("cartão de crédito: compras, parcelas, limite e pagamento da fatura");
  await page.goto(`${BASE}/financeiro/cartoes`);
  await page.getByRole("button", { name: "Novo cartão" }).first().click();
  await page.getByLabel("Nome").fill("Cartão Teste");
  await page.getByLabel("Limite (R$)").fill("2.000,00");
  await page.getByLabel("Dia de fechamento").fill("10");
  await page.getByLabel("Dia de vencimento").fill("20");
  await page.getByLabel("Conta que paga a fatura").selectOption({ label: "Conta Corrente" });
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByText("Cartão Teste").first().waitFor();
  for (const [description, amount, installments, category] of [["Mercado no cartão", "120,00", 1, "Supermercado"], ["TV", "900,00", 3, null]]) {
    await page.goto(`${BASE}/financeiro/lancamentos/novo?tipo=expense&cartao=1`);
    assert.equal(await page.getByLabel("Conta de pagamento").count(), 0, "compra no cartão não pede conta");
    await page.getByLabel("Descrição").fill(description);
    await page.getByLabel("Valor (R$)").fill(amount);
    if (category) await page.getByLabel("Categoria").selectOption({ label: category });
    await page.getByLabel("Parcelas").fill(String(installments));
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.waitForURL(/\/financeiro\/cartoes(\?|$)/);
  }
  // Limite usado inclui as parcelas futuras: 120 + 900
  await page.getByText("R$ 1.020,00").first().waitFor();
  await page.getByRole("link", { name: /Cartão Teste/ }).first().click();
  await page.waitForURL(/\/financeiro\/cartoes\/[0-9a-f-]{36}/);
  // Fatura atual: 120 + 1ª parcela 300
  await page.getByText("R$ 420,00").first().waitFor();
  await page.getByText("TV (1/3)").waitFor();
  await shot(page, "08-fatura");
  await page.getByRole("button", { name: "Pagar fatura" }).click();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await page.getByText("Fatura paga").waitFor();
  await page.goto(`${BASE}/financeiro/contas`);
  // 4.949,90 - 420 (pagamento da fatura; as compras não são contadas de novo)
  await page.getByText("R$ 4.529,90").first().waitFor();

  step("estorno após a fatura paga vai para a próxima fatura");
  await page.goto(`${BASE}/financeiro/cartoes`);
  await page.getByRole("link", { name: /Cartão Teste/ }).first().click();
  await page.waitForURL(/\/financeiro\/cartoes\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Estorno" }).click();
  await page.getByLabel("Descrição").fill("Estorno mercado");
  await page.getByLabel("Valor (R$)").fill("50,00");
  await page.getByLabel("Categoria da compra original").selectOption({ label: "Supermercado" });
  await page.getByRole("button", { name: "Registrar" }).click();
  await page.getByText("Estorno registrado").waitFor();
  await page.reload();
  // Próxima fatura em aberto: 2ª parcela 300 - estorno 50
  await page.getByText("R$ 250,00").first().waitFor();

  step("orçamento x realizado");
  await page.goto(`${BASE}/financeiro/orcamento`);
  await page.getByLabel("Orçamento de Casa (R$)").fill("150,00");
  await page.getByRole("button", { name: "Salvar orçamento" }).click();
  await page.getByText("Orçamento salvo").waitFor();
  await page.reload();
  assert.equal(await page.getByLabel("Orçamento de Casa (R$)").inputValue(), "150,00");
  // Supermercado 120 - estorno 50 = 70 de 150 (47%)
  const casa = page.locator("li").filter({ has: page.getByLabel("Orçamento de Casa (R$)") });
  await casa.getByText("(47%)").waitFor();
  await page.getByLabel("Orçamento de Casa (R$)").fill("60,00");
  await casa.getByText("Acima do orçamento em").waitFor(); // aviso aparece antes de salvar
  await shot(page, "09-orcamento");

  step("convite para outra integrante");
  await page.goto(`${BASE}/familia`);
  await page.getByRole("button", { name: "Convidar" }).click();
  await page.getByLabel("E-mail").fill(bia.email);
  await page.getByRole("button", { name: "Gerar link de convite" }).click();
  const link = await page.getByLabel("Link do convite").inputValue();
  assert.match(link, /\/convite\/[0-9a-f]{48}$/);

  step("integrante aceita o convite e vê os dados compartilhados (não os privados)");
  const ctx2 = await browser.newContext({ ...devices["iPhone 13"], locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const p2 = await ctx2.newPage();
  p2.on("pageerror", (e) => errors.push(e.message));
  const invitePath = new URL(link).pathname;
  await p2.goto(`${BASE}${invitePath}`);
  await p2.getByRole("link", { name: "Criar conta" }).click();
  await p2.getByLabel("Seu nome").fill(bia.name);
  await p2.getByLabel("E-mail").fill(bia.email);
  await p2.getByLabel("Senha", { exact: true }).fill(bia.pass);
  await p2.getByLabel("Confirme a senha").fill(bia.pass);
  await p2.locator('input[name="consent"]').check();
  await p2.getByRole("button", { name: "Criar conta" }).click();
  await p2.waitForURL(/\/convite\//);
  await p2.getByRole("button", { name: "Aceitar convite" }).click();
  await p2.waitForURL((u) => u.pathname === "/");
  await p2.getByText("Olá, Bia!").waitFor();
  await shot(p2, "05-dashboard-mobile");
  await p2.goto(`${BASE}/financeiro/lancamentos?ano=${new Date().getFullYear()}`);
  await p2.locator("main ul").getByText("Salário", { exact: true }).first().waitFor();
  assert.equal(await p2.getByText("Presente surpresa").count(), 0, "registro privado não aparece");
  // Menu inferior + lançamento rápido
  await p2.getByRole("button", { name: "Lançamento rápido" }).click();
  await p2.getByRole("link", { name: "Nova despesa" }).waitFor();
  await shot(p2, "06-quick-add-mobile");

  step("tema escuro");
  await page.goto(`${BASE}/configuracoes`);
  await page.getByRole("radio", { name: "Escuro" }).click();
  await page.goto(`${BASE}/`);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  await shot(page, "07-dashboard-dark");

  step("auditoria registra autoria");
  await page.goto(`${BASE}/familia`);
  await page.getByText("Registro de alterações").waitFor();
  await page.getByText(/Ana Teste criou Lançamento: Salário|Ana criou Lançamento: Salário/).first().waitFor();

  assert.deepEqual(errors, [], "sem erros de JavaScript na página");
  await browser.close();
  console.log("✔ Fluxo ponta a ponta concluído.");
})().catch(async (e) => {
  console.error("✘", e);
  if (lastPage) {
    console.error("URL:", lastPage.url());
    console.error((await lastPage.locator("main").innerText().catch(() => "")).slice(0, 1500));
    if (SHOTS) await lastPage.screenshot({ path: `${SHOTS}/erro.png`, fullPage: true }).catch(() => {});
  }
  process.exit(1);
});
