"use client";

import { useState } from "react";
import { PlayCircle } from "lucide-react";
import { getYouTubeId } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

/** Botão "Ver vídeo" que abre o YouTube num modal, sem sair do app. */
export function VideoButton({
  url,
  title,
  tips,
  className,
}: {
  url: string | null;
  title: string;
  tips?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const videoId = getYouTubeId(url);
  if (!videoId && !tips) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-700 active:bg-zinc-200",
          className,
        )}
      >
        <PlayCircle className="size-4" />
        {videoId ? "Ver vídeo" : "Dicas"}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <div className="flex flex-col gap-4">
          {videoId && (
            <div className="overflow-hidden rounded-lg bg-black">
              <iframe
                className="aspect-video w-full"
                src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&playsinline=1`}
                title={`Vídeo: ${title}`}
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
          {tips && (
            <div>
              <p className="mb-1 text-sm font-semibold">Dicas de execução</p>
              <p className="text-sm whitespace-pre-line text-zinc-600">{tips}</p>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
