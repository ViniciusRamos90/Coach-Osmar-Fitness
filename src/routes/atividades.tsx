import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, ChevronRight, Clock, Dumbbell, Footprints, Layers, Plus, Trash2, Weight } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, ConfirmDialog, EmptyState, LoadingState, StatusBadge } from "@/components/common";
import { WorkoutDetails } from "@/components/workouts";
import { useStore } from "@/lib/store";
import { parseISODate } from "@/lib/format";
import { groupLabel, type Workout } from "@/lib/types";
import { sessionRepo, useExercises, useSessions } from "@/lib/local/db";
import { buildActivities, groupByMonth, inLastDays, periodStats, setsByExercise, type Activity } from "@/lib/local/history";
import type { WorkoutSession } from "@/lib/local/models";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/atividades")({
  head: () => ({
    meta: [
      { title: "Atividades — Coach Osmar" },
      { name: "description", content: "Histórico dos seus treinos e atividades, com resumo por período." },
      { property: "og:title", content: "Atividades — Coach Osmar" },
      { property: "og:description", content: "Histórico dos seus treinos e atividades." },
    ],
  }),
  component: Atividades,
});

const PERIODS = [
  { v: 7, l: "7 dias" },
  { v: 14, l: "14 dias" },
  { v: 28, l: "28 dias" },
  { v: 90, l: "90 dias" },
  { v: null, l: "Tudo" },
] as const;
const KINDS = [
  { v: "todos", l: "Todos" },
  { v: "sessao", l: "Do plano" },
  { v: "avulso", l: "Outras atividades" },
] as const;

const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m} min`);
const fmtInt = (n: number) => Math.round(n).toLocaleString("pt-BR");

function Atividades() {
  const { data, openForm, deleteWorkout } = useStore();
  const sessions = useSessions();
  const [days, setDays] = useState<number | null>(28);
  const [kind, setKind] = useState<(typeof KINDS)[number]["v"]>("todos");
  const [viewSession, setViewSession] = useState<WorkoutSession | null>(null);
  const [viewWorkout, setViewWorkout] = useState<Workout | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);

  const all = useMemo(() => buildActivities(sessions ?? [], data.workouts), [sessions, data.workouts]);
  const inPeriod = useMemo(() => inLastDays(all, days), [all, days]);
  const stats = periodStats(inPeriod);
  const shown = kind === "todos" ? inPeriod : inPeriod.filter((a) => a.kind === kind);
  if (!sessions) return <LoadingState />;

  const remove = async () => {
    if (!deleting) return;
    if (deleting.kind === "sessao") await sessionRepo.remove(deleting.id, "Treino removido do histórico.");
    else { deleteWorkout(deleting.id); toast.success("Atividade excluída."); }
    setDeleting(null); setViewSession(null);
  };

  return (
    <div className="space-y-4 page-enter">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Atividades</h1>
          <p className="text-sm text-muted-foreground">Tudo o que você treinou.</p>
        </div>
        <Button className="min-h-11" onClick={() => openForm({ kind: "workout" })}><Plus className="size-4" /> Registrar</Button>
      </div>

      <div className="grid grid-cols-5 gap-1 rounded-full bg-card p-1 shadow-card" role="group" aria-label="Período">
        {PERIODS.map((p) => (
          <button key={p.l} type="button" aria-pressed={days === p.v} onClick={() => setDays(p.v)}
            className={cn("min-h-10 rounded-full text-xs font-semibold transition-colors", days === p.v ? "hero shadow-float" : "text-muted-foreground hover:text-foreground")}>
            {p.l}
          </button>
        ))}
      </div>

      <section className="grid grid-cols-2 gap-2" aria-label="Resumo do período">
        <Stat icon={CalendarCheck} label="Treinos" value={String(stats.count)} hint={`${stats.activeDays} ${stats.activeDays === 1 ? "dia ativo" : "dias ativos"}`} />
        <Stat icon={Clock} label="Tempo total" value={fmtMinutes(stats.minutes)} />
        <Stat icon={Layers} label="Séries" value={fmtInt(stats.sets)} />
        <Stat icon={Weight} label="Volume" value={`${fmtInt(stats.volume)} kg`} hint="carga × repetições" />
      </section>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Tipo de atividade">
        {KINDS.map((k) => (
          <button key={k.v} type="button" aria-pressed={kind === k.v} onClick={() => setKind(k.v)}
            className={cn("inline-flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-medium shadow-card", kind === k.v ? "bg-brand text-brand-foreground shadow-[0_6px_14px_-8px_rgb(19_18_88/80%)]" : "bg-card hover:bg-elevated")}>
            {k.l}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        all.length === 0 ? (
          <EmptyState icon={Dumbbell} title="Nenhuma atividade ainda" description="Os treinos que você concluir no app aparecem aqui. Você também pode registrar outras atividades, como corrida ou futebol."
            action={<Button asChild><Link to="/hoje">Ir para Meu Treino</Link></Button>} />
        ) : (
          <EmptyState icon={Dumbbell} title="Nada neste período" description="Escolha um período maior ou outro tipo de atividade." action={<Button variant="outline" onClick={() => { setDays(null); setKind("todos"); }}>Ver tudo</Button>} />
        )
      ) : (
        groupByMonth(shown).map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h2 className="eyebrow mb-2 text-muted-foreground">{g.label}</h2>
            <ul className="space-y-2">
              {g.items.map((a) => (
                <li key={a.id}>
                  <ActivityRow a={a} onOpen={() => (a.kind === "sessao" ? setViewSession(a.session) : setViewWorkout(a.workout))} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <SessionDetails session={viewSession} onClose={() => setViewSession(null)} onDelete={() => { const a = all.find((x) => x.id === viewSession?.id); if (a) setDeleting(a); }} />
      <WorkoutDetails workout={viewWorkout} onClose={() => setViewWorkout(null)} onEdit={(w) => { setViewWorkout(null); openForm({ kind: "workout", initial: w }); }} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting?.kind === "sessao" ? "Remover treino do histórico?" : "Excluir atividade?"}
        description={deleting ? `"${deleting.name}" será removido e deixará de contar nas estatísticas.` : ""}
        onConfirm={() => void remove()} />
    </div>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Clock; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-card p-3 shadow-card">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="size-3.5" aria-hidden="true" />{label}</p>
      <p className="num mt-1 text-3xl font-bold">{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ActivityRow({ a, onOpen }: { a: Activity; onOpen: () => void }) {
  const d = parseISODate(a.date);
  const wd = d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left shadow-card transition-colors hover:bg-elevated">
      <span className={cn("flex size-12 shrink-0 flex-col items-center justify-center rounded-xl leading-none", a.kind === "sessao" ? "bg-brand text-brand-foreground" : "bg-surface text-brand")}>
        <span className="text-lg font-bold">{d.getDate()}</span>
        <span className="text-[10px] uppercase">{wd}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{a.name}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{fmtMinutes(a.minutes)}</span>
          {a.kind === "sessao" ? (
            <>
              <span className="inline-flex items-center gap-1"><Layers className="size-3.5" />{a.sets} séries</span>
              {a.volume > 0 && <span className="inline-flex items-center gap-1"><Weight className="size-3.5" />{fmtInt(a.volume)} kg</span>}
            </>
          ) : (
            <span className="inline-flex items-center gap-1"><Footprints className="size-3.5" />{a.workout.muscleGroups.length ? a.workout.muscleGroups.map(groupLabel).join(", ") : "Atividade registrada"}</span>
          )}
        </span>
      </span>
      {a.kind === "avulso" && a.workout.status !== "concluido" ? <StatusBadge status={a.workout.status} /> : <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </button>
  );
}

function SessionDetails({ session, onClose, onDelete }: { session: WorkoutSession | null; onClose: () => void; onDelete: () => void }) {
  const exercises = useExercises();
  const byId = new Map((exercises ?? []).map((e) => [e.id, e]));
  const groups = session ? setsByExercise(session) : [];
  const start = session ? new Date(session.startedAt) : null;
  const minutes = session?.endedAt ? Math.max(1, Math.round((new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 60000)) : 0;
  return (
    <Dialog open={!!session} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {session && start && (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="pr-6">{session.name}</DialogTitle>
              <DialogDescription>
                {start.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} · {start.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {fmtMinutes(minutes)}
              </DialogDescription>
            </DialogHeader>
            {groups.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma série registrada.</p> : (
              <ul className="space-y-3">
                {groups.map((g) => (
                  <li key={g.exerciseId} className="rounded-xl bg-surface p-3">
                    <p className="font-semibold leading-snug">{byId.get(g.exerciseId)?.name ?? "Exercício"}</p>
                    <ol className="mt-2 space-y-1 text-sm">
                      {g.logs.map((l) => (
                        <li key={l.id} className="flex items-center gap-3">
                          <span className={cn("flex size-7 items-center justify-center rounded-md text-xs font-bold text-white", l.status === "done" ? "bg-success" : "bg-muted-foreground/50")}>{l.setNumber}ª</span>
                          {l.status === "done" ? <span className="tabular-nums">{l.reps} reps × {l.load} {l.loadUnit}</span> : <span className="text-muted-foreground">Pulada</span>}
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={onDelete}><Trash2 className="size-4" /> Remover do histórico</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
