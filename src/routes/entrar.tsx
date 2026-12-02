import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthCard, CredentialsForm } from "@/components/account-forms";
import { useAnamnesis, type Anamnesis } from "@/components/onboarding";
import { AccountError, loadMe, signIn, signOut } from "@/lib/account";
import { useStore } from "@/lib/store";

// Uma entrada só: o app descobre se a conta é de personal ou de aluno.
export const Route = createFileRoute("/entrar")({
  head: () => ({ meta: [{ title: "Entrar" }, { name: "robots", content: "noindex" }] }),
  component: SignIn,
});

function SignIn() {
  const navigate = useNavigate();
  const { anamnesis, save } = useAnamnesis();
  const { updateProfile } = useStore();
  return (
    <AuthCard title="Entrar">
      <CredentialsForm label="Entrar" onSubmit={async (v) => {
        await signIn(v.email, v.password);
        const me = await loadMe();
        if (me?.personal) return void navigate({ to: "/admin", replace: true });
        if (!me?.aluno) {
          await signOut();
          throw new AccountError(me?.blocked ? "Esta conta está bloqueada." : "Esta conta não tem convite. Peça o link ao seu personal.");
        }
        updateProfile({ name: me.aluno.nome, ...(me.aluno.email ? { email: me.aluno.email } : {}) });
        if (!anamnesis && me.aluno.questionario) save(me.aluno.questionario as Anamnesis); // já respondeu em outro aparelho
        void navigate({ to: "/hoje", replace: true });
      }}>
        <p className="text-center text-sm text-muted-foreground">Ainda não tem conta ou esqueceu a senha? Peça um link ao seu personal.</p>
      </CredentialsForm>
    </AuthCard>
  );
}
