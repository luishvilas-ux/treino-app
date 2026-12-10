import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <p className="text-zinc-500">O endereço não existe ou você não tem acesso a este registro.</p>
      <Link href="/" className={buttonVariants()}>Ir para o início</Link>
    </main>
  );
}
