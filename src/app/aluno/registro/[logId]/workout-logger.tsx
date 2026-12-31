"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, Check, ChevronDown, CloudOff, Flag, Minus, Plus, SkipForward, Timer, Trash2, Trophy, Loader2, X } from "lucide-react";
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
import { Confetti } from "@/components/motion/confetti";
import { ExerciseTrend } from "@/components/workout/exercise-trend";
import type { RecentLoad } from "@/lib/workout/trend";
import { cn, formatKg, formatReps, formatRest } from "@/lib/utils";
import { GroupBanner, TechniqueHint, groupCardClass } from "@/components/workout/technique-info";
import type { GroupInfo } from "@/lib/techniques";
import type { LoadSuggestion } from "@/lib/student-data";
import { LoadSuggestionNote } from "@/components/workout/load-suggestion";
import { GuidedRoutineCard } from "@/components/workout/guided-routine";
import { sessionFocus, stretchFor, warmupFor } from "@/lib/workout/routines";
import { enqueue, flushQueue, queuedKeys } from "@/lib/offline-queue";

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
  /** Maior carga já registrada neste exercício (treinos anteriores), para avisar recorde. */
  bestLoad: number | null;
  /** Maior carga de cada um dos últimos treinos (mais antigo → mais novo), para o mini-gráfico. */
  recent: RecentLoad[];
  /** id do exercício (catálogo), para recordes. */
  exerciseId: string | null;
  savedSets: ({ load: number | null; reps: number | null; completed: boolean } | null)[];
};

/** queued: guardada no aparelho (sem internet), será enviada depois. */
type SetState = { load: string; reps: string; completed: boolean; saving: boolean; error: boolean; queued?: boolean };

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

/** Está com internet? (true até montar, para não piscar aviso no servidor.) */
function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const t = setTimeout(update, 0);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

type Rest = { endsAt: number; total: number; label: string; id: string };

function hhmm(ms: number) {
  return new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

async function closeRestNotifications() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const list = (await reg?.getNotifications({ tag: "descanso" })) ?? [];
    list.forEach((n) => n.close());
  } catch {
    // sem suporte
  }
}

/**
 * Descanso com o app em segundo plano.
 * - Ao começar o descanso (app aberto) já pede ao servidor o aviso do fim: não depende de o app
 *   conseguir falar com o servidor depois de a tela apagar. Se o app estiver visível no fim, o
 *   service worker ignora o aviso (o cronômetro já apita).
 * - Ao sair do app, mostra "termina às HH:MM" na tela de bloqueio.
 * - Pular o descanso, somar tempo ou sair da tela cancela o aviso anterior.
 * Só funciona com as notificações do app ativadas neste aparelho.
 */
function useRestNotifications(rest: Rest | null, nextLabel: () => string, logId: string) {
  const restRef = useRef(rest);
  const nextRef = useRef(nextLabel);
  useEffect(() => {
    restRef.current = rest;
    nextRef.current = nextLabel;
  });

  // Agenda o aviso do fim assim que o descanso começa (ou muda o horário de término).
  const restId = rest?.id;
  const endsAt = rest?.endsAt;
  useEffect(() => {
    if (!restId || !endsAt || endsAt - Date.now() < 3000) return;
    const id = `${restId}-${endsAt}`;
    const next = nextRef.current();
    const label = restRef.current?.label ?? "";
    fetch("/api/descanso", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id,
        endsAt,
        title: "Descanso acabou! 💪",
        body: next ? `Próxima: ${next}` : `Volte para o treino: ${label}`,
        url: `/aluno/registro/${logId}`,
      }),
    }).catch(() => {});
    return () => {
      fetch("/api/descanso", {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cancel: id }),
      }).catch(() => {});
    };
  }, [restId, endsAt, logId]);

  // Mostra "termina às HH:MM" quando o app vai para segundo plano; limpa ao voltar.
  useEffect(() => {
    const onChange = async () => {
      const r = restRef.current;
      if (document.visibilityState === "hidden") {
        if (!r || r.endsAt - Date.now() < 3000) return;
        if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
        const next = nextRef.current();
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          await reg?.showNotification(`Descanso · ${r.label}`, {
            body: `Termina às ${hhmm(r.endsAt)}${next ? ` · Próxima: ${next}` : ""}`,
            tag: "descanso",
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            silent: true,
            data: { url: `/aluno/registro/${logId}` },
          });
        } catch {
          // sem suporte
        }
      } else {
        closeRestNotifications();
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [logId]);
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
  const [rest, setRest] = useState<Rest | null>(null);
  // Exercícios concluídos ficam recolhidos, exceto o último mexido e os que o aluno abriu.
  const [lastTouched, setLastTouched] = useState<string | null>(null);
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  // Ao recolher um exercício acima, mantém na tela o exercício que o aluno está mexendo.
  const anchor = useRef<{ id: string; top: number } | null>(null);
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (!a) return;
    const el = document.getElementById(`ex-${a.id}`);
    if (!el) return;
    const diff = el.getBoundingClientRect().top - a.top;
    if (Math.abs(diff) > 1) window.scrollBy(0, diff);
  }, [lastTouched]);
  const [warmup, stretch] = useMemo(() => {
    const focus = sessionFocus(exercises.map((e) => e.muscleGroup));
    return [warmupFor(focus), stretchFor(focus)];
  }, [exercises]);
  const [finishOpen, setFinishOpen] = useState(false);
  const [, startTransition] = useTransition();
  const now = useNow();
  const beeped = useRef(false);
  const online = useOnline();
  const [toast, setToast] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(0);
  const best = useRef(new Map(exercises.map((e) => [e.id, e.bestLoad ?? 0])));
  useWakeLock();

  /** Próxima série a fazer (para o aviso de descanso). */
  const nextLabel = () => {
    for (const ex of exercises) {
      const list = sets[ex.id];
      const i = list.findIndex((x) => !x.completed);
      if (i < 0) continue;
      // "Supino reto, série 3 de 4 · 40 kg × 10" (carga/repetições já preenchidas na série).
      const load = list[i].load.trim();
      const reps = list[i].reps.trim();
      const kg = load ? `${load.replace(".", ",")} kg` : "";
      const target = kg && reps ? ` · ${kg} × ${reps}` : kg || reps ? ` · ${kg || `${reps} reps`}` : "";
      return `${ex.name}, série ${i + 1} de ${list.length}${target}`.slice(0, 180);
    }
    return "";
  };
  useRestNotifications(rest, nextLabel, logId);

  // Séries guardadas sem internet: marca na tela e envia quando a conexão voltar.
  const syncQueued = useCallback(async () => {
    const sent = await flushQueue();
    const mine = sent
      .filter((s) => s.key.startsWith(`${logId}|`))
      .map((s) => ({ key: s.key.slice(logId.length + 1), ok: s.ok }));
    if (!mine.length) return;
    setSets((prev) => {
      const next = { ...prev };
      for (const { key, ok } of mine) {
        const [exId, n] = key.split("|");
        if (next[exId]) next[exId] = next[exId].map((x, i) => (i === Number(n) - 1 ? { ...x, queued: false, error: !ok } : x));
      }
      return next;
    });
  }, [logId]);
  useEffect(() => {
    const pending = queuedKeys(logId);
    if (pending.size) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a fila só existe no navegador
      setSets((prev) => {
        const next = { ...prev };
        for (const k of pending) {
          const [exId, n] = k.split("|");
          if (next[exId]) next[exId] = next[exId].map((x, i) => (i === Number(n) - 1 ? { ...x, queued: true } : x));
        }
        return next;
      });
    }
    syncQueued();
    const id = setInterval(() => {
      if (navigator.onLine && queuedKeys(logId).size) syncQueued();
    }, 15000);
    window.addEventListener("online", syncQueued);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", syncQueued);
    };
  }, [logId, syncQueued]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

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
      const values = {
        load_kg: parseNum(value.load),
        reps_done: value.reps ? Math.round(parseNum(value.reps) ?? 0) : null,
        completed: value.completed,
      };
      const keep = () => {
        enqueue({ logId, exId, setNumber: index + 1, values });
        updateSet(exId, index, { saving: false, error: false, queued: true });
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        keep();
        return;
      }
      updateSet(exId, index, { saving: true, error: false });
      startTransition(async () => {
        try {
          const result = await saveSet(logId, exId, index + 1, values);
          updateSet(exId, index, { saving: false, error: Boolean(result.error), queued: false });
        } catch {
          keep(); // caiu a conexão no meio: guarda no aparelho
        }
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

  /** "Usar 42 kg": preenche a carga nas séries ainda não feitas deste exercício. */
  function applyLoad(ex: LoggerExercise, load: number) {
    setSets((prev) => ({
      ...prev,
      [ex.id]: prev[ex.id].map((s) => (s.completed ? s : { ...s, load: toText(load) })),
    }));
  }

  function toggleSet(ex: LoggerExercise, index: number) {
    const current = sets[ex.id][index];
    const completing = !current.completed;
    if (lastTouched !== ex.id) {
      const el = document.getElementById(`ex-${ex.id}`);
      if (el) anchor.current = { id: ex.id, top: el.getBoundingClientRect().top };
    }
    setLastTouched(ex.id);
    // Terminou o exercício: rola até o próximo que falta.
    if (completing && sets[ex.id].every((s, i) => i === index || s.completed)) {
      const next = exercises.find((e) => e.id !== ex.id && !sets[e.id].every((s) => s.completed));
      if (next) {
        setTimeout(() => {
          document.getElementById(`ex-${next.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 350);
      }
    }
    const next: SetState = {
      ...current,
      completed: completing,
      reps: completing && !current.reps ? String(ex.repsMax ?? ex.repsMin) : current.reps,
    };
    updateSet(ex.id, index, next);
    persist(ex.id, index, next);
    if (completing) {
      const load = parseNum(next.load);
      const prevBest = best.current.get(ex.id) ?? 0;
      if (load !== null && prevBest > 0 && load > prevBest) {
        setToast(`🏆 Novo recorde no ${ex.name}: ${formatKg(load)} (antes ${formatKg(prevBest)})`);
        setConfetti((n) => n + 1);
        navigator.vibrate?.([80, 60, 80]);
      }
      if (load !== null && load > prevBest) best.current.set(ex.id, load);
    }
    const chained = ex.group && !ex.group.isLast;
    if (completing && ex.restSeconds > 0 && !chained) {
      beeped.current = false;
      setRest({ endsAt: Date.now() + ex.restSeconds * 1000, total: ex.restSeconds, label: ex.name, id: `${logId.slice(0, 8)}-${Date.now()}` });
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
  const queuedCount = allSets.filter((s) => s.queued).length;
  const doneCount = allSets.filter((s) => s.completed).length;
  const progress = allSets.length ? Math.round((doneCount / allSets.length) * 100) : 0;
  const currentId = exercises.find((e) => !sets[e.id].every((s) => s.completed))?.id ?? null;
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
        {(!online || queuedCount > 0) && (
          <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
            <CloudOff className="size-3.5 shrink-0" />
            {online
              ? `Enviando ${queuedCount} ${queuedCount === 1 ? "série guardada" : "séries guardadas"}…`
              : "Sem internet: pode continuar. As séries ficam guardadas no celular e são enviadas quando o sinal voltar."}
          </p>
        )}
      </div>

      <RestNotificationHint />
      {doneCount === 0 && <GuidedRoutineCard routine={warmup} />}

      {exercises.map((ex, exIndex) => {
        const list = sets[ex.id];
        const allDone = list.every((s) => s.completed);
        const isCurrent = ex.id === currentId;
        const collapsed = allDone && ex.id !== lastTouched && !opened.has(ex.id);
        if (collapsed) {
          const top = Math.max(0, ...list.map((s) => parseNum(s.load) ?? 0));
          return (
            <button
              key={ex.id}
              id={`ex-${ex.id}`}
              type="button"
              onClick={() => setOpened((o) => new Set(o).add(ex.id))}
              className="flex w-full scroll-mt-32 items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-left"
              aria-label={`${ex.name}: concluído. Toque para abrir`}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                <Check className="size-4" strokeWidth={3} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{ex.name}</span>
                <span className="block text-sm text-zinc-500">
                  {list.length} {list.length === 1 ? "série" : "séries"}
                  {top > 0 && ` · até ${formatKg(top)}`}
                </span>
              </span>
              <ChevronDown className="size-5 shrink-0 text-zinc-400" />
            </button>
          );
        }
        return (
          <Card
            key={ex.id}
            id={`ex-${ex.id}`}
            className={cn(
              "scroll-mt-32 overflow-hidden",
              groupCardClass(ex.group),
              allDone && "ring-2 ring-brand-500/40",
              isCurrent && doneCount > 0 && "border-brand-600 ring-2 ring-brand-600/15",
            )}
          >
            <GroupBanner group={ex.group} className="px-4 pt-3" />
            <div className="flex items-start justify-between gap-3 p-4 pb-2">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                  {exIndex + 1}. {ex.muscleGroup}
                  {isCurrent && doneCount > 0 && <Badge tone="success">Agora</Badge>}
                  {allDone && (
                    <button
                      type="button"
                      className="text-brand-700 underline-offset-2 hover:underline"
                      onClick={() => {
                        setOpened((o) => {
                          const n = new Set(o);
                          n.delete(ex.id);
                          return n;
                        });
                        if (lastTouched === ex.id) setLastTouched(null);
                      }}
                    >
                      Recolher
                    </button>
                  )}
                </p>
                <ExerciseTrend name={ex.name} recent={ex.recent} />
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
                <LoadSuggestionNote suggestion={ex.suggestion} className="mt-2" onApply={(load) => applyLoad(ex, load)} />
                <TechniqueHint technique={ex.technique} group={ex.group} className="mt-2" />
                {ex.notes && <p className="mt-1 text-sm text-zinc-600">{ex.notes}</p>}
              </div>
              {(ex.videoUrl || ex.tips) && <VideoButton url={ex.videoUrl} title={ex.name} tips={ex.tips} compact className="px-2.5" />}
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
                      className="h-12 w-full rounded-lg border border-zinc-300 bg-surface text-center text-lg font-semibold tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                    <input
                      inputMode="numeric"
                      aria-label={`Repetições da série ${i + 1}`}
                      placeholder={formatReps(ex.repsMin, ex.repsMax)}
                      value={s.reps}
                      onChange={(e) => updateSet(ex.id, i, { reps: e.target.value.replace(/\D/g, "") })}
                      onBlur={() => s.completed && persist(ex.id, i, s)}
                      className="h-12 w-full rounded-lg border border-zinc-300 bg-surface text-center text-lg font-semibold tabular-nums placeholder:text-zinc-300 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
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
                          : "border-zinc-300 bg-surface text-zinc-400 hover:border-brand-600 hover:text-brand-600",
                        s.error && "border-red-500",
                        s.queued && "border-amber-500 bg-amber-500",
                      )}
                    >
                      {s.saving ? (
                        <Loader2 className="size-5 animate-spin" />
                      ) : s.queued ? (
                        <CloudOff className="size-5" aria-label="guardada no celular" />
                      ) : (
                        <Check className={cn("size-6", s.completed && "motion-pop")} strokeWidth={3} />
                      )}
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
        <GuidedRoutineCard routine={stretch} />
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
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-surface/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur">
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
        online={online}
        queuedCount={queuedCount}
      />

      {confetti > 0 && toast?.startsWith("🏆") && <Confetti key={confetti} />}
      {toast && (
        <div role="status" className="motion-fade-down fixed inset-x-4 top-20 z-40 mx-auto flex max-w-md items-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
          <Trophy className="size-5 shrink-0 text-amber-400" />
          <span className="flex-1">{toast}</span>
        </div>
      )}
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
  online,
  queuedCount,
}: {
  open: boolean;
  onClose: () => void;
  logId: string;
  doneCount: number;
  totalCount: number;
  online: boolean;
  queuedCount: number;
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
                    : "border-zinc-200 bg-surface text-zinc-700 hover:border-zinc-400",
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
        {(!online || queuedCount > 0) && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <CloudOff className="mt-0.5 size-4 shrink-0" />
            {online
              ? "Enviando as séries guardadas no celular… Aguarde um instante para concluir."
              : "Sem internet agora. Suas séries estão guardadas no celular — conclua quando o sinal voltar."}
          </p>
        )}
        <SubmitButton size="lg" className="w-full" pendingText="Salvando..." disabled={!online || queuedCount > 0}>
          <Flag /> Concluir treino
        </SubmitButton>
      </form>
    </Modal>
  );
}

/** Convite para ativar notificações (aviso do fim do descanso fora do app). Volta no próximo treino enquanto o aparelho não estiver inscrito. */
function RestNotificationHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // Mostra enquanto este aparelho NÃO estiver inscrito para receber avisos (permissão sozinha não basta).
    (async () => {
      try {
        const supported = typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
        if (!supported || sessionStorage.getItem("dica-descanso-fechada")) return;
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        setShow(Notification.permission !== "granted" || !sub);
      } catch {
        setShow(false);
      }
    })();
  }, []);
  if (!show) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
      <Bell className="mt-0.5 size-4 shrink-0" />
      <p className="flex-1">
        Quer ser avisado quando o descanso acabar, mesmo usando outro app?{" "}
        <Link href="/aluno/notificacoes" className="font-medium underline">
          Ative as notificações
        </Link>
        .
      </p>
      <button
        type="button"
        aria-label="Fechar dica"
        onClick={() => {
          sessionStorage.setItem("dica-descanso-fechada", "1");
          setShow(false);
        }}
        className="-m-1 rounded p-1 text-sky-700 hover:bg-sky-100"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
