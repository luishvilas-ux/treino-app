import { Suspense } from "react";
import type { Metadata } from "next";
import { Quote, Sparkles } from "lucide-react";
import { requireTrainer } from "@/lib/dal";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { plural } from "@/lib/utils";
import { addManyQuotes, addQuote, addStarterQuotes, deleteQuote, setQuoteActive, updateQuote } from "./actions";
import { AddManyQuotesForm, AddQuoteForm, QuoteRow } from "./quote-forms";

export const metadata: Metadata = { title: "Frases motivacionais" };

export default function QuotesPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        backHref="/treinador"
        backLabel="Início"
        title="Frases motivacionais"
        description="Ao finalizar o treino, o aluno vê uma das frases ativas, sorteada, assinada com o seu nome."
      />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const { profile, supabase } = await requireTrainer();
  const { data, error } = await supabase
    .from("motivational_quotes")
    .select("id, text, author, is_active")
    .order("created_at", { ascending: false });

  if (error && ["PGRST205", "42P01"].includes(error.code ?? "")) {
    return (
      <Card className="p-5 text-sm text-zinc-600">
        Para usar as frases, rode no Supabase (SQL Editor) o arquivo <strong>supabase/migrations/006_frases.sql</strong>. Depois
        recarregue esta página.
      </Card>
    );
  }

  const quotes = data ?? [];
  const active = quotes.filter((q) => q.is_active).length;
  const firstName = profile.full_name?.split(" ")[0] || "você";

  return (
    <div className="flex flex-col gap-5">
      <Card className="p-4">
        <p className="mb-3 font-semibold">Nova frase</p>
        <AddQuoteForm action={addQuote} />
      </Card>

      <details className="rounded-xl border border-zinc-200 bg-surface">
        <summary className="cursor-pointer p-4 font-semibold">Colar várias frases de uma vez</summary>
        <div className="border-t border-zinc-100 p-4">
          <AddManyQuotesForm action={addManyQuotes} />
        </div>
      </details>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Sparkles className="size-5 shrink-0 text-amber-500" />
        <p className="min-w-48 flex-1 text-sm text-zinc-600">
          Sem ideias? Adicione 20 frases prontas e depois edite, pause ou exclua as que quiser.
        </p>
        <ActionForm action={addStarterQuotes}>
          <SubmitButton variant="outline" size="sm" pendingText="Adicionando...">
            Adicionar frases prontas
          </SubmitButton>
        </ActionForm>
      </Card>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Suas frases</h2>
          <p className="text-sm text-zinc-500">
            {plural(active, "ativa", "ativas")} de {quotes.length}
          </p>
        </div>
        {quotes.length === 0 ? (
          <Card className="flex flex-col items-center gap-2 p-8 text-center text-sm text-zinc-500">
            <Quote className="size-8 text-zinc-300" />
            Nenhuma frase ainda. Enquanto isso, o aluno vê a mensagem padrão de parabéns.
          </Card>
        ) : (
          <Card>
            <ul className="divide-y divide-zinc-100">
              {quotes.map((q) => (
                <QuoteRow
                  key={q.id}
                  id={q.id}
                  text={q.text}
                  author={q.author}
                  active={q.is_active}
                  update={updateQuote.bind(null, q.id)}
                  toggle={setQuoteActive.bind(null, q.id, !q.is_active)}
                  remove={deleteQuote.bind(null, q.id)}
                />
              ))}
            </ul>
          </Card>
        )}
        {quotes.length > 0 && (
          <p className="text-sm text-zinc-500">
            Frases sem autor aparecem para o aluno como “— {firstName}, seu treinador”. Frases pausadas não são sorteadas.
          </p>
        )}
      </section>
    </div>
  );
}
