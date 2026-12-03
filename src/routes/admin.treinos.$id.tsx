import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowUp, Check, CloudCheck, Dumbbell, Loader2, Minus, Plus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button, Chip, ConfirmDialog, EmptyState, LoadingState, SearchInput } from "@/components/common";
import { NativeSelect } from "@/components/forms";
import { ExerciseVisual } from "@/components/exercise-visual";
import { filterExercises } from "@/components/exercise-catalog";
import { routineRepo, useExercises, useRoutines, useStudents } from "@/lib/local/db";
import { addSession, applyDefaultsToAll, makeFromDefaults, moveItem, sessionDefaults, toggleWeekday, validateRoutineExercise } from "@/lib/local/routines";
import { estimateMinutes } from "@/lib/local/session";
import { useAdmin } from "@/components/admin-gate";
import { LOCAL_STUDENT_ID, MUSCLES, MUSCLE_LABEL, REST_OPTIONS, WEEKDAY_SHORT, type Exercise, type Muscle, type Routine, type RoutineExercise, type RoutineSession } from "@/lib/local/models";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/treinos/$id")({
  component: PlanEditor,
});

type Draft = Pick<Routine, "name" | "sessions">;
const letter = (i: number) => String.fromCharCode(65 + i);

function PlanEditor() {
  const { id } = Route.useParams();
  const routines = useRoutines();
  const everyone = useStudents();
  const online = !!useAdmin();
  const students = online ? everyone?.filter((s) => s.id !== LOCAL_STUDENT_ID) : everyone;
  const exercises = useExercises();
  const routine = routines?.find((r) => r.id === id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tab, setTab] = useState(0);
  const [saving, setSaving] = useState<"idle" | "pending" | "saved">("idle");
  const [picking, setPicking] = useState(false);
  const [removingSession, setRemovingSession] = useState<number | null>(null);
  const first = useRef(true);

  // carrega uma vez; depois o editor é a fonte e grava sozinho
  useEffect(() => { if (routine && !draft) setDraft({ name: routine.name, sessions: routine.sessions }); }, [routine, draft]);
  useEffect(() => {
    if (!draft) return;
    if (first.current) { first.current = false; return; }
    setSaving("pending");
    const t = setTimeout(() => { void routineRepo.update(id, { name: draft.name.trim() || "Treino sem nome", sessions: draft.sessions }).then((ok) => setSaving(ok ? "saved" : "idle")); }, 500);
    return () => clearTimeout(t);
  }, [draft, id]);

  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  if (!routines || !students || !exercises) return <LoadingState />;
  if (!routine) return <EmptyState icon={Dumbbell} title="Treino não encontrado" description="Ele pode ter sido excluído." action={<Button asChild><Link to="/admin/treinos">Voltar aos treinos</Link></Button>} />;
  if (!draft) return <LoadingState />;

  const session = draft.sessions[Math.min(tab, draft.sessions.length - 1)]!;
  const si = draft.sessions.indexOf(session);
  const setSession = (fn: (s: RoutineSession) => RoutineSession) => setDraft({ ...draft, sessions: draft.sessions.map((s, i) => (i === si ? fn(s) : s)) });
  const setExercise = (eid: string, patch: Partial<RoutineExercise>) => setSession((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === eid ? { ...e, ...patch } : e)) }));
  const ordered = [...session.exercises].sort((a, b) => a.order - b.order);
  const move = (from: number, to: number) => setSession((s) => ({ ...s, exercises: moveItem(ordered, from, to).map((e, i) => ({ ...e, order: i })) }));
  const add = (ex: Exercise) => {
    if (session.exercises.some((e) => e.exerciseId === ex.id)) { toast.info(`${ex.name} já está no Treino ${letter(si)}.`); return; }
    setSession((s) => ({ ...s, exercises: [...s.exercises, makeFromDefaults(ex.id, s)] }));
    toast.success(`Adicionado ao Treino ${letter(si)}`, { description: ex.name, duration: 1500 });
  };
  const assigned = routine.status === "active" ? routine.studentId ?? LOCAL_STUDENT_ID : "";
  const changeStudent = (sid: string) => {
    if (!sid) void routineRepo.unassign(id);
    else void routineRepo.assign(id, sid, `Treino atribuído a ${students.find((s) => s.id === sid)?.name ?? "aluno"}`);
  };
  const takenBy = (wd: number) => draft.sessions.findIndex((s, i) => i !== si && s.weekdays?.includes(wd));

  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="sr-only">Editar treino: {draft.name || "sem nome"}</h1>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="icon" className="size-11" asChild><Link to="/admin/treinos" aria-label="Voltar aos treinos"><ArrowLeft className="size-5" /></Link></Button>
        <Input aria-label="Nome do treino" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-11 min-w-0 flex-1 border-transparent bg-transparent text-xl font-bold shadow-none focus-visible:border-input md:text-2xl" />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
          {saving === "pending" ? <><Loader2 className="size-3.5 animate-spin" /> Salvando…</> : saving === "saved" ? <><CloudCheck className="size-3.5 text-success" /> Salvo</> : null}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4">
          <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-4 shadow-card">
            <label htmlFor="plan-student" className="text-sm font-semibold">Aluno</label>
            <NativeSelect id="plan-student" value={assigned} onChange={(e) => changeStudent(e.target.value)} className="h-11 min-w-0 flex-1 sm:max-w-xs">
              <option value="">Sem aluno (rascunho)</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.name}{s.id === LOCAL_STUDENT_ID ? " (este aparelho)" : ""}</option>)}
            </NativeSelect>
            <span className="basis-full text-xs text-muted-foreground sm:basis-auto">{assigned ? "O aluno já vê este treino no app." : "Escolha um aluno para ele receber o treino."}</span>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <div className="contents" role="tablist" aria-label="Treinos da sequência">
            {draft.sessions.map((s, i) => (
              <button key={s.id} type="button" role="tab" aria-selected={i === si} onClick={() => setTab(i)}
                className={cn("flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold shadow-card", i === si ? "bg-brand text-brand-foreground" : "bg-card hover:bg-elevated")}>
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs", i === si ? "bg-white text-brand" : "bg-surface text-brand")}>{letter(i)}</span>
                {s.exercises.length}
              </button>
            ))}
            </div>
            <Button variant="outline" className="min-h-11 rounded-full" onClick={() => { setDraft(addSession({ ...routine, ...draft })); setTab(draft.sessions.length); }}><Plus className="size-4" /> Treino {letter(draft.sessions.length)}</Button>
          </div>

          <section className="space-y-4 rounded-2xl bg-card p-4 shadow-card" aria-label={`Treino ${letter(si)}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Input aria-label={`Nome do treino ${letter(si)}`} value={session.name} onChange={(e) => setSession((s) => ({ ...s, name: e.target.value }))} className="h-11 max-w-sm flex-1 font-semibold" />
              <span className="text-sm text-muted-foreground">{session.exercises.length} exercício{session.exercises.length === 1 ? "" : "s"} · ~{estimateMinutes(session.exercises)} min</span>
              {draft.sessions.length > 1 && <Button variant="ghost" className="ml-auto min-h-11 text-destructive hover:text-destructive" onClick={() => setRemovingSession(si)}><Trash2 className="size-4" /> Remover treino {letter(si)}</Button>}
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold">Dias da semana</p>
              <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={`Dias do treino ${letter(si)}`}>
                {WEEKDAY_SHORT.map((d, wd) => {
                  const on = session.weekdays?.includes(wd);
                  const other = takenBy(wd);
                  return (
                    <button key={d} type="button" aria-pressed={!!on} onClick={() => setDraft({ ...draft, ...toggleWeekday({ ...routine, ...draft }, si, wd) })}
                      aria-label={`${d}${other >= 0 && !on ? ` (hoje no treino ${letter(other)})` : ""}`}
                      className={cn("relative flex min-h-12 flex-col items-center justify-center rounded-xl border text-sm font-semibold", on ? "border-brand bg-brand text-brand-foreground" : "bg-background hover:bg-elevated")}>
                      {d}
                      {other >= 0 && !on && <span className="text-[10px] font-medium text-muted-foreground">{letter(other)}</span>}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Cada dia tem um treino só. Marcar um dia de outro treino passa o dia para este.</p>
            </div>

            <SessionSettings session={session} letter={letter(si)} onChange={(patch) => setSession((s) => ({ ...s, ...patch }))}
              onApplyAll={() => { setSession(applyDefaultsToAll); toast.success(`Padrão aplicado aos exercícios do Treino ${letter(si)}`); }} />

            <Button className="min-h-11 w-full lg:hidden" variant="outline" onClick={() => setPicking(true)}><Plus className="size-4" /> Adicionar exercício</Button>

            {ordered.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum exercício no Treino {letter(si)}. <span className="hidden lg:inline">Escolha na biblioteca ao lado.</span></p>
            ) : (
              <ol className="space-y-3">
                {ordered.map((e, idx) => (
                  <ExerciseRow key={e.id} e={e} idx={idx} total={ordered.length} ex={byId.get(e.exerciseId)}
                    onChange={(p) => setExercise(e.id, p)} onMove={(to) => move(idx, to)}
                    onRemove={() => setSession((s) => ({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id).sort((a, b) => a.order - b.order).map((x, i) => ({ ...x, order: i })) }))} />
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-2xl bg-card p-4 shadow-card">
            <p className="mb-3 text-sm font-semibold">Biblioteca · adicionar ao Treino {letter(si)}</p>
            <Picker exercises={exercises} inSession={new Set(session.exercises.map((e) => e.exerciseId))} onAdd={add} />
          </div>
        </aside>
      </div>

      <Sheet open={picking} onOpenChange={setPicking}>
        <SheetContent side="bottom" className="h-[88vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader className="text-left">
            <SheetTitle>Adicionar ao Treino {letter(si)}</SheetTitle>
            <SheetDescription>Toque para adicionar. Pode escolher vários.</SheetDescription>
          </SheetHeader>
          <div className="mt-3"><Picker exercises={exercises} inSession={new Set(session.exercises.map((e) => e.exerciseId))} onAdd={add} /></div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog open={removingSession !== null} onOpenChange={(o) => !o && setRemovingSession(null)} title={`Remover treino ${removingSession !== null ? letter(removingSession) : ""}?`}
        description="Os exercícios e dias dele serão removidos deste plano. Os treinos seguintes mudam de letra."
        confirmLabel="Remover" onConfirm={() => {
          if (removingSession === null) return;
          setDraft({ ...draft, sessions: draft.sessions.filter((_, i) => i !== removingSession).map((s, i) => (/^Treino [A-Z]$/.test(s.name) ? { ...s, name: `Treino ${letter(i)}` } : s)) });
          setTab(Math.max(0, removingSession - 1)); setRemovingSession(null);
        }} />
    </div>
  );
}

function ExerciseRow({ e, idx, total, ex, onChange, onMove, onRemove }: {
  e: RoutineExercise; idx: number; total: number; ex?: Exercise; onChange: (p: Partial<RoutineExercise>) => void; onMove: (to: number) => void; onRemove: () => void;
}) {
  const err = validateRoutineExercise(e);
  const name = ex?.name ?? "Exercício";
  return (
    <li className="rounded-2xl border bg-background p-3" aria-label={name}>
      <div className="flex items-start gap-3">
        <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-brand-foreground sm:flex">{idx + 1}</span>
        <span className="relative w-14 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-border sm:w-16">{ex ? <ExerciseVisual exercise={ex} size="md" /> : null}<span className="absolute left-0 top-0 flex size-5 items-center justify-center rounded-br-lg bg-brand text-[11px] font-bold text-brand-foreground sm:hidden">{idx + 1}</span></span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-semibold leading-snug">{name}</p>
          <p className="text-xs text-muted-foreground">{ex?.muscleGroups.map((m) => MUSCLE_LABEL[m]).join(", ")}</p>
        </div>
        <div className="-my-1 ml-auto flex shrink-0">
          <Button variant="ghost" size="icon" className="size-10" disabled={idx === 0} onClick={() => onMove(idx - 1)} aria-label={`Subir ${name}`}><ArrowUp className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-10" disabled={idx === total - 1} onClick={() => onMove(idx + 1)} aria-label={`Descer ${name}`}><ArrowDown className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-10 text-destructive hover:text-destructive" onClick={onRemove} aria-label={`Remover ${name}`}><X className="size-4" /></Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="Séries"><Stepper label={`Séries de ${name}`} value={e.targetSets} min={1} max={20} onChange={(v) => onChange({ targetSets: v })} /></Field>
        <Field label="Repetições">
          <div className="flex items-center gap-1.5">
            <Stepper label={`Repetições mínimas de ${name}`} value={e.repMin} min={1} max={100} onChange={(v) => onChange({ repMin: v })} />
            <span className="text-xs text-muted-foreground">a</span>
            <Stepper label={`Repetições máximas de ${name}`} value={e.repMax} min={1} max={100} onChange={(v) => onChange({ repMax: v })} />
          </div>
        </Field>
        <Field label="Descanso entre séries" className="w-full sm:w-auto sm:min-w-64 sm:flex-1">
          <RestPicker label={`Descanso de ${name}`} value={e.restSeconds} onChange={(r) => onChange({ restSeconds: r })} />
        </Field>
      </div>
      <Input value={e.note ?? ""} onChange={(v) => onChange({ note: v.target.value || undefined })} placeholder="Observação para o aluno (opcional). Ex.: cadência 3-1-1" aria-label={`Observação de ${name}`} className="mt-3 h-11" />
      {err && <p className="mt-2 text-xs text-destructive" role="alert">{err}</p>}
    </li>
  );
}

/** Padrão do treino: vale para os exercícios novos; "Aplicar a todos" atualiza os que já estão nele. */
function SessionSettings({ session, letter: l, onChange, onApplyAll }: {
  session: RoutineSession; letter: string; onChange: (p: Partial<RoutineSession>) => void; onApplyAll: () => void;
}) {
  const d = sessionDefaults(session);
  const setD = (p: Partial<typeof d>) => onChange({ defaults: { ...d, ...p } });
  return (
    <div className="rounded-2xl border bg-surface/60 p-3" role="group" aria-label={`Configuração do treino ${l}`}>
      <p className="flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal className="size-4 text-brand" /> Séries, repetições e descanso</p>
      <p className="mb-3 text-xs text-muted-foreground">Padrão do Treino {l} para os exercícios que você adicionar. Cada exercício ainda pode ser ajustado.</p>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="Séries"><Stepper label={`Séries padrão do treino ${l}`} value={d.targetSets} min={1} max={20} onChange={(v) => setD({ targetSets: v })} /></Field>
        <Field label="Repetições">
          <div className="flex items-center gap-1.5">
            <Stepper label={`Repetições mínimas padrão do treino ${l}`} value={d.repMin} min={1} max={100} onChange={(v) => setD({ repMin: v })} />
            <span className="text-xs text-muted-foreground">a</span>
            <Stepper label={`Repetições máximas padrão do treino ${l}`} value={d.repMax} min={1} max={100} onChange={(v) => setD({ repMax: v })} />
          </div>
        </Field>
        <Field label="Descanso entre séries" className="w-full sm:w-auto sm:min-w-64 sm:flex-1">
          <RestPicker label={`Descanso entre séries padrão do treino ${l}`} value={d.restSeconds} onChange={(r) => setD({ restSeconds: r })} />
        </Field>
        <Field label="Descanso entre exercícios" className="w-full sm:w-auto sm:min-w-64 sm:flex-1">
          <RestPicker<number | undefined> allowNone label={`Descanso entre exercícios do treino ${l}`} value={session.restBetweenExercises} onChange={(r) => onChange({ restBetweenExercises: r })} />
        </Field>
      </div>
      {session.restBetweenExercises === undefined && <p className="mt-1.5 text-xs text-muted-foreground">Sem tempo escolhido, o aluno passa direto para o próximo exercício, sem descanso.</p>}
      {d.repMin > d.repMax && <p className="mt-2 text-xs text-destructive" role="alert">Repetição mínima não pode passar da máxima.</p>}
      <Button variant="outline" className="mt-3 min-h-11 w-full sm:w-auto" disabled={session.exercises.length === 0} onClick={onApplyAll}>
        <Check className="size-4" /> Aplicar a todos os exercícios do Treino {l}
      </Button>
    </div>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return <div className={cn("text-xs font-medium text-muted-foreground", className)}><span className="mb-1 block">{label}</span>{children}</div>;
}

/** Número com botões − e + (fácil no celular); também aceita digitar. */
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.trunc(v) || min));
  return (
    <div className="flex h-11 items-center overflow-hidden rounded-xl border border-input bg-card text-foreground">
      <button type="button" aria-label={`Diminuir ${label.charAt(0).toLowerCase()}${label.slice(1)}`} disabled={value <= min} onClick={() => onChange(clamp(value - 1))}
        className="flex h-full w-9 items-center justify-center text-brand hover:bg-surface disabled:opacity-30"><Minus className="size-4" /></button>
      <input type="number" inputMode="numeric" min={min} max={max} value={value} aria-label={label} onFocus={(ev) => ev.target.select()}
        onChange={(ev) => ev.target.value !== "" && onChange(clamp(Number(ev.target.value)))}
        className="h-full w-10 min-w-0 bg-transparent text-center text-base font-semibold [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none" />
      <button type="button" aria-label={`Aumentar ${label.charAt(0).toLowerCase()}${label.slice(1)}`} disabled={value >= max} onClick={() => onChange(clamp(value + 1))}
        className="flex h-full w-9 items-center justify-center text-brand hover:bg-surface disabled:opacity-30"><Plus className="size-4" /></button>
    </div>
  );
}

/** Escolha do descanso. Com `allowNone`, a primeira opção é "Nenhum" (sem descanso). */
function RestPicker<T extends number | undefined>({ label, value, onChange, allowNone }: { label: string; value: number | undefined; onChange: (r: T) => void; allowNone?: boolean }) {
  const options: (number | undefined)[] = allowNone ? [undefined, ...REST_OPTIONS] : [...REST_OPTIONS];
  return (
    <div className={cn("grid gap-1 rounded-xl bg-surface p-1", allowNone ? "grid-cols-5" : "grid-cols-4")} role="radiogroup" aria-label={label}>
      {options.map((r) => (
        <button key={r ?? "none"} type="button" role="radio" aria-checked={value === r} onClick={() => onChange(r as T)}
          className={cn("flex h-9 items-center justify-center gap-1 rounded-lg text-sm font-semibold", value === r ? "bg-brand text-brand-foreground shadow-sm" : "text-foreground hover:bg-card")}>
          {value === r && <Check className="size-3.5 shrink-0" />}{r === undefined ? "Nenhum" : `${r}s`}
        </button>
      ))}
    </div>
  );
}

function Picker({ exercises, inSession, onAdd }: { exercises: Exercise[]; inSession: Set<string>; onAdd: (e: Exercise) => void }) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [limit, setLimit] = useState(30);
  useEffect(() => setLimit(30), [q, muscle]);
  const list = useMemo(() => filterExercises(exercises, q, muscle, null, false), [exercises, q, muscle]);
  return (
    <div className="space-y-3">
      <SearchInput value={q} onChange={setQ} placeholder="Buscar exercício…" label="Buscar exercício na biblioteca" />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por grupo muscular">
        <Chip active={!muscle} onClick={() => setMuscle(null)}>Todos</Chip>
        {MUSCLES.map((m) => <Chip key={m} active={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{MUSCLE_LABEL[m]}</Chip>)}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Search className="size-3.5" /> {list.length} exercícios</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
        {list.slice(0, limit).map((e) => {
          const added = inSession.has(e.id);
          return (
            <li key={e.id}>
              <button type="button" onClick={() => onAdd(e)} aria-label={added ? `${e.name} (já adicionado)` : `Adicionar ${e.name}`}
                className={cn("relative block w-full overflow-hidden rounded-xl bg-background text-left ring-1 ring-border transition hover:ring-brand", added && "ring-2 ring-success")}>
                <span className="block bg-white p-1"><ExerciseVisual exercise={e} size="md" /></span>
                <span className="block px-2 py-1.5"><span className="line-clamp-2 min-h-[2rem] text-xs font-medium leading-4">{e.name}</span></span>
                <span className={cn("absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-full text-white shadow", added ? "bg-success" : "bg-brand")}>{added ? <Check className="size-4" /> : <Plus className="size-4" />}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {list.length > limit && <Button variant="outline" className="min-h-11 w-full" onClick={() => setLimit(limit + 30)}>Mostrar mais</Button>}
    </div>
  );
}
