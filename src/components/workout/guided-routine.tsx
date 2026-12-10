"use client";

import { useEffect, useState } from "react";
import { Check, Flame, Pause, Play, SkipBack, SkipForward, StretchHorizontal } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { routineSeconds, type Routine } from "@/lib/workout/routines";
import { cn } from "@/lib/utils";

function chime(final: boolean) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    (final ? [0, 0.2, 0.4] : [0]).forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = final ? 880 : 660;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.12);
    });
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // sem áudio
  }
  navigator.vibrate?.(final ? [200, 100, 200] : 120);
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`;

/** Card "Aquecimento (opcional) · 5 min · Começar" que abre o passo a passo com cronômetro. */
export function GuidedRoutineCard({ routine, className }: { routine: Routine; className?: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const minutes = Math.round(routineSeconds(routine) / 60);
  const Icon = routine.kind === "warmup" ? Flame : StretchHorizontal;
  return (
    <>
      <Card className={cn("flex items-center gap-3 p-3", className)}>
        <span className={cn("rounded-full p-2", routine.kind === "warmup" ? "bg-orange-50 text-orange-600" : "bg-sky-50 text-sky-700")}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {routine.kind === "warmup" ? "Aquecimento" : "Alongamento"}{" "}
            <span className="text-sm font-normal text-zinc-500">(opcional)</span>
          </p>
          <p className="text-sm text-zinc-500">
            {done ? "Feito ✓" : `${minutes} min · ${routine.steps.length} movimentos guiados`}
          </p>
        </div>
        <Button variant={done ? "ghost" : "outline"} size="sm" onClick={() => setOpen(true)}>
          {done ? "Refazer" : "Começar"}
        </Button>
      </Card>
      {open && (
        <GuidedRoutine
          routine={routine}
          onClose={(finished) => {
            setOpen(false);
            if (finished) setDone(true);
          }}
        />
      )}
    </>
  );
}

function GuidedRoutine({ routine, onClose }: { routine: Routine; onClose: (finished: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [endsAt, setEndsAt] = useState<number | null>(null); // null = pausado
  const [left, setLeft] = useState(routine.steps[0].seconds); // segundos restantes (quando pausado)
  const [finished, setFinished] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) {
        const next = index + 1;
        if (next >= routine.steps.length) {
          chime(true);
          setEndsAt(null);
          setFinished(true);
        } else {
          chime(false);
          setIndex(next);
          setEndsAt(t + routine.steps[next].seconds * 1000);
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [endsAt, index, routine.steps]);

  const step = routine.steps[index];
  const remaining = endsAt === null ? left : Math.max(0, Math.ceil((endsAt - now) / 1000));
  const nextStep = routine.steps[index + 1];
  const totalLeft = remaining + routine.steps.slice(index + 1).reduce((a, s) => a + s.seconds, 0);

  const go = (i: number) => {
    const target = Math.min(Math.max(i, 0), routine.steps.length - 1);
    setIndex(target);
    setLeft(routine.steps[target].seconds);
    if (endsAt !== null) {
      const t = Date.now();
      setNow(t);
      setEndsAt(t + routine.steps[target].seconds * 1000);
    }
  };
  const toggle = () => {
    if (endsAt === null) {
      const t = Date.now();
      setNow(t);
      setEndsAt(t + remaining * 1000);
    } else {
      setLeft(remaining);
      setEndsAt(null);
    }
  };

  return (
    <Modal open onClose={() => onClose(finished)} title={routine.title}>
      {finished ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="rounded-full bg-brand-50 p-3 text-brand-700">
            <Check className="size-8" />
          </span>
          <p className="text-lg font-semibold">
            {routine.kind === "warmup" ? "Aquecido! Bora treinar 💪" : "Alongamento concluído. Bom descanso!"}
          </p>
          <Button className="w-full" onClick={() => onClose(true)}>
            Fechar
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex gap-1" aria-hidden>
            {routine.steps.map((_, i) => (
              <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < index ? "bg-brand-500" : i === index ? "bg-brand-200" : "bg-zinc-200")} />
            ))}
          </div>
          <div className="text-center">
            <p className="text-sm text-zinc-500">
              {index + 1} de {routine.steps.length} · faltam {mmss(totalLeft)}
            </p>
            <p className="mt-1 text-xl font-semibold">{step.name}</p>
            <p className="mt-6 font-mono text-6xl font-bold tabular-nums" aria-live="off">
              {mmss(remaining)}
            </p>
            <p className="mx-auto mt-4 max-w-sm text-zinc-600">{step.howTo}</p>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Button variant="outline" size="lg" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Movimento anterior">
              <SkipBack />
            </Button>
            <Button size="lg" className="min-w-36" onClick={toggle}>
              {endsAt === null ? (
                <>
                  <Play /> {remaining === step.seconds && index === 0 ? "Começar" : "Continuar"}
                </>
              ) : (
                <>
                  <Pause /> Pausar
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => (index === routine.steps.length - 1 ? setFinished(true) : go(index + 1))}
              aria-label="Próximo movimento"
            >
              <SkipForward />
            </Button>
          </div>
          {nextStep && <p className="text-center text-sm text-zinc-500">A seguir: {nextStep.name}</p>}
        </div>
      )}
    </Modal>
  );
}
