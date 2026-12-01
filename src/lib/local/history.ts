import { addDays, toISODate } from "@/lib/format";
import type { Workout } from "@/lib/types";
import type { WorkoutSession } from "./models";
import { volume } from "./session";

// Histórico unificado da tela Atividades: treinos feitos no app (sessões) + atividades registradas à mão.
export type Activity =
  | { kind: "sessao"; id: string; date: string; sortKey: string; name: string; minutes: number; sets: number; volume: number; session: WorkoutSession }
  | { kind: "avulso"; id: string; date: string; sortKey: string; name: string; minutes: number; sets: 0; volume: 0; workout: Workout };

const sessionMinutes = (s: WorkoutSession) =>
  s.endedAt ? Math.max(1, Math.round((new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 60000)) : 0;

/** Só sessões concluídas entram; mais recentes primeiro. */
export function buildActivities(sessions: WorkoutSession[], workouts: Workout[]): Activity[] {
  const fromSessions: Activity[] = sessions.filter((s) => s.status === "completed").map((s) => ({
    kind: "sessao", id: s.id, date: toISODate(new Date(s.startedAt)), sortKey: s.startedAt, name: s.name,
    minutes: sessionMinutes(s), sets: s.setLogs.filter((l) => l.status === "done").length, volume: volume(s.setLogs), session: s,
  }));
  const fromManual: Activity[] = workouts.map((w) => ({
    kind: "avulso", id: w.id, date: w.date, sortKey: `${w.date}T${w.startTime ?? "00:00"}`, name: w.name, minutes: w.durationMinutes, sets: 0, volume: 0, workout: w,
  }));
  return [...fromSessions, ...fromManual].sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

/** Atividades dos últimos `days` dias (incluindo hoje); null = todo o período. */
export function inLastDays(list: Activity[], days: number | null, now = new Date()): Activity[] {
  if (days == null) return list;
  const from = toISODate(addDays(now, -(days - 1)));
  const to = toISODate(now);
  return list.filter((a) => a.date >= from && a.date <= to);
}

/** Atividade avulsa só conta como feita quando marcada como concluída. */
const counts = (a: Activity) => a.kind === "sessao" || a.workout.status === "concluido";

export function periodStats(list: Activity[]) {
  const done = list.filter(counts);
  return {
    count: done.length,
    minutes: done.reduce((t, a) => t + a.minutes, 0),
    sets: done.reduce((t, a) => t + a.sets, 0),
    volume: done.reduce((t, a) => t + a.volume, 0),
    activeDays: new Set(done.map((a) => a.date)).size,
  };
}

/** Agrupa por mês ("novembro de 2026"), mantendo a ordem recebida. */
export function groupByMonth(list: Activity[]): { key: string; label: string; items: Activity[] }[] {
  const out: { key: string; label: string; items: Activity[] }[] = [];
  for (const a of list) {
    const key = a.date.slice(0, 7);
    let g = out.find((x) => x.key === key);
    if (!g) {
      const [y, m] = key.split("-").map(Number);
      const label = new Date(y!, m! - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      g = { key, label: label.charAt(0).toUpperCase() + label.slice(1), items: [] };
      out.push(g);
    }
    g.items.push(a);
  }
  return out;
}

/** Séries feitas agrupadas por exercício, na ordem do plano da sessão. */
export function setsByExercise(s: WorkoutSession) {
  const order = (s.plan ?? []).map((p) => p.exerciseId);
  for (const l of s.setLogs) if (!order.includes(l.exerciseId)) order.push(l.exerciseId);
  return order
    .map((exerciseId) => ({ exerciseId, logs: s.setLogs.filter((l) => l.exerciseId === exerciseId).sort((a, b) => a.setNumber - b.setNumber) }))
    .filter((g) => g.logs.length > 0);
}
