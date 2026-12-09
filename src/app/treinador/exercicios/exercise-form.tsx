"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Search } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import type { Exercise } from "@/lib/database.types";
import { getYouTubeId, MUSCLE_GROUPS } from "@/lib/utils";
import { youtubeSearchUrl } from "@/lib/exercise-catalog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Card, CardContent } from "@/components/ui/card";

type ExerciseValues = Pick<Exercise, "name" | "muscle_group" | "video_url" | "execution_tips">;

export function ExerciseForm({
  action,
  exercise,
  muscleGroups = [],
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  exercise?: ExerciseValues;
  /** Grupos já usados pelo treinador (somados à lista padrão nas sugestões). */
  muscleGroups?: string[];
}) {
  const [state, formAction] = useFormAction(action);
  const suggestions = Array.from(new Set([...MUSCLE_GROUPS, ...muscleGroups])).sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {/* A key muda após "salvar e adicionar outro", limpando os campos. */}
      <ExerciseFields key={state.success ?? "form"} exercise={exercise} state={state} suggestions={suggestions} />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {!exercise && (
          <IntentButton intent="another" variant="outline">
            Salvar e adicionar outro
          </IntentButton>
        )}
        <IntentButton intent="save">{exercise ? "Salvar alterações" : "Salvar exercício"}</IntentButton>
      </div>
    </form>
  );
}

function ExerciseFields({
  exercise,
  state,
  suggestions,
}: {
  exercise?: ExerciseValues;
  state: ActionState;
  suggestions: string[];
}) {
  const fe = state.fieldErrors ?? {};
  const [videoUrl, setVideoUrl] = useState(fieldValue(state, "video_url", exercise?.video_url));
  const videoId = getYouTubeId(videoUrl);
  const [name, setName] = useState(fieldValue(state, "name", exercise?.name));

  return (
    <Card>
      <CardContent className="grid gap-4">
        <Field label="Nome do exercício" htmlFor="name" error={fe.name}>
          <Input
            id="name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Supino reto com barra"
            required
            autoFocus={!exercise}
            aria-invalid={!!fe.name}
          />
        </Field>
        <Field label="Grupo muscular" htmlFor="muscle_group" error={fe.muscle_group}>
          <Input
            id="muscle_group"
            name="muscle_group"
            list="muscle-groups"
            defaultValue={fieldValue(state, "muscle_group", exercise?.muscle_group)}
            placeholder="Escolha ou digite"
            autoComplete="off"
            required
            aria-invalid={!!fe.muscle_group}
          />
          <datalist id="muscle-groups">
            {suggestions.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
        <Field
          label="Vídeo demonstrativo (YouTube)"
          htmlFor="video_url"
          error={fe.video_url}
          hint="Cole o link do vídeo (youtube.com, youtu.be ou Shorts)."
        >
          <Input
            id="video_url"
            name="video_url"
            type="url"
            inputMode="url"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            aria-invalid={!!fe.video_url}
          />
        </Field>
        {!videoId && name.trim().length > 2 && (
          <a
            href={youtubeSearchUrl(name)}
            target="_blank"
            rel="noopener noreferrer"
            className="-mt-2 inline-flex w-fit items-center gap-1.5 text-sm text-brand-700 hover:underline"
          >
            <Search className="size-4" /> Procurar vídeo de &quot;{name.trim()}&quot; no YouTube
          </a>
        )}
        {videoId && (
          <div className="overflow-hidden rounded-lg border border-zinc-200">
            <iframe
              className="aspect-video w-full"
              src={`https://www.youtube-nocookie.com/embed/${videoId}`}
              title="Pré-visualização do vídeo"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
        <Field label="Dicas de execução" htmlFor="execution_tips" error={fe.execution_tips}>
          <Textarea
            id="execution_tips"
            name="execution_tips"
            rows={4}
            defaultValue={fieldValue(state, "execution_tips", exercise?.execution_tips)}
            placeholder="Ex.: Escápulas retraídas, descer a barra até a linha do peito, cotovelos a ~45°."
          />
        </Field>
      </CardContent>
    </Card>
  );
}

/** Botão de envio que manda name="intent" no FormData. */
function IntentButton({ intent, variant, children }: { intent: string; variant?: "outline"; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      disabled={pending}
      className={buttonVariants({ variant, size: "lg", className: "w-full sm:w-auto" })}
    >
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </button>
  );
}
