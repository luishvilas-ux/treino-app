import { cn } from "@/lib/utils";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// Tons suaves (fundo + texto) que funcionam no claro e no escuro.
const TONES = [
  "bg-brand-100 text-brand-800",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
  "bg-red-100 text-red-800",
  "bg-zinc-100 text-zinc-700",
];

/** Cor fixa por pessoa: o mesmo nome sempre ganha a mesma cor. */
function toneFor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

const SIZES = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-14 text-lg" } as const;

/** Bolinha com as iniciais da pessoa, numa cor fixa para ela. */
export function Avatar({
  name,
  id,
  size = "md",
  className,
}: {
  name: string;
  /** Usado para escolher a cor (se faltar, usa o nome). */
  id?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        SIZES[size],
        toneFor(id || name),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
