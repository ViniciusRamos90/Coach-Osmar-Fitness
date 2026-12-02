import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common";
import { AuthCard, CredentialsForm } from "@/components/account-forms";
import { codeFromHash, rpc, signUpOrIn } from "@/lib/account";

// Link de uso único que transforma a pessoa em personal (ou no dono do app).
export const Route = createFileRoute("/personal")({
  head: () => ({ meta: [{ title: "Convite de personal" }, { name: "robots", content: "noindex" }] }),
  component: PersonalInvite,
});

function PersonalInvite() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ok" | "bad" | "error">("checking");
  const check = () => {
    setState("checking");
    const codigo = codeFromHash();
    if (!codigo) return setState("bad");
    rpc<boolean>("convite_personal_vale", { codigo }).then((ok) => setState(ok ? "ok" : "bad"), () => setState("error"));
  };
  useEffect(check, []);

  if (state === "checking") return <LoadingState />;
  if (state === "bad") return <AuthCard title="Convite não vale mais"><p className="text-sm text-muted-foreground">Este link já foi usado ou venceu. Peça um novo a quem te convidou.</p></AuthCard>;
  if (state === "error") return <AuthCard title="Sem conexão"><p className="mb-4 text-sm text-muted-foreground">Confira sua internet e tente de novo.</p><Button size="lg" className="min-h-12 w-full" onClick={check}>Tentar de novo</Button></AuthCard>;
  return (
    <AuthCard title="Criar conta de personal">
      <CredentialsForm create askName label="Criar minha conta" onSubmit={async (v) => {
        await signUpOrIn(v.email, v.password);
        await rpc("aceitar_convite_personal", { codigo: codeFromHash(), nome: v.name });
        void navigate({ to: "/admin", hash: "", replace: true });
      }} />
    </AuthCard>
  );
}
