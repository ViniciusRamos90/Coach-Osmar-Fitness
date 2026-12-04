import { useState, type FormEvent, type ReactNode } from "react";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Logo } from "@/components/common";
import { AccountError, checkCredentials, checkNewPassword } from "@/lib/account";
import type { Brand } from "@/lib/brand";

export const errorText = (e: unknown) => (e instanceof AccountError ? e.message : "Não foi possível concluir. Confira sua internet e tente de novo.");

/** Moldura das telas de conta: fundo azul-marinho, logo e cartão branco. */
export function AuthCard({ title, brand, children }: { title: string; brand?: Brand | null; children: ReactNode }) {
  return (
    <main className="hero flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-8">
      <div className="rounded-2xl bg-white px-4 py-3"><Logo brand={brand} className="h-20" /></div>
      <div className="w-full max-w-sm rounded-2xl bg-card p-6 text-foreground shadow-float">
        <h1 className="mb-4 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** E-mail e senha. `create` pede a senha duas vezes; `askName` pede o nome. */
export function CredentialsForm({ create = false, askName = false, label, onSubmit, children }: {
  create?: boolean; askName?: boolean; label: string; children?: ReactNode;
  onSubmit: (v: { name: string; email: string; password: string }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const bad = askName && !name.trim() ? "Informe seu nome." : checkCredentials(email, password, create ? again : undefined);
    if (bad) return setError(bad);
    setError("");
    setBusy(true);
    try { await onSubmit({ name: name.trim(), email: email.trim().toLowerCase(), password }); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {askName && <Field id="acc-name" label="Seu nome"><Input id="acc-name" className="h-12" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>}
      <Field id="acc-email" label="E-mail"><Input id="acc-email" type="email" className="h-12" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field id="acc-password" label={create ? "Crie uma senha" : "Senha"} hint={create ? "Pelo menos 8 caracteres." : undefined}><Input id="acc-password" type="password" className="h-12" autoComplete={create ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      {create && <Field id="acc-again" label="Repita a senha"><Input id="acc-again" type="password" className="h-12" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>{busy ? "Aguarde…" : label}</Button>
      {children}
    </form>
  );
}

export function NewPasswordForm({ onSubmit }: { onSubmit: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const bad = checkNewPassword(password, again);
    if (bad) return setError(bad);
    setError("");
    setBusy(true);
    try { await onSubmit(password); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      <Field id="new-password" label="Nova senha" hint="Pelo menos 8 caracteres."><Input id="new-password" type="password" className="h-12" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <Field id="new-password-2" label="Repita a nova senha"><Input id="new-password-2" type="password" className="h-12" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>{busy ? "Salvando…" : "Salvar senha"}</Button>
    </form>
  );
}

/** Botões "Compartilhar link" e "Copiar link" (o primeiro só onde o aparelho tem essa opção). */
/** Link cortado no caminho: pede o link inteiro em vez de dizer que venceu. */
export function BrokenLink({ who }: { who: string }) {
  return <AuthCard title="Link incompleto"><p className="text-sm text-muted-foreground">Parece que o link chegou cortado. Peça para {who} mandar o link de novo, inteiro, numa mensagem só.</p></AuthCard>;
}

/** Convite que já foi usado (ou venceu): quem já criou a conta só precisa entrar. */
export function UsedInvite({ who, onEnter }: { who: string; onEnter: () => void }) {
  return (
    <AuthCard title="Este convite já foi usado">
      <p className="mb-4 text-sm text-muted-foreground">Se foi você que criou a conta com ele, é só entrar. Se ainda não criou, ele venceu: peça um novo link para {who}.</p>
      <Button size="lg" className="min-h-12 w-full" onClick={onEnter}>Entrar</Button>
    </AuthCard>
  );
}

export function ShareLink({ link, text, onSent }: { link: string; text: string; onSent?: () => void }) {
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast.success("Link copiado."); onSent?.(); }
    catch { toast.error("Não deu para copiar. Selecione o link acima e copie."); }
  };
  const share = async () => {
    try { await navigator.share({ text }); onSent?.(); }
    catch (e) { if ((e as { name?: string }).name !== "AbortError") toast.error("Não deu para compartilhar. Use “Copiar link”."); }
  };
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {canShare && <Button className="min-h-11 flex-1" onClick={() => void share()}><Share2 className="size-4" /> Compartilhar link</Button>}
      <Button variant={canShare ? "outline" : "default"} className="min-h-11 flex-1" onClick={() => void copy()}><Copy className="size-4" /> Copiar link</Button>
    </div>
  );
}
