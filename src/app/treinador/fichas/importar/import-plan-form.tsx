"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ClipboardCopy, ClipboardPaste, ExternalLink } from "lucide-react";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { TECHNIQUE_CODES, TECHNIQUES } from "@/lib/techniques";
import { IMPORT_EXAMPLE } from "@/lib/ai/import-plan";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { importPlanFromClaude, saveClaudeUrl } from "../import-actions";

type StudentOption = { id: string; full_name: string; is_active: boolean; goal: string | null; notes: string | null; isSelf?: boolean };

const LEVELS = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" } as const;

export type QuestionnaireInfo = { id: string; label: string; text: string; sessions: number | null; minutes: number | null };

export function ImportPlanForm({
  students,
  library,
  questionnaires,
  claudeUrl,
  defaultStudentId,
}: {
  students: StudentOption[];
  library: string[];
  questionnaires: Record<string, QuestionnaireInfo>;
  claudeUrl: string;
  defaultStudentId?: string;
}) {
  const [state, formAction] = useFormAction(importPlanFromClaude);
  const fe = state.fieldErrors ?? {};
  const [studentId, setStudentId] = useState(fieldValue(state, "student_id", defaultStudentId));
  const initialQ = questionnaires[studentId];
  const [sessions, setSessions] = useState(initialQ?.sessions ?? 3);
  const [level, setLevel] = useState<keyof typeof LEVELS>("intermediario");
  const [minutes, setMinutes] = useState(initialQ?.minutes ?? 60);
  const [extra, setExtra] = useState("");
  const [copied, setCopied] = useState(false);
  const [projectUrl, setProjectUrl] = useState(claudeUrl);
  const [urlMsg, setUrlMsg] = useState<string | null>(null);
  const [, startSave] = useTransition();

  // Guarda o link no banco (vale em qualquer aparelho) ao sair do campo.
  function persistUrl() {
    if (projectUrl.trim() === claudeUrl) return;
    startSave(async () => {
      const res = await saveClaudeUrl(projectUrl);
      setUrlMsg(res.ok ? "Link salvo." : (res.error ?? "Não foi possível salvar."));
    });
  }
  const student = students.find((s) => s.id === studentId);
  const questionnaire = questionnaires[studentId];

  function pickStudent(id: string) {
    setStudentId(id);
    const q = questionnaires[id];
    if (q?.sessions) setSessions(q.sessions);
    if (q?.minutes) setMinutes(q.minutes);
  }

  // O pedido nunca leva nome, e-mail ou telefone do aluno.
  const prompt = useMemo(() => {
    const lines = [
      `Monte uma ficha de musculação com exatamente ${sessions} ${sessions === 1 ? "sessão" : "sessões"} (dias de treino diferentes).`,
      "Use como base os materiais (livros e estudos) que anexei nesta conversa e cite no campo \"description\" a lógica de progressão adotada.",
      "",
      "ALUNO",
      `- Objetivo: ${student?.goal || "não informado"}`,
      `- Observações / restrições de saúde: ${student?.notes || "nenhuma"}`,
      `- Nível: ${LEVELS[level]}`,
      `- Tempo por treino: cerca de ${minutes} minutos`,
    ];
    if (questionnaire) {
      lines.push("", `RESPOSTAS DO ALUNO NO QUESTIONÁRIO (${questionnaire.label})`, questionnaire.text);
    }
    if (extra.trim()) lines.push("", "INSTRUÇÕES ADICIONAIS", extra.trim());
    lines.push(
      "",
      "BIBLIOTECA DE EXERCÍCIOS (prefira estes, com o nome exatamente igual; se faltar algum importante, pode incluir um novo com nome comum em academias brasileiras)",
      library.length ? library.map((n) => `- ${n}`).join("\n") : "(vazia)",
      "",
      "REGRAS",
      "- Português do Brasil. Respeite as restrições de saúde e explique adaptações em \"notes\".",
      "- Exercícios multiarticulares antes dos isolados; volume compatível com nível e tempo.",
      "- Séries de 1 a 10, repetições de 1 a 50, descanso de 0 a 300 segundos. Sem carga em kg.",
      "- \"technique\" é opcional (null para série tradicional). Códigos possíveis: " +
        TECHNIQUE_CODES.map((c) => `${c} (${TECHNIQUES[c].label})`).join(", ") +
        ". biset/triset/serie_gigante vão só no primeiro exercício do grupo.",
      "- \"muscle_group\" deve ser um de: Peito, Costas, Ombros, Bíceps, Tríceps, Antebraço, Abdômen, Lombar, Quadríceps, Posteriores de coxa, Glúteos, Adutores, Panturrilhas, Corpo inteiro.",
      "",
      "FORMATO DE RESPOSTA: responda SOMENTE com um JSON válido (sem comentários), neste formato:",
      IMPORT_EXAMPLE,
    );
    return lines.join("\n");
  }, [student, questionnaire, sessions, level, minutes, extra, library]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  // Copia o pedido e abre o Claude (o seu Projeto, se você colou o link; senão uma conversa nova).
  async function openInClaude() {
    const target = /^https:\/\/claude\.ai\//.test(projectUrl.trim()) ? projectUrl.trim() : "https://claude.ai/new";
    const copy = navigator.clipboard.writeText(prompt); // dentro do toque, para o navegador permitir
    window.open(target, "_blank", "noopener,noreferrer");
    try {
      await copy;
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state.error ? state : undefined} />
      {questionnaire && <input type="hidden" name="questionnaire_id" value={questionnaire.id} />}

      <section className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <span className="flex size-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">1</span>
          Copie o pedido para o Claude
        </h2>

        <Field label="Aluno" htmlFor="student_id" error={fe.student_id}>
          <Select id="student_id" name="student_id" value={studentId} onChange={(e) => pickStudent(e.target.value)} required>
            <option value="" disabled>
              Selecione o aluno
            </option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
                {!s.is_active && !s.isSelf ? " (inativo)" : ""}
              </option>
            ))}
          </Select>
        </Field>

        {questionnaire ? (
          <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-800">
            Usando as respostas do questionário ({questionnaire.label}). Elas entram no pedido abaixo.
          </p>
        ) : (
          student &&
          (student.isSelf ? (
            <p className="text-xs text-zinc-500">Para você, descreva objetivo, lesões e rotina em &quot;Instruções adicionais&quot; abaixo.</p>
          ) : (
            <p className="text-xs text-zinc-500">
              Este aluno não tem questionário respondido.{" "}
              <Link href={`/treinador/alunos/${student.id}/questionario`} className="text-brand-700 hover:underline">
                Enviar um questionário
              </Link>
            </p>
          ))
        )}

        <div className="grid grid-cols-3 gap-3">
          <Field label="Sessões" htmlFor="sessions">
            <Select id="sessions" value={sessions} onChange={(e) => setSessions(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nível" htmlFor="level">
            <Select id="level" value={level} onChange={(e) => setLevel(e.target.value as keyof typeof LEVELS)}>
              {Object.entries(LEVELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Minutos" htmlFor="minutes">
            <Select id="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {[30, 45, 60, 75, 90].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Instruções adicionais (opcional)" htmlFor="extra">
          <Textarea
            id="extra"
            rows={2}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            placeholder="Ex.: divisão ABC, seguir o método do livro X, incluir abdômen em todos os treinos."
          />
        </Field>

        <Button type="button" onClick={openInClaude} className="w-full">
          {copied ? <Check /> : <ExternalLink />} {copied ? "Pedido copiado! Cole no Claude" : "Copiar pedido e abrir o Claude"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={copyPrompt} className="w-full">
          <ClipboardCopy /> Só copiar o pedido
        </Button>
        <Field label="Link da sua conversa ou Projeto no Claude" htmlFor="project_url">
          <Input
            id="project_url"
            type="url"
            inputMode="url"
            value={projectUrl}
            onChange={(e) => {
              setProjectUrl(e.target.value);
              setUrlMsg(null);
            }}
            onBlur={persistUrl}
            placeholder="https://claude.ai/chat/... ou /project/..."
          />
        </Field>
        {urlMsg && <p className="text-xs text-zinc-600">{urlMsg}</p>}
        <p className="text-xs text-zinc-500">
          Cole o link da conversa ou Projeto onde estão seus livros: o botão abre direto nele e o link fica salvo na sua conta. No Claude, cole o pedido e envie. Nome,
          e-mail e telefone do aluno não vão no pedido.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <span className="flex size-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">2</span>
          Cole aqui a resposta do Claude
        </h2>
        <Field label="Ficha (JSON)" htmlFor="plan_json" error={fe.plan_json}>
          <Textarea
            id="plan_json"
            name="plan_json"
            rows={8}
            required
            defaultValue={fieldValue(state, "plan_json", "")}
            placeholder='{ "plan_name": "...", "sessions": [ ... ] }'
            className="font-mono text-xs"
          />
        </Field>

        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="allow_new"
            defaultChecked={state.values ? state.values.allow_new === "on" : true}
            className="mt-0.5 size-4 accent-brand-600"
          />
          <span>
            Criar exercícios que não estão na biblioteca
            <span className="block text-xs text-zinc-500">Os novos entram sem vídeo; você completa depois.</span>
          </span>
        </label>

        <SubmitButton size="lg" className="w-full" pendingText="Importando...">
          <ClipboardPaste /> Importar para revisão
        </SubmitButton>
        <p className="text-center text-xs text-zinc-500">
          A ficha é criada inativa. Você revisa e ajusta no app antes de liberar ao aluno.
        </p>
      </section>
    </form>
  );
}
