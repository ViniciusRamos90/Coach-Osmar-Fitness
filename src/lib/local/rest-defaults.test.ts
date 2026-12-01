import { describe, expect, it } from "vitest";
import { applyDefaultsToAll, createPlan, makeFromDefaults, makeRoutineExercise } from "./routines";
import { logSet, restAfterSet, startSession } from "./session";

describe("séries, repetições e descanso definidos pelo personal", () => {
  it("exercício novo usa o padrão do treino", () => {
    const s = { ...createPlan("P", 0).sessions[0]!, defaults: { targetSets: 4, repMin: 10, repMax: 15, restSeconds: 90 } };
    const e = makeFromDefaults("ex-prancha", s);
    expect([e.targetSets, e.repMin, e.repMax, e.restSeconds]).toEqual([4, 10, 15, 90]);
  });
  it("sem padrão definido usa 3 séries de 8 a 12 com 60s", () => {
    const e = makeFromDefaults("ex-prancha", createPlan("P", 0).sessions[0]!);
    expect([e.targetSets, e.repMin, e.repMax, e.restSeconds]).toEqual([3, 8, 12, 60]);
  });
  it("aplicar a todos muda séries, repetições e descanso de cada exercício", () => {
    const base = createPlan("P", 0).sessions[0]!;
    const s = applyDefaultsToAll({ ...base, defaults: { targetSets: 5, repMin: 5, repMax: 5, restSeconds: 120 }, exercises: [makeRoutineExercise("a", 0), makeRoutineExercise("b", 1)] });
    expect(s.exercises.every((e) => e.targetSets === 5 && e.repMin === 5 && e.repMax === 5 && e.restSeconds === 120)).toBe(true);
  });
  it("descanso entre exercícios vale ao terminar um exercício com outro pela frente", () => {
    const plan = createPlan("P", 0);
    plan.sessions[0] = { ...plan.sessions[0]!, restBetweenExercises: 120, exercises: [{ ...makeRoutineExercise("a", 0, 30), targetSets: 2 }, { ...makeRoutineExercise("b", 1, 30), targetSets: 1 }] };
    let w = startSession(plan, 0);
    const [a, b] = w.plan!;
    w = logSet(w, "a", 1, 10, 20, "kg");
    expect(restAfterSet(w, a!)).toBe(30); // ainda falta série do mesmo exercício
    w = logSet(w, "a", 2, 10, 20, "kg");
    expect(restAfterSet(w, a!)).toBe(120); // terminou "a", vem "b"
    w = logSet(w, "b", 1, 10, 20, "kg");
    expect(restAfterSet(w, b!)).toBe(30); // último exercício: sem "próximo"
  });
  it("sem descanso entre exercícios escolhido, não há descanso ao trocar de exercício", () => {
    const plan = createPlan("P", 0);
    plan.sessions[0] = { ...plan.sessions[0]!, exercises: [{ ...makeRoutineExercise("a", 0, 60), targetSets: 1 }, makeRoutineExercise("b", 1, 60)] };
    let w = startSession(plan, 0);
    w = logSet(w, "a", 1, 10, 20, "kg");
    expect(restAfterSet(w, w.plan![0]!)).toBe(0);
  });
});
