// Mensagem de boas-vindas para o aluno novo (pura, testável com `npm test`).

/** Link do WhatsApp com o texto pronto. Sem telefone, o WhatsApp pergunta o contato. */
export function whatsappLink(text: string, phone?: string | null) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12) digits = "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function inviteMessage(opts: {
  studentName: string;
  trainerName?: string | null;
  siteUrl: string;
  email: string;
  /** Só existe logo após o cadastro, na mesma aba. */
  password?: string | null;
}) {
  const first = opts.studentName.trim().split(/\s+/)[0] || "";
  const trainer = (opts.trainerName ?? "").trim().split(/\s+/)[0];
  const url = `${opts.siteUrl.replace(/\/+$/, "")}/login`;
  const lines = [
    `Olá${first ? `, ${first}` : ""}! 👋`,
    trainer ? `Aqui é ${trainer}, seu treinador. Seus treinos agora ficam no *Treino App*.` : "Seus treinos agora ficam no *Treino App*.",
    "",
    `1. Abra: ${url}`,
    "2. Entre com:",
    `   E-mail: ${opts.email}`,
    opts.password
      ? `   Senha: ${opts.password}`
      : "   Senha: a que eu te passei (se esqueceu, toque em \"Esqueci minha senha\")",
    "",
    "3. Ao entrar, responda o questionário rápido que aparece na tela inicial: é com ele que eu monto o seu treino.",
    "",
    "Dica: no celular, adicione o app à tela inicial para abrir com um toque. 💪",
  ];
  return lines.join("\n");
}
