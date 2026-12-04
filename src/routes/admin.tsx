import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { BadgeCheck, ClipboardList, LogOut, ShieldCheck, Smartphone, Users } from "lucide-react";
import { AdminGate, useAdmin } from "@/components/admin-gate";
import { SYNC_LABEL, useSyncStatus } from "@/lib/sync";
import { Logo } from "@/components/common";
import { InstallBanner } from "@/components/install-app";

// Painel do personal: computador primeiro (menu lateral), também usável no celular (abas no topo).
export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Painel do personal — Coach Osmar" }, { name: "robots", content: "noindex" }] }),
  component: () => <AdminGate><AdminShell /></AdminGate>,
});

const NAV = [
  { to: "/admin", label: "Alunos", icon: Users, exact: true },
  { to: "/admin/treinos", label: "Treinos", icon: ClipboardList, exact: false },
] as const;
const MARCA = { to: "/admin/marca", label: "Marca", icon: BadgeCheck, exact: false } as const;
const PERSONALS = { to: "/admin/personals", label: "Personals", icon: ShieldCheck, exact: false } as const;

function AdminShell() {
  const admin = useAdmin();
  const sync = useSyncStatus();
  const signOut = admin?.signOut;
  const nav = [...NAV, ...(admin ? [MARCA] : []), ...(admin?.me.dono ? [PERSONALS] : [])];
  return (
    <div className="min-h-screen bg-background md:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 md:block">
        <div className="hero flex h-full flex-col">
        <div className="p-4">
          <Link to="/admin" className="inline-block rounded-lg bg-white px-2 py-1"><Logo className="h-9" /></Link>
          <p className="eyebrow mt-4 text-brand-foreground/70">Painel do personal</p>
        </div>
        <nav aria-label="Painel do personal" className="flex-1 space-y-1 px-2">
          {nav.map(({ to, label, icon: Icon, exact }) => (
            <Link key={to} to={to} activeOptions={{ exact }}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-brand-foreground/80 transition-colors hover:bg-white/10 hover:text-brand-foreground data-[status=active]:bg-white data-[status=active]:text-brand data-[status=active]:shadow-float">
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
        <Link to="/hoje" className="m-2 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-brand-foreground/80 hover:bg-white/10 hover:text-brand-foreground">
          <Smartphone className="size-4" /> Ver app do aluno
        </Link>
        {signOut && <button type="button" onClick={signOut} className="m-2 mt-0 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-brand-foreground/80 hover:bg-white/10 hover:text-brand-foreground"><LogOut className="size-4" /> Sair</button>}
        </div>
      </aside>

      <header className="sticky top-0 z-30 shadow-float md:hidden">
        <div className="hero">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <Link to="/admin" className="rounded-lg bg-white px-2 py-1"><Logo className="h-8" /></Link>
          <span className="flex items-center gap-4">
            <Link to="/hoje" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-brand-foreground/85"><Smartphone className="size-4" /> App do aluno</Link>
            {signOut && <button type="button" onClick={signOut} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-brand-foreground/85"><LogOut className="size-4" /> Sair</button>}
          </span>
        </div>
        <nav aria-label="Painel do personal" className="flex overflow-x-auto px-2">
          {nav.map(({ to, label, icon: Icon, exact }) => (
            <Link key={to} to={to} activeOptions={{ exact }}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 border-b-2 px-2 border-transparent text-sm font-medium text-brand-foreground/75 data-[status=active]:border-white data-[status=active]:text-brand-foreground">
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </nav>
        </div>
      </header>

      <main className="min-w-0 flex-1 px-4 pb-16 pt-5 md:px-8 md:pt-8">
        {admin && sync !== "off" && sync !== "ok" && sync !== "sending" && <p role="status" className="mx-auto mb-4 max-w-5xl rounded-xl bg-warning/15 p-3 text-sm">{SYNC_LABEL[sync]}</p>}
        <div className="mx-auto mb-4 max-w-5xl empty:hidden md:hidden"><InstallBanner /></div>
        <Outlet />
      </main>
    </div>
  );
}
