import Dexie, { type Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { buildCatalog, buildLibrary } from "./catalog";
import { resolveVisual } from "./exercise-media";
import { isLibraryId, migrateMetadata, type ExerciseMetadata } from "./metadata";
import { studentExercises } from "./session";
import type { Anamnesis } from "@/components/onboarding";
import { LOCAL_STUDENT_ID, planNameFor, type Exercise, type Routine, type Student, type UserPreferences, type WorkoutSession } from "./models";

/** Ajustes do usuário sobre um exercício da biblioteca (a biblioteca em si vem do código, não do banco). */
export interface ExerciseOverride {
  id: string;
  isFavorite?: boolean;
  metadata?: ExerciseMetadata;
}

// IndexedDB é a fonte local de verdade da Fase 1. Interfaces simples para futura sincronização.
class LocalDB extends Dexie {
  routines!: Table<Routine, string>;
  sessions!: Table<WorkoutSession, string>;
  prefs!: Table<UserPreferences, string>;
  students!: Table<Student, string>;
  exerciseOverrides!: Table<ExerciseOverride, string>;
  constructor() {
    super("treino-local");
    this.version(1).stores({ exercises: "id, name", routines: "id, status, order", sessions: "id, status, startedAt", prefs: "id" });
    // v2: alunos cadastrados pelo personal (painel /admin). O aluno deste aparelho é criado na primeira abertura.
    this.version(2).stores({ students: "id, name" });
    // v3: a biblioteca (1.145 exercícios) deixa de ser copiada para o banco — copiar travava o Safari/iPhone ~18 s
    // na primeira abertura. Só os ajustes do usuário (favoritos, metadados editados) ficam guardados.
    this.version(3).stores({ exerciseOverrides: "id" }).upgrade(async (tx) => {
      const old = (await tx.table("exercises").toArray()) as Exercise[];
      const base = new Map(baseLibrary().map((e) => [e.id, e]));
      const overrides = old.flatMap((e): ExerciseOverride[] => {
        const o: ExerciseOverride = { id: e.id };
        if (e.isFavorite) o.isFavorite = true;
        const b = base.get(e.id);
        if (e.metadata && b?.metadata && JSON.stringify(e.metadata) !== JSON.stringify(b.metadata)) o.metadata = e.metadata;
        return Object.keys(o).length > 1 ? [o] : [];
      });
      if (overrides.length) await tx.table("exerciseOverrides").bulkPut(overrides);
    });
    // v4: remove a cópia antiga da biblioteca (libera espaço no aparelho).
    this.version(4).stores({ exercises: null });
  }
}

/** Biblioteca completa, montada uma vez a partir do código (com metadados padrão nos lib-*). */
let BASE: Exercise[] | null = null;
export function baseLibrary(): Exercise[] {
  if (!BASE) {
    BASE = [...buildCatalog(), ...buildLibrary()]
      .map((e) => (isLibraryId(e.id) ? { ...e, metadata: migrateMetadata(e.metadata) } : e))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
  return BASE;
}

/** Junta a biblioteca do código com os ajustes do usuário. */
export function mergeOverrides(base: Exercise[], overrides: ExerciseOverride[]): Exercise[] {
  const byId = new Map(overrides.map((o) => [o.id, o]));
  return base.map((e) => {
    const o = byId.get(e.id);
    return o ? { ...e, ...(o.isFavorite !== undefined ? { isFavorite: o.isFavorite } : {}), ...(o.metadata ? { metadata: o.metadata } : {}) } : e;
  });
}

let instance: LocalDB | null = null;
export function localDB(): LocalDB {
  if (!instance) {
    instance = new LocalDB();
    const db = instance;
    setTimeout(() => void ensureDeviceStudent(db), 0);
  }
  return instance;
}

/** Cria o aluno deste aparelho só se ainda não existir. `add` é atômico: nunca sobrescreve um cadastro
 *  feito ao mesmo tempo (ex.: o nome vindo do link de convite). */
async function ensureDeviceStudent(db: LocalDB) {
  try {
    await db.students.add({ id: LOCAL_STUDENT_ID, name: "Aluno deste aparelho", createdAt: new Date().toISOString() });
  } catch (e) {
    if ((e as { name?: string }).name !== "ConstraintError") console.error("Banco local indisponível", e);
  }
}

/** Executa uma escrita; em falha mostra erro claro e não indica "salvo". */
const savedNote = () => { try { return localStorage.getItem("coach-osmar:dados-de") ? undefined : "Salvo neste dispositivo."; } catch { return undefined; } };
export async function safeWrite(fn: () => Promise<unknown>, okMsg?: string): Promise<boolean> {
  try {
    await fn();
    if (okMsg) toast.success(okMsg, { description: savedNote() });
    return true;
  } catch (e) {
    const full = e instanceof Error && /quota/i.test(e.name + e.message);
    toast.error(full ? "Armazenamento do aparelho cheio." : "Não foi possível salvar neste dispositivo.", { description: "Seus dados atuais foram mantidos." });
    return false;
  }
}

export const exerciseRepo = {
  toggleFavorite: (ex: Exercise) => safeWrite(() => localDB().transaction("rw", localDB().exerciseOverrides, async () => {
    const cur = await localDB().exerciseOverrides.get(ex.id);
    await localDB().exerciseOverrides.put({ ...cur, id: ex.id, isFavorite: !ex.isFavorite });
  })),
};

export const metadataRepo = {
  saveMany: (items: { id: string; metadata: ExerciseMetadata }[], msg?: string) =>
    safeWrite(() => localDB().transaction("rw", localDB().exerciseOverrides, async () => {
      const cur = new Map((await localDB().exerciseOverrides.bulkGet(items.map((i) => i.id))).flatMap((o) => (o ? [[o.id, o] as const] : [])));
      await localDB().exerciseOverrides.bulkPut(items.map((i) => ({ ...cur.get(i.id), id: i.id, metadata: i.metadata })));
    }), msg),
};

export const routineRepo = {
  all: () => localDB().routines.toArray(),
  save: (r: Routine, msg = "Treino salvo") => safeWrite(() => localDB().routines.put({ ...r, updatedAt: new Date().toISOString() }), msg),
  remove: (id: string) => safeWrite(() => localDB().routines.delete(id), "Treino excluído"),
  saveMany: (list: Routine[]) => safeWrite(() => localDB().routines.bulkPut(list)),
  /** Grava só os campos passados (o editor do painel salva nome e treinos sem mexer em aluno/status). */
  update: (id: string, patch: Partial<Routine>, msg?: string) => safeWrite(() => localDB().routines.update(id, { ...patch, updatedAt: new Date().toISOString() }), msg),
  /** Tira o treino do aluno; ele volta a rascunho. */
  unassign: (id: string) => safeWrite(() => localDB().routines.update(id, { studentId: undefined, status: "draft", updatedAt: new Date().toISOString() }), "Treino sem aluno"),
  /** Atribui o treino ao aluno e o deixa ativo; os outros treinos ativos do mesmo aluno voltam a rascunho. */
  assign: (routineId: string, studentId: string, msg = "Treino atribuído") =>
    safeWrite(() => localDB().transaction("rw", localDB().routines, async () => {
      const all = await localDB().routines.toArray();
      const now = new Date().toISOString();
      for (const r of all) {
        if (r.id === routineId) await localDB().routines.put({ ...r, studentId, status: "active", updatedAt: now });
        else if (r.status === "active" && (r.studentId ?? LOCAL_STUDENT_ID) === studentId) await localDB().routines.put({ ...r, status: "draft", updatedAt: now });
      }
    }), msg),
};

export const studentRepo = {
  /** Salva o aluno. Se o nome mudou, os treinos dele com o nome automático ("Treino de Ana") acompanham. */
  save: (s: Student, msg = "Aluno salvo") => safeWrite(() => localDB().transaction("rw", localDB().students, localDB().routines, async () => {
    const before = await localDB().students.get(s.id);
    await localDB().students.put(s);
    const oldName = before ? planNameFor(before.name) : null;
    if (oldName && oldName !== planNameFor(s.name)) {
      await localDB().routines.filter((r) => r.studentId === s.id && r.name === oldName).modify((r) => { r.name = planNameFor(s.name); });
    }
  }), msg),
  /** Remove o aluno; os treinos dele ficam sem aluno (não são apagados). */
  remove: (id: string) => safeWrite(() => localDB().transaction("rw", localDB().students, localDB().routines, async () => {
    await localDB().students.delete(id);
    await localDB().routines.filter((r) => r.studentId === id).modify((r) => { delete r.studentId; r.status = "draft"; });
  }), "Aluno removido"),
  /** Guarda as respostas do cadastro no aluno deste aparelho (uma vez; não sobrescreve se já é a mesma). */
  recordAnamnesis: (a: Anamnesis, profileName?: string) => safeWrite(() => localDB().transaction("rw", localDB().students, async () => {
    const cur = await localDB().students.get(LOCAL_STUDENT_ID);
    if (cur?.anamnesis?.completedAt === a.completedAt) return;
    await localDB().students.put({
      ...(cur ?? { id: LOCAL_STUDENT_ID, name: profileName || "Aluno deste aparelho", createdAt: new Date().toISOString() }),
      anamnesis: a,
      goal: cur?.goal || goalText(a.goal),
    });
  })),
};
const goalText = (g: Anamnesis["goal"]) => ({ ganhar: "Ganhar músculos", perder: "Perder gordura", definir: "Definir o corpo" })[g] ?? "";
export const useStudent = (id: string) => useLiveQuery(() => localDB().students.get(id), [id]);
export const useStudents = () => useLiveQuery(() => localDB().students.orderBy("name").toArray(), []);

export const sessionRepo = {
  save: (s: WorkoutSession, msg?: string) => safeWrite(() => localDB().sessions.put(s), msg),
  remove: (id: string, msg?: string) => safeWrite(() => localDB().sessions.delete(id), msg),
  /** Começa um treino só se não houver outro em andamento (atômico: toque duplo não cria dois). */
  start: (s: WorkoutSession) => safeWrite(() => localDB().transaction("rw", localDB().sessions, async () => {
    if (await localDB().sessions.where("status").equals("in_progress").count()) return;
    await localDB().sessions.put(s);
  })),
};

export const DEFAULT_PREFS: UserPreferences = { id: "prefs", loadUnit: "kg", theme: "dark", weekStart: "monday", defaultRestSeconds: 90 };
export const usePrefs = () => useLiveQuery(async () => (await localDB().prefs.get("prefs")) ?? DEFAULT_PREFS, []);
export const useSessions = () => useLiveQuery(() => localDB().sessions.toArray(), []);
export const useActiveSession = () =>
  useLiveQuery(async () => (await localDB().sessions.where("status").equals("in_progress").first()) ?? null, []);

const allExercises = async () => {
  const list = mergeOverrides(baseLibrary(), await localDB().exerciseOverrides.toArray());
  return list.map((exercise) => ({ ...exercise, imageUrl: resolveVisual(exercise.id)?.src ?? exercise.imageUrl }));
};
/** Biblioteca completa: painel do personal e nomes/imagens de treinos já feitos. */
export const useExercises = () => useLiveQuery(allExercises, []);
/** O que o aluno pode consultar: só os exercícios do treino ativo dele. */
export const useStudentExercises = () => useLiveQuery(async () => studentExercises(await allExercises(), await localDB().routines.toArray()), []);
export const useRoutines = () => useLiveQuery(() => localDB().routines.toArray(), []);
export const useExerciseHistory = (exerciseId: string | null) =>
  useLiveQuery(async () => {
    if (!exerciseId) return [];
    const all = await localDB().sessions.toArray();
    return all.flatMap((s) => s.setLogs.filter((l) => l.exerciseId === exerciseId && l.status === "done").map((l) => ({ ...l, date: s.startedAt }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  }, [exerciseId]);
