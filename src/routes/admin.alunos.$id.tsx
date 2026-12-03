import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, ChevronRight, Dumbbell, WifiOff } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button, EmptyState, LoadingState, Panel, SectionTitle } from "@/components/common";
import { useAdmin } from "@/components/admin-gate";
import { fmtMinutes, SessionSets, sessionMinutes, sessionWhen } from "@/components/session-details";
import { loadStudentProgress, type StudentProgress } from "@/lib/account";
import { formatDate } from "@/lib/format";
import { useExercises, useRoutines, useStudents } from "@/lib/local/db";
import { exerciseEvolution, sessionLetter, studentSummary, type Evolution } from "@/lib/local/progress";
import type { WorkoutSession } from "@/lib/local/models";
import { MEASUREMENT_FIELDS } from "@/lib/types";

// O personal acompanha o aluno. Só leitura: os registros são do aluno.
export const Route = createFileRoute("/admin/alunos/$id")({ component: StudentProgressPage });

function StudentProgressPage() {
  const { id } = Route.useParams();
  const admin = useAdmin();
  const student = useStudents()?.find((s) => s.id === id);
  const [data, setData] = useState<StudentProgress | null | "error">(null);
  const load = useCallback(() => { setData(null); loadStudentProgress(id).then(setData, () => setData("error")); }, [id]);
  useEffect(() => { if (admin) load(); }, [!!admin, load]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2 min-h-11 text-muted-foreground"><Link to="/admin"><ArrowLeft className="size-4" /> Alunos</Link></Button>
        <h1 className="break-words text-4xl font-bold tracking-tight">{student?.name ?? "Aluno"}</h1>
        <p className="text-sm text-muted-foreground">Acompanhamento: o que o aluno registrou no app.</p>
      </div>
      {!admin ? <EmptyState icon={Dumbbell} title="Acompanhamento" description="Disponível quando o login estiver ligado." />
        : data === "error" ? <EmptyState icon={WifiOff} title="Não foi possível carregar" description="Confira sua internet." action={<Button onClick={load}>Tentar de novo</Button>} />
        : !data ? <LoadingState /> : <Progress data={data} />}
    </div>
  );
}

function Progress({ data }: { data: StudentProgress }) {
  const routines = useRoutines() ?? [];
  const exercises = new Map((useExercises() ?? []).map((e) => [e.id, e.name]));
  const [open, setOpen] = useState<WorkoutSession | null>(null);
  const [limit, setLimit] = useState(10);
  const s = studentSummary(data.sessions);
  const list = data.sessions.filter((x) => x.status === "completed").sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const evolution = exerciseEvolution(data.sessions);
  const [picked, setPicked] = useState("");
  const chosen = evolution.find((e) => e.exerciseId === picked) ?? evolution[0];
  const measures = [...data.measurements].sort((a, b) => b.date.localeCompare(a.date));
  const ago = s.daysAway === null ? "Nunca" : s.daysAway === 0 ? "Hoje" : s.daysAway === 1 ? "Ontem" : `Há ${s.daysAway} dias`;

  return (
    <>
      {s.daysAway === null ? <Alert>Este aluno ainda não fez nenhum treino.</Alert> : s.daysAway >= 7 && <Alert>Está há {s.daysAway} dias sem treinar.</Alert>}
      <section aria-label="Resumo" className="grid grid-cols-3 gap-2">
        {[["Último treino", ago], ["Na semana", String(s.week)], ["No mês", String(s.month)]].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-card p-3 text-center shadow-card"><p className="num text-xl font-bold sm:text-2xl">{v}</p><p className="text-xs text-muted-foreground">{k}</p></div>
        ))}
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <section aria-label="Treinos feitos">
          <SectionTitle>Treinos feitos</SectionTitle>
          {list.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum treino concluído.</p> : (
            <ul className="space-y-2">
              {list.slice(0, limit).map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setOpen(x)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card p-3 text-left shadow-card hover:bg-elevated">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-lg font-bold text-brand">{sessionLetter(x, routines) ?? "–"}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.name}</span><span className="text-xs text-muted-foreground">{formatDate(isoDay(x.startedAt))} · {fmtMinutes(sessionMinutes(x))}</span></span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {list.length > limit && <Button variant="outline" className="mt-2 min-h-11 w-full" onClick={() => setLimit(limit + 20)}>Mostrar mais</Button>}
        </section>
        <div className="space-y-5">
          <Panel>
            <SectionTitle>Evolução da carga</SectionTitle>
            {chosen ? (
              <div className="space-y-3">
                <select aria-label="Exercício" value={chosen.exerciseId} onChange={(e) => setPicked(e.target.value)} className="h-12 w-full rounded-xl border bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {evolution.map((e) => <option key={e.exerciseId} value={e.exerciseId}>{exercises.get(e.exerciseId) ?? "Exercício"}</option>)}
                </select>
                <EvolutionChart e={chosen} />
              </div>
            ) : <p className="text-sm text-muted-foreground">Aparece depois do primeiro treino.</p>}
          </Panel>
          <Panel>
            <SectionTitle>Peso e medidas</SectionTitle>
            {measures.length === 0 ? <p className="text-sm text-muted-foreground">O aluno ainda não registrou.</p> : (
              <ul className="divide-y">
                {measures.slice(0, 8).map((m) => (
                  <li key={m.id} className="py-2 text-sm"><span className="font-medium">{formatDate(m.date)}</span> <span className="text-muted-foreground">{MEASUREMENT_FIELDS.filter((f) => m[f.key]).map((f) => `${f.label} ${String(m[f.key]).replace(".", ",")} ${f.unit}`).join(" · ")}</span></li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {open && <><DialogHeader className="text-left"><DialogTitle className="pr-6">{open.name}</DialogTitle><DialogDescription>{sessionWhen(open)}</DialogDescription></DialogHeader><SessionSets session={open} /></>}
        </DialogContent>
      </Dialog>
    </>
  );
}

const isoDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const Alert = ({ children }: { children: React.ReactNode }) => <p role="status" className="flex items-center gap-2 rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm font-medium"><AlertTriangle className="size-4 shrink-0" aria-hidden="true" /><span>{children}</span></p>;

/** Linha simples: maior carga de cada treino. Mostra o valor do primeiro e do último. */
function EvolutionChart({ e }: { e: Evolution }) {
  const pts = e.points.slice(-20);
  const fmt = (v: number) => `${String(v).replace(".", ",")} ${e.unit}`;
  const first = pts[0]!, last = pts[pts.length - 1]!;
  const W = 320, H = 130, P = 14;
  const hi = Math.max(...pts.map((p) => p.value)), lo = Math.min(...pts.map((p) => p.value)), range = hi - lo || 1;
  const x = (i: number) => (pts.length === 1 ? W / 2 : P + (i / (pts.length - 1)) * (W - P * 2));
  const y = (v: number) => (hi === lo ? H / 2 : P + ((hi - v) / range) * (H - P * 2));
  const diff = Math.round((last.value - first.value) * 10) / 10;
  return (
    <div>
      <p className="text-sm">{pts.length === 1 ? <>Primeiro registro: <strong>{fmt(first.value)}</strong></> : <>De <strong>{fmt(first.value)}</strong> para <strong>{fmt(last.value)}</strong> ({diff > 0 ? "+" : ""}{fmt(diff)})</>}</p>
      {pts.length > 1 && <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`${pts.length} treinos, de ${fmt(first.value)} para ${fmt(last.value)}`}>
        <polyline points={pts.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => <circle key={p.date} cx={x(i)} cy={y(p.value)} r="4" fill="var(--brand)"><title>{`${formatDate(isoDay(p.date))}: ${fmt(p.value)}`}</title></circle>)}
      </svg>}
      <div className="flex justify-between text-xs text-muted-foreground"><span>{formatDate(isoDay(first.date))}</span>{pts.length > 1 && <span>{formatDate(isoDay(last.date))}</span>}</div>
    </div>
  );
}
