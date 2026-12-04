import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ImagePlus, KeyRound, Lock, LockOpen, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button, ConfirmDialog, EmptyState, Field, LoadingState, Logo } from "@/components/common";
import { shrinkLogo } from "@/lib/brand";
import { errorText, ShareLink } from "@/components/account-forms";
import { useAdmin } from "@/components/admin-gate";
import { rpc } from "@/lib/account";
import { formatDate } from "@/lib/format";

// Área do dono: convida, bloqueia e ajuda personals. Não mostra alunos.
export const Route = createFileRoute("/admin/personals")({ component: Personals });

interface Row { user_id: string; nome: string; email: string; bloqueado: boolean; criado_em: string }
type Link = { title: string; description: string; link: string };

function Personals() {
  const admin = useAdmin();
  const [rows, setRows] = useState<Row[] | null | "error">(null);
  const [link, setLink] = useState<Link | null>(null);
  const [blocking, setBlocking] = useState<Row | null>(null);
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(false);
  const dono = !!admin?.me.dono;
  const load = useCallback(() => { rpc<Row[]>("listar_personals").then(setRows, () => setRows("error")); }, []);
  useEffect(() => { if (dono) load(); }, [dono, load]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const invite = (marca: string, logo: string | null) => run(async () => {
    const code = await rpc<string>("convidar_personal", { marca: marca || null, logo });
    setInviting(false);
    setLink({ title: "Convidar personal", description: "Funciona uma vez e vence em 7 dias. Quem abrir vira personal, então mande só para a pessoa certa." + (marca ? ` A conta já vem com a marca ${marca}.` : ""), link: `${window.location.origin}/personal#${code}` });
  });
  const reset = (r: Row) => run(async () => {
    const code = await rpc<string>("link_senha_personal", { quem: r.user_id });
    setLink({ title: `Nova senha de ${r.nome}`, description: "Funciona uma vez e vence em 24 horas. Mande só para essa pessoa.", link: `${window.location.origin}/nova-senha#${code}` });
  });
  const block = (r: Row, bloquear: boolean) => run(async () => {
    await rpc("bloquear_personal", { quem: r.user_id, bloquear });
    toast.success(bloquear ? `${r.nome} foi bloqueado.` : `${r.nome} foi desbloqueado.`);
    load();
  });

  if (!dono) return <EmptyState icon={Lock} title="Área do dono" description="Só o dono do app abre esta tela." />;
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-4xl font-bold tracking-tight">Personals</h1><p className="text-sm text-muted-foreground">Convide, bloqueie ou ajude com a senha. Os alunos de cada um são só dele.</p></div>
        <Button className="min-h-11" disabled={busy} onClick={() => setInviting(true)}><UserPlus className="size-4" /> Convidar personal</Button>
      </div>
      {rows === null ? <LoadingState /> : rows === "error" ? (
        <EmptyState icon={Lock} title="Não foi possível carregar" description="Confira sua internet." action={<Button onClick={load}>Tentar de novo</Button>} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const self = r.user_id === admin?.me.id;
            return (
              <li key={r.user_id} aria-label={r.nome} className="rounded-2xl bg-card p-4 shadow-card">
                <p className="truncate font-semibold">{r.nome}{self && " (você)"}</p>
                <p className="truncate text-sm text-muted-foreground">{r.email}</p>
                <p className="text-xs text-muted-foreground">{r.bloqueado ? "Bloqueado" : `Desde ${formatDate(r.criado_em.slice(0, 10))}`}</p>
                {!self && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="outline" className="min-h-11 flex-1" disabled={busy} onClick={() => void reset(r)}><KeyRound className="size-4" /> Nova senha</Button>
                    {r.bloqueado
                      ? <Button className="min-h-11 flex-1" disabled={busy} onClick={() => void block(r, false)}><LockOpen className="size-4" /> Desbloquear</Button>
                      : <Button variant="outline" className="min-h-11 flex-1 text-destructive" disabled={busy} onClick={() => setBlocking(r)}><Lock className="size-4" /> Bloquear</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={!!link} onOpenChange={(o) => !o && setLink(null)}>
        <DialogContent>
          {link && (
            <>
              <DialogHeader className="text-left"><DialogTitle>{link.title}</DialogTitle><DialogDescription>{link.description}</DialogDescription></DialogHeader>
              <p className="select-all break-all rounded-xl bg-surface p-3 text-xs">{link.link}</p>
              <ShareLink link={link.link} text={link.link} />
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={inviting} onOpenChange={setInviting}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-left"><DialogTitle>Convidar personal</DialogTitle><DialogDescription>Se quiser, deixe a marca pronta: a conta já nasce com ela. O personal pode mudar depois.</DialogDescription></DialogHeader>
          {inviting && <InviteForm busy={busy} onSubmit={(m, l) => void invite(m, l)} />}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!blocking} onOpenChange={(o) => !o && setBlocking(null)} title="Bloquear personal?"
        description={blocking ? `${blocking.nome} perde o acesso ao painel. Os alunos continuam vendo o treino.` : ""} confirmLabel="Bloquear"
        onConfirm={() => { if (blocking) void block(blocking, true); setBlocking(null); }} />
    </div>
  );
}

/** Marca opcional do convite: nome e logo (ou a logo do app). */
function InviteForm({ busy, onSubmit }: { busy: boolean; onSubmit: (marca: string, logo: string | null) => void }) {
  const [marca, setMarca] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [error, setError] = useState("");
  const use = async (get: () => Promise<Blob>) => {
    try { setLogo(await shrinkLogo(await get())); setError(""); } catch { setError("Não deu para usar essa imagem. Tente um PNG ou JPG."); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(marca.trim(), logo); }} noValidate className="space-y-4">
      <Field id="inv-marca" label="Nome da marca (opcional)"><Input id="inv-marca" className="h-12" maxLength={60} value={marca} onChange={(e) => setMarca(e.target.value)} /></Field>
      <div className="space-y-2">
        <p className="text-sm font-medium">Logo (opcional)</p>
        {logo && <div className="flex min-h-20 items-center justify-center rounded-xl bg-white p-3 ring-1 ring-border"><Logo brand={{ marca: marca || "Logo", logo }} className="h-14" /></div>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void use(() => fetch("/media/logo-sm.png").then((r) => r.blob()))}>Usar a logo do app</Button>
          <Button asChild variant="outline" className="min-h-11 cursor-pointer focus-within:ring-2 focus-within:ring-ring">
            <label><ImagePlus className="size-4" /> Escolher arquivo<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void use(async () => f); e.target.value = ""; }} /></label>
          </Button>
          {logo && <Button type="button" variant="ghost" className="min-h-11" onClick={() => setLogo(null)}><Trash2 className="size-4" /> Tirar logo</Button>}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>{busy ? "Gerando…" : "Gerar link"}</Button>
    </form>
  );
}
