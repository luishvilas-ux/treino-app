import Link from "next/link";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { computeGroups, getTechnique } from "@/lib/techniques";
import { formatDate, formatKg, formatReps, formatRest } from "@/lib/utils";
import { PrintButton } from "./print-button";

export type PrintablePlan = {
  name: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  studentName: string;
  studentPhone?: string | null;
  sessions: {
    id: string;
    name: string;
    description: string | null;
    exercises: {
      id: string;
      sets: number;
      reps_min: number;
      reps_max: number | null;
      rest_seconds: number;
      suggested_load_kg: number | null;
      notes: string | null;
      technique?: string | null;
      exercise: { name: string } | null;
    }[];
  }[];
};

/** Texto da ficha para mandar por WhatsApp. */
export function planToText(plan: PrintablePlan) {
  const lines: string[] = [`*${plan.name}*`];
  if (plan.studentName) lines.push(`Aluno(a): ${plan.studentName}`);
  if (plan.start_date || plan.end_date) {
    lines.push(`Período: ${formatDate(plan.start_date) || "—"} a ${formatDate(plan.end_date) || "—"}`);
  }
  if (plan.description) lines.push("", plan.description);
  for (const s of plan.sessions) {
    lines.push("", `*${s.name}*${s.description ? ` — ${s.description}` : ""}`);
    const groups = computeGroups(s.exercises.map((e) => ({ technique: e.technique ?? null })));
    s.exercises.forEach((e, i) => {
      const t = getTechnique(e.technique);
      const g = groups[i];
      const parts = [`${e.sets}x${formatReps(e.reps_min, e.reps_max)}`];
      if (g && !g.isLast) parts.push("sem descanso");
      else parts.push(`desc. ${formatRest(e.rest_seconds)}`);
      if (e.suggested_load_kg !== null) parts.push(formatKg(e.suggested_load_kg)!);
      const tag = g ? ` [${g.label} ${g.index}/${g.size}]` : t ? ` [${t.label}]` : "";
      lines.push(`${i + 1}. ${e.exercise?.name ?? "Exercício"}${tag} — ${parts.join(" · ")}`);
      if (e.notes) lines.push(`   _${e.notes}_`);
    });
  }
  return lines.join("\n");
}

function whatsappUrl(text: string, phone?: string | null) {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits && digits.length <= 11) digits = `55${digits}`; // número brasileiro sem DDI
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function PlanPrint({ plan, backHref }: { plan: PrintablePlan; backHref: string }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href={backHref} className={buttonVariants({ variant: "ghost" })}>
          <ArrowLeft /> Voltar
        </Link>
        <div className="flex-1" />
        <a
          href={whatsappUrl(planToText(plan), plan.studentPhone)}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          <MessageCircle /> Enviar por WhatsApp
        </a>
        <PrintButton />
      </div>
      <p className="text-sm text-zinc-500 print:hidden">
        Para PDF: toque em <strong>Imprimir / salvar PDF</strong> e escolha <strong>&quot;Salvar como PDF&quot;</strong> no lugar da impressora.
      </p>

      <article className="rounded-xl border border-zinc-200 bg-surface p-5 text-sm print:border-0 print:p-0">
        <header className="mb-4 border-b border-zinc-200 pb-3">
          <h1 className="text-xl font-bold">{plan.name}</h1>
          <p className="text-zinc-600">
            {plan.studentName}
            {(plan.start_date || plan.end_date) &&
              ` · ${formatDate(plan.start_date) || "—"} a ${formatDate(plan.end_date) || "—"}`}
          </p>
          {plan.description && <p className="mt-2 whitespace-pre-line text-zinc-700">{plan.description}</p>}
        </header>

        {plan.sessions.map((s) => {
          const groups = computeGroups(s.exercises.map((e) => ({ technique: e.technique ?? null })));
          return (
            <section key={s.id} className="mb-5 break-inside-avoid">
              <h2 className="text-base font-bold">
                {s.name}
                {s.description && <span className="font-normal text-zinc-500"> — {s.description}</span>}
              </h2>
              <table className="mt-2 w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-300 text-xs text-zinc-500">
                    <th className="w-6 py-1">#</th>
                    <th className="py-1">Exercício</th>
                    <th className="w-24 py-1 sm:w-28">Séries × reps</th>
                    <th className="w-16 py-1 sm:w-24">Descanso</th>
                    <th className="w-16 py-1 sm:w-20">Carga</th>
                  </tr>
                </thead>
                <tbody>
                  {s.exercises.map((e, i) => {
                    const t = getTechnique(e.technique);
                    const g = groups[i];
                    return (
                      <tr key={e.id} className="border-b border-zinc-100 align-top">
                        <td className="py-1.5 tabular-nums">{i + 1}</td>
                        <td className="py-1.5">
                          <span className="font-medium">{e.exercise?.name ?? "Exercício"}</span>
                          {(g || t) && (
                            <span className="ml-1 text-xs font-semibold text-violet-700">
                              {g ? `${g.label} ${g.index}/${g.size}` : t?.label}
                            </span>
                          )}
                          {e.notes && <span className="block text-xs text-zinc-500 italic">{e.notes}</span>}
                        </td>
                        <td className="py-1.5 whitespace-nowrap">
                          {e.sets} × {formatReps(e.reps_min, e.reps_max)}
                        </td>
                        <td className="py-1.5 whitespace-nowrap">{g && !g.isLast ? "—" : formatRest(e.rest_seconds)}</td>
                        <td className="py-1.5 whitespace-nowrap">{e.suggested_load_kg !== null ? formatKg(e.suggested_load_kg) : "______"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          );
        })}
      </article>
    </div>
  );
}
