"use client";

import { useState } from "react";
import { Eye, EyeOff, Wand2 } from "lucide-react";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { useFormAction } from "@/lib/use-form-action";
import type { Profile } from "@/lib/database.types";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { Card, CardContent } from "@/components/ui/card";
import { rememberInitialPassword } from "@/components/trainer/invite";

function generatePassword() {
  // Sem caracteres ambíguos (0/O, 1/l/I) para facilitar o aluno digitar.
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(values, (v) => chars[v % chars.length]).join("");
}

export function StudentForm({
  action,
  student,
  submitLabel,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  student?: Pick<Profile, "full_name" | "email" | "phone" | "birth_date" | "goal" | "notes">;
  submitLabel: string;
}) {
  const [state, formAction] = useFormAction(action);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const isEdit = Boolean(student);
  const fe = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // Cadastro novo: guarda a senha só nesta aba, para montar o convite de WhatsApp.
        if (!isEdit) rememberInitialPassword(String(new FormData(e.currentTarget).get("email") ?? ""), password);
      }}
      className="flex flex-col gap-6"
      noValidate
    >
      <FormMessage state={state} />

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo" htmlFor="full_name" error={fe.full_name} className="sm:col-span-2">
            <Input id="full_name" name="full_name" defaultValue={fieldValue(state, "full_name", student?.full_name)} autoComplete="off" required aria-invalid={!!fe.full_name} />
          </Field>
          <Field label="E-mail (login do aluno)" htmlFor="email" error={fe.email}>
            <Input id="email" name="email" type="email" inputMode="email" defaultValue={fieldValue(state, "email", student?.email)} autoComplete="off" required aria-invalid={!!fe.email} />
          </Field>
          <Field label="Telefone / WhatsApp" htmlFor="phone" error={fe.phone}>
            <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={fieldValue(state, "phone", student?.phone)} placeholder="(11) 99999-9999" />
          </Field>
          <Field label="Data de nascimento" htmlFor="birth_date" error={fe.birth_date}>
            <Input id="birth_date" name="birth_date" type="date" defaultValue={fieldValue(state, "birth_date", student?.birth_date)} />
          </Field>
          <Field
            label={isEdit ? "Nova senha (opcional)" : "Senha inicial"}
            htmlFor="password"
            error={fe.password}
            hint={isEdit ? "Deixe em branco para manter a senha atual." : "Envie essa senha ao aluno. Ele poderá trocá-la depois."}
          >
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="pr-10"
                  aria-invalid={!!fe.password}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-zinc-400 hover:text-zinc-700"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button
                variant="outline"
                size="icon"
                className="h-11 w-11"
                title="Gerar senha"
                onClick={() => {
                  setPassword(generatePassword());
                  setShowPassword(true);
                }}
              >
                <Wand2 />
              </Button>
            </div>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-4">
          <Field label="Objetivo" htmlFor="goal" error={fe.goal}>
            <Input id="goal" name="goal" defaultValue={fieldValue(state, "goal", student?.goal)} placeholder="Ex.: Hipertrofia, emagrecimento, condicionamento..." />
          </Field>
          <Field
            label="Observações e restrições físicas"
            htmlFor="notes"
            error={fe.notes}
            hint="Lesões, dores, limitações, medicamentos... Aparece em destaque ao montar a ficha."
          >
            <Textarea id="notes" name="notes" rows={4} defaultValue={fieldValue(state, "notes", student?.notes)} />
          </Field>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <SubmitButton size="lg" className="w-full sm:w-auto" pendingText="Salvando...">
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
