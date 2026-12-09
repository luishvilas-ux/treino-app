import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center">
      <p className="text-5xl font-bold text-zinc-300">404</p>
      <h1 className="text-xl font-semibold">Página não encontrada</h1>
      <p className="text-sm text-zinc-500">O item pode ter sido removido ou você não tem acesso a ele.</p>
      <Link href="/" className={buttonVariants({ className: "mt-2" })}>
        Voltar ao início
      </Link>
    </main>
  );
}
