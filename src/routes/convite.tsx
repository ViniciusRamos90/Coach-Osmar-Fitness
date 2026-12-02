import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Dumbbell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingState, Logo } from "@/components/common";
import { AuthCard, CredentialsForm } from "@/components/account-forms";
import { codeFromHash, loadMe, rpc, signUpOrIn } from "@/lib/account";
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

type Welcome = { nome: string; marca: string; logo: string | null };

function Convite() {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => setCode(codeFromHash()), []);
  if (code === null) return <LoadingState />;
  return code ? <InviteAccount code={code} /> : <DeviceInvite />;
}

/** Convite com código de uso único: o aluno cria a conta dele. */
function InviteAccount({ code }: { code: string }) {
  const navigate = useNavigate();
  const { updateProfile } = useStore();
  const [w, setW] = useState<Welcome | null | "checking" | "error">("checking");
  const load = () => { setW("checking"); rpc<Welcome[]>("ver_convite", { codigo: code }).then((r) => setW(r[0] ?? null), () => setW("error")); };
  useEffect(load, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (w === "checking") return <LoadingState />;
  if (w === "error") return <AuthCard title="Sem conexão"><p className="mb-4 text-sm text-muted-foreground">Confira sua internet e tente de novo.</p><Button size="lg" className="min-h-12 w-full" onClick={load}>Tentar de novo</Button></AuthCard>;
  if (!w) return <AuthCard title="Convite não vale mais"><p className="mb-4 text-sm text-muted-foreground">Este link já foi usado ou venceu. Peça um novo ao seu personal.</p><Button size="lg" variant="outline" className="min-h-12 w-full" onClick={() => void navigate({ to: "/entrar", hash: "" })}>Já tenho conta</Button></AuthCard>;
  return (
    <AuthCard title={`Olá, ${w.nome.split(" ")[0]}!`} brand={{ marca: w.marca, logo: w.logo }}>
      <p className="mb-4 text-sm text-muted-foreground">{w.marca} convidou você para o app de treinos. Crie sua conta para começar.</p>
      <CredentialsForm create label="Criar minha conta" onSubmit={async (v) => {
        await signUpOrIn(v.email, v.password);
        await rpc("aceitar_convite", { codigo: code });
        updateProfile({ name: w.nome, email: v.email });
        await loadMe();
        void navigate({ to: "/hoje", hash: "", replace: true });
      }} />
    </AuthCard>
  );
}

function DeviceInvite() {
  const navigate = useNavigate();
  const { hydrated, updateProfile } = useStore();
  const { anamnesis } = useAnamnesis();
  const [invite, setInvite] = useState<{ name: string; email: string } | null | undefined>(undefined);
  useEffect(() => setInvite(readInvite(window.location.search)), []);
  const first = invite?.name.split(" ")[0];
  const registered = !!anamnesis;
  // o app só responde depois de carregar no celular; até lá o botão avisa em vez de parecer travado
  const ready = hydrated && anamnesis !== undefined && invite !== undefined;
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    if (invite && !registered) { // já cadastrado: não mexe nos dados (preserva as respostas do cadastro)
      updateProfile({ ...(invite.name ? { name: invite.name } : {}), ...(invite.email ? { email: invite.email } : {}) });
      await studentRepo.save({ id: LOCAL_STUDENT_ID, name: invite.name || "Aluno deste aparelho", email: invite.email, createdAt: new Date().toISOString() }, "");
    }
    void navigate({ to: "/hoje" });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-10 text-center">
      <Logo className="h-[120px]" />
      <div className="mt-8 w-full max-w-sm rounded-3xl bg-card p-6 shadow-card">
        {registered ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-success" />
            <h1 className="mt-3 text-2xl font-bold">Você já está cadastrado</h1>
            <p className="mt-2 text-sm text-muted-foreground">Seu cadastro já foi feito neste celular.</p>
          </>
        ) : (
          <>
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl hero shadow-float"><Dumbbell className="size-7" /></span>
            <h1 className="mt-4 text-2xl font-bold">{first ? `Olá, ${first}!` : "Bem-vindo!"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">Você foi convidado pelo Coach Osmar Bacchiega para usar o app de treinos.</p>
            {invite?.email && <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm">Acesso liberado para <strong>{invite.email}</strong></p>}
            <p className="mt-3 text-sm">Responda algumas perguntas rápidas (só desta vez) para o seu personal conhecer você.</p>
          </>
        )}
        <Button size="lg" className="mt-6 min-h-12 w-full" disabled={!ready || busy} onClick={() => void start()} aria-busy={!ready || busy}>
          {!ready || busy ? <><Loader2 className="size-4 animate-spin" /> Carregando…</> : registered ? "Abrir meu treino" : "Fazer meu cadastro"}
        </Button>
      </div>
    </div>
  );
}
