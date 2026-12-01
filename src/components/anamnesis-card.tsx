import { ClipboardCheck } from "lucide-react";
import { anamnesisRows, type Anamnesis } from "@/components/onboarding";
import { formatDate } from "@/lib/format";

/** Respostas do questionário inicial (cadastro), como parte do perfil do aluno. */
export function AnamnesisCard({ anamnesis, title = "Respostas do cadastro" }: { anamnesis: Anamnesis | null | undefined; title?: string }) {
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card" aria-label={title}>
      <h2 className="flex items-center gap-2 font-semibold"><ClipboardCheck className="size-5 text-primary" aria-hidden="true" /> {title}</h2>
      {anamnesis ? (
        <>
          <p className="mt-0.5 text-xs text-muted-foreground">Respondido em {formatDate(anamnesis.completedAt.slice(0, 10))}</p>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {anamnesisRows(anamnesis).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b py-2 text-sm last:border-0">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">O aluno ainda não fez o cadastro pelo app.</p>
      )}
    </section>
  );
}
