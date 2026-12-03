import { useExercises } from "@/lib/local/db";
import { setsByExercise } from "@/lib/local/history";
import type { WorkoutSession } from "@/lib/local/models";
import { cn } from "@/lib/utils";

export const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m} min`);
export const sessionMinutes = (s: WorkoutSession) => (s.endedAt ? Math.max(1, Math.round((new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 60000)) : 0);
/** "quinta-feira, 3 de dezembro · 08:10 · 45 min" */
export function sessionWhen(s: WorkoutSession) {
  const d = new Date(s.startedAt);
  return `${d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} · ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · ${fmtMinutes(sessionMinutes(s))}`;
}

/** Exercícios, séries e cargas de um treino feito. */
export function SessionSets({ session }: { session: WorkoutSession }) {
  const byId = new Map((useExercises() ?? []).map((e) => [e.id, e]));
  const groups = setsByExercise(session);
  if (!groups.length) return <p className="text-sm text-muted-foreground">Nenhuma série registrada.</p>;
  return (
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
  );
}
