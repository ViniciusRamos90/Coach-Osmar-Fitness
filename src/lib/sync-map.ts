import { LOCAL_STUDENT_ID, type Routine, type Student, type WorkoutSession } from "./local/models";
import type { BodyMeasurement, Workout } from "./types";
import type { Anamnesis } from "@/components/onboarding";

// Tradução entre os dados do aparelho e os do banco (pura, testável).
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const isUuid = (v: string | undefined): v is string => !!v && UUID.test(v);
const clean = <T extends Row>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;
const iso = (v: string) => new Date(v).toISOString();

export const studentOut = (s: Student): Row => ({ id: s.id, nome: s.name, telefone: s.phone || null, objetivo: s.goal || null, convidado_em: s.invitedAt ?? null, notas: s.notes || null });
export const studentIn = (r: Row): Student => clean({
  id: r.id, name: r.nome, phone: r.telefone ?? undefined, goal: r.objetivo ?? undefined, invitedAt: r.convidado_em ? iso(r.convidado_em) : undefined,
  notes: r.notas ?? undefined, email: r.email ?? undefined, anamnesis: (r.questionario as Anamnesis | null) ?? undefined, createdAt: iso(r.criado_em),
}) as Student;

export const routineOut = (r: Routine): Row => ({
  id: r.id, aluno_id: isUuid(r.studentId) ? r.studentId : null,
  // treino ativo sem aluno de verdade (ex.: o do aparelho) vira rascunho
  situacao: r.status === "active" && !isUuid(r.studentId) ? "draft" : r.status,
  nome: r.name, ordem: r.order, criado_em: r.createdAt,
  sessoes: r.sessions.map((s) => ({
    id: s.id, nome: s.name, dias: s.weekdays ?? [], padroes: s.defaults ?? null, entre: s.restBetweenExercises ?? null,
    exercicios: s.exercises.map((e) => ({ id: e.id, exercicio: e.exerciseId, ordem: e.order, series: e.targetSets, min: e.repMin, max: e.repMax, descanso: e.restSeconds, obs: e.note ?? null })),
  })),
});
/** forStudent: no aparelho do aluno, o treino é sempre "dele". */
export const routineIn = (r: Row, forStudent = false): Routine => clean({
  id: r.id, name: r.nome, status: r.situacao, order: r.ordem, createdAt: iso(r.criado_em), updatedAt: iso(r.atualizado_em),
  studentId: forStudent ? LOCAL_STUDENT_ID : r.aluno_id ?? undefined,
  sessions: (r.sessoes as Row[]).map((s) => clean({
    id: s.id, name: s.nome, weekdays: s.dias?.length ? s.dias : undefined, defaults: s.padroes ?? undefined, restBetweenExercises: s.entre ?? undefined,
    exercises: (s.exercicios as Row[]).map((e) => clean({ id: e.id, exerciseId: e.exercicio, order: e.ordem, targetSets: e.series, repMin: e.min, repMax: e.max, restSeconds: e.descanso, note: e.obs ?? undefined })),
  })),
}) as unknown as Routine;

export const sessionOut = (s: WorkoutSession): Row => ({
  id: s.id, plano_id: isUuid(s.routineId) ? s.routineId : null, sessao_id: isUuid(s.routineSessionId) ? s.routineSessionId : null,
  nome: s.name, situacao: s.status, inicio: s.startedAt, fim: s.endedAt ?? null,
  // os códigos do treino vão junto: continuam valendo mesmo se o personal apagar o treino
  plano_do_dia: { plan: s.plan ?? null, routineId: s.routineId ?? null, routineSessionId: s.routineSessionId ?? null },
  series: s.setLogs.map((l) => ({ id: l.id, exercicio: l.exerciseId, numero: l.setNumber, reps: l.reps, carga: l.load, unidade: l.loadUnit, situacao: l.status, criado_em: l.createdAt })),
});
export const sessionIn = (r: Row): WorkoutSession => clean({
  id: r.id, name: r.nome, status: r.situacao, startedAt: iso(r.inicio), endedAt: r.fim ? iso(r.fim) : undefined,
  plan: r.plano_do_dia?.plan ?? undefined, routineId: r.plano_do_dia?.routineId ?? r.plano_id ?? undefined, routineSessionId: r.plano_do_dia?.routineSessionId ?? r.sessao_id ?? undefined,
  setLogs: (r.series as Row[]).map((l) => ({ id: l.id, exerciseId: l.exercicio_id, setNumber: l.numero, reps: l.repeticoes, load: Number(l.carga), loadUnit: l.unidade, status: l.situacao, createdAt: iso(l.criado_em), updatedAt: iso(l.atualizado_em) })),
}) as unknown as WorkoutSession;

export const workoutOut = (w: Workout): Row => ({ id: w.id, nome: w.name, data: w.date, hora: w.startTime || null, duracao: w.durationMinutes, grupos: w.muscleGroups, exercicios: w.exercises, calorias: w.estimatedCalories ?? null, situacao: w.status, obs: w.notes || null });
export const workoutIn = (r: Row): Workout => clean({ id: r.id, name: r.nome, date: r.data, startTime: r.hora_inicio ? String(r.hora_inicio).slice(0, 5) : undefined, durationMinutes: r.duracao_minutos, muscleGroups: r.grupos, exercises: r.exercicios, estimatedCalories: r.calorias ?? undefined, status: r.situacao, notes: r.observacao ?? undefined }) as Workout;

const n = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));
export const measureOut = (m: BodyMeasurement): Row => ({ id: m.id, data: m.date, peso: m.weightKg || null, cintura: m.waistCm || null, abdomen: m.abdomenCm || null, peito: m.chestCm || null, quadril: m.hipCm || null, braco: m.armCm || null, coxa: m.thighCm || null, obs: m.notes || null });
export const measureIn = (r: Row): BodyMeasurement => clean({ id: r.id, date: String(r.data).slice(0, 10), weightKg: n(r.peso_kg), waistCm: n(r.cintura_cm), abdomenCm: n(r.abdomen_cm), chestCm: n(r.peito_cm), hipCm: n(r.quadril_cm), armCm: n(r.braco_cm), thighCm: n(r.coxa_cm), notes: r.observacao ?? undefined }) as BodyMeasurement;

/** Impressão digital do que seria enviado: igual = nada a enviar. */
export function fingerprint(v: unknown): string {
  const s = JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length.toString(36)}`;
}

/** O que falta enviar: mudado ou novo aqui (save) e apagado aqui (del). `synced` = impressão do último envio. */
export function pending(local: Map<string, string>, synced: Map<string, string>) {
  return { save: [...local].filter(([k, f]) => synced.get(k) !== f).map(([k]) => k), del: [...synced.keys()].filter((k) => !local.has(k)) };
}
