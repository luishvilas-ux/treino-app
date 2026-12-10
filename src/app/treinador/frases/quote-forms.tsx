"use client";

import { useState } from "react";
import { Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { SubmitButton } from "@/components/ui/submit-button";
import { ActionForm } from "@/components/ui/action-form";
import { FormMessage } from "@/components/ui/form-message";
import { cn } from "@/lib/utils";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

function QuoteFields({ state, text, author, prefix }: { state: ActionState; text?: string; author?: string | null; prefix: string }) {
  const [count, setCount] = useState((fieldValue(state, "text", text) || "").length);
  return (
    <>
      <Field label="Frase" htmlFor={`${prefix}-text`} hint={`${count}/280`}>
        <Textarea
          id="text"
          name="text"
          rows={3}
          maxLength={280}
          required
          defaultValue={fieldValue(state, "text", text)}
          onChange={(e) => setCount(e.target.value.length)}
          placeholder="Ex.: Cada treino conta. Orgulhe-se do esforço de hoje!"
        />
      </Field>
      <Field label="Autor (opcional)" htmlFor={`${prefix}-author`} hint="Em branco: aparece assinada com o seu nome.">
        <Input id={`${prefix}-author`} name="author" maxLength={80} defaultValue={fieldValue(state, "author", author)} />
      </Field>
    </>
  );
}

export function AddQuoteForm({ action }: { action: Action }) {
  const [key, setKey] = useState(0);
  const [state, formAction] = useFormAction(action, () => setKey((k) => k + 1));
  return (
    <form action={formAction} className="flex flex-col gap-3" key={key}>
      <QuoteFields state={state} prefix="nova" />
      <FormMessage state={state} />
      <SubmitButton pendingText="Salvando..." className="self-start">
        <Plus /> Adicionar frase
      </SubmitButton>
    </form>
  );
}

export function QuoteRow({
  id,
  text,
  author,
  active,
  update,
  toggle,
  remove,
}: {
  id: string;
  text: string;
  author: string | null;
  active: boolean;
  update: Action;
  toggle: Action;
  remove: Action;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useFormAction(update, () => setOpen(false));
  return (
    <li className={cn("flex flex-col gap-2 px-4 py-3", !active && "bg-zinc-50")}>
      <div className="flex items-start gap-2">
        <p className={cn("flex-1 whitespace-pre-line", !active && "text-zinc-500")}>
          “{text}”{author && <span className="text-sm text-zinc-500"> — {author}</span>}
        </p>
        {!active && <Badge>Pausada</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          <Pencil /> Editar
        </Button>
        <ActionForm action={toggle}>
          <SubmitButton variant="ghost" size="sm">
            {active ? (
              <>
                <Pause /> Pausar
              </>
            ) : (
              <>
                <Play /> Ativar
              </>
            )}
          </SubmitButton>
        </ActionForm>
        <ActionForm action={remove} confirm="Excluir esta frase?">
          <SubmitButton variant="ghost" size="sm" className="text-red-600">
            <Trash2 /> Excluir
          </SubmitButton>
        </ActionForm>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Editar frase">
        <form action={formAction} className="flex flex-col gap-3">
          <QuoteFields state={state} text={text} author={author} prefix={`q-${id}`} />
          <FormMessage state={state} />
          <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
        </form>
      </Modal>
    </li>
  );
}

export function AddManyQuotesForm({ action }: { action: Action }) {
  const [key, setKey] = useState(0);
  const [state, formAction] = useFormAction(action, () => setKey((k) => k + 1));
  return (
    <form action={formAction} className="flex flex-col gap-3" key={key}>
      <Field label="Uma frase por linha" htmlFor="lines" hint="Pode colar com numeração (1., 2., ...): o app tira sozinho.">
        <Textarea
          id="lines"
          name="lines"
          rows={6}
          required
          defaultValue={fieldValue(state, "lines")}
          placeholder={"1. Um passo, outro passo, e olha onde eu cheguei.\n2. Meu ritmo é meu, meu caminho também."}
        />
      </Field>
      <FormMessage state={state} />
      <SubmitButton pendingText="Adicionando..." variant="outline" className="self-start">
        <Plus /> Adicionar todas
      </SubmitButton>
    </form>
  );
}
