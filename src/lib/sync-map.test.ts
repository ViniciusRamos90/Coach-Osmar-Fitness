import { describe, expect, it } from "vitest";
import { addSession, createPlan, makeRoutineExercise } from "./local/routines";
import { logSet, startSession } from "./local/session";
import { fingerprint, pending, routineIn, routineOut, sessionOut, studentOut } from "./sync-map";

const A = "11111111-1111-4111-8111-111111111111";
const plan = () => {
  const r = addSession({ ...createPlan("Treino de Ana", 0), studentId: A, status: "active" });
  r.sessions[0] = { ...r.sessions[0]!, weekdays: [0, 3], restBetweenExercises: 90, exercises: [{ ...makeRoutineExercise("lib-0001", 0, 30), note: "devagar" }] };
  return r;
};

describe("dados do aparelho para o banco", () => {
  it("treino vai e volta igual, e no aparelho do aluno vira o treino dele", () => {
    const r = plan();
    const back = routineIn({ ...routineOut(r), atualizado_em: r.updatedAt });
    expect(back).toEqual(r);
    expect(fingerprint(routineOut(back))).toBe(fingerprint(routineOut(r)));
    expect(routineIn({ ...routineOut(r), atualizado_em: r.updatedAt }, true).studentId).toBe("local");
  });
  it("treino ativo sem aluno de verdade é enviado como rascunho sem aluno", () => {
    expect(routineOut({ ...plan(), studentId: "local" })).toMatchObject({ situacao: "draft", aluno_id: null });
  });
  it("treino feito leva as séries e o código do treino", () => {
    const r = plan();
    const s = logSet(startSession(r, 0), "lib-0001", 1, 10, 20.5, "kg");
    const o = sessionOut(s);
    expect(o.series).toHaveLength(1);
    expect(o.plano_do_dia).toMatchObject({ routineId: r.id, routineSessionId: r.sessions[0]!.id });
  });
  it("aluno enviado não leva e-mail: quem informa é ele", () => {
    expect(studentOut({ id: A, name: "Ana", email: "a@b.co", createdAt: "" })).not.toHaveProperty("email");
  });
  it("só envia o que mudou, é novo ou foi apagado", () => {
    expect(pending(new Map([["a", "1"], ["b", "2"], ["c", "3"]]), new Map([["a", "1"], ["b", "x"], ["d", "4"]]))).toEqual({ save: ["b", "c"], del: ["d"] });
  });
  it("impressão não depende da ordem dos campos", () => {
    expect(fingerprint({ a: 1, b: { c: 2, d: 3 } })).toBe(fingerprint({ b: { d: 3, c: 2 }, a: 1 }));
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
  });
});
