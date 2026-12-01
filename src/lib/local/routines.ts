import { EXERCISE_DEFAULTS, newId, type ExerciseDefaults, type Routine, type RoutineExercise, type RoutineSession, type RoutineStatus } from "./models";

// Lógica pura de rotinas (testável, sem IndexedDB).
export function createRoutine(name: string, order: number, now = new Date().toISOString()): Routine {
  return { id: newId(), name: name.trim() || "Nova rotina", status: "draft", order, createdAt: now, updatedAt: now, sessions: [{ id: newId(), name: "Sessão A", exercises: [] }] };
}

export function duplicateRoutine(r: Routine, order: number, now = new Date().toISOString()): Routine {
  return {
    ...r, id: newId(), name: `${r.name} (cópia)`, status: "draft", order, createdAt: now, updatedAt: now,
    sessions: r.sessions.map((s) => ({ ...s, id: newId(), exercises: s.exercises.map((e) => ({ ...e, id: newId() })) })),
  };
}

export function makeRoutineExercise(exerciseId: string, order: number, restSeconds = 90): RoutineExercise {
  return { id: newId(), exerciseId, order, targetSets: 3, repMin: 8, repMax: 12, restSeconds };
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export function reorderExercises(s: RoutineSession, from: number, to: number): RoutineSession {
  return { ...s, exercises: moveItem(s.exercises, from, to).map((e, i) => ({ ...e, order: i })) };
}

export function validateRoutineExercise(e: RoutineExercise): string | null {
  if (!Number.isInteger(e.targetSets) || e.targetSets < 1 || e.targetSets > 20) return "Séries devem ficar entre 1 e 20.";
  if (!Number.isInteger(e.repMin) || !Number.isInteger(e.repMax) || e.repMin < 1 || e.repMax > 100) return "Repetições devem ficar entre 1 e 100.";
  if (e.repMin > e.repMax) return "Repetição mínima não pode passar da máxima.";
  if (!Number.isInteger(e.restSeconds) || e.restSeconds < 0 || e.restSeconds > 900) return "Descanso deve ficar entre 0 e 900 segundos.";
  return null;
}

export function validateRoutine(r: Routine): string | null {
  if (!r.name.trim()) return "Dê um nome à rotina.";
  if (r.sessions.length === 0) return "A rotina precisa de pelo menos uma sessão.";
  for (const s of r.sessions) {
    if (!s.name.trim()) return "Toda sessão precisa de um nome.";
    for (const e of s.exercises) { const err = validateRoutineExercise(e); if (err) return `${s.name}: ${err}`; }
  }
  return null;
}

export const STATUS_ORDER: RoutineStatus[] = ["active", "draft", "archived"];
export const STATUS_LABEL: Record<RoutineStatus, string> = { active: "Ativas", draft: "Rascunhos", archived: "Arquivadas" };

export function sortRoutines(list: Routine[]): Routine[] {
  return [...list].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.order - b.order);
}

export const exerciseCount = (r: Routine) => r.sessions.reduce((n, s) => n + s.exercises.length, 0);

// ---- Painel do personal ----
const letterOf = (i: number) => String.fromCharCode(65 + i);

/** Novo treino do painel: já começa com o "Treino A" vazio. */
export function createPlan(name: string, order: number, now = new Date().toISOString()): Routine {
  return { ...createRoutine(name, order, now), sessions: [{ id: newId(), name: "Treino A", exercises: [], weekdays: [] }] };
}

/** Acrescenta o próximo treino da sequência (B, C, …). */
export function addSession(r: Routine): Routine {
  return { ...r, sessions: [...r.sessions, { id: newId(), name: `Treino ${letterOf(r.sessions.length)}`, exercises: [], weekdays: [] }] };
}

/** Marca/desmarca um dia para um treino. Um dia só pode ter um treino: tira o dia dos outros. */
export function toggleWeekday(r: Routine, sessionIndex: number, wd: number): Routine {
  const has = r.sessions[sessionIndex]?.weekdays?.includes(wd);
  return {
    ...r,
    sessions: r.sessions.map((s, i) => {
      const days = (s.weekdays ?? []).filter((d) => d !== wd);
      return { ...s, weekdays: i === sessionIndex && !has ? [...days, wd].sort((a, b) => a - b) : days };
    }),
  };
}

const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
/** "A: Seg, Qui · B: Qua" — ou a quantidade de treinos quando não há dias marcados. */
export function planDaysLabel(r: Routine): string {
  const parts = r.sessions.map((s, i) => (s.weekdays?.length ? `${letterOf(i)}: ${s.weekdays.map((d) => DAYS[d]).join(", ")}` : null)).filter(Boolean);
  return parts.length ? parts.join(" · ") : `${r.sessions.length} treino${r.sessions.length === 1 ? "" : "s"} · sem dias definidos`;
}

/** Padrão de séries/repetições/descanso do treino (o que o personal definiu ou o padrão do app). */
export const sessionDefaults = (s: RoutineSession): ExerciseDefaults => ({ ...EXERCISE_DEFAULTS, ...s.defaults });

/** Exercício novo já com o padrão do treino. */
export function makeFromDefaults(exerciseId: string, s: RoutineSession): RoutineExercise {
  const d = sessionDefaults(s);
  return { ...makeRoutineExercise(exerciseId, s.exercises.length, d.restSeconds), targetSets: d.targetSets, repMin: d.repMin, repMax: d.repMax };
}

/** Aplica o padrão do treino (séries, repetições, descanso entre séries) a todos os exercícios dele. */
export function applyDefaultsToAll(s: RoutineSession): RoutineSession {
  const d = sessionDefaults(s);
  return { ...s, exercises: s.exercises.map((e) => ({ ...e, targetSets: d.targetSets, repMin: d.repMin, repMax: d.repMax, restSeconds: d.restSeconds })) };
}
