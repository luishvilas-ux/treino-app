"use client";

import { useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { fieldValue } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import { createClient } from "@/lib/supabase/client";
import type { BodyAssessment } from "@/lib/database.types";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { Card } from "@/components/ui/card";
import { saveAssessment } from "./actions";
import {
  BASIC_FIELDS,
  CIRCUMFERENCE_FIELDS,
  PHOTO_BUCKET,
  PHOTO_FIELDS,
  SKINFOLD_FIELDS,
  type PhotoFieldName,
} from "./fields";

type NumberField = { name: string; label: string; unit: string };

/** Reduz a foto (máx. 1600px, JPEG) antes de enviar: mais rápido no 4G e ocupa menos espaço. */
async function compress(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file; // formato que o navegador não abre (ex.: HEIC em alguns aparelhos): envia como está
  }
}

function PhotoInput({
  studentId,
  name,
  label,
  initialPath,
  initialUrl,
}: {
  studentId: string;
  name: PhotoFieldName;
  label: string;
  initialPath: string | null;
  initialUrl: string | null;
}) {
  const [path, setPath] = useState(initialPath);
  const [preview, setPreview] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function upload(file: File) {
    setBusy(true);
    setError(undefined);
    const blob = await compress(file);
    const isJpeg = blob.type === "image/jpeg";
    const ext = isJpeg ? "jpg" : (file.name.split(".").pop() || "jpg").toLowerCase();
    const newPath = `${studentId}/${crypto.randomUUID()}.${ext}`;
    const { error: err } = await createClient()
      .storage.from(PHOTO_BUCKET)
      .upload(newPath, blob, { contentType: isJpeg ? "image/jpeg" : file.type || "image/jpeg" });
    setBusy(false);
    if (err) {
      setError("Não foi possível enviar a foto. Tente de novo.");
      return;
    }
    setPath(newPath);
    setPreview(URL.createObjectURL(blob));
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-800">{label}</span>
      <input type="hidden" name={name} value={path ?? ""} />
      <label className="relative flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-zinc-300 bg-zinc-50 text-zinc-400 hover:border-brand-500">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={`Foto ${label}`} className="size-full object-cover" />
        ) : busy ? (
          <Loader2 className="size-6 animate-spin" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs">
            <Camera className="size-6" /> Adicionar
          </span>
        )}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
        {preview && (
          <button
            type="button"
            aria-label={`Remover foto ${label}`}
            className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
            onClick={(e) => {
              e.preventDefault();
              setPath(null);
              setPreview(null);
            }}
          >
            <X className="size-4" />
          </button>
        )}
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function AssessmentForm({
  studentId,
  assessment,
  photoUrls = {},
  defaultSex,
  defaultHeight,
  defaultDate,
  hasBirthDate,
  isTrainer,
}: {
  studentId: string;
  assessment?: BodyAssessment | null;
  photoUrls?: Partial<Record<PhotoFieldName, string>>;
  defaultSex?: "M" | "F" | null;
  /** Altura da última avaliação (adulto não muda): já vem preenchida. */
  defaultHeight?: number | null;
  defaultDate: string;
  hasBirthDate: boolean;
  isTrainer: boolean;
}) {
  const [state, action] = useFormAction(saveAssessment.bind(null, studentId, assessment?.id ?? null));
  const fe = state.fieldErrors ?? {};
  const [showSkinfolds, setShowSkinfolds] = useState(
    isTrainer || SKINFOLD_FIELDS.some((f) => assessment?.[f.name] !== null && assessment?.[f.name] !== undefined),
  );

  const num = (f: NumberField) => {
    const current =
      (assessment?.[f.name as keyof BodyAssessment] as number | null | undefined) ??
      (!assessment && f.name === "height_cm" ? defaultHeight : null);
    return (
      <Field key={f.name} label={`${f.label} (${f.unit})`} htmlFor={f.name} error={fe[f.name]}>
        <Input
          id={f.name}
          name={f.name}
          type="text"
          inputMode="decimal"
          defaultValue={fieldValue(state, f.name, current ?? null)}
          aria-invalid={!!fe[f.name]}
        />
      </Field>
    );
  };

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state.error ? state : undefined} />

      <Card className="flex flex-col gap-4 p-4">
        <h2 className="font-semibold">Básico</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Data" htmlFor="measured_on" error={fe.measured_on} className="col-span-2 sm:col-span-1">
            <Input id="measured_on" name="measured_on" type="date" defaultValue={fieldValue(state, "measured_on", assessment?.measured_on ?? defaultDate)} />
          </Field>
          {BASIC_FIELDS.map(num)}
          <Field label="% de gordura" htmlFor="body_fat_pct" error={fe.body_fat_pct} hint="Vazio = calcula pelas dobras">
            <Input
              id="body_fat_pct"
              name="body_fat_pct"
              type="text"
              inputMode="decimal"
              defaultValue={fieldValue(state, "body_fat_pct", assessment?.body_fat_pct ?? null)}
              aria-invalid={!!fe.body_fat_pct}
            />
          </Field>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <h2 className="font-semibold">Circunferências</h2>
        <p className="-mt-2 text-sm text-zinc-500">Com fita métrica, sempre do mesmo lado do corpo. Preencha só o que quiser acompanhar.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{CIRCUMFERENCE_FIELDS.map(num)}</div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Dobras cutâneas</h2>
          {!showSkinfolds && (
            <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setShowSkinfolds(true)}>
              Preencher dobras
            </button>
          )}
        </div>
        {showSkinfolds ? (
          <>
            <p className="-mt-2 text-sm text-zinc-500">
              Medidas com adipômetro (protocolo de Pollock). Com as 7 dobras, ou com 3 (homem: peitoral, abdominal e coxa; mulher:
              tríceps, suprailíaca e coxa), o app calcula o % de gordura.
              {!hasBirthDate && " Para calcular, o aluno precisa ter a data de nascimento no cadastro."}
            </p>
            <Field label="Sexo (para o cálculo)" htmlFor="sex" className="sm:max-w-xs">
              <Select id="sex" name="sex" defaultValue={fieldValue(state, "sex", assessment?.sex ?? defaultSex ?? "")}>
                <option value="">—</option>
                <option value="F">Feminino</option>
                <option value="M">Masculino</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{SKINFOLD_FIELDS.map(num)}</div>
          </>
        ) : (
          <p className="-mt-2 text-sm text-zinc-500">Opcional: normalmente feito pelo treinador, com adipômetro.</p>
        )}
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <h2 className="font-semibold">Fotos de evolução</h2>
        <p className="-mt-2 text-sm text-zinc-500">
          Mesma roupa, mesma luz e mesmo lugar ajudam a comparar. Só você e seu {isTrainer ? "aluno" : "treinador"} veem as fotos.
        </p>
        <div className="grid max-w-md grid-cols-3 gap-3">
          {PHOTO_FIELDS.map((f) => (
            <PhotoInput
              key={f.name}
              studentId={studentId}
              name={f.name}
              label={f.label}
              initialPath={assessment?.[f.name] ?? null}
              initialUrl={photoUrls[f.name] ?? null}
            />
          ))}
        </div>
      </Card>

      <Field label="Observações" htmlFor="notes" error={fe.notes}>
        <Textarea id="notes" name="notes" rows={2} defaultValue={fieldValue(state, "notes", assessment?.notes ?? null)} />
      </Field>

      <SubmitButton size="lg" className="w-full sm:w-auto sm:self-end" pendingText="Salvando...">
        Salvar avaliação
      </SubmitButton>
    </form>
  );
}
