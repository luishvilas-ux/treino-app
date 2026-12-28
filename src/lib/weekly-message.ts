// Mensagens de WhatsApp do resumo semanal (puro, testável com `npm test`).
// Privacidade: na mensagem para a turma, só aparece pelo nome quem participa do feed;
// os demais entram apenas nos totais. Quem sumiu nunca é citado para a turma.

export type WeekRow = {
  name: string;
  workouts: number;
  records: { exercise: string; load: number }[];
  /** Participa do feed (aceitou aparecer para a turma). */
  public: boolean;
};

const first = (name: string) => name.trim().split(/\s+/)[0] || "";

function kg(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1).replace(".", ",")} kg`;
}

export function groupWeekMessage(rows: WeekRow[], opts: { trainerName?: string | null } = {}) {
  const total = rows.reduce((n, r) => n + r.workouts, 0);
  const people = rows.filter((r) => r.workouts > 0).length;
  const records = rows.reduce((n, r) => n + r.records.length, 0);
  const lines = ["*Resumo da semana da turma* 💪", ""];
  if (!total) {
    lines.push("Semana mais tranquila por aqui. Bora retomar com tudo! 🔥");
  } else {
    lines.push(`✅ ${total} ${total === 1 ? "treino feito" : "treinos feitos"} por ${people} ${people === 1 ? "pessoa" : "pessoas"}`);
    if (records) lines.push(`🏆 ${records} ${records === 1 ? "recorde batido" : "recordes batidos"}`);
    const top = rows
      .filter((r) => r.public && r.workouts > 0)
      .sort((a, b) => b.workouts - a.workouts || a.name.localeCompare(b.name))
      .slice(0, 5);
    if (top.length) {
      lines.push("", "*Destaques:*");
      for (const r of top) {
        const rec = r.records[0] ? ` · recorde no ${r.records[0].exercise} (${kg(r.records[0].load)})` : "";
        lines.push(`• ${first(r.name)}: ${r.workouts} ${r.workouts === 1 ? "treino" : "treinos"}${rec}`);
      }
    }
    lines.push("", "Parabéns a todos! Bora manter o ritmo nesta semana 🚀");
  }
  const t = first(opts.trainerName ?? "");
  if (t) lines.push(`— ${t}`);
  return lines.join("\n");
}

/** Mensagem particular para quem está sem treinar (vai só para o aluno). */
export function missYouMessage(studentName: string, days: number | null, trainerName?: string | null) {
  const s = first(studentName);
  const t = first(trainerName ?? "");
  const opening = `Oi${s ? `, ${s}` : ""}! Tudo bem? 😊`;
  const body =
    days === null
      ? "Vi que você ainda não registrou nenhum treino no app. Posso te ajudar a começar?"
      : `Senti sua falta nos treinos (já faz ${days} ${days === 1 ? "dia" : "dias"}). Vamos voltar esta semana? Se precisar, ajusto a ficha para você.`;
  return [opening, body, t ? `— ${t}` : ""].filter(Boolean).join("\n");
}
