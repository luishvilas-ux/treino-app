import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Recuperar senha" description="Enviaremos um link para você criar uma nova senha.">
      <ForgotForm />
    </AuthShell>
  );
}
