import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ArrowDownAZ, ArrowLeft, ArrowUpZA, Check, ChevronDown, ChevronRight, Dumbbell, LayoutGrid, List, SearchX, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button, EmptyState, LoadingState, SearchInput, Tag } from "@/components/common";
import { filterExercises } from "@/components/exercise-catalog";
import { ExerciseVisual } from "@/components/exercise-visual";
import { BodyPicker } from "@/components/body-picker";
import { exerciseRepo, useExerciseHistory, useStudentExercises } from "@/lib/local/db";
import { EQUIPMENT, EQUIPMENT_LABEL, MUSCLES, MUSCLE_LABEL, type Equipment, type Exercise, type Muscle } from "@/lib/local/models";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Search = { ex?: string | undefined; grupo?: Muscle | "todos" | undefined; q?: string | undefined; fav?: boolean | undefined };

export const Route = createFileRoute("/exercicios")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    ex: typeof s.ex === "string" ? s.ex : undefined,
    grupo: s.grupo === "todos" || (MUSCLES as readonly unknown[]).includes(s.grupo) ? (s.grupo as Search["grupo"]) : undefined,
    q: typeof s.q === "string" && s.q ? s.q : undefined,
    fav: s.fav === true || s.fav === "1" || s.fav === 1 ? true : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Exercícios — Coach Osmar" },
      { name: "description", content: "Exercícios do seu treino com mapa do corpo, busca, filtros, favoritos e demonstração animada." },
      { property: "og:title", content: "Exercícios — Coach Osmar" },
      { property: "og:description", content: "Exercícios do seu treino com mapa do corpo e demonstração animada." },
    ],
  }),
  component: ExercisesPage,
});

function ExercisesPage() {
  const exercises = useStudentExercises();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/exercicios" });
  const set = (patch: Partial<Search>, replace = false) => void navigate({ search: (s) => ({ ...s, ...patch }), replace });
  const selected = exercises?.find((e) => e.id === search.ex) ?? null;

  if (!exercises) return <LoadingState />;
  return (
    <div className="page-enter">
      {search.ex && !selected && <p role="status" className="mb-4 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">Exercício não disponível: ele não faz parte do seu treino.</p>}
      {exercises.length === 0 ? <NoPlan /> : search.grupo ? <Results exercises={exercises} search={search} set={set} /> : <Landing exercises={exercises} set={set} />}
      <ExerciseDetail exercise={selected} onClose={() => set({ ex: undefined })} />
    </div>
  );
}

function NoPlan() {
  return (
    <div className="space-y-4">
      <h1 className="text-4xl font-bold tracking-tight">Exercícios</h1>
      <EmptyState icon={Dumbbell} title="Seu personal ainda não montou seu treino" description="Os exercícios do seu treino aparecem aqui assim que ele ficar pronto." />
    </div>
  );
}

function Landing({ exercises, set }: { exercises: Exercise[]; set: (p: Partial<Search>, replace?: boolean) => void }) {
  const counts = useMemo(() => {
    const c: Partial<Record<Muscle, number>> = {};
    for (const e of exercises) for (const m of e.muscleGroups) c[m] = (c[m] ?? 0) + 1;
    return c;
  }, [exercises]);
  const favs = exercises.filter((e) => e.isFavorite).length;
  return (
    <div className="space-y-4">
      <h1 className="text-4xl font-bold tracking-tight">Exercícios</h1>
      <SearchInput value="" onChange={(v) => set({ grupo: "todos", q: v })} placeholder="Buscar exercício…" label="Buscar exercício por nome" />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => set({ grupo: "todos" })} className="flex min-h-14 items-center justify-between rounded-2xl bg-card px-4 text-left shadow-card hover:bg-elevated">
          <span><span className="block font-semibold">Todos</span><span className="text-xs text-muted-foreground">{exercises.length} exercício{exercises.length === 1 ? "" : "s"}</span></span><ChevronRight className="size-4 text-muted-foreground" />
        </button>
        <button type="button" onClick={() => set({ grupo: "todos", fav: true })} className="flex min-h-14 items-center justify-between rounded-2xl bg-card px-4 text-left shadow-card hover:bg-elevated">
          <span><span className="flex items-center gap-1 font-semibold"><Star className="size-4 fill-primary text-primary" /> Favoritos</span><span className="text-xs text-muted-foreground">{favs} salvos</span></span><ChevronRight className="size-4 text-muted-foreground" />
        </button>
      </div>
      <section className="hero rounded-2xl p-3 shadow-card">
        <p className="mb-2 text-sm font-semibold text-white">Toque no músculo</p>
        <BodyPicker counts={counts} onPick={(m) => set({ grupo: m })} />
      </section>
    </div>
  );
}

function Results({ exercises, search, set }: { exercises: Exercise[]; search: Search; set: (p: Partial<Search>, replace?: boolean) => void }) {
  const muscle = search.grupo && search.grupo !== "todos" ? search.grupo : null;
  const [q, setQ] = useState(search.q ?? "");
  const [focusSearch] = useState(() => !!search.q); // veio digitando da tela inicial
  const [equip, setEquip] = useState<Equipment | null>(null);
  const [sort, setSort] = useState<"az" | "za">("az");
  const [view, setView] = useState<"grade" | "lista">("grade");
  const [sheet, setSheet] = useState<"grupo" | "equip" | null>(null);
  const [limit, setLimit] = useState(40);
  useEffect(() => setLimit(40), [q, muscle, equip, search.fav, sort]);
  useEffect(() => { const t = setTimeout(() => set({ q: q || undefined }, true), 300); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    const f = filterExercises(exercises, q, muscle, equip, !!search.fav);
    return sort === "az" ? f : [...f].reverse();
  }, [exercises, q, muscle, equip, search.fav, sort]);
  const open = (e: Exercise) => set({ ex: e.id });

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{muscle ? `Exercícios de ${MUSCLE_LABEL[muscle]}` : search.fav ? "Exercícios favoritos" : "Todos os exercícios"}</h1>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label="Voltar ao mapa do corpo" onClick={() => set({ grupo: undefined, q: undefined, fav: undefined })}><ArrowLeft className="size-5" /></Button>
        <SearchInput value={q} onChange={setQ} placeholder="Buscar exercício…" label="Buscar exercício por nome" autoFocus={focusSearch} />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Pill active={!!muscle} onClick={() => setSheet("grupo")}>{muscle ? MUSCLE_LABEL[muscle] : "Grupo muscular"}<ChevronDown className="size-4" /></Pill>
        <Pill active={!!equip} onClick={() => setSheet("equip")}>{equip ? EQUIPMENT_LABEL[equip] : "Equipamento"}<ChevronDown className="size-4" /></Pill>
        <Pill active={!!search.fav} onClick={() => set({ fav: search.fav ? undefined : true }, true)} pressed><Star className={cn("size-4", search.fav && "fill-current")} />Favoritos</Pill>
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{list.length} exercício{list.length === 1 ? "" : "s"}</span>
        <div className="flex">
          <Button variant="ghost" size="icon" className="size-11" onClick={() => setSort(sort === "az" ? "za" : "az")} aria-label={sort === "az" ? "Ordem A a Z (tocar para inverter)" : "Ordem Z a A (tocar para inverter)"}>{sort === "az" ? <ArrowDownAZ className="size-5" /> : <ArrowUpZA className="size-5" />}</Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={() => setView(view === "grade" ? "lista" : "grade")} aria-label={view === "grade" ? "Mostrar em lista" : "Mostrar em grade"}>{view === "grade" ? <List className="size-5" /> : <LayoutGrid className="size-5" />}</Button>
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={SearchX} title="Nenhum exercício encontrado" description="Tente outros termos ou remova filtros." action={<Button variant="outline" onClick={() => { setQ(""); setEquip(null); set({ grupo: "todos", fav: undefined }, true); }}>Limpar filtros</Button>} />
      ) : view === "grade" ? (
        <ul className="grid grid-cols-2 gap-3">
          {list.slice(0, limit).map((e) => (
            <li key={e.id} className="relative overflow-hidden rounded-2xl bg-card shadow-card">
              <button type="button" onClick={() => open(e)} className="block w-full text-left">
                <span className="block bg-white p-1"><ExerciseVisual exercise={e} size="md" /></span>
                <span className="block px-2.5 py-2"><span className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-5">{e.name}</span></span>
              </button>
              <FavButton e={e} className="absolute right-1 top-1" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-2">
          {list.slice(0, limit).map((e) => (
            <li key={e.id} className="flex items-center gap-1 rounded-2xl bg-card pr-1 shadow-card">
              <button type="button" onClick={() => open(e)} className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                <span className="w-16 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-border"><ExerciseVisual exercise={e} size="md" /></span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-medium leading-snug">{e.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{e.muscleGroups.map((m) => MUSCLE_LABEL[m]).join(", ")} · {EQUIPMENT_LABEL[e.equipment]}</span>
                </span>
              </button>
              <FavButton e={e} />
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && <Button variant="outline" className="min-h-12 w-full" onClick={() => setLimit(limit + 40)}>Mostrar mais ({list.length - limit} restantes)</Button>}

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader className="text-left">
            <SheetTitle>{sheet === "grupo" ? "Grupo muscular" : "Equipamento"}</SheetTitle>
            <SheetDescription>Escolha uma opção para filtrar.</SheetDescription>
          </SheetHeader>
          <ul className="mt-2 divide-y">
            {(sheet === "grupo"
              ? [{ v: null, l: "Todos os grupos" }, ...MUSCLES.filter((m) => exercises.some((e) => e.muscleGroups.includes(m))).map((m) => ({ v: m, l: MUSCLE_LABEL[m] }))]
              : [{ v: null, l: "Todos os equipamentos" }, ...EQUIPMENT.filter((m) => exercises.some((e) => e.equipment === m)).map((m) => ({ v: m, l: EQUIPMENT_LABEL[m] }))]
            ).map((o) => {
              const on = (sheet === "grupo" ? muscle : equip) === o.v;
              return (
                <li key={o.l}>
                  <button type="button" className="flex min-h-12 w-full items-center justify-between text-left" aria-pressed={on}
                    onClick={() => { if (sheet === "grupo") set({ grupo: (o.v as Muscle | null) ?? "todos" }, true); else setEquip(o.v as Equipment | null); setSheet(null); }}>
                    <span className={cn(on && "font-semibold text-primary")}>{o.l}</span>{on && <Check className="size-5 text-primary" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Pill({ active, onClick, children, pressed }: { active: boolean; onClick: () => void; children: React.ReactNode; pressed?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed ? active : undefined}
      className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium shadow-card transition-colors", active ? "bg-brand text-brand-foreground shadow-[0_6px_14px_-8px_rgb(19_18_88/80%)]" : "bg-card text-foreground hover:bg-elevated")}>
      {children}
    </button>
  );
}

function FavButton({ e, className }: { e: Exercise; className?: string }) {
  return (
    <button type="button" onClick={() => void exerciseRepo.toggleFavorite(e)} aria-pressed={e.isFavorite}
      aria-label={e.isFavorite ? `Remover ${e.name} dos favoritos` : `Favoritar ${e.name}`}
      className={cn("flex size-11 items-center justify-center rounded-full", className)}>
      <span className="flex size-8 items-center justify-center rounded-full bg-white/90 shadow-sm"><Star className={cn("size-5", e.isFavorite ? "fill-primary text-primary" : "text-muted-foreground")} /></span>
    </button>
  );
}

function ExerciseDetail({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const history = useExerciseHistory(exercise?.id ?? null);
  return (
    <Dialog open={!!exercise} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {exercise && (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="pr-6">{exercise.name}</DialogTitle>
              <DialogDescription>{EQUIPMENT_LABEL[exercise.equipment]}</DialogDescription>
            </DialogHeader>
            <div className="relative rounded-xl bg-white p-2 ring-1 ring-border">
              <ExerciseVisual exercise={exercise} size="lg" />
              <FavButton e={exercise} className="absolute right-1 top-1" />
            </div>
            <div className="flex flex-wrap gap-1.5">{exercise.muscleGroups.map((m) => <Tag key={m}>{MUSCLE_LABEL[m]}</Tag>)}</div>
            <section>
              <h3 className="mb-2 text-sm font-semibold">Como fazer</h3>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">{exercise.instructions.map((s) => <li key={s}>{s}</li>)}</ol>
            </section>
            {exercise.caution && <p className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"><AlertTriangle className="size-4 shrink-0" aria-hidden="true" /><span><strong>Cautela:</strong> {exercise.caution}</span></p>}
            <section>
              <h3 className="mb-2 text-sm font-semibold">Seus últimos registros</h3>
              {history && history.length > 0 ? (
                <ul className="space-y-1 text-sm">{history.map((h) => <li key={h.id}>{formatDate(h.date.slice(0, 10))} — {h.reps} reps × {h.load} {h.loadUnit}</li>)}</ul>
              ) : <p className="text-sm text-muted-foreground">Você ainda não registrou séries deste exercício.</p>}
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
