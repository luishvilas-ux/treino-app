"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Eye, EyeOff, Monitor, Moon, Sun } from "lucide-react";
import { formatBRL } from "@/lib/money";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark" | "system";
type Prefs = {
  theme: Theme;
  setTheme: (t: Theme) => void;
  hideValues: boolean;
  toggleHideValues: () => void;
};

const Ctx = createContext<Prefs | null>(null);

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

function applyTheme(theme: Theme) {
  const resolved = theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
  document.documentElement.dataset.theme = resolved;
}

export function UiPrefsProvider({
  initialTheme,
  initialHideValues,
  children,
}: {
  initialTheme: Theme;
  initialHideValues: boolean;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [hideValues, setHide] = useState(initialHideValues);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    setCookie("theme", t);
    applyTheme(t);
  }, []);

  const toggleHideValues = useCallback(() => {
    setHide((h) => {
      setCookie("hide_values", h ? "0" : "1");
      return !h;
    });
  }, []);

  return <Ctx.Provider value={{ theme, setTheme, hideValues, toggleHideValues }}>{children}</Ctx.Provider>;
}

export function useUiPrefs() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useUiPrefs fora do UiPrefsProvider");
  return ctx;
}

/** Valor em Real que respeita "ocultar valores". */
export function Amount({
  value,
  className,
  signed,
  tone,
}: {
  value: string | number | null | undefined;
  className?: string;
  /** Mostra "+" / "−" conforme o sinal. */
  signed?: boolean;
  /** Colore conforme o sinal (positivo/negativo). */
  tone?: boolean;
}) {
  const { hideValues } = useUiPrefs();
  const n = Number(value ?? 0);
  const text = formatBRL(Math.abs(n));
  const sign = signed ? (n > 0 ? "+ " : n < 0 ? "− " : "") : n < 0 ? "− " : "";
  return (
    <span
      className={cn("tabular-nums whitespace-nowrap", tone && (n < 0 ? "text-red-700" : n > 0 ? "text-brand-700" : ""), className)}
      aria-label={hideValues ? "valor oculto" : undefined}
    >
      {hideValues ? "R$ •••••" : `${sign}${text}`}
    </span>
  );
}

export function HideValuesButton({ className }: { className?: string }) {
  const { hideValues, toggleHideValues } = useUiPrefs();
  return (
    <button
      type="button"
      onClick={toggleHideValues}
      className={cn("rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900", className)}
      aria-label={hideValues ? "Mostrar valores" : "Ocultar valores"}
      title={hideValues ? "Mostrar valores" : "Ocultar valores"}
    >
      {hideValues ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
    </button>
  );
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useUiPrefs();
  const options: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
    { value: "light", label: "Claro", icon: Sun },
    { value: "dark", label: "Escuro", icon: Moon },
    { value: "system", label: "Automático", icon: Monitor },
  ];
  return (
    <div role="radiogroup" aria-label="Tema" className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={theme === o.value}
          onClick={() => setTheme(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600",
            theme === o.value && "bg-surface text-zinc-900 shadow-xs",
          )}
        >
          <o.icon className="size-4" />
          {o.label}
        </button>
      ))}
    </div>
  );
}
