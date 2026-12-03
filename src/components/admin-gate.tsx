import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common";
import { AuthCard, CredentialsForm } from "@/components/account-forms";
import { loadMe, loginRequired, signIn, signOut, type Me } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";

type State = { kind: "checking" | "open" | "out" | "error" } | { kind: "denied" | "in"; me: Me };
type Session = { me: Me; reload: () => void; signOut: () => void };
const Ctx = createContext<Session | null>(null);
/** Conta do personal no painel, ou null quando o login está desligado. */
export const useAdmin = () => useContext(Ctx);

async function check(): Promise<State> {
  if (!loginRequired()) return { kind: "open" };
  try {
    const me = await loadMe();
    return me ? { kind: me.personal ? "in" : "denied", me } : { kind: "out" };
  } catch { return { kind: "error" }; }
}

export function AdminGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: "checking" });
  const reload = useCallback(() => void check().then(setState), []);
  useEffect(() => {
    reload();
    if (!loginRequired()) return;
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") setState({ kind: "out" }); });
    return () => data.subscription.unsubscribe();
  }, [reload]);
  const leave = () => void signOut().then((left) => { if (left) setState({ kind: "out" }); });

  if (state.kind === "open") return <>{children}</>;
  if (state.kind === "in") return <Ctx.Provider value={{ me: state.me, reload, signOut: leave }}>{children}</Ctx.Provider>;
  if (state.kind === "checking") return <LoadingState />;
  if (state.kind === "out") return (
    <AuthCard title="Painel do personal">
      <CredentialsForm label="Entrar" onSubmit={async (v) => { await signIn(v.email, v.password); reload(); }}>
        <p className="text-center text-sm text-muted-foreground">Esqueceu a senha? Peça um link de nova senha a quem te convidou.</p>
      </CredentialsForm>
    </AuthCard>
  );
  return (
    <AuthCard title={state.kind === "denied" ? "Acesso não permitido" : "Não foi possível abrir o painel"}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {state.kind === "error" ? "Confira sua internet e tente de novo." : state.kind === "denied" && state.me.blocked ? "Esta conta está bloqueada. Fale com quem te convidou." : "Esta conta não é de um personal."}
        </p>
        {state.kind === "error" && <Button size="lg" className="min-h-12 w-full" onClick={() => { setState({ kind: "checking" }); reload(); }}>Tentar de novo</Button>}
        <Button size="lg" variant="outline" className="min-h-12 w-full" onClick={leave}>Entrar com outra conta</Button>
      </div>
    </AuthCard>
  );
}
