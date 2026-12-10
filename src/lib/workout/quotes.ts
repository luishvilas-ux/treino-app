/**
 * Frases motivacionais: pacote inicial e sorteio. Puro (tests/quotes.test.mjs): sem imports "@/".
 * As frases prontas são textos próprios (sem atribuição a pessoas famosas).
 */

export const STARTER_QUOTES: string[] = [
  "Treino feito é promessa cumprida com você mesmo. 💪",
  "Cada série de hoje é um passo a mais rumo ao seu objetivo.",
  "Constância vence intensidade. Você apareceu, e isso faz toda a diferença.",
  "O resultado que você quer é a soma de dias como o de hoje.",
  "Mais um treino no bolso! Descanse bem, hidrate-se e volte mais forte.",
  "Você não precisa ser perfeito, precisa ser constante.",
  "Hoje você escolheu o difícil. Amanhã você agradece.",
  "Pequenos progressos todos os dias geram grandes resultados.",
  "Seu corpo agradece cada repetição. Orgulhe-se do esforço de hoje!",
  "Disciplina é fazer o que precisa ser feito, mesmo sem vontade. Parabéns!",
  "O treino de hoje já está garantido. Bora manter a sequência!",
  "Força não vem do que você já consegue fazer, mas de superar o que achava impossível.",
  "Missão cumprida! Agora é alimentação e sono para colher os frutos.",
  "Quem treina com regularidade não depende de motivação: depende de hábito. E você está construindo o seu.",
  "Cada gota de suor é um investimento na sua saúde.",
  "Você está mais perto do seu objetivo do que estava ontem.",
  "Não pare quando estiver cansado. Pare quando terminar. E hoje você terminou! 🏁",
  "O melhor treino é aquele que você fez. Parabéns pela dedicação!",
  "Sua versão do futuro vai agradecer pelo treino de hoje.",
  "Resultados aparecem para quem não desiste. Continue assim!",
];

/** Escolhe sempre a mesma frase para o mesmo treino (recarregar a página não troca a frase). */
export function pickQuote<T>(quotes: T[], seed: string): T | null {
  if (!quotes.length) return null;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return quotes[(h >>> 0) % quotes.length];
}

/**
 * "Colar várias frases": uma por linha. Tira numeração ("1.", "2)", "3 -") e marcadores
 * ("-", "•", "*"), aspas nas pontas, ignora linhas vazias/curtas/longas e repetidas.
 */
export function parseQuoteLines(input: string, existing: string[] = []) {
  const seen = new Set(existing.map((t) => t.trim().toLowerCase()));
  const ok: string[] = [];
  const skipped: string[] = [];
  for (const raw of input.split(/\r?\n/)) {
    let t = raw.trim();
    if (!t) continue;
    t = t
      .replace(/^(\d{1,3}\s*[.)\-–:]|[-•*–])\s*/, "")
      .replace(/^["“”']+|["“”']+$/g, "")
      .trim();
    if (t.length < 3 || t.length > 280) {
      skipped.push(raw.trim());
      continue;
    }
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ok.push(t);
  }
  return { ok, skipped };
}
