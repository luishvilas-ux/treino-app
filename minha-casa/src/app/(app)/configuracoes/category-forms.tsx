"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { addCategory, updateCategory } from "./actions";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue } from "@/lib/action-state";
import { Field, Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { CATEGORY_ICONS, CategoryIcon } from "@/components/finance/category-icon";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0ea5e9", "#ec4899", "#8b5cf6", "#64748b",
  "#78716c", "#f97316", "#14b8a6", "#22c55e", "#a855f7", "#e11d48", "#d97706", "#94a3b8"];

export function AddCategoryForm({ parents }: { parents: Category[] }) {
  const [state, action] = useFormAction(addCategory);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto]">
        <Input name="name" placeholder="Nova categoria" aria-label="Nome da categoria" />
        <Select name="kind" aria-label="Tipo" defaultValue="expense"><option value="expense">Despesa</option><option value="income">Receita</option></Select>
        <Select name="parent_id" aria-label="Categoria-mãe" defaultValue="">
          <option value="">Categoria principal</option>
          {parents.map((p) => <option key={p.id} value={p.id}>Subcategoria de {p.name} ({p.kind === "income" ? "receita" : "despesa"})</option>)}
        </Select>
        <SubmitButton pendingText="...">Adicionar</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function EditCategoryDialog({ category }: { category: Category }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(updateCategory, () => setOpen(false));
  const [color, setColor] = useState(category.color ?? "");
  const [icon, setIcon] = useState(category.icon ?? "");
  const e = state.fieldErrors ?? {};
  return (
    <>
      <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`Editar ${category.name}`}><Pencil /></Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Editar categoria"
        description={category.system_key ? "Categoria padrão: pode ser renomeada; as integrações (veículos, compras, casa) continuam funcionando." : undefined}>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={category.id} />
          <input type="hidden" name="color" value={color} />
          <input type="hidden" name="icon" value={icon} />
          <FormMessage state={state.error ? state : undefined} />
          <Field label="Nome" htmlFor={`cat_name_${category.id}`} error={e.name}>
            <Input id={`cat_name_${category.id}`} name="name" defaultValue={fieldValue(state, "name", category.name)} maxLength={60} required />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Cor</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor">
              {COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Cor ${c}`} onClick={() => setColor(c)}
                  className={cn("size-8 rounded-full ring-offset-2 ring-offset-surface", color === c && "ring-2 ring-zinc-900")} style={{ background: c }} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Ícone</legend>
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-9" role="radiogroup" aria-label="Ícone">
              {Object.entries(CATEGORY_ICONS).map(([k, v]) => (
                <button key={k} type="button" role="radio" aria-checked={icon === k} aria-label={v.label} title={v.label} onClick={() => setIcon(k)}
                  className={cn("flex size-10 items-center justify-center rounded-lg hover:bg-zinc-100", icon === k && "bg-zinc-100 ring-2 ring-zinc-900")}>
                  <CategoryIcon name={k} color={color || null} className="size-5" />
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
