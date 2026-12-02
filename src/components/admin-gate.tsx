import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, LoadingState, Logo } from "@/components/common";
import { isEmail } from "@/lib/local/models";
import { supabase } from "@/integrations/supabase/client";

// Login do personal. Fica desligado até a conta dele existir no Supabase: ligar com VITE_LOGIN_PAINEL=1 no .env e publicar.
// A chave no aparelho serve aos testes e só consegue LIGAR o login, nunca desligar.
// Esta tela só esconde o painel: quem protege os dados são as regras de acesso do banco.
const loginRequired = () => {
  if (import.meta.env["VITE_LOGIN_PAINEL"] === "1") return true;
  try { return localStorage.getItem("coach-osmar:login-painel") === "1"; } catch { return false; }
};

type State = "checking" | "open" | "out" | "denied" | "error" | "in";

async function check(): Promise<State> {
  if (!loginRequired()) return "open";
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return "out";
    // "personais" é do banco novo; os tipos gerados ainda são do banco antigo.
    const { data, error } = await supabase.from("personais" as never).select("user_id").limit(1);
    if (error) return "error";
    return (data as unknown[]).length ? "in" : "denied";
  } catch {
    return "error";
  }
}

const SignOut = createContext<(() => void) | null>(null);
/** Função de sair do painel, ou null quando o login está desligado. */
export const useSignOut = () => useContext(SignOut);

export function AdminGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>("checking");
  const refresh = useCallback(() => { setState("checking"); void check().then(setState); }, []);
  useEffect(() => {
    refresh();
    if (!loginRequired()) return;
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") setState("out"); });
    return () => data.subscription.unsubscribe();
  }, [refresh]);
  const signOut = () => void supabase.auth.signOut({ scope: "local" }).finally(() => setState("out"));

  if (state === "open") return <>{children}</>;
  if (state === "in") return <SignOut.Provider value={signOut}>{children}</SignOut.Provider>;
  if (state === "checking") return <LoadingState />;
  return (
    <AuthCard title={state === "out" ? "Painel do personal" : state === "denied" ? "Acesso não permitido" : "Não foi possível abrir o painel"}>
      {state === "out" ? <LoginForm onDone={refresh} /> : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{state === "denied" ? "Esta conta não é do personal." : "Confira sua internet e tente de novo."}</p>
          {state === "error" && <Button size="lg" className="min-h-12 w-full" onClick={refresh}>Tentar de novo</Button>}
          <Button size="lg" variant="outline" className="min-h-12 w-full" onClick={signOut}>Entrar com outra conta</Button>
        </div>
      )}
    </AuthCard>
  );
}

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="hero flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-8">
      <div className="rounded-2xl bg-white px-4 py-3"><Logo className="h-20" /></div>
      <div className="w-full max-w-sm rounded-2xl bg-card p-6 text-foreground shadow-float">
        <h1 className="mb-4 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

const loginError = (m: string) =>
  /invalid login/i.test(m) ? "E-mail ou senha incorretos."
  : /not confirmed/i.test(m) ? "Confirme seu e-mail antes de entrar."
  : /rate limit|too many/i.test(m) ? "Muitas tentativas. Espere alguns minutos."
  : "Não foi possível concluir. Confira sua internet e tente de novo.";

function LoginForm({ onDone }: { onDone: () => void }) {
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const mail = email.trim();
    if (!isEmail(mail)) return setError("Informe um e-mail válido.");
    if (!forgot && !password) return setError("Informe sua senha.");
    setError("");
    setBusy(true);
    try {
      const res = forgot
        ? await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${window.location.origin}/reset-password` })
        : await supabase.auth.signInWithPassword({ email: mail, password });
      if (res.error) throw res.error;
      if (forgot) setSent(true);
      else onDone();
    } catch (err) {
      setError(loginError(err instanceof Error ? err.message : ""));
    } finally {
      setBusy(false);
    }
  }
  const swap = (to: boolean) => { setForgot(to); setError(""); setSent(false); };

  if (sent) return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-muted-foreground">Se houver uma conta com esse e-mail, você vai receber um link para criar outra senha.</p>
      <Button variant="outline" size="lg" className="min-h-12 w-full" onClick={() => swap(false)}>Voltar</Button>
    </div>
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field id="login-email" label="E-mail">
        <Input id="login-email" type="email" className="h-12" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {!forgot && (
        <Field id="login-password" label="Senha">
          <Input id="login-password" type="password" className="h-12" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>{busy ? "Aguarde…" : forgot ? "Enviar link" : "Entrar"}</Button>
      <button type="button" className="min-h-11 w-full text-sm font-medium text-primary hover:underline" onClick={() => swap(!forgot)}>{forgot ? "Voltar" : "Esqueci a senha"}</button>
    </form>
  );
}

/** Tela aberta pelo link do e-mail "Esqueci a senha". */
export function NewPasswordForm({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => setReady(!!data.session), () => setReady(false)); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password.length < 8) return setError("Use pelo menos 8 caracteres.");
    if (password !== again) return setError("As senhas não são iguais.");
    setError("");
    setBusy(true);
    const { error: failed } = await supabase.auth.updateUser({ password }).catch((err: unknown) => ({ error: err }));
    setBusy(false);
    if (failed) return setError("Não foi possível salvar. Peça um novo link e tente de novo.");
    toast.success("Senha atualizada.");
    onDone();
  }

  if (ready === null) return <LoadingState />;
  if (!ready) return <p className="text-sm text-muted-foreground">Link inválido ou vencido. No painel, toque em “Esqueci a senha” para receber outro.</p>;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field id="new-password" label="Nova senha"><Input id="new-password" type="password" className="h-12" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <Field id="new-password-2" label="Repita a nova senha"><Input id="new-password-2" type="password" className="h-12" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>{busy ? "Salvando…" : "Salvar senha"}</Button>
    </form>
  );
}
