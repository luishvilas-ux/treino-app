"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

/** Consultar a ficha anterior sem sair da tela de montagem. */
export function PreviousPlanButton({
  name,
  exercises,
}: {
  name: string;
  exercises: { id: string; name: string; session: string }[];
}) {
  const [open, setOpen] = useState(false);
  const sessions = [...new Set(exercises.map((e) => e.session))];
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Eye /> Ver ficha anterior
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={name} description="Ficha do ciclo avaliado (somente leitura).">
        <div className="flex flex-col gap-4 overflow-y-auto p-4 sm:px-5">
          {sessions.length === 0 && <p className="text-sm text-zinc-500">A ficha não tinha exercícios.</p>}
          {sessions.map((s) => (
            <div key={s}>
              <p className="mb-1 text-sm font-semibold">{s}</p>
              <ul className="list-inside list-disc text-sm text-zinc-700">
                {exercises
                  .filter((e) => e.session === s)
                  .map((e) => (
                    <li key={e.id}>{e.name}</li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
