"use client";

import { addCategory } from "./actions";
import { useFormAction } from "@/lib/use-form-action";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import type { Category } from "@/lib/types";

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
