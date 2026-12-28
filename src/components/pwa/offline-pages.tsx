"use client";

import { useEffect } from "react";

const PAGES_CACHE = "treino-paginas-v1";

/** Guarda no aparelho (com internet) as páginas da ficha, dos treinos e do histórico. */
export function OfflineWarmup({ urls }: { urls: string[] }) {
  const key = urls.join("|");
  useEffect(() => {
    if (!navigator.onLine || !("serviceWorker" in navigator)) return;
    const list = key.split("|").filter(Boolean);
    // Espera a tela terminar de carregar para não disputar a internet.
    const t = setTimeout(() => {
      navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "warm", urls: list })).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, [key]);
  return null;
}

/** Na tela de login (saiu da conta): apaga as páginas guardadas neste aparelho. */
export function ClearOfflinePages() {
  useEffect(() => {
    caches?.delete(PAGES_CACHE).catch(() => {});
  }, []);
  return null;
}
