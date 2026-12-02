import { describe, expect, it } from "vitest";
import { createRoutine, makeRoutineExercise } from "./routines";
import { logSet, nextSession, skipExercise, startSession, volume, weekSummary } from "./session";

const routine = () => {
  const r = { ...createRoutine("ABC", 0), status: "active" as const };
  r.sessions = [
    { id: "a", name: "A", exercises: [makeRoutineExercise("supino", 0)] },
    { id: "b", name: "B", exercises: [makeRoutineExercise("remada", 0)] },
  ];
  return r;
};

describe("sessão ativa", () => {
  it("volume soma carga × reps só das séries concluídas", () => {
    let s = startSession(routine(), 0);
    s = logSet(s, "supino", 1, 10, 40, "kg");
    s = logSet(s, "supino", 2, 8, 50, "kg");
    s = logSet(s, "supino", 2, 8, 45, "kg"); // edição substitui
    s = skipExercise(s, "supino", "kg");
    expect(s.setLogs).toHaveLength(3);
    expect(volume(s.setLogs)).toBe(400 + 360);
  });
  it("próxima sessão alterna após concluir A", () => {
    const r = routine();
    expect(nextSession([r], [])?.index).toBe(0);
    const done = { ...startSession(r, 0), status: "completed" as const };
    expect(nextSession([r], [done])?.index).toBe(1);
  });
  it("semana segunda a domingo conta só sessões concluídas", () => {
    const r = routine();
    const mon = { ...startSession(r, 0, "2026-11-02T10:00:00"), status: "completed" as const };
    const prevSun = { ...startSession(r, 0, "2026-11-01T10:00:00"), status: "completed" as const };
    const open = startSession(r, 0, "2026-11-03T10:00:00");
    const w = weekSummary([mon, prevSun, open], new Date("2026-11-05T12:00:00"));
    expect(w.completed).toBe(1);
    expect(w.days[0]!.trained).toBe(true);
    expect(w.days[1]!.trained).toBe(false);
  });
});

describe("execução estilo ficha (série a série)", () => {
  it("avança a próxima série, conclui exercício e passa para o seguinte", async () => {
    const { nextPendingSet, exerciseDone, currentExercise, finishAllSets, loadsSummary, repRange } = await import("./session");
    const r = routine();
    r.sessions[0]!.exercises.push(makeRoutineExercise("crucifixo", 1));
    let s = startSession(r, 0);
    const [supino, cruc] = s.plan!;
    expect(currentExercise(s)).toBe("supino");
    expect(nextPendingSet(s, supino!)).toBe(1);
    s = logSet(s, "supino", 1, supino!.repMax, 40, "kg");
    expect(nextPendingSet(s, supino!)).toBe(2);
    expect(loadsSummary(s, supino!)).toBe(`40${"/0".repeat(supino!.targetSets - 1)}`);
    s = finishAllSets(s, supino!, { 2: 45 }, "kg");
    expect(exerciseDone(s, supino!)).toBe(true);
    expect(s.setLogs.find((l) => l.setNumber === 2)?.load).toBe(45);
    expect(s.setLogs.find((l) => l.setNumber === 1)?.load).toBe(40); // não sobrescreve série já feita
    expect(currentExercise(s)).toBe(cruc!.exerciseId);
    const { resetExercise } = await import("./session");
    const reset = resetExercise(s, "supino");
    expect(nextPendingSet(reset, supino!)).toBe(1); // reinicia do zero
    expect(currentExercise(reset)).toBe("supino");
    expect(reset.setLogs.some((l) => l.exerciseId === cruc!.exerciseId)).toBe(s.setLogs.some((l) => l.exerciseId === cruc!.exerciseId)); // não mexe nos outros
    expect(repRange({ repMin: 8, repMax: 12 })).toBe("8-12");
    expect(repRange({ repMin: 10, repMax: 10 })).toBe("10");
  });
});

describe("meu plano", () => {
  it("estima a duração e marca sessões feitas na semana", async () => {
    const { estimateMinutes, doneThisWeek } = await import("./session");
    expect(estimateMinutes([{ targetSets: 3, restSeconds: 90 }, { targetSets: 4, restSeconds: 60 }])).toBe(10);
    expect(estimateMinutes([])).toBe(5);
    const s = { ...startSession(routine(), 0, new Date().toISOString()), status: "completed" as const };
    const old = { ...startSession(routine(), 1, "2020-01-01T10:00:00Z"), status: "completed" as const };
    const set = doneThisWeek([s, old]);
    expect(set.has("a")).toBe(true);
    expect(set.has("b")).toBe(false);
  });
});

describe("dias da semana definidos pelo personal", () => {
  it("mostra o treino do dia, descanso e próximo treino", async () => {
    const { todayPlan, weekLetters, studentPlan } = await import("./session");
    const r = { ...routine(), status: "active" as const };
    r.sessions[0]!.weekdays = [0, 3]; // A: seg e qui
    r.sessions[1]!.weekdays = [2]; // B: qua
    const monday = new Date(2026, 10, 30, 9); // 30/11/2026 é segunda
    expect(todayPlan([r], [], monday)).toMatchObject({ kind: "today", index: 0 });
    const tuesday = new Date(2026, 11, 1, 9);
    expect(todayPlan([r], [], tuesday)).toMatchObject({ kind: "rest", index: 1, inDays: 1 });
    expect(weekLetters(r)).toEqual(["A", null, "B", "A", null, null, null]);
    expect(studentPlan([{ ...r, studentId: "outro" }])).toBeNull(); // treino de outro aluno não aparece aqui
  });
  it("o aluno só vê os exercícios que o personal colocou no treino ativo dele", async () => {
    const { studentExercises } = await import("./session");
    const library = ["supino", "remada", "rosca", "agachamento"].map((id) => ({ id }));
    const mine = { ...routine(), status: "active" as const, studentId: "ana" };
    const other = { ...routine(), id: "outro", status: "active" as const, studentId: "bia", sessions: [{ id: "x", name: "A", exercises: [makeRoutineExercise("rosca", 0)] }] };
    const ids = (student: string, list = [mine, other]) => studentExercises(library, list, student).map((e) => e.id);
    expect(ids("ana")).toEqual(["supino", "remada"]); // A e B do treino dela
    expect(ids("bia")).toEqual(["rosca"]);
    expect(ids("sem-treino")).toEqual([]);
    expect(studentExercises(library, [{ ...mine, status: "draft" }], "ana")).toEqual([]); // rascunho não aparece
  });
  it("sem dias marcados segue a sequência A, B", async () => {
    const { todayPlan } = await import("./session");
    expect(todayPlan([{ ...routine(), status: "active" }], [])).toMatchObject({ kind: "sequence", index: 0 });
  });
});
