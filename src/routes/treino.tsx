import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, CheckCheck, CircleCheck, Dumbbell, Layers, MoreVertical, PersonStanding, Play, Repeat, RotateCcw, Timer } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button, ConfirmDialog, EmptyState, LoadingState } from "@/components/common";
import { ExerciseBrowser } from "@/components/exercise-catalog";
import { ExerciseVisual } from "@/components/exercise-visual";
import { sessionRepo, useActiveSession, useExercises, usePrefs, useStudentExercises } from "@/lib/local/db";
import { currentExercise, exerciseDone, finishAllSets, formatClock, loadsSummary, logSet, nextPendingSet, repRange, resetExercise, restAfterSet, skipExercise } from "@/lib/local/session";
import { MUSCLE_LABEL, type Exercise, type WorkoutSession } from "@/lib/local/models";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/treino")({
  head: () => ({
    meta: [
      { title: "Treino em andamento — Coach Osmar" },
      { name: "description", content: "Registre a carga série a série com cronômetro de descanso." },
      { property: "og:title", content: "Treino em andamento — Coach Osmar" },
      { property: "og:description", content: "Registro série a série com cronômetro de descanso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LiveWorkout,
});

type PlanItem = NonNullable<WorkoutSession["plan"]>[number];
type Rest = { end: number; total: number; between?: boolean };

function LiveWorkout() {
  const session = useActiveSession();
  const exercises = useExercises();
  const mine = useStudentExercises();
  const prefs = usePrefs();
  const navigate = useNavigate();
  const [rest, setRest] = useState<Rest | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [openId, setOpenId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Exercise | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirm, setConfirm] = useState<"finish" | "cancel" | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const restLeft = rest ? Math.max(0, Math.ceil((rest.end - now) / 1000)) : 0;
  useEffect(() => {
    if (rest && restLeft <= 0) { setRest(null); navigator.vibrate?.([200, 100, 200]); }
  }, [rest, restLeft]);

  if (session === undefined || !exercises || !mine || !prefs) return <LoadingState />;
  if (!session) return <EmptyState icon={Timer} title="Nenhum treino em andamento" description="Comece um treino pela tela Meu Treino." action={<Button asChild><Link to="/hoje">Ir para Meu Treino</Link></Button>} />;

  const unit = prefs.loadUnit;
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const plan = session.plan ?? [];
  const save = (s: WorkoutSession) => void sessionRepo.save(s);
  const elapsed = Math.floor((now - new Date(session.startedAt).getTime()) / 1000);
  // openId = exercício que o aluno abriu tocando no card (pode ser um já concluído, para revisar ou reiniciar)
  const active = openId && plan.some((p) => p.exerciseId === openId) ? openId : currentExercise(session);
  const allDone = plan.length > 0 && plan.every((p) => exerciseDone(session, p));
  const startRest = (sec: number, between = false) => { if (!sec) return; const t = Date.now(); setNow(t); setRest({ end: t + sec * 1000, total: sec, between }); };
  const end = async (status: "completed" | "cancelled") => {
    if (await sessionRepo.save({ ...session, status, endedAt: new Date().toISOString() }, status === "completed" ? "Treino concluído" : "Treino cancelado")) void navigate({ to: "/hoje" });
  };

  return (
    <div className="-mx-4 -mt-5 pb-28 page-enter">
      <div className="hero flex items-center gap-2 px-2 pb-6 pt-2">
        <Button variant="ghost" size="icon" className="size-11 text-brand-foreground hover:bg-white/10 hover:text-brand-foreground" asChild>
          <Link to="/hoje" aria-label="Voltar para Meu Treino"><ArrowLeft className="size-5" /></Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{session.name}</h1>
          <p className="text-xs text-brand-foreground/75">Em andamento · <span className="tabular-nums">{formatClock(elapsed)}</span></p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-11 text-brand-foreground hover:bg-white/10 hover:text-brand-foreground" aria-label="Opções do treino"><MoreVertical className="size-5" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setPicking(true)}>Adicionar exercício</DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm("cancel")}>Cancelar treino</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="-mt-2 space-y-3 rounded-t-2xl bg-background px-3 pt-4">
        {plan.length === 0 && <p className="rounded-xl bg-card p-4 text-sm text-muted-foreground shadow-card">Adicione exercícios pelo menu ⋮ para começar.</p>}
        {plan.map((p) => {
          const ex = byId.get(p.exerciseId);
          const done = exerciseDone(session, p);
          return p.exerciseId === active ? (
            <ActiveExercise key={p.exerciseId} p={p} ex={ex} session={session} unit={unit} onPreview={() => ex && setPreview(ex)}
              onSave={(s) => { save(s); if (exerciseDone(s, p)) setOpenId(null); }} onRest={(s) => startRest(restAfterSet(s, p), exerciseDone(s, p) && (s.plan ?? []).some((x) => !exerciseDone(s, x)))}
              onReset={() => { setRest(null); setOpenId(p.exerciseId); save(resetExercise(session, p.exerciseId)); }}
              onClose={openId === p.exerciseId && exerciseDone(session, p) ? () => setOpenId(null) : undefined}
              onSkip={() => save(skipExercise(session, p.exerciseId, unit))}
              onAddSet={() => save({ ...session, plan: plan.map((x) => (x.exerciseId === p.exerciseId ? { ...x, targetSets: x.targetSets + 1 } : x)) })} />
          ) : (
            <ExerciseSummary key={p.exerciseId} p={p} ex={ex} session={session} done={done} onOpen={() => setOpenId(p.exerciseId)} onPreview={() => ex && setPreview(ex)} />
          );
        })}

        <Button size="lg" variant={allDone ? "default" : "outline"} className="min-h-12 w-full" onClick={() => setConfirm("finish")}><Check className="size-4" /> Concluir treino</Button>
      </div>

      {rest && <RestSheet left={restLeft} total={rest.total} between={!!rest.between} onAdd={() => setRest({ ...rest, end: rest.end + 15000, total: rest.total + 15 })} onSkip={() => setRest(null)} />}

      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{preview?.name}</DialogTitle><DialogDescription>{preview?.muscleGroups.map((m) => MUSCLE_LABEL[m]).join(", ")}</DialogDescription></DialogHeader>
          {preview && <div className="rounded-xl bg-white p-2"><ExerciseVisual exercise={preview} size="lg" /></div>}
          {preview?.instructions.length ? <ol className="list-decimal space-y-1 pl-5 text-sm">{preview.instructions.map((i) => <li key={i}>{i}</li>)}</ol> : null}
          {preview?.caution && <p className="text-sm text-muted-foreground">{preview.caution}</p>}
        </DialogContent>
      </Dialog>

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Adicionar exercício</DialogTitle><DialogDescription>Entra no fim do treino de hoje.</DialogDescription></DialogHeader>
          <ExerciseBrowser exercises={mine} actionLabel="Adicionar" onSelect={(e) => {
            if (!plan.some((p) => p.exerciseId === e.id)) save({ ...session, plan: [...plan, { exerciseId: e.id, targetSets: 3, repMin: 8, repMax: 12, restSeconds: prefs.defaultRestSeconds }] });
            setPicking(false);
          }} />
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "finish" ? "Concluir treino?" : "Cancelar treino?"}
        description={confirm === "finish" ? (allDone ? "As séries registradas serão salvas no seu histórico." : "Ainda há séries sem registro. Elas não contarão no histórico.") : "O treino não contará no seu progresso."}
        confirmLabel={confirm === "finish" ? "Concluir" : "Cancelar treino"} destructive={confirm === "cancel"}
        onConfirm={() => void end(confirm === "finish" ? "completed" : "cancelled")} />
    </div>
  );
}

function Thumb({ ex, onClick }: { ex?: Exercise; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={ex ? `Ver demonstração: ${ex.name}` : "Ver demonstração"} className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-border">
      {ex ? <ExerciseVisual exercise={ex} /> : <Dumbbell className="size-6 text-muted-foreground" />}
      <span className="absolute bottom-1 right-1 flex size-5 items-center justify-center rounded-full bg-brand/80 text-white" aria-hidden="true"><Play className="size-3 fill-current" /></span>
    </button>
  );
}

const muscleOf = (ex?: Exercise) => (ex?.muscleGroups[0] ? MUSCLE_LABEL[ex.muscleGroups[0]] : "—");

function ExerciseSummary({ p, ex, session, done, onOpen, onPreview }: { p: PlanItem; ex?: Exercise; session: WorkoutSession; done: boolean; onOpen: () => void; onPreview: () => void }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl bg-card p-3 shadow-card", done && "opacity-80")}>
      <Thumb ex={ex} onClick={onPreview} />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" aria-label={done ? `Abrir ${ex?.name ?? "exercício"}, concluído` : `Abrir ${ex?.name ?? "exercício"}`}>
        <p className="line-clamp-2 font-semibold leading-snug">{ex?.name ?? "Exercício"}</p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><PersonStanding className="size-3.5" />{muscleOf(ex)}</span>
          <span className="inline-flex items-center gap-1"><Layers className="size-3.5" />{p.targetSets}</span>
          <span className="inline-flex items-center gap-1"><Repeat className="size-3.5" />{repRange(p)}</span>
          <span className="inline-flex items-center gap-1"><Dumbbell className="size-3.5" />{loadsSummary(session, p)} (kg)</span>
          <span className="inline-flex items-center gap-1"><Timer className="size-3.5" />{p.restSeconds}seg</span>
        </p>
      </button>
      {done && <CircleCheck className="size-6 shrink-0 fill-success text-white" aria-label="Concluído" />}
    </div>
  );
}

function ActiveExercise({ p, ex, session, unit, onSave, onRest, onSkip, onAddSet, onPreview, onReset, onClose }: {
  p: PlanItem; ex?: Exercise; session: WorkoutSession; unit: WorkoutSession["setLogs"][number]["loadUnit"];
  onSave: (s: WorkoutSession) => void; onRest: (s: WorkoutSession) => void; onSkip: () => void; onAddSet: () => void; onPreview: () => void;
  onReset: () => void; onClose?: (() => void) | undefined;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const logs = session.setLogs.filter((l) => l.exerciseId === p.exerciseId);
  const [loads, setLoads] = useState<Record<number, string>>({});
  const loadOf = (n: number) => loads[n] ?? String(logs.find((l) => l.setNumber === n)?.load ?? logs.find((l) => l.setNumber === n - 1)?.load ?? "");
  const pending = nextPendingSet(session, p);
  const num = (n: number) => Number(loadOf(n).replace(",", ".")) || 0;
  const doSet = (n: number) => { const next = logSet(session, p.exerciseId, n, p.repMax, num(n), unit); onSave(next); onRest(next); };
  const reset = () => {
    // mantém as cargas já usadas preenchidas para refazer o exercício
    const kept: Record<number, string> = {};
    for (const l of logs) if (l.status === "done" && l.load) kept[l.setNumber] = String(l.load);
    setLoads({ ...kept, ...loads });
    onReset();
  };
  const doAll = () => {
    const all: Record<number, number> = {};
    for (let n = 1; n <= p.targetSets; n++) all[n] = num(n);
    onSave(finishAllSets(session, p, all, unit));
  };

  return (
    <section aria-label={ex?.name ?? "Exercício atual"} className="rounded-2xl bg-card p-3 shadow-card ring-2 ring-brand/15">
      <div className="flex items-start gap-3">
        <Thumb ex={ex} onClick={onPreview} />
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 font-semibold leading-snug">{ex?.name ?? "Exercício"}</h2>
          <p className="mt-1 flex gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><PersonStanding className="size-3.5" />{muscleOf(ex)}</span>
            <span className="inline-flex items-center gap-1"><Timer className="size-3.5" />{p.restSeconds}seg</span>
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-10 shrink-0" aria-label={`Opções de ${ex?.name ?? "exercício"}`}><MoreVertical className="size-5" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onAddSet}>Adicionar série</DropdownMenuItem>
            {pending !== null && <DropdownMenuItem onSelect={onSkip}>Pular exercício</DropdownMenuItem>}
            {logs.length > 0 && <DropdownMenuItem onSelect={() => setConfirmReset(true)}>Reiniciar exercício</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {p.note && <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm">Obs.: {p.note}</p>}

      <div className="mt-3 grid grid-cols-[3rem_1fr_auto_6rem_2.5rem] items-center gap-x-2 px-1 pb-1 text-xs text-muted-foreground">
        <span>Série</span><span>Repetições</span><span /><span className="text-center">Carga ({unit})</span><span className="text-center">Estado</span>
      </div>
      <ol className="space-y-2">
        {Array.from({ length: p.targetSets }, (_, i) => i + 1).map((n) => {
          const log = logs.find((l) => l.setNumber === n);
          const done = log?.status === "done";
          const skipped = log?.status === "skipped";
          return (
            <li key={n} className={cn("grid grid-cols-[3rem_1fr_auto_6rem_2.5rem] items-center gap-x-2 rounded-xl", skipped && "opacity-50")}>
              <span className={cn("flex h-12 items-center justify-center rounded-lg text-base font-bold text-white", done ? "bg-success" : n === pending ? "bg-brand" : "bg-brand/70")}>{n}ª</span>
              <span className="num text-2xl font-bold">{repRange(p)}</span>
              <span className="text-lg text-muted-foreground" aria-hidden="true">×</span>
              <input aria-label={`Carga série ${n} (${unit})`} inputMode="decimal" placeholder="0" value={loadOf(n)} disabled={!!log}
                onChange={(e) => setLoads({ ...loads, [n]: e.target.value.replace(/[^\d.,]/g, "") })}
                className="h-12 w-full rounded-lg border border-input bg-background text-center text-lg font-semibold tabular-nums outline-none focus:border-brand disabled:bg-surface" />
              <button type="button" disabled={!!log} onClick={() => doSet(n)} aria-label={done ? `Série ${n} concluída` : `Concluir série ${n}`}
                className={cn("mx-auto flex size-8 items-center justify-center rounded-full border-2", done ? "border-success bg-success text-white" : "border-input")}>
                {done && <Check className="size-4" strokeWidth={3} />}
              </button>
            </li>
          );
        })}
      </ol>

      {pending !== null && (
        <div className="mt-3 flex gap-2">
          <Button className="h-12 flex-1 bg-brand text-base hover:bg-brand/90" onClick={() => doSet(pending)}>Finalizar série {pending}</Button>
          <Button className="size-12 bg-brand shadow-[inset_0_1px_0_rgb(255_255_255/14%),0_8px_18px_-10px_rgb(19_18_88/85%)] hover:bg-brand/90" onClick={doAll} aria-label="Finalizar todas as séries"><CheckCheck className="size-5" /></Button>
        </div>
      )}
      {pending === null && (
        <div className="mt-3 flex gap-2">
          <Button variant="outline" className="h-12 flex-1 border-brand text-brand hover:bg-brand/5 hover:text-brand" onClick={() => setConfirmReset(true)}><RotateCcw className="size-4" /> Reiniciar exercício</Button>
          {onClose && <Button variant="outline" className="h-12" onClick={onClose}>Fechar</Button>}
        </div>
      )}
      <ConfirmDialog open={confirmReset} onOpenChange={setConfirmReset} title="Reiniciar exercício?"
        description="As séries registradas deste exercício serão apagadas para você fazer de novo. As cargas ficam preenchidas."
        confirmLabel="Reiniciar" destructive={false} onConfirm={() => { setConfirmReset(false); reset(); }} />
    </section>
  );
}

function RestSheet({ left, total, between, onAdd, onSkip }: { left: number; total: number; between: boolean; onAdd: () => void; onSkip: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" role="dialog" aria-label="Descanso">
      <div className="mx-auto w-full max-w-xl rounded-t-3xl bg-card px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl">
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-border" aria-hidden="true" />
        <p className="text-center text-xl font-semibold">{between ? "Descanso até o próximo exercício" : "Descanso"}</p>
        <p role="timer" aria-live="polite" className="num my-4 text-center text-8xl font-bold text-brand">{left}</p>
        <div className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
          <div className="h-full rounded-full bg-brand transition-[width] duration-1000 ease-linear" style={{ width: `${total ? (left / total) * 100 : 0}%` }} />
        </div>
        <div className="mt-6 flex gap-2">
          <Button variant="outline" className="h-12 w-24" onClick={onAdd}>+15s</Button>
          <Button variant="outline" className="h-12 flex-1 border-brand text-brand hover:bg-brand/5 hover:text-brand" onClick={onSkip}>Pular descanso</Button>
        </div>
      </div>
    </div>
  );
}
