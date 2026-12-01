import { describe, expect, it } from "vitest";
import { anamnesisRows, type Anamnesis } from "./onboarding";

const a: Anamnesis = {
  goal: "ganhar", challenge: "rotina", focus: "Pernas", experience: "avancado", gym: "equipada", cardio: false,
  days: [0, 2, 4], time: "07:00", sex: "Feminino", birth: "1990-06-15", heightCm: 165, weightKg: 62.5, targetKg: 60,
  completedAt: "2026-12-01T10:00:00Z",
};

describe("respostas do cadastro no perfil", () => {
  it("vira ficha legível, com a opção Avançado", () => {
    const rows = Object.fromEntries(anamnesisRows(a));
    expect(rows["Experiência"]).toBe("Avançado");
    expect(rows["Objetivo"]).toBe("Ganhar músculos");
    expect(rows["Maior desafio"]).toBe("Manter a rotina");
    expect(rows["Dias de treino"]).toBe("Seg, Qua, Sex");
    expect(rows["Cardio"]).toBe("Não");
    expect(rows["Altura"]).toBe("1,65 m");
    expect(rows["Peso no cadastro"]).toBe("62,5 kg");
    expect(rows["Peso desejado"]).toBe("60 kg");
    expect(rows["Idade"]).toMatch(/^\d+ anos$/);
  });
});
