import { Suspense } from "react";
import type { Metadata } from "next";
import { Dumbbell, Loader2, LogOut } from "lucide-react";
import { requireStudent } from "@/lib/dal";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Meus treinos" };

/** Provisório: a área do aluno será construída na Etapa 3. */
export default function StudentHomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white">
        <Dumbbell className="size-7" />
      </div>
      <Suspense fallback={<Loader2 className="size-6 animate-spin text-zinc-400" />}>
        <Greeting />
      </Suspense>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline">
          <LogOut /> Sair
        </Button>
      </form>
    </main>
  );
}

async function Greeting() {
  const { profile } = await requireStudent();
  const firstName = profile.full_name.split(" ")[0] || "aluno";
  return (
    <>
      <h1 className="text-2xl font-bold">Olá, {firstName}!</h1>
      <p className="mt-2 max-w-sm text-zinc-500">
        {profile.is_active
          ? "Sua área de treinos está em construção e chega em breve."
          : "Seu acesso está desativado no momento. Fale com seu treinador."}
      </p>
    </>
  );
}
