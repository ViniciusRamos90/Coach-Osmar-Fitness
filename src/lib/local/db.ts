import Dexie, { type Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { buildCatalog, buildLibrary } from "./catalog";
import { resolveVisual } from "./exercise-media";
import { pendingMigrations, type ExerciseMetadata } from "./metadata";
import type { Anamnesis } from "@/components/onboarding";
import { LOCAL_STUDENT_ID, planNameFor, type Exercise, type Routine, type Student, type UserPreferences, type WorkoutSession } from "./models";

// IndexedDB é a fonte local de verdade da Fase 1. Interfaces simples para futura sincronização.
class LocalDB extends Dexie {
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  sessions!: Table<WorkoutSession, string>;
  prefs!: Table<UserPreferences, string>;
  students!: Table<Student, string>;
  constructor() {
    super("treino-local");
    this.version(1).stores({ exercises: "id, name", routines: "id, status, order", sessions: "id, status, startedAt", prefs: "id" });
    // v2: alunos cadastrados pelo personal (painel /admin). O aluno deste aparelho é criado na primeira abertura.
    this.version(2).stores({ students: "id, name" });
    this.on("populate", (tx) => { void tx.table("exercises").bulkAdd(buildCatalog()); });
  }
}

let instance: LocalDB | null = null;
export function localDB(): LocalDB {
  if (!instance) {
    instance = new LocalDB();
    const db = instance;
    setTimeout(() => void ensureLibrary(db), 0);
  }
  return instance;
}

/** Adiciona exercícios da biblioteca que ainda não existem (preserva favoritos). */
async function ensureLibrary(db: LocalDB) {
  try {
    const have = new Set(await db.exercises.toCollection().primaryKeys());
    const missing = [...buildCatalog(), ...buildLibrary()].filter((e) => !have.has(e.id));
    if (missing.length) await db.exercises.bulkPut(missing);
    await syncLibraryMuscles(db);
    if (!(await db.students.get(LOCAL_STUDENT_ID))) await db.students.put({ id: LOCAL_STUDENT_ID, name: "Aluno deste aparelho", createdAt: new Date().toISOString() });
    await migrateLibraryMetadata(db);
  } catch (e) { console.error("Biblioteca de exercícios não carregada", e); }
}

/** Aplica correções de grupo muscular da biblioteca a quem já tinha os itens salvos (não toca favoritos). */
async function syncLibraryMuscles(db: LocalDB) {
  const want = new Map(buildLibrary().map((e) => [e.id, e.muscleGroups]));
  const stale = (await db.exercises.where("id").startsWith("lib-").toArray()).filter((e) => {
    const w = want.get(e.id);
    return w && w.join() !== e.muscleGroups.join();
  });
  if (stale.length) await db.transaction("rw", db.exercises, async () => { for (const e of stale) await db.exercises.update(e.id, { muscleGroups: want.get(e.id)! }); });
}

/** Migração idempotente: só completa metadados ausentes nos lib-*; não toca favoritos, nomes ou imagens. */
async function migrateLibraryMetadata(db: LocalDB) {
  const todo = pendingMigrations(await db.exercises.where("id").startsWith("lib-").toArray());
  if (todo.length) await db.transaction("rw", db.exercises, async () => { for (const t of todo) await db.exercises.update(t.id, { metadata: t.metadata }); });
}

/** Executa uma escrita; em falha mostra erro claro e não indica "salvo". */
export async function safeWrite(fn: () => Promise<unknown>, okMsg?: string): Promise<boolean> {
  try {
    await fn();
    if (okMsg) toast.success(okMsg, { description: "Salvo neste dispositivo." });
    return true;
  } catch (e) {
    const full = e instanceof Error && /quota/i.test(e.name + e.message);
    toast.error(full ? "Armazenamento do aparelho cheio." : "Não foi possível salvar neste dispositivo.", { description: "Seus dados atuais foram mantidos." });
    return false;
  }
}

export const exerciseRepo = {
  toggleFavorite: (ex: Exercise) => safeWrite(() => localDB().exercises.update(ex.id, { isFavorite: !ex.isFavorite })),
};

export const metadataRepo = {
  saveMany: (items: { id: string; metadata: ExerciseMetadata }[], msg?: string) =>
    safeWrite(() => localDB().transaction("rw", localDB().exercises, async () => { for (const i of items) await localDB().exercises.update(i.id, { metadata: i.metadata }); }), msg),
};

export const routineRepo = {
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
};

export const DEFAULT_PREFS: UserPreferences = { id: "prefs", loadUnit: "kg", theme: "dark", weekStart: "monday", defaultRestSeconds: 90 };
export const usePrefs = () => useLiveQuery(async () => (await localDB().prefs.get("prefs")) ?? DEFAULT_PREFS, []);
export const useSessions = () => useLiveQuery(() => localDB().sessions.toArray(), []);
export const useActiveSession = () =>
  useLiveQuery(async () => (await localDB().sessions.where("status").equals("in_progress").first()) ?? null, []);

export const useExercises = () => useLiveQuery(async () => {
  const list = await localDB().exercises.orderBy("name").toArray();
  return list.map((exercise) => ({ ...exercise, imageUrl: resolveVisual(exercise.id)?.src ?? exercise.imageUrl }));
}, []);
export const useRoutines = () => useLiveQuery(() => localDB().routines.toArray(), []);
export const useExerciseHistory = (exerciseId: string | null) =>
  useLiveQuery(async () => {
    if (!exerciseId) return [];
    const all = await localDB().sessions.toArray();
    return all.flatMap((s) => s.setLogs.filter((l) => l.exerciseId === exerciseId && l.status === "done").map((l) => ({ ...l, date: s.startedAt }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  }, [exerciseId]);
