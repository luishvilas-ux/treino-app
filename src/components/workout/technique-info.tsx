import { Link2, Zap } from "lucide-react";
import { getTechnique, type GroupInfo } from "@/lib/techniques";
import { cn } from "@/lib/utils";

/** Faixa no topo do card: "Bi-set · 1 de 2 — sem descanso, vá para o próximo". */
export function GroupBanner({ group, className }: { group: GroupInfo | null | undefined; className?: string }) {
  if (!group) return null;
  return (
    <p className={cn("flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-violet-700", className)}>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Link2 className="size-3.5" />
        {group.label} · {group.index} de {group.size}
      </span>
      <span className="font-normal text-violet-600">
        {group.isLast ? "— agora descanse" : "— sem descanso, vá direto para o próximo"}
      </span>
    </p>
  );
}

/** Explicação da técnica (drop-set, pirâmide...). Não repete o bi-set já mostrado no GroupBanner. */
export function TechniqueHint({
  technique,
  group,
  className,
}: {
  technique: string | null | undefined;
  group: GroupInfo | null | undefined;
  className?: string;
}) {
  const t = getTechnique(technique);
  if (!t || (t.group && group)) return null;
  return (
    <div className={cn("rounded-md bg-violet-50 px-2.5 py-1.5 text-sm text-violet-900 ring-1 ring-violet-600/15 ring-inset", className)}>
      <p className="flex items-center gap-1 font-semibold">
        <Zap className="size-3.5" /> {t.label}
      </p>
      <p className="text-violet-800">{t.hint}</p>
    </div>
  );
}

/** Cores do card de um exercício que faz parte de um grupo. */
export function groupCardClass(group: GroupInfo | null | undefined) {
  return group ? "border-l-4 border-l-violet-500" : undefined;
}
