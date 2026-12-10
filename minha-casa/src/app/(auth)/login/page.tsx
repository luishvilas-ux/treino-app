import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <AuthShell title="Minha Casa" description="Entre para acessar a central da sua família">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
