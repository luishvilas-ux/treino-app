import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Fuso usado para mostrar datas e horas (o servidor da Vercel roda em UTC). */
export const BR_TZ = "America/Sao_Paulo";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Extrai o ID de um vídeo do YouTube (watch, youtu.be, shorts, embed). */
export function getYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([^/?]+)/);
      if (m) return m[2];
    }
  } catch {
    return null;
  }
  return null;
}

/** "8-12", "10" */
export function formatReps(min: number, max: number | null) {
  return max && max !== min ? `${min}-${max}` : `${min}`;
}

/** 90 → "1min30s", 60 → "1min", 45 → "45s" */
export function formatRest(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}min${String(s).padStart(2, "0")}s` : `${m}min`;
}

export function formatKg(value: number | null | undefined) {
  if (value === null || value === undefined) return null;
  return `${Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  // Datas puras (YYYY-MM-DD) são tratadas como locais para não "voltar um dia".
  // Instantes (com hora) são mostrados no fuso de Brasília, não no do servidor (UTC na Vercel).
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR");
  return new Date(value).toLocaleDateString("pt-BR", { timeZone: BR_TZ });
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  return new Date(value).toLocaleString("pt-BR", {
    timeZone: BR_TZ,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Próxima letra de sessão: ["Treino A","Treino B"] → "Treino C" */
export function nextSessionName(existing: string[]) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const l of letters) {
    if (!existing.some((n) => n.trim().toUpperCase() === `TREINO ${l}`)) return `Treino ${l}`;
  }
  return `Treino ${existing.length + 1}`;
}

export const MUSCLE_GROUPS = [
  "Peito",
  "Costas",
  "Ombros",
  "Bíceps",
  "Tríceps",
  "Antebraço",
  "Abdômen",
  "Lombar",
  "Quadríceps",
  "Posteriores de coxa",
  "Glúteos",
  "Adutores",
  "Abdutores",
  "Panturrilha",
  "Corpo inteiro",
  "Cardio",
  "Mobilidade",
] as const;

/** plural(1, "sessão", "sessões") → "1 sessão" */
export function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** Data/hora ISO de N dias atrás (para filtros de período). */
export function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

/** "hoje", "ontem", "há 3 dias", ou a data (para mais de uma semana). */
export function relativeDay(value: string | null | undefined) {
  if (!value) return "";
  // Compara os dias no fuso de Brasília (o servidor roda em UTC).
  const day = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  const date = toBRDate(value);
  const diff = Math.round((day(todayBR()) - day(date)) / 86_400_000);
  if (diff <= 0) return "hoje";
  if (diff === 1) return "ontem";
  if (diff < 7) return `há ${diff} dias`;
  return formatDate(date);
}

/** Horas atrás (ISO), para janelas como "treino em andamento". */
export function hoursAgoIso(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

/** Duração entre duas datas: "52 min", "1h05". */
export function formatDuration(startIso: string, endIso: string | null) {
  if (!endIso) return "";
  const min = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}

/** Quantos dias antes do término a ficha passa a avisar que precisa ser trocada. */
export const PLAN_REMINDER_DAYS = 7;

/** Data de hoje (AAAA-MM-DD) no fuso de Brasília, independente do servidor. */
export function todayBR() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BR_TZ }).format(new Date());
}

/** Data (AAAA-MM-DD) de um instante, no fuso de Brasília. */
export function toBRDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BR_TZ }).format(new Date(iso));
}

/**
 * Situação do prazo de uma ficha a partir da data de término.
 * days: dias até o término (0 = termina hoje; negativo = já terminou).
 */
export function planDeadline(endDate: string | null | undefined) {
  if (!endDate) return null;
  const toDay = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  const days = Math.round((toDay(endDate) - toDay(todayBR())) / 86_400_000);
  const status = days < 0 ? "expired" : days <= PLAN_REMINDER_DAYS ? "soon" : "ok";
  return { days, status } as const;
}

/** "termina hoje", "termina amanhã", "termina em 5 dias", "venceu há 3 dias". */
export function deadlineLabel(days: number) {
  if (days === 0) return "termina hoje";
  if (days === 1) return "termina amanhã";
  if (days > 1) return `termina em ${days} dias`;
  if (days === -1) return "venceu ontem";
  return `venceu há ${-days} dias`;
}

/** Player do YouTube para exercícios: sem som, toca sozinho e repete (só a execução). */
export function youtubeEmbedUrl(videoId: string) {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    loop: "1",
    playlist: videoId, // necessário para o loop funcionar
    playsinline: "1",
    rel: "0",
    controls: "1",
    modestbranding: "1",
  });
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params}`;
}
