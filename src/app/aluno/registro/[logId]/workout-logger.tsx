"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Flag, Minus, Plus, SkipForward, Timer, Trash2, Loader2 } from "lucide-react";
import { saveSet, finishWorkout, discardWorkout } from "@/app/aluno/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Textarea, Label } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { ActionForm } from "@/components/ui/action-form";
import { VideoButton } from "@/components/workout/video-button";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue } from "@/lib/action-state";
import { cn, formatKg, formatReps, formatRest } from "@/lib/utils";
import { GroupBanner, TechniqueHint, groupCardClass } from "@/components/workout/technique-info";
import type { GroupInfo } from "@/lib/techniques";
import type { LoadSuggestion } from "@/lib/student-data";
import { LoadSuggestionNote } from "@/components/workout/load-suggestion";

export type LoggerExercise = {
  id: string;
  name: string;
  muscleGroup: string | null;
  videoUrl: string | null;
  tips: string | null;
  notes: string | null;
  technique: string | null;
  /** Bi-set/tri-set: posição no grupo. Sem descanso até o último do grupo. */
  group: GroupInfo | null;
  sets: number;
  repsMin: number;
  repsMax: number | null;
  restSeconds: number;
  suggestedLoad: number | null;
  lastLoad: { load: number | null; reps: number | null } | null;
  suggestion: LoadSuggestion | null;
  savedSets: ({ load: number | null; reps: number | null; completed: boolean } | null)[];
};

type SetState = { load: string; reps: string; completed: boolean; saving: boolean; error: boolean };

const toText = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : String(n).replace(".", ",");

function parseNum(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function initialSets(ex: LoggerExercise): SetState[] {
  const defaultLoad = toText(ex.lastLoad?.load ?? ex.suggestedLoad);
  let previousLoad = defaultLoad;
  return ex.savedSets.map((saved) => {
    const load = saved ? toText(saved.load) : previousLoad;
    previousLoad = load || previousLoad;
    return {
      load,
      reps: saved ? toText(saved.reps) : "",
      completed: saved?.completed ?? false,
      saving: false,
      error: false,
    };
  });
}

/** Relógio que atualiza a cada segundo (null até montar, evitando diferença com o servidor). */
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t0 = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(t0);
      clearInterval(id);
    };
  }, []);
  return now;
}

/** Mantém a tela acesa durante o treino, quando o navegador permite. */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const request = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === "visible") lock = await nav.wakeLock.request("screen");
      } catch {
        // sem suporte ou bateria fraca: segue sem
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, []);
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.2;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.15);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {
    // sem áudio
  }
  navigator.vibrate?.([200, 100, 200, 100, 300]);
}

function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function WorkoutLogger({
  logId,
  sessionName,
  startedAt,
  exercises,
}: {
  logId: string;
  sessionName: string;
  startedAt: string;
  exercises: LoggerExercise[];
}) {
  const [sets, setSets] = useState<Record<string, SetState[]>>(() =>
    Object.fromEntries(exercises.map((ex) => [ex.id, initialSets(ex)])),
  );
  const [rest, setRest] = useState<{ endsAt: number; total: number; label: string } | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [, startTransition] = useTransition();
  const now = useNow();
  const beeped = useRef(false);
  useWakeLock();

  const restLeft = rest && now ? Math.ceil((rest.endsAt - now) / 1000) : null;

  useEffect(() => {
    if (restLeft !== null && restLeft <= 0 && !beeped.current) {
      beeped.current = true;
      beep();
    }
  }, [restLeft]);

  const updateSet = useCallback((exId: string, index: number, patch: Partial<SetState>) => {
    setSets((prev) => ({
      ...prev,
      [exId]: prev[exId].map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
  }, []);

  const persist = useCallback(
    (exId: string, index: number, value: SetState) => {
      updateSet(exId, index, { saving: true, error: false });
      startTransition(async () => {
        const result = await saveSet(logId, exId, index + 1, {
          load_kg: parseNum(value.load),
          reps_done: value.reps ? Math.round(parseNum(value.reps) ?? 0) : null,
          completed: value.completed,
        });
        updateSet(exId, index, { saving: false, error: Boolean(result.error) });
      });
    },
    [logId, updateSet],
  );

  function changeLoad(ex: LoggerExercise, index: number, load: string) {
    setSets((prev) => {
      const list = prev[ex.id];
      const old = list[index].load;
      return {
        ...prev,
        // Repete a nova carga nas séries seguintes ainda não feitas que tinham a mesma carga.
        [ex.id]: list.map((s, i) =>
          i === index || (i > index && !s.completed && s.load === old) ? { ...s, load } : s,
        ),
      };
    });
  }

  function toggleSet(ex: LoggerExercise, index: number) {
    const current = sets[ex.id][index];
    const completing = !current.completed;
    const next: SetState = {
      ...current,
      completed: completing,
      reps: completing && !current.reps ? String(ex.repsMax ?? ex.repsMin) : current.reps,
    };
    updateSet(ex.id, index, next);
    persist(ex.id, index, next);
    const chained = ex.group && !ex.group.isLast;
    if (completing && ex.restSeconds > 0 && !chained) {
      beeped.current = false;
      setRest({ endsAt: Date.now() + ex.restSeconds * 1000, total: ex.restSeconds, label: ex.name });
    }
  }

  function addSet(ex: LoggerExercise) {
    setSets((prev) => {
      const list = prev[ex.id];
      const last = list[list.length - 1];
      return {
        ...prev,
        [ex.id]: [...list, { load: last?.load ?? "", reps: "", completed: false, saving: false, error: false }],
      };
    });
  }

  function removeLastSet(ex: LoggerExercise) {
    setSets((prev) => {
      const list = prev[ex.id];
      if (list.length <= 1 || list[list.length - 1].completed) return prev;
      return { ...prev, [ex.id]: list.slice(0, -1) };
    });
  }

  const allSets = Object.values(sets).flat();
  const doneCount = allSets.filter((s) => s.completed).length;
  const progress = allSets.length ? Math.round((doneCount / allSets.length) * 100) : 0;
  const elapsed = now ? (now - new Date(startedAt).getTime()) / 1000 : null;

  return (
    <div className="space-y-4 pb-32">
      {/* Cabeçalho */}
      <div className="sticky top-14 z-20 -mx-4 border-b border-zinc-200 bg-zinc-50/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Link href="/aluno" className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800">
              <ArrowLeft className="size-3.5" /> Treinos
            </Link>
            <h1 className="truncate text-lg font-bold">{sessionName}</h1>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-semibold tabular-nums">{elapsed === null ? "--:--" : formatClock(elapsed)}</p>
            <p className="text-xs text-zinc-500">
              {doneCount}/{allSets.length} séries
            </p>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {exercises.map((ex, exIndex) => {
        const list = sets[ex.id];
        const allDone = list.every((s) => s.completed);
        return (
          <Card key={ex.id} className={cn("overflow-hidden", groupCardClass(ex.group), allDone && "ring-2 ring-brand-500/40")}>
            <GroupBanner group={ex.group} className="px-4 pt-3" />
            <div className="flex items-start justify-between gap-3 p-4 pb-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-500">
                  {exIndex + 1}. {ex.muscleGroup}
                </p>
                <h2 className="text-base font-semibold leading-snug">{ex.name}</h2>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge>
                    {ex.sets} × {formatReps(ex.repsMin, ex.repsMax)}
                  </Badge>
                  <Badge>
                    <Timer className="size-3" />{" "}
                    {ex.group && !ex.group.isLast ? "Sem descanso" : formatRest(ex.restSeconds)}
                  </Badge>
                  {ex.suggestedLoad !== null && <Badge tone="info">Sugerido {formatKg(ex.suggestedLoad)}</Badge>}
                </div>
                {ex.lastLoad?.load !== null && ex.lastLoad?.load !== undefined && (
                  <p className="mt-1.5 text-sm text-brand-700">
                    Última vez: <strong>{formatKg(ex.lastLoad.load)}</strong>
                    {ex.lastLoad.reps ? ` × ${ex.lastLoad.reps}` : ""}
                  </p>
                )}
                <LoadSuggestionNote suggestion={ex.suggestion} className="mt-2" />
                <TechniqueHint technique={ex.technique} group={ex.group} className="mt-2" />
                {ex.notes && <p className="mt-1 text-sm text-zinc-600">{ex.notes}</p>}
              </div>
              {(ex.videoUrl || ex.tips) && <VideoButton url={ex.videoUrl} title={ex.name} tips={ex.tips} />}
            </div>

            <div className="px-4 pb-3">
              <div className="grid grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-2 px-1 pb-1 text-xs font-medium text-zinc-500">
                <span>Série</span>
                <span>Carga (kg)</span>
                <span>Reps</span>
                <span />
              </div>
              <div className="space-y-2">
                {list.map((s, i) => (
                  <div
                    key={i}
                    className={cn(
                      "grid grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-2 rounded-xl p-1 transition-colors",
                      s.completed && "bg-brand-50",
                    )}
                  >
                    <span className="text-center text-sm font-semibold text-zinc-600">{i + 1}</span>
                    <input
                      inputMode="decimal"
                      aria-label={`Carga da série ${i + 1}`}
                      placeholder="0"
                      value={s.load}
                      onChange={(e) => changeLoad(ex, i, e.target.value.replace(/[^\d.,]/g, ""))}
                      onBlur={() => s.completed && persist(ex.id, i, s)}
                      className="h-12 w-full rounded-lg border border-zinc-300 bg-white text-center text-lg font-semibold tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                    <input
                      inputMode="numeric"
                      aria-label={`Repetições da série ${i + 1}`}
                      placeholder={formatReps(ex.repsMin, ex.repsMax)}
                      value={s.reps}
                      onChange={(e) => updateSet(ex.id, i, { reps: e.target.value.replace(/\D/g, "") })}
                      onBlur={() => s.completed && persist(ex.id, i, s)}
                      className="h-12 w-full rounded-lg border border-zinc-300 bg-white text-center text-lg font-semibold tabular-nums placeholder:text-zinc-300 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => toggleSet(ex, i)}
                      aria-label={s.completed ? `Desmarcar série ${i + 1}` : `Concluir série ${i + 1}`}
                      aria-pressed={s.completed}
                      className={cn(
                        "flex h-12 w-14 items-center justify-center rounded-lg border-2 transition-colors",
                        s.completed
                          ? "border-brand-600 bg-brand-600 text-white"
                          : "border-zinc-300 bg-white text-zinc-400 hover:border-brand-600 hover:text-brand-600",
                        s.error && "border-red-500",
                      )}
                    >
                      {s.saving ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-6" strokeWidth={3} />}
                    </button>
                  </div>
                ))}
              </div>
              {list.some((s) => s.error) && (
                <p className="mt-2 text-sm text-red-600">Não foi possível salvar. Verifique a internet e toque de novo.</p>
              )}
              <div className="mt-2 flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => addSet(ex)}>
                  <Plus /> Série
                </Button>
                {list.length > 1 && !list[list.length - 1].completed && (
                  <Button variant="ghost" size="sm" onClick={() => removeLastSet(ex)}>
                    <Minus /> Série
                  </Button>
                )}
              </div>
            </div>
          </Card>
        );
      })}

      <div className="space-y-3 pt-2">
        <Button size="lg" className="w-full" onClick={() => setFinishOpen(true)}>
          <Flag /> Finalizar treino
        </Button>
        <ActionForm
          action={discardWorkout.bind(null, logId)}
          confirm="Descartar este treino? Tudo o que foi registrado nele será apagado."
          className="flex flex-col items-center"
        >
          <SubmitButton variant="ghost" size="sm" className="text-red-600" pendingText="Descartando...">
            <Trash2 /> Descartar treino
          </SubmitButton>
        </ActionForm>
      </div>

      {/* Cronômetro de descanso */}
      {rest && restLeft !== null && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-zinc-500">
                {restLeft > 0 ? `Descanso · ${rest.label}` : "Descanso concluído — próxima série!"}
              </p>
              <p
                className={cn(
                  "font-mono text-3xl font-bold tabular-nums",
                  restLeft <= 0 ? "text-brand-600" : restLeft <= 10 ? "text-amber-600" : "text-zinc-900",
                )}
              >
                {formatClock(Math.max(0, restLeft))}
              </p>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-zinc-200">
                <div
                  className="h-full bg-brand-600 transition-[width] duration-1000 ease-linear"
                  style={{ width: `${Math.max(0, Math.min(100, (restLeft / rest.total) * 100))}%` }}
                />
              </div>
            </div>
            {restLeft > 0 && (
              <Button
                variant="outline"
                size="lg"
                onClick={() => setRest((r) => r && { ...r, endsAt: r.endsAt + 15000, total: r.total + 15 })}
              >
                +15s
              </Button>
            )}
            <Button variant={restLeft > 0 ? "secondary" : "primary"} size="lg" onClick={() => setRest(null)}>
              {restLeft > 0 ? (
                <>
                  <SkipForward /> Pular
                </>
              ) : (
                "OK"
              )}
            </Button>
          </div>
        </div>
      )}

      <FinishModal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        logId={logId}
        doneCount={doneCount}
        totalCount={allSets.length}
      />
    </div>
  );
}

const EFFORT_LABELS: Record<number, string> = {
  1: "Muito leve",
  3: "Leve",
  5: "Moderado",
  7: "Pesado",
  9: "Muito pesado",
  10: "Máximo",
};

function FinishModal({
  open,
  onClose,
  logId,
  doneCount,
  totalCount,
}: {
  open: boolean;
  onClose: () => void;
  logId: string;
  doneCount: number;
  totalCount: number;
}) {
  const [state, formAction] = useFormAction(finishWorkout.bind(null, logId));
  const [effort, setEffort] = useState<number | null>(Number(fieldValue(state, "perceived_effort", "")) || null);

  return (
    <Modal open={open} onClose={onClose} title="Finalizar treino" description="Como foi o treino de hoje?">
      <form action={formAction} className="space-y-5">
        {doneCount < totalCount && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            {doneCount === 0
              ? "Você ainda não marcou nenhuma série como feita."
              : `Você fez ${doneCount} de ${totalCount} séries. Pode finalizar assim mesmo.`}
          </p>
        )}
        <div>
          <Label>Esforço percebido (1 a 10)</Label>
          <input type="hidden" name="perceived_effort" value={effort ?? ""} />
          <div className="mt-2 grid grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setEffort(effort === n ? null : n)}
                aria-pressed={effort === n}
                className={cn(
                  "h-12 rounded-lg border-2 text-lg font-semibold transition-colors",
                  effort === n
                    ? n >= 9
                      ? "border-red-600 bg-red-600 text-white"
                      : n >= 7
                        ? "border-amber-500 bg-amber-500 text-white"
                        : "border-brand-600 bg-brand-600 text-white"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="mt-2 h-5 text-sm text-zinc-500">
            {effort
              ? EFFORT_LABELS[effort] ?? EFFORT_LABELS[effort - 1] ?? ""
              : "Toque no número que representa o quanto o treino foi puxado."}
          </p>
        </div>
        <div>
          <Label htmlFor="comment">Comentário (opcional)</Label>
          <Textarea
            id="comment"
            name="comment"
            rows={3}
            maxLength={1000}
            defaultValue={fieldValue(state, "comment", "")}
            placeholder="Ex.: senti o ombro no supino, aumentei a carga no leg press..."
            className="mt-1"
          />
        </div>
        <FormMessage state={state} />
        <SubmitButton size="lg" className="w-full" pendingText="Salvando...">
          <Flag /> Concluir treino
        </SubmitButton>
      </form>
    </Modal>
  );
}
