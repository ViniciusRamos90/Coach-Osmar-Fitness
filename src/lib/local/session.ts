import { LOCAL_STUDENT_ID, newId, weekdayIndex, type LoadUnit, type Routine, type SetLog, type WorkoutSession } from "./models";

// Lógica pura da sessão ativa e da tela Meu Treino (testável, sem IndexedDB).
export function startSession(routine: Routine, sessionIndex: number, now = new Date().toISOString()): WorkoutSession {
  const rs = routine.sessions[sessionIndex]!;
  return {
    id: newId(), routineId: routine.id, routineSessionId: rs.id, name: `${routine.name} · ${rs.name}`,
    startedAt: now, status: "in_progress", setLogs: [],
    plan: [...rs.exercises].sort((a, b) => a.order - b.order).map((e) => ({ exerciseId: e.exerciseId, targetSets: e.targetSets, repMin: e.repMin, repMax: e.repMax, restSeconds: e.restSeconds, restAfterSeconds: rs.restBetweenExercises, note: e.note })),
  };
}

export function logSet(s: WorkoutSession, exerciseId: string, setNumber: number, reps: number, load: number, unit: LoadUnit, status: SetLog["status"] = "done", now = new Date().toISOString()): WorkoutSession {
  const existing = s.setLogs.find((l) => l.exerciseId === exerciseId && l.setNumber === setNumber);
  const log: SetLog = { id: existing?.id ?? newId(), exerciseId, setNumber, reps, load, loadUnit: unit, status, createdAt: existing?.createdAt ?? now, updatedAt: now };
  return { ...s, setLogs: existing ? s.setLogs.map((l) => (l.id === existing.id ? log : l)) : [...s.setLogs, log] };
}

export function skipExercise(s: WorkoutSession, exerciseId: string, unit: LoadUnit): WorkoutSession {
  const p = s.plan?.find((x) => x.exerciseId === exerciseId);
  let next = s;
  for (let n = 1; n <= (p?.targetSets ?? 0); n++) if (!s.setLogs.some((l) => l.exerciseId === exerciseId && l.setNumber === n)) next = logSet(next, exerciseId, n, 0, 0, unit, "skipped");
  return next;
}

/** Apaga as séries registradas (feitas ou puladas) de um exercício, para refazê-lo do zero. */
export const resetExercise = (s: WorkoutSession, exerciseId: string): WorkoutSession => ({ ...s, setLogs: s.setLogs.filter((l) => l.exerciseId !== exerciseId) });

type PlanItem = NonNullable<WorkoutSession["plan"]>[number];

/** Número da próxima série ainda não registrada do exercício, ou null se todas já foram. */
export function nextPendingSet(s: WorkoutSession, p: PlanItem): number | null {
  for (let n = 1; n <= p.targetSets; n++) if (!s.setLogs.some((l) => l.exerciseId === p.exerciseId && l.setNumber === n)) return n;
  return null;
}

/** Exercício concluído = todas as séries planejadas registradas (feitas ou puladas). */
export const exerciseDone = (s: WorkoutSession, p: PlanItem) => nextPendingSet(s, p) === null;

/** Primeiro exercício do plano ainda não concluído (o que fica aberto na tela). */
export const currentExercise = (s: WorkoutSession) => s.plan?.find((p) => !exerciseDone(s, p))?.exerciseId ?? null;

/** Marca todas as séries pendentes do exercício como feitas, com a carga de cada linha e reps = alvo máximo. */
export function finishAllSets(s: WorkoutSession, p: PlanItem, loads: Record<number, number>, unit: LoadUnit): WorkoutSession {
  let next = s;
  for (let n = 1; n <= p.targetSets; n++) {
    if (!next.setLogs.some((l) => l.exerciseId === p.exerciseId && l.setNumber === n)) next = logSet(next, p.exerciseId, n, p.repMax, loads[n] ?? 0, unit);
  }
  return next;
}

/** Cargas registradas por série, no formato "40/40/0" (0 quando ainda não registrada). */
export const loadsSummary = (s: WorkoutSession, p: PlanItem) =>
  Array.from({ length: p.targetSets }, (_, i) => s.setLogs.find((l) => l.exerciseId === p.exerciseId && l.setNumber === i + 1)?.load ?? 0).join("/");

/** Faixa de repetições: "8-12", ou "10" quando mínimo = máximo. */
export const repRange = (p: Pick<PlanItem, "repMin" | "repMax">) => (p.repMin === p.repMax ? String(p.repMax) : `${p.repMin}-${p.repMax}`);

/** Volume = soma de carga × repetições das séries concluídas. */
export const volume = (logs: SetLog[]) => logs.reduce((t, l) => (l.status === "done" ? t + l.load * l.reps : t), 0);

/** Treino ativo atribuído ao aluno (treinos antigos sem aluno contam como do aluno deste aparelho). */
export function studentPlan(routines: Routine[], studentId = LOCAL_STUDENT_ID): Routine | null {
  return [...routines]
    .filter((r) => r.status === "active" && (r.studentId ?? LOCAL_STUDENT_ID) === studentId && r.sessions.some((s) => s.exercises.length))
    .sort((a, b) => a.order - b.order)[0] ?? null;
}

/** Exercícios que o aluno pode ver: só os que o personal colocou no treino ativo dele. */
export function studentExercises<T extends { id: string }>(library: T[], routines: Routine[], studentId = LOCAL_STUDENT_ID): T[] {
  const ids = new Set(studentPlan(routines, studentId)?.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)));
  return library.filter((e) => ids.has(e.id));
}

/** Próxima sessão na sequência A, B, C…: a seguinte à última concluída do treino do aluno. */
export function nextSession(routines: Routine[], sessions: WorkoutSession[]): { routine: Routine; index: number } | null {
  const routine = studentPlan(routines);
  if (!routine) return null;
  const last = sessions.filter((s) => s.status === "completed" && s.routineId === routine.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const lastIdx = last ? routine.sessions.findIndex((s) => s.id === last.routineSessionId) : -1;
  for (let i = 1; i <= routine.sessions.length; i++) {
    const idx = (lastIdx + i) % routine.sessions.length;
    if (routine.sessions[idx]!.exercises.length) return { routine, index: idx };
  }
  return null;
}

export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Semana segunda–domingo: dias treinados, sessões concluídas, séries e volume reais. */
export function weekSummary(sessions: WorkoutSession[], now = new Date()) {
  const start = weekStart(now);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const done = sessions.filter((s) => s.status === "completed" && new Date(s.startedAt) >= start && new Date(s.startedAt) < end);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i);
    return { date: d, trained: done.some((s) => new Date(s.startedAt).toDateString() === d.toDateString()) };
  });
  const logs = done.flatMap((s) => s.setLogs);
  return { days, completed: done.length, sets: logs.filter((l) => l.status === "done").length, volume: volume(logs) };
}

export const formatClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`;

/** Duração estimada em minutos: ~40 s por série + descanso entre séries. */
export const estimateMinutes = (exs: { targetSets: number; restSeconds: number }[]) =>
  Math.max(5, Math.round(exs.reduce((t, e) => t + e.targetSets * 40 + Math.max(0, e.targetSets - 1) * e.restSeconds, 0) / 60 / 5) * 5);

/** IDs das sessões da rotina concluídas nesta semana (segunda a domingo). */
export function doneThisWeek(sessions: WorkoutSession[], now = new Date()): Set<string> {
  const start = weekStart(now);
  return new Set(sessions.filter((s) => s.status === "completed" && s.routineSessionId && new Date(s.startedAt) >= start).map((s) => s.routineSessionId!));
}

export type TodayPlan =
  | { kind: "today"; routine: Routine; index: number } // dia marcado pelo personal
  | { kind: "sequence"; routine: Routine; index: number } // sem dias marcados: segue A, B, C
  | { kind: "rest"; routine: Routine; index: number; inDays: number }; // hoje é descanso; index = próximo treino

/** O que o aluno faz hoje, respeitando os dias da semana definidos pelo personal. */
export function todayPlan(routines: Routine[], sessions: WorkoutSession[], now = new Date()): TodayPlan | null {
  const routine = studentPlan(routines);
  if (!routine) return null;
  const usable = (i: number, wd: number) => routine.sessions[i]!.exercises.length > 0 && (routine.sessions[i]!.weekdays ?? []).includes(wd);
  if (!routine.sessions.some((s) => s.exercises.length && s.weekdays?.length)) {
    const n = nextSession([routine], sessions);
    return n && { kind: "sequence", ...n };
  }
  const today = weekdayIndex(now);
  for (let k = 0; k < 7; k++) {
    const i = routine.sessions.findIndex((_, idx) => usable(idx, (today + k) % 7));
    if (i >= 0) return k === 0 ? { kind: "today", routine, index: i } : { kind: "rest", routine, index: i, inDays: k };
  }
  return null;
}

/** Letra do treino marcado para cada dia da semana (0 = segunda), ou null. */
export function weekLetters(routine: Routine | null): (string | null)[] {
  return Array.from({ length: 7 }, (_, wd) => {
    const i = routine?.sessions.findIndex((s) => s.exercises.length && s.weekdays?.includes(wd)) ?? -1;
    return i >= 0 ? String.fromCharCode(65 + i) : null;
  });
}

/** Descanso depois de registrar uma série: ao fechar um exercício (com outro ainda pela frente),
 *  usa o descanso entre exercícios definido pelo personal (sem escolha = nenhum descanso); senão, o descanso entre séries. */
export function restAfterSet(s: WorkoutSession, p: PlanItem): number {
  const finishedExercise = exerciseDone(s, p);
  const morePending = (s.plan ?? []).some((x) => x.exerciseId !== p.exerciseId && !exerciseDone(s, x));
  if (finishedExercise && morePending) return p.restAfterSeconds ?? 0; // sem tempo escolhido pelo personal: sem descanso
  return p.restSeconds;
}
