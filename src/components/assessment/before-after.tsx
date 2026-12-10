"use client";

import { useState } from "react";
import { Select } from "@/components/ui/input";
import { cn, formatDate } from "@/lib/utils";

type Pose = "photo_front" | "photo_side" | "photo_back";
export type PhotoEntry = { id: string; date: string; weight: number | null; photos: Partial<Record<Pose, string>> };

const POSES: { key: Pose; label: string }[] = [
  { key: "photo_front", label: "Frente" },
  { key: "photo_side", label: "Lado" },
  { key: "photo_back", label: "Costas" },
];

const kg = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg`;

/** Fotos lado a lado: escolha a pose e as duas datas. entries: mais antiga primeiro. */
export function BeforeAfter({ entries }: { entries: PhotoEntry[] }) {
  const poses = POSES.filter((p) => entries.filter((e) => e.photos[p.key]).length >= 2);
  const [pose, setPose] = useState<Pose | undefined>(poses[0]?.key);
  const current = poses.find((p) => p.key === pose) ?? poses[0];
  const withPose = current ? entries.filter((e) => e.photos[current.key]) : [];
  const [beforeId, setBeforeId] = useState<string | undefined>();
  const [afterId, setAfterId] = useState<string | undefined>();
  if (!current || withPose.length < 2) return null;
  const before = withPose.find((e) => e.id === beforeId) ?? withPose[0];
  const after = withPose.find((e) => e.id === afterId) ?? withPose[withPose.length - 1];
  const diff = before.weight != null && after.weight != null ? Math.round((after.weight - before.weight) * 10) / 10 : null;

  const picker = (label: string, value: string, onChange: (id: string) => void) => (
    <label className="flex flex-col gap-1 text-xs text-zinc-500">
      {label}
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="h-9 text-sm">
        {withPose.map((e) => (
          <option key={e.id} value={e.id}>
            {formatDate(e.date)}
          </option>
        ))}
      </Select>
    </label>
  );

  return (
    <div className="flex flex-col gap-3">
      {poses.length > 1 && (
        <div className="flex gap-1.5" role="tablist" aria-label="Pose">
          {poses.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={p.key === current.key}
              onClick={() => setPose(p.key)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                p.key === current.key ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-200 bg-surface text-zinc-700",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {picker("Antes", before.id, setBeforeId)}
        {picker("Depois", after.id, setAfterId)}
        {[before, after].map((e, i) => (
          <figure key={i}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={e.photos[current.key]}
              alt={`${current.label} em ${formatDate(e.date)}`}
              className="aspect-[3/4] w-full rounded-lg bg-zinc-100 object-cover"
            />
            <figcaption className="mt-1 text-center text-xs text-zinc-500">
              {formatDate(e.date)}
              {e.weight != null && ` · ${kg(e.weight)}`}
            </figcaption>
          </figure>
        ))}
      </div>
      {diff !== null && diff !== 0 && (
        <p className="text-center text-sm text-zinc-600">
          Diferença de peso: <strong>{diff > 0 ? "+" : "−"}{kg(Math.abs(diff))}</strong>
        </p>
      )}
    </div>
  );
}
