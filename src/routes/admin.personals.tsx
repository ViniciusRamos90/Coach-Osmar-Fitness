import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, Lock, LockOpen, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, ConfirmDialog, EmptyState, LoadingState } from "@/components/common";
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
  const [busy, setBusy] = useState(false);
  const dono = !!admin?.me.dono;
  const load = useCallback(() => { rpc<Row[]>("listar_personals").then(setRows, () => setRows("error")); }, []);
  useEffect(() => { if (dono) load(); }, [dono, load]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  const invite = () => run(async () => {
    const code = await rpc<string>("convidar_personal");
    setLink({ title: "Convidar personal", description: "Funciona uma vez e vence em 7 dias. Quem abrir vira personal, então mande só para a pessoa certa.", link: `${window.location.origin}/personal#${code}` });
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
        <Button className="min-h-11" disabled={busy} onClick={() => void invite()}><UserPlus className="size-4" /> Convidar personal</Button>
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
      <ConfirmDialog open={!!blocking} onOpenChange={(o) => !o && setBlocking(null)} title="Bloquear personal?"
        description={blocking ? `${blocking.nome} perde o acesso ao painel. Os alunos continuam vendo o treino.` : ""} confirmLabel="Bloquear"
        onConfirm={() => { if (blocking) void block(blocking, true); setBlocking(null); }} />
    </div>
  );
}
