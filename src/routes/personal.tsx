import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common";
import { AuthCard, BrokenLink, CredentialsForm, UsedInvite } from "@/components/account-forms";
import { codeFromHash, rpc, signUpOrIn } from "@/lib/account";
import type { Brand } from "@/lib/brand";

// Link de uso único que transforma a pessoa em personal (ou no dono do app).
export const Route = createFileRoute("/personal")({
  head: () => ({ meta: [{ title: "Convite de personal" }, { name: "robots", content: "noindex" }] }),
  component: PersonalInvite,
});

function PersonalInvite() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ok" | "bad" | "broken" | "error">("checking");
  const [brand, setBrand] = useState<Brand | null>(null);
  const check = () => {
    setState("checking");
    const codigo = codeFromHash();
    if (!codigo) return setState("broken");
    rpc<{ marca: string | null; logo: string | null }[]>("ver_convite_personal", { codigo }).then((r) => {
      const b = r[0];
      if (b?.marca) setBrand({ marca: b.marca, logo: b.logo });
      setState(b ? "ok" : "bad");
    }, () => setState("error"));
  };
  useEffect(check, []);

  if (state === "checking") return <LoadingState />;
  if (state === "broken") return <BrokenLink who="quem te convidou" />;
  if (state === "bad") return <UsedInvite who="quem te convidou" onEnter={() => void navigate({ to: "/entrar", hash: "" })} />;
  if (state === "error") return <AuthCard title="Sem conexão"><p className="mb-4 text-sm text-muted-foreground">Confira sua internet e tente de novo.</p><Button size="lg" className="min-h-12 w-full" onClick={check}>Tentar de novo</Button></AuthCard>;
  return (
    <AuthCard title="Criar conta de personal" brand={brand}>
      {brand && <p className="mb-4 text-sm text-muted-foreground">Sua conta já vem com a marca <strong className="text-foreground">{brand.marca}</strong>. Você pode mudar depois, em “Marca”.</p>}
      <CredentialsForm create askName label="Criar minha conta" onSubmit={async (v) => {
        await signUpOrIn(v.email, v.password);
        await rpc("aceitar_convite_personal", { codigo: codeFromHash(), nome: v.name });
        void navigate({ to: "/admin", hash: "", replace: true });
      }} />
    </AuthCard>
  );
}
