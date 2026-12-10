import { House } from "lucide-react";

export function AuthShell({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30">
            <House className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-surface p-6 shadow-sm">{children}</div>
        <p className="mt-6 text-center text-xs text-zinc-500">Minha Casa · Central de Gestão Familiar</p>
      </div>
    </main>
  );
}
