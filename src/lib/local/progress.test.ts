import { describe, expect, it } from "vitest";
import { createPlan, makeRoutineExercise, addSession } from "./routines";
import { logSet, startSession } from "./session";
import { calendarWeek, exerciseEvolution, sessionLetter, studentSummary } from "./progress";
import type { WorkoutSession } from "./models";

const plan = () => {
  const r = addSession(createPlan("Plano", 0));
  r.sessions = r.sessions.map((s) => ({ ...s, exercises: [makeRoutineExercise("supino", 0)] }));
  return r;
};
const r = plan();
const at = (index: number, when: Date, load = 20, unit: "kg" | "lb" = "kg"): WorkoutSession => ({ ...logSet(startSession(r, index, when.toISOString()), "supino", 1, 10, load, unit), status: "completed", endedAt: when.toISOString() });
const now = new Date(2026, 11, 3, 12); // quinta

describe("calendário do aluno", () => {
  it("mostra a letra do treino feito no dia certo e anda para trás nas semanas", () => {
    const list = [at(1, new Date(2026, 11, 1, 23, 30)), at(0, new Date(2026, 10, 24, 8))];
    const week = calendarWeek(list, [r], 0, now);
    expect(week.map((d) => d.date.getDate())).toEqual([30, 1, 2, 3, 4, 5, 6]);
    expect(week[1]!.letters).toEqual(["B"]);
    expect(week[0]!.sessions).toHaveLength(0);
    expect([week[2]!.isPast, week[3]!.isToday, week[4]!.isPast]).toEqual([true, true, false]);
    expect(calendarWeek(list, [r], -1, now)[1]!.letters).toEqual(["A"]);
  });
  it("letra continua certa quando o personal apaga o treino; treino livre não tem letra", () => {
    expect(sessionLetter(at(1, now), [])).toBe("B");
    expect(sessionLetter({ ...at(0, now), name: "Treino livre", routineId: undefined }, [])).toBeNull();
  });
  it("treino cancelado não aparece", () => {
    expect(calendarWeek([{ ...at(0, now), status: "cancelled" }], [r], 0, now)[3]!.sessions).toHaveLength(0);
  });
});

describe("evolução vista pelo personal", () => {
  it("resume semana, mês e dias sem treinar", () => {
    const s = studentSummary([at(0, new Date(2026, 11, 1)), at(1, new Date(2026, 10, 30)), at(0, new Date(2026, 10, 10))], now);
    expect([s.week, s.month, s.total, s.daysAway]).toEqual([2, 1, 3, 2]);
    expect(studentSummary([], now).daysAway).toBeNull();
  });
  it("pega a maior carga de cada treino, em kg", () => {
    const a = logSet(at(0, new Date(2026, 10, 1)), "supino", 2, 8, 30, "kg");
    expect(exerciseEvolution([at(0, new Date(2026, 10, 8), 100, "lb"), a])[0]).toMatchObject({ unit: "kg", points: [{ value: 30 }, { value: 45.4 }] });
  });
  it("sem carga, acompanha as repetições", () => {
    expect(exerciseEvolution([at(0, now, 0)])[0]).toMatchObject({ unit: "reps", points: [{ value: 10 }] });
  });
});
