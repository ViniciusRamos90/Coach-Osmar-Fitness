import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Dumbbell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/common";
import { useAnamnesis } from "@/components/onboarding";
import { useStore } from "@/lib/store";
import { readInvite } from "@/lib/local/invite";
import { studentRepo } from "@/lib/local/db";
import { LOCAL_STUDENT_ID } from "@/lib/local/models";

// Página aberta pelo link do convite do personal: confirma nome/e-mail e leva ao cadastro (questionário, uma vez só).
export const Route = createFileRoute("/convite")({
  head: () => ({ meta: [{ title: "Convite — Coach Osmar" }, { name: "robots", content: "noindex" }] }),
  component: Convite,
});

function Convite() {
  const navigate = useNavigate();
  const { hydrated, updateProfile } = useStore();
  const { anamnesis } = useAnamnesis();
  const [invite, setInvite] = useState<{ name: string; email: string } | null | undefined>(undefined);
  useEffect(() => setInvite(readInvite(window.location.search)), []);
  const first = invite?.name.split(" ")[0];
  const registered = !!anamnesis;

  const start = async () => {
    if (invite) {
      updateProfile({ ...(invite.name ? { name: invite.name } : {}), ...(invite.email ? { email: invite.email } : {}) });
      await studentRepo.save({ id: LOCAL_STUDENT_ID, name: invite.name || "Aluno deste aparelho", email: invite.email, createdAt: new Date().toISOString() }, "");
    }
    void navigate({ to: "/hoje" });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-10 text-center">
      <Logo className="h-24" />
      <div className="mt-8 w-full max-w-sm rounded-3xl bg-card p-6 shadow-card">
        {registered ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-success" />
            <h1 className="mt-3 text-2xl font-bold">Você já está cadastrado</h1>
            <p className="mt-2 text-sm text-muted-foreground">Seu cadastro já foi feito neste celular.</p>
          </>
        ) : (
          <>
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-brand text-brand-foreground"><Dumbbell className="size-7" /></span>
            <h1 className="mt-4 text-2xl font-bold">{first ? `Olá, ${first}!` : "Bem-vindo!"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">Você foi convidado pelo Coach Osmar Bacchiega para usar o app de treinos.</p>
            {invite?.email && <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm">Acesso liberado para <strong>{invite.email}</strong></p>}
            <p className="mt-3 text-sm">Responda algumas perguntas rápidas (só desta vez) para o seu personal conhecer você.</p>
          </>
        )}
        <Button size="lg" className="mt-6 min-h-12 w-full" disabled={!hydrated || anamnesis === undefined} onClick={() => void start()}>
          {registered ? "Abrir meu treino" : "Fazer meu cadastro"}
        </Button>
      </div>
    </div>
  );
}
