import { weekStart } from "./session";
import type { Routine, WorkoutSession } from "./models";

// Calendário do aluno e evolução vista pelo personal (lógica pura, testável).
const done = (sessions: WorkoutSession[]) => sessions.filter((s) => s.status === "completed");
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Letra do treino feito (A, B, C…), ou null no treino livre. */
export function sessionLetter(s: WorkoutSession, routines: Routine[]): string | null {
  const i = routines.find((r) => r.id === s.routineId)?.sessions.findIndex((x) => x.id === s.routineSessionId) ?? -1;
  if (i >= 0) return String.fromCharCode(65 + i);
  return s.name.match(/Treino ([A-Z])$/)?.[1] ?? null; // treino que o personal já apagou
}

export interface CalendarDay { date: Date; sessions: WorkoutSession[]; letters: string[]; isToday: boolean; isPast: boolean }

/** Uma semana do calendário; offset 0 = atual, -1 = anterior. */
export function calendarWeek(sessions: WorkoutSession[], routines: Routine[], offset: number, now = new Date()): CalendarDay[] {
  const start = weekStart(now);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset * 7 + i);
    const list = done(sessions).filter((s) => sameDay(new Date(s.startedAt), date)).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    return { date, sessions: list, letters: list.map((s) => sessionLetter(s, routines) ?? "✓"), isToday: sameDay(date, now), isPast: date < midnight(now) };
  });
}

/** Resumo do aluno para o personal. daysAway = dias desde o último treino (null = nunca treinou). */
export function studentSummary(sessions: WorkoutSession[], now = new Date()) {
  const list = done(sessions).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const last = list[0] ?? null;
  const week = weekStart(now);
  const count = (from: Date) => list.filter((s) => new Date(s.startedAt) >= from && new Date(s.startedAt) <= now).length;
  return {
    last, total: list.length, week: count(week), month: count(new Date(now.getFullYear(), now.getMonth(), 1)),
    daysAway: last ? Math.max(0, Math.round((midnight(now).getTime() - midnight(new Date(last.startedAt)).getTime()) / 864e5)) : null,
  };
}

export interface Evolution { exerciseId: string; unit: "kg" | "reps"; points: { date: string; value: number }[] }

/** Maior carga de cada exercício por treino (em kg). Exercício sem carga usa o maior número de repetições. */
export function exerciseEvolution(sessions: WorkoutSession[]): Evolution[] {
  const by = new Map<string, { date: string; load: number; reps: number }[]>();
  for (const s of done(sessions).sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const best = new Map<string, { load: number; reps: number }>();
    for (const l of s.setLogs) {
      if (l.status !== "done") continue;
      const kg = l.loadUnit === "lb" ? Math.round(l.load * 4.53592) / 10 : l.load;
      const b = best.get(l.exerciseId) ?? { load: 0, reps: 0 };
      best.set(l.exerciseId, { load: Math.max(b.load, kg), reps: Math.max(b.reps, l.reps) });
    }
    for (const [id, b] of best) by.set(id, [...(by.get(id) ?? []), { date: s.startedAt, ...b }]);
  }
  return [...by].map(([exerciseId, list]): Evolution => {
    const unit = list.some((x) => x.load > 0) ? "kg" : "reps";
    return { exerciseId, unit, points: list.map((x) => ({ date: x.date, value: unit === "kg" ? x.load : x.reps })) };
  }).sort((a, b) => b.points.length - a.points.length);
}
