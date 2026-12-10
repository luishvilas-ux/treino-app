import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Criar conta" };

export default function SignUpPage() {
  return (
    <AuthShell title="Criar conta" description="Crie seu acesso e depois a sua família (ou aceite um convite).">
      <Suspense>
        <SignUpForm />
      </Suspense>
    </AuthShell>
  );
}
