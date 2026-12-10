"use client";

import { useState } from "react";
import { Check, Copy, Pencil, UserPlus } from "lucide-react";
import { inviteMember, addDependent, updateMember } from "@/app/family/actions";
import { useFormAction } from "@/lib/use-form-action";
import { fieldValue, type ActionState } from "@/lib/action-state";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { MODULES, type Member } from "@/lib/types";

export function InviteDialog() {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(inviteMember);
  const [copied, setCopied] = useState(false);
  const link = (state as ActionState & { link?: string }).link;
  const full = link && typeof window !== "undefined" ? `${window.location.origin}${link}` : "";
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><UserPlus />Convidar</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Convidar integrante" description="A pessoa entra com o próprio e-mail e senha.">
        {link ? (
          <div className="flex flex-col gap-3">
            <FormMessage state={state} />
            <div className="flex gap-2">
              <Input readOnly value={full} onFocus={(e) => e.currentTarget.select()} aria-label="Link do convite" />
              <Button variant="outline" onClick={() => { navigator.clipboard.writeText(full); setCopied(true); }} aria-label="Copiar link">{copied ? <Check /> : <Copy />}</Button>
            </div>
            <a className="text-sm font-medium text-brand-700" target="_blank" rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`Você foi convidado(a) para a nossa família no app Minha Casa: ${full}`)}`}>Enviar pelo WhatsApp</a>
            <p className="text-xs text-zinc-500">Por segurança, o link aparece só agora. Se perder, gere um novo convite (o anterior é cancelado).</p>
          </div>
        ) : (
          <form action={action} className="flex flex-col gap-4">
            <FormMessage state={state} />
            <Field label="E-mail" htmlFor="inv_email" error={state.fieldErrors?.email}><Input id="inv_email" name="email" type="email" defaultValue={fieldValue(state, "email")} required /></Field>
            <Field label="Nome (opcional)" htmlFor="inv_name"><Input id="inv_name" name="display_name" defaultValue={fieldValue(state, "display_name")} /></Field>
            <Field label="Perfil" htmlFor="inv_role"><Select id="inv_role" name="role" defaultValue={fieldValue(state, "role", "member")}>
              <option value="member">Integrante familiar</option><option value="admin">Administrador familiar</option>
            </Select></Field>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <SubmitButton pendingText="Gerando...">Gerar link de convite</SubmitButton>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

export function DependentForm() {
  const [state, action] = useFormAction(addDependent);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input name="display_name" placeholder="Nome (ex.: filho, sem login)" aria-label="Nome do integrante sem login" />
        <SubmitButton variant="outline" pendingText="...">Adicionar</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function MemberDialog({ member, isSelf }: { member: Member; isSelf: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useFormAction(updateMember, () => setOpen(false));
  return (
    <>
      <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`Editar ${member.display_name}`}><Pencil /></Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Editar ${member.display_name}`}>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={member.id} />
          <FormMessage state={state} />
          <Field label="Nome" htmlFor={`m_name_${member.id}`}><Input id={`m_name_${member.id}`} name="display_name" defaultValue={member.display_name} /></Field>
          {member.user_id && (
            <Field label="Perfil" htmlFor={`m_role_${member.id}`} hint={isSelf ? "A família precisa de pelo menos um administrador." : undefined}>
              <Select id={`m_role_${member.id}`} name="role" defaultValue={member.role}><option value="member">Integrante</option><option value="admin">Administrador</option></Select>
            </Field>
          )}
          {member.user_id && member.role !== "admin" && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Módulos liberados</legend>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(MODULES).map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name={`perm_${k}`} defaultChecked={member.permissions?.[k] !== false} className="size-4 accent-brand-600" />{l}
                  </label>
                ))}
              </div>
              <p className="text-xs text-zinc-500">Sem acesso ao Financeiro, a pessoa ainda pode registrar abastecimentos e compras; os lançamentos são gerados automaticamente.</p>
            </fieldset>
          )}
          {member.role === "admin" && Object.keys(MODULES).map((k) => <input key={k} type="hidden" name={`perm_${k}`} value="on" />)}
          {!member.user_id && <input type="hidden" name="role" value="member" />}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton pendingText="Salvando...">Salvar</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
