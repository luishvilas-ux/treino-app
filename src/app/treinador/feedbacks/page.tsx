import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ChevronRight, MessageSquareHeart, Settings, Star } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, Label } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { COLOR_STATUS, type ColorStatus } from "@/lib/feedback/core";
import { getFeedbackSettings } from "@/lib/feedback/data";
import { cycleIndicators, loadTrainerCycles, type CycleRow } from "@/lib/feedback/cycles";
import { cn, deadlineLabel, formatDate, todayBR } from "@/lib/utils";
import { requestFeedback } from "./actions";

export const metadata: Metadata = { title: "Feedbacks e Renovações" };

type Filters = { aluno?: string; periodo?: string; venc?: string; nota?: string; status?: string };

export default function FeedbacksPage({ searchParams }: PageProps<"/treinador/feedbacks">) {
  return (
    <>
      <PageHeader
        title="Feedbacks e Renovações"
        description="Como cada aluno avaliou o ciclo e quem precisa de ficha nova."
        actions={
          <Link href="/treinador/feedbacks/configuracoes" className={buttonVariants({ variant: "outline" })}>
            <Settings /> Configurações
          </Link>
        }
      />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Content searchParams={searchParams as Promise<Filters>} />
      </Suspense>
    </>
  );
}

const DOT: Record<ColorStatus, string> = {
  received: "bg-brand-500",
  pending: "bg-amber-400",
  critical: "bg-red-500",
  analyzed: "bg-sky-500",
  closed: "bg-zinc-400",
};

async function Content({ searchParams }: { searchParams: Promise<Filters> }) {
  const f = await searchParams;
  const { profile, supabase } = await requireTrainer();
  const today = todayBR();
  const settings = await getFeedbackSettings(supabase, profile.id);
  if (!settings) return <NotInstalled />;

  const { rows, installed, activePlans } = await loadTrainerCycles(supabase, { today, settings });
  if (!installed) return <NotInstalled />;
  const ind = cycleIndicators(rows, activePlans ?? [], today, settings.feedback_lead_days);

  const students = [...new Map(rows.map((r) => [r.studentId, r.studentName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const periodo = Number(f.periodo) || 0;
  const list = rows.filter((r) => {
    if (f.aluno && r.studentId !== f.aluno) return false;
    if (periodo && (r.daysLeft === null || r.daysLeft < -periodo)) return false;
    if (f.venc === "soon" && !(r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= settings.feedback_lead_days)) return false;
    if (f.venc === "expired" && !(r.daysLeft !== null && r.daysLeft < 0)) return false;
    if (f.nota === "baixa" && !(r.feedback?.satisfaction != null && r.feedback.satisfaction <= 2)) return false;
    if (f.nota && f.nota !== "baixa" && r.feedback?.satisfaction !== Number(f.nota)) return false;
    if (f.status && r.color !== f.status) return false;
    return true;
  });
  const filtered = !!(f.aluno || f.periodo || f.venc || f.nota || f.status);

  const cards = [
    { label: "Fichas perto do fim", value: ind.nearExpiry, href: "?venc=soon" },
    { label: "Fichas vencidas", value: ind.expired, href: "?venc=expired", tone: ind.expired ? "text-red-600" : "" },
    { label: "Feedbacks recebidos", value: ind.received },
    { label: "Feedbacks pendentes", value: ind.pending, href: "?status=pending" },
    { label: "Não analisados", value: ind.notAnalyzed, href: "?status=received" },
    { label: "Alunos com relato de dor", value: ind.withPain, href: "?status=critical", tone: ind.withPain ? "text-red-600" : "" },
    { label: "Aguardando renovação", value: ind.awaitingRenewal },
    {
      label: "Satisfação média",
      value: ind.avgSatisfaction === null ? "—" : ind.avgSatisfaction.toFixed(1).replace(".", ","),
      icon: true,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {!settings.feedback_enabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          O formulário automático está <strong>desligado</strong>. Você ainda pode pedir o feedback manualmente.{" "}
          <Link href="/treinador/feedbacks/configuracoes" className="underline">
            Ligar nas configurações
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => {
          const inner = (
            <Card className={cn("h-full p-3", c.href && "transition-colors hover:border-zinc-300")}>
              <p className="text-xs text-zinc-500">{c.label}</p>
              <p className={cn("mt-1 flex items-center gap-1 text-2xl font-bold", c.tone)}>
                {c.value}
                {c.icon && <Star className="size-5 fill-amber-400 text-amber-400" />}
              </p>
            </Card>
          );
          return c.href ? (
            <Link key={c.label} href={c.href}>
              {inner}
            </Link>
          ) : (
            <div key={c.label}>{inner}</div>
          );
        })}
      </div>

      {/* Filtros (GET: funcionam sem JavaScript e podem ser salvos como favorito) */}
      <Card className="p-3">
        <form className="grid grid-cols-2 gap-3 sm:grid-cols-6 sm:items-end">
          <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
            <Label htmlFor="f-aluno">Aluno</Label>
            <Select id="f-aluno" name="aluno" defaultValue={f.aluno ?? ""}>
              <option value="">Todos</option>
              {students.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="f-periodo">Período</Label>
            <Select id="f-periodo" name="periodo" defaultValue={f.periodo ?? ""}>
              <option value="">Tudo</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
              <option value="365">Último ano</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="f-venc">Vencimento</Label>
            <Select id="f-venc" name="venc" defaultValue={f.venc ?? ""}>
              <option value="">Todos</option>
              <option value="soon">Perto do fim</option>
              <option value="expired">Vencidas</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="f-nota">Avaliação</Label>
            <Select id="f-nota" name="nota" defaultValue={f.nota ?? ""}>
              <option value="">Todas</option>
              <option value="baixa">Baixa (1–2 ★)</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} ★
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="f-status">Status</Label>
            <Select id="f-status" name="status" defaultValue={f.status ?? ""}>
              <option value="">Todos</option>
              {(Object.keys(COLOR_STATUS) as ColorStatus[]).map((k) => (
                <option key={k} value={k}>
                  {COLOR_STATUS[k].label}
                </option>
              ))}
            </Select>
          </div>
          <div className="col-span-2 flex gap-2 sm:col-span-1">
            <button type="submit" className={buttonVariants({ className: "flex-1" })}>
              Filtrar
            </button>
            {filtered && (
              <Link href="/treinador/feedbacks" className={buttonVariants({ variant: "ghost" })}>
                Limpar
              </Link>
            )}
          </div>
        </form>
      </Card>

      <div className="flex flex-wrap gap-3 text-xs text-zinc-600">
        {(Object.keys(COLOR_STATUS) as ColorStatus[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-full", DOT[k])} /> {COLOR_STATUS[k].label}
          </span>
        ))}
      </div>

      {list.length === 0 ? (
        <Card className="flex flex-col items-center p-8 text-center">
          <MessageSquareHeart className="mb-3 size-8 text-zinc-300" />
          <p className="font-medium">{filtered ? "Nada com esses filtros" : "Nenhum ciclo para acompanhar agora"}</p>
          <p className="mt-1 max-w-sm text-sm text-zinc-500">
            Fichas com data de término aparecem aqui {settings.feedback_lead_days} dias antes do fim, quando o formulário
            é liberado para o aluno. Você também pode pedir o feedback a qualquer momento na página da ficha ou do aluno.
          </p>
        </Card>
      ) : (
        <Card className="divide-y divide-zinc-100">
          {list.map((r) => (
            <Row key={r.key} r={r} />
          ))}
        </Card>
      )}
    </div>
  );
}

function Row({ r }: { r: CycleRow }) {
  const cs = COLOR_STATUS[r.color];
  const fb = r.feedback;
  const body = (
    <div className="flex min-w-60 flex-1 items-start gap-3">
      <span className={cn("mt-1.5 size-3 shrink-0 rounded-full", DOT[r.color])} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-medium">{r.studentName}</p>
          <Badge tone={cs.tone}>{cs.label}</Badge>
          {fb?.has_pain && (
            <Badge tone="danger">
              <AlertTriangle className="size-3" /> Dor {fb.pain_level != null ? `${fb.pain_level}/10` : ""}
            </Badge>
          )}
          {fb?.status === "draft" && <Badge>Rascunho do aluno</Badge>}
          {fb?.status === "requested" && <Badge>Solicitado</Badge>}
          {fb?.next_plan_id && <Badge tone="info">Renovada</Badge>}
        </div>
        <p className="truncate text-sm text-zinc-500">
          {r.planName}
          {r.endDate && ` · ${formatDate(r.endDate)}`}
          {r.daysLeft !== null && r.color !== "closed" && ` (${deadlineLabel(r.daysLeft)})`}
        </p>
        {fb?.satisfaction != null && (
          <p className="mt-0.5 inline-flex items-center gap-0.5 text-sm text-zinc-600">
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} className={i <= fb.satisfaction! ? "size-3.5 fill-amber-400 text-amber-400" : "size-3.5 text-zinc-300"} />
            ))}
          </p>
        )}
      </div>
    </div>
  );

  const hasAnswers = fb && ["submitted", "analyzed", "used"].includes(fb.status);
  if (hasAnswers) {
    return (
      <Link href={`/treinador/feedbacks/${fb.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50">
        {body}
        <ChevronRight className="size-5 shrink-0 text-zinc-300" />
      </Link>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      {body}
      <div className="flex w-full flex-wrap items-center gap-2 pl-6 sm:w-auto sm:pl-0">
      {r.planId && r.color === "pending" && (!fb || fb.status === "requested") && (
        <ActionForm action={requestFeedback.bind(null, r.planId)}>
          <SubmitButton size="sm" variant="outline">
            {fb?.status === "requested" ? "Pedir de novo" : "Solicitar feedback"}
          </SubmitButton>
        </ActionForm>
      )}
      <Link href={`/treinador/alunos/${r.studentId}/feedback`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
        Histórico
      </Link>
      </div>
    </div>
  );
}

function NotInstalled() {
  return (
    <Card className="p-6 text-sm text-zinc-600">
      <p className="font-medium text-zinc-900">Módulo ainda não ativado no banco de dados</p>
      <p className="mt-1">
        Rode o arquivo <code>supabase/migrations/004_feedback.sql</code> no SQL Editor do Supabase para ativar os feedbacks.
      </p>
    </Card>
  );
}
