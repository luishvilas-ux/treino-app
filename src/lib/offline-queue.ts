"use client";

/**
 * Fila de séries guardadas no aparelho quando falta internet no meio do treino.
 * Fica no localStorage (só cargas/repetições; nada de dados de saúde) e é enviada
 * assim que a conexão volta — pela tela do treino ou ao abrir o app de novo.
 */
import { saveSet } from "@/app/aluno/actions";

export type QueuedSet = {
  logId: string;
  exId: string;
  setNumber: number;
  values: { load_kg: number | null; reps_done: number | null; completed: boolean };
};

const KEY = "treino-fila-series";
const keyOf = (q: Pick<QueuedSet, "logId" | "exId" | "setNumber">) => `${q.logId}|${q.exId}|${q.setNumber}`;

export function readQueue(): QueuedSet[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as QueuedSet[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeQueue(list: QueuedSet[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // armazenamento cheio/bloqueado: segue sem fila
  }
}

/** Guarda (a versão mais recente de cada série substitui a anterior). */
export function enqueue(item: QueuedSet) {
  const list = readQueue().filter((q) => keyOf(q) !== keyOf(item));
  list.push(item);
  writeQueue(list);
}

export function queuedKeys(logId: string) {
  return new Set(readQueue().filter((q) => q.logId === logId).map((q) => `${q.exId}|${q.setNumber}`));
}

let flushing: Promise<{ key: string; ok: boolean }[]> | null = null;

/**
 * Envia a fila. Retorna as chaves "exId|setNumber" (com logId na frente) enviadas.
 * Para no primeiro erro de rede (continua sem internet).
 */
export function flushQueue(): Promise<{ key: string; ok: boolean }[]> {
  if (flushing) return flushing;
  flushing = (async () => {
    const sent: { key: string; ok: boolean }[] = [];
    for (const item of readQueue()) {
      try {
        const r = await saveSet(item.logId, item.exId, item.setNumber, item.values);
        // Erro de validação/permissão: não adianta tentar de novo; sai da fila e a tela mostra o erro.
        writeQueue(readQueue().filter((q) => keyOf(q) !== keyOf(item)));
        sent.push({ key: keyOf(item), ok: !r.error });
      } catch {
        break; // sem conexão: tenta depois
      }
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
