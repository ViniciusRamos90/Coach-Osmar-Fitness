import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { LoadingState } from "@/components/common";
import { AuthCard, NewPasswordForm } from "@/components/account-forms";
import { brokenLink, codeFromHash, rpc, signOut } from "@/lib/account";

// Link de nova senha, gerado pelo personal (para o aluno) ou pelo dono (para o personal).
export const Route = createFileRoute("/nova-senha")({
  head: () => ({ meta: [{ title: "Nova senha" }, { name: "robots", content: "noindex" }] }),
  component: NewPassword,
});

function NewPassword() {
  const navigate = useNavigate();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => setCode(codeFromHash()), []);
  if (code === null) return <LoadingState />;
  return (
    <AuthCard title="Criar nova senha">
      {code ? <NewPasswordForm onSubmit={async (senha) => {
        await rpc("redefinir_senha", { codigo: code, senha });
        await signOut();
        toast.success("Senha trocada. Entre com ela.");
        void navigate({ to: "/entrar", hash: "", replace: true });
      }} /> : <p className="text-sm text-muted-foreground">{brokenLink() ? "Parece que o link chegou cortado. Peça para mandarem o link de novo, inteiro, numa mensagem só." : "Link inválido. Peça um novo."}</p>}
    </AuthCard>
  );
}
