import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getCurrentProfile } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { formatMinutes, summarizeForShare } from "@/lib/workout/share";

/*
 * Imagem do treino para compartilhar (formato de Story: 1080×1920).
 * Só o dono do treino gera a imagem. Mostra o que foi feito (exercícios, séries,
 * tempo, recordes) — nunca dores, observações ou esforço.
 */

const W = 1080;
const H = 1920;
const MAX_EXERCISES = 7;

// Fonte Geist (licença OFL, em assets/fonts): lida uma vez só.
const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf")),
  readFile(join(process.cwd(), "assets/fonts/Geist-Bold.ttf")),
]);

export async function GET(_req: Request, ctx: RouteContext<"/aluno/historico/[logId]/imagem">) {
  const { logId } = await ctx.params;
  const profile = await getCurrentProfile();
  if (!profile || (profile.role === "trainer" && !profile.is_active)) return new Response("Não autorizado", { status: 401 });

  const supabase = await createClient();
  const { data: log } = await supabase
    .from("workout_logs")
    .select("id, student_id, session_name, started_at, finished_at")
    .eq("id", logId)
    .maybeSingle();
  // Só o próprio treino (o treinador também lê os dos alunos pelo RLS: aqui não).
  if (!log || log.student_id !== profile.id || !log.finished_at) return new Response("Não encontrado", { status: 404 });

  const { data: sets } = await supabase
    .from("set_logs")
    .select("exercise_id, exercise_name, load_kg, reps_done, completed")
    .eq("workout_log_id", log.id)
    .order("created_at");

  const ids = [...new Set((sets ?? []).map((s) => s.exercise_id).filter((x): x is string => !!x))];
  const previous = new Map<string, number>();
  if (ids.length) {
    const { data: prev } = await supabase
      .from("set_logs")
      .select("exercise_id, load_kg, log:workout_logs!inner(student_id, started_at)")
      .eq("log.student_id", profile.id)
      .lt("log.started_at", log.started_at)
      .in("exercise_id", ids)
      .eq("completed", true)
      .not("load_kg", "is", null)
      .limit(3000);
    for (const r of prev ?? []) {
      if (r.exercise_id) previous.set(r.exercise_id, Math.max(previous.get(r.exercise_id) ?? 0, Number(r.load_kg)));
    }
  }

  const summary = summarizeForShare(
    (sets ?? []).map((s) => ({ ...s, load_kg: s.load_kg === null ? null : Number(s.load_kg) })),
    previous,
  );
  const minutes = Math.max(0, Math.round((new Date(log.finished_at).getTime() - new Date(log.started_at).getTime()) / 60000));
  const rawDate = new Date(log.finished_at).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Sao_Paulo",
  });
  const date = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const first = (profile.full_name || "").trim().split(/\s+/)[0];
  const shown = summary.exercises.slice(0, MAX_EXERCISES);
  const more = summary.exercises.length - shown.length;

  const stats = [
    { label: "Tempo", value: formatMinutes(minutes) },
    { label: "Séries", value: String(summary.sets) },
    { label: "Volume", value: summary.volumeKg ? `${summary.volumeKg.toLocaleString("pt-BR")} kg` : "—" },
    summary.records > 0
      ? { label: summary.records === 1 ? "Recorde" : "Recordes", value: String(summary.records) }
      : { label: "Exercícios", value: String(summary.exercises.length) },
  ];

  const [regular, bold] = await fonts;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: "120px 80px 100px",
          color: "white",
          backgroundImage: "linear-gradient(160deg, #065f46 0%, #047857 45%, #0f172a 100%)",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 34, fontWeight: 700, letterSpacing: 4, opacity: 0.85 }}>
          <div style={{ width: 18, height: 18, borderRadius: 9, background: "#6ee7b7" }} />
          TREINO APP
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 90 }}>
          <div style={{ fontSize: 40, opacity: 0.8 }}>{date}</div>
          <div style={{ fontSize: 120, fontWeight: 700, lineHeight: 1.05, marginTop: 16 }}>{log.session_name || "Treino"}</div>
          <div style={{ fontSize: 48, marginTop: 20, color: "#a7f3d0" }}>
            {first ? `${first} concluiu o treino` : "Treino concluído"}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 70 }}>
          {stats.map((s) => (
            <div
              key={s.label}
              style={{
                display: "flex",
                flexDirection: "column",
                width: 448,
                padding: "30px 36px",
                borderRadius: 32,
                background: "rgba(255,255,255,0.12)",
              }}
            >
              <div style={{ fontSize: 34, opacity: 0.75 }}>{s.label}</div>
              <div style={{ fontSize: 68, fontWeight: 700, marginTop: 6 }}>{s.value}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 60, gap: 18 }}>
          {shown.map((e, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", fontSize: 40 }}>
              <div style={{ display: "flex", flex: 1, overflow: "hidden", whiteSpace: "nowrap", opacity: 0.92 }}>{e.name}</div>
              {e.record && (
                <div
                  style={{
                    display: "flex",
                    marginRight: 20,
                    padding: "4px 18px",
                    borderRadius: 999,
                    background: "#fbbf24",
                    color: "#422006",
                    fontSize: 28,
                    fontWeight: 700,
                  }}
                >
                  RECORDE
                </div>
              )}
              <div style={{ display: "flex", fontWeight: 700 }}>{e.best}</div>
            </div>
          ))}
          {more > 0 && <div style={{ display: "flex", fontSize: 34, opacity: 0.7 }}>+ {more} exercícios</div>}
        </div>

        <div style={{ display: "flex", marginTop: "auto", fontSize: 36, opacity: 0.7 }}>Bora pro próximo!</div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: bold, weight: 700, style: "normal" },
      ],
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
