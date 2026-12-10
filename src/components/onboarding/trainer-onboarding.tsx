import "server-only";
import { requireTrainer } from "@/lib/dal";
import { TrainerChecklist, type ChecklistItem } from "./trainer-checklist";

/** Checklist de primeiros passos do professor. Some quando tudo está feito (ou ao fechar). */
export async function TrainerOnboarding() {
  const { profile, supabase } = await requireTrainer();
  const [students, plans, subs, billing] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    supabase.from("workout_plans").select("id", { count: "exact", head: true }),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("student_billing").select("student_id", { count: "exact", head: true }),
  ]);
  // Tabelas opcionais (migração 003) ausentes contam como "não feito", sem quebrar a página.
  const items: ChecklistItem[] = [
    {
      key: "aluno",
      title: "Cadastre seu primeiro aluno",
      hint: "Ele recebe um convite por e-mail para criar a senha.",
      href: "/treinador/alunos/novo",
      done: (students.count ?? 0) > 0,
    },
    {
      key: "ficha",
      title: "Monte uma ficha de treino",
      hint: "Do zero, a partir de um modelo ou com a ajuda da IA.",
      href: "/treinador/fichas/nova",
      done: (plans.count ?? 0) > 0,
    },
    {
      key: "avisos",
      title: "Ative as notificações neste aparelho",
      hint: "Para saber quando um aluno conclui treino ou responde o feedback.",
      href: "/treinador/notificacoes",
      done: (subs.count ?? 0) > 0,
    },
    {
      key: "mensalidade",
      title: "Configure as mensalidades",
      hint: "Valor e dia de vencimento de cada aluno, com aviso de atraso.",
      href: "/treinador/financeiro",
      done: (billing.count ?? 0) > 0,
    },
  ];
  if (items.every((i) => i.done)) return null;
  return <TrainerChecklist items={items} />;
}
