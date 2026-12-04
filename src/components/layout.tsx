import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { Activity, Dumbbell, Library, ListChecks, Search } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { studentRepo, useStudentExercises } from "@/lib/local/db";
import { deviceAccount, loadMe, loginRequired, sendQuestionnaire } from "@/lib/account";
import { useBrand } from "@/lib/brand";
import { isStandalone } from "@/lib/install";
import { FormHost } from "./forms";
import { LoadingState, Logo } from "./common";
import { Onboarding, goalLabel, useAnamnesis } from "./onboarding";

const NAV = [
  { to: "/hoje", label: "Meu Treino", icon: Dumbbell },
  { to: "/atividades", label: "Atividades", icon: ListChecks },
  { to: "/exercicios", label: "Exercícios", icon: Library },
  { to: "/corpo", label: "Corpo", icon: Activity },
] as const;

export function UserAvatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  return (
    <span className={size === "lg"
      ? "hero flex size-16 items-center justify-center rounded-2xl font-display text-2xl font-bold"
      : "hero flex size-9 items-center justify-center rounded-xl font-display text-sm font-bold"} aria-hidden="true">
      {initials || "?"}
    </span>
  );
}

function AppHeader({ onSearch }: { onSearch: () => void }) {
  const { data } = useStore();
  const brand = useBrand();
  return (
    <header className="glass sticky top-0 z-30 border-b border-brand/8">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/hoje" aria-label={`${brand?.marca ?? "Coach Osmar"} — início`} className="-ml-1 rounded-lg p-1">
          <Logo className="h-10" />
        </Link>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" onClick={onSearch} aria-label="Busca rápida (Ctrl+K)" className="size-10 rounded-xl text-brand hover:bg-brand/5 sm:w-auto sm:px-3">
            <Search className="size-[18px]" />
            <span className="hidden sm:inline">Buscar</span>
            <kbd className="hidden rounded border border-brand/20 px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
          </Button>
          <Link to="/perfil" aria-label="Abrir meu perfil" className="rounded-xl transition-transform active:scale-95">
            <UserAvatar name={data.profile.name} />
          </Link>
        </div>
      </div>
    </header>
  );
}

function BottomNavigation() {
  return (
    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
      <ul className="glass mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[1.4rem] p-1.5 shadow-float">
        {NAV.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold text-muted-foreground transition-all duration-200 hover:text-brand data-[status=active]:bg-primary data-[status=active]:text-primary-foreground data-[status=active]:shadow-[0_8px_18px_-10px_rgb(125_25_25/90%)]"
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-5 transition-transform duration-200 group-active:scale-90" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden="true" />
                  <span>{label}</span>
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function QuickSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { openForm } = useStore();
  const exercises = useStudentExercises() ?? [];
  const go = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Buscar páginas, ações ou exercícios…" />
      <CommandList>
        <CommandEmpty>Nenhum resultado encontrado.</CommandEmpty>
        <CommandGroup heading="Ações">
          <CommandItem onSelect={() => go(() => openForm({ kind: "workout" }))}>Registrar treino</CommandItem>
          <CommandItem onSelect={() => go(() => openForm({ kind: "measurement" }))}>Registrar medidas</CommandItem>
        </CommandGroup>
        <CommandGroup heading="Páginas">
          {[...NAV, { to: "/perfil" as const, label: "Meu perfil" }, ...(deviceAccount() === "aluno" ? [] : [{ to: "/admin" as const, label: "Painel do personal" }])].map((n) => (
            <CommandItem key={n.to} onSelect={() => go(() => navigate({ to: n.to }))}>{n.label}</CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Exercícios do seu treino">
          {exercises.map((e) => (
            <CommandItem key={e.id} value={`exercicio ${e.name}`} onSelect={() => go(() => navigate({ to: "/exercicios", search: { ex: e.id } }))}>
              {e.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { hydrated, data, updateProfile } = useStore();
  const { pathname } = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const { anamnesis, save } = useAnamnesis();

  // The anamnesis asks height, weight and goal: carry them into the profile once,
  // so Corpo and Perfil don't show 0 kg / 0 m (also fixes users who onboarded earlier).
  useEffect(() => {
    if (!hydrated || !anamnesis) return;
    const p = data.profile;
    if (p.heightCm && p.initialWeightKg && p.goal) return;
    updateProfile({
      heightCm: p.heightCm || anamnesis.heightCm || 0,
      initialWeightKg: p.initialWeightKg || anamnesis.weightKg || 0,
      goal: p.goal || goalLabel(anamnesis.goal),
    });
  }, [hydrated, anamnesis, data.profile, updateProfile]);

  // Academia sem sinal: com o app aberto online, baixa em segundo plano todas as telas do aluno,
  // para a navegação continuar funcionando se a internet cair (o PWA completo virá depois).
  const router = useRouter();
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      for (const to of ["/treino", "/hoje", "/atividades", "/exercicios", "/corpo", "/perfil"] as const) void router.preloadRoute({ to }).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [hydrated, router]);

  // As respostas do cadastro ficam no histórico do aluno (o personal vê no painel).
  useEffect(() => {
    if (!anamnesis) return;
    void studentRepo.recordAnamnesis(anamnesis, data.profile.name);
    void sendQuestionnaire(anamnesis);
  }, [anamnesis, data.profile.name]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Com o login ligado, o app do aluno só abre para quem já entrou neste aparelho (funciona sem internet depois).
  const account = ["/entrar", "/personal", "/nova-senha", "/convite"].includes(pathname);
  const locked = hydrated && !account && !pathname.startsWith("/admin") && loginRequired() && !deviceAccount();
  const studentOnline = hydrated && !account && !locked && deviceAccount() === "aluno";
  useEffect(() => { if (locked) void router.navigate({ to: "/entrar", replace: true }); }, [locked, router]);
  const [toPanel, setToPanel] = useState(false);
  useEffect(() => {
    if (pathname !== "/hoje" || !isStandalone() || deviceAccount() !== "personal") return;
    try { if (sessionStorage.getItem("coach-osmar:abriu")) return; sessionStorage.setItem("coach-osmar:abriu", "1"); } catch { return; }
    setToPanel(true);
    void router.navigate({ to: "/admin", replace: true }).finally(() => setToPanel(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (studentOnline && loginRequired()) void loadMe().catch(() => {}); }, [studentOnline]); // marca do personal + sincronização
  if (locked || (toPanel && pathname === "/hoje")) return <LoadingState />;
  // Painel do personal tem layout próprio e não passa pelo questionário do aluno.
  if (pathname.startsWith("/admin") || account) return <>{children}</>;
  if (!hydrated) return <LoadingState />;
  if (anamnesis === undefined) return <LoadingState />;
  if (anamnesis === null) return <Onboarding onDone={save} />;

  return (
    <div className="min-h-screen">
      {pathname !== "/treino" && <AppHeader onSearch={() => setSearchOpen(true)} />}
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-5">{children}</main>
      {pathname !== "/treino" && <BottomNavigation />}
      <FormHost />
      <QuickSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
