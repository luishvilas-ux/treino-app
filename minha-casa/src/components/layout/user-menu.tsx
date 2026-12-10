import Link from "next/link";
import { LogOut, Settings } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { switchFamily } from "@/app/family/actions";
import { Avatar } from "@/components/ui/avatar";
import type { Family, Member } from "@/lib/types";

export function UserMenu({ member, family, families }: { member: Member; family: Family; families: Family[] }) {
  return (
    <div className="flex flex-col gap-2">
      {families.length > 1 && (
        <form action={switchFamily} className="flex gap-1">
          <select name="family_id" defaultValue={family.id} aria-label="Trocar de família"
            className="h-9 flex-1 rounded-lg border border-zinc-200 bg-surface px-2 text-sm">
            {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <button className="rounded-lg border border-zinc-200 px-2 text-xs">Trocar</button>
        </form>
      )}
      <div className="flex items-center gap-2">
        <Avatar name={member.display_name} id={member.id} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{member.display_name}</p>
          <p className="truncate text-xs text-zinc-500">{member.role === "admin" ? "Administrador(a)" : "Integrante"}</p>
        </div>
        <Link href="/configuracoes" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Configurações"><Settings className="size-4" /></Link>
        <form action={signOut}>
          <button className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Sair"><LogOut className="size-4" /></button>
        </form>
      </div>
    </div>
  );
}
