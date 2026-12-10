"use client";

import { useEffect } from "react";
import { flushQueue, readQueue } from "@/lib/offline-queue";

/** Envia séries guardadas sem internet assim que o app abre (ou a conexão volta), em qualquer tela do aluno. */
export function OfflineSync() {
  useEffect(() => {
    const run = () => {
      if (navigator.onLine && readQueue().length) flushQueue();
    };
    run();
    // Necessário para a página "sem conexão" e para os avisos (já usado pelas notificações).
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, []);
  return null;
}
