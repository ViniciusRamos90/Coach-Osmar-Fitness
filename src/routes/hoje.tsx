import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, ChevronRight, CircleCheck, Clock, Coffee, Dumbbell, Layers, Play, Repeat, RotateCcw, Timer, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, EmptyState, LoadingState, Panel, SectionTitle } from "@/components/common";
import { ExerciseVisual } from "@/components/exercise-visual";
import { sessionRepo, useActiveSession, useExercises, useRoutines, useSessions } from "@/lib/local/db";
import { doneThisWeek, estimateMinutes, repRange, startSession, todayPlan, weekLetters, weekSummary } from "@/lib/local/session";
import { MUSCLE_LABEL, newId, type Routine } from "@/lib/local/models";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hoje")({
  head: () => ({
    meta: [
      { title: "Meu Treino — Coach Osmar" },
      { name: "description", content: "Seu plano de treino, o treino de hoje e a semana em andamento." },
      { property: "og:title", content: "Meu Treino — Coach Osmar" },
      { property: "og:description", content: "Seu plano de treino e a semana em andamento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MeuPlano,
});

const DAY = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const letter = (i: number) => String.fromCharCode(65 + i);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const todayLabel = () => { const t = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }); return t.charAt(0).toUpperCase() + t.slice(1); };

function MeuPlano() {
  const routines = useRoutines();
  const sessions = useSessions();
  const active = useActiveSession();
  const navigate = useNavigate();
  const [viewing, setViewing] = useState<{ routine: Routine; index: number } | null>(null);
  const starting = useRef(false);
  if (!routines || !sessions || active === undefined) return <LoadingState />;

  const next = todayPlan(routines, sessions);
  const plan = next?.routine;
  const letters = weekLetters(plan ?? null);
  const week = weekSummary(sessions);
  const doneSet = doneThisWeek(sessions);
  const today = new Date().toDateString();
  const begin = async (s: Parameters<typeof sessionRepo.start>[0]) => {
    if (starting.current) return; // toque duplo
    starting.current = true;
    try { if (await sessionRepo.start(s)) await navigate({ to: "/treino" }); } finally { starting.current = false; }
  };

  return (
    <div className="space-y-5 page-enter">
      <div>
        <p className="text-sm text-muted-foreground">{todayLabel()}</p>
        <h1 className="text-4xl font-bold tracking-tight">Meu Treino</h1>
        {plan && <p className="text-sm text-muted-foreground">{plan.name} · {plural(plan.sessions.filter((s) => s.exercises.length).length, "treino", "treinos")} · montado pelo seu personal</p>}
      </div>

      <ul className="grid grid-cols-7 gap-1.5" aria-label="Semana atual">
        {week.days.map((d, i) => {
          const isToday = d.date.toDateString() === today;
          return (
            <li key={i} className={cn("flex flex-col items-center gap-1 rounded-xl py-2 text-xs shadow-card", isToday ? "hero shadow-float" : "bg-card")}>
              <span className={isToday ? "font-semibold" : "text-muted-foreground"}>{DAY[i]}</span>
              <span className="num text-lg font-bold">{d.date.getDate()}</span>
              {letters[i] && <span className={cn("text-[10px] font-bold", isToday ? "text-white" : "text-brand")} aria-label={`Treino ${letters[i]}`}>{letters[i]}</span>}
              <span className={cn("size-1.5 rounded-full", d.trained ? (isToday ? "bg-white" : "bg-success") : isToday ? "bg-white/30" : "bg-border")} role="img" aria-label={d.trained ? "Treinou" : "Sem treino"} />
            </li>
          );
        })}
      </ul>

      {active ? (
        <section className="hero rounded-3xl p-5 shadow-float">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-foreground/70">Treino em andamento</p>
          <h2 className="mt-1 text-xl font-bold">{active.name}</h2>
          <p className="text-sm text-brand-foreground/80">{active.setLogs.filter((l) => l.status === "done").length} séries registradas</p>
          <Button size="lg" className="mt-4 min-h-12 w-full bg-white text-brand hover:bg-white/90" asChild><Link to="/treino"><RotateCcw className="size-4" /> Continuar treino</Link></Button>
        </section>
      ) : next?.kind === "rest" ? (
        <section className="rounded-2xl bg-card p-4 shadow-card">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><Coffee className="size-4" /> Hoje é dia de descanso</p>
          <p className="mt-2 text-sm">Próximo treino: <strong>{letter(next.index)} · {next.routine.sessions[next.index]!.name}</strong> {next.inDays === 1 ? "amanhã" : `em ${next.inDays} dias`}.</p>
          <div className="mt-4 flex gap-2">
            <Button variant="outline" className="min-h-12 flex-1" onClick={() => setViewing(next)}>Ver treino</Button>
            <Button className="min-h-12 flex-1 bg-brand shadow-[inset_0_1px_0_rgb(255_255_255/14%),0_8px_18px_-10px_rgb(19_18_88/85%)] hover:bg-brand/90" onClick={() => void begin(startSession(next.routine, next.index))}><Play className="size-4 fill-current" /> Treinar mesmo assim</Button>
          </div>
        </section>
      ) : next ? (
        <section className="hero rounded-3xl p-5 shadow-float">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-foreground/70">Treino de hoje</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="num flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl font-bold text-brand shadow-[0_8px_20px_-8px_rgb(0_0_0/50%)]">{letter(next.index)}</span>
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold">{next.routine.sessions[next.index]!.name}</h2>
              <p className="text-sm text-brand-foreground/80">{plural(next.routine.sessions[next.index]!.exercises.length, "exercício", "exercícios")} · ~{estimateMinutes(next.routine.sessions[next.index]!.exercises)} min</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="outline" className="min-h-12 flex-1 border-white/40 bg-transparent text-brand-foreground hover:bg-white/10 hover:text-brand-foreground" onClick={() => setViewing(next)}>Ver treino</Button>
            <Button className="min-h-12 flex-1 bg-white text-brand hover:bg-white/90" onClick={() => void begin(startSession(next.routine, next.index))}><Play className="size-4 fill-current" /> Iniciar</Button>
          </div>
        </section>
      ) : (
        <EmptyState icon={Dumbbell} title="Seu treino ainda não chegou" description="Quando seu personal montar e atribuir seu treino, ele aparece aqui com os dias da semana." action={<Button variant="outline" asChild><Link to="/admin">Abrir painel do personal</Link></Button>} />
      )}

      {plan && (
        <section>
          <SectionTitle>Treinos do plano</SectionTitle>
          <ul className="space-y-2">
            {plan.sessions.map((s, i) => s.exercises.length ? (
              <li key={s.id}>
                <button type="button" onClick={() => setViewing({ routine: plan, index: i })} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left shadow-card transition-colors hover:bg-elevated">
                  <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold", next?.index === i ? "bg-brand text-brand-foreground" : "bg-surface text-brand")}>{letter(i)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.name}</span>
                    <span className="flex gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Dumbbell className="size-3.5" />{plural(s.exercises.length, "exercício", "exercícios")}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />~{estimateMinutes(s.exercises)} min</span>
                      {s.weekdays?.length ? <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{s.weekdays.map((d) => DAY[d]).join(", ")}</span> : null}
                    </span>
                  </span>
                  {doneSet.has(s.id) ? <CircleCheck className="size-6 shrink-0 fill-success text-white" aria-label="Feito nesta semana" /> : <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                </button>
              </li>
            ) : null)}
          </ul>
        </section>
      )}

      <Panel>
        <SectionTitle>Esta semana</SectionTitle>
        <div className="grid grid-cols-3 gap-3 text-center">
          <Stat label="Treinos" value={week.completed} />
          <Stat label="Séries" value={week.sets} />
          <Stat label="Volume (kg)" value={Math.round(week.volume).toLocaleString("pt-BR")} />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" /> Semana de segunda a domingo.</p>
      </Panel>

      <button type="button" disabled={!!active} onClick={() => void begin({ id: newId(), name: "Treino livre", startedAt: new Date().toISOString(), status: "in_progress", setLogs: [], plan: [] })} className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left text-sm font-medium shadow-card hover:bg-elevated disabled:opacity-50">
        <Zap className="size-5 text-primary" /> <span className="flex-1">Treino livre <span className="block text-xs font-normal text-muted-foreground">Monte na hora, fora do plano</span></span><ChevronRight className="size-5 text-muted-foreground" />
      </button>

      <WorkoutPreview viewing={viewing} disabled={!!active} onClose={() => setViewing(null)} onStart={(v) => void begin(startSession(v.routine, v.index))} />
    </div>
  );
}

function WorkoutPreview({ viewing, disabled, onClose, onStart }: { viewing: { routine: Routine; index: number } | null; disabled: boolean; onClose: () => void; onStart: (v: { routine: Routine; index: number }) => void }) {
  const exercises = useExercises();
  const s = viewing?.routine.sessions[viewing.index];
  const byId = new Map((exercises ?? []).map((e) => [e.id, e]));
  return (
    <Dialog open={!!viewing} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-background p-4">
        <DialogHeader className="text-left">
          <DialogTitle>{viewing && `${letter(viewing.index)} · ${s?.name}`}</DialogTitle>
          <DialogDescription>{s && `${plural(s.exercises.length, "exercício", "exercícios")} · ~${estimateMinutes(s.exercises)} min`}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {s && [...s.exercises].sort((a, b) => a.order - b.order).map((e) => {
            const ex = byId.get(e.exerciseId);
            return (
              <li key={e.id} className="flex items-start gap-3 rounded-2xl bg-card p-3 shadow-card">
                <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-border">{ex ? <ExerciseVisual exercise={ex} /> : <Dumbbell className="size-5 text-muted-foreground" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold leading-snug">{ex?.name ?? "Exercício"}</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span>{ex?.muscleGroups[0] ? MUSCLE_LABEL[ex.muscleGroups[0]] : ""}</span>
                    <span className="inline-flex items-center gap-1"><Layers className="size-3.5" />{e.targetSets}</span>
                    <span className="inline-flex items-center gap-1"><Repeat className="size-3.5" />{repRange(e)}</span>
                    <span className="inline-flex items-center gap-1"><Timer className="size-3.5" />{e.restSeconds}seg</span>
                  </span>
                  {e.note && <span className="mt-1 block text-xs">Obs.: {e.note}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {viewing && (
          <Button size="lg" className="sticky bottom-0 min-h-12 w-full bg-brand shadow-[inset_0_1px_0_rgb(255_255_255/14%),0_8px_18px_-10px_rgb(19_18_88/85%)] hover:bg-brand/90" disabled={disabled} onClick={() => { onClose(); onStart(viewing); }}>
            <Play className="size-4 fill-current" /> {disabled ? "Há um treino em andamento" : `Iniciar ${letter(viewing.index)}`}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl bg-surface p-3"><p className="num text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>;
}
