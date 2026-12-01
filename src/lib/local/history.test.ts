import { describe, expect, it } from "vitest";
import type { Workout } from "@/lib/types";
import type { WorkoutSession } from "./models";
import { buildActivities, groupByMonth, inLastDays, periodStats, setsByExercise } from "./history";

const log = (exerciseId: string, setNumber: number, load: number, status: "done" | "skipped" = "done") =>
  ({ id: `${exerciseId}${setNumber}`, exerciseId, setNumber, reps: 10, load, loadUnit: "kg" as const, status, createdAt: "", updatedAt: "" });

const session = (id: string, startedAt: string, status: WorkoutSession["status"] = "completed"): WorkoutSession => ({
  id, name: `Sessão ${id}`, startedAt, endedAt: new Date(new Date(startedAt).getTime() + 45 * 60000).toISOString(), status,
  plan: [{ exerciseId: "rosca", targetSets: 2, repMin: 8, repMax: 12, restSeconds: 60 }, { exerciseId: "supino", targetSets: 2, repMin: 8, repMax: 12, restSeconds: 60 }],
  setLogs: [log("supino", 1, 40), log("supino", 2, 40), log("rosca", 1, 10), log("rosca", 2, 0, "skipped")],
});
const manual = (id: string, date: string, status: Workout["status"] = "concluido"): Workout =>
  ({ id, name: "Corrida", date, durationMinutes: 30, muscleGroups: [], exercises: [], status });

describe("histórico de atividades", () => {
  const now = new Date(2026, 10, 30, 20, 0);
  const list = buildActivities(
    [session("a", new Date(2026, 10, 30, 8).toISOString()), session("b", new Date(2026, 9, 1, 8).toISOString()), session("c", new Date(2026, 10, 29, 8).toISOString(), "cancelled")],
    [manual("m1", "2026-11-28"), manual("m2", "2026-11-29", "planejado")],
  );

  it("junta sessões concluídas e registros manuais, mais recentes primeiro", () => {
    expect(list.map((a) => a.id)).toEqual(["a", "m2", "m1", "b"]); // cancelada fica fora
    expect(list[0]).toMatchObject({ kind: "sessao", minutes: 45, sets: 3, volume: 40 * 10 * 2 + 10 * 10 });
  });

  it("filtra por período e soma só o que foi feito", () => {
    const last7 = inLastDays(list, 7, now);
    expect(last7.map((a) => a.id)).toEqual(["a", "m2", "m1"]);
    expect(periodStats(last7)).toEqual({ count: 2, minutes: 75, sets: 3, volume: 900, activeDays: 2 }); // planejado não conta
    expect(inLastDays(list, null, now)).toHaveLength(4);
  });

  it("agrupa por mês e lista séries na ordem do plano", () => {
    expect(groupByMonth(list).map((g) => [g.label, g.items.length])).toEqual([["Novembro de 2026", 3], ["Outubro de 2026", 1]]);
    expect(setsByExercise(list[0]!.kind === "sessao" ? list[0]!.session : (null as never)).map((g) => [g.exerciseId, g.logs.length])).toEqual([["rosca", 2], ["supino", 2]]);
  });
});
