import { LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { requireTrainer } from "@/lib/dal";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Nome do treinador + botão Sair. Também garante que só treinadores vejam o painel. */
export async function UserMenu({ compact = false }: { compact?: boolean }) {
  const { profile } = await requireTrainer();
  const name = profile.full_name || profile.email;

  return (
    <div className="flex items-center gap-3">
      {!compact && (
        <>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
            {initials(name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-zinc-900">{name}</p>
            <p className="text-xs text-zinc-500">Treinador</p>
          </div>
        </>
      )}
      <form action={signOut}>
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-lg p-2 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          title="Sair"
        >
          <LogOut className="size-5" />
          {compact && <span>Sair</span>}
        </button>
      </form>
    </div>
  );
}
