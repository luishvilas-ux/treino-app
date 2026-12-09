import "server-only";
import Link from "next/link";
import { Pencil, Ruler, Trash2 } from "lucide-react";
import type { createClient } from "@/lib/supabase/server";
import type { BodyAssessment } from "@/lib/database.types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { EmptyState } from "@/components/ui/empty-state";
import { bmi } from "@/lib/body-fat";
import { formatDate } from "@/lib/utils";
import { deleteAssessment } from "./actions";
import { CIRCUMFERENCE_FIELDS, PHOTO_BUCKET, PHOTO_FIELDS, SKINFOLD_FIELDS, type PhotoFieldName } from "./fields";

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type PhotoUrls = Partial<Record<PhotoFieldName, string>>;

/** Avaliações do aluno (mais recente primeiro) + links temporários das fotos. */
export async function getAssessments(supabase: Supabase, studentId: string) {
  const { data } = await supabase
    .from("body_assessments")
    .select("*")
    .eq("student_id", studentId)
    .order("measured_on", { ascending: false })
    .order("created_at", { ascending: false });
  const rows = data ?? [];
  const paths = rows.flatMap((r) => PHOTO_FIELDS.map((f) => r[f.name]).filter((p): p is string => !!p));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  const photosOf = (r: BodyAssessment): PhotoUrls =>
    Object.fromEntries(PHOTO_FIELDS.flatMap((f) => (r[f.name] && urls.get(r[f.name]!) ? [[f.name, urls.get(r[f.name]!)!]] : [])));
  return rows.map((r) => ({ ...r, photos: photosOf(r) }));
}

export type AssessmentWithPhotos = Awaited<ReturnType<typeof getAssessments>>[number];

const fmt = (n: number | null | undefined, unit: string) =>
  n === null || n === undefined ? "—" : `${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit}`;

function Diff({ now, before, lowerIsBetter }: { now: number | null; before: number | null; lowerIsBetter?: boolean }) {
  if (now === null || before === null) return null;
  const d = Math.round((Number(now) - Number(before)) * 10) / 10;
  if (d === 0) return <span className="text-xs text-zinc-400">=</span>;
  const good = lowerIsBetter ? d < 0 : d > 0;
  return (
    <span className={good ? "text-xs font-medium text-brand-700" : "text-xs font-medium text-zinc-500"}>
      {d > 0 ? "+" : "−"}
      {Math.abs(d).toLocaleString("pt-BR")}
    </span>
  );
}

/** Linha simples (uma série). */
function MiniChart({ label, unit, points }: { label: string; unit: string; points: { date: string; value: number }[] }) {
  if (points.length < 2) return null;
  const W = 320;
  const H = 90;
  const pad = 10;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => pad + (i * (W - 2 * pad)) / (points.length - 1);
  const y = (v: number) => pad + (1 - (v - min) / span) * (H - 2 * pad);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  return (
    <div>
      <p className="flex items-baseline justify-between text-sm font-medium">
        {label}
        <span className="text-xs font-normal text-zinc-500">
          {fmt(min, unit)} – {fmt(max, unit)}
        </span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-24 w-full" role="img" aria-label={`Evolução de ${label}`}>
        <path d={d} fill="none" stroke="var(--color-brand-600)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={4} fill="white" stroke="var(--color-brand-600)" strokeWidth={2}>
            <title>{`${formatDate(p.date)}: ${fmt(p.value, unit)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function series(list: AssessmentWithPhotos[], key: "weight_kg" | "body_fat_pct" | "waist_cm") {
  return [...list]
    .reverse()
    .filter((a) => a[key] !== null)
    .map((a) => ({ date: a.measured_on, value: Number(a[key]) }));
}

export function AssessmentView({
  list,
  newHref,
  editHref,
}: {
  list: AssessmentWithPhotos[];
  newHref: string;
  editHref: (id: string) => string;
}) {
  if (!list.length) {
    return (
      <EmptyState
        icon={Ruler}
        title="Nenhuma avaliação ainda"
        description="Registre peso, medidas, dobras cutâneas e fotos para acompanhar a evolução."
        action={
          <Link href={newHref} className={buttonVariants()}>
            Fazer a primeira avaliação
          </Link>
        }
      />
    );
  }

  const latest = list[0];
  const first = list[list.length - 1];
  const withFront = list.filter((a) => a.photos.photo_front);
  const compare = withFront.length >= 2 ? [withFront[withFront.length - 1], withFront[0]] : null;

  const summary = [
    { label: "Peso", key: "weight_kg", unit: "kg", lower: true },
    { label: "% gordura", key: "body_fat_pct", unit: "%", lower: true },
    { label: "Cintura", key: "waist_cm", unit: "cm", lower: true },
    { label: "Braço", key: "arm_cm", unit: "cm", lower: false },
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4">
        <p className="text-sm text-zinc-500">
          Última avaliação: <strong className="text-zinc-900">{formatDate(latest.measured_on)}</strong>
          {list.length > 1 && <> · comparando com a primeira ({formatDate(first.measured_on)})</>}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {summary.map((s) => (
            <div key={s.key} className="rounded-lg bg-zinc-50 p-2.5">
              <p className="text-xs text-zinc-500">{s.label}</p>
              <p className="text-lg font-bold tabular-nums">{fmt(latest[s.key], s.unit)}</p>
              {list.length > 1 && <Diff now={latest[s.key]} before={first[s.key]} lowerIsBetter={s.lower} />}
            </div>
          ))}
        </div>
        {bmi(latest.weight_kg, latest.height_cm ?? list.find((a) => a.height_cm)?.height_cm ?? null) && (
          <p className="mt-2 text-sm text-zinc-500">
            IMC: {bmi(latest.weight_kg, latest.height_cm ?? list.find((a) => a.height_cm)?.height_cm ?? null)?.toLocaleString("pt-BR")}
          </p>
        )}
      </Card>

      {list.length > 1 && (
        <Card className="grid gap-4 p-4 sm:grid-cols-3">
          <MiniChart label="Peso" unit="kg" points={series(list, "weight_kg")} />
          <MiniChart label="% de gordura" unit="%" points={series(list, "body_fat_pct")} />
          <MiniChart label="Cintura" unit="cm" points={series(list, "waist_cm")} />
        </Card>
      )}

      {compare && (
        <Card className="p-4">
          <p className="mb-2 text-sm font-semibold">Antes e depois</p>
          <div className="grid grid-cols-2 gap-3">
            {compare.map((a) => (
              <figure key={a.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.photos.photo_front} alt={`Frente em ${formatDate(a.measured_on)}`} className="aspect-[3/4] w-full rounded-lg object-cover" />
                <figcaption className="mt-1 text-center text-xs text-zinc-500">
                  {formatDate(a.measured_on)} · {fmt(a.weight_kg, "kg")}
                </figcaption>
              </figure>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {list.map((a, i) => {
          const circ = CIRCUMFERENCE_FIELDS.filter((f) => a[f.name] !== null);
          const folds = SKINFOLD_FIELDS.filter((f) => a[f.name] !== null);
          const photos = PHOTO_FIELDS.filter((f) => a.photos[f.name]);
          return (
            <details key={a.id} className="group rounded-xl border border-zinc-200 bg-white" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4">
                <span className="font-medium">{formatDate(a.measured_on)}</span>
                <span className="flex flex-wrap justify-end gap-1.5">
                  {a.weight_kg !== null && <Badge>{fmt(a.weight_kg, "kg")}</Badge>}
                  {a.body_fat_pct !== null && <Badge tone="info">{fmt(a.body_fat_pct, "%")} gordura</Badge>}
                  {photos.length > 0 && <Badge>{photos.length} foto{photos.length > 1 ? "s" : ""}</Badge>}
                </span>
              </summary>
              <div className="flex flex-col gap-3 border-t border-zinc-100 p-4 text-sm">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                  {a.height_cm !== null && (
                    <div>
                      <dt className="text-zinc-500">Altura</dt>
                      <dd>{fmt(a.height_cm, "cm")}</dd>
                    </div>
                  )}
                  {circ.map((f) => (
                    <div key={f.name}>
                      <dt className="text-zinc-500">{f.label}</dt>
                      <dd>{fmt(a[f.name], "cm")}</dd>
                    </div>
                  ))}
                </dl>
                {folds.length > 0 && (
                  <div>
                    <p className="font-medium">Dobras (mm)</p>
                    <p className="text-zinc-600">{folds.map((f) => `${f.label} ${fmt(a[f.name], "")}`).join(" · ")}</p>
                  </div>
                )}
                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {photos.map((f) => (
                      <a key={f.name} href={a.photos[f.name]} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.photos[f.name]} alt={f.label} className="aspect-[3/4] w-full rounded-md object-cover" />
                        <span className="block text-center text-xs text-zinc-500">{f.label}</span>
                      </a>
                    ))}
                  </div>
                )}
                {a.notes && <p className="whitespace-pre-line text-zinc-600 italic">{a.notes}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={editHref(a.id)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <Pencil /> Editar
                  </Link>
                  <ActionForm action={deleteAssessment.bind(null, a.id)} confirm="Excluir esta avaliação (e as fotos)?">
                    <SubmitButton variant="ghost" size="sm" className="text-red-600" pendingText="Excluindo...">
                      <Trash2 /> Excluir
                    </SubmitButton>
                  </ActionForm>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
