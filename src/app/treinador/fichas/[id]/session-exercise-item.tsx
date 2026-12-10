"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, PlayCircle, SlidersHorizontal, Trash2 } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { cn, formatKg, formatReps, formatRest } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { moveSessionExercise, removeSessionExercise, updateSessionExercise } from "../actions";
import type { BuilderExercise } from "./types";
import { getTechnique, TECHNIQUE_CODES, TECHNIQUES, type GroupInfo } from "@/lib/techniques";

const REST_PRESETS = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

export function SessionExerciseItem({
  item,
  index,
  group,
  isFirst,
  isLast,
}: {
  item: BuilderExercise;
  index: number;
  group?: GroupInfo | null;
  isFirst: boolean;
  isLast: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionState>) =>
    startTransition(async () => {
      setError(undefined);
      const result = await fn();
      if (result.error) setError(result.error);
    });

  const name = item.exercise?.name ?? "Exercício removido";
  const technique = getTechnique(item.technique);

  return (
    <li
      className={cn(
        "rounded-lg border bg-surface transition-shadow",
        editing ? "border-brand-600 shadow-sm ring-2 ring-brand-600/10" : "border-zinc-200",
        group && "border-l-4 border-l-violet-500",
        group && !group.isLast && "-mb-1",
        pending && "opacity-60",
      )}
    >
      {group && (
        <p className="px-3 pt-2 text-[11px] font-semibold tracking-wide text-violet-700 uppercase">
          {group.label} · {group.index} de {group.size}
          {!group.isLast && " → sem descanso, vá para o próximo"}
        </p>
      )}
      <div className="flex items-start gap-3 p-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-white dark:text-zinc-50 tabular-nums">
          {index + 1}
        </span>

        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing((e) => !e)}>
          <p className="font-medium leading-snug">
            {name}
            {item.exercise?.video_url && <PlayCircle className="ml-1 inline size-3.5 text-zinc-400" aria-label="Tem vídeo" />}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {technique && !(technique.group && group) && <Badge tone="technique">{technique.label}</Badge>}
            <Badge tone="info">{item.sets} × {formatReps(item.reps_min, item.reps_max)}</Badge>
            {group && !group.isLast ? (
              <Badge>Sem descanso</Badge>
            ) : (
              <Badge>Desc. {formatRest(item.rest_seconds)}</Badge>
            )}
            {item.suggested_load_kg !== null && <Badge>{formatKg(item.suggested_load_kg)}</Badge>}
            {item.exercise && <Badge className="bg-transparent text-zinc-500">{item.exercise.muscle_group}</Badge>}
            {item.exercise?.is_archived && <Badge tone="warning">Arquivado</Badge>}
          </div>
          {item.notes && !editing && <p className="mt-1.5 text-sm text-zinc-500 italic">{item.notes}</p>}
        </button>

        <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Mover para cima"
              title="Mover para cima"
              disabled={pending || isFirst}
              onClick={() => run(() => moveSessionExercise(item.id, "up"))}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Mover para baixo"
              title="Mover para baixo"
              disabled={pending || isLast}
              onClick={() => run(() => moveSessionExercise(item.id, "down"))}
            >
              <ArrowDown />
            </Button>
          </div>
          <div className="flex gap-1">
            <Button
              variant={editing ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label="Editar prescrição"
              title="Editar prescrição"
              onClick={() => setEditing((e) => !e)}
            >
              <SlidersHorizontal />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Remover da sessão"
              title="Remover da sessão"
              className="text-red-600 hover:bg-red-50"
              disabled={pending}
              onClick={() => {
                if (window.confirm(`Remover "${name}" desta sessão?`)) run(() => removeSessionExercise(item.id));
              }}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div className="px-3 pb-3">
          <FormMessage state={{ error }} />
        </div>
      )}

      {editing && <PrescriptionForm item={item} onDone={() => setEditing(false)} />}
    </li>
  );
}

function PrescriptionForm({ item, onDone }: { item: BuilderExercise; onDone: () => void }) {
  const [state, action] = useFormAction(updateSessionExercise.bind(null, item.id), onDone);
  const fe = state.fieldErrors ?? {};
  const restOptions = REST_PRESETS.includes(item.rest_seconds)
    ? REST_PRESETS
    : [...REST_PRESETS, item.rest_seconds].sort((a, b) => a - b);

  return (
    <form action={action} className="flex flex-col gap-3 border-t border-zinc-100 p-3" noValidate>
      <FormMessage state={state.error ? state : undefined} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Field label="Séries" htmlFor={`sets-${item.id}`} error={fe.sets}>
          <Input id={`sets-${item.id}`} name="sets" type="number" inputMode="numeric" min={1} max={20} defaultValue={fieldValue(state, "sets", item.sets)} aria-invalid={!!fe.sets} />
        </Field>
        <Field label="Descanso" htmlFor={`rest-${item.id}`} error={fe.rest_seconds}>
          <Select id={`rest-${item.id}`} name="rest_seconds" defaultValue={fieldValue(state, "rest_seconds", item.rest_seconds)}>
            {restOptions.map((s) => (
              <option key={s} value={s}>
                {s === 0 ? "Sem descanso" : formatRest(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Reps mín." htmlFor={`rmin-${item.id}`} error={fe.reps_min}>
          <Input id={`rmin-${item.id}`} name="reps_min" type="number" inputMode="numeric" min={1} max={100} defaultValue={fieldValue(state, "reps_min", item.reps_min)} aria-invalid={!!fe.reps_min} />
        </Field>
        <Field label="Reps máx." htmlFor={`rmax-${item.id}`} error={fe.reps_max} hint="Vazio = fixo">
          <Input id={`rmax-${item.id}`} name="reps_max" type="number" inputMode="numeric" min={1} max={100} defaultValue={fieldValue(state, "reps_max", item.reps_max)} aria-invalid={!!fe.reps_max} />
        </Field>
        <Field label="Carga sugerida (kg)" htmlFor={`load-${item.id}`} error={fe.suggested_load_kg} className="col-span-2 sm:col-span-1">
          <Input
            id={`load-${item.id}`}
            name="suggested_load_kg"
            type="text"
            inputMode="decimal"
            placeholder="Opcional"
            defaultValue={fieldValue(state, "suggested_load_kg", item.suggested_load_kg)}
            aria-invalid={!!fe.suggested_load_kg}
          />
        </Field>
      </div>
      <TechniqueField item={item} state={state} />
      <Field label="Observações" htmlFor={`notes-${item.id}`} error={fe.notes}>
        <Textarea
          id={`notes-${item.id}`}
          name="notes"
          rows={2}
          defaultValue={fieldValue(state, "notes", item.notes)}
          placeholder="Ex.: cadência 3-0-1, pegada supinada, drop-set só na última série..."
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
      </div>
    </form>
  );
}

function TechniqueField({ item, state }: { item: BuilderExercise; state: ActionState }) {
  const [code, setCode] = useState<string>(String(fieldValue(state, "technique", item.technique ?? "")));
  const t = getTechnique(code);
  return (
    <Field
      label="Técnica (variável de treino)"
      htmlFor={`tech-${item.id}`}
      hint={t ? t.hint : "Opcional. Bi-set/tri-set juntam este exercício com os próximos da lista."}
    >
      <Select id={`tech-${item.id}`} name="technique" value={code} onChange={(e) => setCode(e.target.value)}>
        <option value="">Nenhuma (série normal)</option>
        <optgroup label="Agrupar com os próximos">
          {TECHNIQUE_CODES.filter((c) => "group" in TECHNIQUES[c]).map((c) => (
            <option key={c} value={c}>
              {TECHNIQUES[c].label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Método da série">
          {TECHNIQUE_CODES.filter((c) => !("group" in TECHNIQUES[c])).map((c) => (
            <option key={c} value={c}>
              {TECHNIQUES[c].label}
            </option>
          ))}
        </optgroup>
      </Select>
    </Field>
  );
}
