"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="text-sm text-zinc-500">Não foi possível carregar esta tela. Seus dados estão seguros. {error.digest ? `(código ${error.digest})` : ""}</p>
      <Button onClick={reset}>Tentar de novo</Button>
    </div>
  );
}
