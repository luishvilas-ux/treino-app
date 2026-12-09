import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getCurrentProfile, homePathFor } from "@/lib/dal";

/** "/" apenas encaminha para a área certa conforme o perfil. */
export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-zinc-400" />
        </main>
      }
    >
      <RoleRedirect />
    </Suspense>
  );
}

async function RoleRedirect(): Promise<never> {
  const profile = await getCurrentProfile();
  redirect(homePathFor(profile));
}
